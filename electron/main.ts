import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron';
import type { AppSettings, InstallerFinishOptions, LeadsFilter, ParseConfig, Template } from '../src/types';
import { AppDatabase } from './db';
import { auditWebsite } from './services/auditor';
import { buildAntigravityBrief, publishDemo, renderDemoFromJson, saveBriefToDisk } from './services/demo';
import { finishInstall, getDefaultInstallDir, runInstall } from './services/installer';
import { ParserEngine } from './services/parser';
import { checkForUpdates, downloadAndApplyUpdate, verifyGitHubToken } from './services/updater';

let mainWindow: BrowserWindow | null = null;
let db: AppDatabase;
const parser = new ParserEngine();

function detectInstallerMode(): boolean {
  if (process.env.SIMPLESPY_INSTALLER_MODE === '1') return true;
  if (process.env.SIMPLESPY_INSTALLER_SNAPSHOT_DIR) return true;
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (app.isPackaged && resourcesPath && fs.existsSync(path.join(resourcesPath, 'installer.flag'))) {
    return true;
  }
  return false;
}

const isInstallerMode = detectInstallerMode();

function resolveIconPath(): string | undefined {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const candidates = [
    path.join(process.cwd(), 'build', 'icon.png'),
    path.join(__dirname, '../build/icon.png'),
    ...(resourcesPath ? [path.join(resourcesPath, 'icon.png')] : []),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function createWindow(): void {
  mainWindow = new BrowserWindow(
    isInstallerMode
      ? {
          width: 820,
          height: 580,
          resizable: false,
          maximizable: false,
          frame: false,
          titleBarStyle: 'hidden',
          backgroundColor: '#191a21',
          icon: resolveIconPath(),
          autoHideMenuBar: true,
          webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
          },
        }
      : {
          width: 1440,
          height: 920,
          minWidth: 1120,
          minHeight: 720,
          frame: false,
          titleBarStyle: 'hidden',
          backgroundColor: '#191a21',
          icon: resolveIconPath(),
          autoHideMenuBar: true,
          webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
          },
        }
  );

  const installerSnapDir = process.env.SIMPLESPY_INSTALLER_SNAPSHOT_DIR;
  if (installerSnapDir) {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        fs.mkdirSync(installerSnapDir, { recursive: true });
        await new Promise((r) => setTimeout(r, 1500));
        await mainWindow?.webContents.executeJavaScript(
          "window.__setInstallerStep && window.__setInstallerStep('installing')"
        );
        await new Promise((r) => setTimeout(r, 600));
        const s2 = await mainWindow?.webContents.capturePage();
        if (s2) fs.writeFileSync(path.join(installerSnapDir, 'step2_installing.png'), s2.toPNG());

        await mainWindow?.webContents.executeJavaScript(
          "window.__setInstallerStep && window.__setInstallerStep('done')"
        );
        await new Promise((r) => setTimeout(r, 600));
        const s3 = await mainWindow?.webContents.capturePage();
        if (s3) fs.writeFileSync(path.join(installerSnapDir, 'step3_done.png'), s3.toPNG());

        await mainWindow?.webContents.executeJavaScript(
          "window.__setInstallerStep && window.__setInstallerStep('welcome')"
        );
        await new Promise((r) => setTimeout(r, 800));
        const s1 = await mainWindow?.webContents.capturePage();
        if (s1) fs.writeFileSync(path.join(installerSnapDir, 'step1_welcome.png'), s1.toPNG());
      } finally {
        app.quit();
      }
    });
  }

  const snapDir = process.env.SIMPLESPY_SNAPSHOT_DIR;
  if (snapDir && !isInstallerMode) {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        fs.mkdirSync(snapDir, { recursive: true });
        await mainWindow?.webContents.executeJavaScript(
          'window.__skipBoot && window.__skipBoot()'
        );
        await new Promise((r) => setTimeout(r, 2500));
        const ids = [
          'catppuccin',
          'tokyonight',
          'gruvbox',
          'nord',
          'dracula',
          'rosepine',
          'everforest',
          'matrix',
        ];
        for (const id of ids) {
          await mainWindow?.webContents.executeJavaScript(
            `window.__setTheme && window.__setTheme('${id}')`
          );
          await new Promise((r) => setTimeout(r, 700));
          const shot = await mainWindow?.webContents.capturePage();
          if (shot) {
            fs.writeFileSync(path.join(snapDir, `${id}.png`), shot.toPNG());
          }
        }
      } finally {
        app.quit();
      }
    });
  }

  if (!isInstallerMode && !snapDir) {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const res = await checkForUpdates(app.getVersion());
        if (res.status.state === 'available') {
          mainWindow?.webContents.send('updater:status', res.status);
        }
      }, 3500);
    });
  }

  const hashSuffix = isInstallerMode ? '#installer' : '';
  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(`${process.env.VITE_DEV_SERVER_URL}${hashSuffix}`);
  } else if (!app.isPackaged && fs.existsSync(path.join(process.cwd(), 'dist', 'index.html')) === false) {
    mainWindow.loadURL(`http://localhost:5173${hashSuffix}`);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'), {
      hash: isInstallerMode ? 'installer' : undefined,
    });
  }
}

