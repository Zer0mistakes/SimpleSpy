import fs from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import type { AppSettings, Lead, LeadSource, ParseConfig, ParseProgress } from '../../src/types';
import { AppDatabase, type UpsertLeadInput } from '../db';
import { auditWebsite } from './auditor';

interface ScrapedItem {
  external_id: string | null;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  website: string | null;
  telegram: string | null;
  whatsapp: string | null;
  vk: string | null;
  instagram: string | null;
  rating: number | null;
  reviews_count: number | null;
  photos: string[];
}

const MODERN_EDGE_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyUrl(
  rawHref: string,
  acc: {
    website: string | null;
    telegram: string | null;
    whatsapp: string | null;
    vk: string | null;
    instagram: string | null;
  }
): void {
  const h = rawHref.trim();
  if (!h || !/^https?:\/\//i.test(h)) return;
  const low = h.toLowerCase();

  // Exclude map platforms' own social accounts and internal links
  if (
    /yandex\.|ya\.ru|2gis\.|doublegis\.|google\.|apple\.com|apps\.apple|play\.google/i.test(low) ||
    /t\.me\/(mapsyandex|twogis|2gis)/i.test(low) ||
    /vk\.(com|ru)\/(yandex|2gis)/i.test(low) ||
    /instagram\.com\/(2gis|yandex)/i.test(low)
  ) {
    return;
  }

  if (/t\.me\/|telegram\.me\//i.test(low)) {
    if (!acc.telegram) acc.telegram = h;
    return;
  }
  if (/wa\.me\/|whatsapp\.com/i.test(low)) {
    if (!acc.whatsapp) acc.whatsapp = h;
    return;
  }
  if (/vk\.(com|ru)\//i.test(low)) {
    if (!acc.vk) acc.vk = h;
    return;
  }
  if (/instagram\.com\//i.test(low)) {
    if (!acc.instagram) acc.instagram = h;
    return;
  }
  if (/ok\.ru|youtube\.com|youtu\.be|tiktok\.com|dzen\.ru/i.test(low)) {
    return;
  }
  if (!acc.website) {
    acc.website = h;
  }
}

async function launchBrowser(settings: AppSettings): Promise<Browser> {
  const launchOpts: Parameters<typeof chromium.launch>[0] = {
    headless: settings.headless,
    args: ['--disable-blink-features=AutomationControlled', '--no-sandbox'],
  };
  if (settings.proxyUrl?.trim()) {
    launchOpts.proxy = { server: settings.proxyUrl.trim() };
  }

  for (const channel of ['msedge', 'chrome'] as const) {
    try {
      return await chromium.launch({ ...launchOpts, channel });
    } catch {
      // try next
    }
  }

  const fallbackPaths = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const exe of fallbackPaths) {
    if (fs.existsSync(exe)) {
      return await chromium.launch({ ...launchOpts, executablePath: exe });
    }
  }

  return await chromium.launch(launchOpts);
}

export class ParserEngine {
  private aborted = false;
  private running = false;
  private browser: Browser | null = null;

  isRunning(): boolean {
    return this.running;
  }

  async stop(): Promise<void> {
    this.aborted = true;
    if (this.browser) {
      try {
        await this.browser.close();
      } catch {
        // ignore
      }
      this.browser = null;
    }
  }

  async start(
    config: ParseConfig,
    db: AppDatabase,
    callbacks: {
      onLead: (lead: Lead) => void;
      onProgress: (progress: ParseProgress) => void;
      onDone: (progress: ParseProgress) => void;
    }
  ): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.aborted = false;

    const settings = db.getSettings();
    const delayMs = Math.max(300, config.delayMs || settings.delayMs || 1000);
    const limit = Math.max(1, config.limitPerPair || settings.limitPerPair || 20);
    const skipDays = config.skipDays ?? settings.skipDays ?? 0;

    const pairs: Array<{
      source: LeadSource;
      city: string;
      category: string;
      coords?: { lat: number; lng: number };
    }> = [];
    const clientCoords = config.nearClients ? db.getClientCoordinates() : [];

