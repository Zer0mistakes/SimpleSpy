import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  InstallerFinishOptions,
  InstallerProgress,
  Lead,
  LeadsFilter,
  ParseConfig,
  ParseProgress,
  SimpleSpyApi,
  Template,
  UpdateStatus,
} from '../src/types';

const api: SimpleSpyApi = {
  parser: {
    start: (config: ParseConfig) => ipcRenderer.invoke('parser:start', config),
    stop: () => ipcRenderer.invoke('parser:stop'),
    onLead: (cb: (lead: Lead) => void) => {
      const handler = (_: unknown, lead: Lead) => cb(lead);
      ipcRenderer.on('parser:lead', handler);
      return () => ipcRenderer.removeListener('parser:lead', handler);
    },
    onProgress: (cb: (progress: ParseProgress) => void) => {
      const handler = (_: unknown, progress: ParseProgress) => cb(progress);
      ipcRenderer.on('parser:progress', handler);
      return () => ipcRenderer.removeListener('parser:progress', handler);
    },
    onDone: (cb: (progress: ParseProgress) => void) => {
      const handler = (_: unknown, progress: ParseProgress) => cb(progress);
      ipcRenderer.on('parser:done', handler);
      return () => ipcRenderer.removeListener('parser:done', handler);
    },
  },
  leads: {
    list: (filter?: LeadsFilter) => ipcRenderer.invoke('leads:list', filter),
    get: (id: number) => ipcRenderer.invoke('leads:get', id),
    update: (id, patch) => ipcRenderer.invoke('leads:update', id, patch),
    delete: (id: number) => ipcRenderer.invoke('leads:delete', id),
    addToBase: (id: number) => ipcRenderer.invoke('leads:addToBase', id),
    recheckAudit: (id: number) => ipcRenderer.invoke('leads:recheckAudit', id),
    exportCsv: (filter?: LeadsFilter) => ipcRenderer.invoke('leads:exportCsv', filter),
  },
  touchpoints: {
    list: (leadId: number) => ipcRenderer.invoke('touchpoints:list', leadId),
    add: (leadId: number, channel: string, message: string) =>
      ipcRenderer.invoke('touchpoints:add', leadId, channel, message),
  },
  templates: {
    list: () => ipcRenderer.invoke('templates:list'),
    save: (tpl: Omit<Template, 'id' | 'created_at'> & { id?: number }) =>
      ipcRenderer.invoke('templates:save', tpl),
    delete: (id: number) => ipcRenderer.invoke('templates:delete', id),
  },
  demo: {
    buildBrief: (leadId: number) => ipcRenderer.invoke('demo:buildBrief', leadId),
    saveBrief: (leadId: number) => ipcRenderer.invoke('demo:saveBrief', leadId),
    renderJson: (leadId: number, jsonText: string) => ipcRenderer.invoke('demo:renderJson', leadId, jsonText),
    saveHtml: (leadId: number, html: string) => ipcRenderer.invoke('demo:saveHtml', leadId, html),
    publish: (leadId: number, provider: 'netlify' | 'github' | 'cloudflare', html: string) =>
      ipcRenderer.invoke('demo:publish', leadId, provider, html),
    exportHtml: (leadId: number, html: string) => ipcRenderer.invoke('demo:exportHtml', leadId, html),
  },
  analytics: {
    get: () => ipcRenderer.invoke('analytics:get'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (settings: Partial<AppSettings>) => ipcRenderer.invoke('settings:save', settings),
    pickFolder: () => ipcRenderer.invoke('settings:pickFolder'),
    exportDb: () => ipcRenderer.invoke('settings:exportDb'),
  },
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    setIcon: (dataUrl: string) => ipcRenderer.invoke('window:setIcon', dataUrl),
  },
  installer: {
    getDefaultDir: () => ipcRenderer.invoke('installer:getDefaultDir'),
    pickDir: () => ipcRenderer.invoke('installer:pickDir'),
    start: (installDir: string) => ipcRenderer.invoke('installer:start', installDir),
    finish: (opts: InstallerFinishOptions) => ipcRenderer.invoke('installer:finish', opts),
    onProgress: (cb: (progress: InstallerProgress) => void) => {
      const handler = (_: unknown, progress: InstallerProgress) => cb(progress);
      ipcRenderer.on('installer:progress', handler);
      return () => ipcRenderer.removeListener('installer:progress', handler);
    },
  },
  github: {
    login: (token: string) => ipcRenderer.invoke('github:login', token),
    logout: () => ipcRenderer.invoke('github:logout'),
  },
  updater: {
    check: () => ipcRenderer.invoke('updater:check'),
    downloadAndInstall: () => ipcRenderer.invoke('updater:downloadAndInstall'),
    getVersion: () => ipcRenderer.invoke('updater:getVersion'),
    onStatus: (cb: (s: UpdateStatus) => void) => {
      const handler = (_: unknown, s: UpdateStatus) => cb(s);
      ipcRenderer.on('updater:status', handler);
      return () => ipcRenderer.removeListener('updater:status', handler);
    },
  },
};

contextBridge.exposeInMainWorld('api', api);
