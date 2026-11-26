import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  AnalyticsData,
  AppSettings,
  CrmStatus,
  Lead,
  LeadSource,
  LeadsFilter,
  SiteStatus,
  Template,
  Touchpoint,
} from '../src/types';

export interface UpsertLeadInput {
  source: LeadSource;
  external_id: string | null;
  name: string;
  city: string;
  category: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  telegram?: string | null;
  whatsapp?: string | null;
  vk?: string | null;
  instagram?: string | null;
  rating?: number | null;
  reviews_count?: number | null;
  photos?: string[];
  site_status: SiteStatus;
  site_constructor?: string | null;
  audit_http_status?: number | null;
  audit_ssl?: boolean | null;
  audit_mobile?: boolean | null;
  audit_issues?: string[];
}

const DEFAULT_SETTINGS: AppSettings = {
  delayMs: 1200,
  limitPerPair: 20,
  skipDays: 14,
  proxyUrl: '',
  headless: true,
  briefsDir: '',
  netlifyToken: '',
  netlifySiteId: '',
  githubToken: '',
  githubRepo: '',
  githubUsername: '',
  githubName: '',
  githubAvatar: '',
  cloudflareToken: '',
  cloudflareAccountId: '',
  cloudflareProject: '',
};

let SQL: SqlJsStatic | null = null;

