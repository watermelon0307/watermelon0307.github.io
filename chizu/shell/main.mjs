// 開機：先畫外殼，再讀資料與模組。任何一個模組壞掉都不影響其他。
import { html, render, effect } from '../core/lib.mjs';
import { ready, store, flush, saveState, loaded } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { modules, defineCommand } from '../core/registry.mjs';
import { startTheme, setLook, defineTheme, pickTheme } from '../core/theme.mjs';
import { startReminders } from '../core/remind.mjs';
import { go, goBack, canBack, openSplit, route, closeSplit, split } from '../core/router.mjs';
import { toast, closeTop } from '../core/ui/overlay.mjs';
import { leaving, me } from '../core/account.mjs';
import { loadModules } from '../modules/index.mjs';
import { App } from './app.mjs';
import { booting, update } from './state.mjs';
import { openPalette } from './palette.mjs';
import { openCapture } from './capture.mjs';
import { openLook, allThemes } from '../core/ui/look.mjs';

for (const t of settings.peek('theme.mine', [])) defineTheme(t); startTheme();
effect(() => { if (settings.get('sound.on', false)) import('../core/sound.mjs').then((m) => m.startSounds()); });
defineCommand({ id: 'find', title: '搜尋與指令', icon: 'magnifying-glass', keys: ['mod+k', 'mod+p'], anywhere: true, run: () => openPalette() });
defineCommand({ id: 'capture', title: '記下新的東西', icon: 'plus-circle', keys: ['mod+shift+n', 'alt+n'], tip: true, keywords: '新增 快速 筆記 捕捉', run: () => openCapture() });
defineCommand({ id: 'capture-task', title: '快速待辦', icon: 'check-circle', keys: ['mod+shift+t', 'alt+t'], keywords: '新增 任務', run: () => openCapture({ as: 'task' }) });
defineCommand({ id: 'split', title: '左右並排', icon: 'square-split-horizontal', keys: 'mod+\\', run: () => (split.peek() ? closeSplit() : openSplit(route.peek().hash)) });
defineCommand({ id: 'new-tab', title: '開新分頁', icon: 'tabs', keys: 'alt+w', run: () => go('#/today', { tab: true }) });
defineCommand({ id: 'dark', title: '切換日夜', icon: 'moon-stars', keywords: '深色 暗色 夜間 主題', tip: true, run: () => setLook({ mode: document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark' }) });
defineCommand({ id: 'look', title: '切換外觀', icon: 'palette', keys: 'alt+u', tip: true, keywords: 'UI 介面 主題 佈景 顏色 毛玻璃 圓角 字體', anywhere: true, run: openLook });
defineCommand({ id: 'bring-over', title: '把登入前寫的搬過來', icon: 'package-open', keywords: '帳號 登入 不見了 找不到 訪客 資料', when: () => me.peek().signedIn, run: () => import('../core/owner.mjs').then((m) => m.askOwner({ force: true })) });
for (const t of allThemes()) defineCommand({ id: 'theme-' + t.id, title: '主題：' + t.name, icon: 'swatch-book', keywords: `外觀 介面 ${t.desc}`, run: () => pickTheme(t.id) });

const root = document.getElementById('app');
render(html`<${App} />`, root); document.documentElement.classList.add('is-up');
await ready; loaded.value = true;
await loadModules(); try { const n = store.mend(); if (n) console.info(`有 ${n} 筆資料的欄位不對，先用說得通的值顯示`); } catch (e) { console.error(e); } booting.value = false;
for (const m of modules.values()) { try { m.onBoot?.(); } catch (e) { console.error('模組開機出錯', m.id, e); } }
startReminders();
// 登入前寫的東西在另一份資料裡，問一聲要不要搬過來
if (me.peek().signedIn) setTimeout(() => import('../core/owner.mjs').then((m) => m.askOwner()).catch((e) => console.warn(e)), 1200);

// 手機鍵盤的高度：底部的玻璃與面板跟著往上讓
const vv = window.visualViewport; if (vv) { const kb = () => { const k = Math.round(innerHeight - vv.height - vv.offsetTop), on = k > 90, d = document.documentElement; d.toggleAttribute('data-kb', on); d.style.setProperty('--kb', on ? k + 'px' : '0px'); }; vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
// 餘溫換帳號或換身分時，會等這裡把東西寫完才重新載入
window.__yuwenLocal = { flush }; document.addEventListener('yw:owner-leaving', () => flush());

// 離開前把還沒寫進去的存好；存不進去時要講清楚
addEventListener('pagehide', () => flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('beforeunload', (e) => { if (saveState.peek() !== 'saved') { flush(); e.preventDefault(); } });
let warned = false; effect(() => { if (saveState.value === 'error' && !warned) { warned = true; toast('這台裝置的空間不夠，最新的修改還沒存進去', { tone: 'bad', action: { label: '看怎麼處理', run: () => go('#/sync') }, ms: 12000 }); } else if (saveState.value === 'saved') warned = false; });
store.on((e) => { if (e.type === 'change' && !settings.peek('persist') && navigator.storage?.persist) { settings.set('persist', 'asked'); navigator.storage.persist().then((ok) => settings.set('persist', ok ? 'yes' : 'no'), () => {}); } });

// 從外面進來：分享、用芝芝開啟檔案、主畫面捷徑
const q = new URLSearchParams(location.search);
if (q.has('capture')) openCapture(); if (q.has('share')) import('./intake.mjs').then((m) => m.takeShare()); if (q.has('capture') || q.has('share')) history.replaceState(history.state, '', location.pathname + location.hash);
if ('launchQueue' in window) launchQueue.setConsumer(async (p) => { if (p.files?.length) (await import('./intake.mjs')).takeFiles(await Promise.all(p.files.map((f) => f.getFile()))); });
// 餘溫外殼：按返回時先關浮層、再退一頁，都沒有才讓它收起芝芝；從外面指定要開哪一頁用 openHash
window.WOS = { ...(window.WOS || {}), hasBack: () => true, handleBack: () => { if (leaving()) return false; if (closeTop()) return true; if (!canBack()) return false; goBack(); return true; }, openHash: (h) => { if (/^#\//.test(h)) go(h); } };

// 離線與更新（本機開發時不裝，避免一直看到舊的）
if ('serviceWorker' in navigator && (!/^(localhost|127\.)/.test(location.hostname) || q.has('sw'))) {
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { scope: new URL('../', import.meta.url).pathname }).then((r) => {
    const wait = () => { if (r.waiting && navigator.serviceWorker.controller) update.value = () => { flush().finally(() => r.waiting?.postMessage({ type: 'cz-skip' })); }; };
    wait(); r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', wait)); setInterval(() => r.update().catch(() => {}), 3600000);
  }, (e) => console.warn('離線功能沒有裝成功', e));
  let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.type === 'cz-open' && /^#\//.test(e.data.hash)) go(e.data.hash); });
}
document.documentElement.dataset.ready = '';
