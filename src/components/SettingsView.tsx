import { useEffect, useState, type CSSProperties } from 'react';
import { hexToRgbTriplet, THEMES } from '../theme/themes';
import { useTheme } from '../theme/ThemeContext';
import type { AppSettings, UpdateStatus } from '../types';
import { Pane } from './Pane';
import { TerminalEye } from './TerminalEye';

interface SettingsViewProps {
  updateStatus: UpdateStatus;
  onSettingsUpdated?: (s: AppSettings) => void;
}

export function SettingsView({ updateStatus, onSettingsUpdated }: SettingsViewProps) {
  const { themeId, setTheme, prefs, setPrefs } = useTheme();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const [ghTokenInput, setGhTokenInput] = useState('');
  const [ghAuthMsg, setGhAuthMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ghLoading, setGhLoading] = useState(false);
  const [otaBusy, setOtaBusy] = useState(false);

  useEffect(() => {
    window.api.settings.get().then((s) => {
      setSettings(s);
      setGhTokenInput(s.githubToken || '');
    });
  }, []);

  if (!settings) {
    return (
      <Pane
        title="~/.config/simplespy/config.toml"
        active
        className="flex-1"
        bodyClassName="flex items-center justify-center text-xs text-th-subtext"
      >
        загрузка настроек...
      </Pane>
    );
  }

  const update = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    setSettings((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleSave = async () => {
    const next = await window.api.settings.save(settings);
    setSettings(next);
    onSettingsUpdated?.(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const handlePickBriefsDir = async () => {
    const folder = await window.api.settings.pickFolder();
    if (folder) update('briefsDir', folder);
  };

  const handleGithubLogin = async () => {
    setGhLoading(true);
    setGhAuthMsg(null);
    try {
      const res = await window.api.github.login(ghTokenInput);
      if (res.ok && res.settings) {
        setSettings(res.settings);
        onSettingsUpdated?.(res.settings);
        setGhAuthMsg({ ok: true, text: `Авторизован как @${res.settings.githubUsername}` });
      } else {
        setGhAuthMsg({ ok: false, text: res.error || 'Ошибка авторизации GitHub' });
      }
    } finally {
      setGhLoading(false);
    }
  };

  const handleGithubLogout = async () => {
    const next = await window.api.github.logout();
    setSettings(next);
    setGhTokenInput('');
    onSettingsUpdated?.(next);
    setGhAuthMsg({ ok: true, text: 'Выход из GitHub аккаунта выполнен' });
  };

  const handleCheckUpdates = async () => {
    setOtaBusy(true);
    try {
      await window.api.updater.check();
    } finally {
      setOtaBusy(false);
    }
  };

  const handleInstallUpdate = async () => {
    setOtaBusy(true);
    try {
      await window.api.updater.downloadAndInstall();
    } finally {
      setOtaBusy(false);
    }
  };

  return (
    <Pane
      title="~/.config/simplespy/config.toml"
      active
      className="flex-1"
      actions={
        <button
          onClick={handleSave}
          className="px-2.5 py-0.5 rounded bg-th-accent hover:bg-th-accent2 text-th-crust text-[11px] font-bold"
        >
          {saved ? '[ saved! ]' : '[ save config ]'}
        </button>
      }
      bodyClassName="p-5"
    >
      <div className="max-w-5xl mx-auto space-y-5 text-xs">
        {/* GitHub Account + OTA Updates top row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* GitHub Auth Card */}
          <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-th-accent">❯ GitHub аккаунт (gh auth)</div>
              <button
                onClick={() =>
                  window.api.shell.openExternal(
                    'https://github.com/settings/tokens/new?scopes=repo,read:user&description=SimpleSpy'
                  )
                }
                className="text-[11px] text-th-blue hover:text-th-cyan"
              >
                [ получить токен ↗ ]
              </button>
            </div>

            {settings.githubUsername ? (
              <div className="flex items-center justify-between gap-3 rounded-lg bg-th-crust border border-th-green/40 px-3 py-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {settings.githubAvatar ? (
                    <img
                      src={settings.githubAvatar}
                      alt={settings.githubUsername}
                      className="w-8 h-8 rounded-md border border-th-surface1 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-md bg-th-surface0 text-th-accent flex items-center justify-center font-bold shrink-0">
                      @
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-th-text truncate">
                      {settings.githubName || settings.githubUsername}
                    </div>
                    <div className="text-[11px] text-th-green truncate">
                      @{settings.githubUsername} · https://{settings.githubUsername.toLowerCase()}.github.io/
                    </div>
                  </div>
                </div>
                <button
                  onClick={handleGithubLogout}
                  className="px-2 py-1 rounded border border-th-red/40 text-th-red hover:bg-th-red/15 text-[11px] shrink-0"
                >
                  [ выйти ]
                </button>
              </div>
            ) : (
              <div className="rounded-lg bg-th-crust border border-th-surface0 px-3 py-2 text-[11px] text-th-subtext">
                не авторизован — укажи токен GitHub, чтобы брифы и промпты подставляли твой{' '}
                <span className="text-th-accent">username.github.io</span>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="password"
                value={ghTokenInput}
                onChange={(e) => setGhTokenInput(e.target.value)}
                placeholder="ghp_... (Personal Access Token)"
                className="flex-1 bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
              <button
                disabled={ghLoading || !ghTokenInput.trim()}
                onClick={handleGithubLogin}
                className="px-3 py-1.5 rounded bg-th-accent hover:bg-th-accent2 disabled:opacity-40 text-th-crust text-[11px] font-bold shrink-0"
              >
                {ghLoading ? '...' : '[ войти через GitHub ]'}
              </button>
            </div>

            <label className="flex items-center justify-between gap-2 text-[11px] pt-1">
              <span className="text-th-subtext">github_username =</span>
              <input
                value={settings.githubUsername}
                onChange={(e) => update('githubUsername', e.target.value)}
                placeholder="без токена можно вписать логин вручную"
                className="w-64 bg-th-crust border border-th-surface0 rounded px-2.5 py-1 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
            </label>

            {ghAuthMsg && (
              <div
                className={`text-[11px] ${
                  ghAuthMsg.ok ? 'text-th-green' : 'text-th-red'
                }`}
              >
                {ghAuthMsg.text}
              </div>
            )}
          </div>

          {/* OTA Updates Card */}
          <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-th-accent">
                  ❯ OTA Обновления (GitHub Releases)
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded bg-th-crust border border-th-surface0 text-th-cyan">
                  v{updateStatus.currentVersion}
                </span>
              </div>

              <div className="rounded-lg bg-th-crust border border-th-surface0 p-2.5 space-y-1.5 text-[11px]">
                {updateStatus.state === 'idle' && (
                  <div className="text-th-subtext">
                    источник: <span className="text-th-text">Zer0mistakes/SimpleSpy</span>
                  </div>
                )}
                {updateStatus.state === 'checking' && (
                  <div className="text-th-yellow">проверяю последний релиз на GitHub...</div>
                )}
                {updateStatus.state === 'up_to_date' && (
                  <div className="text-th-green">
                    [✓] установлена актуальная версия (v{updateStatus.latestVersion || updateStatus.currentVersion})
                  </div>
                )}
                {updateStatus.state === 'available' && (
                  <div className="space-y-1">
                    <div className="text-th-green font-bold">
                      [↑] доступна новая версия v{updateStatus.latestVersion}!
                    </div>
                    {updateStatus.releaseNotes && (
                      <div className="text-th-subtext line-clamp-2">{updateStatus.releaseNotes}</div>
                    )}
                  </div>
                )}
                {(updateStatus.state === 'downloading' || updateStatus.state === 'installing') && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-th-yellow">
                      <span>{updateStatus.detail || 'обновление...'}</span>
                      <span>{updateStatus.percent ?? 0}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-th-mantle overflow-hidden">
                      <div
                        className="h-full bg-th-accent transition-all duration-150"
                        style={{ width: `${updateStatus.percent ?? 0}%` }}
                      />
                    </div>
                  </div>
                )}
                {updateStatus.state === 'error' && (
                  <div className="text-th-red">[ERR] {updateStatus.error}</div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                disabled={otaBusy || updateStatus.state === 'downloading' || updateStatus.state === 'installing'}
                onClick={handleCheckUpdates}
                className="px-3 py-1.5 rounded bg-th-surface0 hover:bg-th-surface1 disabled:opacity-40 text-th-text text-[11px]"
              >
                [ проверить обновления ]
              </button>

              {updateStatus.state === 'available' && (
                <button
                  disabled={otaBusy}
                  onClick={handleInstallUpdate}
                  className="flex-1 px-3 py-1.5 rounded bg-th-green hover:bg-th-cyan disabled:opacity-40 text-th-crust text-[11px] font-bold"
                >
                  ▶ обновить до v{updateStatus.latestVersion}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Rice / Theme section */}
        <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="text-xs font-bold text-th-accent">❯ Внешний вид · rice</div>
              <div className="text-[11px] text-th-subtext">
                Горячая клавиша смены темы: Ctrl+Shift+T · рабочие столы: Ctrl+1..6
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {THEMES.map((t) => {
              const active = t.id === themeId;
              const previewVars = {
                '--c-accent': hexToRgbTriplet(t.colors.accent),
                '--c-accent2': hexToRgbTriplet(t.colors.accent2),
              } as CSSProperties;
              const swatches = [
                t.colors.crust,
                t.colors.base,
                t.colors.accent,
                t.colors.accent2,
                t.colors.red,
                t.colors.green,
                t.colors.yellow,
                t.colors.cyan,
              ];
              return (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  style={{
                    ...previewVars,
                    backgroundColor: t.colors.crust,
                    borderColor: active ? t.colors.accent : t.colors.surface0,
                  }}
                  className={`rounded-lg border-2 p-2.5 text-left transition-all flex flex-col gap-2 ${
                    active ? 'ring-1 ring-th-accent/40' : 'hover:opacity-95'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-[11px] font-bold truncate"
                      style={{ color: t.colors.text }}
                    >
                      {t.name}
                    </span>
                    {active && (
                      <span
                        className="text-[10px] font-bold"
                        style={{ color: t.colors.accent }}
                      >
                        [✓]
                      </span>
                    )}
                  </div>

                  <div className="flex justify-center py-1">
                    <TerminalEye size="md" forceLid={0} />
                  </div>

                  <div className="grid grid-cols-8 gap-1 pt-1">
                    {swatches.map((hex, i) => (
                      <span
                        key={i}
                        className="h-2.5 rounded-sm border border-black/30"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Toggles + background */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-th-surface0">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setPrefs({ bootAnimation: !prefs.bootAnimation })}
                className={`px-2.5 py-1.5 rounded border text-[11px] font-medium ${
                  prefs.bootAnimation
                    ? 'bg-th-green/15 text-th-green border-th-green/40'
                    : 'bg-th-crust text-th-subtext border-th-surface0'
                }`}
              >
                {prefs.bootAnimation ? '[x]' : '[ ]'} boot_animation
              </button>
              <button
                onClick={() => setPrefs({ crt: !prefs.crt })}
                className={`px-2.5 py-1.5 rounded border text-[11px] font-medium ${
                  prefs.crt
                    ? 'bg-th-green/15 text-th-green border-th-green/40'
                    : 'bg-th-crust text-th-subtext border-th-surface0'
                }`}
              >
                {prefs.crt ? '[x]' : '[ ]'} crt_scanlines
              </button>
              <button
                onClick={() => setPrefs({ blur: !prefs.blur })}
                className={`px-2.5 py-1.5 rounded border text-[11px] font-medium ${
                  prefs.blur
                    ? 'bg-th-green/15 text-th-green border-th-green/40'
                    : 'bg-th-crust text-th-subtext border-th-surface0'
                }`}
              >
                {prefs.blur ? '[x]' : '[ ]'} window_blur
              </button>
            </div>

            <div className="flex items-center justify-end gap-1.5 text-[11px]">
              <span className="text-th-subtext">background =</span>
              {(['none', 'grid', 'matrix'] as const).map((bg) => (
                <button
                  key={bg}
                  onClick={() => setPrefs({ background: bg })}
                  className={`px-2.5 py-1 rounded border ${
                    prefs.background === bg
                      ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                      : 'bg-th-crust text-th-subtext border-th-surface0'
                  }`}
                >
                  {bg}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Parser + Hosting 2-column grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="space-y-4">
            <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 space-y-3">
              <div className="text-[11px] text-th-overlay uppercase">парсер и браузер</div>
              <div className="grid grid-cols-3 gap-2.5">
                <label className="space-y-1 text-[11px]">
                  <span className="text-th-subtext">delay_ms</span>
                  <input
                    type="number"
                    value={settings.delayMs}
                    onChange={(e) => update('delayMs', Number(e.target.value) || 1000)}
                    className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-th-text focus:outline-none focus:border-th-accent"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-th-subtext">limit</span>
                  <input
                    type="number"
                    value={settings.limitPerPair}
                    onChange={(e) => update('limitPerPair', Number(e.target.value) || 20)}
                    className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-th-text focus:outline-none focus:border-th-accent"
                  />
                </label>
                <label className="space-y-1 text-[11px]">
                  <span className="text-th-subtext">skip_days</span>
                  <input
                    type="number"
                    value={settings.skipDays}
                    onChange={(e) => update('skipDays', Number(e.target.value) || 0)}
                    className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-th-text focus:outline-none focus:border-th-accent"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-[11px]">
                <span className="text-th-subtext">proxy (http://user:pass@ip:port)</span>
                <input
                  value={settings.proxyUrl}
                  onChange={(e) => update('proxyUrl', e.target.value)}
                  placeholder="без прокси"
                  className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-th-text focus:outline-none focus:border-th-accent"
                />
              </label>

              <label className="flex items-start gap-2 text-[11px] text-th-subtext cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={settings.headless}
                  onChange={(e) => update('headless', e.target.checked)}
                  className="mt-0.5 accent-th-accent"
                />
                <span>
                  headless = true (отключите, если нужно видеть окно браузера или пройти капчу)
                </span>
              </label>
            </div>

            <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 space-y-2.5">
              <div className="text-[11px] text-th-overlay uppercase">папка брифов antigravity</div>
              <div className="flex gap-2">
                <input
                  value={settings.briefsDir}
                  onChange={(e) => update('briefsDir', e.target.value)}
                  placeholder="./briefs"
                  className="flex-1 bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
                />
                <button
                  onClick={handlePickBriefsDir}
                  className="px-3 py-1.5 rounded bg-th-surface0 hover:bg-th-surface1 text-[11px] text-th-text"
                >
                  [ выбрать ]
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-th-text">backup sqlite</div>
                <div className="text-[11px] text-th-subtext">экспорт локальной базы в файл</div>
              </div>
              <button
                onClick={() => window.api.settings.exportDb()}
                className="px-3 py-1.5 rounded bg-th-surface0 hover:bg-th-surface1 text-[11px] text-th-text"
              >
                [ .sqlite ]
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-th-mantle border border-th-surface0 p-4 space-y-3.5">
            <div className="text-[11px] text-th-overlay uppercase">деплой демо-сайтов</div>

            <div className="space-y-2 border-b border-th-surface0 pb-3">
              <div className="text-xs font-bold text-th-text">Netlify</div>
              <input
                type="password"
                value={settings.netlifyToken}
                onChange={(e) => update('netlifyToken', e.target.value)}
                placeholder="Netlify Personal Access Token"
                className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
              <input
                value={settings.netlifySiteId}
                onChange={(e) => update('netlifySiteId', e.target.value)}
                placeholder="Site ID (пусто = создавать автоматически)"
                className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
            </div>

            <div className="space-y-2 border-b border-th-surface0 pb-3">
              <div className="text-xs font-bold text-th-text">GitHub Pages</div>
              <input
                type="password"
                value={settings.githubToken}
                onChange={(e) => update('githubToken', e.target.value)}
                placeholder="GitHub Personal Access Token"
                className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
              <input
                value={settings.githubRepo}
                onChange={(e) => update('githubRepo', e.target.value)}
                placeholder="owner/repo"
                className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-th-text">Cloudflare Pages</div>
              <input
                type="password"
                value={settings.cloudflareToken}
                onChange={(e) => update('cloudflareToken', e.target.value)}
                placeholder="API Token"
                className="w-full bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={settings.cloudflareAccountId}
                  onChange={(e) => update('cloudflareAccountId', e.target.value)}
                  placeholder="Account ID"
                  className="bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
                />
                <input
                  value={settings.cloudflareProject}
                  onChange={(e) => update('cloudflareProject', e.target.value)}
                  placeholder="Project Name"
                  className="bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Pane>
  );
}