function resolveWasmPath(): string {
  const candidates = [
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(__dirname, '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ];
  try {
    candidates.unshift(require.resolve('sql.js/dist/sql-wasm.wasm'));
  } catch {
    // ignore
  }
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath) {
    candidates.unshift(
      path.join(resourcesPath, 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(resourcesPath, 'sql-wasm.wasm')
    );
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

export class AppDatabase {
  private db!: Database;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  getDbPath(): string {
    return this.dbPath;
  }

  async init(): Promise<void> {
    if (!SQL) {
      const wasmPath = resolveWasmPath();
      const wasmBinary = fs.readFileSync(wasmPath);
      SQL = await initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) });
    }

    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    if (fs.existsSync(this.dbPath)) {
      const fileBuf = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuf);
    } else {
      this.db = new SQL.Database();
    }

    this.createSchema();
    this.seedDefaults();
    this.persist();
  }

  private createSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,
        external_id TEXT,
        name TEXT NOT NULL,
        city TEXT NOT NULL,
        category TEXT NOT NULL,
        address TEXT,
        lat REAL,
        lng REAL,
        phone TEXT,
        email TEXT,
        website TEXT,
        telegram TEXT,
        whatsapp TEXT,
        vk TEXT,
        instagram TEXT,
        rating REAL,
        reviews_count INTEGER,
        photos_json TEXT NOT NULL DEFAULT '[]',
        site_status TEXT NOT NULL DEFAULT 'no_site',
        site_constructor TEXT,
        audit_http_status INTEGER,
        audit_ssl INTEGER,
        audit_mobile INTEGER,
        audit_issues_json TEXT NOT NULL DEFAULT '[]',
        in_base INTEGER NOT NULL DEFAULT 0,
        crm_status TEXT NOT NULL DEFAULT 'new',
        notes TEXT NOT NULL DEFAULT '',
        demo_html TEXT,
        demo_url TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_leads_source_ext ON leads(source, external_id);
      CREATE INDEX IF NOT EXISTS idx_leads_city_cat ON leads(city, category);
      CREATE INDEX IF NOT EXISTS idx_leads_in_base ON leads(in_base);

      CREATE TABLE IF NOT EXISTS touchpoints (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lead_id INTEGER NOT NULL,
        channel TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        channel TEXT NOT NULL DEFAULT 'any',
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS parse_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sources_json TEXT NOT NULL,
        cities_json TEXT NOT NULL,
        categories_json TEXT NOT NULL,
        found_count INTEGER NOT NULL DEFAULT 0,
        saved_count INTEGER NOT NULL DEFAULT 0,
        started_at TEXT NOT NULL,
        finished_at TEXT
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  private seedDefaults(): void {
    const res = this.db.exec('SELECT COUNT(*) as cnt FROM templates');
    const count = Number(res[0]?.values[0]?.[0] ?? 0);
    if (count === 0) {
      const now = new Date().toISOString();
      const defaults: Array<[string, string, string]> = [
        [
          'Тёплый первый контакт (без сайта)',
          'telegram',
          'Добрый день! Изучал {category} в г. {city} и заглянул в вашу карточку «{name}» — отличные оценки и живые отзывы.\n\nЗаметил, что отдельного сайта пока нет, поэтому в качестве примера собрал готовый набросок страницы с вашими услугами и записью в мессенджеры: {demo_link}\n\nПосмотрите в удобное время — если такой формат откликнется, расскажу, как можно запустить его под ваш бизнес.',
        ],
        [
          'Для компаний на конструкторе (Tilda / Яндекс Бизнес)',
          'whatsapp',
          'Здравствуйте! Обратил внимание на «{name}» ({city}) на картах — видно, что клиенты вас хвалят. Заглянул на текущую страницу и набросал альтернативный вариант с расчётом стоимости и удобной записью с телефона: {demo_link}\n\nБуду рад, если посмотрите и поделитесь мнением!',
        ],
        [
          'Короткий заход из ВКонтакте',
          'vk',
          'Привет! Увидел «{name}» ({city}) на картах, впечатлили отзывы гостей. Сделал наглядный пример отдельного сайта с калькулятором услуг и быстрой записью — вот ссылка: {demo_link}. Как вам такой вариант?',
        ],
      ];
      for (const [name, channel, body] of defaults) {
        this.db.run(
          'INSERT INTO templates (name, channel, body, created_at) VALUES (?, ?, ?, ?)',
          [name, channel, body, now]
        );
      }
    }
  }

  persist(): void {
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  private rowToLead(row: Record<string, unknown>): Lead {
    return {
      id: Number(row.id),
      source: row.source as LeadSource,
      external_id: (row.external_id as string | null) ?? null,
      name: String(row.name),
      city: String(row.city),
      category: String(row.category),
      address: (row.address as string | null) ?? null,
      lat: row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
      lng: row.lng !== null && row.lng !== undefined ? Number(row.lng) : null,
      phone: (row.phone as string | null) ?? null,
      email: (row.email as string | null) ?? null,
      website: (row.website as string | null) ?? null,
      telegram: (row.telegram as string | null) ?? null,
      whatsapp: (row.whatsapp as string | null) ?? null,
      vk: (row.vk as string | null) ?? null,
      instagram: (row.instagram as string | null) ?? null,
      rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
      reviews_count: row.reviews_count !== null && row.reviews_count !== undefined ? Number(row.reviews_count) : null,
      photos: safeJsonParse<string[]>(row.photos_json as string, []),
      site_status: (row.site_status as SiteStatus) || 'no_site',
      site_constructor: (row.site_constructor as string | null) ?? null,
      audit_http_status:
        row.audit_http_status !== null && row.audit_http_status !== undefined
          ? Number(row.audit_http_status)
          : null,
      audit_ssl: row.audit_ssl === null || row.audit_ssl === undefined ? null : Boolean(row.audit_ssl),
      audit_mobile: row.audit_mobile === null || row.audit_mobile === undefined ? null : Boolean(row.audit_mobile),
      audit_issues: safeJsonParse<string[]>(row.audit_issues_json as string, []),
      in_base: Boolean(row.in_base),
      crm_status: (row.crm_status as CrmStatus) || 'new',
      notes: String(row.notes ?? ''),
      demo_html: (row.demo_html as string | null) ?? null,
      demo_url: (row.demo_url as string | null) ?? null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    };
  }

  private queryRows(sql: string, params: (string | number | null)[] = []): Record<string, unknown>[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    const rows: Record<string, unknown>[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
  }

  upsertLead(
    input: UpsertLeadInput,
    skipDays = 0
  ): { lead: Lead; action: 'inserted' | 'updated' | 'skipped' } {
    const now = new Date().toISOString();
    let existing: Lead | null = null;

    if (input.external_id) {
      const rows = this.queryRows(
        'SELECT * FROM leads WHERE source = ? AND external_id = ? LIMIT 1',
        [input.source, input.external_id]
      );
      if (rows[0]) existing = this.rowToLead(rows[0]);
    }

    if (!existing) {
      const rows = this.queryRows(
        'SELECT * FROM leads WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND LOWER(TRIM(city)) = LOWER(TRIM(?)) LIMIT 1',
        [input.name, input.city]
      );
      if (rows[0]) existing = this.rowToLead(rows[0]);
    }

    if (existing) {
      if (skipDays > 0) {
        const ageMs = Date.now() - new Date(existing.updated_at).getTime();
        if (ageMs < skipDays * 86_400_000) {
          return { lead: existing, action: 'skipped' };
        }
      }

      this.db.run(
        `UPDATE leads SET
          address = COALESCE(?, address),
          lat = COALESCE(?, lat),
          lng = COALESCE(?, lng),
          phone = COALESCE(?, phone),
          email = COALESCE(?, email),
          website = COALESCE(?, website),
          telegram = COALESCE(?, telegram),
          whatsapp = COALESCE(?, whatsapp),
          vk = COALESCE(?, vk),
          instagram = COALESCE(?, instagram),
          rating = COALESCE(?, rating),
          reviews_count = COALESCE(?, reviews_count),
          photos_json = ?,
          site_status = ?,
          site_constructor = ?,
          audit_http_status = ?,
          audit_ssl = ?,
          audit_mobile = ?,
          audit_issues_json = ?,
          updated_at = ?
        WHERE id = ?`,
        [
          input.address ?? null,
          input.lat ?? null,
          input.lng ?? null,
          input.phone ?? null,
          input.email ?? null,
          input.website ?? null,
          input.telegram ?? null,
          input.whatsapp ?? null,
          input.vk ?? null,
          input.instagram ?? null,
          input.rating ?? null,
          input.reviews_count ?? null,
          JSON.stringify(input.photos?.length ? input.photos : existing.photos),
          input.site_status,
          input.site_constructor ?? null,
          input.audit_http_status ?? null,
          input.audit_ssl === null || input.audit_ssl === undefined ? null : input.audit_ssl ? 1 : 0,
          input.audit_mobile === null || input.audit_mobile === undefined ? null : input.audit_mobile ? 1 : 0,
          JSON.stringify(input.audit_issues ?? []),
          now,
          existing.id,
        ]
      );
      this.persist();
      return { lead: this.getLead(existing.id)!, action: 'updated' };
    }

    this.db.run(
      `INSERT INTO leads (
        source, external_id, name, city, category, address, lat, lng,
        phone, email, website, telegram, whatsapp, vk, instagram,
        rating, reviews_count, photos_json,
        site_status, site_constructor, audit_http_status, audit_ssl, audit_mobile, audit_issues_json,
        in_base, crm_status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'new', '', ?, ?)`,
      [
        input.source,
        input.external_id ?? null,
        input.name,
        input.city,
        input.category,
        input.address ?? null,
        input.lat ?? null,
        input.lng ?? null,
        input.phone ?? null,
        input.email ?? null,
        input.website ?? null,
        input.telegram ?? null,
        input.whatsapp ?? null,
        input.vk ?? null,
        input.instagram ?? null,
        input.rating ?? null,
        input.reviews_count ?? null,
        JSON.stringify(input.photos ?? []),
        input.site_status,
        input.site_constructor ?? null,
        input.audit_http_status ?? null,
        input.audit_ssl === null || input.audit_ssl === undefined ? null : input.audit_ssl ? 1 : 0,
        input.audit_mobile === null || input.audit_mobile === undefined ? null : input.audit_mobile ? 1 : 0,
        JSON.stringify(input.audit_issues ?? []),
        now,
        now,
      ]
    );
    const idRow = this.queryRows('SELECT last_insert_rowid() as id');
    const newId = Number(idRow[0].id);
    this.persist();
    return { lead: this.getLead(newId)!, action: 'inserted' };
  }

  listLeads(filter: LeadsFilter = {}): Lead[] {
    const where: string[] = [];
    const params: (string | number | null)[] = [];

    if (filter.inBaseOnly) {
      where.push('in_base = 1');
    }
    if (filter.city && filter.city !== 'all') {
      where.push('city = ?');
      params.push(filter.city);
    }
    if (filter.category && filter.category !== 'all') {
      where.push('category = ?');
      params.push(filter.category);
    }
    if (filter.siteStatus && filter.siteStatus !== 'all') {
      where.push('site_status = ?');
      params.push(filter.siteStatus);
    }
    if (filter.crmStatus && filter.crmStatus !== 'all') {
      where.push('crm_status = ?');
      params.push(filter.crmStatus);
    }
    if (filter.hasTelegram) where.push("telegram IS NOT NULL AND telegram != ''");
    if (filter.hasWhatsapp) where.push("whatsapp IS NOT NULL AND whatsapp != ''");
    if (filter.hasVk) where.push("vk IS NOT NULL AND vk != ''");
    if (filter.hasInstagram) where.push("instagram IS NOT NULL AND instagram != ''");
    if (filter.search && filter.search.trim()) {
      const q = `%${filter.search.trim().toLowerCase()}%`;
      where.push(
        '(LOWER(name) LIKE ? OR LOWER(COALESCE(address, "")) LIKE ? OR LOWER(COALESCE(phone, "")) LIKE ? OR LOWER(category) LIKE ? OR LOWER(city) LIKE ?)'
      );
      params.push(q, q, q, q, q);
    }

    const sql = `SELECT * FROM leads ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC`;
    return this.queryRows(sql, params).map((r) => this.rowToLead(r));
  }

  getLead(id: number): Lead | null {
    const rows = this.queryRows('SELECT * FROM leads WHERE id = ? LIMIT 1', [id]);
    return rows[0] ? this.rowToLead(rows[0]) : null;
  }

  updateLead(
    id: number,
    patch: Partial<
      Pick<
        Lead,
        | 'in_base'
        | 'crm_status'
        | 'notes'
        | 'demo_html'
        | 'demo_url'
        | 'site_status'
        | 'site_constructor'
        | 'audit_http_status'
        | 'audit_ssl'
        | 'audit_mobile'
        | 'audit_issues'
        | 'telegram'
        | 'whatsapp'
        | 'vk'
        | 'instagram'
        | 'email'
      >
    >
  ): Lead | null {
    const sets: string[] = [];
    const params: (string | number | null)[] = [];

    if (patch.in_base !== undefined) {
      sets.push('in_base = ?');
      params.push(patch.in_base ? 1 : 0);
    }
    if (patch.crm_status !== undefined) {
      sets.push('crm_status = ?');
      params.push(patch.crm_status);
    }
    if (patch.notes !== undefined) {
      sets.push('notes = ?');
      params.push(patch.notes);
    }
    if (patch.demo_html !== undefined) {
      sets.push('demo_html = ?');
      params.push(patch.demo_html);
    }
    if (patch.demo_url !== undefined) {
      sets.push('demo_url = ?');
      params.push(patch.demo_url);
    }
    if (patch.site_status !== undefined) {
      sets.push('site_status = ?');
      params.push(patch.site_status);
    }
    if (patch.site_constructor !== undefined) {
      sets.push('site_constructor = ?');
      params.push(patch.site_constructor);
    }
    if (patch.audit_http_status !== undefined) {
      sets.push('audit_http_status = ?');
      params.push(patch.audit_http_status);
    }
    if (patch.audit_ssl !== undefined) {
      sets.push('audit_ssl = ?');
      params.push(patch.audit_ssl === null ? null : patch.audit_ssl ? 1 : 0);
    }
    if (patch.audit_mobile !== undefined) {
      sets.push('audit_mobile = ?');
      params.push(patch.audit_mobile === null ? null : patch.audit_mobile ? 1 : 0);
    }
    if (patch.audit_issues !== undefined) {
      sets.push('audit_issues_json = ?');
      params.push(JSON.stringify(patch.audit_issues));
    }
    if (patch.telegram !== undefined) {
      sets.push('telegram = ?');
      params.push(patch.telegram);
    }
    if (patch.whatsapp !== undefined) {
      sets.push('whatsapp = ?');
      params.push(patch.whatsapp);
    }
    if (patch.vk !== undefined) {
      sets.push('vk = ?');
      params.push(patch.vk);
    }
    if (patch.instagram !== undefined) {
      sets.push('instagram = ?');
      params.push(patch.instagram);
    }
    if (patch.email !== undefined) {
      sets.push('email = ?');
      params.push(patch.email);
    }

    if (sets.length === 0) return this.getLead(id);
    sets.push('updated_at = ?');
    params.push(new Date().toISOString());
    params.push(id);

    this.db.run(`UPDATE leads SET ${sets.join(', ')} WHERE id = ?`, params);
    this.persist();
    return this.getLead(id);
  }

  deleteLead(id: number): boolean {
    this.db.run('DELETE FROM touchpoints WHERE lead_id = ?', [id]);
    this.db.run('DELETE FROM leads WHERE id = ?', [id]);
    this.persist();
    return true;
  }

  addToBase(id: number): Lead | null {
    return this.updateLead(id, { in_base: true });
  }

  listTouchpoints(leadId: number): Touchpoint[] {
    const rows = this.queryRows(
      'SELECT * FROM touchpoints WHERE lead_id = ? ORDER BY id DESC',
      [leadId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      lead_id: Number(r.lead_id),
      channel: String(r.channel),
      message: String(r.message),
      created_at: String(r.created_at),
    }));
  }

  addTouchpoint(leadId: number, channel: string, message: string): Touchpoint {
    const now = new Date().toISOString();
    this.db.run(
      'INSERT INTO touchpoints (lead_id, channel, message, created_at) VALUES (?, ?, ?, ?)',
      [leadId, channel, message, now]
    );
    const idRow = this.queryRows('SELECT last_insert_rowid() as id');
    const id = Number(idRow[0].id);
    // Move new leads automatically to contacted & in_base when a touchpoint is logged
    const lead = this.getLead(leadId);
    if (lead && (lead.crm_status === 'new' || !lead.in_base)) {
      this.updateLead(leadId, {
        in_base: true,
        crm_status: lead.crm_status === 'new' ? 'contacted' : lead.crm_status,
      });
    } else {
      this.persist();
    }
    return { id, lead_id: leadId, channel, message, created_at: now };
  }

  listTemplates(): Template[] {
    return this.queryRows('SELECT * FROM templates ORDER BY id ASC').map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      channel: r.channel as Template['channel'],
      body: String(r.body),
      created_at: String(r.created_at),
    }));
  }

  saveTemplate(tpl: Omit<Template, 'id' | 'created_at'> & { id?: number }): Template {
    const now = new Date().toISOString();
    if (tpl.id) {
      this.db.run('UPDATE templates SET name = ?, channel = ?, body = ? WHERE id = ?', [
        tpl.name,
        tpl.channel,
        tpl.body,
        tpl.id,
      ]);
      this.persist();
      const row = this.queryRows('SELECT * FROM templates WHERE id = ?', [tpl.id])[0];
      return {
        id: Number(row.id),
        name: String(row.name),
        channel: row.channel as Template['channel'],
        body: String(row.body),
        created_at: String(row.created_at),
      };
    }

    this.db.run(
      'INSERT INTO templates (name, channel, body, created_at) VALUES (?, ?, ?, ?)',
      [tpl.name, tpl.channel, tpl.body, now]
    );
    const id = Number(this.queryRows('SELECT last_insert_rowid() as id')[0].id);
    this.persist();
    return { id, name: tpl.name, channel: tpl.channel, body: tpl.body, created_at: now };
  }

  deleteTemplate(id: number): boolean {
    this.db.run('DELETE FROM templates WHERE id = ?', [id]);
    this.persist();
    return true;
  }

  getSettings(): AppSettings {
    const rows = this.queryRows("SELECT value FROM settings WHERE key = 'app_settings' LIMIT 1");
    if (!rows[0]) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...safeJsonParse<Partial<AppSettings>>(String(rows[0].value), {}) };
  }

  saveSettings(patch: Partial<AppSettings>): AppSettings {
    const merged = { ...this.getSettings(), ...patch };
    this.db.run(
      "INSERT INTO settings (key, value) VALUES ('app_settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [JSON.stringify(merged)]
    );
    this.persist();
    return merged;
  }

  getClientCoordinates(): Array<{ name: string; city: string; lat: number; lng: number }> {
    const rows = this.queryRows(
      "SELECT name, city, lat, lng FROM leads WHERE crm_status = 'client' AND lat IS NOT NULL AND lng IS NOT NULL"
    );
    return rows.map((r) => ({
      name: String(r.name),
      city: String(r.city),
      lat: Number(r.lat),
      lng: Number(r.lng),
    }));
  }

  getAnalytics(): AnalyticsData {
    const totalLeads = Number(this.queryRows('SELECT COUNT(*) as c FROM leads')[0]?.c ?? 0);
    const inBaseCount = Number(this.queryRows('SELECT COUNT(*) as c FROM leads WHERE in_base = 1')[0]?.c ?? 0);

    const siteLabels: Record<string, string> = {
      no_site: 'Без сайта',
      socials_only: 'Только соцсети',
      constructor: 'Конструктор',
      has_site: 'Есть сайт',
    };
    const siteRows = this.queryRows('SELECT site_status, COUNT(*) as count FROM leads GROUP BY site_status');
    const bySiteStatus = ['no_site', 'socials_only', 'constructor', 'has_site'].map((status) => ({
      status,
      label: siteLabels[status],
      count: Number(siteRows.find((r) => r.site_status === status)?.count ?? 0),
    }));

    const crmLabels: Record<string, string> = {
      new: 'Новый',
      contacted: 'Написали',
      negotiating: 'Переговоры',
      client: 'Клиент',
      rejected: 'Отказ',
    };
    const crmRows = this.queryRows(
      'SELECT crm_status, COUNT(*) as count FROM leads WHERE in_base = 1 GROUP BY crm_status'
    );
    const byCrmStatus = ['new', 'contacted', 'negotiating', 'client', 'rejected'].map((status) => ({
      status,
      label: crmLabels[status],
      count: Number(crmRows.find((r) => r.crm_status === status)?.count ?? 0),
    }));

    const topCities = this.queryRows(
      'SELECT city, COUNT(*) as count FROM leads GROUP BY city ORDER BY count DESC LIMIT 8'
    ).map((r) => ({ city: String(r.city), count: Number(r.count) }));

    const topCategories = this.queryRows(
      'SELECT category, COUNT(*) as count FROM leads GROUP BY category ORDER BY count DESC LIMIT 8'
    ).map((r) => ({ category: String(r.category), count: Number(r.count) }));

    return {
      totalLeads,
      inBaseCount,
      bySiteStatus,
      byCrmStatus,
      topCities,
      topCategories,
    };
  }

  exportCsv(filter: LeadsFilter = {}): string {
    const leads = this.listLeads(filter);
    const headers = [
      'ID',
      'Источник',
      'Название',
      'Город',
      'Категория',
      'Адрес',
      'Телефон',
      'Email',
      'Сайт',
      'Статус сайта',
      'Конструктор',
      'Telegram',
      'WhatsApp',
      'VK',
      'Instagram',
      'Рейтинг',
      'Отзывы',
      'В базе',
      'Статус CRM',
      'Демо URL',
      'Заметки',
    ];
    const escape = (val: unknown): string => {
      const str = String(val ?? '').replace(/"/g, '""');
      return `"${str}"`;
    };
    const lines = [headers.map(escape).join(';')];
    for (const l of leads) {
      lines.push(
        [
          l.id,
          l.source,
          l.name,
          l.city,
          l.category,
          l.address,
          l.phone,
          l.email,
          l.website,
          l.site_status,
          l.site_constructor,
          l.telegram,
          l.whatsapp,
          l.vk,
          l.instagram,
          l.rating,
          l.reviews_count,
          l.in_base ? 'Да' : 'Нет',
          l.crm_status,
          l.demo_url,
          l.notes,
        ]
          .map(escape)
          .join(';')
      );
    }
    return '\uFEFF' + lines.join('\r\n');
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
