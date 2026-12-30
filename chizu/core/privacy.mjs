// AI 能讀、能改哪些資料。分八類，讀取和修改分開設定；工具、搜尋、對話背景、外掛都只問這裡，不各自判斷。
//   off 關閉｜ask 先問：讀取是每段對話問一次，修改是每次先給你看差別｜allow 允許
// 敏感的（健康、寵物、財務）預設關閉，打開也只到「先問」。上鎖的內容沒有開關，一律不讀。
import { computed, signal } from './lib.mjs';
import { settings } from './settings.mjs';
import { accessRevision } from './access-revision.mjs';

export const AREAS = [
  { id: 'plan', name: '待辦與日程', icon: 'calendar-check', read: 'ask', write: 'ask', kinds: ['task', 'event', 'calendar', 'project', 'goal', 'habit', 'session', 'space', 'countdown', 'timer'], mods: ['tasks', 'calendar', 'planner', 'projects', 'habits', 'focus', 'today', 'countdown', 'time', 'home'] },
  { id: 'know', name: '筆記與知識庫', icon: 'library', read: 'ask', write: 'ask', kinds: [], mods: ['notes', 'inbox', 'journal', 'trash', 'spaces', 'database', 'board', 'sticky', 'files', 'media', 'voice', 'scan', 'cards', 'bookmarks', 'clipper', 'reader', 'brain', 'research', 'memo', 'translate', 'contacts', 'writer', 'mail', 'meeting'] },
  { id: 'mind', name: '個人記憶', icon: 'brain', read: 'allow', write: 'ask', each: true, kinds: [], mods: [], tools: ['remember'] },
  { id: 'health', name: '健康紀錄', icon: 'heart-pulse', read: 'off', write: 'off', secret: true, kinds: ['health', 'med', 'mood', 'cycle'], mods: ['health', 'mood'] },
  { id: 'pets', name: '寵物紀錄', icon: 'paw-print', read: 'off', write: 'off', secret: true, kinds: ['pet', 'petlog', 'petplan', 'petfood', 'petreport', 'petmoment', 'petdevice'], mods: ['pets'] },
  { id: 'money', guard:'ledger', name: '財務紀錄', icon: 'wallet', read: 'off', write: 'off', secret: true, kinds: ['expense', 'moneytemplate', 'moneyrule', 'moneydraft', 'moneyorder', 'moneycoupon', 'account', 'budget', 'envelope', 'assetshot', 'sub', 'fund', 'lbook', 'receipt', 'moneyday', 'possession', 'outfit'], mods: ['ledger', 'subs', 'receipts', 'wardrobe', 'things'] }
];
const BY = new Map(AREAS.map((a) => [a.id, a])), KIND = new Map(AREAS.flatMap((a) => a.kinds.map((k) => [k, a]))), MOD = new Map(AREAS.flatMap((a) => a.mods.map((m) => [m, a]))), TOOL = new Map(AREAS.flatMap((a) => (a.tools || []).map((t) => [t, a])));
export const areaOf = (id) => BY.get(id) || null;
// 沒有特別歸類的內容都算「筆記與知識庫」；種類自己標了 private 的算敏感資料
export const areaOfKind = (kind, info) => KIND.get(kind) || BY.get(info?.area) || (info?.private ? BY.get('health') : BY.get('know'));
// 工具碰到哪一類資料。改外觀、開功能這種不碰內容的回傳 null
export const areaOfTool = (t, mod) => (t ? BY.get(t.area) || TOOL.get(t.name) || BY.get(mod?.area) || MOD.get(t.module) || null : null);

// 一整頁的內容算哪一類（待辦頁算待辦與日程）；設定、應用中心這種沒有內容的回傳 null
export const areaOfPage = (id) => MOD.get(id) || null;

// 「動作」裡把修改整個設成不行的，每一類都跟著不行
const def = (key, a) => (key === 'ai.read' ? a.read : settings.get('perm.class', {}).update === 'deny' ? 'off' : a.write);
const get = (key, a) => { const v = settings.get(key, {})[a.id]; return a.secret && v === 'allow' ? 'ask' : v || def(key, a); };
export const readState = (a) => get('ai.read', a);

// 鎖定狀態只在本機。錢包上鎖時，先前同意過的工具結果不能再用作模型前文。
export const walletClosed = signal(false);
// 政策只在連續授權期間共用，改回原設定也會重新確認。未開放財務時，鎖錢包不干擾對話。
export const readPolicy = computed(() => {
  const policy = [settings.get('ai.read'), settings.get('ai.kinds'), accessRevision.value,
    settings.get('perm.tool'), settings.get('perm.space'), settings.get('perm.class'), settings.get('modules.off')];
  if (readState(areaOf('money')) !== 'off')
    policy.push(walletClosed.value, settings.get('ledger.aiBooks'), settings.get('ledger.veil'));
  return policy;
});
// 讀都不能讀的，就不能改
export const writeState = (a) => (readState(a) === 'off' ? 'off' : get('ai.write', a));
const put = (key, a, v) => settings.set(key, (o = {}) => { const n = { ...o, [a.id]: v }; if (v === def(key, a)) delete n[a.id]; return Object.keys(n).length ? n : undefined; });
export const setRead = (a, v) => put('ai.read', a, v);
export const setWrite = (a, v) => put('ai.write', a, v);
// 單獨排除的種類（例如待辦可以、習慣不行）
export const kindOff = (kind) => settings.get('ai.kinds', {})[kind] === false;
export const setKind = (kind, on) => settings.set('ai.kinds', (o = {}) => { const n = { ...o }; if (on) delete n[kind]; else n[kind] = false; return Object.keys(n).length ? n : undefined; });

// 一筆內容現在的狀態：'never' 上鎖｜'off'｜'ask'｜'allow'
export function readOf(o, info) { if (!o || o.secret || info?.ai === false) return 'never'; if (kindOff(o.kind) || (o.kind==='card' && kindOff('deck'))) return 'off'; return readState(areaOfKind(o.kind, info)); }
// grants：這段對話已經同意過的類別
export const ok = (state, area, grants) => state === 'allow' || (state === 'ask' && !!grants?.has(area.id));
