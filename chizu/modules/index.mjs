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
export async function loadModules(list = LIST) {
  const bad = []; await Promise.all(list.map((id) => import(`./${id}/module.mjs`).catch((e) => { console.error(`模組「${id}」沒有載入`, e); bad.push(id); })));
  const o = new Map([...modules].sort((a, b) => list.indexOf(a[0]) - list.indexOf(b[0]))); modules.clear(); o.forEach((v, k) => modules.set(k, v)); protectLogs(); regSig.value = regSig.peek() + 1; return bad;
}
