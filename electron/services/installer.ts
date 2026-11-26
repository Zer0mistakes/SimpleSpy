import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { InstallerFinishOptions, InstallerProgress } from '../../src/types';

const execFileAsync = promisify(execFile);

export const GITHUB_REPO = 'Zer0mistakes/SimpleSpy';
export const DIRECT_ZIP_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/SimpleSpy-win-x64.zip`;
export const LATEST_API_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export function getDefaultInstallDir(): string {
  const localAppData =
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'Programs', 'SimpleSpy');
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

async function stopRunningAppInDir(targetDir: string): Promise<void> {
  if (!fs.existsSync(targetDir)) return;
  const normalizedPrefix = path.resolve(targetDir).replace(/[\\/]+$/, '').toLowerCase() + '\\';
  const esc = (s: string) => s.replace(/'/g, "''");
  const ps = [
    `$prefix = '${esc(normalizedPrefix)}';`,
    '$procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.ToLower().StartsWith($prefix) -and $_.ProcessId -ne $PID };',
    'if ($procs) { $procs | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Milliseconds 800 }',
  ].join(' ');

  try {
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      ps,
    ]);
  } catch {
    // Non-fatal: continue with file removal retries if CIM query fails
  }
}

async function removeWithRetry(targetPath: string, appDir: string): Promise<void> {
  const retryCodes = new Set(['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY']);
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await fs.promises.rm(targetPath, { recursive: true, force: true });
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code || '';
      if (!retryCodes.has(code) || attempt === 5) {
        throw err;
      }
      await stopRunningAppInDir(appDir);
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

async function cleanTargetDir(targetDir: string): Promise<void> {
  if (!fs.existsSync(targetDir)) return;
  const resolved = path.resolve(targetDir);
  if (path.dirname(resolved) === resolved) {
    throw new Error(`Отказ от очистки корневого каталога: ${resolved}`);
  }
  const isSafeTarget =
    path.basename(resolved).toLowerCase() === 'simplespy' ||
    fs.existsSync(path.join(resolved, 'SimpleSpy.exe')) ||
    fs.existsSync(path.join(resolved, 'uninstall.cmd'));
  if (!isSafeTarget) return;

  const entries = await fs.promises.readdir(resolved);
  for (const entry of entries) {
    await removeWithRetry(path.join(resolved, entry), resolved);
  }
}

function resolveOfflineSourceDir(): string {
  const exeDir = path.dirname(process.execPath);
  const unpackedFallback = path.join(process.cwd(), 'release', 'win-unpacked');
  if (fs.existsSync(path.join(unpackedFallback, 'SimpleSpy.exe'))) {
    return unpackedFallback;
  }
  return exeDir;
}

async function resolveDownloadInfo(): Promise<{ url: string; tag: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(LATEST_API_URL, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'SimpleSpy-Setup/1.0.0',
        Accept: 'application/vnd.github+json',
      },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        tag_name?: string;
        assets?: Array<{ name?: string; browser_download_url?: string }>;
      };
      const zipAsset = data.assets?.find((a) =>
        a.name?.toLowerCase().endsWith('.zip')
      );
      if (zipAsset?.browser_download_url) {
        return {
          url: zipAsset.browser_download_url,
          tag: data.tag_name || 'latest',
        };
      }
    }
  } catch {
    // Fall back directly to releases/latest/download
  } finally {
    clearTimeout(timer);
  }
  return { url: DIRECT_ZIP_URL, tag: 'latest' };
}

async function downloadPayloadZip(
  url: string,
  destZip: string,
  onProgress: (p: InstallerProgress) => void
): Promise<void> {
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'SimpleSpy-Setup/1.0.0' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} при скачивании с GitHub`);
  }

  const totalBytes = Number(res.headers.get('content-length') || 0);
  const totalMb = totalBytes > 0 ? (totalBytes / 1048576).toFixed(1) : '?';

  const reader = res.body.getReader();
  const fileStream = fs.createWriteStream(destZip);
  let downloaded = 0;
  const startedAt = Date.now();
  let lastEmitAt = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        downloaded += value.byteLength;
        if (!fileStream.write(value)) {
          await new Promise<void>((resolve) => fileStream.once('drain', resolve));
        }
        const now = Date.now();
        if (now - lastEmitAt >= 280) {
          lastEmitAt = now;
          const elapsedSec = Math.max(0.1, (now - startedAt) / 1000);
          const speed = (downloaded / 1048576 / elapsedSec).toFixed(1);
          const dlMb = (downloaded / 1048576).toFixed(1);
          const ratio = totalBytes > 0 ? Math.min(1, downloaded / totalBytes) : 0.5;
          const pct = 5 + Math.round(ratio * 57); // 5% -> 62%
          onProgress({
            percent: pct,
            copiedFiles: Math.round(downloaded / 1048576),
            totalFiles: totalBytes > 0 ? Math.round(totalBytes / 1048576) : 0,
            currentFile: `${dlMb} / ${totalMb} MB (${speed} MB/s)`,
            log: `download: ${dlMb} / ${totalMb} MB · ${speed} MB/s`,
            level: 'COPY',
          });
        }
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      fileStream.on('error', reject);
      fileStream.end(() => resolve());
    });
  }
}

