import { useEffect, useRef, useState } from 'react';
import { Minus, X } from 'lucide-react';
import { BackgroundFx } from '../components/BackgroundFx';
import { Pane } from '../components/Pane';
import { MiniEye, TerminalEye } from '../components/TerminalEye';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';
import type { InstallerProgress } from '../types';

type InstallerStep = 'welcome' | 'installing' | 'done';

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

function InstallerShell() {
  const { setTheme } = useTheme();
  const [step, setStep] = useState<InstallerStep>('welcome');
  const [installDir, setInstallDir] = useState('');
  const [progress, setProgress] = useState<InstallerProgress>({
    percent: 0,
    copiedFiles: 0,
    totalFiles: 0,
    currentFile: '',
    log: '',
    level: 'INFO',
  });
  const [logs, setLogs] = useState<Array<{ ts: string; level: InstallerProgress['level']; text: string }>>([
    {
      ts: new Date().toLocaleTimeString('ru-RU', { hour12: false }),
      level: 'INFO',
      text: 'installer ready — ожидание пути установки',
    },
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [spinIdx, setSpinIdx] = useState(0);
  const [typedCmd, setTypedCmd] = useState('');
  const [createDesktopShortcut, setCreateDesktopShortcut] = useState(true);
  const [createStartMenuShortcut, setCreateStartMenuShortcut] = useState(true);
  const [launchAfter, setLaunchAfter] = useState(true);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const fullCmd = './install.sh --target simplespy --theme dracula';

  // Force Dracula default on installer mount
  useEffect(() => {
    setTheme('dracula');
    window.api.installer.getDefaultDir().then(setInstallDir).catch(() => {});
  }, [setTheme]);

  // Typing animation on welcome header
  useEffect(() => {
    let idx = 0;
    const t = window.setInterval(() => {
      idx += 1;
      setTypedCmd(fullCmd.slice(0, idx));
      if (idx >= fullCmd.length) window.clearInterval(t);
    }, 28);
    return () => window.clearInterval(t);
  }, []);

  // Braille spinner while installing
  useEffect(() => {
    if (step !== 'installing') return;
    const t = window.setInterval(() => {
      setSpinIdx((i) => (i + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => window.clearInterval(t);
  }, [step]);

  // Subscribe to installer progress
  useEffect(() => {
    const off = window.api.installer.onProgress((p) => {
      setProgress(p);
      setLogs((prev) => [
        ...prev.slice(-199),
        {
          ts: new Date().toLocaleTimeString('ru-RU', { hour12: false }),
          level: p.level,
          text: p.log,
        },
      ]);
    });
    return () => off();
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs.length]);

  // Expose snapshot hook for automated visual verification
  useEffect(() => {
    window.__setInstallerStep = (targetStep: InstallerStep) => {
      setStep(targetStep);
      if (targetStep === 'installing') {
        setProgress({
          percent: 62,
          copiedFiles: 148,
          totalFiles: 238,
          currentFile: 'resources\\app.asar',
          log: 'copy -> resources\\app.asar',
          level: 'COPY',
        });
        setLogs([
          { ts: '21:35:01', level: 'INFO', text: 'Подготовлено файлов к распаковке: 238' },
          { ts: '21:35:02', level: 'COPY', text: 'copy -> SimpleSpy.exe' },
          { ts: '21:35:03', level: 'COPY', text: 'copy -> ffmpeg.dll' },
          { ts: '21:35:04', level: 'COPY', text: 'copy -> resources\\icon.ico' },
          { ts: '21:35:05', level: 'COPY', text: 'copy -> resources\\app.asar' },
        ]);
      } else if (targetStep === 'done') {
        setProgress({
          percent: 100,
          copiedFiles: 238,
          totalFiles: 238,
          currentFile: 'SimpleSpy.exe',
          log: 'Установка завершена',
          level: 'OK',
        });
      }
    };
    return () => {
      delete window.__setInstallerStep;
    };
  }, []);

  const handlePickDir = async () => {
    const picked = await window.api.installer.pickDir();
    if (picked) setInstallDir(picked);
  };

  const handleStartInstall = async () => {
    setErrorMsg(null);
    setStep('installing');
    const res = await window.api.installer.start(installDir);
    if (res.ok) {
      setTimeout(() => setStep('done'), 450);
    } else {
      setErrorMsg(res.error || 'Не удалось установить приложение');
      setStep('welcome');
    }
  };

  const handleFinish = async () => {
    await window.api.installer.finish({
      installDir,
      createDesktopShortcut,
      createStartMenuShortcut,
      launchAfter,
    });
  };

  const cells = 24;
  const filled = Math.round((progress.percent / 100) * cells);
  const blockBar = `${'█'.repeat(filled)}${'░'.repeat(Math.max(0, cells - filled))}`;

  const levelColor = (lvl: InstallerProgress['level']) => {
    if (lvl === 'OK') return 'text-th-green';
    if (lvl === 'COPY') return 'text-th-cyan';
    if (lvl === 'ERR') return 'text-th-red';
    return 'text-th-blue';
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-th-crust text-th-text overflow-hidden relative select-none">
      <BackgroundFx />

      {/* Frameless Waybar Header */}
      <header className="h-[34px] shrink-0 bg-th-mantle/95 border-b border-th-surface0 px-3 flex items-center justify-between gap-2 app-drag relative z-20">
        <div className="flex items-center gap-2">
          <MiniEye scanning={step === 'installing'} />
          <span className="text-xs font-bold text-th-text">simplespy-setup</span>
          <span className="text-[10px] text-th-overlay">v1.1.2</span>
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          <span
            className={
              step === 'welcome'
                ? 'text-th-accent font-bold'
                : 'text-th-green'
            }
          >
            [1 путь]
          </span>
          <span className="text-th-overlay">→</span>
          <span
            className={
              step === 'installing'
                ? 'text-th-accent font-bold'
                : step === 'done'
                  ? 'text-th-green'
                  : 'text-th-overlay'
            }
          >
            [2 установка]
          </span>
          <span className="text-th-overlay">→</span>
          <span className={step === 'done' ? 'text-th-accent font-bold' : 'text-th-overlay'}>
            [3 готово]
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] app-no-drag">
          <span className="px-2 py-0.5 rounded bg-th-surface0/80 text-th-text inline-flex items-center gap-1">
            <span className="text-th-accent">◐</span> Dracula
          </span>
          <button
            onClick={() => window.api.window.minimize()}
            title="Свернуть"
            className="w-6 h-6 rounded flex items-center justify-center text-th-subtext hover:bg-th-surface0 hover:text-th-text"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            disabled={step === 'installing'}
            onClick={() => window.api.window.close()}
            title="Закрыть"
            className="w-6 h-6 rounded flex items-center justify-center text-th-subtext hover:bg-th-red hover:text-th-crust disabled:opacity-30"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex min-h-0 p-3 gap-3 relative z-10 overflow-hidden">
        {step === 'welcome' && (
          <>
            <Pane
              title="simplespy://eye"
              className="w-[260px] shrink-0"
              bodyClassName="p-4 flex flex-col items-center justify-between"
            >
              <div className="pt-3">
                <TerminalEye size="lg" />
              </div>

              <div className="w-full rounded-lg bg-th-mantle border border-th-surface0 p-3 space-y-1.5 text-[11px]">
                <div className="text-th-accent font-bold pb-1 border-b border-th-surface0">
                  user@simplespy
                </div>
                <div className="flex justify-between">
                  <span className="text-th-subtext">app:</span>
                  <span className="text-th-text font-bold">SimpleSpy 1.1.2</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-th-subtext">theme:</span>
                  <span className="text-th-accent2">Dracula</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-th-subtext">arch:</span>
                  <span className="text-th-cyan">win32-x64</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-th-subtext">sources:</span>
                  <span className="text-th-green">2gis + yandex</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-th-subtext">repo:</span>
                  <span className="text-th-blue truncate">Zer0mistakes/SimpleSpy</span>
                </div>
              </div>
            </Pane>

            <Pane
              title="~/.install/target.conf"
              active
              className="flex-1"
              bodyClassName="p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="rounded-lg bg-th-crust border border-th-surface0 px-3 py-2 text-xs">
                  <span className="text-th-accent font-bold">❯ </span>
                  <span className="text-th-text">{typedCmd}</span>
                  <span className="inline-block w-2 h-3.5 bg-th-accent align-middle ml-1 animate-cursor" />
                </div>

                <div className="space-y-2 text-xs text-th-subtext leading-relaxed">
                  <p className="text-th-text font-bold">
                    Установка SimpleSpy — парсера клиентов из 2ГИС и Яндекс.Карт
                  </p>
                  <p>
                    Установщик скачает свежий релиз из GitHub (<span className="text-th-blue">Zer0mistakes/SimpleSpy</span>),
                    распакует приложение с базой SQLite, аудитом сайтов и брифами под{' '}
                    <span className="text-th-accent">/local-biz-site-builder</span>.
                  </p>
                </div>

                <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-th-subtext font-bold">install_dir =</span>
                    <span className="text-th-green">[✓] путь готов к установке</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={installDir}
                      onChange={(e) => setInstallDir(e.target.value)}
                      className="flex-1 bg-th-crust border border-th-surface0 rounded-lg px-3 py-2 text-xs text-th-text focus:outline-none focus:border-th-accent"
                    />
                    <button
                      onClick={handlePickDir}
                      className="px-3 py-2 rounded-lg bg-th-surface0 hover:bg-th-surface1 text-th-text text-xs font-medium whitespace-nowrap"
                    >
                      [ обзор... ]
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-lg bg-th-red/15 border border-th-red/40 px-3 py-2 text-xs text-th-red">
                    [ERR] {errorMsg}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-th-surface0">
                <button
                  onClick={() => window.api.window.close()}
                  className="px-3 py-2 rounded-lg border border-th-surface0 hover:border-th-red text-th-subtext hover:text-th-red text-xs"
                >
                  [ отмена ]
                </button>

                <button
                  disabled={!installDir.trim()}
                  onClick={handleStartInstall}
                  className="px-5 py-2.5 rounded-lg bg-th-accent hover:bg-th-accent2 disabled:opacity-40 text-th-crust text-xs font-bold transition-colors"
                >
                  ▶ установить SimpleSpy
                </button>
              </div>
            </Pane>
          </>
        )}

        {step === 'installing' && (
          <div className="flex-1 flex flex-col gap-3 min-h-0">
            <Pane
              title="pacman -S simplespy"
              active
              className="shrink-0"
              bodyClassName="p-4 flex items-center gap-5"
            >
              <TerminalEye size="md" scanning />

              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-th-yellow font-bold inline-flex items-center gap-2 truncate">
                    <span>{SPINNER_FRAMES[spinIdx]}</span>
                    <span>
                      {progress.percent < 63
                        ? 'Скачивание релиза с GitHub...'
                        : 'Распаковка SimpleSpy...'}
                    </span>
                  </span>
                  <span className="text-th-subtext tabular-nums shrink-0">
                    {progress.percent}%
                  </span>
                </div>

                <div className="text-xs font-mono text-th-accent whitespace-nowrap">
                  [{blockBar}] {progress.percent}%
                </div>

                <div className="w-full h-2 rounded-full bg-th-crust border border-th-surface0 overflow-hidden">
                  <div
                    className="h-full bg-th-accent transition-all duration-150"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>

                <div className="text-[11px] text-th-overlay truncate">
                  {progress.currentFile ? `file: ${progress.currentFile}` : 'подготовка...'}
                </div>
              </div>
            </Pane>

            <Pane
              title="tail -f install.log"
              className="flex-1"
              bodyClassName="p-3 bg-th-crust/75 font-mono text-[11px] space-y-1"
            >
              {logs.map((line, i) => (
                <div key={i} className="leading-snug break-all">
                  <span className="text-th-overlay">{line.ts} </span>
                  <span className={`font-bold ${levelColor(line.level)}`}>[{line.level}] </span>
                  <span className="text-th-text">{line.text}</span>
                  {i === logs.length - 1 && (
                    <span className="inline-block w-1.5 h-3 bg-th-accent align-middle ml-1 animate-cursor" />
                  )}
                </div>
              ))}
              <div ref={logEndRef} />
            </Pane>
          </div>
        )}

        {step === 'done' && (
          <Pane
            title="install://complete"
            active
            className="flex-1"
            bodyClassName="p-6 flex flex-col justify-between gap-5"
          >
            <div className="flex items-center gap-6 animate-fade-up">
              <div className="shrink-0 rounded-xl bg-th-mantle border border-th-surface0 p-4">
                <TerminalEye size="lg" />
              </div>

              <div className="space-y-2 min-w-0">
                <div className="text-sm font-bold text-th-green">
                  [  OK  ] SimpleSpy успешно установлен!
                </div>
                <div className="text-xs text-th-subtext">
                  Все файлы скопированы и готовы к запуску.
                </div>
                <div className="rounded bg-th-crust border border-th-surface0 px-2.5 py-1.5 text-[11px] text-th-cyan truncate">
                  path: {installDir}
                </div>
              </div>
            </div>

            {/* Final page options: shortcuts + launch after */}
            <div className="space-y-2">
              <div className="text-[11px] text-th-overlay uppercase">финальные опции</div>
              <div className="grid grid-cols-1 gap-2 text-xs">
                <button
                  onClick={() => setCreateDesktopShortcut((v) => !v)}
                  className={`px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    createDesktopShortcut
                      ? 'bg-th-accent/12 border-th-accent text-th-text font-bold'
                      : 'bg-th-mantle border-th-surface0 text-th-subtext'
                  }`}
                >
                  <span>
                    <span className="text-th-accent mr-2">
                      {createDesktopShortcut ? '[x]' : '[ ]'}
                    </span>
                    создать ярлык на рабочем столе
                  </span>
                  <span className="text-[10px] text-th-overlay">Desktop\SimpleSpy.lnk</span>
                </button>

                <button
                  onClick={() => setCreateStartMenuShortcut((v) => !v)}
                  className={`px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    createStartMenuShortcut
                      ? 'bg-th-accent/12 border-th-accent text-th-text font-bold'
                      : 'bg-th-mantle border-th-surface0 text-th-subtext'
                  }`}
                >
                  <span>
                    <span className="text-th-accent mr-2">
                      {createStartMenuShortcut ? '[x]' : '[ ]'}
                    </span>
                    создать ярлык в меню «Пуск»
                  </span>
                  <span className="text-[10px] text-th-overlay">Start Menu</span>
                </button>

                <button
                  onClick={() => setLaunchAfter((v) => !v)}
                  className={`px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    launchAfter
                      ? 'bg-th-green/12 border-th-green/60 text-th-text font-bold'
                      : 'bg-th-mantle border-th-surface0 text-th-subtext'
                  }`}
                >
                  <span>
                    <span className="text-th-green mr-2">
                      {launchAfter ? '[x]' : '[ ]'}
                    </span>
                    запустить SimpleSpy после установки
                  </span>
                  <span className="text-[10px] text-th-green">autorun</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-th-surface0">
              <span className="text-[11px] text-th-overlay">
                user@simplespy:~$ exit 0<span className="inline-block w-1.5 h-3 bg-th-accent align-middle ml-1 animate-cursor" />
              </span>

              <button
                onClick={handleFinish}
                className="px-6 py-2.5 rounded-lg bg-th-accent hover:bg-th-accent2 text-th-crust text-xs font-bold transition-colors"
              >
                ❯ завершить
              </button>
            </div>
          </Pane>
        )}
      </main>
    </div>
  );
}

export function InstallerApp() {
  return (
    <ThemeProvider>
      <InstallerShell />
    </ThemeProvider>
  );
}
