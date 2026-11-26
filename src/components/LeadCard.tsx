import type { Lead } from '../types';
import { CRM_STATUS_META, SITE_STATUS_META } from '../utils/format';

interface LeadCardProps {
  lead: Lead;
  selected?: boolean;
  onSelect: (lead: Lead) => void;
  onAddToBase: (lead: Lead) => void;
  onOpenDemo: (lead: Lead) => void;
}

export function LeadCard({
  lead,
  selected,
  onSelect,
  onAddToBase,
  onOpenDemo,
}: LeadCardProps) {
  const siteMeta = SITE_STATUS_META[lead.site_status];
  const crmMeta = CRM_STATUS_META[lead.crm_status];

  return (
    <div
      onClick={() => onSelect(lead)}
      className={`animate-fade-up cursor-pointer rounded-lg border bg-th-mantle/80 p-3 transition-all flex flex-col justify-between gap-2.5 overflow-hidden min-w-0 ${
        selected
          ? 'border-th-accent ring-1 ring-th-accent/40'
          : 'border-th-surface0 hover:border-th-accent/60'
      }`}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded truncate max-w-full ${siteMeta.badgeClass}`}
            >
              {siteMeta.label}
              {lead.site_constructor ? `·${lead.site_constructor}` : ''}
            </span>
            <span className="text-[10px] text-th-overlay shrink-0">
              {lead.source === '2gis' ? '2gis' : 'yandex'}
            </span>
          </div>

          {lead.rating !== null && (
            <span className="text-[11px] text-th-yellow font-bold shrink-0 tabular-nums">
              ★ {lead.rating.toFixed(1)}
              {lead.reviews_count !== null && (
                <span className="text-th-overlay font-normal"> ({lead.reviews_count})</span>
              )}
            </span>
          )}
        </div>

        <h3 className="text-[13px] font-bold text-th-text leading-snug line-clamp-2 break-words pt-0.5">
          {lead.name}
        </h3>

        <div className="text-[11px] text-th-subtext truncate">
          ⌖ {lead.city} · {lead.category}
        </div>

        {lead.address && (
          <div className="text-[10px] text-th-overlay truncate">{lead.address}</div>
        )}
      </div>

      {/* Footer: 2 separate rows */}
      <div className="flex flex-col gap-2 pt-2 border-t border-th-surface0">
        <div className="flex items-center gap-1 flex-wrap min-h-[22px] text-[10px] font-bold">
          {lead.website && (
            <span
              title={lead.website}
              className="px-1.5 py-0.5 rounded bg-th-cyan/15 text-th-cyan border border-th-cyan/30"
            >
              www
            </span>
          )}
          {lead.telegram && (
            <span
              title={lead.telegram}
              className="px-1.5 py-0.5 rounded bg-th-blue/15 text-th-blue border border-th-blue/30"
            >
              tg
            </span>
          )}
          {lead.whatsapp && (
            <span
              title={lead.whatsapp}
              className="px-1.5 py-0.5 rounded bg-th-green/15 text-th-green border border-th-green/30"
            >
              wa
            </span>
          )}
          {lead.vk && (
            <span
              title={lead.vk}
              className="px-1.5 py-0.5 rounded bg-th-blue/15 text-th-blue border border-th-blue/30"
            >
              vk
            </span>
          )}
          {lead.instagram && (
            <span
              title={lead.instagram}
              className="px-1.5 py-0.5 rounded bg-th-magenta/15 text-th-magenta border border-th-magenta/30"
            >
              ig
            </span>
          )}
          {lead.phone && (
            <span
              title={lead.phone}
              className="px-1.5 py-0.5 rounded bg-th-surface0 text-th-subtext border border-th-surface1"
            >
              tel
            </span>
          )}
          {!lead.website &&
            !lead.telegram &&
            !lead.whatsapp &&
            !lead.vk &&
            !lead.instagram &&
            !lead.phone && <span className="text-th-overlay font-normal">нет контактов</span>}
        </div>

        <div className="grid grid-cols-2 gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onOpenDemo(lead)}
            className={`w-full py-1 px-2 rounded text-[11px] font-medium inline-flex items-center justify-center whitespace-nowrap border transition-colors ${
              lead.demo_url || lead.demo_html
                ? 'bg-th-accent/15 text-th-accent border-th-accent/50 font-bold'
                : 'bg-th-surface0/70 text-th-text border-th-surface1 hover:border-th-accent/60 hover:text-th-accent'
            }`}
          >
            [ ✦ демо ]
          </button>

          {lead.in_base ? (
            <span
              className={`w-full py-1 px-2 rounded text-[11px] font-bold inline-flex items-center justify-center whitespace-nowrap ${crmMeta.className}`}
            >
              [{crmMeta.label}]
            </span>
          ) : (
            <button
              onClick={() => onAddToBase(lead)}
              className="w-full py-1 px-2 rounded text-[11px] font-bold bg-th-accent hover:bg-th-accent2 text-th-crust inline-flex items-center justify-center whitespace-nowrap transition-colors"
            >
              [ + в базу ]
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
