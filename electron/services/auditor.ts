import type { SiteStatus } from '../../src/types';

export interface AuditResult {
  site_status: SiteStatus;
  site_constructor: string | null;
  audit_http_status: number | null;
  audit_ssl: boolean | null;
  audit_mobile: boolean | null;
  audit_issues: string[];
  discoveredSocials: {
    telegram?: string;
    whatsapp?: string;
    vk?: string;
    instagram?: string;
  };
  discoveredEmail?: string;
}

const SOCIAL_DOMAINS: Array<{ host: string; key: keyof AuditResult['discoveredSocials'] | 'other' }> = [
  { host: 't.me', key: 'telegram' },
  { host: 'telegram.me', key: 'telegram' },
  { host: 'wa.me', key: 'whatsapp' },
  { host: 'api.whatsapp.com', key: 'whatsapp' },
  { host: 'chat.whatsapp.com', key: 'whatsapp' },
  { host: 'vk.com', key: 'vk' },
  { host: 'vk.ru', key: 'vk' },
  { host: 'instagram.com', key: 'instagram' },
  { host: 'ok.ru', key: 'other' },
  { host: 'youtube.com', key: 'other' },
  { host: 'youtu.be', key: 'other' },
  { host: 'tiktok.com', key: 'other' },
  { host: 'dzen.ru', key: 'other' },
  { host: 'taplink.cc', key: 'other' },
];

