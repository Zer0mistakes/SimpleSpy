import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, DemoJson, Lead } from '../../src/types';

export function makeLeadSlug(lead: Pick<Lead, 'city' | 'name'>): string {
  return slugify(`${lead.city}-${lead.name}`);
}

export function buildAntigravityBrief(
  lead: Lead,
  githubUsername?: string
): {
  brief: string;
  jsonPrompt: string;
  slug: string;
  suggestedDemoUrl: string;
} {
  const slug = makeLeadSlug(lead);
  const ghUser = (githubUsername || '').trim().toLowerCase();
  const suggestedDemoUrl = ghUser
    ? `https://${ghUser}.github.io/${slug}/`
    : `https://<your-github>.github.io/${slug}/`;
  const issuesText = lead.audit_issues.length ? lead.audit_issues.join('; ') : 'Нет сайта';

  const mapCardUrl = lead.external_id
    ? lead.source === '2gis'
      ? `https://2gis.ru/firm/${lead.external_id}`
      : `https://yandex.ru/maps/org/${slug}/${lead.external_id}/`
    : 'не определена';

  const channels = {
    whatsapp: lead.whatsapp || null,
    telegram: lead.telegram || null,
    max: null,
  };

  const brief = `/local-biz-site-builder Собери уникальный продающий сайт-демо для этого клиента строго по шагам скилла \`local-biz-site-builder\` (двойная сборка Static + Cloudflare Workers, без клонирования прошлых шаблонов).

## Целевые пути и деплой
- **Slug проекта:** \`${slug}\`
- **Папка проекта:** \`demo/${slug}/\`
- **Целевой URL (GitHub Pages):** \`${suggestedDemoUrl}\`
- **Команда деплоя:** \`.\u005cdeploy_gh.ps1 -ProjectName ${slug}\`

## Карточка бизнеса (из парсера SimpleSpy)
- **Название:** ${lead.name}
- **Ниша / категория:** ${lead.category}
- **Город:** ${lead.city}
- **Адрес:** ${lead.address || 'не указан'}
- **Координаты:** ${lead.lat !== null && lead.lng !== null ? `${lead.lat}, ${lead.lng}` : 'не указаны'}
- **Телефон:** ${lead.phone || 'не указан'}
- **Email:** ${lead.email || 'не указан'}
- **Рейтинг и отзывы:** ${lead.rating ? `${lead.rating} ★ (${lead.reviews_count ?? 0} отзывов)` : 'нет данных'}
- **Источник и ссылка на карту:** ${lead.source === '2gis' ? '2ГИС' : 'Яндекс.Карты'} — ${mapCardUrl}
- **Текущий сайт / статус:** ${lead.site_status}${lead.site_constructor ? ` (${lead.site_constructor})` : ''} — ${lead.website || 'отсутствует'}
- **Выявленные проблемы:** ${issuesText}

## Каналы связи (для \`DEFAULT_CONFIG.channels\`)
- **WhatsApp:** ${channels.whatsapp || 'не найден (оставь null, если не используется)'}
- **Telegram:** ${channels.telegram || 'не найден'}
- **VK:** ${lead.vk || 'не найден'}
- **Instagram:** ${lead.instagram || 'не найден'}

## Фото из карточки (${lead.photos.length})
${lead.photos.length ? lead.photos.map((p, i) => `${i + 1}. ${p}`).join('\n') : 'Собранных фото нет — подтяни фото из отзывов 2ГИС/Яндекс.Карт или сгенерируй 16:9 hero.webp под нишу.'}

## Что нужно выполнить по \`local-biz-site-builder\`
1. **Step 1 (Данные и визуальный аудит фото):** дотяни реальные отзывы, график работы и услуги/цены с 2ГИС (\`public-api.reviews.2gis.com\`) и Яндекс.Карт (\`/reviews/\`, \`/prices/\`), проведи аудит фото, сконвертируй одобренные в \`.webp\` (\`public/assets/\`, без дублей между \`.showreel\` и \`.gallery\`).
2. **Step 2 (Anti-Clone, 4/5 осей):** новая цветовая пара и кириллическая пара шрифтов под нишу «${lead.category}», свежая композиция Hero и ритм секций, чёткий векторный \`.svg\` логотип + \`<strong>/<small>\` lockup и 1 интерактивная «изюминка» ниши (калькулятор/подборщик).
3. **Step 3–4 (Dual-Target сборка \`demo/${slug}/\`):** \`public/config.js\` (\`discountPercent: 0\`), \`public/site.css\`, \`public/admin/\`, \`worker.mjs\`, \`schema.mjs\`, \`wrangler.jsonc\`; прогони \`node scripts/build-demo.mjs dist\`, \`node --check\`, \`validateConfig\`, собери \`${slug}-netlify.zip\` и \`${slug}-cloudflare.zip\`.
4. **Step 5 (Деплой и проверка):** выложи на \`${suggestedDemoUrl}\` и подготовь живое человеческое сообщение для первого касания (без жаргона и обсуждения цены в первом сообщении).`;

  const jsonPrompt = `Ты — опытный веб-дизайнер и копирайтер. На основе данных компании верни ТОЛЬКО валидный JSON (без пояснений) для быстрого превью-лендинга:

Компания: ${lead.name}
Ниша: ${lead.category}
Город: ${lead.city}
Адрес: ${lead.address || 'не указан'}
Телефон: ${lead.phone || 'не указан'}
Рейтинг: ${lead.rating ?? '5.0'} (${lead.reviews_count ?? 12} отзывов)

Формат JSON:
{
  "headline": "Сильный заголовок для первого экрана (до 8 слов)",
  "subheadline": "Подзаголовок с выгодой для клиента в городе ${lead.city}",
  "ctaText": "Текст кнопки (например: Записаться онлайн)",
  "about": "Короткий абзац о компании (2-3 предложения)",
  "accentColor": "#f59e0b",
  "benefits": ["Преимущество 1", "Преимущество 2", "Преимущество 3"],
  "services": [
    { "name": "Услуга 1", "price": "от 1 500 ₽", "description": "Краткое описание" },
    { "name": "Услуга 2", "price": "от 2 900 ₽", "description": "Краткое описание" },
    { "name": "Услуга 3", "price": "от 4 500 ₽", "description": "Краткое описание" }
  ]
}`;

  return { brief, jsonPrompt, slug, suggestedDemoUrl };
}

