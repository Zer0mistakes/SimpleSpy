import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Lead,
  LeadSource,
  ParseConfig,
  ParseProgress,
  SiteStatus,
} from '../types';
import { LeadCard } from './LeadCard';
import { Pane } from './Pane';

const PRESET_CITIES = [
  'Москва',
  'Санкт-Петербург',
  'Казань',
  'Екатеринбург',
  'Новосибирск',
  'Краснодар',
  'Нижний Новгород',
  'Ростов-на-Дону',
  'Самара',
  'Сочи',
  'Алматы',
  'Минск',
];

const PRESET_CATEGORIES = [
  'Салон красоты',
  'Барбершоп',
  'Косметология',
  'Стоматология',
  'Автосервис',
  'Детейлинг',
  'Фитнес-клуб',
  'Ремонт квартир',
  'Юридические услуги',
  'Мебель на заказ',
  'Натяжные потолки',
  'Клининг',
];

const ALL_SITE_STATUSES: SiteStatus[] = ['no_site', 'socials_only', 'constructor', 'has_site'];
const HOT_SITE_STATUSES: SiteStatus[] = ['no_site', 'socials_only', 'constructor'];

const SITE_LABELS: Record<SiteStatus, string> = {
  no_site: 'нет сайта',
  socials_only: 'соцсети',
  constructor: 'конструктор',
  has_site: 'есть сайт',
};

export interface LogEntry {
  ts: string;
  level: 'INFO' | 'OK' | 'WARN' | 'ERR';
  text: string;
}

export interface ParserFiltersState {
  search: string;
  cityFilter: string;
  catFilter: string;
  siteStatuses: SiteStatus[];
  constructorFilter: string;
  onlyTg: boolean;
  onlyWa: boolean;
}

interface ParserViewProps {
  leads: Lead[];
  selectedLeadId: number | null;
  progress: ParseProgress;
  logLines: LogEntry[];
  config: ParseConfig;
  onConfigChange: (next: ParseConfig) => void;
  filters: ParserFiltersState;
  onFiltersChange: (next: ParserFiltersState) => void;
  onStartParse: (config: ParseConfig) => void;
  onStopParse: () => void;
  onSelectLead: (lead: Lead) => void;
  onAddToBase: (lead: Lead) => void;
  onOpenDemo: (lead: Lead) => void;
  onExportCsv: () => void;
}