const CONSTRUCTOR_RULES: Array<{ name: string; domainPatterns: string[]; htmlPatterns: RegExp[] }> = [
  { name: 'Tilda', domainPatterns: ['tilda.ws', 'tilda.cc'], htmlPatterns: [/tilda-blocks/i, /t-records/i, /static\.tildacdn/i] },
  { name: 'Taplink', domainPatterns: ['taplink.cc', 'taplink.ru'], htmlPatterns: [/taplink/i] },
  { name: 'Nethouse', domainPatterns: ['nethouse.ru'], htmlPatterns: [/nethouse/i] },
  { name: 'Wix', domainPatterns: ['wixsite.com', 'wix.com'], htmlPatterns: [/wix-warmup-data/i, /static\.wixstatic/i] },
  { name: 'LPmotor', domainPatterns: ['lpmotor.ru'], htmlPatterns: [/lpmotor/i] },
  { name: 'Битрикс24', domainPatterns: ['bitrix24.site', 'bitrix24.ru'], htmlPatterns: [/bitrix24\.site/i, /b24-widget/i] },
  { name: 'Flexbe', domainPatterns: ['flexbe.ru'], htmlPatterns: [/flexbe/i] },
  { name: 'uCoz', domainPatterns: ['ucoz.ru', 'ucoz.net'], htmlPatterns: [/ucoz/i] },
  { name: 'Creatium', domainPatterns: ['creatium.io'], htmlPatterns: [/creatium/i] },
  { name: 'Яндекс Бизнес', domainPatterns: ['clients.site', 'turbo.site', 'yclients.com'], htmlPatterns: [/turbo\.site/i] },
];

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export async function auditWebsite(
  rawUrl: string | null | undefined
): Promise<AuditResult> {
  const discoveredSocials: AuditResult['discoveredSocials'] = {};
  if (!rawUrl || !rawUrl.trim()) {
    return {
      site_status: 'no_site',
      site_constructor: null,
      audit_http_status: null,
      audit_ssl: null,
      audit_mobile: null,
      audit_issues: ['Нет сайта'],
      discoveredSocials,
    };
  }

  const urlStr = normalizeUrl(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return {
      site_status: 'no_site',
      site_constructor: null,
      audit_http_status: null,
      audit_ssl: null,
      audit_mobile: null,
      audit_issues: ['Некорректный URL сайта'],
      discoveredSocials,
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

  // Check if URL is purely a social network or Taplink
  for (const s of SOCIAL_DOMAINS) {
    if (host === s.host || host.endsWith(`.${s.host}`)) {
      if (s.key !== 'other') {
        discoveredSocials[s.key] = urlStr;
      }
      if (s.host.startsWith('taplink')) {
        return {
          site_status: 'constructor',
          site_constructor: 'Taplink',
          audit_http_status: 200,
          audit_ssl: parsed.protocol === 'https:',
          audit_mobile: true,
          audit_issues: ['Страница на Taplink вместо полноценного сайта'],
          discoveredSocials,
        };
      }
      return {
        site_status: 'socials_only',
        site_constructor: null,
        audit_http_status: null,
        audit_ssl: null,
        audit_mobile: null,
        audit_issues: ['Только соцсети, нет собственного сайта'],
        discoveredSocials,
      };
    }
  }

  const issues: string[] = [];
  let detectedConstructor: string | null = null;

  for (const rule of CONSTRUCTOR_RULES) {
    if (rule.domainPatterns.some((d) => host === d || host.endsWith(`.${d}`))) {
      detectedConstructor = rule.name;
      break;
    }
  }

  let httpStatus: number | null = null;
  let sslOk: boolean | null = parsed.protocol === 'https:';
  let mobileOk: boolean | null = null;
  let html = '';
  let discoveredEmail: string | undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(urlStr, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    httpStatus = res.status;
    sslOk = res.url.startsWith('https://');
    if (httpStatus >= 400) {
      issues.push(`Ошибка ответа сервера (HTTP ${httpStatus})`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      html = (await res.text()).slice(0, 250_000);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (urlStr.startsWith('https://')) {
      sslOk = false;
      issues.push('Ошибка SSL или сайт недоступен по HTTPS');
      // Fallback check via HTTP
      try {
        const httpFallback = urlStr.replace(/^https:\/\//i, 'http://');
        const c2 = new AbortController();
        const t2 = setTimeout(() => c2.abort(), 6000);
        const r2 = await fetch(httpFallback, { redirect: 'follow', signal: c2.signal });
        clearTimeout(t2);
        httpStatus = r2.status;
        html = (await r2.text()).slice(0, 250_000);
      } catch {
        issues.push('Сайт не открывается');
      }
    } else if (msg.toLowerCase().includes('abort')) {
      issues.push('Превышен таймаут загрузки (>8 сек)');
    } else {
      issues.push('Сайт недоступен');
    }
  } finally {
    clearTimeout(timer);
  }

  if (sslOk === false && !issues.some((i) => i.includes('SSL'))) {
    issues.push('Нет действующего SSL-сертификата (HTTP без HTTPS)');
  }

  if (html) {
    if (!detectedConstructor) {
      for (const rule of CONSTRUCTOR_RULES) {
        if (rule.htmlPatterns.some((re) => re.test(html))) {
          detectedConstructor = rule.name;
          break;
        }
      }
    }

    const hasViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    mobileOk = hasViewport;
    if (!hasViewport) {
      issues.push('Нет мобильной адаптации (отсутствует meta viewport)');
    }

    // Extract socials & email from HTML
    const tgMatch = html.match(/https?:\/\/(?:t\.me|telegram\.me)\/[a-zA-Z0-9_]{3,}/i);
    if (tgMatch) discoveredSocials.telegram = tgMatch[0];

    const waMatch = html.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[a-zA-Z0-9_?=&+]+/i);
    if (waMatch) discoveredSocials.whatsapp = waMatch[0];

    const vkMatch = html.match(/https?:\/\/vk\.(?:com|ru)\/[a-zA-Z0-9_.]+/i);
    if (vkMatch) discoveredSocials.vk = vkMatch[0];

    const igMatch = html.match(/https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9_.]+/i);
    if (igMatch) discoveredSocials.instagram = igMatch[0];

    const mailMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
    if (mailMatch) discoveredEmail = mailMatch[1];
  }

  if (detectedConstructor) {
    issues.unshift(`Сделан на конструкторе (${detectedConstructor})`);
  }

  const site_status: SiteStatus = detectedConstructor ? 'constructor' : 'has_site';
  if (issues.length === 0) {
    issues.push('Критичных проблем не найдено');
  }

  return {
    site_status,
    site_constructor: detectedConstructor,
    audit_http_status: httpStatus,
    audit_ssl: sslOk,
    audit_mobile: mobileOk,
    audit_issues: issues,
    discoveredSocials,
    discoveredEmail,
  };
}