app.whenReady().then(async () => {
  if (!isInstallerMode) {
    const dbPath = path.join(app.getPath('userData'), 'simplespy.sqlite');
    db = new AppDatabase(dbPath);
    await db.init();
  }

  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', async () => {
  await parser.stop();
  if (process.platform !== 'darwin') app.quit();
});

function registerIpcHandlers(): void {
  // Parser
  ipcMain.handle('parser:start', async (_e, config: ParseConfig) => {
    if (parser.isRunning()) {
      return { ok: false, error: 'Парсинг уже запущен' };
    }
    parser.start(config, db, {
      onLead: (lead) => mainWindow?.webContents.send('parser:lead', lead),
      onProgress: (progress) => mainWindow?.webContents.send('parser:progress', progress),
      onDone: (progress) => mainWindow?.webContents.send('parser:done', progress),
    });
    return { ok: true };
  });

  ipcMain.handle('parser:stop', async () => {
    await parser.stop();
    return { ok: true };
  });

  // Leads
  ipcMain.handle('leads:list', (_e, filter?: LeadsFilter) => db.listLeads(filter));
  ipcMain.handle('leads:get', (_e, id: number) => db.getLead(id));
  ipcMain.handle('leads:update', (_e, id: number, patch) => db.updateLead(id, patch));
  ipcMain.handle('leads:delete', (_e, id: number) => ({ ok: db.deleteLead(id) }));
  ipcMain.handle('leads:addToBase', (_e, id: number) => db.addToBase(id));

  ipcMain.handle('leads:recheckAudit', async (_e, id: number) => {
    const lead = db.getLead(id);
    if (!lead) return null;
    const audit = await auditWebsite(lead.website);
    return db.updateLead(id, {
      site_status: audit.site_status,
      site_constructor: audit.site_constructor,
      audit_http_status: audit.audit_http_status,
      audit_ssl: audit.audit_ssl,
      audit_mobile: audit.audit_mobile,
      audit_issues: audit.audit_issues,
      telegram: lead.telegram || audit.discoveredSocials.telegram || null,
      whatsapp: lead.whatsapp || audit.discoveredSocials.whatsapp || null,
      vk: lead.vk || audit.discoveredSocials.vk || null,
      instagram: lead.instagram || audit.discoveredSocials.instagram || null,
      email: lead.email || audit.discoveredEmail || null,
    });
  });

  ipcMain.handle('leads:exportCsv', async (_e, filter?: LeadsFilter) => {
    const res = await dialog.showSaveDialog({
      title: 'Экспорт лидов в CSV',
      defaultPath: `simplespy-leads-${new Date().toISOString().slice(0, 10)}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, db.exportCsv(filter), 'utf8');
    return { ok: true, path: res.filePath };
  });

  // Touchpoints
  ipcMain.handle('touchpoints:list', (_e, leadId: number) => db.listTouchpoints(leadId));
  ipcMain.handle('touchpoints:add', (_e, leadId: number, channel: string, message: string) =>
    db.addTouchpoint(leadId, channel, message)
  );

  // Templates
  ipcMain.handle('templates:list', () => db.listTemplates());
  ipcMain.handle('templates:save', (_e, tpl: Omit<Template, 'id' | 'created_at'> & { id?: number }) =>
    db.saveTemplate(tpl)
  );
  ipcMain.handle('templates:delete', (_e, id: number) => ({ ok: db.deleteTemplate(id) }));

  // Demo
  ipcMain.handle('demo:buildBrief', (_e, leadId: number) => {
    const lead = db.getLead(leadId);
    if (!lead) throw new Error('Лид не найден');
    return buildAntigravityBrief(lead, db.getSettings().githubUsername);
  });

  ipcMain.handle('demo:saveBrief', (_e, leadId: number) => {
    const lead = db.getLead(leadId);
    if (!lead) return { ok: false, error: 'Лид не найден' };
    try {
      const filePath = saveBriefToDisk(
        lead,
        db.getSettings().briefsDir,
        db.getSettings().githubUsername
      );
      return { ok: true, path: filePath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('demo:renderJson', (_e, leadId: number, jsonText: string) => {
    const lead = db.getLead(leadId);
    if (!lead) return { ok: false, error: 'Лид не найден' };
    try {
      const html = renderDemoFromJson(lead, jsonText);
      db.updateLead(leadId, { demo_html: html });
      return { ok: true, html };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('demo:saveHtml', (_e, leadId: number, html: string) => {
    return db.updateLead(leadId, { demo_html: html });
  });

  ipcMain.handle(
    'demo:publish',
    async (_e, leadId: number, provider: 'netlify' | 'github' | 'cloudflare', html: string) => {
      const lead = db.getLead(leadId);
      if (!lead) return { ok: false, error: 'Лид не найден' };
      const res = await publishDemo(provider, db.getSettings(), lead, html);
      if (res.ok && res.url) {
        db.updateLead(leadId, { demo_html: html, demo_url: res.url });
      }
      return res;
    }
  );

  ipcMain.handle('demo:exportHtml', async (_e, leadId: number, html: string) => {
    const lead = db.getLead(leadId);
    const res = await dialog.showSaveDialog({
      title: 'Сохранить демо-лендинг',
      defaultPath: `demo-${lead?.id ?? 'site'}.html`,
      filters: [{ name: 'HTML', extensions: ['html'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(res.filePath, html, 'utf8');
    return { ok: true, path: res.filePath };
  });

  // Analytics & Settings
  ipcMain.handle('analytics:get', () => db.getAnalytics());
  ipcMain.handle('settings:get', () => db.getSettings());
  ipcMain.handle('settings:save', (_e, patch: Partial<AppSettings>) => db.saveSettings(patch));
  ipcMain.handle('settings:pickFolder', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });
  ipcMain.handle('settings:exportDb', async () => {
    const res = await dialog.showSaveDialog({
      title: 'Экспорт базы SQLite',
      defaultPath: `simplespy-backup-${new Date().toISOString().slice(0, 10)}.sqlite`,
      filters: [{ name: 'SQLite', extensions: ['sqlite', 'db'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    fs.copyFileSync(db.getDbPath(), res.filePath);
    return { ok: true, path: res.filePath };
  });

  // External links safely
  ipcMain.handle('shell:openExternal', async (_e, rawUrl: string) => {
    try {
      const u = new URL(rawUrl);
      if (!['http:', 'https:', 'tg:', 'mailto:', 'tel:'].includes(u.protocol)) {
        return { ok: false, error: 'Недопустимый протокол ссылки' };
      }
      await shell.openExternal(rawUrl);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Некорректная ссылка' };
    }
  });

  // Frameless window controls
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });
  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });
  ipcMain.handle('window:setIcon', (_e, dataUrl: string) => {
    const img = nativeImage.createFromDataURL(dataUrl);
    if (!img.isEmpty()) mainWindow?.setIcon(img);
  });

  // Installer IPC
  ipcMain.handle('installer:getDefaultDir', () => getDefaultInstallDir());
  ipcMain.handle('installer:pickDir', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Выберите папку установки SimpleSpy',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const picked = res.filePaths[0];
    return path.basename(picked).toLowerCase() === 'simplespy'
      ? picked
      : path.join(picked, 'SimpleSpy');
  });
  ipcMain.handle('installer:start', (_e, installDir: string) =>
    runInstall(installDir, (progress) => {
      mainWindow?.webContents.send('installer:progress', progress);
    })
  );
  ipcMain.handle('installer:finish', async (_e, opts: InstallerFinishOptions) => {
    const res = await finishInstall(opts);
    if (res.ok) {
      setTimeout(() => app.quit(), 120);
    }
    return res;
  });

  // GitHub Auth
  ipcMain.handle('github:login', async (_e, token: string) => {
    const res = await verifyGitHubToken(token);
    if (!res.ok) return { ok: false, error: res.error };
    const updated = db.saveSettings({
      githubToken: token.trim(),
      githubUsername: res.login,
      githubName: res.name,
      githubAvatar: res.avatar_url,
    });
    return { ok: true, settings: updated };
  });

  ipcMain.handle('github:logout', () => {
    return db.saveSettings({
      githubToken: '',
      githubUsername: '',
      githubName: '',
      githubAvatar: '',
    });
  });

  // OTA Updater
  ipcMain.handle('updater:getVersion', () => app.getVersion());
  ipcMain.handle('updater:check', async () => {
    const res = await checkForUpdates(app.getVersion());
    mainWindow?.webContents.send('updater:status', res.status);
    return res.status;
  });
  ipcMain.handle('updater:downloadAndInstall', async () => {
    const res = await downloadAndApplyUpdate(app.getVersion(), app.isPackaged, (status) => {
      mainWindow?.webContents.send('updater:status', status);
    });
    if (res.ok) {
      setTimeout(() => app.quit(), 250);
    }
    return res;
  });
}