async function extractZip(
  zipPath: string,
  targetDir: string,
  onProgress: (p: InstallerProgress) => void
): Promise<void> {
  await fs.promises.mkdir(targetDir, { recursive: true });
  onProgress({
    percent: 65,
    copiedFiles: 0,
    totalFiles: 0,
    currentFile: 'Распаковка архива...',
    log: 'Распаковка SimpleSpy-win-x64.zip...',
    level: 'INFO',
  });

  const sevenZip = resolve7zaPath();
  if (sevenZip) {
    await execFileAsync(sevenZip, ['x', '-y', `-o${targetDir}`, zipPath], {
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
      `Expand-Archive -LiteralPath '${esc(zipPath)}' -DestinationPath '${esc(targetDir)}' -Force`,
    ]);
  }

  onProgress({
    percent: 93,
    copiedFiles: 1,
    totalFiles: 1,
    currentFile: 'SimpleSpy.exe',
    log: 'Файлы успешно распакованы',
    level: 'OK',
  });
}

function collectFiles(rootDir: string): string[] {
  const out: string[] = [];
  const stack = [rootDir];
  while (stack.length > 0) {
    const dir = stack.pop()!;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const rel = path.relative(rootDir, fullPath);
      const normRel = rel.replace(/\\/g, '/').toLowerCase();
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (
        normRel === 'resources/installer.flag' ||
        normRel === 'resources/7za.exe' ||
        normRel.endsWith('.map') ||
        normRel.endsWith('.tmp')
      ) {
        continue;
      }
      out.push(rel);
    }
  }
  return out;
}

async function offlineCopyFallback(
  targetDir: string,
  onProgress: (p: InstallerProgress) => void
): Promise<void> {
  const proc = process as NodeJS.Process & { noAsar?: boolean };
  const prevNoAsar = proc.noAsar;
  proc.noAsar = true;
  try {
    const sourceDir = resolveOfflineSourceDir();
    if (path.resolve(sourceDir).toLowerCase() === targetDir.toLowerCase()) {
      throw new Error('Нельзя установить поверх запущенного исходного каталога.');
    }
    const files = collectFiles(sourceDir);
    if (files.length === 0) {
      throw new Error(`Локальные файлы не найдены в ${sourceDir}`);
    }
    await fs.promises.mkdir(targetDir, { recursive: true });
    const sourceExeName = path.basename(process.execPath).toLowerCase();
    let copied = 0;
    for (const rel of files) {
      const src = path.join(sourceDir, rel);
      const outRel =
        rel.toLowerCase() === sourceExeName && rel.toLowerCase().endsWith('.exe')
          ? 'SimpleSpy.exe'
          : rel;
      const dst = path.join(targetDir, outRel);
      await fs.promises.mkdir(path.dirname(dst), { recursive: true });
      await fs.promises.copyFile(src, dst);
      copied += 1;
      if (copied % 5 === 0 || copied === files.length) {
        const pct = Math.min(93, 15 + Math.round((copied / files.length) * 78));
        onProgress({
          percent: pct,
          copiedFiles: copied,
          totalFiles: files.length,
          currentFile: outRel,
          log: `copy -> ${outRel}`,
          level: 'COPY',
        });
      }
    }
  } finally {
    proc.noAsar = prevNoAsar;
  }
}

