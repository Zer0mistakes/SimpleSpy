import { useState } from 'react';
import type { Lead, Template } from '../types';
import { interpolateTemplate } from '../utils/format';
import { Pane } from './Pane';

interface MessagesViewProps {
  templates: Template[];
  leads: Lead[];
  onRefreshTemplates: () => Promise<void>;
}

const VARIABLES = ['{name}', '{city}', '{category}', '{demo_link}', '{site_issues}'];

export function MessagesView({ templates, leads, onRefreshTemplates }: MessagesViewProps) {
  const [selectedId, setSelectedId] = useState<number | null>(templates[0]?.id ?? null);
  const active = templates.find((t) => t.id === selectedId) ?? null;

  const [name, setName] = useState(active?.name ?? '');
  const [channel, setChannel] = useState<Template['channel']>(active?.channel ?? 'telegram');
  const [body, setBody] = useState(active?.body ?? '');
  const [previewLeadId, setPreviewLeadId] = useState<number>(leads[0]?.id ?? 0);
  const [savedFlag, setSavedFlag] = useState(false);

  const selectTemplate = (tpl: Template) => {
    setSelectedId(tpl.id);
    setName(tpl.name);
    setChannel(tpl.channel);
    setBody(tpl.body);
  };

  const handleNew = () => {
    setSelectedId(null);
    setName('Новый шаблон');
    setChannel('telegram');
    setBody('Здравствуйте! Посмотрел «{name}» ({city})...');
  };

  const handleSave = async () => {
    if (!name.trim() || !body.trim()) return;
    const saved = await window.api.templates.save({
      id: selectedId ?? undefined,
      name: name.trim(),
      channel,
      body,
    });
    await onRefreshTemplates();
    setSelectedId(saved.id);
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleDelete = async (id: number) => {
    await window.api.templates.delete(id);
    await onRefreshTemplates();
    setSelectedId(null);
    setName('');
    setBody('');
  };

  const previewLead = leads.find((l) => l.id === previewLeadId) ?? leads[0];

  return (
    <div className="flex-1 flex min-h-0 min-w-0 gap-2.5 overflow-hidden">
      <Pane
        title="~/templates/*.txt"
        className="w-[310px] shrink-0"
        actions={
          <button
            onClick={handleNew}
            className="px-2 py-0.5 rounded bg-th-accent text-th-crust text-[11px] font-bold"
          >
            + new
          </button>
        }
        bodyClassName="p-2.5 space-y-2"
      >
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            onClick={() => selectTemplate(tpl)}
            className={`cursor-pointer rounded-lg p-2.5 border transition-colors ${
              selectedId === tpl.id
                ? 'bg-th-accent/15 border-th-accent'
                : 'bg-th-mantle border-th-surface0 hover:border-th-accent/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-th-text truncate">{tpl.name}</div>
              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-th-surface0 text-th-subtext">
                {tpl.channel}
              </span>
            </div>
            <div className="text-[11px] text-th-overlay line-clamp-2 mt-1">{tpl.body}</div>
          </div>
        ))}
      </Pane>

      <Pane
        title={selectedId ? `vim template_${selectedId}.txt` : 'vim new_template.txt'}
        active
        className="flex-1"
        actions={
          <div className="flex items-center gap-1.5">
            {selectedId && (
              <button
                onClick={() => handleDelete(selectedId)}
                className="px-2 py-0.5 rounded border border-th-red/40 text-th-red hover:bg-th-red/15 text-[11px]"
              >
                [ rm ]
              </button>
            )}
            <button
              onClick={handleSave}
              className="px-2.5 py-0.5 rounded bg-th-accent hover:bg-th-accent2 text-th-crust text-[11px] font-bold"
            >
              {savedFlag ? '[ saved! ]' : '[ :wq save ]'}
            </button>
          </div>
        }
        bodyClassName="p-4 space-y-4"
      >
        <div className="max-w-3xl space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Название шаблона"
              className="col-span-2 bg-th-mantle border border-th-surface0 rounded-lg px-3 py-2 text-xs text-th-text focus:outline-none focus:border-th-accent"
            />
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as Template['channel'])}
              className="bg-th-mantle border border-th-surface0 rounded-lg px-3 py-2 text-xs text-th-text"
            >
              <option value="telegram">telegram</option>
              <option value="whatsapp">whatsapp</option>
              <option value="vk">vk</option>
              <option value="any">any</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-th-overlay">vars:</span>
            {VARIABLES.map((v) => (
              <button
                key={v}
                onClick={() => setBody((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${v}`)}
                className="px-2 py-0.5 rounded bg-th-mantle border border-th-surface0 hover:border-th-accent text-[11px] text-th-accent"
              >
                {v}
              </button>
            ))}
          </div>

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={8}
            className="w-full bg-th-mantle border border-th-surface0 rounded-lg p-3 text-xs text-th-text focus:outline-none focus:border-th-accent leading-relaxed"
          />

          <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-th-overlay uppercase">preview output</span>
              {leads.length > 0 && (
                <select
                  value={previewLead?.id ?? 0}
                  onChange={(e) => setPreviewLeadId(Number(e.target.value))}
                  className="bg-th-crust border border-th-surface0 rounded px-2 py-1 text-[11px] text-th-text max-w-xs"
                >
                  {leads.slice(0, 30).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.city})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="text-xs text-th-text whitespace-pre-wrap leading-relaxed bg-th-crust rounded p-3 border border-th-surface0">
              {previewLead ? interpolateTemplate(body, previewLead) : body}
            </div>
          </div>
        </div>
      </Pane>
    </div>
  );
}
