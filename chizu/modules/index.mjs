// 模組清單。每個模組一個資料夾：module.mjs（輕量：名稱、工具、指令）、view.mjs（打開才載入）、style.css。
// 新增模組：建好資料夾，在這裡加上名稱就好。一個模組壞掉不會影響其他的。
import { regSig, modules, protectLogs } from '../core/registry.mjs';
import '../core/kinds.mjs';
export const LIST = [
  'today', 'inbox', 'calendar', 'tasks', 'notes', 'projects', 'planner', 'habits', 'focus', 'journal', 'spaces',
  'canvas', 'sticky', 'board', 'ink', 'sheet', 'slides', 'writer', 'snippets', 'creator', 'story', 'genesis', 'gallery',
  'academy', 'cards', 'brain', 'research', 'reader', 'clipper',
  'ledger', 'health', 'eat', 'wardrobe', 'things', 'garden', 'pets', 'home', 'travel', 'collection', 'memories',
  'chat', 'agents', 'flow', 'media', 'voice', 'meeting', 'mail',
  'files', 'database', 'forms', 'pdf', 'clipboard', 'capture', 'scan', 'translate', 'calc', 'toolbox', 'vault', 'datalab', 'time', 'site', 'objects',
  'countdown', 'post', 'memo', 'album', 'fonts', 'assets', 'prompts', 'recorder', 'subtitles', 'lamp', 'bookmarks', 'contacts', 'events', 'idcards', 'receipts', 'subs', 'wishes', 'keepsake', 'wallcal', 'bottle', 'mood', 'decide', 'noise', 'dashboards', 'thinking', 'lexicon', 'flowroom',
  'apps', 'me', 'settings', 'themes', 'sync', 'history', 'trash', 'store', 'templates', 'mascot', 'dev'
];
// 每個入口還會載入相依檔案。先保留空間給當前頁面，等它註冊才擴大背景下載。
const INITIAL_LOADING = 8, MAX_LOADING = 24;
const interrupted = new Map();
export const canRetryModule = id => interrupted.has(id) && !modules.has(id);
export const failedDownload = e => e instanceof TypeError &&
  /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module/i.test(e.message);

function finalize(list) {
  const order = new Map(list.map((id, i) => [id, i]));
  const sorted = [...modules].sort(([a], [b]) => (order.get(a) ?? -1) - (order.get(b) ?? -1));
  modules.clear();
  for (const [id, mod] of sorted) modules.set(id, mod);
  protectLogs();
  regSig.value = regSig.peek() + 1;
}

// 手動重試可能早於背景下載完成。同一個模組只啟動一次，避免重複安裝提醒與計時器。
const started = new WeakSet();
export async function boot(m) {
  if (started.has(m)) return;
  started.add(m);
  try { await m.onBoot?.(); }
  catch (e) { console.error('模組開機出錯', m.id, e); }
}

async function register(id) {
  // 預載已經失敗的入口，部分瀏覽器會在 import 原網址時再抓一次。
  // 直接共用下面的一次自動重試，避免同一入口連發三次請求。
  let failure;
  const missed = id === 'ledger' &&
    globalThis.document?.querySelector?.('head link[rel="modulepreload"][href="modules/ledger/module.mjs"][data-cz-retry]');
  if (!missed) {
    try { await import(`./${id}/module.mjs`); return; }
    catch (e) {
      if (!failedDownload(e) || modules.has(id) || !LIST.includes(id)) throw e;
      failure = e;
    }
  }
  if (globalThis.navigator?.onLine !== false) {
    try { await import(`./${id}/module.mjs?retry=1`); return; }
    catch (e) {
      if (!failedDownload(e) || modules.has(id)) throw e;
      failure = e;
    }
  }
  interrupted.set(id, {tries:1});
  // 即使所有其他入口都還在等待，使用者也能立即在原頁重試。
  regSig.value = regSig.peek() + 1;
  throw failure || new Error('小金庫未能預載，目前離線');
}

// 重試只用啟動時記下的工具，網址裡的任意字串不能變成匯入路徑。多個視窗共用同一次重試。
export function retryModule(id) {
  const failure = interrupted.get(id);
  if (!failure) return;
  if (modules.has(id)) return failure.job;
  if (!failure.job) {
    failure.job = import(`./${id}/module.mjs?retry=${++failure.tries}`).then(() => {
      const mod = modules.get(id);
      if (!mod) throw new Error(`模組「${id}」尚未註冊`);
      interrupted.delete(id);
      finalize(LIST);
      return boot(mod);
    }).finally(() => { failure.job = null; });
  }
  return failure.job;
}

export async function loadModules(list = LIST, current, preparing, firstWidgets) {
  // 重視首個畫面時也留一條路給別的工具，切換頁面不必等待它。
  const initial = preparing ? 2 : INITIAL_LOADING;
  const pending = [...list], bad = [];
  const pool = count => Promise.all(Array.from({length: Math.min(count, pending.length)}, worker));
  let extra;
  async function worker() {
    while (pending.length) {
      // 開機途中換頁時，下一個空位留給剛打開的工具。
      const page = current?.();
      let at = pending.indexOf(page);
      // 只在已知模組清單中往前移。最後註冊順序、切頁優先權都不變。
      if (at < 0 && page === 'today' && firstWidgets?.size) {
        at = pending.findIndex(id => firstWidgets.has(id));
      }
      const id = at < 1 ? pending.shift() : pending.splice(at, 1)[0];
      if (modules.has(id)) continue;
      if (interrupted.has(id)) { bad.push(id); continue; }
      try { await register(id); }
      catch (e) { console.error(`模組「${id}」沒有載入`, e); bad.push(id); }
      // 不暫停第一批。即使目標一直在等待，仍可換到另一個工具。
      if (!extra && pending.length && !preparing?.() && modules.has(current?.()) && bad.every(name => modules.has(name))) {
        extra = pool(MAX_LOADING - initial);
      }
    }
  }
  await pool(initial);
  if (extra) await extra;
  finalize(list);
  return bad;
}
