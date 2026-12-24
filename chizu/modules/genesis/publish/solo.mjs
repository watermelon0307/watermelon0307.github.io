// 把一個應用變成不用裝芝芝也能跑的網頁。程式從自己的網站抓下來，只帶它用得到的部分，資料存在打開它的那台裝置。
// 兩種包法：一個 HTML（全部塞在同一個檔），或一個資料夾（放到網站上，可以加到主畫面、離線用）。
import { walkApp, walkSteps, eachStep, removeNodes, list } from '../../../genesis/spec.mjs';
import { compOf } from '../../../genesis/catalog.mjs';
import { lateTypes } from '../../../genesis/kit/later.mjs';
import { exportApp } from '../../../genesis/install.mjs';
import { bgOf, inkOf } from '../../../genesis/theme.mjs';
import { zip } from '../../../fmt/zip.mjs';
import { withoutSamples } from '../templates/index.mjs';
import { RUN, PAGE_CSS, START_FOLDER, START_FILE, SW, README } from './solo-parts.mjs';

const SITE = new URL('../../../../', import.meta.url), got = new Map();
const load = (path) => { if (!got.has(path)) got.set(path, fetch(new URL(path, SITE)).then((r) => { if (!r.ok) throw new Error(`少了 ${path}，等網路好一點再試一次。`); return r.text(); }).catch((e) => { got.delete(path); throw e instanceof TypeError ? new Error('要先連上網路，才抓得到網頁需要的程式。') : e; })); return got.get(path); };

