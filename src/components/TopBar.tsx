import { useEffect, useRef, useState } from 'react';
import { Check, Minus, Square, X } from 'lucide-react';
import { useTheme } from '../theme/ThemeContext';
import { THEMES } from '../theme/themes';
import type { UpdateStatus } from '../types';
import { MiniEye } from './TerminalEye';

export type NavTab = 'parser' | 'base' | 'map' | 'messages' | 'analytics' | 'settings';

export const WORKSPACES: Array<{ id: NavTab; num: number; label: string }> = [
  { id: 'parser', num: 1, label: 'поиск' },
  { id: 'base', num: 2, label: 'база' },
  { id: 'map', num: 3, label: 'карта' },
  { id: 'messages', num: 4, label: 'сообщения' },
  { id: 'analytics', num: 5, label: 'графики' },
  { id: 'settings', num: 6, label: 'конфиг' },
];

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

interface TopBarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  totalLeads: number;
  inBaseCount: number;
  isParsing: boolean;
  processedPairs: number;
  totalPairs: number;
  savedCount: number;
  githubUsername: string;
  updateStatus: UpdateStatus;
  onOpenUpdates: () => void;
}

export function TopBar({
  activeTab,
  onSelect,
  totalLeads,
  inBaseCount,
  isParsing,
  processedPairs,
  totalPairs,
  savedCount,
  githubUsername,
  updateStatus,
  onOpenUpdates,
}: TopBarProps) {
  const { theme, themeId, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  );
  const [spinIdx, setSpinIdx] = useState(0);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!isParsing) return;
    const t = window.setInterval(() => {
      setSpinIdx((i) => (i + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => window.clearInterval(t);
  }, [isParsing]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const activeWs = WORKSPACES.find((w) => w.id === activeTab) ?? WORKSPACES[0];

  return (
    <header className="h-[34px] shrink-0 bg-th-mantle/90 border-b border-th-surface0 px-2.5 flex items-center justify-between gap-2 select-none app-drag relative z-50">
      {/* Left: Eye + Brand + Workspaces */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-1.5 pr-1">
          <MiniEye scanning={isParsing} />
          <span className="text-xs font-bold text-th-text tracking-tight">simplespy</span>
        </div>

        <nav className="flex items-center gap-1 app-no-drag">
          {WORKSPACES.map((ws) => {
            const active = activeTab === ws.id;
            const sup =
              ws.id === 'parser' && totalLeads > 0
                ? totalLeads
                : ws.id === 'base' && inBaseCount > 0
                  ? inBaseCount
                  : null;
            return (
              <button
                key={ws.id}
                onClick={() => onSelect(ws.id)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap flex items-center gap-1 ${
                  active
                    ? 'bg-th-accent text-th-crust font-bold'
                    : 'text-th-subtext hover:bg-th-surface0 hover:text-th-text'
                }`}
              >
                <span>
                  {ws.num} {ws.label}
                </span>
                {sup !== null && (
                  <sup
                    className={`text-[9px] font-bold ${
                      active ? 'text-th-crust/80' : 'text-th-accent'
                    }`}
                  >
                    {sup}
                  </sup>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Center: Prompt path */}
      <div className="hidden xl:flex items-center text-[11px] text-th-overlay truncate">
        <span>
          {githubUsername || 'user'}@simplespy: ~/{activeWs.label}
        </span>
      </div>

      {/* Right: Modules + Window Controls */}
      <div className="flex items-center gap-2 text-[11px] app-no-drag shrink-0">
        {updateStatus.state === 'available' && updateStatus.latestVersion && (
          <>
            <button
              onClick={onOpenUpdates}
              title="Доступно обновление — открыть настройки"
              className="px-2 py-0.5 rounded bg-th-green/15 border border-th-green/40 text-th-green hover:bg-th-green/25 font-bold transition-colors"
            >
              [ ↑ v{updateStatus.latestVersion} ]
            </button>
            <span className="text-th-surface1">│</span>
          </>
        )}
        {(updateStatus.state === 'downloading' || updateStatus.state === 'installing') && (
          <>
            <button
              onClick={onOpenUpdates}
              className="px-2 py-0.5 rounded bg-th-yellow/15 border border-th-yellow/40 text-th-yellow font-bold"
            >
              [ ↓ {updateStatus.percent ?? 0}% ]
            </button>
            <span className="text-th-surface1">│</span>
          </>
        )}
        {isParsing ? (
          <span className="inline-flex items-center gap-1.5 text-th-yellow font-medium">
            <span>{SPINNER_FRAMES[spinIdx]}</span>
            <span>
              парсинг {processedPairs}/{totalPairs} · +{savedCount}
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-th-green">
            <span>●</span>
            <span>idle</span>
          </span>
        )}

        <span className="text-th-surface1">│</span>

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            title="Сменить тему (Ctrl+Shift+T)"
            className="px-2 py-0.5 rounded-md bg-th-surface0/70 hover:bg-th-surface1 text-th-text inline-flex items-center gap-1.5 transition-colors"
          >
            <span className="text-th-accent">◐</span>
            <span>{theme.name}</span>
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-64 rounded-lg border-2 border-th-surface0 bg-th-mantle shadow-2xl p-1.5 z-50">
              <div className="px-2 py-1 text-[10px] text-th-overlay uppercase tracking-wider flex justify-between">
                <span>тема</span>
                <span>Ctrl+Shift+T</span>
              </div>
              <div className="space-y-0.5">
                {THEMES.map((t) => {
                  const isActive = t.id === themeId;
                  const swatches = [
                    t.colors.accent,
                    t.colors.accent2,
                    t.colors.green,
                    t.colors.yellow,
                    t.colors.blue,
                    t.colors.red,
                  ];
                  return (
                    <button
                      key={t.id}
                      onClick={() => {
                        setTheme(t.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full px-2 py-1.5 rounded-md text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-th-surface0 text-th-accent font-bold'
                          : 'text-th-text hover:bg-th-surface0/60'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="w-3 inline-flex justify-center">
                          {isActive ? <Check className="w-3 h-3 text-th-accent" /> : null}
                        </span>
                        <span className="truncate">{t.name}</span>
                      </span>
                      <span className="flex items-center gap-0.5 shrink-0">
                        {swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="w-2.5 h-2.5 rounded-sm border border-black/30"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <span className="text-th-surface1">│</span>

        <span className="text-th-subtext tabular-nums">{clock}</span>

        <span className="text-th-surface1">│</span>

        <div className="flex items-center -mr-1">
          <button
            onClick={() => window.api.window.minimize()}
            title="Свернуть"
            className="w-7 h-6 rounded flex items-center justify-center text-th-subtext hover:bg-th-surface0 hover:text-th-text transition-colors"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            onClick={() => window.api.window.maximize()}
            title="Развернуть"
            className="w-7 h-6 rounded flex items-center justify-center text-th-subtext hover:bg-th-surface0 hover:text-th-text transition-colors"
          >
            <Square className="w-2.5 h-2.5" />
          </button>
          <button
            onClick={() => window.api.window.close()}
            title="Закрыть"
            className="w-7 h-6 rounded flex items-center justify-center text-th-subtext hover:bg-th-red hover:text-th-crust transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    </header>
  );
}