export async function runInstall(
  installDir: string,
  onProgress: (progress: InstallerProgress) => void
): Promise<{ ok: boolean; error?: string }> {
  const targetDir = path.resolve(installDir.trim() || getDefaultInstallDir());
  const tmpZip = path.join(os.tmpdir(), `simplespy-payload-${Date.now()}.zip`);

  try {
    onProgress({
      percent: 1,
      copiedFiles: 0,
      totalFiles: 0,
      currentFile: targetDir,
      log: 'Закрытие запущенной копии SimpleSpy...',
      level: 'INFO',
    });
    await stopRunningAppInDir(targetDir);

    onProgress({
      percent: 2,
      copiedFiles: 0,
      totalFiles: 0,
      currentFile: GITHUB_REPO,
      log: `Проверка последнего релиза github.com/${GITHUB_REPO}...`,
      level: 'INFO',
    });

    let downloadedTag = '';
    let downloadedOk = false;
    try {
      const { url, tag } = await resolveDownloadInfo();
      downloadedTag = tag;
      onProgress({
        percent: 4,
        copiedFiles: 0,
        totalFiles: 0,
        currentFile: tag,
        log: `Скачиваю релиз ${tag} с GitHub...`,
        level: 'INFO',
      });
      await downloadPayloadZip(url, tmpZip, onProgress);
      downloadedOk = true;
    } catch (netErr) {
      const netMsg = netErr instanceof Error ? netErr.message : String(netErr);
      onProgress({
        percent: 10,
        copiedFiles: 0,
        totalFiles: 0,
        currentFile: 'offline-fallback',
        log: `GitHub недоступен (${netMsg}), пробую локальную распаковку...`,
        level: 'INFO',
      });
    }

    try {
      onProgress({
        percent: 63,
        copiedFiles: 0,
        totalFiles: 0,
        currentFile: targetDir,
        log: 'Очистка старых файлов в папке установки...',
        level: 'INFO',
      });
      await stopRunningAppInDir(targetDir);
      await cleanTargetDir(targetDir);

      if (downloadedOk) {
        await extractZip(tmpZip, targetDir, onProgress);
      } else {
        await offlineCopyFallback(targetDir, onProgress);
      }
    } finally {
      if (fs.existsSync(tmpZip)) {
        await fs.promises.unlink(tmpZip).catch(() => {});
      }
    }

    // Ensure installer marker is never left in targetDir
    const targetFlag = path.join(targetDir, 'resources', 'installer.flag');
    if (fs.existsSync(targetFlag)) {
      await fs.promises.unlink(targetFlag).catch(() => {});
    }

    const uninstallCmd = [
      '@echo off',
      'echo Removing SimpleSpy...',
      'reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SimpleSpy" /f >nul 2>&1',
      'del /f /q "%USERPROFILE%\\Desktop\\SimpleSpy.lnk" >nul 2>&1',
      'del /f /q "%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\SimpleSpy.lnk" >nul 2>&1',
      `start "" cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q \\"${targetDir}\\""`,
      '',
    ].join('\r\n');
    await fs.promises.writeFile(path.join(targetDir, 'uninstall.cmd'), uninstallCmd, 'utf8');

    onProgress({
      percent: 97,
      copiedFiles: 1,
      totalFiles: 1,
      currentFile: 'registry',
      log: 'Регистрация приложения в системе (HKCU)...',
      level: 'INFO',
    });

    try {
      const regKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SimpleSpy';
      const exePath = path.join(targetDir, 'SimpleSpy.exe');
      const iconPath = path.join(targetDir, 'resources', 'icon.ico');
      const uninstPath = path.join(targetDir, 'uninstall.cmd');
      const displayVersion = (
        downloadedTag && downloadedTag !== 'latest' ? downloadedTag : '1.1.2'
      ).replace(/^v/i, '');
      await execFileAsync('reg', ['add', regKey, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', 'SimpleSpy', '/f']);
      await execFileAsync('reg', ['add', regKey, '/v', 'DisplayVersion', '/t', 'REG_SZ', '/d', displayVersion, '/f']);
      await execFileAsync('reg', ['add', regKey, '/v', 'Publisher', '/t', 'REG_SZ', '/d', 'SimpleSpy', '/f']);
      await execFileAsync('reg', ['add', regKey, '/v', 'InstallLocation', '/t', 'REG_SZ', '/d', targetDir, '/f']);
      await execFileAsync('reg', ['add', regKey, '/v', 'DisplayIcon', '/t', 'REG_SZ', '/d', fs.existsSync(iconPath) ? iconPath : exePath, '/f']);
      await execFileAsync('reg', ['add', regKey, '/v', 'UninstallString', '/t', 'REG_SZ', '/d', `"${uninstPath}"`, '/f']);
    } catch {
      // Non-fatal
    }

    onProgress({
      percent: 100,
      copiedFiles: 1,
      totalFiles: 1,
      currentFile: 'SimpleSpy.exe',
      log: `Установка завершена в ${targetDir}`,
      level: 'OK',
    });

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    onProgress({
      percent: 0,
      copiedFiles: 0,
      totalFiles: 0,
      currentFile: '',
      log: `Ошибка установки: ${msg}`,
      level: 'ERR',
    });
    return { ok: false, error: msg };
  }
}

async function createShortcut(
  shortcutPath: string,
  targetExe: string,
  workDir: string,
  iconPath: string
): Promise<void> {
  const esc = (s: string) => s.replace(/'/g, "''");
  const ps = [
    "$WshShell = New-Object -ComObject WScript.Shell;",
    `$Shortcut = $WshShell.CreateShortcut('${esc(shortcutPath)}');`,
    `$Shortcut.TargetPath = '${esc(targetExe)}';`,
    `$Shortcut.WorkingDirectory = '${esc(workDir)}';`,
    `$Shortcut.IconLocation = '${esc(iconPath)}';`,
    "$Shortcut.Save();",
  ].join(' ');

  await execFileAsync('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-Command',
    ps,
  ]);
}

export async function finishInstall(
  opts: InstallerFinishOptions
): Promise<{ ok: boolean; error?: string }> {
  try {
    const targetDir = path.resolve(opts.installDir);
    const exePath = path.join(targetDir, 'SimpleSpy.exe');
    const iconCandidate = path.join(targetDir, 'resources', 'icon.ico');
    const iconPath = fs.existsSync(iconCandidate) ? iconCandidate : exePath;

    if (opts.createDesktopShortcut) {
      const desktopLink = path.join(os.homedir(), 'Desktop', 'SimpleSpy.lnk');
      await createShortcut(desktopLink, exePath, targetDir, iconPath).catch(() => {});
    }

    if (opts.createStartMenuShortcut) {
      const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
      const startLink = path.join(
        appData,
        'Microsoft',
        'Windows',
        'Start Menu',
        'Programs',
        'SimpleSpy.lnk'
      );
      await fs.promises.mkdir(path.dirname(startLink), { recursive: true });
      await createShortcut(startLink, exePath, targetDir, iconPath).catch(() => {});
    }

    if (opts.launchAfter && fs.existsSync(exePath)) {
      const child = spawn(exePath, [], {
        cwd: targetDir,
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
