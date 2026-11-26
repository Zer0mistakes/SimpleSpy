import type { ThemeColors } from '../theme/themes';
import type { CrmStatus, Lead, SiteStatus } from '../types';

export const SITE_STATUS_META: Record<
  SiteStatus,
  { label: string; badgeClass: string; colorKey: keyof ThemeColors }
> = {
  no_site: {
    label: '[нет сайта]',
    badgeClass: 'bg-th-red/15 text-th-red border border-th-red/40',
    colorKey: 'red',
  },
  socials_only: {
    label: '[соцсети]',
    badgeClass: 'bg-th-magenta/15 text-th-magenta border border-th-magenta/40',
    colorKey: 'magenta',
  },
  constructor: {
    label: '[конструктор]',
    badgeClass: 'bg-th-yellow/15 text-th-yellow border border-th-yellow/40',
    colorKey: 'yellow',
  },
  has_site: {
    label: '[есть сайт]',
    badgeClass: 'bg-th-green/15 text-th-green border border-th-green/40',
    colorKey: 'green',
  },
};

export const CRM_STATUS_META: Record<CrmStatus, { label: string; className: string }> = {
  new: { label: 'новый', className: 'bg-th-surface0 text-th-subtext border border-th-surface1' },
  contacted: { label: 'написали', className: 'bg-th-blue/15 text-th-blue border border-th-blue/40' },
  negotiating: {
    label: 'переговоры',
    className: 'bg-th-yellow/15 text-th-yellow border border-th-yellow/40',
  },
  client: { label: 'клиент', className: 'bg-th-green/15 text-th-green border border-th-green/40' },
  rejected: { label: 'отказ', className: 'bg-th-red/15 text-th-red border border-th-red/40' },
};

export function interpolateTemplate(body: string, lead: Lead): string {
  const issues = lead.audit_issues.length ? lead.audit_issues.join(', ') : 'нет сайта';
  const demoLink = lead.demo_url || '[ссылка на демо]';
  return body
    .replace(/\{name\}/g, lead.name)
    .replace(/\{city\}/g, lead.city)
    .replace(/\{category\}/g, lead.category)
    .replace(/\{demo_link\}/g, demoLink)
    .replace(/\{site_issues\}/g, issues);
}

export function buildMessengerUrl(
  channel: 'telegram' | 'whatsapp' | 'vk',
  lead: Lead,
  message: string
): string | null {
  const encoded = encodeURIComponent(message);
  if (channel === 'telegram') {
    if (lead.telegram) return lead.telegram;
    if (lead.phone) {
      const digits = lead.phone.replace(/[^\d+]/g, '');
      return `https://t.me/${digits.startsWith('+') ? digits : `+${digits}`}`;
    }
    return null;
  }
  if (channel === 'whatsapp') {
    if (lead.whatsapp) {
      const sep = lead.whatsapp.includes('?') ? '&' : '?';
      return `${lead.whatsapp}${sep}text=${encoded}`;
    }
    if (lead.phone) {
      const digits = lead.phone.replace(/\D/g, '');
      const normalized = digits.startsWith('8') && digits.length === 11 ? `7${digits.slice(1)}` : digits;
      return `https://wa.me/${normalized}?text=${encoded}`;
    }
    return null;
  }
  if (channel === 'vk') {
    return lead.vk || null;
  }
  return null;
}

export function buildMapLinks(lead: Lead): { yandexUrl: string; twoGisUrl: string } {
  const query = encodeURIComponent(`${lead.city} ${lead.name}`.trim());
  const yandexUrl =
    lead.source === 'yandex' && lead.external_id
      ? `https://yandex.ru/maps/org/${lead.external_id}/`
      : `https://yandex.ru/maps/?text=${query}`;
  const twoGisUrl =
    lead.source === '2gis' && lead.external_id
      ? `https://2gis.ru/firm/${lead.external_id}`
      : `https://2gis.ru/search/${query}`;
  return { yandexUrl, twoGisUrl };
}
