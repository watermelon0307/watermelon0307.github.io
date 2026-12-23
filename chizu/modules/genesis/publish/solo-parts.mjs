// 網頁版裡會跑的那幾段：開機、只有一個應用的外框、離線快取。是文字，打包時才寫進檔案。
/** 外框：第一次打開就把應用裝進自己的資料庫；之後換了新版會更新畫面、留下資料 */
export const RUN = `import { html, render } from './chizu/core/lib.mjs';
import { store, ready, loaded } from './chizu/core/store.mjs';
import './chizu/core/kinds.mjs';
import { settings } from './chizu/core/settings.mjs';
import { route, go, goBack } from './chizu/core/router.mjs';
import { startTheme } from './chizu/core/theme.mjs';
import { IconBtn, menu, toast, confirm, download, pickFiles } from './chizu/core/ui.mjs';
import { Overlays } from './chizu/core/ui/overlay.mjs';
import { DragLayer } from './chizu/core/ui/sort.mjs';
import { AppRunner, installApp, saveSpec, exportApp, importApp, dropApp, specOf } from './chizu/genesis/index.mjs';

const { spec: SPEC, build } = __chizu, look = SPEC.theme || {};
settings.set('theme.id', look.id && look.id !== 'auto' ? look.id : 'origin'); settings.set('theme.mode', ['dark', 'light'].includes(look.mode) ? look.mode : 'auto'); settings.set('theme.font', 'system'); startTheme();
await ready; loaded.value = true;
const mine = () => store.all('app')[0];
if (!mine()) store.update(installApp(SPEC, { rows: true, by: 'import' }).id, { build }, { undo: false });
else if (mine().build !== build) { await saveSpec(mine().id, SPEC, { label: '更新' }); store.update(mine().id, { build }, { undo: false }); }

const backup = async () => { const a = mine(); download(await exportApp(a.id, { data: true }), a.title + '-備份.json', 'application/json'); toast('備份存好了', { tone: 'ok' }); };
async function bringBack() {
  const [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; let r; try { r = importApp(await f.text()); if (r.errors.length) throw new Error(r.errors[0].text); } catch (e) { return toast('這個檔案讀不出來：' + e.message, { tone: 'bad' }); }
  if (!(await confirm({ title: '用備份換掉現在的資料？', text: '現在的內容會移到垃圾桶。', ok: '換掉' }))) return; const old = mine().id, now = installApp({ ...SPEC, tables: SPEC.tables.map((t) => ({ ...t, rows: r.spec.tables.find((x) => x.id === t.id)?.rows || t.rows })) }, { rows: true, by: 'import' }); store.update(now.id, { build }, { undo: false }); dropApp(old); toast('讀回來了', { tone: 'ok' });
}
const more = (e) => menu(e.currentTarget, [{ label: '備份資料', icon: 'download', hint: '存成一個檔案', run: backup }, { label: '讀回備份', icon: 'upload', run: bringBack }], { title: SPEC.name });
function Solo() {
  const r = route.value, app = mine(), spec = app && specOf(app); if (!spec) return null; const has = (id) => id && spec.pages.some((p) => p.id === id), page = r.id === 'p' && has(r.path[0]) ? r.path[0] : has(spec.start) ? spec.start : spec.pages[0].id;
  const nav = (to, params = {}, { replace } = {}) => { if (to === null) return goBack(); const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])).toString(); go('#/p/' + to + (q ? '?' + q : ''), { replace }); };
  return html\`<div class="solo"><\${AppRunner} app=\${app} page=\${page} params=\${r.query} onNavigate=\${nav} class="is-screen" bar=\${{ right: html\`<\${IconBtn} n="dots-three" label="更多" onClick=\${more} />\` }} /></div><\${Overlays} /><\${DragLayer} />\`;
}
document.querySelector('.solo-wait')?.remove(); render(html\`<\${Solo} />\`, document.getElementById('app')); document.documentElement.classList.add('is-up');
`;
export const PAGE_CSS = `
html, body { height: 100%; margin: 0; } #app { height: 100%; } .solo { position: fixed; inset: 0; display: grid; container: pane / inline-size; background: var(--bg); } .solo-wait { position: fixed; inset: 45% 20px auto; text-align: center; color: #6d5a50; font: 1rem/1.6 system-ui, sans-serif; }
`;
// 網頁版的系統通知：只在打開的時候會跳
const NOTIFY = `{ permission: { peek: () => globalThis.Notification?.permission || 'denied' }, askPermission: async () => (globalThis.Notification ? Notification.requestPermission() : 'denied'), whyNot: () => '這台裝置沒有開通知，所以只顯示在畫面上。', show: ({ title, body }) => { try { new Notification(title, { body, icon: 'icon-192.png' }); } catch { /* 手機要靠背景服務才能跳，跳不出來就算了 */ } } }`;
const FAIL = `const el = document.querySelector('.solo-wait'); if (el) el.textContent = '打不開：' + e.message; console.error(e);`;
const SPRITE = `() => 'data:image/svg+xml,' + encodeURIComponent(document.querySelector('body > svg').outerHTML)`;      // 關聯圖是畫在畫布上的，要自己讀圖示的線條
export const START_FOLDER = (build) => `const load = (p) => import('./' + p.replace(/\\.mjs$/, '.js'));
try {
  globalThis.__chizu = { build: '${build}', spec: await (await fetch('./app.json')).json(), load, view: (n) => load('chizu/views/' + n + '.mjs'), notify: ${NOTIFY}, sprite: ${SPRITE} };
  await import('./run.js'); if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch (e) { ${FAIL} }
`;
export const START_FILE = (build) => `try {
  const read = (id) => JSON.parse(document.getElementById(id).textContent), { order, extra } = read('solo-code'), at = new Map(), put = (s, type) => URL.createObjectURL(new Blob([s], { type }));
  for (const [p, s] of Object.entries(extra)) at.set(p, put(s, 'text/javascript'));
  for (const [p, s] of order) at.set(p, put(s.replace(/@@([^@]+)@@/g, (_, x) => at.get(x)), 'text/javascript'));
  const load = (p) => import(at.get(p)); globalThis.__chizu = { build: '${build}', spec: read('solo-spec'), load, view: (n) => load('chizu/views/' + n + '.mjs'), url: (p) => at.get(p) || (p.endsWith('.css') ? 'data:text/css,' : 'https://app.invalid/' + p), notify: ${NOTIFY}, sprite: ${SPRITE} };
  await load('run.mjs');
} catch (e) { ${FAIL} }`;
/** 先看快取：離線也能開。名字帶版本，換新版時舊的會清掉 */
export const SW = (name, build, files) => `const NAME = '${name}:', NOW = NAME + '${build}', FILES = ${JSON.stringify(files)};
addEventListener('install', (e) => e.waitUntil(caches.open(NOW).then((c) => c.addAll(FILES.map((f) => new Request(encodeURI(f), { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith(NAME) && k !== NOW).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', (e) => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(NOW).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request))); });
`;
export const README = (name) => `「${name}」網頁資料夾

這是一個完整的小網站，不用安裝芝芝也能用。

怎麼放上去
1. 把整個資料夾放到任何 https 的網站空間（例如 GitHub Pages，或你自己的網站）。
2. 用手機打開那個網址，選「加到主畫面」，就會像一般的 App。打開過一次之後，離線也能用。

直接在電腦上點 index.html 是打不開的，瀏覽器不准這樣載入程式。想要一個點了就開的檔案，請在芝芝選「一個網頁檔」。

資料在哪裡
資料存在打開它的那台裝置、那個瀏覽器裡，不會傳到別的地方，換一台就看不到。右上角「更多」可以備份，也可以讀回來。
`;
