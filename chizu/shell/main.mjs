// 開機：先畫外殼，再讀資料與模組。任何一個模組壞掉都不影響其他。
import { html, render, effect } from '../core/lib.mjs';
import { ready, store, flush, saveState, loaded } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { modules, defineCommand } from '../core/registry.mjs';
import { startTheme, setLook, defineTheme, pickTheme } from '../core/theme.mjs';
import { startReminders } from '../core/remind.mjs';
import { closeAll, leave, loadCSS } from '../core/ui.mjs';
import { embedded, goBack, hasVisit, resetVisits, go, openSplit, route, closeSplit, split } from '../core/router.mjs';
import { toast, confirm, hasLayer, closeTop } from '../core/ui/overlay.mjs';
import { inShell } from '../core/account.mjs';
import { activityDays } from '../core/activity-days.mjs';
import { LIST, boot, loadModules } from '../modules/index.mjs';
import { App } from './app.mjs';
import { loadView, viewReady } from './pane.mjs';
import { startOffline, watchController } from './offline.mjs';
import { loadLang } from '../core/lang.mjs';
import { booting, update, offline, flipNav, navOver, setNav, NAV_MODES, WAYS, callAI, helper, aiOpen, wide, solo, tiny, kitOpen, showKit } from './state.mjs';
import { openPalette } from './palette.mjs';
import { openCapture, quickKeys } from './capture.mjs';
import { openLook, allThemes } from '../core/ui/look.mjs';

