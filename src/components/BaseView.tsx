import { useMemo } from 'react';
import type { CrmStatus, Lead, SiteStatus } from '../types';
import { CRM_STATUS_META } from '../utils/format';
import { LeadCard } from './LeadCard';
import { Pane } from './Pane';

export interface BaseFiltersState {
  search: string;
  crmFilter: CrmStatus | 'all';
  siteStatuses: SiteStatus[];
}

interface BaseViewProps {
  leads: Lead[];
  selectedLeadId: number | null;
  filters: BaseFiltersState;
  onFiltersChange: (next: BaseFiltersState) => void;
  onSelectLead: (lead: Lead) => void;
  onAddToBase: (lead: Lead) => void;
  onOpenDemo: (lead: Lead) => void;
  onExportCsv: () => void;
}

const HOT_STATUSES: SiteStatus[] = ['no_site', 'socials_only', 'constructor'];

export function BaseView({
  leads,
  selectedLeadId,
  filters,
  onFiltersChange,
  onSelectLead,
  onAddToBase,
  onOpenDemo,
  onExportCsv,
}: BaseViewProps) {
  const { search, crmFilter, siteStatuses } = filters;
  const baseLeads = useMemo(() => leads.filter((l) => l.in_base), [leads]);

  const counts = useMemo(() => {
    const res: Record<CrmStatus, number> = {
      new: 0,
      contacted: 0,
      negotiating: 0,
      client: 0,
      rejected: 0,
    };
    for (const l of baseLeads) res[l.crm_status] += 1;
    return res;
  }, [baseLeads]);

  const siteCounts = useMemo(
    () => ({
      no_site: baseLeads.filter((l) => l.site_status === 'no_site').length,
      socials_only: baseLeads.filter((l) => l.site_status === 'socials_only').length,
      constructor: baseLeads.filter((l) => l.site_status === 'constructor').length,
      has_site: baseLeads.filter((l) => l.site_status === 'has_site').length,
    }),
    [baseLeads]
  );

  const toggleSiteStatus = (st: SiteStatus) => {
    const next = siteStatuses.includes(st)
      ? siteStatuses.filter((x) => x !== st)
      : [...siteStatuses, st];
    onFiltersChange({ ...filters, siteStatuses: next });
  };

  const isHotActive =
    siteStatuses.length === HOT_STATUSES.length &&
    HOT_STATUSES.every((s) => siteStatuses.includes(s));

  const toggleHot = () => {
    onFiltersChange({
      ...filters,
      siteStatuses: isHotActive ? [] : [...HOT_STATUSES],
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseLeads.filter((l) => {
      if (crmFilter !== 'all' && l.crm_status !== crmFilter) return false;
      if (siteStatuses.length > 0 && !siteStatuses.includes(l.site_status)) return false;
      if (q) {
        const hay = `${l.name} ${l.city} ${l.category} ${l.notes} ${l.phone ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseLeads, crmFilter, siteStatuses, search]);

  return (
    <Pane
      title={`~/crm/base.db — ${baseLeads.length} rows`}
      active
      className="flex-1"
      actions={
        <button
          onClick={onExportCsv}
          className="px-2 py-0.5 rounded bg-th-surface0 hover:bg-th-surface1 text-th-text text-[11px]"
        >
          [ export csv ]
        </button>
      }
      bodyClassName="flex flex-col overflow-hidden"
    >
      <div className="p-3 border-b border-th-surface0 bg-th-mantle/60 space-y-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex-1 min-w-[240px] flex items-center gap-2 bg-th-crust border border-th-surface0 focus-within:border-th-accent rounded-lg px-2.5 py-1.5">
            <span className="text-th-accent text-xs font-bold whitespace-nowrap">❯ select * where</span>
            <input
              value={search}
              onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
              placeholder="название, заметки, телефон..."
              className="flex-1 bg-transparent text-xs text-th-text placeholder:text-th-overlay focus:outline-none"
            />
          </div>
        </div>

        {/* CRM statuses */}
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <button
            onClick={() => onFiltersChange({ ...filters, crmFilter: 'all' })}
            className={`px-2.5 py-0.5 rounded border ${
              crmFilter === 'all'
                ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                : 'bg-th-mantle text-th-subtext border-th-surface0'
            }`}
          >
            все ({baseLeads.length})
          </button>
          {(Object.keys(CRM_STATUS_META) as CrmStatus[]).map((st) => (
            <button
              key={st}
              onClick={() =>
                onFiltersChange({ ...filters, crmFilter: crmFilter === st ? 'all' : st })
              }
              className={`px-2.5 py-0.5 rounded border ${
                crmFilter === st
                  ? CRM_STATUS_META[st].className + ' font-bold'
                  : 'bg-th-mantle text-th-subtext border-th-surface0 hover:text-th-text'
              }`}
            >
              {CRM_STATUS_META[st].label} ({counts[st]})
            </button>
          ))}
        </div>

        {/* Site status multi-select row */}
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="text-th-overlay">сайт:</span>
          <button
            onClick={() => onFiltersChange({ ...filters, siteStatuses: [] })}
            className={`px-2 py-0.5 rounded border ${
              siteStatuses.length === 0
                ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                : 'bg-th-mantle text-th-subtext border-th-surface0'
            }`}
          >
            все
          </button>
          <button
            onClick={() => toggleSiteStatus('no_site')}
            className={`px-2 py-0.5 rounded border ${
              siteStatuses.includes('no_site')
                ? 'bg-th-red text-th-crust border-th-red font-bold'
                : 'bg-th-red/10 text-th-red border-th-red/30'
            }`}
          >
            нет сайта ({siteCounts.no_site})
          </button>
          <button
            onClick={() => toggleSiteStatus('socials_only')}
            className={`px-2 py-0.5 rounded border ${
              siteStatuses.includes('socials_only')
                ? 'bg-th-magenta text-th-crust border-th-magenta font-bold'
                : 'bg-th-magenta/10 text-th-magenta border-th-magenta/30'
            }`}
          >
            соцсети ({siteCounts.socials_only})
          </button>
          <button
            onClick={() => toggleSiteStatus('constructor')}
            className={`px-2 py-0.5 rounded border ${
              siteStatuses.includes('constructor')
                ? 'bg-th-yellow text-th-crust border-th-yellow font-bold'
                : 'bg-th-yellow/10 text-th-yellow border-th-yellow/30'
            }`}
          >
            конструктор ({siteCounts.constructor})
          </button>
          <button
            onClick={() => toggleSiteStatus('has_site')}
            className={`px-2 py-0.5 rounded border ${
              siteStatuses.includes('has_site')
                ? 'bg-th-green text-th-crust border-th-green font-bold'
                : 'bg-th-green/10 text-th-green border-th-green/30'
            }`}
          >
            есть сайт ({siteCounts.has_site})
          </button>
          <button
            onClick={toggleHot}
            className={`px-2 py-0.5 rounded border ${
              isHotActive
                ? 'bg-th-orange text-th-crust border-th-orange font-bold'
                : 'bg-th-orange/10 text-th-orange border-th-orange/35'
            }`}
          >
            горячие
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-th-overlay gap-2 text-xs">
            <div className="text-th-subtext font-bold">❯ empty set</div>
            <div>Нажмите «[ + в базу ]» на любой карточке во вкладке «1 поиск».</div>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-2.5">
            {filtered.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                selected={selectedLeadId === lead.id}
                onSelect={onSelectLead}
                onAddToBase={onAddToBase}
                onOpenDemo={onOpenDemo}
              />
            ))}
          </div>
        )}
      </div>
    </Pane>
  );
}
