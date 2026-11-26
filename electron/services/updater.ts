import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { UpdateStatus } from '../../src/types';

const execFileAsync = promisify(execFile);

export const UPSTREAM_REPO = 'Zer0mistakes/SimpleSpy';
const LATEST_RELEASE_API = `https://api.github.com/repos/${UPSTREAM_REPO}/releases/latest`;

export function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export async function verifyGitHubToken(
  token: string
): Promise<{ ok: true; login: string; name: string; avatar_url: string } | { ok: false; error: string }> {
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, error: 'Введите GitHub Personal Access Token.' };
  }
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${trimmed}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SimpleSpy',
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.status === 401 ? 'Неверный или просроченный токен (401).' : `GitHub API: HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      login?: string;
      name?: string;
      avatar_url?: string;
    };
    if (!data.login) {
      return { ok: false, error: 'GitHub не вернул логин пользователя.' };
    }
    return {
      ok: true,
      login: data.login,
      name: data.name || data.login,
      avatar_url: data.avatar_url || '',
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

interface ReleaseCheckInternal {
  status: UpdateStatus;
  downloadUrl?: string;
}

export async function checkForUpdates(currentVersion: string): Promise<ReleaseCheckInternal> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(LATEST_RELEASE_API, {
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `SimpleSpy/${currentVersion}`,
      },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        status: {
          state: 'error',
          currentVersion,
          error: `GitHub API вернул HTTP ${res.status}`,
        },
      };
    }

    const json = (await res.json()) as {
      tag_name?: string;
      body?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const latestTag = (json.tag_name || '').replace(/^v/i, '');
    const zipAsset = json.assets?.find(
      (a) => a.name?.toLowerCase() === 'simpleSpy-win-x64.zip'.toLowerCase() || a.name?.toLowerCase().endsWith('.zip')
    );

    if (!latestTag) {
      return {
        status: { state: 'up_to_date', currentVersion },
      };
    }

    if (compareSemver(latestTag, currentVersion) > 0 && zipAsset?.browser_download_url) {
      return {
        status: {
          state: 'available',
          currentVersion,
          latestVersion: latestTag,
          releaseNotes: json.body || '',
        },
        downloadUrl: zipAsset.browser_download_url,
      };
    }

    return {
      status: {
        state: 'up_to_date',
        currentVersion,
        latestVersion: latestTag,
      },
    };
  } catch (err) {
    return {
      status: {
        state: 'error',
        currentVersion,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

function resolve7zaPath(): string | null {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    ...(resourcesPath ? [path.join(resourcesPath, '7za.exe')] : []),
    path.join(process.cwd(), 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe'),
    path.join(__dirname, '..', 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe'),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

async function cleanupOldOtaTempFiles(): Promise<void> {
  try {
    const tmpDir = os.tmpdir();
    const entries = await fs.promises.readdir(tmpDir);
    const now = Date.now();
    for (const name of entries) {
      if (!name.startsWith('simplespy-ota-')) continue;
      const full = path.join(tmpDir, name);
      try {
        const st = await fs.promises.stat(full);
        if (now - st.mtimeMs > 60 * 60 * 1000) {
          await fs.promises.rm(full, { recursive: true, force: true });
        }
      } catch {
        // Ignore individual temp cleanup failures
      }
    }
  } catch {
    // Non-fatal
  }
}

export async function downloadAndApplyUpdate(
  currentVersion: string,
  isPackaged: boolean,
  onStatus: (s: UpdateStatus) => void
): Promise<{ ok: boolean; error?: string }> {
  if (!isPackaged) {
    const err = 'OTA-установка работает в собранном приложении';
    onStatus({ state: 'error', currentVersion, error: err });
    return { ok: false, error: err };
  }

  onStatus({ state: 'checking', currentVersion, detail: 'Проверка релиза...' });
  const checked = await checkForUpdates(currentVersion);
  if (checked.status.state !== 'available' || !checked.downloadUrl) {
    onStatus(checked.status);
    return {
      ok: false,
      error: checked.status.error || 'Доступных обновлений не найдено.',
    };
  }

  await cleanupOldOtaTempFiles();

  const ver = checked.status.latestVersion || 'latest';
  const tmpZip = path.join(os.tmpdir(), `simplespy-ota-${ver}-${Date.now()}.zip`);
  const stageDir = path.join(os.tmpdir(), `simplespy-ota-stage-${ver}-${Date.now()}`);

  try {
    onStatus({
      state: 'downloading',
      currentVersion,
      latestVersion: ver,
      percent: 0,
      detail: 'Подключение к GitHub...',
    });

    const res = await fetch(checked.downloadUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': `SimpleSpy/${currentVersion}` },
    });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status} при скачивании обновления`);
    }

    const totalBytes = Number(res.headers.get('content-length') || 0);
    const totalMb = totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : '?';
    const reader = res.body.getReader();
    const outStream = fs.createWriteStream(tmpZip);
    let downloaded = 0;
    const startedAt = Date.now();
    let lastEmit = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          downloaded += value.byteLength;
          if (!outStream.write(value)) {
            await new Promise<void>((resolve) => outStream.once('drain', resolve));
          }
          const now = Date.now();
          if (now - lastEmit >= 250) {
            lastEmit = now;
            const sec = Math.max(0.1, (now - startedAt) / 1000);
            const speed = (downloaded / 1048576 / sec).toFixed(1);
            const dlMb = (downloaded / 1048576).toFixed(1);
            const pct = totalBytes > 0 ? Math.min(85, Math.round((downloaded / totalBytes) * 85)) : 40;
            onStatus({
              state: 'downloading',
              currentVersion,
              latestVersion: ver,
              percent: pct,
              detail: `${dlMb} / ${totalMb} MB · ${speed} MB/s`,
            });
          }
        }
      }
    } finally {
      await new Promise<void>((resolve, reject) => {
        outStream.on('error', reject);
        outStream.end(() => resolve());
      });
    }

    onStatus({
      state: 'installing',
      currentVersion,
      latestVersion: ver,
      percent: 90,
      detail: 'Распаковка обновления...',
    });

    await fs.promises.mkdir(stageDir, { recursive: true });
    const sevenZip = resolve7zaPath();
    if (sevenZip) {
      await execFileAsync(sevenZip, ['x', '-y', `-o${stageDir}`, tmpZip], {
        maxBuffer: 16 * 1024 * 1024,
      });
    } else {
      const esc = (s: string) => s.replace(/'/g, "''");
      await execFileAsync('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `Expand-Archive -LiteralPath '${esc(tmpZip)}' -DestinationPath '${esc(stageDir)}' -Force`,
      ]);
    }

    await fs.promises.unlink(tmpZip).catch(() => {});
    const flagInStage = path.join(stageDir, 'resources', 'installer.flag');
    if (fs.existsSync(flagInStage)) {
      await fs.promises.unlink(flagInStage).catch(() => {});
    }

    const appDir = path.dirname(process.execPath);
    const exeName = path.basename(process.execPath);
    const normalizedPrefix = path.resolve(appDir).replace(/[\\/]+$/, '').toLowerCase() + '\\';
    const escPs = (s: string) => s.replace(/'/g, "''");
    const psKillCmd = [
      'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command',
      `"$p = '${escPs(normalizedPrefix)}'; Get-CimInstance Win32_Process -EA 0 | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.ToLower().StartsWith($p) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -EA 0 }"`,
    ].join(' ');
    const applyCmdPath = path.join(os.tmpdir(), 'simplespy-apply-ota.cmd');
    const cmdScript = [
      '@echo off',
      'timeout /t 2 /nobreak >nul',
      psKillCmd,
      'timeout /t 1 /nobreak >nul',
      `robocopy "${stageDir}" "${appDir}" /MIR /R:8 /W:1 /NP /NFL /NDL /NJH /NJS /XF uninstall.cmd >nul`,
      `reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SimpleSpy" /v DisplayVersion /t REG_SZ /d "${ver}" /f >nul 2>&1`,
      `rmdir /S /Q "${stageDir}" >nul 2>&1`,
      `start "" "${path.join(appDir, exeName)}"`,
      'del "%~f0" >nul 2>&1',
      '',
    ].join('\r\n');
    await fs.promises.writeFile(applyCmdPath, cmdScript, 'utf8');

    onStatus({
      state: 'installing',
      currentVersion,
      latestVersion: ver,
      percent: 100,
      detail: 'Перезапуск SimpleSpy...',
    });

    const child = spawn('cmd.exe', ['/c', applyCmdPath], {
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
    });
    child.unref();

    return { ok: true };
  } catch (err) {
    await fs.promises.unlink(tmpZip).catch(() => {});
    await fs.promises.rm(stageDir, { recursive: true, force: true }).catch(() => {});
    const msg = err instanceof Error ? err.message : String(err);
    onStatus({ state: 'error', currentVersion, error: msg });
    return { ok: false, error: msg };
  }
}