// ---------- 帶哪些程式 ----------
const STATIC = /(^|[;\n}])(\s*(?:import|export)\s*(?:[\w*{}\s,$]+?\s*from\s*)?)(['"])(\.[^'"]+)\3/g, DYNAMIC = /\bimport\(\s*(['"])(\.[^'"]+)\1\s*\)/g, ADDRESS = /new URL\(\s*(['"`])(\.[^'"`$]*)\1\s*,\s*import\.meta\.url\s*\)/g;
const PICTURES = /new URL\(\s*'[^']*\/icons\/[a-z]+\.svg'\s*,\s*import\.meta\.url\s*\)\.(?:href|pathname)/g;       // 圖示直接放在網頁裡，用不到檔案
const at = (rel, from) => new URL(rel, 'x://r/' + from).pathname.slice(1), noted = (src, i) => src.slice(src.lastIndexOf('\n', i) + 1, i).includes('//');
const remark = (src, i) => /^\s*(?:\/\/|\/?\*)/.test(src.slice(src.lastIndexOf('\n', i) + 1, i));                             // 整行註解裡的範例寫法不算
const usesIn = (spec) => { const comps = new Set(), does = new Set(); walkApp(spec, (n) => { comps.add(n.type); }); walkSteps(spec, (steps) => eachStep(steps, (s) => { does.add(s.do); })); return { comps, does, chart: [...comps].some((t) => compOf(t)?.group === 'chart'), text: JSON.stringify(spec) }; };
// 平常用到才下載的那些，照應用真的用到的帶；沒列的都很小，一律帶。第三批元件（kit/late/）一個檔好幾種，問 lateTypes：這個應用有用到其中一種才帶
const OPTIONAL = {
  'chizu/charts/index.mjs': (u) => u.chart, 'chizu/graph/view.mjs': (u) => u.comps.has('relgraph'), 'chizu/graph/mind.mjs': (u) => u.comps.has('mindmap'), 'chizu/editor/index.mjs': (u) => u.comps.has('richtext'), 'chizu/genesis/kit/model.mjs': (u) => u.comps.has('model3d'), 'chizu/genesis/digest.mjs': (u) => u.does.has('digest'), 'os/travel/geo.mjs': (u) => u.comps.has('map'), 'chizu/core/sandbox.mjs': (u) => u.comps.has('custom') || u.does.has('code'), 'vendor/qrcode-generator/qrcode.js': (u) => u.comps.has('qr'),
  // 比對文字的程式連著斷詞和詞庫，加起來快一百 KB。它和匯入表格放在同一個檔（kit/late/sheets.mjs），只用匯入表格的應用不必帶
  'chizu/text/diff.mjs': (u) => u.comps.has('textdiff'),
  ...Object.fromEntries(['ai/agent', 'ai/context', 'genesis/brain', 'connect/index', 'flow/index', 'calc/sheet', 'core/notify', 'core/live', 'core/cursor', 'core/x'].map((p) => [`chizu/${p}.mjs`, () => false]))
};
async function viewFiles(u) { const src = await load('chizu/views/registry.mjs'); return [...src.matchAll(/\bV\('([a-z]+)',\s*'[^']*',\s*'[^']*',\s*'[^']*'(?:,\s*(?:null|'([a-z-]+)'))?/g)].filter(([, type]) => u.text.includes(`"${type}"`) || [...u.comps].some((t) => compOf(t)?.view === type)).map(([, type, file]) => `chizu/views/${file || type}.mjs`); }
async function gather(entry, spec) {
  const u = usesIn(spec), mods = new Map([['run.mjs', entry]]), files = new Set(), want = (p) => { const late = lateTypes(p); return late ? late.some((t) => u.comps.has(t)) : !OPTIONAL[p] || OPTIONAL[p](u); }; let todo = ['run.mjs', ...(await viewFiles(u))];
  while (todo.length) { const next = []; await Promise.all(todo.map(async (p) => { const src = mods.get(p) ?? (await load(p)); mods.set(p, src); for (const m of src.matchAll(STATIC)) if (!noted(src, m.index + m[1].length)) next.push(at(m[4], p)); for (const m of src.matchAll(DYNAMIC)) { const x = at(m[2], p); if (want(x) && !remark(src, m.index)) next.push(x); } for (const m of src.matchAll(ADDRESS)) { const x = at(m[2], p); if (/\.mjs$/.test(x)) next.push(x); else if (/\.(?:css|js)$/.test(x) && !/^yw-|fonts\/|live\.css$/.test(x) && want(x)) files.add(x); } })); todo = [...new Set(next)].filter((p) => !mods.has(p)); }
  return { mods, files: [...files] };
}

// ---------- 改寫 ----------
// 資料庫和設定換名字，同一個網站放好幾個應用（或放在芝芝旁邊）才不會混在一起
const patches = (name) => ({
  'chizu/graph/pen.mjs': [[/fetch\(SPRITE\)/, 'fetch(__chizu.sprite())']], 'chizu/core/db.mjs': [[/const NAME = 'chizu'/, `const NAME = '${name}'`]], 'chizu/core/settings.mjs': [[/const KEY = 'chizu\.settings'/, `const KEY = '${name}.settings'`]],
  'chizu/core/router.mjs': [[/export const HOME = '#\/today'/, "export const HOME = '#/p'"]], 'chizu/views/registry.mjs': [[/import\(`\.\/\$\{file \|\| type\}\.mjs`\)/, '__chizu.view(file || type)']]
});
const MISSING = (p) => (p === 'chizu/core/notify.mjs' ? 'Promise.resolve(__chizu.notify)' : "Promise.reject(new Error('網頁版沒有這個功能，要在芝芝裡才能用。'))");
function rewrite(src, path, fix, to) {
  for (const [re, by] of fix[path] || []) { if (!re.test(src)) throw new Error(`${path} 的寫法變了，暫時做不出網頁版。`); src = src.replace(re, by); }
  src = src.replace(PICTURES, "''");
  return src.replace(STATIC, (all, a, b, q, p, i, whole) => (noted(whole, i + a.length) ? all : `${a}${b}${q}${to.mod(p, at(p, path))}${q}`)).replace(DYNAMIC, (_, q, p) => to.dyn(p, at(p, path))).replace(ADDRESS, (all, q, p) => to.url(p, at(p, path), all)).replaceAll('import.meta.url', () => to.base(path));
}
const inJSON = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** 被引用的排前面：一個檔要先有網址，別人才寫得出要從哪裡拿 */
function inOrder(mods) { const out = [], state = new Map(), visit = (p) => { if (state.get(p) === 2) return; if (state.get(p) === 1) throw new Error('這個應用用到的元件互相引用，做不成單一網頁。改用「網頁資料夾」就可以。'); state.set(p, 1); const src = mods.get(p); for (const m of src.matchAll(STATIC)) if (!noted(src, m.index + m[1].length)) visit(at(m[4], p)); state.set(p, 2); out.push(p); }; for (const p of mods.keys()) visit(p); return out; }

// ---------- 圖示、顏色 ----------
async function icons(sources) { const all = new Map([...(await load('chizu/icons/sprite.svg')).matchAll(/<symbol id="([^"]+)"[\s\S]*?<\/symbol>/g)].map((m) => [m[1], m[0]])), used = new Set(); for (const s of sources) for (const [, w] of s.matchAll(/["'`]([a-z0-9][a-z0-9-]*)["'`]/g)) if (all.has(w)) used.add(w); return { sprite: `<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">${[...used].map((k) => all.get(k)).join('')}</svg>`, glyph: (n) => all.get(n) }; }
const colorOf = (css) => { const i = document.body.appendChild(Object.assign(document.createElement('i'), { hidden: true })); i.style.color = css; const c = getComputedStyle(i).color; i.remove(); return c; };
async function appIcon(spec, glyph, size, tight) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), ink = colorOf(inkOf(spec.color || 'cheese')), n = spec.icon || 'app-window', part = tight ? 0.42 : 0.52; c.width = c.height = size; g.fillStyle = colorOf(bgOf(spec.color || 'cheese')); g.fillRect(0, 0, size, size); const s = glyph(n) || (/^[a-z0-9-]+$/.test(n) ? glyph('app-window') : null);
  if (s) { const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${ink}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${s.replace(/^<symbol[^>]*>|<\/symbol>$/g, '')}</svg>`); await img.decode(); g.drawImage(img, size * (1 - part) / 2, size * (1 - part) / 2, size * part, size * part); } else { g.font = `${size * part}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, size / 2, size * 0.53); }
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

// ---------- 打包 ----------
/** 帶不出去的功能，先跟人說清楚 */
export function lossesOf(spec) { const u = usesIn(spec), out = []; if (spec.assistant || u.comps.has('aichat') || u.comps.has('aitext') || u.does.has('ai')) out.push('AI 助手和寫作'); if (list(spec.automations).length || u.does.has('flow')) out.push('定時提醒和自動化'); if (u.does.has('http')) out.push('連到其他網站的資料'); if (spec.tables.some((t) => t.kind)) out.push(`和芝芝共用的${spec.tables.filter((t) => t.kind).map((t) => t.name).join('、')}（會從空的開始）`); return out; }
/** 拿掉網頁版跑不動的東西，免得留下按了沒反應的按鈕 */
function trim(spec) { const ids = []; walkApp(spec, (n) => { if (['aichat', 'aitext'].includes(n.type)) ids.push(n.id); }); return { ...(ids.length ? removeNodes(spec, ids) : spec), assistant: null, automations: [] }; }
async function prepare(x, data) {
  const raw = await exportApp(x, { data, as: 'object' }), spec = trim(data ? raw : withoutSamples(raw)), name = 'chizu-app-' + (typeof x === 'string' ? x : x.id || spec.name).replace(/[^\w-]/g, '').slice(-12).toLowerCase(), { mods, files } = await gather(RUN, spec), css = (await Promise.all(['tokens', 'themes', 'base', 'ui'].map((f) => load(`chizu/css/${f}.css`)))).join('\n') + PAGE_CSS, { sprite, glyph } = await icons([...mods.values(), JSON.stringify(spec)]);
  return { spec, name, mods, files, css, sprite, glyph, fix: patches(name), build: Date.now().toString(36), extra: Object.fromEntries(await Promise.all(files.map(async (f) => [f, await load(f)]))) };
}
const look = (spec) => ({ id: spec.theme?.id && spec.theme.id !== 'auto' ? spec.theme.id : 'origin', mode: spec.theme?.mode === 'dark' ? 'dark' : 'light' });
const page = (p, { head, body, csp }) => `<!DOCTYPE html>
<html lang="zh-Hant-TW" data-theme="${esc(look(p.spec).id)}" data-mode="${look(p.spec).mode}">
<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${esc(p.spec.name)}</title>${p.spec.desc ? `<meta name="description" content="${esc(p.spec.desc)}">` : ''}<meta name="theme-color" content="#fff9ed"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${esc(p.spec.name)}">
${head}</head>
<body><div id="app"></div><p class="solo-wait">正在打開…</p><noscript><p class="solo-wait">要開啟 JavaScript 才能使用。</p></noscript>${p.sprite}
${body}</body></html>`;
// 程式只准連自己，不能把資料送到別的地方；圖片和嵌入的網頁是使用者自己放的網址，所以照樣能看
const CSP = (self) => `default-src ${self} data: blob:; script-src ${self} 'unsafe-inline' blob:; style-src ${self} 'unsafe-inline' data:; img-src * data: blob:; media-src * data: blob:; connect-src ${self} data: blob:; frame-src https: data: blob:; worker-src ${self} blob:`;
/** 網頁資料夾：{ 路徑: 內容 } */
export async function folderOf(x, { data = false } = {}) {
  const p = await prepare(x, data), js = (s) => s.replace(/\.mjs$/, '.js'), to = { mod: (rel) => js(rel), dyn: (rel, path) => (p.mods.has(path) ? `import('${js(rel)}')` : MISSING(path)), url: (rel, path, all) => (p.mods.has(path) ? `new URL('${js(rel)}', import.meta.url)` : all), base: () => 'import.meta.url' }, out = {}, png = async (size, tight) => new Uint8Array(await (await appIcon(p.spec, p.glyph, size, tight)).arrayBuffer());
  for (const [path, src] of p.mods) out[js(path)] = rewrite(src, path, p.fix, to); Object.assign(out, p.extra, { 'style.css': p.css, 'app.json': JSON.stringify(p.spec, null, 1), 'start.js': START_FOLDER(p.build), 'icon-192.png': await png(192), 'icon-512.png': await png(512), 'icon-mask.png': await png(512, true), 'icon-180.png': await png(180) });
  out['manifest.webmanifest'] = JSON.stringify({ name: p.spec.name, short_name: [...p.spec.name].slice(0, 12).join(''), description: p.spec.desc || '', lang: 'zh-Hant-TW', start_url: './', scope: './', display: 'standalone', background_color: '#fff9ed', theme_color: '#fff9ed', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-mask.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1);
  out['index.html'] = page(p, { csp: CSP("'self'"), head: '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png"><link rel="stylesheet" href="style.css">', body: '<script type="module" src="start.js"></script>' });
  out['sw.js'] = SW(p.name, p.build, ['./', ...Object.keys(out)]); out['先看這裡.txt'] = README(p.spec.name); return out;
}
export const packFolder = async (x, o) => new Blob([zip(await folderOf(x, o))], { type: 'application/zip' });
/** 單一網頁：程式放在同一個檔裡，打開時才一個一個變成模組 */
export async function fileOf(x, { data = false } = {}) {
  const p = await prepare(x, data), to = { mod: (rel, path) => `@@${path}@@`, dyn: (rel, path) => (p.mods.has(path) ? `__chizu.load('${path}')` : MISSING(path)), url: (rel, path) => `new URL(__chizu.url('${path}'))`, base: (path) => `'https://app.invalid/${path}'` }, order = inOrder(p.mods).map((path) => [path, rewrite(p.mods.get(path), path, p.fix, to)]), css = [p.css, ...Object.entries(p.extra).filter(([f]) => f.endsWith('.css')).map(([, s]) => s)].join('\n'), extra = Object.fromEntries(Object.entries(p.extra).filter(([f]) => !f.endsWith('.css')));
  const icon = await new Promise((ok) => appIcon(p.spec, p.glyph, 180).then((b) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }));
  return page(p, { csp: CSP(''), head: `<link rel="icon" href="${icon}"><link rel="apple-touch-icon" href="${icon}"><style>${css.replace(/<\/style/gi, '<\\/style')}</style>`, body: `<script type="application/json" id="solo-spec">${inJSON(p.spec)}</script><script type="application/json" id="solo-code">${inJSON({ order, extra })}</script><script type="module">${START_FILE(p.build)}</script>` });
}
export const packFile = async (x, o) => new Blob([await fileOf(x, o)], { type: 'text/html' });
