import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, Lead, ParseConfig, ParseProgress, Template, UpdateStatus } from './types';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import { AnalyticsView } from './components/AnalyticsView';
import { BackgroundFx } from './components/BackgroundFx';
import { BaseView, type BaseFiltersState } from './components/BaseView';
import { BootScreen } from './components/BootScreen';
import { DemoModal } from './components/DemoModal';
import { LeadDrawer } from './components/LeadDrawer';
import { MapView } from './components/MapView';
import { MessagesView } from './components/MessagesView';
import { ParserView, type LogEntry, type ParserFiltersState } from './components/ParserView';
import { SettingsView } from './components/SettingsView';
import { TopBar, WORKSPACES, type NavTab } from './components/TopBar';

const PARSE_CONFIG_STORAGE_KEY = 'simplespy_parse_config_v1';

const DEFAULT_PARSE_CONFIG: ParseConfig = {
  sources: ['yandex', '2gis'],
  cities: ['Казань'],
  categories: ['Салон красоты', 'Барбершоп'],
  limitPerPair: 20,
  delayMs: 1200,
  skipDays: 14,
  nearClients: false,
  siteFilter: ['no_site', 'socials_only', 'constructor', 'has_site'],
};

function loadSavedParseConfig(): ParseConfig {
  try {
    const raw = localStorage.getItem(PARSE_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_PARSE_CONFIG;
    return { ...DEFAULT_PARSE_CONFIG, ...(JSON.parse(raw) as Partial<ParseConfig>) };
  } catch {
    return DEFAULT_PARSE_CONFIG;
  }
}

const INITIAL_PROGRESS: ParseProgress = {
  running: false,
  currentPair: '',
  processedPairs: 0,
  totalPairs: 0,
  foundCount: 0,
  savedCount: 0,
  skippedCount: 0,
  log: '',
};

function classifyLog(text: string): LogEntry['level'] {
  if (text.includes('Ошибка')) return 'ERR';
  if (text.includes('капч')) return 'WARN';
  if (text.includes('Готово')) return 'OK';
  return 'INFO';
}

function AppShell() {
  const { prefs } = useTheme();
  const [tab, setTab] = useState<NavTab>('parser');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<number | null>(null);
  const [demoLead, setDemoLead] = useState<Lead | null>(null);
  const [progress, setProgress] = useState<ParseProgress>(INITIAL_PROGRESS);
  const [bootVisible, setBootVisible] = useState<boolean>(prefs.bootAnimation);
  const [githubUsername, setGithubUsername] = useState<string>('');
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>({
    state: 'idle',
    currentVersion: '1.1.2',
  });
  const [logLines, setLogLines] = useState<LogEntry[]>([
    {
      ts: new Date().toLocaleTimeString('ru-RU', { hour12: false }),
      level: 'INFO',
      text: 'daemon ready — ожидание команды',
    },
  ]);
  const lastLogRef = useRef<string>('');

  const [parseConfig, setParseConfig] = useState<ParseConfig>(loadSavedParseConfig);
  const [parserFilters, setParserFilters] = useState<ParserFiltersState>({
    search: '',
    cityFilter: 'all',
    catFilter: 'all',
    siteStatuses: [],
    constructorFilter: 'all',
    onlyTg: false,
    onlyWa: false,
  });
  const [baseFilters, setBaseFilters] = useState<BaseFiltersState>({
    search: '',
    crmFilter: 'all',
    siteStatuses: [],
  });

  const appendLog = useCallback((text: string) => {
    if (!text || text === lastLogRef.current) return;
    lastLogRef.current = text;
    const entry: LogEntry = {
      ts: new Date().toLocaleTimeString('ru-RU', { hour12: false }),
      level: classifyLog(text),
      text,
    };
    setLogLines((prev) => [...prev.slice(-299), entry]);
  }, []);

  const handleParseConfigChange = (next: ParseConfig) => {
    setParseConfig(next);
    try {
      localStorage.setItem(PARSE_CONFIG_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const loadLeads = useCallback(async () => {
    const list = await window.api.leads.list();
    setLeads(list);
  }, []);

  const loadTemplates = useCallback(async () => {
    const list = await window.api.templates.list();
    setTemplates(list);
  }, []);

  useEffect(() => {
    loadLeads();
    loadTemplates();
    window.api.settings.get().then((s) => setGithubUsername(s.githubUsername || '')).catch(() => {});
    window.api.updater
      .getVersion()
      .then((ver) => setUpdateStatus((prev) => ({ ...prev, currentVersion: ver })))
      .catch(() => {});

    const offUpdater = window.api.updater.onStatus((s) => setUpdateStatus(s));

    const offLead = window.api.parser.onLead((lead) => {
      setLeads((prev) => {
        const idx = prev.findIndex((x) => x.id === lead.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = lead;
          return copy;
        }
        return [lead, ...prev];
      });
    });

    const offProgress = window.api.parser.onProgress((p) => {
      setProgress(p);
      appendLog(p.log);
    });

    const offDone = window.api.parser.onDone((p) => {
      setProgress(p);
      appendLog(p.log);
      loadLeads();
    });

    return () => {
      offUpdater();
      offLead();
      offProgress();
      offDone();
    };
  }, [appendLog, loadLeads, loadTemplates]);

  useEffect(() => {
    window.__skipBoot = () => setBootVisible(false);
    return () => {
      delete window.__skipBoot;
    };
  }, []);

  const selectedLead = leads.find((l) => l.id === selectedLeadId) ?? null;

  const handleStartParse = async (config: ParseConfig) => {
    handleParseConfigChange(config);
    await window.api.parser.start(config);
  };

  const handleStopParse = async () => {
    await window.api.parser.stop();
  };

  const handleAddToBase = async (lead: Lead) => {
    const updated = await window.api.leads.addToBase(lead.id);
    if (updated) {
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    }
  };

  const handleUpdateLead = async (
    id: number,
    patch: Partial<Pick<Lead, 'in_base' | 'crm_status' | 'notes'>>
  ) => {
    const updated = await window.api.leads.update(id, patch);
    if (updated) {
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    }
  };

  const handleRecheckAudit = async (id: number) => {
    const updated = await window.api.leads.recheckAudit(id);
    if (updated) {
      setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    }
  };

  const handleDeleteLead = async (id: number) => {
    await window.api.leads.delete(id);
    setLeads((prev) => prev.filter((l) => l.id !== id));
    if (selectedLeadId === id) setSelectedLeadId(null);
  };

  const handleLeadUpdated = (updated: Lead) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setDemoLead(updated);
  };

  const inBaseCount = leads.filter((l) => l.in_base).length;

  // Bind workspace hotkeys on ThemeProvider via window custom event or callback
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && !e.altKey && ['1', '2', '3', '4', '5', '6'].includes(e.key)) {
        const ws = WORKSPACES[Number(e.key) - 1];
        if (ws) setTab(ws.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className={`h-screen w-screen flex flex-col bg-th-crust text-th-text overflow-hidden relative ${prefs.crt ? 'crt' : ''}`}>
      <BackgroundFx />
      <BootScreen
        leadsCount={leads.length}
        githubUsername={githubUsername}
        visible={bootVisible}
        onFinish={() => setBootVisible(false)}
      />

      <TopBar
        activeTab={tab}
        onSelect={setTab}
        totalLeads={leads.length}
        inBaseCount={inBaseCount}
        isParsing={progress.running}
        processedPairs={progress.processedPairs}
        totalPairs={progress.totalPairs}
        savedCount={progress.savedCount}
        githubUsername={githubUsername}
        updateStatus={updateStatus}
        onOpenUpdates={() => setTab('settings')}
      />

      <main className="flex-1 flex min-h-0 min-w-0 p-2.5 gap-2.5 overflow-hidden relative z-10">
        {tab === 'parser' && (
          <ParserView
            leads={leads}
            selectedLeadId={selectedLeadId}
            progress={progress}
            logLines={logLines}
            config={parseConfig}
            onConfigChange={handleParseConfigChange}
            filters={parserFilters}
            onFiltersChange={setParserFilters}
            onStartParse={handleStartParse}
            onStopParse={handleStopParse}
            onSelectLead={(l) => setSelectedLeadId(l.id)}
            onAddToBase={handleAddToBase}
            onOpenDemo={(l) => setDemoLead(l)}
            onExportCsv={() => window.api.leads.exportCsv()}
          />
        )}

        {tab === 'base' && (
          <BaseView
            leads={leads}
            selectedLeadId={selectedLeadId}
            filters={baseFilters}
            onFiltersChange={setBaseFilters}
            onSelectLead={(l) => setSelectedLeadId(l.id)}
            onAddToBase={handleAddToBase}
            onOpenDemo={(l) => setDemoLead(l)}
            onExportCsv={() => window.api.leads.exportCsv({ inBaseOnly: true })}
          />
        )}

        {tab === 'map' && (
          <MapView leads={leads} onSelectLead={(l) => setSelectedLeadId(l.id)} />
        )}

        {tab === 'messages' && (
          <MessagesView
            templates={templates}
            leads={leads}
            onRefreshTemplates={loadTemplates}
          />
        )}

        {tab === 'analytics' && <AnalyticsView />}
        {tab === 'settings' && (
          <SettingsView
            updateStatus={updateStatus}
            onSettingsUpdated={(s: AppSettings) => setGithubUsername(s.githubUsername || '')}
          />
        )}

        {selectedLead && (tab === 'parser' || tab === 'base' || tab === 'map') && (
          <LeadDrawer
            lead={selectedLead}
            templates={templates}
            onClose={() => setSelectedLeadId(null)}
            onUpdateLead={handleUpdateLead}
            onRecheckAudit={handleRecheckAudit}
            onDeleteLead={handleDeleteLead}
            onOpenDemo={(l) => setDemoLead(l)}
          />
        )}
      </main>

      {demoLead && (
        <DemoModal
          lead={demoLead}
          onClose={() => setDemoLead(null)}
          onLeadUpdated={handleLeadUpdated}
        />
      )}
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

export default App;