    for (const source of config.sources) {
      for (const city of config.cities) {
        for (const category of config.categories) {
          const near = clientCoords.find((c) => c.city.toLowerCase() === city.toLowerCase());
          pairs.push({
            source,
            city,
            category,
            coords: near ? { lat: near.lat, lng: near.lng } : undefined,
          });
        }
      }
    }

    const progress: ParseProgress = {
      running: true,
      currentPair: '',
      processedPairs: 0,
      totalPairs: pairs.length,
      foundCount: 0,
      savedCount: 0,
      skippedCount: 0,
      log: 'Запуск браузера для парсинга...',
    };
    callbacks.onProgress({ ...progress });

    let context: BrowserContext | null = null;

    try {
      this.browser = await launchBrowser(settings);
      context = await this.browser.newContext({
        locale: 'ru-RU',
        viewport: { width: 1366, height: 900 },
        userAgent: MODERN_EDGE_UA,
      });
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      });
      const page = await context.newPage();

      for (const pair of pairs) {
        if (this.aborted) break;
        progress.currentPair = `${pair.source === '2gis' ? '2ГИС' : 'Яндекс.Карты'} · ${pair.city} · ${pair.category}`;
        progress.log = `Поиск: ${progress.currentPair}`;
        callbacks.onProgress({ ...progress });

        const items =
          pair.source === '2gis'
            ? await this.scrape2Gis(page, pair.city, pair.category, limit, delayMs, pair.coords, (msg) => {
                progress.log = msg;
                callbacks.onProgress({ ...progress });
              })
            : await this.scrapeYandex(page, pair.city, pair.category, limit, delayMs, pair.coords, (msg) => {
                progress.log = msg;
                callbacks.onProgress({ ...progress });
              });

        for (const item of items) {
          if (this.aborted) break;
          progress.foundCount += 1;
          progress.log = `Аудит сайта: ${item.name}`;
          callbacks.onProgress({ ...progress });

          const audit = await auditWebsite(item.website);
          if (
            config.siteFilter &&
            config.siteFilter.length > 0 &&
            !config.siteFilter.includes(audit.site_status)
          ) {
            progress.skippedCount += 1;
            progress.log = `Фильтр (${audit.site_status}): пропуск «${item.name}»`;
            callbacks.onProgress({ ...progress });
            continue;
          }
          const payload: UpsertLeadInput = {
            source: pair.source,
            external_id: item.external_id,
            name: item.name,
            city: pair.city,
            category: pair.category,
            address: item.address,
            lat: item.lat,
            lng: item.lng,
            phone: item.phone,
            email: audit.discoveredEmail ?? null,
            website: audit.site_status === 'socials_only' ? null : item.website,
            telegram: item.telegram || audit.discoveredSocials.telegram || null,
            whatsapp: item.whatsapp || audit.discoveredSocials.whatsapp || null,
            vk: item.vk || audit.discoveredSocials.vk || null,
            instagram: item.instagram || audit.discoveredSocials.instagram || null,
            rating: item.rating,
            reviews_count: item.reviews_count,
            photos: item.photos,
            site_status: audit.site_status,
            site_constructor: audit.site_constructor,
            audit_http_status: audit.audit_http_status,
            audit_ssl: audit.audit_ssl,
            audit_mobile: audit.audit_mobile,
            audit_issues: audit.audit_issues,
          };

          const res = db.upsertLead(payload, skipDays);
          if (res.action === 'skipped') {
            progress.skippedCount += 1;
          } else {
            progress.savedCount += 1;
            callbacks.onLead(res.lead);
          }
          callbacks.onProgress({ ...progress });
        }

        progress.processedPairs += 1;
        callbacks.onProgress({ ...progress });
        if (!this.aborted) await sleep(delayMs);
      }
    } catch (err) {
      progress.error = err instanceof Error ? err.message : String(err);
      progress.log = `Ошибка: ${progress.error}`;
    } finally {
      if (context) {
        try {
          await context.close();
        } catch {
          // ignore
        }
      }
      if (this.browser) {
        try {
          await this.browser.close();
        } catch {
          // ignore
        }
        this.browser = null;
      }
      this.running = false;
      progress.running = false;
      progress.log = this.aborted
        ? `Остановлено пользователем. Сохранено: ${progress.savedCount}`
        : progress.error
          ? progress.log
          : `Готово! Найдено: ${progress.foundCount}, сохранено/обновлено: ${progress.savedCount}, пропущено: ${progress.skippedCount}`;
      callbacks.onDone({ ...progress });
    }
  }

  private async scrape2Gis(
    page: Page,
    city: string,
    category: string,
    limit: number,
    delayMs: number,
    coords: { lat: number; lng: number } | undefined,
    onLog: (msg: string) => void
  ): Promise<ScrapedItem[]> {
    const query = encodeURIComponent(`${city} ${category}`);
    const url = coords
      ? `https://2gis.ru/search/${query}?m=${coords.lng}%2C${coords.lat}%2F13`
      : `https://2gis.ru/search/${query}`;

    // Intercept 2GIS catalog JSON API responses directly when available
    const apiCaptured = new Map<string, ScrapedItem>();
    const responseHandler = async (res: import('playwright-core').Response) => {
      const u = res.url();
      if (!u.includes('catalog.api.2gis.com/3.0/items') || res.status() !== 200) return;
      try {
        const json = (await res.json()) as {
          result?: {
            items?: Array<{
              id?: string;
              name?: string;
              address_name?: string;
              point?: { lat?: number; lon?: number };
              reviews?: { general_rating?: number; general_review_count?: number };
              contact_groups?: Array<{
                contacts?: Array<{ type?: string; value?: string; url?: string; text?: string }>;
              }>;
            }>;
          };
        };
        for (const item of json?.result?.items ?? []) {
          if (!item.id || !item.name || apiCaptured.has(item.id)) continue;
          const contacts = {
            website: null as string | null,
            telegram: null as string | null,
            whatsapp: null as string | null,
            vk: null as string | null,
            instagram: null as string | null,
          };
          let phone: string | null = null;
          for (const grp of item.contact_groups ?? []) {
            for (const c of grp.contacts ?? []) {
              if (c.type === 'phone' && !phone) {
                phone = c.text || c.value || null;
              } else if (c.url) {
                classifyUrl(c.url, contacts);
              } else if (c.value && /^https?:\/\//i.test(c.value)) {
                classifyUrl(c.value, contacts);
              }
            }
          }
          apiCaptured.set(item.id, {
            external_id: String(item.id),
            name: item.name,
            address: item.address_name ?? null,
            lat: item.point?.lat ?? null,
            lng: item.point?.lon ?? null,
            phone,
            website: contacts.website,
            telegram: contacts.telegram,
            whatsapp: contacts.whatsapp,
            vk: contacts.vk,
            instagram: contacts.instagram,
            rating: item.reviews?.general_rating ?? null,
            reviews_count: item.reviews?.general_review_count ?? null,
            photos: [],
          });
        }
      } catch {
        // ignore non-json
      }
    };

    page.on('response', responseHandler);
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      await sleep(Math.max(2200, delayMs));

      // Handle /museum redirect if triggered
      if (page.url().includes('/museum')) {
        const proceed = page.locator('a:has-text("Перейти на сайт")').first();
        if (await proceed.isVisible().catch(() => false)) {
          await proceed.click().catch(() => {});
          await sleep(2500);
        }
      }

      if (page.url().includes('captcha.2gis')) {
        onLog('2ГИС запросил капчу — отключите скрытый режим в Настройках или снимите галочку 2ГИС.');
        return [];
      }

      // Scroll results to load items up to limit
      for (let step = 0; step < Math.ceil(limit / 10) + 2; step++) {
        if (this.aborted || apiCaptured.size >= limit) break;
        await page.evaluate(() => {
          const scrollable =
            document.querySelector('[data-scroll="true"]') ||
            document.querySelector('div[class*="scroll"]');
          if (scrollable) scrollable.scrollTop += 900;
          else window.scrollBy(0, 900);
        });
        await sleep(1200);
      }

      if (apiCaptured.size > 0) {
        return Array.from(apiCaptured.values()).slice(0, limit);
      }

      // Fallback: collect /firm/ links and open cards
      const results: ScrapedItem[] = [];
      const seenIds = new Set<string>();
      const links = await page.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/firm/"]'));
        const list: Array<{ href: string; extId: string; text: string }> = [];
        const seen = new Set<string>();
        for (const a of anchors) {
          const href = a.getAttribute('href') || '';
          const match = href.match(/\/firm\/(\d+)/);
          if (!match || seen.has(match[1])) continue;
          seen.add(match[1]);
          list.push({ href, extId: match[1], text: (a.textContent || '').trim() });
        }
        return list;
      });

      for (const link of links.slice(0, limit)) {
        if (this.aborted) break;
        if (seenIds.has(link.extId)) continue;
        seenIds.add(link.extId);
        onLog(`2ГИС: открываю карточку ${link.text || link.extId}...`);
        try {
          const fullUrl = link.href.startsWith('http') ? link.href : `https://2gis.ru${link.href}`;
          await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
          await sleep(Math.max(1000, delayMs));
          if (page.url().includes('captcha.2gis')) {
            onLog('2ГИС запросил капчу — останавливаю сбор 2ГИС.');
            break;
          }
          const parsed = await page.evaluate(() => {
            const name = document.querySelector('h1')?.textContent?.trim() || '';
            const hrefs = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).map(
              (a) => a.href
            );
            const telHref = hrefs.find((h) => h.startsWith('tel:'));
            const phone = telHref ? telHref.replace('tel:', '').trim() : null;
            const addrEl =
              document.querySelector('[data-testid="address"]') ||
              document.querySelector('a[href*="/geo/"]');
            const address = addrEl?.textContent?.trim() || null;
            const urlCoords = window.location.href.match(/[?&]m=([\d.]+)%2C([\d.]+)/i);
            const lng = urlCoords ? Number(urlCoords[1]) : null;
            const lat = urlCoords ? Number(urlCoords[2]) : null;
            const photos = Array.from(document.querySelectorAll<HTMLImageElement>('img'))
              .map((img) => img.src)
              .filter((s) => s.startsWith('http') && /photo|avatars/i.test(s))
              .slice(0, 6);
            return { name, phone, address, hrefs, lat, lng, photos };
          });
          if (!parsed.name) continue;
          const contacts = {
            website: null as string | null,
            telegram: null as string | null,
            whatsapp: null as string | null,
            vk: null as string | null,
            instagram: null as string | null,
          };
          for (const h of parsed.hrefs) classifyUrl(h, contacts);
          results.push({
            external_id: link.extId,
            name: parsed.name,
            address: parsed.address,
            lat: parsed.lat,
            lng: parsed.lng,
            phone: parsed.phone,
            ...contacts,
            rating: null,
            reviews_count: null,
            photos: parsed.photos,
          });
        } catch {
          // continue
        }
      }
      return results;
    } finally {
      page.off('response', responseHandler);
    }
  }

  private async scrapeYandex(
    page: Page,
    city: string,
    category: string,
    limit: number,
    delayMs: number,
    coords: { lat: number; lng: number } | undefined,
    onLog: (msg: string) => void
  ): Promise<ScrapedItem[]> {
    const query = encodeURIComponent(`${city} ${category}`);
    const url = coords
      ? `https://yandex.ru/maps/?text=${query}&ll=${coords.lng}%2C${coords.lat}&z=13`
      : `https://yandex.ru/maps/?text=${query}`;

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await sleep(Math.max(2500, delayMs));

    const isCaptcha = await page.evaluate(() => {
      return (
        window.location.href.includes('showcaptcha') ||
        Boolean(document.querySelector('.CheckboxCaptcha, .SmartCaptcha'))
      );
    });
    if (isCaptcha) {
      onLog('Яндекс.Карты запросили капчу — отключите headless в Настройках или увеличьте паузу.');
      return [];
    }

    // Collect unique /maps/org/<slug>/<id>/ links while scrolling
    const orgMap = new Map<string, { extId: string; href: string; title: string }>();

    for (let step = 0; step < Math.ceil(limit / 6) + 4; step++) {
      if (this.aborted || orgMap.size >= limit) break;

      const found = await page.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/maps/org/"]'));
        const list: Array<{ extId: string; href: string; title: string }> = [];
        for (const a of anchors) {
          const href = a.getAttribute('href') || '';
          const match = href.match(/^\/maps\/org\/[^/]+\/(\d+)\/?$/);
          if (!match) continue;
          const title = (a.textContent || '').trim();
          if (!title || /отзыв|фото|цены|особенности/i.test(title)) continue;
          list.push({ extId: match[1], href, title });
        }
        return list;
      });

      for (const item of found) {
        if (!orgMap.has(item.extId)) {
          orgMap.set(item.extId, item);
        }
      }
      if (orgMap.size >= limit) break;

      await page.evaluate(() => {
        const list = document.querySelector('.scroll__container');
        if (list) list.scrollTop += 1000;
        else window.scrollBy(0, 800);
      });
      await sleep(1100);
    }

    const targets = Array.from(orgMap.values()).slice(0, limit);
    onLog(`Яндекс.Карты: найдено карточек (${targets.length}), собираю контакты...`);

    const results: ScrapedItem[] = [];
    for (const target of targets) {
      if (this.aborted) break;
      try {
        onLog(`Яндекс.Карты: читаю «${target.title}»...`);
        const fullUrl = target.href.startsWith('http')
          ? target.href
          : `https://yandex.ru${target.href}`;
        await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await sleep(Math.max(1200, Math.min(delayMs, 2600)));

        if (page.url().includes('showcaptcha')) {
          onLog('Яндекс.Карты запросили капчу — останавливаю текущий проход.');
          break;
        }

        const parsed = await page.evaluate(() => {
          const name =
            document.querySelector('h1')?.textContent?.trim() ||
            document.querySelector('.orgpage-header-view__header')?.textContent?.trim() ||
            '';

          const address =
            document
              .querySelector(
                '.business-contacts-view__address-link, .orgpage-header-view__address, [itemprop="address"]'
              )
              ?.textContent?.trim() || null;

          const telHref = document.querySelector<HTMLAnchorElement>('a[href^="tel:"]')?.href;
          const phoneMatch = document.body.innerText.match(
            /\+7[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/
          );
          const phone =
            (telHref ? telHref.replace('tel:', '').trim() : null) ||
            document.querySelector('.orgpage-phones-view__phone-number')?.textContent?.trim() ||
            (phoneMatch ? phoneMatch[0] : null);

          const hrefs = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).map(
            (a) => a.href
          );

          const ratingText = document
            .querySelector('.business-rating-badge-view__rating-text')
            ?.textContent?.trim();
          const rating = ratingText ? Number(ratingText.replace(',', '.')) : null;

          const revText =
            document.querySelector('.business-header-rating-view__text')?.textContent || '';
          const revMatch = revText.match(/(\d+)/);
          const reviews_count = revMatch ? Number(revMatch[1]) : null;

          const photos = Array.from(
            document.querySelectorAll<HTMLImageElement>('img.img-with-alt, .media-wrapper img')
          )
            .map((img) => img.src)
            .filter((src) => src.startsWith('http'))
            .slice(0, 6);

          const llMatch = window.location.href.match(/[?&]ll=([\d.]+)%2C([\d.]+)/i);
          const lng = llMatch ? Number(llMatch[1]) : null;
          const lat = llMatch ? Number(llMatch[2]) : null;

          return {
            name,
            address,
            phone,
            hrefs,
            rating,
            reviews_count,
            photos,
            lat,
            lng,
          };
        });

        const contacts = {
          website: null as string | null,
          telegram: null as string | null,
          whatsapp: null as string | null,
          vk: null as string | null,
          instagram: null as string | null,
        };
        for (const h of parsed.hrefs) {
          classifyUrl(h, contacts);
        }

        if (parsed.name || target.title) {
          results.push({
            external_id: target.extId,
            name: parsed.name || target.title,
            address: parsed.address,
            lat: parsed.lat,
            lng: parsed.lng,
            phone: parsed.phone,
            ...contacts,
            rating: Number.isFinite(parsed.rating) ? parsed.rating : null,
            reviews_count: parsed.reviews_count,
            photos: parsed.photos,
          });
        }
      } catch {
        // continue to next org
      }
    }

    return results;
  }
}
