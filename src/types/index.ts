export type LeadSource = '2gis' | 'yandex';

export type SiteStatus =
  | 'no_site'
  | 'socials_only'
  | 'constructor'
  | 'has_site';

export type CrmStatus =
  | 'new'
  | 'contacted'
  | 'negotiating'
  | 'client'
  | 'rejected';

export interface Lead {
  id: number;
  source: LeadSource;
  external_id: string | null;
  name: string;
  city: string;
  category: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  telegram: string | null;
  whatsapp: string | null;
  vk: string | null;
  instagram: string | null;
  rating: number | null;
  reviews_count: number | null;
  photos: string[];
  site_status: SiteStatus;
  site_constructor: string | null;
  audit_http_status: number | null;
  audit_ssl: boolean | null;
  audit_mobile: boolean | null;
  audit_issues: string[];
  in_base: boolean;
  crm_status: CrmStatus;
  notes: string;
  demo_html: string | null;
  demo_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Touchpoint {
  id: number;
  lead_id: number;
  channel: string;
  message: string;
  created_at: string;
}

export interface Template {
  id: number;
  name: string;
  channel: 'telegram' | 'whatsapp' | 'vk' | 'any';
  body: string;
  created_at: string;
}

export interface AppSettings {
  delayMs: number;
  limitPerPair: number;
  skipDays: number;
  proxyUrl: string;
  headless: boolean;
  briefsDir: string;
  netlifyToken: string;
  netlifySiteId: string;
  githubToken: string;
  githubRepo: string;
  githubUsername: string;
  githubName: string;
  githubAvatar: string;
  cloudflareToken: string;
  cloudflareAccountId: string;
  cloudflareProject: string;
}

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'up_to_date' | 'downloading' | 'installing' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseNotes?: string;
  percent?: number;
  detail?: string;
  error?: string;
}

export interface ParseConfig {
  sources: LeadSource[];
  cities: string[];
  categories: string[];
  limitPerPair: number;
  delayMs: number;
  skipDays: number;
  nearClients: boolean;
  siteFilter?: SiteStatus[];
}

export interface ParseProgress {
  running: boolean;
  currentPair: string;
  processedPairs: number;
  totalPairs: number;
  foundCount: number;
  savedCount: number;
  skippedCount: number;
  log: string;
  error?: string;
}

export interface DemoServiceItem {
  name: string;
  price?: string;
  description?: string;
}

export interface DemoJson {
  headline: string;
  subheadline: string;
  ctaText?: string;
  about?: string;
  services: DemoServiceItem[];
  benefits?: string[];
  accentColor?: string;
}

export interface AnalyticsData {
  totalLeads: number;
  inBaseCount: number;
  bySiteStatus: { status: string; label: string; count: number }[];
  byCrmStatus: { status: string; label: string; count: number }[];
  topCities: { city: string; count: number }[];
  topCategories: { category: string; count: number }[];
}

export interface LeadsFilter {
  search?: string;
  city?: string;
  category?: string;
  siteStatus?: SiteStatus | 'all';
  crmStatus?: CrmStatus | 'all';
  inBaseOnly?: boolean;
  hasTelegram?: boolean;
  hasWhatsapp?: boolean;
  hasVk?: boolean;
  hasInstagram?: boolean;
}

export interface InstallerProgress {
  percent: number;
  copiedFiles: number;
  totalFiles: number;
  currentFile: string;
  log: string;
  level: 'INFO' | 'COPY' | 'OK' | 'ERR';
}

export interface InstallerFinishOptions {
  installDir: string;
  createDesktopShortcut: boolean;
  createStartMenuShortcut: boolean;
  launchAfter: boolean;
}

export interface SimpleSpyApi {
  parser: {
    start: (config: ParseConfig) => Promise<{ ok: boolean; error?: string }>;
    stop: () => Promise<{ ok: boolean }>;
    onLead: (cb: (lead: Lead) => void) => () => void;
    onProgress: (cb: (progress: ParseProgress) => void) => () => void;
    onDone: (cb: (progress: ParseProgress) => void) => () => void;
  };
  leads: {
    list: (filter?: LeadsFilter) => Promise<Lead[]>;
    get: (id: number) => Promise<Lead | null>;
    update: (
      id: number,
      patch: Partial<Pick<Lead, 'in_base' | 'crm_status' | 'notes' | 'demo_html' | 'demo_url'>>
    ) => Promise<Lead | null>;
    delete: (id: number) => Promise<{ ok: boolean }>;
    addToBase: (id: number) => Promise<Lead | null>;
    recheckAudit: (id: number) => Promise<Lead | null>;
    exportCsv: (filter?: LeadsFilter) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  };
  touchpoints: {
    list: (leadId: number) => Promise<Touchpoint[]>;
    add: (leadId: number, channel: string, message: string) => Promise<Touchpoint>;
  };
  templates: {
    list: () => Promise<Template[]>;
    save: (tpl: Omit<Template, 'id' | 'created_at'> & { id?: number }) => Promise<Template>;
    delete: (id: number) => Promise<{ ok: boolean }>;
  };
  demo: {
    buildBrief: (
      leadId: number
    ) => Promise<{ brief: string; jsonPrompt: string; slug: string; suggestedDemoUrl: string }>;
    saveBrief: (leadId: number) => Promise<{ ok: boolean; path?: string; error?: string }>;
    renderJson: (leadId: number, jsonText: string) => Promise<{ ok: boolean; html?: string; error?: string }>;
    saveHtml: (leadId: number, html: string) => Promise<Lead | null>;
    publish: (
      leadId: number,
      provider: 'netlify' | 'github' | 'cloudflare',
      html: string
    ) => Promise<{ ok: boolean; url?: string; error?: string }>;
    exportHtml: (leadId: number, html: string) => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  };
  analytics: {
    get: () => Promise<AnalyticsData>;
  };
  settings: {
    get: () => Promise<AppSettings>;
    save: (settings: Partial<AppSettings>) => Promise<AppSettings>;
    pickFolder: () => Promise<string | null>;
    exportDb: () => Promise<{ ok: boolean; path?: string; canceled?: boolean }>;
  };
  shell: {
    openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  };
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    setIcon: (dataUrl: string) => Promise<void>;
  };
  installer: {
    getDefaultDir: () => Promise<string>;
    pickDir: () => Promise<string | null>;
    start: (installDir: string) => Promise<{ ok: boolean; error?: string }>;
    finish: (opts: InstallerFinishOptions) => Promise<{ ok: boolean; error?: string }>;
    onProgress: (cb: (progress: InstallerProgress) => void) => () => void;
  };
  github: {
    login: (token: string) => Promise<{ ok: boolean; settings?: AppSettings; error?: string }>;
    logout: () => Promise<AppSettings>;
  };
  updater: {
    check: () => Promise<UpdateStatus>;
    downloadAndInstall: () => Promise<{ ok: boolean; error?: string }>;
    getVersion: () => Promise<string>;
    onStatus: (cb: (s: UpdateStatus) => void) => () => void;
  };
}

declare global {
  interface Window {
    api: SimpleSpyApi;
    __setTheme?: (id: string) => void;
    __skipBoot?: () => void;
    __setInstallerStep?: (step: 'welcome' | 'installing' | 'done') => void;
  }
}
