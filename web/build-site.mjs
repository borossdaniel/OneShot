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
const head = src
  .slice(0, cut)
  .replace(/<meta name="claude:viewport-fit-sides"[^>]*>\n?/, '');
const body = src.slice(cut);

const title = 'Qurren: your AI agent, current on the first try';
const desc = 'Coding agents install outdated libraries and write old model names, CI and Docker versions from memory. Qurren gives your agent today\'s values so it gets it right the first time. Free.';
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
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function shareTags({ title, desc, path, noindex, themeColor = '#ffffff' }) {
  const url = SITE + path;
  return [
    noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Qurren">',
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE}/og.png">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="Qurren: your AI agent writes last year\'s versions. Qurren gives it today\'s.">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${SITE}/og.png">`,
    `<meta name="theme-color" content="${themeColor}">`,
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
// The API's price per call, in euro cents, and the free calls every account gets once. Every price on the
// home page and /teams (text, table, colour block, calculator) is filled in from these two lines.
const PRICE_CENTS = 0.5;
const FREE_CALLS = 100;
const eur = (v, d) => '€' + v.toLocaleString('en-IE', { minimumFractionDigits: d, maximumFractionDigits: d });
const PRICE = {
  __PRICE__: eur(PRICE_CENTS / 100, 3),
  __PRICE_1K__: eur((1000 * PRICE_CENTS) / 100, 2),
  __PRICE_10K__: eur((10000 * PRICE_CENTS) / 100, 0),
  __PRICE_CENTS__: String(PRICE_CENTS),
  __FREE_CALLS__: String(FREE_CALLS),
  __CALC_MONTH__: eur((25000 * PRICE_CENTS) / 100, 0),
  __CALC_FIRST__: eur(((25000 - FREE_CALLS) * PRICE_CENTS) / 100, 2),
};
const fillPrices = (s) => Object.entries(PRICE).reduce((acc, [k, v]) => acc.replaceAll(k, v), s);
// The leaderboard rows (web/data.json) are baked in too, so the table shows without a second request.
const seedJson = readFileSync(join(here, 'data.json'), 'utf8').trim().replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="en" data-theme="${THEME}">
<head>
${head.replace('<title>Qurren</title>', `<title>${title}</title>`)}
<meta name="description" content="${desc}">
${shareTags({ title, desc, path: '/', themeColor: THEME === 'dark' ? '#0b0b0a' : '#ffffff' })}
<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>
</head>
<body>
${body
  .replaceAll('__MARK__', mark(30))
  .replaceAll('__APP_URL__', APP_URL)
  .replace(/__[A-Z0-9_]+__/g, (m) => PRICE[m] ?? m)
  .replace('<script type="application/json" id="field">{}</script>', () => `<script type="application/json" id="field">${fieldJson}</script>`)
  .replace('<script type="application/json" id="seed">{}</script>', () => `<script type="application/json" id="seed">${seedJson}</script>`)}
</body>
</html>
`;
writeFileSync(join(out, 'index.html'), html);

// /teams: the Qurren API's landing page (web/teams.html), on the same styles as the home page.
// Not /api: /api/* are the site's functions, which installed clients call.
const teamsArt = JSON.parse(readFileSync(join(here, 'teams-art.json'), 'utf8'));
const teamsTitle = 'Qurren API: current facts for products built on agents';
const teamsDesc = 'Today\'s AI models, package versions, GitHub Actions and runtimes over HTTPS, with a source and date on every value, plus one check before an agent says done. 100 calls free, then __PRICE__ per call. Hosted in the EU.';
const teamsBody = readFileSync(join(here, 'teams.html'), 'utf8').replace(/^<!--[\s\S]*?-->\n/, '')
  .replace('{{CHECKED}}', teamsArt.checked).replace('{{STALE}}', teamsArt.stale).replace('{{BILL}}', teamsArt.bill)
  .replaceAll('__MARK__', mark(30))
  .replaceAll('__APP_URL__', APP_URL);
writeFileSync(join(out, 'teams.html'), `<!doctype html>
<html lang="en" data-theme="${THEME}">
<head>
${head.replace('<title>Qurren</title>', `<title>${teamsTitle}</title>`)}
<meta name="description" content="${esc(fillPrices(teamsDesc))}">
${shareTags({ title: teamsTitle, desc: fillPrices(teamsDesc), path: '/teams', themeColor: THEME === 'dark' ? '#0b0b0a' : '#ffffff' })}
<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>
</head>
<body>
${fillPrices(teamsBody)}
</body>
</html>
`);
copyFileSync(join(here, 'data.json'), join(out, 'data.json'));
copyFileSync(join(here, '..', 'data', 'coverage.json'), join(out, 'coverage.json'));
cpSync(join(here, 'fonts'), join(out, 'fonts'), { recursive: true });
// Static files: share image, icons, robots.txt.
for (const f of readdirSync(join(here, 'static'))) copyFileSync(join(here, 'static', f), join(out, f));

// Small pages (privacy, imprint, terms, 404): body fragments in web/pages, one shared look.
const PAGE_CSS = `:root { color-scheme: light; --bg: #ffffff; --fg: #161412; --muted: #625e58; --line: #e7e4df; --signal: #c2390f; --wash: #f5f5f4; }
html, body { margin: 0; }
body { background: var(--bg); color: var(--fg); font: 16px/1.65 "Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; padding: max(28px, env(safe-area-inset-top)) 20px max(48px, env(safe-area-inset-bottom)); }
main { max-width: 680px; margin: 0 auto; }
a { color: var(--signal); text-underline-offset: 3px; }
.home { font: 700 15px/1 "Archivo", system-ui, sans-serif; font-stretch: 108%; letter-spacing: -0.01em; color: var(--fg); text-decoration: none; display: inline-flex; gap: 6px; align-items: center; }
.home .mark { display: block; height: 22px; width: auto; transform: translateY(-1px); }
h1 { font: 800 clamp(34px, 7vw, 52px)/1.05 "Archivo", "Arial Black", system-ui, sans-serif; letter-spacing: -0.02em; margin: 36px 0 10px; }
h2 { font: 700 20px/1.3 "Archivo", system-ui, sans-serif; margin: 36px 0 8px; }
.lead { color: var(--muted); margin: 0 0 8px; }
.short { border: 1px solid var(--line); border-radius: 14px; padding: 16px 20px; margin: 24px 0; background: var(--wash); }
.short ul { margin: 0; padding-left: 20px; }
code { font: 14px "IBM Plex Mono", ui-monospace, Menlo, monospace; background: var(--wash); padding: 2px 6px; border-radius: 5px; overflow-wrap: anywhere; }
.facts { display: grid; grid-template-columns: minmax(0, 220px) 1fr; gap: 10px 20px; margin: 28px 0; padding: 20px; border: 1px solid var(--line); border-radius: 14px; background: var(--wash); }
.facts dt { color: var(--muted); }
.facts dd { margin: 0; }
@media (max-width: 520px) { .facts { grid-template-columns: 1fr; gap: 2px; } .facts dd { margin-bottom: 12px; } }
.btn { display: inline-block; margin-top: 12px; padding: 12px 20px; border-radius: 999px; background: #ff4f1f; color: #160700; font-weight: 600; text-decoration: none; }
footer { color: var(--muted); font-size: 14px; margin-top: 48px; border-top: 1px solid var(--line); padding-top: 16px; }
footer a { color: inherit; }`;
const sitemap = ['/', '/teams'];
for (const f of readdirSync(join(here, 'pages'))) {
  const src = readFileSync(join(here, 'pages', f), 'utf8');
  const meta = JSON.parse(src.match(/^<!--\s*(\{.*\})\s*-->/)[1]);
  const name = f.replace(/\.html$/, '');
  const path = name === '404' ? '/404' : `/${name}`;
  if (!meta.noindex) sitemap.push(path);
  const t = `${meta.title} · Qurren`;
  writeFileSync(join(out, f), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(t)}</title>
<meta name="description" content="${esc(meta.desc)}">
${shareTags({ title: t, desc: meta.desc, path, noindex: meta.noindex })}
<link rel="stylesheet" href="/fonts/fonts.css">
<style>${PAGE_CSS}</style>
</head>
<body>
<main>
<a class="home" href="/">${mark(22)}Qurren</a>
${src.replace(/^<!--.*?-->\n/, '')}
<footer>Qurren · open source, MIT · <a href="/">Home</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/imprint">Imprint</a></footer>
</main>
</body>
</html>
`);
}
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
for (const f of ['events.js', 'data.js', 'field.js', '_db.js', '_stats.js']) copyFileSync(join(here, 'api', f), join(out, 'api', f));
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
  redirects: oldDomainRedirects,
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
  },
  headers: [
    { source: '/data.json', headers: [{ key: 'Cache-Control', value: 'public, max-age=300' }] },
    { source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] },
  ],
}, null, 2) + '\n');
console.log(`site built → ${out} (${Math.round(html.length / 1024)} KB)`);