export function ParserView({
  leads,
  selectedLeadId,
  progress,
  logLines,
  config,
  onConfigChange,
  filters,
  onFiltersChange,
  onStartParse,
  onStopParse,
  onSelectLead,
  onAddToBase,
  onOpenDemo,
  onExportCsv,
}: ParserViewProps) {
  const [customCity, setCustomCity] = useState('');
  const [customCategory, setCustomCategory] = useState('');
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const { sources, cities, categories, limitPerPair, delayMs, skipDays, nearClients } = config;
  const saveFilter = config.siteFilter ?? ALL_SITE_STATUSES;
  const { search, cityFilter, catFilter, siteStatuses, constructorFilter, onlyTg, onlyWa } =
    filters;

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logLines.length]);

  const setField = <K extends keyof ParseConfig>(key: K, val: ParseConfig[K]) => {
    onConfigChange({ ...config, [key]: val });
  };

  const setFilterField = <K extends keyof ParserFiltersState>(
    key: K,
    val: ParserFiltersState[K]
  ) => {
    onFiltersChange({ ...filters, [key]: val });
  };

  const toggleSource = (src: LeadSource) => {
    setField(
      'sources',
      sources.includes(src) ? sources.filter((x) => x !== src) : [...sources, src]
    );
  };

  const toggleCity = (city: string) => {
    setField(
      'cities',
      cities.includes(city) ? cities.filter((x) => x !== city) : [...cities, city]
    );
  };

  const toggleCategory = (cat: string) => {
    setField(
      'categories',
      categories.includes(cat) ? categories.filter((x) => x !== cat) : [...categories, cat]
    );
  };

  const toggleSaveFilter = (st: SiteStatus) => {
    const next = saveFilter.includes(st)
      ? saveFilter.filter((x) => x !== st)
      : [...saveFilter, st];
    if (next.length > 0) setField('siteFilter', next);
  };

  const toggleViewSiteStatus = (st: SiteStatus) => {
    const next = siteStatuses.includes(st)
      ? siteStatuses.filter((x) => x !== st)
      : [...siteStatuses, st];
    setFilterField('siteStatuses', next);
  };

  const isHotViewActive =
    siteStatuses.length === HOT_SITE_STATUSES.length &&
    HOT_SITE_STATUSES.every((s) => siteStatuses.includes(s));

  const toggleHotView = () => {
    setFilterField('siteStatuses', isHotViewActive ? [] : [...HOT_SITE_STATUSES]);
  };

  const addCustomCity = () => {
    const val = customCity.trim();
    if (val && !cities.includes(val)) setField('cities', [...cities, val]);
    setCustomCity('');
  };

  const addCustomCategory = () => {
    const val = customCategory.trim();
    if (val && !categories.includes(val)) setField('categories', [...categories, val]);
    setCustomCategory('');
  };

  const availableCities = useMemo(
    () => Array.from(new Set(leads.map((l) => l.city))).sort(),
    [leads]
  );
  const availableCats = useMemo(
    () => Array.from(new Set(leads.map((l) => l.category))).sort(),
    [leads]
  );
  const availableBuilders = useMemo(
    () =>
      Array.from(
        new Set(leads.map((l) => l.site_constructor).filter((x): x is string => Boolean(x)))
      ).sort(),
    [leads]
  );

  const counts = useMemo(() => {
    return {
      total: leads.length,
      no_site: leads.filter((l) => l.site_status === 'no_site').length,
      socials_only: leads.filter((l) => l.site_status === 'socials_only').length,
      constructor: leads.filter((l) => l.site_status === 'constructor').length,
      has_site: leads.filter((l) => l.site_status === 'has_site').length,
    };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (cityFilter !== 'all' && l.city !== cityFilter) return false;
      if (catFilter !== 'all' && l.category !== catFilter) return false;
      if (siteStatuses.length > 0 && !siteStatuses.includes(l.site_status)) return false;
      if (constructorFilter !== 'all' && l.site_constructor !== constructorFilter) return false;
      if (onlyTg && !l.telegram) return false;
      if (onlyWa && !l.whatsapp) return false;
      if (q) {
        const hay = `${l.name} ${l.city} ${l.category} ${l.address ?? ''} ${l.phone ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, search, cityFilter, catFilter, siteStatuses, constructorFilter, onlyTg, onlyWa]);

  const totalPairs = sources.length * cities.length * categories.length;
  const cells = 18;
  const filled =
    progress.totalPairs > 0
      ? Math.round((progress.processedPairs / progress.totalPairs) * cells)
      : 0;
  const pct =
    progress.totalPairs > 0
      ? Math.round((progress.processedPairs / progress.totalPairs) * 100)
      : 0;
  const blockBar = `${'█'.repeat(filled)}${'░'.repeat(Math.max(0, cells - filled))}`;

  const levelColor = (lvl: LogEntry['level']) => {
    if (lvl === 'OK') return 'text-th-green';
    if (lvl === 'WARN') return 'text-th-yellow';
    if (lvl === 'ERR') return 'text-th-red';
    return 'text-th-blue';
  };

  return (
    <div className="flex-1 flex min-w-0 min-h-0 gap-2.5 overflow-hidden">
      {/* Left column: config pane + tail log pane */}
      <div className="w-[340px] shrink-0 flex flex-col gap-2.5 min-h-0">
        <Pane title="~/.config/simplespy/parser.conf" className="flex-1" bodyClassName="p-3 space-y-3.5 text-xs">
          {/* sources = */}
          <div className="space-y-1.5">
            <div className="text-[11px] text-th-overlay">sources =</div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: '2gis', label: '2гис' },
                  { id: 'yandex', label: 'яндекс' },
                ] as const
              ).map((src) => {
                const active = sources.includes(src.id);
                return (
                  <button
                    key={src.id}
                    onClick={() => toggleSource(src.id)}
                    className={`py-1.5 px-2.5 rounded-md border text-left transition-colors ${
                      active
                        ? 'bg-th-accent/15 text-th-accent border-th-accent font-bold'
                        : 'bg-th-mantle text-th-subtext border-th-surface0 hover:text-th-text'
                    }`}
                  >
                    {active ? '[x]' : '[ ]'} {src.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* save_filter = */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-th-overlay">save_filter =</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setField('siteFilter', [...HOT_SITE_STATUSES])}
                  className="text-th-orange hover:underline"
                >
                  горячие
                </button>
                <span className="text-th-surface1">·</span>
                <button
                  onClick={() => setField('siteFilter', [...ALL_SITE_STATUSES])}
                  className="text-th-subtext hover:text-th-text"
                >
                  все
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {ALL_SITE_STATUSES.map((st) => {
                const active = saveFilter.includes(st);
                return (
                  <button
                    key={st}
                    onClick={() => toggleSaveFilter(st)}
                    className={`px-2 py-1 rounded border text-[11px] text-left transition-colors ${
                      active
                        ? 'bg-th-accent/15 text-th-accent border-th-accent font-bold'
                        : 'bg-th-mantle text-th-overlay border-th-surface0 hover:text-th-text'
                    }`}
                  >
                    {active ? '[x]' : '[ ]'} {SITE_LABELS[st]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* cities = */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-th-overlay">cities = ({cities.length})</span>
              {cities.length > 0 && (
                <button
                  onClick={() => setField('cities', [])}
                  className="text-th-overlay hover:text-th-red"
                >
                  clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from(new Set([...PRESET_CITIES, ...cities])).map((city) => {
                const active = cities.includes(city);
                return (
                  <button
                    key={city}
                    onClick={() => toggleCity(city)}
                    className={`px-2 py-0.5 rounded text-[11px] border transition-colors ${
                      active
                        ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                        : 'bg-th-mantle text-th-subtext border-th-surface0 hover:text-th-text'
                    }`}
                  >
                    [{city.toLowerCase()}]
                  </button>
                );
              })}
            </div>
            <div className="flex gap-1">
              <input
                value={customCity}
                onChange={(e) => setCustomCity(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCustomCity()}
                placeholder="+ город..."
                className="flex-1 bg-th-mantle border border-th-surface0 rounded px-2 py-1 text-[11px] text-th-text placeholder:text-th-overlay focus:outline-none focus:border-th-accent"
              />
              <button
                onClick={addCustomCity}
                className="px-2 rounded bg-th-surface0 hover:bg-th-surface1 text-th-text text-[11px]"
              >
                +
              </button>
            </div>
          </div>

          {/* categories = */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-th-overlay">categories = ({categories.length})</span>
              {categories.length > 0 && (
                <button
                  onClick={() => setField('categories', [])}
                  className="text-th-overlay hover:text-th-red"
                >
                  clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from(new Set([...PRESET_CATEGORIES, ...categories])).map((cat) => {
                const active = categories.includes(cat);
                return (
                  <button
                    key={cat}
                    onClick={() => toggleCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[11px] border transition-colors ${
                      active
                        ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                        : 'bg-th-mantle text-th-subtext border-th-surface0 hover:text-th-text'
                    }`}
                  >
                    [{cat.toLowerCase()}]
                  </button>
                );
              })}
            </div>
            <div className="flex gap-1">
              <input
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCustomCategory()}
                placeholder="+ ниша..."
                className="flex-1 bg-th-mantle border border-th-surface0 rounded px-2 py-1 text-[11px] text-th-text placeholder:text-th-overlay focus:outline-none focus:border-th-accent"
              />
              <button
                onClick={addCustomCategory}
                className="px-2 rounded bg-th-surface0 hover:bg-th-surface1 text-th-text text-[11px]"
              >
                +
              </button>
            </div>
          </div>

          {/* TOML params */}
          <div className="rounded-lg bg-th-mantle/80 border border-th-surface0 p-2.5 space-y-2 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-th-subtext">limit =</span>
              <div className="flex gap-1">
                {[10, 20, 40, 60].map((v) => (
                  <button
                    key={v}
                    onClick={() => setField('limitPerPair', v)}
                    className={`px-1.5 py-0.5 rounded border ${
                      limitPerPair === v
                        ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                        : 'bg-th-crust text-th-subtext border-th-surface0'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-th-subtext">delay_ms =</span>
              <input
                type="number"
                min={300}
                step={200}
                value={delayMs}
                onChange={(e) => setField('delayMs', Number(e.target.value) || 300)}
                className="w-20 bg-th-crust border border-th-surface0 rounded px-2 py-0.5 text-right text-th-text"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-th-subtext">skip_days =</span>
              <input
                type="number"
                min={0}
                value={skipDays}
                onChange={(e) => setField('skipDays', Number(e.target.value) || 0)}
                className="w-20 bg-th-crust border border-th-surface0 rounded px-2 py-0.5 text-right text-th-text"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-th-subtext">near_clients =</span>
              <button
                onClick={() => setField('nearClients', !nearClients)}
                className={`px-2 py-0.5 rounded border font-bold ${
                  nearClients
                    ? 'bg-th-green/15 text-th-green border-th-green/40'
                    : 'bg-th-crust text-th-overlay border-th-surface0'
                }`}
              >
                {nearClients ? 'true' : 'false'}
              </button>
            </div>

            <div className="pt-1 border-t border-th-surface0 text-th-overlay flex justify-between">
              <span>tasks: {totalPairs}</span>
              <span>max: {totalPairs * limitPerPair}</span>
            </div>
          </div>

          {/* Run / Stop */}
          {!progress.running ? (
            <button
              disabled={totalPairs === 0}
              onClick={() => onStartParse(config)}
              className="w-full py-2 px-3 rounded-lg bg-th-accent hover:bg-th-accent2 disabled:opacity-40 text-th-crust font-bold text-xs transition-colors"
            >
              ▶ запустить парсер
            </button>
          ) : (
            <button
              onClick={onStopParse}
              className="w-full py-2 px-3 rounded-lg bg-th-red text-th-crust font-bold text-xs transition-colors"
            >
              ■ стоп
            </button>
          )}

          {/* Block progress bar */}
          <div className="text-[11px] font-mono space-y-1">
            <div className="text-th-accent whitespace-nowrap">
              [{blockBar}] {pct}%
            </div>
            <div className="text-th-subtext flex justify-between">
              <span>pairs {progress.processedPairs}/{progress.totalPairs}</span>
              <span>saved +{progress.savedCount}</span>
            </div>
          </div>
        </Pane>

        {/* Bottom Left: tail -f parser.log */}
        <Pane
          title="tail -f parser.log"
          active={progress.running}
          className="h-[230px] shrink-0"
          bodyClassName="p-2.5 bg-th-crust/70 font-mono text-[11px] space-y-1"
        >
          {logLines.map((line, i) => (
            <div key={i} className="leading-snug break-words">
              <span className="text-th-overlay">{line.ts} </span>
              <span className={`font-bold ${levelColor(line.level)}`}>[{line.level}] </span>
              <span className="text-th-text">{line.text}</span>
              {i === logLines.length - 1 && (
                <span className="inline-block w-1.5 h-3 bg-th-accent align-middle ml-1 animate-cursor" />
              )}
            </div>
          ))}
          <div ref={logEndRef} />
        </Pane>
      </div>

      {/* Right Pane: leads */}
      <Pane
        title={`leads — ${filteredLeads.length} found`}
        className="flex-1"
        actions={
          <button
            onClick={onExportCsv}
            className="px-2 py-0.5 rounded bg-th-surface0 hover:bg-th-surface1 text-th-text text-[11px]"
          >
            [ csv ]
          </button>
        }
        bodyClassName="flex flex-col overflow-hidden"
      >
        {/* Filter prompt bar */}
        <div className="p-3 border-b border-th-surface0 bg-th-mantle/60 space-y-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex-1 min-w-[200px] flex items-center gap-2 bg-th-crust border border-th-surface0 focus-within:border-th-accent rounded-lg px-2.5 py-1.5">
              <span className="text-th-accent text-xs font-bold whitespace-nowrap">❯ grep -i</span>
              <input
                value={search}
                onChange={(e) => setFilterField('search', e.target.value)}
                placeholder="название, адрес, телефон..."
                className="flex-1 bg-transparent text-xs text-th-text placeholder:text-th-overlay focus:outline-none"
              />
              {search && (
                <button
                  onClick={() => setFilterField('search', '')}
                  className="text-th-overlay hover:text-th-red text-xs"
                >
                  ×
                </button>
              )}
            </div>

            <select
              value={cityFilter}
              onChange={(e) => setFilterField('cityFilter', e.target.value)}
              className="bg-th-crust border border-th-surface0 rounded-lg px-2.5 py-1.5 text-xs text-th-text"
            >
              <option value="all">--city=all</option>
              {availableCities.map((c) => (
                <option key={c} value={c}>
                  --city={c}
                </option>
              ))}
            </select>

            <select
              value={catFilter}
              onChange={(e) => setFilterField('catFilter', e.target.value)}
              className="bg-th-crust border border-th-surface0 rounded-lg px-2.5 py-1.5 text-xs text-th-text"
            >
              <option value="all">--cat=all</option>
              {availableCats.map((c) => (
                <option key={c} value={c}>
                  --cat={c}
                </option>
              ))}
            </select>

            {availableBuilders.length > 0 && (
              <select
                value={constructorFilter}
                onChange={(e) => setFilterField('constructorFilter', e.target.value)}
                className="bg-th-crust border border-th-surface0 rounded-lg px-2.5 py-1.5 text-xs text-th-text"
              >
                <option value="all">--builder=all</option>
                {availableBuilders.map((b) => (
                  <option key={b} value={b}>
                    --builder={b}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <button
              onClick={() =>
                onFiltersChange({ ...filters, siteStatuses: [], constructorFilter: 'all' })
              }
              className={`px-2 py-0.5 rounded border ${
                siteStatuses.length === 0 && constructorFilter === 'all'
                  ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                  : 'bg-th-mantle text-th-subtext border-th-surface0'
              }`}
            >
              все ({counts.total})
            </button>
            <button
              onClick={() => toggleViewSiteStatus('no_site')}
              className={`px-2 py-0.5 rounded border ${
                siteStatuses.includes('no_site')
                  ? 'bg-th-red text-th-crust border-th-red font-bold'
                  : 'bg-th-red/10 text-th-red border-th-red/30'
              }`}
            >
              нет сайта ({counts.no_site})
            </button>
            <button
              onClick={() => toggleViewSiteStatus('socials_only')}
              className={`px-2 py-0.5 rounded border ${
                siteStatuses.includes('socials_only')
                  ? 'bg-th-magenta text-th-crust border-th-magenta font-bold'
                  : 'bg-th-magenta/10 text-th-magenta border-th-magenta/30'
              }`}
            >
              соцсети ({counts.socials_only})
            </button>
            <button
              onClick={() => toggleViewSiteStatus('constructor')}
              className={`px-2 py-0.5 rounded border ${
                siteStatuses.includes('constructor')
                  ? 'bg-th-yellow text-th-crust border-th-yellow font-bold'
                  : 'bg-th-yellow/10 text-th-yellow border-th-yellow/30'
              }`}
            >
              конструктор ({counts.constructor})
            </button>
            <button
              onClick={() => toggleViewSiteStatus('has_site')}
              className={`px-2 py-0.5 rounded border ${
                siteStatuses.includes('has_site')
                  ? 'bg-th-green text-th-crust border-th-green font-bold'
                  : 'bg-th-green/10 text-th-green border-th-green/30'
              }`}
            >
              есть сайт ({counts.has_site})
            </button>
            <button
              onClick={toggleHotView}
              className={`px-2 py-0.5 rounded border ${
                isHotViewActive
                  ? 'bg-th-orange text-th-crust border-th-orange font-bold'
                  : 'bg-th-orange/10 text-th-orange border-th-orange/35'
              }`}
            >
              горячие
            </button>

            <div className="ml-auto flex items-center gap-1.5">
              <button
                onClick={() => setFilterField('onlyTg', !onlyTg)}
                className={`px-2 py-0.5 rounded border ${
                  onlyTg
                    ? 'bg-th-blue text-th-crust border-th-blue font-bold'
                    : 'bg-th-mantle text-th-subtext border-th-surface0'
                }`}
              >
                --tg
              </button>
              <button
                onClick={() => setFilterField('onlyWa', !onlyWa)}
                className={`px-2 py-0.5 rounded border ${
                  onlyWa
                    ? 'bg-th-green text-th-crust border-th-green font-bold'
                    : 'bg-th-mantle text-th-subtext border-th-surface0'
                }`}
              >
                --wa
              </button>
            </div>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-3">
          {filteredLeads.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-th-overlay gap-2 text-xs">
              <div className="text-th-subtext font-bold">❯ 0 results</div>
              <div className="max-w-md">
                Выберите города и категории слева и нажмите «▶ запустить парсер».
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-2.5">
              {filteredLeads.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  selected={selectedLeadId === lead.id}
                  onSelect={onSelectLead}
                  onAddToBase={onAddToBase}
                  onOpenDemo={onOpenDemo}
                />
              ))}
            </div>
          )}
        </div>
      </Pane>
    </div>
  );
}
