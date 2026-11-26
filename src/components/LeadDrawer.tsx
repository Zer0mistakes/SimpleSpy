import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { RefreshCw, Trash2, X } from 'lucide-react';
import { useTheme } from '../theme/ThemeContext';
import type { CrmStatus, Lead, Template, Touchpoint } from '../types';
import {
  buildMapLinks,
  buildMessengerUrl,
  CRM_STATUS_META,
  interpolateTemplate,
  SITE_STATUS_META,
} from '../utils/format';
import { Pane } from './Pane';

interface LeadDrawerProps {
  lead: Lead;
  templates: Template[];
  onClose: () => void;
  onUpdateLead: (
    id: number,
    patch: Partial<Pick<Lead, 'in_base' | 'crm_status' | 'notes'>>
  ) => Promise<void>;
  onRecheckAudit: (id: number) => Promise<void>;
  onDeleteLead: (id: number) => Promise<void>;
  onOpenDemo: (lead: Lead) => void;
}

export function LeadDrawer({
  lead,
  templates,
  onClose,
  onUpdateLead,
  onRecheckAudit,
  onDeleteLead,
  onOpenDemo,
}: LeadDrawerProps) {
  const { theme } = useTheme();
  const [notes, setNotes] = useState(lead.notes);
  const [touchpoints, setTouchpoints] = useState<Touchpoint[]>([]);
  const [selectedTplId, setSelectedTplId] = useState<number>(templates[0]?.id ?? 0);
  const [messageText, setMessageText] = useState('');
  const [auditing, setAuditing] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    setNotes(lead.notes);
    window.api.touchpoints.list(lead.id).then(setTouchpoints);
  }, [lead.id, lead.notes]);

  useEffect(() => {
    const tpl = templates.find((t) => t.id === selectedTplId) ?? templates[0];
    if (tpl) {
      setMessageText(interpolateTemplate(tpl.body, lead));
    }
  }, [lead, selectedTplId, templates]);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }
    if (lead.lat === null || lead.lng === null) return;

    const map = L.map(mapContainerRef.current, {
      center: [lead.lat, lead.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);
    L.circleMarker([lead.lat, lead.lng], {
      radius: 8,
      color: theme.colors.accent,
      fillColor: theme.colors.accent2,
      fillOpacity: 0.92,
    }).addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [lead.id, lead.lat, lead.lng, theme.colors.accent, theme.colors.accent2]);

  const openExternal = (url: string | null) => {
    if (!url) return;
    window.api.shell.openExternal(url);
  };

  const handleSendOutreach = async (channel: 'telegram' | 'whatsapp' | 'vk') => {
    await navigator.clipboard.writeText(messageText);
    await window.api.touchpoints.add(lead.id, channel, messageText);
    const updated = await window.api.touchpoints.list(lead.id);
    setTouchpoints(updated);
    const url = buildMessengerUrl(channel, lead, messageText);
    if (url) openExternal(url);
  };

  const siteMeta = SITE_STATUS_META[lead.site_status];
  const { yandexUrl, twoGisUrl } = buildMapLinks(lead);
  const mapButtons =
    lead.source === '2gis'
      ? [
          {
            key: '2gis',
            url: twoGisUrl,
            label: '● 2гис ↗',
            className: 'bg-th-green/10 border-th-green/35 text-th-green hover:bg-th-green/20',
          },
          {
            key: 'yandex',
            url: yandexUrl,
            label: 'яндекс.карты ↗',
            className: 'bg-th-yellow/10 border-th-yellow/35 text-th-yellow hover:bg-th-yellow/20',
          },
        ]
      : [
          {
            key: 'yandex',
            url: yandexUrl,
            label: `${lead.source === 'yandex' ? '● ' : ''}яндекс.карты ↗`,
            className: 'bg-th-yellow/10 border-th-yellow/35 text-th-yellow hover:bg-th-yellow/20',
          },
          {
            key: '2gis',
            url: twoGisUrl,
            label: '2гис ↗',
            className: 'bg-th-green/10 border-th-green/35 text-th-green hover:bg-th-green/20',
          },
        ];

  return (
    <Pane
      title={`lead://${lead.name}`}
      active
      className="w-[400px] shrink-0"
      actions={
        <button
          onClick={onClose}
          title="Закрыть панель"
          className="text-th-subtext hover:text-th-red p-0.5"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      }
      bodyClassName="p-3.5 space-y-3.5 text-xs"
    >
      {/* Header summary */}
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${siteMeta.badgeClass}`}>
            {siteMeta.label}
          </span>
          <span className="text-[10px] text-th-overlay">
            {lead.source === '2gis' ? '2gis' : 'yandex'}
          </span>
          {lead.rating !== null && (
            <span className="text-[11px] text-th-yellow font-bold ml-auto">
              ★ {lead.rating.toFixed(1)}
            </span>
          )}
        </div>
        <h2 className="text-sm font-bold text-th-text leading-snug">{lead.name}</h2>
        <div className="text-[11px] text-th-subtext">
          ⌖ {lead.city} · {lead.category}
        </div>
        {lead.address && <div className="text-[11px] text-th-overlay">{lead.address}</div>}
      </div>

      {/* Contacts */}
      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        {lead.phone && (
          <button
            onClick={() => openExternal(`tel:${lead.phone}`)}
            className="px-2.5 py-1.5 rounded bg-th-mantle border border-th-surface0 hover:border-th-accent text-th-text truncate text-left"
          >
            tel: {lead.phone}
          </button>
        )}
        {lead.website && (
          <button
            onClick={() => openExternal(lead.website)}
            className="px-2.5 py-1.5 rounded bg-th-cyan/10 border border-th-cyan/30 text-th-cyan truncate text-left"
          >
            www ↗
          </button>
        )}
        {lead.telegram && (
          <button
            onClick={() => openExternal(lead.telegram)}
            className="px-2.5 py-1.5 rounded bg-th-blue/10 border border-th-blue/30 text-th-blue text-left"
          >
            tg ↗
          </button>
        )}
        {lead.whatsapp && (
          <button
            onClick={() => openExternal(lead.whatsapp)}
            className="px-2.5 py-1.5 rounded bg-th-green/10 border border-th-green/30 text-th-green text-left"
          >
            wa ↗
          </button>
        )}
        {lead.vk && (
          <button
            onClick={() => openExternal(lead.vk)}
            className="px-2.5 py-1.5 rounded bg-th-blue/10 border border-th-blue/30 text-th-blue text-left"
          >
            vk ↗
          </button>
        )}
        {lead.instagram && (
          <button
            onClick={() => openExternal(lead.instagram)}
            className="px-2.5 py-1.5 rounded bg-th-magenta/10 border border-th-magenta/30 text-th-magenta text-left"
          >
            ig ↗
          </button>
        )}
        {mapButtons.map((mb) => (
          <button
            key={mb.key}
            onClick={() => openExternal(mb.url)}
            title={mb.url}
            className={`px-2.5 py-1.5 rounded border text-left transition-colors ${mb.className}`}
          >
            {mb.label}
          </button>
        ))}
      </div>

      {/* Demo box */}
      <div className="rounded-lg bg-th-mantle border border-th-accent/40 p-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-th-accent">✦ демо-лендинг</div>
          <div className="text-[10px] text-th-subtext truncate">
            {lead.demo_url ? lead.demo_url : 'бриф /local-biz-site-builder'}
          </div>
        </div>
        <button
          onClick={() => onOpenDemo(lead)}
          className="shrink-0 px-2.5 py-1.5 rounded bg-th-accent hover:bg-th-accent2 text-th-crust text-[11px] font-bold"
        >
          {lead.demo_html || lead.demo_url ? '[ открыть ]' : '[ создать ]'}
        </button>
      </div>

      {/* Audit checklist */}
      <div className="rounded-lg bg-th-mantle border border-th-surface0 p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-th-overlay uppercase">аудит сайта</span>
          <button
            disabled={auditing}
            onClick={async () => {
              setAuditing(true);
              try {
                await onRecheckAudit(lead.id);
              } finally {
                setAuditing(false);
              }
            }}
            className="text-[11px] text-th-accent hover:text-th-accent2 inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${auditing ? 'animate-spin' : ''}`} />
            recheck
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-[11px]">
          <div className="bg-th-crust rounded p-1.5 border border-th-surface0">
            <span className={lead.audit_http_status && lead.audit_http_status < 400 ? 'text-th-green' : 'text-th-red'}>
              {lead.audit_http_status && lead.audit_http_status < 400 ? '[✓]' : '[✗]'}
            </span>{' '}
            HTTP {lead.audit_http_status ?? '—'}
          </div>
          <div className="bg-th-crust rounded p-1.5 border border-th-surface0">
            <span className={lead.audit_ssl ? 'text-th-green' : 'text-th-red'}>
              {lead.audit_ssl ? '[✓]' : '[✗]'}
            </span>{' '}
            SSL
          </div>
          <div className="bg-th-crust rounded p-1.5 border border-th-surface0">
            <span className={lead.audit_mobile ? 'text-th-green' : 'text-th-red'}>
              {lead.audit_mobile ? '[✓]' : '[✗]'}
            </span>{' '}
            Mobile
          </div>
        </div>

        <ul className="space-y-1 text-[11px]">
          {lead.audit_issues.map((issue, idx) => {
            const ok = issue.includes('не найдено');
            return (
              <li key={idx} className="flex items-start gap-1.5 text-th-text">
                <span className={ok ? 'text-th-green font-bold' : 'text-th-yellow font-bold'}>
                  {ok ? '[✓]' : '[!]'}
                </span>
                <span>{issue}</span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* CRM Status & Notes */}
      <div className="rounded-lg bg-th-mantle border border-th-surface0 p-2.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-th-overlay uppercase">crm status</span>
          <label className="flex items-center gap-1.5 text-[11px] text-th-subtext cursor-pointer">
            <input
              type="checkbox"
              checked={lead.in_base}
              onChange={(e) => onUpdateLead(lead.id, { in_base: e.target.checked })}
              className="accent-th-accent"
            />
            в базе
          </label>
        </div>

        <div className="flex flex-wrap gap-1">
          {(Object.keys(CRM_STATUS_META) as CrmStatus[]).map((st) => (
            <button
              key={st}
              onClick={() => onUpdateLead(lead.id, { crm_status: st, in_base: true })}
              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                lead.crm_status === st
                  ? CRM_STATUS_META[st].className + ' font-bold'
                  : 'bg-th-crust text-th-subtext border border-th-surface0 hover:text-th-text'
              }`}
            >
              {CRM_STATUS_META[st].label}
            </button>
          ))}
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => {
            if (notes !== lead.notes) onUpdateLead(lead.id, { notes });
          }}
          rows={3}
          placeholder="# заметки по клиенту..."
          className="w-full bg-th-crust border border-th-surface0 rounded-lg p-2 text-[11px] text-th-text placeholder:text-th-overlay focus:outline-none focus:border-th-accent"
        />
      </div>

      {/* Quick Outreach */}
      <div className="rounded-lg bg-th-mantle border border-th-surface0 p-2.5 space-y-2">
        <div className="text-[11px] text-th-overlay uppercase">написать клиенту</div>
        <select
          value={selectedTplId}
          onChange={(e) => setSelectedTplId(Number(e.target.value))}
          className="w-full bg-th-crust border border-th-surface0 rounded px-2 py-1 text-[11px] text-th-text"
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <textarea
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          rows={4}
          className="w-full bg-th-crust border border-th-surface0 rounded-lg p-2 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
        />
        <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
          <button
            onClick={() => handleSendOutreach('telegram')}
            className="py-1.5 rounded bg-th-blue/15 hover:bg-th-blue/25 border border-th-blue/40 text-th-blue"
          >
            tg ↗
          </button>
          <button
            onClick={() => handleSendOutreach('whatsapp')}
            className="py-1.5 rounded bg-th-green/15 hover:bg-th-green/25 border border-th-green/40 text-th-green"
          >
            wa ↗
          </button>
          <button
            disabled={!lead.vk}
            onClick={() => handleSendOutreach('vk')}
            className="py-1.5 rounded bg-th-magenta/15 hover:bg-th-magenta/25 disabled:opacity-40 border border-th-magenta/40 text-th-magenta"
          >
            vk ↗
          </button>
        </div>

        {touchpoints.length > 0 && (
          <div className="pt-2 border-t border-th-surface0 space-y-1">
            <div className="text-[10px] text-th-overlay">
              история касаний ({touchpoints.length})
            </div>
            {touchpoints.slice(0, 4).map((tp) => (
              <div key={tp.id} className="text-[10px] bg-th-crust rounded p-1.5 text-th-subtext">
                <span className="text-th-accent font-bold uppercase">{tp.channel}</span> ·{' '}
                {new Date(tp.created_at).toLocaleString('ru-RU')}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mini Map */}
      {lead.lat !== null && lead.lng !== null && (
        <div className="rounded-lg overflow-hidden border border-th-surface0">
          <div className="px-2.5 py-1.5 bg-th-mantle text-[10px] text-th-overlay uppercase">
            geo://{lead.lat.toFixed(4)},{lead.lng.toFixed(4)}
          </div>
          <div ref={mapContainerRef} className="h-[170px] w-full" />
        </div>
      )}

      <button
        onClick={() => onDeleteLead(lead.id)}
        className="w-full py-1.5 rounded-lg border border-th-red/40 text-th-red hover:bg-th-red/15 text-[11px] font-medium inline-flex items-center justify-center gap-1.5"
      >
        <Trash2 className="w-3.5 h-3.5" />
        rm -f lead
      </button>
    </Pane>
  );
}
