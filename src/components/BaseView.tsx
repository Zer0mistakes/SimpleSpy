import { useMemo } from 'react';
import type { CrmStatus, Lead } from '../types';
import { CRM_STATUS_META } from '../utils/format';
import { LeadCard } from './LeadCard';
import { Pane } from './Pane';

export interface BaseFiltersState {
  search: string;
  crmFilter: CrmStatus | 'all';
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
  const { search, crmFilter } = filters;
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseLeads.filter((l) => {
      if (crmFilter !== 'all' && l.crm_status !== crmFilter) return false;
      if (q) {
        const hay = `${l.name} ${l.city} ${l.category} ${l.notes} ${l.phone ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseLeads, crmFilter, search]);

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

        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <button
            onClick={() => onFiltersChange({ ...filters, crmFilter: 'all' })}
            className={`px-2.5 py-0.5 rounded border ${
              crmFilter === 'all'
                ? 'bg-th-accent text-th-crust border-th-accent font-bold'
                : 'bg-th-mantle text-th-subtext border-th-surface0'
            }`}
          >
            --all({baseLeads.length})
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
              --{CRM_STATUS_META[st].label}({counts[st]})
            </button>
          ))}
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
