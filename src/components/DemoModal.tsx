import { useEffect, useState } from 'react';
import { Monitor, Smartphone, X } from 'lucide-react';
import type { Lead } from '../types';
import { Pane } from './Pane';

interface DemoModalProps {
  lead: Lead;
  onClose: () => void;
  onLeadUpdated: (lead: Lead) => void;
}

export function DemoModal({ lead, onClose, onLeadUpdated }: DemoModalProps) {
  const [mode, setMode] = useState<'brief' | 'json'>('brief');
  const [brief, setBrief] = useState('');
  const [slug, setSlug] = useState('');
  const [suggestedDemoUrl, setSuggestedDemoUrl] = useState('');
  const [demoUrlInput, setDemoUrlInput] = useState(lead.demo_url ?? '');
  const [jsonPrompt, setJsonPrompt] = useState('');
  const [jsonInput, setJsonInput] = useState('');
  const [html, setHtml] = useState(lead.demo_html ?? '');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [provider, setProvider] = useState<'netlify' | 'github' | 'cloudflare'>('github');
  const [publishing, setPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setDemoUrlInput(lead.demo_url ?? '');
    window.api.demo.buildBrief(lead.id).then((res) => {
      setBrief(res.brief);
      setJsonPrompt(res.jsonPrompt);
      setSlug(res.slug);
      setSuggestedDemoUrl(res.suggestedDemoUrl);
    });
  }, [lead.id, lead.demo_url]);

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSaveBriefDisk = async () => {
    const res = await window.api.demo.saveBrief(lead.id);
    setStatusMsg(res.ok ? `сохранено: ${res.path}` : `ошибка: ${res.error}`);
  };

  const handleSaveDemoUrl = async (urlToSave?: string) => {
    const clean = (urlToSave ?? demoUrlInput).trim();
    const updated = await window.api.leads.update(lead.id, {
      demo_url: clean || null,
    });
    if (updated) onLeadUpdated(updated);
    setDemoUrlInput(clean);
    setStatusMsg(clean ? `ссылка сохранена: ${clean}` : 'ссылка очищена');
  };

  const handleSavePastedHtml = async () => {
    if (!html.trim()) return;
    const updated = await window.api.demo.saveHtml(lead.id, html);
    if (updated) onLeadUpdated(updated);
    setStatusMsg('HTML сохранён в карточку');
  };

  const handleRenderJson = async () => {
    const res = await window.api.demo.renderJson(lead.id, jsonInput);
    if (res.ok && res.html) {
      setHtml(res.html);
      const updated = await window.api.leads.get(lead.id);
      if (updated) onLeadUpdated(updated);
      setStatusMsg('превью собрано');
    } else {
      setStatusMsg(`ошибка JSON: ${res.error}`);
    }
  };

  const handlePublish = async () => {
    if (!html.trim()) {
      setStatusMsg('сначала соберите или вставьте HTML');
      return;
    }
    setPublishing(true);
    setStatusMsg('публикация...');
    try {
      const res = await window.api.demo.publish(lead.id, provider, html);
      if (res.ok && res.url) {
        const updated = await window.api.leads.get(lead.id);
        if (updated) onLeadUpdated(updated);
        setDemoUrlInput(res.url);
        setStatusMsg(`опубликовано: ${res.url}`);
      } else {
        setStatusMsg(`ошибка публикации: ${res.error}`);
      }
    } finally {
      setPublishing(false);
    }
  };

  const livePreviewUrl = demoUrlInput.trim();
  const hasUrlPreview = /^https?:\/\//i.test(livePreviewUrl);

  return (
    <div className="fixed inset-0 z-[2000] bg-th-crust/80 backdrop-blur-sm flex items-center justify-center p-4">
      <Pane
        title={`demo://${slug || lead.id} — ${lead.name}`}
        active
        className="w-full max-w-6xl h-[88vh] shadow-2xl"
        actions={
          <div className="flex items-center gap-2">
            {hasUrlPreview && (
              <button
                onClick={() => window.api.shell.openExternal(livePreviewUrl)}
                className="px-2 py-0.5 rounded bg-th-green/15 border border-th-green/40 text-th-green text-[11px]"
              >
                [ open ↗ ]
              </button>
            )}
            <button onClick={onClose} className="text-th-subtext hover:text-th-red p-0.5">
              <X className="w-4 h-4" />
            </button>
          </div>
        }
        bodyClassName="flex min-h-0 overflow-hidden"
      >
        {/* Left Controls */}
        <div className="w-[460px] shrink-0 border-r border-th-surface0 p-3.5 flex flex-col gap-3 overflow-y-auto text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setMode('brief')}
              className={`py-1.5 px-2.5 rounded border text-[11px] font-bold ${
                mode === 'brief'
                  ? 'bg-th-accent text-th-crust border-th-accent'
                  : 'bg-th-mantle text-th-subtext border-th-surface0'
              }`}
            >
              /local-biz-site-builder
            </button>
            <button
              onClick={() => setMode('json')}
              className={`py-1.5 px-2.5 rounded border text-[11px] font-bold ${
                mode === 'json'
                  ? 'bg-th-accent text-th-crust border-th-accent'
                  : 'bg-th-mantle text-th-subtext border-th-surface0'
              }`}
            >
              json / html
            </button>
          </div>

          {mode === 'brief' ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-th-subtext">1. бриф для antigravity</span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => copyText('brief', brief)}
                      className="px-2 py-0.5 rounded bg-th-accent text-th-crust text-[11px] font-bold"
                    >
                      {copiedKey === 'brief' ? '[ copied ]' : '[ copy ]'}
                    </button>
                    <button
                      onClick={handleSaveBriefDisk}
                      className="px-2 py-0.5 rounded bg-th-surface0 hover:bg-th-surface1 text-th-text text-[11px]"
                    >
                      [ .md ]
                    </button>
                  </div>
                </div>
                <textarea
                  readOnly
                  value={brief}
                  rows={11}
                  className="w-full bg-th-crust border border-th-surface0 rounded-lg p-2.5 text-[11px] text-th-text leading-relaxed"
                />
              </div>

              <div className="rounded-lg bg-th-mantle border border-th-surface0 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-th-subtext font-bold">
                    2. ссылка на демо
                  </span>
                  {suggestedDemoUrl && demoUrlInput !== suggestedDemoUrl && (
                    <button
                      onClick={() => handleSaveDemoUrl(suggestedDemoUrl)}
                      className="text-[10px] text-th-accent hover:text-th-accent2"
                    >
                      подставить gh-pages
                    </button>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <input
                    value={demoUrlInput}
                    onChange={(e) => setDemoUrlInput(e.target.value)}
                    placeholder={suggestedDemoUrl || 'https://zer0mistakes.github.io/...'}
                    className="flex-1 bg-th-crust border border-th-surface0 rounded px-2.5 py-1.5 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
                  />
                  <button
                    onClick={() => handleSaveDemoUrl()}
                    className="px-2.5 py-1.5 rounded bg-th-accent text-th-crust text-[11px] font-bold shrink-0"
                  >
                    save
                  </button>
                </div>
                <div className="text-[10px] text-th-overlay">
                  Подставляется в <span className="text-th-accent">{'{demo_link}'}</span> шаблонов сообщений.
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-th-subtext">1. промт JSON</span>
                  <button
                    onClick={() => copyText('jsonPrompt', jsonPrompt)}
                    className="px-2 py-0.5 rounded bg-th-accent text-th-crust text-[11px] font-bold"
                  >
                    {copiedKey === 'jsonPrompt' ? '[ copied ]' : '[ copy ]'}
                  </button>
                </div>
                <textarea
                  readOnly
                  value={jsonPrompt}
                  rows={6}
                  className="w-full bg-th-crust border border-th-surface0 rounded-lg p-2 text-[11px] text-th-text"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-th-subtext">2. ответ JSON</span>
                  <button
                    onClick={handleRenderJson}
                    className="px-2.5 py-0.5 rounded bg-th-accent text-th-crust text-[11px] font-bold"
                  >
                    [ render ]
                  </button>
                </div>
                <textarea
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  rows={5}
                  placeholder='{ "headline": "...", "services": [...] }'
                  className="w-full bg-th-crust border border-th-surface0 rounded-lg p-2 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-th-subtext">или готовый HTML</span>
                  <button
                    onClick={handleSavePastedHtml}
                    className="px-2 py-0.5 rounded bg-th-surface0 text-th-text text-[11px]"
                  >
                    [ save html ]
                  </button>
                </div>
                <textarea
                  value={html}
                  onChange={(e) => setHtml(e.target.value)}
                  rows={4}
                  placeholder="<!doctype html>..."
                  className="w-full bg-th-crust border border-th-surface0 rounded-lg p-2 text-[11px] text-th-text focus:outline-none focus:border-th-accent"
                />
              </div>

              <div className="rounded-lg bg-th-mantle border border-th-surface0 p-2.5 space-y-2">
                <div className="flex gap-1.5">
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as typeof provider)}
                    className="bg-th-crust border border-th-surface0 rounded px-2 py-1.5 text-[11px] text-th-text"
                  >
                    <option value="github">github</option>
                    <option value="netlify">netlify</option>
                    <option value="cloudflare">cloudflare</option>
                  </select>
                  <button
                    disabled={publishing || !html.trim()}
                    onClick={handlePublish}
                    className="flex-1 py-1.5 px-2.5 rounded bg-th-accent disabled:opacity-40 text-th-crust text-[11px] font-bold"
                  >
                    {publishing ? 'deploying...' : '[ publish ]'}
                  </button>
                  <button
                    disabled={!html.trim()}
                    onClick={() => window.api.demo.exportHtml(lead.id, html)}
                    className="px-2.5 py-1.5 rounded bg-th-surface0 disabled:opacity-40 text-th-text text-[11px]"
                  >
                    [.html]
                  </button>
                </div>
              </div>
            </>
          )}

          {statusMsg && (
            <div className="text-[11px] text-th-accent bg-th-accent/10 border border-th-accent/30 rounded p-2 break-all mt-auto">
              {statusMsg}
            </div>
          )}
        </div>

        {/* Right Preview */}
        <div className="flex-1 bg-th-crust flex flex-col min-w-0">
          <div className="px-3.5 py-1.5 border-b border-th-surface0 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-th-subtext truncate">
              {hasUrlPreview ? `live: ${livePreviewUrl}` : 'preview://localhost'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => setPreviewDevice('desktop')}
                className={`p-1 rounded ${
                  previewDevice === 'desktop'
                    ? 'bg-th-accent text-th-crust'
                    : 'text-th-subtext hover:text-th-text'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setPreviewDevice('mobile')}
                className={`p-1 rounded ${
                  previewDevice === 'mobile'
                    ? 'bg-th-accent text-th-crust'
                    : 'text-th-subtext hover:text-th-text'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center p-3 overflow-auto">
            {hasUrlPreview ? (
              <iframe
                title="Live demo preview"
                src={livePreviewUrl}
                className={`bg-white rounded-lg border border-th-surface0 shadow-xl transition-all ${
                  previewDevice === 'mobile' ? 'w-[390px] h-[760px]' : 'w-full h-full'
                }`}
              />
            ) : html.trim() ? (
              <iframe
                title="Demo preview"
                srcDoc={html}
                sandbox="allow-scripts"
                className={`bg-white rounded-lg border border-th-surface0 shadow-xl transition-all ${
                  previewDevice === 'mobile' ? 'w-[390px] h-[760px]' : 'w-full h-full'
                }`}
              />
            ) : (
              <div className="text-center text-th-overlay text-xs max-w-sm space-y-2">
                <div className="text-th-accent font-bold">
                  ❯ /local-biz-site-builder ready
                </div>
                <div>
                  Скопируй бриф слева и отправь в Antigravity. После деплоя вставь ссылку{' '}
                  <span className="text-th-text">{suggestedDemoUrl}</span>.
                </div>
              </div>
            )}
          </div>
        </div>
      </Pane>
    </div>
  );
}
