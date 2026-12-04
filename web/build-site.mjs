#!/usr/bin/env node
// Turns web/landing.html (written as an artifact fragment) into a standalone website in
// deploy/oneshot/ (the folder is linked to the Vercel project "oneshot"): a full HTML document plus data.json. Deploy with:
//   node web/build-data.mjs && node web/build-site.mjs && vercel deploy deploy/oneshot --prod

import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'deploy', 'oneshot');
mkdirSync(out, { recursive: true });

const src = readFileSync(join(here, 'landing.html'), 'utf8');
const cut = src.indexOf('</style>') + '</style>'.length;
// Theme before first paint: the visitor's choice (localStorage) or the system setting; no flash of the wrong one.
// Internal links: Speculation Rules prefetch on press (Chrome); shell.js prefetches on mouse hover everywhere.
// Vercel Web Analytics: cookieless page-view counts (what it records is on /privacy).
const THEME_HEAD = `<script>(function(){var d=document.documentElement,t;try{t=localStorage.getItem('qurren-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';d.setAttribute('data-theme',t)})()</script>
<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/api/*"}}]},"eagerness":"conservative"}]}</script>
<script defer src="/_vercel/insights/script.js"></script>`;
// Fonts: the @font-face rules inline (no extra request before text can render), the two above-the-fold fonts preloaded.
const FONTS_CSS = readFileSync(join(here, 'fonts', 'fonts.css'), 'utf8').replace(/\/\*[^*]*\*\/\n/g, '').trim();
const head = src
  .slice(0, cut)
  .replace(/<meta name="claude:viewport-fit-sides"[^>]*>\n?/, '')
  .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n${THEME_HEAD}`)
  .replace('<link rel="stylesheet" href="/fonts/fonts.css">', `<link rel="preload" href="/fonts/InstrumentSans-latin.woff2" as="font" type="font/woff2" crossorigin>\n<style>${FONTS_CSS}</style>`);
const body = src.slice(cut);

const title = 'Qurren: your AI agent, right the first time';
const desc = 'Your AI coding agent, right the first time: 33% lower agent cost, 29% faster and more often correct than an agent that looks things up, measured on real coding tasks. Free and open source.';
// The logo mark lives in one file (web/brand/mark.svg); see web/brand/README.md to swap it.
const MARK_SVG = readFileSync(join(here, 'brand', 'mark.svg'), 'utf8').trim();
// Next to the wordmark: mark-nav.svg (cropped to the ink, a touch heavier so it matches the letters' weight at 22-30 px).
const MARK_NAV = readFileSync(join(here, 'brand', 'mark-nav.svg'), 'utf8').trim();
const [, , NAV_W, NAV_H] = MARK_NAV.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
const mark = (height, cls = 'mark') => MARK_NAV.replace('<svg ', `<svg class="${cls}" width="${Math.round((height * NAV_W) / NAV_H)}" height="${height}" aria-hidden="true" focusable="false" `);
// Tab icon: the mark in white on a near-black rounded square (favicon.svg, thicker stroke so it reads at 16 px).
const favicon = 'data:image/svg+xml,' + encodeURIComponent(readFileSync(join(here, 'brand', 'favicon.svg'), 'utf8').trim());

// One canonical host: www (the apex redirects there).
const SITE = 'https://www.qurren.com';

// Lucide icons (ISC licence, lucide-static 1.87.0): web/lucide.json holds the ones the site uses.
// Write {{i:name}} in any page and it becomes the inline SVG.
const LUCIDE = JSON.parse(readFileSync(join(here, 'lucide.json'), 'utf8'));
const icon = (n, cls = 'i') => {
  if (!LUCIDE[n]) throw new Error(`No Lucide icon "${n}" in web/lucide.json`);
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE[n]}</svg>`;
};
const icons = (t) => t.replace(/\{\{i:([a-z0-9-]+)\}\}/g, (_, n) => icon(n));
// The shared shell (web/shell.css + web/shell.js): nav, phone menu, footer, buttons, copy feedback.
const SHELL_CSS = readFileSync(join(here, 'shell.css'), 'utf8').trim();
const SHELL_JS = readFileSync(join(here, 'shell.js'), 'utf8').trim();
// Who runs Qurren: the same details as the API app's lib/company.ts.
const COMPANY = { name: 'Findwell', address: 'Van Vollenhovenstraat 3-213, 3016 BE Rotterdam, the Netherlands', kvk: '92838812', vat: 'NL004923839B69', email: 'hello@qurren.com' };
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function shareTags({ title, desc, path, noindex, themeColor = '#ffffff', og = '/og.png', ogAlt = 'Qurren: your agent, right the first time. The agent wrote claude-opus-4-8, checkout@v4 and node:24; Qurren gives it 5.5, v7 and 26.' }) {
  const url = SITE + path;
  return [
    noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Qurren">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE}${og}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${esc(ogAlt)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${SITE}${og}">`,
    `<meta name="theme-color" content="#f8f6f1" media="(prefers-color-scheme: light)">`,
    `<meta name="theme-color" content="${themeColor === '#ffffff' ? '#0b0b0a' : themeColor}" media="(prefers-color-scheme: dark)">`,
    `<link rel="icon" href="${favicon}" type="image/svg+xml">`,
    '<link rel="alternate icon" href="/favicon.ico" sizes="32x32">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
  ].join('\n');
}

// The field study (data/field.json) is small: bake it into the page.
const fieldJson = (() => {
  try {
    return readFileSync(join(here, '..', 'data', 'field.json'), 'utf8').trim().replace(/</g, '\\u003c');
  } catch {
    return '{}';
  }
})();

// Two looks from one page: dark is the default; SITE_THEME=light builds the light one.
const THEME = process.env.SITE_THEME === 'light' ? 'light' : 'dark';
// The paid API's app (sign-up, sign-in, docs, /v1): every "Get an API key", "Sign in" and docs link on both
// pages comes from here (or set QURREN_APP_URL, for example to an API preview).
const APP_URL = (process.env.QURREN_APP_URL || 'https://api.qurren.com').replace(/\/$/, '');
// "Book a call" on /contact-sales: Daniel's 20-minute intro on Calendly (QURREN_BOOK_CALL_URL overrides it).
const BOOK_CALL_URL = process.env.QURREN_BOOK_CALL_URL || 'https://calendly.com/daniel-qurren/qurren-intro-20-min';

// One nav for /teams and every new page. The home page keeps its own section links.
const NAV = [
  { href: '/', label: 'Open source', icon: 'terminal', note: 'CLI, MCP, Action' },
  { href: '/teams', label: 'API', icon: 'zap', note: 'Pay per call' },
  { href: '/integrations', label: 'Integrations', icon: 'plug' },
  { href: `${APP_URL}/docs`, label: 'Docs', icon: 'book-open' },
  { href: '/trust', label: 'Trust', icon: 'shield-check' },
];
const MORE = [
  { href: '/changelog', label: 'Changelog', icon: 'history' },
  { href: '/status', label: 'Status', icon: 'activity' },
  { href: '/contact-sales', label: 'Contact sales', icon: 'message-square-text' },
  { href: `${APP_URL}/sign-in`, label: 'Sign in', icon: 'key-round' },
];
const THEME_BTN = `<button class="theme-btn" type="button" data-theme-toggle aria-label="Switch between light and dark">${icon('sun', 'i sun')}${icon('moon', 'i moon')}</button>`;
function navHtml(active) {
  const cur = (h) => (h === active ? ' aria-current="page"' : '');
  return `<header class="nav shell-nav" id="nav">
  <div class="wrap">
    <a class="brand" href="/" aria-label="Qurren home">${mark(30)}Qurren</a>
    <nav class="navlinks" aria-label="Main">
${NAV.map((n) => `      <a class="hide-m" href="${n.href}"${cur(n.href)}>${n.label}</a>`).join('\n')}
      <a class="sales" href="/contact-sales"${cur('/contact-sales')}>Contact sales</a>
      <a class="pill" href="${APP_URL}/sign-up">Get an API key</a>
      ${THEME_BTN}
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="mnav" aria-label="Menu">${icon('menu', 'i m')}${icon('x', 'i x')}</button>
    </nav>
  </div>
</header>
<nav class="mnav" id="mnav" aria-label="Menu">
${[...NAV, ...MORE].map((n) => `  <a href="${n.href}"${cur(n.href)}>${icon(n.icon)}${n.label}${n.note ? `<small>${n.note}</small>` : ''}</a>`).join('\n')}
</nav>`;
}
function footerHtml() {
  const col = (title, links) => `<div class="ft-col"><h3>${title}</h3><ul>${links.map(([h, t]) => `<li><a href="${h}"${h.startsWith('http') && !h.startsWith(APP_URL) ? ' target="_blank" rel="noopener"' : ''}>${t}${icon('arrow-up-right')}</a></li>`).join('')}</ul></div>`;
  return `<footer class="sitefoot">
  <div class="wrap">
    <div class="ft-top">
      <div class="ft-brand">
        <a class="brand" href="/" aria-label="Qurren home">${mark(26)}Qurren</a>
        <p>Today's model names, package versions, GitHub Actions and runtimes for AI coding agents. Free and open source for developers, a pay-per-call API for companies. Built and hosted in the EU.</p>
        <a class="ft-status" href="/status" data-s="unknown"><i></i><span>System status</span></a>
      </div>
      <div class="ft-cols">
        ${col('Product', [['/', 'Open-source tool'], ['/teams', 'API for teams'], ['/integrations', 'Integrations'], [`${APP_URL}/docs`, 'API docs'], ['/changelog', 'Changelog'], ['/status', 'Status']])}
        ${col('Company', [['/contact-sales', 'Contact sales'], ['/trust', 'Trust centre'], ['/trust#disclosure', 'Report a vulnerability'], ['/data', 'Open data'], ['/reports/ai-companies-ship-retired-models', 'Report: retired AI models'], ['https://github.com/borossdaniel/Qurren', 'GitHub']])}
        ${col('Legal', [[`${APP_URL}/dpa`, 'DPA'], ['/privacy', 'Privacy (open source)'], [`${APP_URL}/privacy`, 'Privacy (API)'], ['/terms', 'Terms'], ['/imprint', 'Imprint']])}
      </div>
    </div>
    <div class="ft-bottom">
      <span>© 2026 ${COMPANY.name}, ${COMPANY.address}. KvK ${COMPANY.kvk}, VAT ${COMPANY.vat}.</span>
      <span>Icons by <a href="https://lucide.dev" target="_blank" rel="noopener">Lucide</a> (ISC). Effects adapted from Magic UI, React Bits, Motion Primitives and trink-ui. <a href="https://github.com/borossdaniel/Qurren/blob/main/web/CREDITS.md">Credits</a></span>
    </div>
  </div>
</footer>`;
}
const FOOTER = footerHtml();
// The API's price per call, in euro cents, and the free calls every organisation gets each calendar month. Every
// price on the site (text, tables, calculator) is filled in from these two lines.
const PRICE_CENTS = 0.5;
const FREE_CALLS = 1000;
const eur = (v, d) => '€' + v.toLocaleString('en-IE', { minimumFractionDigits: d, maximumFractionDigits: d });
const PRICE = {
  __PRICE__: eur(PRICE_CENTS / 100, 3),
  __PRICE_1K__: eur((1000 * PRICE_CENTS) / 100, 2),
  __PRICE_10K__: eur((10000 * PRICE_CENTS) / 100, 0),
  __PRICE_CENTS__: String(PRICE_CENTS),
  __FREE_CALLS__: FREE_CALLS.toLocaleString('en'),
  __FREE_N__: String(FREE_CALLS),
  __CALC_MONTH__: eur(((25000 - FREE_CALLS) * PRICE_CENTS) / 100, 0),
};
// What the API is worth to an agent, for the /teams calculator. Measured against agents that look things up
// on the web (Claude Code, Sonnet; results/release-v1 and branch value-per-catch, VALUE-PER-CATCH.md):
// per task $0.51 -> $0.34 agent cost (-$0.17) and 85 s -> 60 s (-25 s). Qurren calls per task: 2.6 on those six
// tasks (median 2), 3.1 with the model-rules task; 3 is used, the conservative end. USD -> EUR at the ECB
// rate of 3 Dec 2026 (1.0827 USD per EUR), the same as the API app.
// Only some agent tasks touch a model, package, runtime or CI version; only those get the saving. No data we have
// measures that share yet (the opt-in stats don't log checks that found nothing; the repo scan counts repos, not
// tasks), so the default is an assumption, labelled as one on the page, and the visitor can change it.
const VALUE = { usdPerTask: 0.17, secondsPerTask: 25, callsPerTask: 3, usdPerEur: 1.0827, share: 0.3 };
const saveEur = (calls) => ((calls / VALUE.callsPerTask) * VALUE.share * VALUE.usdPerTask) / VALUE.usdPerEur;
const saveHours = (calls) => ((calls / VALUE.callsPerTask) * VALUE.share * VALUE.secondsPerTask) / 3600;
// The ratio compares the saving with the list price of all the calls (free ones included), not with the bill.
const ratio = (v) => (v < 10 ? (Math.floor(v * 10) / 10).toFixed(1) : String(Math.floor(v)));
Object.assign(PRICE, {
  __VALUE_USD__: VALUE.usdPerTask.toFixed(2),
  __VALUE_S__: String(VALUE.secondsPerTask),
  __VALUE_CALLS__: String(VALUE.callsPerTask),
  __VALUE_FX__: String(VALUE.usdPerEur),
  __VALUE_SHARE__: String(Math.round(VALUE.share * 100)),
  __CALC_SAVE__: eur(Math.round(saveEur(25000)), 0),
  __CALC_HOURS__: String(Math.round(saveHours(25000))),
  __CALC_X__: ratio(saveEur(25000) / ((25000 * PRICE_CENTS) / 100)),
});
const fillPrices = (s) => Object.entries(PRICE).reduce((acc, [k, v]) => acc.replaceAll(k, v), s);
// The leaderboard rows (web/data.json) are baked in too, so the table shows without a second request.
const seedJson = readFileSync(join(here, 'data.json'), 'utf8').trim().replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="en" data-theme="${THEME}">
<head>
${head.replace('<title>Qurren</title>', `<title>${title}</title>`)}
<meta name="description" content="${desc}">
${shareTags({ title, desc, path: '/', themeColor: THEME === 'dark' ? '#0b0b0a' : '#ffffff' })}
<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}
${SHELL_CSS}</style>
</head>
<body>
${body
  .replace('__FOOTER__', () => FOOTER)
  .replace('__THEME_BTN__', () => THEME_BTN)
  .replaceAll('__MARK__', mark(30))
  .replaceAll('__APP_URL__', APP_URL)
  .replace(/__[A-Z0-9_]+__/g, (m) => PRICE[m] ?? m)
  .replace('<script type="application/json" id="field">{}</script>', () => `<script type="application/json" id="field">${fieldJson}</script>`)
  .replace('<script type="application/json" id="seed">{}</script>', () => `<script type="application/json" id="seed">${seedJson}</script>`)}
<script>${SHELL_JS}</script>
</body>
</html>
`;
writeFileSync(join(out, 'index.html'), html);

// /teams: the Qurren API's landing page (web/teams.html), on the same styles as the home page.
// Not /api: /api/* are the site's functions, which installed clients call.
const teamsArt = JSON.parse(readFileSync(join(here, 'teams-art.json'), 'utf8'));
const teamsTitle = 'Qurren API: current facts for products built on agents';
const teamsDesc = 'Today\'s AI models, package versions, GitHub Actions and runtimes over HTTPS, with a source and date on every value, plus one check before an agent says done. __FREE_CALLS__ calls free every month, then __PRICE__ per call. Hosted in the EU.';
const teamsBody = readFileSync(join(here, 'teams.html'), 'utf8').replace(/^<!--[\s\S]*?-->\n/, '')
  .replace('{{CHECKED}}', teamsArt.checked).replace('{{STALE}}', teamsArt.stale).replace('{{BILL}}', teamsArt.bill)
  .replace('__NAV__', () => navHtml('/teams'))
  .replace('__FOOTER__', () => FOOTER)
  .replaceAll('__MARK__', mark(30))
  .replaceAll('__APP_URL__', APP_URL);
writeFileSync(join(out, 'teams.html'), `<!doctype html>
<html lang="en" data-theme="${THEME}">
<head>
${head.replace('<title>Qurren</title>', `<title>${teamsTitle}</title>`)}
<meta name="description" content="${esc(fillPrices(teamsDesc))}">
${shareTags({ title: teamsTitle, desc: fillPrices(teamsDesc), path: '/teams', themeColor: THEME === 'dark' ? '#0b0b0a' : '#ffffff' })}
<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}
${SHELL_CSS}</style>
</head>
<body>
${icons(fillPrices(teamsBody))}
<script>${SHELL_JS}</script>
</body>
</html>
`);
copyFileSync(join(here, 'data.json'), join(out, 'data.json'));
copyFileSync(join(here, '..', 'data', 'coverage.json'), join(out, 'coverage.json'));
cpSync(join(here, 'fonts'), join(out, 'fonts'), { recursive: true });
// Static files: share image, icons, robots.txt.
for (const f of readdirSync(join(here, 'static'))) copyFileSync(join(here, 'static', f), join(out, f));

// Every other page is a fragment with a JSON comment on its first line ({"title", "desc", "path"?, "noindex"?}),
// rendered on the same shell: the landing page's styles, the shared nav and footer.
//   web/pages/*.html  small text pages (privacy, terms, imprint, data, 404), set as prose
//   web/pro/*.html    the company pages (trust, DPA, status, contact sales, integrations, changelog)
const sitemap = ['/', '/teams'];
const fill = (t) => icons(fillPrices(t))
  .replaceAll('__MARK__', mark(30))
  .replaceAll('__APP_URL__', APP_URL)
  .replaceAll('__BOOK_CALL_URL__', BOOK_CALL_URL)
  .replaceAll('__COMPANY_NAME__', COMPANY.name)
  .replaceAll('__COMPANY_ADDRESS__', COMPANY.address)
  .replaceAll('__COMPANY_KVK__', COMPANY.kvk)
  .replaceAll('__COMPANY_VAT__', COMPANY.vat)
  .replaceAll('__COMPANY_EMAIL__', COMPANY.email)
  .replaceAll('__FIELD_JSON__', fieldJson);
// Text pages: the head (everything before the first <h2>) across the width, then the text in a readable column with
// a table of contents built from its <h2>s (shown when there are three or more).
const slug = (t) => t.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function docLayout(content) {
  const cut = content.search(/<h2[\s>]/);
  const head = cut < 0 ? content : content.slice(0, cut);
  const toc = [];
  const body = (cut < 0 ? '' : content.slice(cut)).replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/g, (m, attrs, inner) => {
    const id = attrs.match(/id="([^"]+)"/)?.[1] || slug(inner);
    toc.push([id, inner.replace(/<[^>]+>/g, '')]);
    return attrs.includes('id=') ? m : `<h2 id="${id}"${attrs}>${inner}</h2>`;
  });
  const hasToc = toc.length >= 3;
  // A "short version" card sits beside the title on wide screens.
  const aside = head.match(/<div class="short">[\s\S]*?<\/ul>\s*<\/div>/)?.[0] || '';
  const title = aside ? head.replace(aside, '') : head;
  return `<main class="wrap doc">
<header class="doc-head${aside ? ' has-aside' : ''}">
<div class="doc-title">
${title.trim()}
</div>${aside ? `\n${aside}` : ''}
</header>
${body ? `<div class="doc-grid${hasToc ? ' has-toc' : ''}">
${hasToc ? `<nav class="doc-toc" aria-label="On this page"><b>On this page</b><ol>${toc.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ol></nav>\n` : ''}<div class="doc-body">
${body.trim()}
</div>
</div>` : ''}
</main>`;
}
function renderPage(file, dir, prose) {
  const src = readFileSync(join(here, dir, file), 'utf8');
  const meta = JSON.parse(src.match(/^<!--\s*(\{.*\})\s*-->/)[1]);
  const name = file.replace(/\.html$/, '');
  const path = meta.path || (name === '404' ? '/404' : `/${name}`);
  if (!meta.noindex) sitemap.push(path);
  const t = meta.fullTitle || `${meta.title} · Qurren`;
  const content = fill(src.replace(/^<!--.*?-->\n/, ''));
  const target = join(out, `${path.slice(1)}.html`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `<!doctype html>
<html lang="en" data-theme="${THEME}">
<head>
${head.replace('<title>Qurren</title>', `<title>${esc(t)}</title>`)}
<meta name="description" content="${esc(meta.desc)}">
${shareTags({ title: t, desc: meta.desc, path, noindex: meta.noindex, og: meta.og, ogAlt: meta.ogAlt, themeColor: THEME === 'dark' ? '#0b0b0a' : '#ffffff' })}
<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}
${SHELL_CSS}</style>
</head>
<body data-shell="full">
${navHtml(path)}
${prose && !meta.wide ? docLayout(content) : `<main>\n${content}\n</main>`}
${FOOTER}
<script>${SHELL_JS}</script>
</body>
</html>
`);
}
for (const f of readdirSync(join(here, 'pages'))) renderPage(f, 'pages', true);
for (const f of readdirSync(join(here, 'pro'))) renderPage(f, 'pro', false);
// llms.txt (a map of the site for AI agents) and llms-full.txt (the facts an agent needs), prices filled in.
for (const f of ['llms.txt', 'llms-full.txt']) writeFileSync(join(out, f), fill(readFileSync(join(here, 'llms', f), 'utf8')).replace(/\{\{i:[a-z0-9-]+\}\}/g, ''));
// Responsible disclosure (RFC 9116), linked from /trust.
mkdirSync(join(out, '.well-known'), { recursive: true });
const securityTxt = `Contact: mailto:security@qurren.com
Expires: 2027-12-01T00:00:00.000Z
Preferred-Languages: en, nl
Canonical: ${SITE}/.well-known/security.txt
Policy: ${SITE}/trust#disclosure
`;
writeFileSync(join(out, '.well-known', 'security.txt'), securityTxt);
writeFileSync(join(out, 'security.txt'), securityTxt);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}
</urlset>
`);
// Hosted facts: a serverless function at /facts.json (see web/api/facts.js).
mkdirSync(join(out, 'api', '_data'), { recursive: true });
copyFileSync(join(here, 'api', 'facts.js'), join(out, 'api', 'facts.js'));
for (const f of ['models.json', 'retirements.json']) copyFileSync(join(here, '..', 'data', f), join(out, 'api', '_data', f));
// Repo check on the website (/api/scan): the same checker the CLI runs.
copyFileSync(join(here, 'api', 'scan.js'), join(out, 'api', 'scan.js'));
copyFileSync(join(here, 'api', 'badge.js'), join(out, 'api', 'badge.js'));
// Shared corrections (opt-in): intake, public numbers, open dataset.
for (const f of ['events.js', 'data.js', 'field.js', '_db.js', '_stats.js', 'status.js', 'contact.js']) copyFileSync(join(here, 'api', f), join(out, 'api', f));
cpSync(join(here, '..', 'src'), join(out, 'api', '_lib', 'src'), { recursive: true });
cpSync(join(here, '..', 'data'), join(out, 'api', '_lib', 'data'), { recursive: true });
// The only dependency, for the website's functions (not the npm package): the Neon driver.
writeFileSync(join(out, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies: { '@neondatabase/serverless': '1.2.1' } }, null, 2) + '\n');
// The old domain: every page moves to qurren.com (308, path kept), but the machine endpoints older
// installs call (/api/*, /facts.json, /field.json, /dataset.*, /badge/*) keep answering on oneshotagent.dev.
const OLD_HOSTS = ['oneshotagent.dev', 'www.oneshotagent.dev'];
const KEEP_ON_OLD = '(?!api/|facts\\.json$|field\\.json$|dataset\\.(?:csv|json)$|badge/)';
const oldDomainRedirects = OLD_HOSTS.flatMap((host) => [
  { source: '/', has: [{ type: 'host', value: host }], destination: SITE + '/', permanent: true },
  { source: `/:path(${KEEP_ON_OLD}.+)`, has: [{ type: 'host', value: host }], destination: SITE + '/:path', permanent: true },
]);
writeFileSync(join(out, 'vercel.json'), JSON.stringify({
  cleanUrls: true,
  // Functions run in Frankfurt, next to the database (Neon, Frankfurt); the trust centre says so.
  regions: ['fra1'],
  // One DPA, on the API's site.
  redirects: [{ source: '/legal/dpa', destination: `${APP_URL}/dpa`, permanent: true }, ...oldDomainRedirects],
  rewrites: [
    { source: '/facts.json', destination: '/api/facts' },
    { source: '/badge/:owner/:file', destination: '/api/badge?repo=:owner/:file' },
    { source: '/field.json', destination: '/api/field' },
    { source: '/dataset.csv', destination: '/api/data?format=csv' },
    { source: '/dataset.json', destination: '/api/data?format=json' },
  ],
  functions: {
    'api/scan.js': { maxDuration: 60, includeFiles: 'api/_lib/**' },
    'api/badge.js': { maxDuration: 60, includeFiles: 'api/_lib/**' },
    'api/events.js': { maxDuration: 15, includeFiles: 'api/_lib/src/**' },
    'api/data.js': { maxDuration: 30, includeFiles: 'api/_lib/data/coverage.json' },
    'api/field.js': { maxDuration: 10, includeFiles: 'api/_lib/data/field.json' },
    'api/status.js': { maxDuration: 20 },
    'api/contact.js': { maxDuration: 15 },
  },
  headers: [
    { source: '/data.json', headers: [{ key: 'Cache-Control', value: 'public, max-age=300' }] },
    { source: '/(.well-known/)?security.txt', headers: [{ key: 'Content-Type', value: 'text/plain; charset=utf-8' }] },
    { source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
    ] },
  ],
}, null, 2) + '\n');
console.log(`site built → ${out} (${Math.round(html.length / 1024)} KB)`);