for (const t of settings.peek('theme.mine', [])) defineTheme(t); startTheme();
effect(() => { if (settings.get('sound.on', false)) import('../core/sound.mjs').then((m) => m.startSounds()); });
defineCommand({ id: 'find', title: '搜尋與指令', icon: 'magnifying-glass', keys: ['mod+k', 'mod+p'], anywhere: true, run: () => openPalette() });
defineCommand({ id: 'capture', title: '快速建立', icon: 'plus-circle', keys: quickKeys, tip: true, keywords: '新增 快速 筆記 捕捉 記下', run: () => openCapture() });
defineCommand({ id: 'capture-task', title: '快速待辦', icon: 'check-circle', keys: ['mod+shift+t', 'alt+t'], keywords: '新增 任務', run: () => openCapture({ as: 'task' }) });
defineCommand({ id: 'split', title: '左右並排', icon: 'square-split-horizontal', keys: 'mod+\\', run: () => (split.peek() ? closeSplit() : openSplit(route.peek().hash)) });
defineCommand({ id: 'nav', title: '收合或展開側邊欄', icon: 'sidebar-simple', keys: 'alt+b', tip: true, run: flipNav });
for (const m of NAV_MODES) defineCommand({ id: 'nav-' + m.v, title: `側邊欄：${m.label}`, icon: m.icon, keywords: '選單 收合 隱藏 專心', run: () => setNav(m.v) });
for (const w of WAYS) defineCommand({ id: 'ai-' + w.v, title: `芝芝：${w.label}`, icon: w.icon, keys: w.v === 'cmd' ? 'mod+shift+j' : undefined, anywhere: true, keywords: `ai 助手 懸浮 ${w.hint}`, run: () => callAI(w.v) });
defineCommand({ id: 'kit', title: '右側小工具', icon: 'panel-right', keys: 'alt+r', keywords: '工具面板 側欄 行事曆 番茄鐘', when: () => wide.value && !solo, run: () => showKit(!kitOpen.peek()) });
defineCommand({ id: 'new-tab', title: '開新分頁', icon: 'tabs', keys: 'alt+w', run: () => go('#/today', { tab: true }) });
defineCommand({ id: 'dark', title: '切換日夜', icon: 'moon-stars', keywords: '深色 暗色 夜間 主題', tip: true, run: () => setLook({ mode: document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark' }) });
defineCommand({ id: 'look', title: '切換外觀', icon: 'palette', keys: 'alt+u', tip: true, keywords: 'UI 介面 主題 佈景 顏色 毛玻璃 圓角 字體', anywhere: true, run: openLook });
for (const t of allThemes()) defineCommand({ id: 'theme-' + t.id, title: '主題：' + t.name, icon: 'swatch-book', keywords: `外觀 介面 ${t.desc}`, run: () => pickTheme(t.id) });

// 在模組註冊前先下載目前畫面需要的程式，只有進入該頁時才執行。
const hinted = new Set();
function preload(root, scripts) {
  for (const name of scripts) {
    const key = root + '/' + name;
    if (hinted.has(key) || (name === 'module' && modules.has(root.split('/')[1]))) continue;
    hinted.add(key);
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    // 直達頁可能指定共用模組的版本。預載與實際 import 使用相同網址。
    const src = `../${key}.mjs`;
    link.href = import.meta.resolve?.(src) ?? new URL(src, import.meta.url).href;
    document.head.append(link);
  }
}
const prepared = new Set(), firstWidgets = new Set();
function prepareWidgets({ currentLayout, miniLayout }) {
  if (route.peek().id !== 'today') return;
  const layout = tiny.peek() ? miniLayout() : currentLayout();
  const off = new Set(settings.peek('modules.off', []));
  for (const { id } of layout.items) {
    const owner = id.split('.')[0];
    if (!off.has(owner) && LIST.includes(owner)) firstWidgets.add(owner);
  }
  if (firstWidgets.has('today')) preload('modules/today', ['widgets']);
  if (firstWidgets.has('health')) preload('modules/health', ['tools', 'widgets', 'parts', 'forms', 'data']);
}
// 只提早拿當前頁面會用到的元件。由已知路徑組出網址，不把查詢內容或對話編號送出去。
const fastViews = new Set(['today','chat','calendar','tasks','agents','voice','settings','scan','media']);
function prepareStart(id) {
  if (prepared.has(id) || viewReady(id)) return;
  prepared.add(id);
  loadCSS(new URL(`../modules/${id}/style.css`, import.meta.url).href);
  if(id==='scan'||id==='media'){
    // 先讓使用者選檔。文件解析、辨識引擎及模型只在需要時載入。
    preload('core',['workspace']);
    preload('modules/chat',['media']);
    preload('ai',['providers','limits','charges','scan']);
    if(id==='scan'){
      preload('modules/scan',['module','view','draft','editor','board','film','actions','controls','recognize','image','model']);
      preload('modules/voice',['transcript']);
      preload('connect',['print-choice','print-access','photo-text']);
    }else{
      preload('modules/media',['module','view','model','processing']);
      preload('modules/calendar',['draft-loader']);
    }
  } else if(id==='voice'){
    // 讓錄音、聽寫和貼上原稿先可用。檔案辨識和筆記編輯等到使用者操作時再載入。
    preload('modules/voice',['module','view','draft','editor','player','transcript','recorder','webm']);
    preload('core',['speech','workspace']);
    preload('ai',['audio','providers','limits']);
    preload('modules/chat',['media']);
  } else if(id==='settings'){
    preload('modules/settings',['module','tools','cats','view']);
    const section=route.peek().path[0];
    if(['voice','ai','ui','nav','home','helper','lang','remind','alerts','data','space'].includes(section))preload('modules/settings',['panels']);
    else if(['privacy','safe'].includes(section))preload('modules/settings',['safe']);
    else if(section==='keys')preload('modules/settings',['keys']);
    else if(['account','devices','about'].includes(section))preload('modules/settings',['account']);
    else if(['you','memory','reply','jar'].includes(section))preload('modules/settings',['jar']);
  } else if (id === 'agents') {
    const key = route.peek().path[0];
    preload('modules/agents', ['module','view']);
    import('../modules/agents/sections.mjs').then(({ sectionAt }) => {
      if (route.peek().id === id && route.peek().path[0] === key) preload('modules/agents', [sectionAt(key).file]);
    }).catch(() => {});
  } else if (id === 'today') {
    preload('modules/today', ['module', 'modes', 'layout', 'view', 'ask', 'brief', 'board', 'edit', 'drawers', 'stuck']);
    preload('core', ['agenda', 'samples']);
    preload('cal', ['recur', 'schedule']);
    preload('mascot', ['index', 'parts']);
    preload('ai', ['place']);
    // 不等佈局，先給輸入列。只依這一頁用到的工具調整下載順序。
    import('../modules/today/layout.mjs').then(prepareWidgets).catch(() => {});
  } else if (id === 'calendar' || id === 'tasks') {
    preload('ai', ['place']);
    preload('core', ['agenda']);
    preload('cal', ['day','recur','schedule','rule','tz','busy','judge','lunar','words']);
    if (id === 'calendar') {
      preload('modules/calendar', ['module','tools','view','grid','quick','editor','layers','list','item','lunar','month','sheets']);
      preload('modules/tasks', ['parts','tools']);
    } else {
      preload('modules/tasks', ['module','tools','view','detail','list','parts','looks','scope','plan']);
    }
  } else {
    preload('modules/chat', ['module', 'tools', 'view']);
    prepareAssistant('full');
  }
}
// 打開助手才一起下載它的樣式與依賴，快捷指令不需要對話、草稿或模型。
function prepareAssistant(way) {
  const cmd = way === 'cmd', key = cmd ? 'cmd' : 'panel';
  if (prepared.has(key)) return;
  prepared.add(key);
  loadCSS(new URL('../modules/chat/style.css', import.meta.url).href);
  if (cmd) preload('shell', ['cmd']);
  else {
    preload('modules/chat', ['panel', 'composer', 'attachments', 'session', 'drafts', 'history', 'search', 'thread', 'message']);
    preload('ai', ['agent', 'context', 'personas', 'skills', 'skills-builtin', 'skill-library']);
  }
  preload('modules/chat', ['acts', 'preview']);
  preload('ai', ['acts', 'place', 'rules', 'writing']);
}
effect(() => {
  if (helper.value) prepareAssistant(helper.value);
  if (aiOpen.value) prepareAssistant('side');
});
effect(() => {
  const { id, path, query } = route.value;
  if (fastViews.has(id)) return prepareStart(id);
  // 從餘溫開備忘錄時只需便箋，等到查看筆記清單或內文才下載編輯工具。
  if (id === 'notes' && !path.length && query.view === 'memo') {
    if (prepared.has('memo') || prepared.has('notes')) return;
    prepared.add('memo');
    // 便箋的樣式和資料轉換本來就要載入。趁讀取資料庫時先取得，
    // 模組註冊和資料讀寫仍由原本的啟動流程管理。
    loadCSS(new URL('../modules/notes/style.css', import.meta.url).href);
    preload('modules/notes', ['module', 'changes']);
    preload('fmt', ['md', 'md-read', 'md-write', 'blocks', 'inline']);
    return;
  }
  if (id === 'notes' && path[0] && path[0] !== 'folder' && !prepared.has('editor')) {
    prepared.add('editor');
    preload('modules/notes', ['page']);
    preload('editor', ['index','editor','layer']);
  }
  if ((id !== 'notes' && id !== 'ledger') || prepared.has(id)) return;
  prepared.add(id);
  loadCSS(new URL(`../modules/${id}/style.css`, import.meta.url).href);
  if (id === 'ledger') {
    // 獨立入口由 boot.js 預載。文字辨識和各分頁仍按需載入。
    if (!document.documentElement.hasAttribute('data-ledger-launch')) preload('modules/ledger', ['view','data','home','form','capture']);
  } else {
    // 只看清單時不需整套編輯工具。
    loadCSS(new URL('../editor/editor.css', import.meta.url).href);
    preload('modules/notes', ['view','list']);
    preload('editor', ['view','rows']);
  }
});
await loadLang();
const root = document.getElementById('app');
root.querySelector('.le-start')?.remove();
render(html`<${App} />`, root); document.documentElement.classList.add('is-up');
await ready;
activityDays(store);
loaded.value = true;

// 手機鍵盤的高度：底部的玻璃與面板跟著往上讓
const vv = window.visualViewport; if (vv) { const kb = () => { const k = Math.round(innerHeight - vv.height - vv.offsetTop), on = k > 90, d = document.documentElement; d.toggleAttribute('data-kb', on); d.style.setProperty('--kb', on ? k + 'px' : '0px'); }; vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
// 餘溫換帳號或換身分時，會等這裡把東西寫完才重新載入
window.__yuwenLocal = { flush }; document.addEventListener('yw:owner-leaving', () => flush());

// 離開前把還沒寫進去的存好；存不進去時要講清楚
addEventListener('pagehide', () => flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
addEventListener('beforeunload', (e) => { if (saveState.peek() !== 'saved') { flush(); e.preventDefault(); } });
let warned = false; effect(() => { if (saveState.value === 'error' && !warned) { warned = true; toast('這台裝置的空間不夠，最新的修改還沒存進去', { tone: 'bad', action: { label: '看怎麼處理', run: () => go('#/sync') }, ms: 12000 }); } else if (saveState.value === 'saved') warned = false; });
store.on((e) => { if (e.type === 'change' && !settings.peek('persist') && navigator.storage?.persist) { settings.set('persist', 'asked'); navigator.storage.persist().then((ok) => settings.set('persist', ok ? 'yes' : 'no'), () => {}); } });

// 帳本資料與導覽已經就緒。先接收餘溫排隊的捷徑，讓使用者剛選的工具優先載入。
// 餘溫外殼按返回鍵時，先關芝芝自己的浮層或退一頁
// 回到進來的那一頁就交還給餘溫；餘溫要換到別頁時用 open，不多留一格返回紀錄
const page = () => location.hash.replace(/^#\/?/, '').split('?')[0] || 'today'; let entry = page();
window.WOS = {
  ...(window.WOS || {}),
  handleBack() {
    if (navOver.peek()) { navOver.value = ''; return true; }
    if (embedded && closeTop()) return true;
    if (helper.peek() && !history.state?.ov) { helper.value = ''; return true; }
    if (embedded) {
      if (!hasVisit()) return false;
      goBack();
      return true;
    }
    if (history.state?.ov || page() !== entry) { history.back(); return true; }
    return false;
  },
  atEntry: () => embedded ? !navOver.peek() && !helper.peek() && !hasLayer() && !hasVisit() : !history.state?.ov && page() === entry,
  open(hash) {
    closeAll();
    resetVisits();
    if (hash) go(hash, { replace: true });
    entry = page();
  }
};

window.frameElement?.dispatchEvent(new Event('chizu-ready'));

// 獨立錢包和餘溫捷徑都先掛好寫入保護、鎖定與異動紀錄，再讓使用者操作。
// 其他模組仍照常註冊，保持跨工具選擇器和提醒可用。兩階段共用同一份模組，只開機一次。
if (route.peek().id === 'ledger') {
  await loadModules(['ledger']);
  const first = modules.get('ledger');
  if (first) {
    boot(first);
    try { await loadView(first.id); } catch { /* Pane 提供頁面載入失敗與重試。 */ }
  }
}
// 首頁能用了就開始準備離線資料，不必等其餘工具。首次安裝與其他分頁更新都保留草稿。
const q = new URLSearchParams(location.search);
const money = document.documentElement.hasAttribute('data-money');
// 先消耗一次性的啟動參數，再讓手機面板建立自己的返回紀錄。
// 工具清單仍可在背景註冊。若使用者已關閉輸入框，完成時不再開一次。
// 搜尋捷徑只負責開啟面板，不從網址讀取查詢內容。
const find = !money && q.has('find') && !q.has('share');
if (q.has('capture') || q.has('share') || find) history.replaceState(history.state, '', location.pathname + location.hash);
if (q.has('capture')) openCapture();
else if (find) openPalette();
// 分享憑證有時效。先交給錢包的預覽，避免等其他模組下載而錯過有效時間。
if (money) {
  const token = q.get('intake');
  if (token) history.replaceState(history.state,'',location.pathname+location.hash);
  import('../modules/ledger/launch.mjs').then(m=>m.startWallet(token)).catch(()=>toast('無法接收分享，請從錢包手動匯入。'));
}
if ('serviceWorker' in navigator && (!/^(localhost|127\.)/.test(location.hostname) || q.has('sw'))) {
  const service = navigator.serviceWorker;
  const directImages = document.documentElement.hasAttribute('data-image-entry');
  let requested = false;
  const offer = registration => {
    update.value = async () => {
      if (requested || !await confirm({title:'套用更新？',text:'這個分頁會重新開啟。請先完成手上的編輯。',ok:'套用更新'})) return;
      await flush();
      if (saveState.peek() !== 'saved') return toast('還有修改沒存好，暫不更新。',{tone:'warn'});
      const next = registration?.waiting;
      if (!next) return location.reload();
      requested = true;
      // 直達頁在芝芝的離線範圍外，收不到 controllerchange。只在使用者
      // 已確認且新程式啟用後回到原入口。其餘分頁和未存好的內容維持原狀。
      if (directImages) {
        const complete = () => {
          if (!['activated','redundant'].includes(next.state)) return;
          next.removeEventListener('statechange', complete);
          if (!requested) return;
          requested = false;
          if (next.state === 'activated' && saveState.peek() === 'saved') location.reload();
          else offer(registration);
        };
        next.addEventListener('statechange', complete);
      }
      next.postMessage({type:'cz-skip'});
    };
  };
  watchController(service, replaced => {
    if (requested && saveState.peek() === 'saved') return location.reload();
    if (replaced || requested) offer(null);
    requested = false;
  });
  let installing = false;
  startOffline(service, offer, window, status => {
    offline.value = status;
    if (!directImages) return;
    // 若最後一個舊分頁已關閉，瀏覽器會直接啟用新版。讓使用者自行決定
    // 何時切回可離線的入口，避免編輯中途重載。
    if (status.state === 'updating') installing = true;
    if (status.state === 'ready' && installing && !update.peek()) offer(null);
  }).then(() => {
    // 直達頁沒有在 /chizu/ 內導覽，瀏覽器不一定會自動檢查該範圍的更新。
    if (directImages) offline.peek()?.check?.();
  });
  service.addEventListener('message', e => { if (e.data?.type === 'cz-open' && /^#\//.test(e.data.hash)) go(e.data.hash); });
}
// 先給目前頁的輸入列載入空間。切換、失敗或慢網路均不會卡住其餘工具。
{
  const launch = route.peek();
  const memoStart = launch.id === 'notes' && !launch.path.length && launch.query.view === 'memo';
  const until = performance.now() + (memoStart ? 300 : 160);
  const firstView = memoStart || fastViews.has(launch.id);
  const preparing = firstView ? () => route.peek() === launch && !viewReady(launch.id) && performance.now() < until : null;
  await loadModules(LIST, () => route.peek().id, preparing, firstWidgets);
}
booting.value = false;
for (const m of modules.values()) boot(m);
startReminders();

// 從外面進來：分享、用芝芝開啟檔案、主畫面捷徑
if (q.has('share')) import('./intake.mjs').then((m) => m.takeShare());
if (!money && 'launchQueue' in window) launchQueue.setConsumer(async (p) => { if (p.files?.length) (await import('./intake.mjs')).takeFiles(await Promise.all(p.files.map((f) => f.getFile()))); });
document.documentElement.dataset.ready = ''; if (inShell()) document.documentElement.dataset.shell = '';
try { const hub = parent !== window && parent.WOS?.chizu; if (hub) leave.value = () => { flush(); closeAll(); hub.close(); }; } catch { /* 不是從餘溫打開 */ }