export function saveBriefToDisk(
  lead: Lead,
  briefsDir: string,
  githubUsername?: string
): string {
  const targetDir = briefsDir?.trim() || path.join(process.cwd(), 'briefs');
  fs.mkdirSync(targetDir, { recursive: true });
  const slug = makeLeadSlug(lead);
  const filePath = path.join(targetDir, `${slug}-${lead.id}.md`);
  const { brief } = buildAntigravityBrief(lead, githubUsername);
  fs.writeFileSync(filePath, brief, 'utf8');
  return filePath;
}

export function renderDemoFromJson(lead: Lead, rawJsonText: string): string {
  const cleaned = rawJsonText
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as DemoJson;

  const accent = /^#[0-9a-fA-F]{3,8}$/.test(parsed.accentColor || '') ? parsed.accentColor! : '#f59e0b';
  const esc = (s: string | null | undefined) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const servicesHtml = (parsed.services || [])
    .map(
      (srv) => `
      <div class="card">
        <div class="srv-top">
          <h3>${esc(srv.name)}</h3>
          ${srv.price ? `<span class="price">${esc(srv.price)}</span>` : ''}
        </div>
        ${srv.description ? `<p>${esc(srv.description)}</p>` : ''}
        <a class="btn-outline" href="#contacts">${esc(parsed.ctaText || 'Выбрать услугу')}</a>
      </div>`
    )
    .join('\n');

  const benefitsHtml = (parsed.benefits || [])
    .map((b) => `<div class="benefit">✓ ${esc(b)}</div>`)
    .join('\n');

  const contactBtns = [
    lead.phone ? `<a class="btn-primary" href="tel:${esc(lead.phone)}">Позвонить: ${esc(lead.phone)}</a>` : '',
    lead.telegram ? `<a class="btn-secondary" href="${esc(lead.telegram)}" target="_blank">Telegram</a>` : '',
    lead.whatsapp ? `<a class="btn-secondary" href="${esc(lead.whatsapp)}" target="_blank">WhatsApp</a>` : '',
    lead.vk ? `<a class="btn-secondary" href="${esc(lead.vk)}" target="_blank">ВКонтакте</a>` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(lead.name)} — ${esc(lead.category)} (${esc(lead.city)})</title>
  <style>
    :root { --accent: ${accent}; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0d1017; color: #f8fafc; line-height: 1.55; }
    .container { max-width: 1040px; margin: 0 auto; padding: 0 20px; }
    header { padding: 20px 0; border-bottom: 1px solid rgba(255,255,255,0.08); display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
    .logo { font-weight: 700; font-size: 18px; letter-spacing: -0.02em; }
    .badge { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: rgba(255,255,255,0.06); font-size: 13px; color: #cbd5e1; margin-bottom: 18px; }
    .hero { padding: 64px 0 48px; }
    .hero h1 { font-size: clamp(28px, 5vw, 48px); line-height: 1.12; letter-spacing: -0.03em; margin-bottom: 18px; max-width: 780px; }
    .hero p { font-size: 18px; color: #94a3b8; max-width: 640px; margin-bottom: 28px; }
    .actions { display: flex; gap: 12px; flex-wrap: wrap; }
    .btn-primary { display: inline-block; padding: 14px 24px; border-radius: 12px; background: var(--accent); color: #090a0d; text-decoration: none; font-weight: 700; font-size: 15px; }
    .btn-secondary { display: inline-block; padding: 14px 20px; border-radius: 12px; background: rgba(255,255,255,0.08); color: #f1f5f9; text-decoration: none; font-weight: 500; font-size: 15px; }
    .btn-outline { display: inline-block; margin-top: 14px; padding: 10px 16px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.16); color: #f1f5f9; text-decoration: none; font-size: 14px; }
    .benefits { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 24px 0 56px; }
    .benefit { background: #141923; border: 1px solid rgba(255,255,255,0.07); border-radius: 12px; padding: 16px; font-weight: 500; color: #e2e8f0; }
    section { padding: 40px 0; }
    h2 { font-size: 26px; margin-bottom: 22px; letter-spacing: -0.02em; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
    .card { background: #141923; border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 22px; display: flex; flex-direction: column; justify-content: space-between; }
    .srv-top { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; margin-bottom: 10px; }
    .srv-top h3 { font-size: 18px; }
    .price { color: #fbbf24; font-weight: 700; white-space: nowrap; }
    .card p { color: #94a3b8; font-size: 14px; }
    .contacts-box { background: #141923; border: 1px solid rgba(255,255,255,0.08); border-radius: 18px; padding: 28px; }
    footer { padding: 28px 0 44px; color: #64748b; font-size: 13px; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="logo">${esc(lead.name)}</div>
      <div class="actions">
        ${lead.phone ? `<a class="btn-secondary" href="tel:${esc(lead.phone)}">${esc(lead.phone)}</a>` : ''}
      </div>
    </header>

    <section class="hero">
      <div class="badge">${esc(lead.city)} · ${esc(lead.category)} ${lead.rating ? `· ★ ${lead.rating}` : ''}</div>
      <h1>${esc(parsed.headline)}</h1>
      <p>${esc(parsed.subheadline)}</p>
      <div class="actions">
        <a class="btn-primary" href="#contacts">${esc(parsed.ctaText || 'Оставить заявку')}</a>
        <a class="btn-secondary" href="#services">Смотреть услуги</a>
      </div>
    </section>

    ${benefitsHtml ? `<div class="benefits">${benefitsHtml}</div>` : ''}

    ${
      parsed.about
        ? `<section><h2>О компании</h2><p style="color:#cbd5e1; max-width:740px;">${esc(parsed.about)}</p></section>`
        : ''
    }

    <section id="services">
      <h2>Услуги и стоимость</h2>
      <div class="grid">${servicesHtml}</div>
    </section>

    <section id="contacts">
      <div class="contacts-box">
        <h2>Контакты и запись</h2>
        <p style="color:#94a3b8; margin-bottom:18px;">${esc(lead.city)}${lead.address ? `, ${esc(lead.address)}` : ''}</p>
        <div class="actions">${contactBtns || '<span style="color:#94a3b8">Свяжитесь с нами для записи</span>'}</div>
      </div>
    </section>

    <footer>Демо-прототип сайта для «${esc(lead.name)}»</footer>
  </div>
</body>
</html>`;
}

export async function publishDemo(
  provider: 'netlify' | 'github' | 'cloudflare',
  settings: AppSettings,
  lead: Lead,
  html: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  const slug = `${makeLeadSlug(lead)}-${lead.id}`;

  if (provider === 'netlify') {
    if (!settings.netlifyToken.trim()) {
      return { ok: false, error: 'Укажите Netlify Personal Access Token в Настройках.' };
    }
    const headers = {
      Authorization: `Bearer ${settings.netlifyToken.trim()}`,
      'Content-Type': 'application/json',
    };
    let siteId = settings.netlifySiteId.trim();
    if (!siteId) {
      const createRes = await fetch('https://api.netlify.com/api/v1/sites', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: `simplespy-${slug}`.slice(0, 58) }),
      });
      if (!createRes.ok) {
        return { ok: false, error: `Netlify ошибка создания сайта: ${createRes.status} ${await createRes.text()}` };
      }
      const siteJson = (await createRes.json()) as { id: string };
      siteId = siteJson.id;
    }

    const sha1 = crypto.createHash('sha1').update(html, 'utf8').digest('hex');
    const deployRes = await fetch(`https://api.netlify.com/api/v1/sites/${siteId}/deploys`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ files: { '/index.html': sha1 } }),
    });
    if (!deployRes.ok) {
      return { ok: false, error: `Netlify ошибка деплоя: ${deployRes.status} ${await deployRes.text()}` };
    }
    const deploy = (await deployRes.json()) as { id: string; required?: string[]; ssl_url?: string; url?: string };
    if (deploy.required?.includes(sha1)) {
      const putRes = await fetch(`https://api.netlify.com/api/v1/deploys/${deploy.id}/files/index.html`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${settings.netlifyToken.trim()}`,
          'Content-Type': 'application/octet-stream',
        },
        body: Buffer.from(html, 'utf8'),
      });
      if (!putRes.ok) {
        return { ok: false, error: `Netlify ошибка загрузки файла: ${putRes.status}` };
      }
    }
    return { ok: true, url: deploy.ssl_url || deploy.url };
  }

  if (provider === 'github') {
    if (!settings.githubToken.trim() || !settings.githubRepo.trim()) {
      return { ok: false, error: 'Укажите GitHub Token и репозиторий (owner/repo) в Настройках.' };
    }
    const repo = settings.githubRepo.trim();
    const [owner, repoName] = repo.split('/');
    if (!owner || !repoName) {
      return { ok: false, error: 'Репозиторий GitHub должен быть в формате owner/repo.' };
    }
    const filePath = `demos/${slug}/index.html`;
    const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;
    const ghHeaders = {
      Authorization: `Bearer ${settings.githubToken.trim()}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'SimpleSpy',
    };

    let existingSha: string | undefined;
    const getRes = await fetch(apiUrl, { headers: ghHeaders });
    if (getRes.ok) {
      const existing = (await getRes.json()) as { sha?: string };
      existingSha = existing.sha;
    }

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: { ...ghHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Publish demo for ${lead.name}`,
        content: Buffer.from(html, 'utf8').toString('base64'),
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });
    if (!putRes.ok) {
      return { ok: false, error: `GitHub API ошибка: ${putRes.status} ${await putRes.text()}` };
    }
    return { ok: true, url: `https://${owner}.github.io/${repoName}/demos/${slug}/` };
  }

  // Cloudflare Pages Direct Upload
  if (!settings.cloudflareToken.trim() || !settings.cloudflareAccountId.trim() || !settings.cloudflareProject.trim()) {
    return { ok: false, error: 'Укажите Cloudflare Token, Account ID и Project Name в Настройках.' };
  }
  const hash = crypto.createHash('sha256').update(html, 'utf8').digest('hex').slice(0, 32);
  const form = new FormData();
  form.append('manifest', JSON.stringify({ '/index.html': hash }));
  form.append(hash, new Blob([html], { type: 'text/html' }), 'index.html');

  const cfRes = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${settings.cloudflareAccountId.trim()}/pages/projects/${settings.cloudflareProject.trim()}/deployments`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${settings.cloudflareToken.trim()}` },
      body: form,
    }
  );
  if (!cfRes.ok) {
    return { ok: false, error: `Cloudflare ошибка: ${cfRes.status} ${await cfRes.text()}` };
  }
  const cfJson = (await cfRes.json()) as { result?: { url?: string } };
  return { ok: true, url: cfJson.result?.url };
}

function slugify(input: string): string {
  const map: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
    ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };
  return input
    .toLowerCase()
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'demo';
}
