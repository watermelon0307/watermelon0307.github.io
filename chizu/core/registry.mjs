// 模組、物件種類、工具、指令、小工具的登錄處。
// 芝芝 AI、指令面板、自動化、造物（App 產生器）、開發者中心看到的都是同一份工具清單。
import { signal, untracked } from './lib.mjs';
import { appAllows, planParentsAllow } from './app-access.mjs';
import { store } from './store.mjs';
import { settings } from './settings.mjs';
import { secrets } from './secrets.mjs';
import { check } from './schema.mjs';
import { nowISO } from './time.mjs';
import { shortId } from './id.mjs';
import { keep } from './lang.mjs';
import { areaOfKind, areaOfTool, readState, writeState, readOf, ok as granted } from './privacy.mjs';

export const modules = new Map(), kinds = new Map(), tools = new Map(), commands = new Map(), widgets = new Map();
export const regSig = signal(0);
const bump = () => { regSig.value = regSig.peek() + 1; };

// ---------- 模組 ----------
export const GROUPS = [['core', '每天'], ['make', '創作'], ['learn', '學習'], ['life', '生活'], ['ai', '智能'], ['tool', '工具'], ['small', '小應用'], ['system', '系統']];
// { id, name, en, icon, tint, group, order, desc, base:import.meta.url, required?, hidden?（還沒做好：到處都不露出，做好就拿掉）, noStyle?, alias:[],
//   kinds:[], tools:[], commands:[], widgets:[], finders:[], captures:[], quick:[], settings:[], templates:[], slots:{ 位置:()=>import('./x.mjs') 或 { load, view, order } }, samples()→建立範例, onBoot(), load()→元件（預設讀 base 旁邊的 view.mjs 與 style.css） }
export function defineModule(m) {
  modules.set(m.id, m);
  for (const [at, load] of Object.entries(m.slots || {})) defineSlot({ at, id: m.id + ':' + at, module: m.id, ...(typeof load === 'function' ? { load } : load) });
  (m.kinds || []).forEach((k) => defineKind({ module: m.id, ...k }));
  (m.tools || []).forEach((t) => defineTool({ module: m.id, ...t }));
  (m.commands || []).forEach((c) => defineCommand({ module: m.id, ...c }));
  (m.widgets || []).forEach((w) => defineWidget({ module: m.id, ...w }));
  (m.finders || []).forEach((f) => defineFinder({ module: m.id, ...f }));
  (m.captures || []).forEach((c) => defineCapture({ module: m.id, ...c }));
  (m.quick || []).forEach((q) => defineQuick({ module: m.id, ...q }));
  bump(); return m;
}
// 精簡模式只留 core；使用者可以逐一開關（關掉只是收起來，資料都還在）
export const isOn = (id) => {
  const m = modules.get(id);
  // 錢包可能先開好。只在等待註冊時追蹤這個訊號，讓已開啟的表單也能顯示後到的入口。
  if (!m) { regSig.value; return false; }
  if (m.hidden) return false;
  if (m.required) return true;
  return !settings.get('modules.off', []).includes(id);
};
export const setOn = (id, on) => settings.set('modules.off', (v = []) => (on ? v.filter((x) => x !== id) : [...new Set([...v, id])]));
export const moduleList = () => { regSig.value; return [...modules.values()].filter((m) => !m.hidden).sort((a, b) => GROUPS.findIndex((g) => g[0] === a.group) - GROUPS.findIndex((g) => g[0] === b.group) || (a.order || 99) - (b.order || 99)); };

// ---------- 物件種類 ----------
// { kind, name, icon, color, defaults, route(o)→'#/notes/id', text(o)→可搜尋的文字, when(o)→日期, sub(o)→一行說明,
//   private:true（健康、證件這類：AI、搜尋摘要、匯出預設都不碰，要使用者在權限頁另外打開） }
export function defineKind(k) { kinds.set(k.kind, { icon: 'cube', route: () => null, text: (o) => o.title, ...k }); if (k.defaults) store.setDefaults(k.kind, k.defaults); return k; }
export const kindInfo = (kind) => kinds.get(kind) || { kind, name: kind, icon: 'cube', route: () => null, text: (o) => o?.title || '' };
// 全站搜尋、最近項目、標籤建議與跨工具連結共用。未註冊的類型先不顯示。
// 工具自己的清單和搜尋仍要檢查該工具的鎖定及存取權限。
export function canSearchLocally(o) {
  if (!o || o.deletedAt || o.secret) return false;
  const info = kinds.get(o.kind);
  return !!info && !info.noSearch;
}
export const routeOf = (o) => (o ? kindInfo(o.kind).route(o) : null);
export const iconOf = (o) => o?.icon || kindInfo(o?.kind).icon;
// 這個物件的內容能不能給 AI 看，規則在 privacy.mjs。grants：這段對話同意過的類別
export const areaOfObject = (o) => areaOfKind(o?.kind, kinds.get(o?.kind));
export function readStateOf(o){
  // 收支等共用種類由核心登錄，權限仍由所屬資料區的模組檢查。
  const info=kinds.get(o?.kind),guard=areaOfKind(o?.kind,info).guard;
  if(!appAllows(o)||guard&&!modules.get(guard)?.aiAllows?.(o))return 'never';
  if(!planParentsAllow(o, parent => appAllows(parent) && !['never','off'].includes(readOf(parent,kinds.get(parent.kind)))))return 'never';
  return readOf(o,info);
}
export const canShareWithAI = (o, grants) => granted(readStateOf(o), areaOfObject(o), grants);
// 使用者自己裝的外掛、自己設的 Webhook，授權在安裝時給過了，這裡只擋關閉的類別和上鎖的內容。自己附進對話的也是
export const canLeave = (o) => !['never', 'off'].includes(readStateOf(o));
// 沒有標題的：種類有 bare（內容）就用第一句話當名字
const first = (s) => String(s || '').replace(/\s+/g, ' ').trim().split(/[。！？!?]/)[0].slice(0, 28);
export const titleOf = (o) => keep((o?.title || '').trim()) || first(kindInfo(o?.kind).bare?.(o)) || `未命名的${kindInfo(o?.kind).name}`;

// ---------- 工具 ----------
export const PERMS = { read: '讀取', create: '建立', update: '修改', delete: '刪除', share: '分享', external: '外部連線' };
export const PERM_DEFAULT = { read: 'allow', create: 'allow', update: 'ask', delete: 'ask', share: 'ask', external: 'ask' };
// { name, title, desc, perm, params(JSON Schema), run(args, ctx)→{ message, data?, ids?, open? }, preview?(args)→文字或變更清單, bulk?(args)→筆數,
//   area?（碰到哪一類資料，privacy.mjs 的 id；沒寫就看是哪個模組的）, always?:true（付款、寄信這類：就算設成允許也每次都問）, match?(text, ctx)→null|{ args, score } }
export function defineTool(t) { if (!PERMS[t.perm]) throw new Error(`工具 ${t.name} 沒有標明權限`); tools.set(t.name, { params: { type: 'object', properties: {} }, ...t }); return t; }
export const toolList = () => { regSig.value; return [...tools.values()].filter((t) => !t.module || isOn(t.module)); };
export function permFor(tool, ctx = {}) {
  const t = typeof tool === 'string' ? tools.get(tool) : tool; if (!t) return 'deny';
  if (!ctx.source || ctx.source === 'user') return 'allow';                        // 使用者自己按的按鈕
  const a = ctx.source === 'ai' ? areaOfTool(t, modules.get(t.module)) : null; if (a && (t.perm === 'read' ? readState(a) : writeState(a)) === 'off') return 'deny';
  const own = settings.peek('perm.tool', {})[t.name], always = t.always || (a?.secret && t.perm !== 'read'), here = ctx.spaceId ? settings.peek('perm.space', {})[ctx.spaceId]?.[t.perm] : null;
  let base = own || here || { ...PERM_DEFAULT, ...settings.peek('perm.class', {}) }[t.perm];
  if (a && !own && !here && (t.perm === 'update' || a.each)) base = writeState(a);   // 改資料看那一類的設定；個人記憶連新增也看
  return base === 'allow' && always ? 'ask' : base;
}
// AI 讀資料之前：這幾類裡還沒同意的先問一次。ctx.local（在這台裝置上照規則做）不用問
export async function allowRead(areas, ctx = {}) {
  if (ctx.source !== 'ai' || ctx.local) return areas.every((a) => readState(a) !== 'off');
  const need = areas.filter((a) => readState(a) === 'ask' && !ctx.grants?.has(a.id)); if (need.length && !(await ctx.consent?.(need))) return false;
  return areas.every((a) => readState(a) !== 'off');
}
export const toolLog = signal([]);
const MAXLOG = 400;
// 日誌不受各本帳的解鎖狀態保護。敏感操作只留執行狀態，避免參數、結果、錯誤或復原捷徑繞過鎖定。
function safeLog(e) {
  const t = tools.get(e.tool);
  if (!t?.redactLog && !t?.mcp && !String(e.tool).startsWith('mcp_') && !areaOfTool(t, modules.get(t?.module))?.secret && e.tool !== 'show_tool_log') return e;
  const { id, tool, perm, at, source, ok, ms } = e;
  return { id, tool, perm, at, source, ok, ms, title: t?.title || '私密操作', private: true, ...(!ok && { error: '未完成' }) };
}
export function protectLogs() {
  const list = toolLog.peek(), clean = list.map(safeLog);
  if (!clean.some((v,i)=>v!==list[i])) return;
  toolLog.value = clean;
  const persisted = settings.peek('log.tools', []);
  if (JSON.stringify(persisted) !== JSON.stringify(clean.slice(0,120))) settings.set('log.tools',clean.slice(0,120));
}
function writeLog(e) { const list = [secrets.redact(safeLog(e)), ...toolLog.peek()].slice(0, MAXLOG); toolLog.value = list; settings.set('log.tools', list.slice(0, 120)); }
untracked(() => { toolLog.value = settings.peek('log.tools', []); });

export class Denied extends Error {}
// ctx：{ source:'user'|'ai'|'flow'|'plugin'|'app'|'voice', confirm(info)→Promise<false|true|改過的參數>, signal, spaceId, who }
export async function runTool(name, args = {}, ctx = {}) {
  const t = tools.get(name), started = performance.now();
  if (!t) throw new Error(`沒有「${name}」這個工具`);
  if (t.module && !isOn(t.module)) throw new Error(`「${modules.get(t.module)?.name || t.module}」目前是關閉的，到應用中心打開就能用`);
  const v = check(t.params, args); if (v.errors.length) throw new Error(v.errors.join('；'));
  args = v.value;
  const base = { id: shortId(8), tool: name, title: t.title, perm: t.perm, source: ctx.source || 'user', who: ctx.who || null, at: nowISO(), args };
  let perm = permFor(t, ctx);
  if (perm === 'allow' && ctx.source && ctx.source !== 'user' && t.perm !== 'read' && (t.bulk?.(args) || 1) > 5) perm = 'ask';   // 一次動很多筆，一律先問
  const area = ctx.source === 'ai' ? areaOfTool(t, modules.get(t.module)) : null;
  if (perm === 'deny') { writeLog({ ...base, ok: false, error: '沒有權限' }); throw new Denied(area && (t.perm === 'read' ? readState(area) : writeState(area)) === 'off' ? `「${area.name}」沒有開放給 AI ${t.perm === 'read' ? '讀取' : '修改'}，可以到「設定 → 隱私與安全」調整` : `「${t.title}」目前不允許自動執行，可以到權限設定打開`); }
  if (area && t.perm === 'read' && !(await allowRead([area], ctx))) { writeLog({ ...base, ok: false, error: '沒有同意讀取' }); throw new Denied(`你沒有同意讀取「${area.name}」`); }
  // 工具可以把核對前選定的版本留在這次呼叫裡，只交給預覽和執行，不寫進對話或日誌。
  let reviewed;
  if (perm === 'ask') {
    if (!ctx.confirm) throw new Denied(`「${t.title}」需要你確認才能執行`);
    let preview = null;
    if (t.prepareReview) {
      reviewed = await t.prepareReview(args, ctx);
      preview = await t.preview?.(args, ctx, reviewed);
      if (ctx.signal?.aborted) throw new Denied('已停止');
    } else {
      try { preview = await t.preview?.(args, ctx); } catch { /* 預覽做不出來就只列參數 */ }
    }
    const ans = await ctx.confirm({ tool: t, args, preview }, reviewed?.valid);
    if (!ans) { writeLog({ ...base, ok: false, error: '你選擇不執行' }); throw new Denied('你選擇不執行'); }
    if (typeof ans === 'object') args = ans;
  }
  if (ctx.signal?.aborted) throw new Denied('已停止');
  try {
    if (reviewed && (permFor(t, ctx) === 'deny' || t.module && !isOn(t.module))) throw new Denied('權限已變動，請重新確認');
    const before = store.lastTx, r = (reviewed ? await t.run(args, ctx, reviewed) : await t.run(args, ctx)) || {}, out = typeof r === 'object' && !Array.isArray(r) ? r : { data: r };
    // 非同步工具回來前，別的欄位可能已經寫入。優先記下工具建立當下的復原編號。
    let undoId = 'undoId' in out ? out.undoId : store.lastTx !== before ? store.lastTx : null; if (typeof out.undo === 'function') { undoId ||= store.addUndo(out.message || t.title, out.undo); delete out.undo; }
    writeLog({ ...base, args, ok: true, message: out.message || '', undoId, ms: Math.round(performance.now() - started) });
    return { ok: true, undoId, ...out };
  } catch (e) { writeLog({ ...base, args, ok: false, error: e.message, ms: Math.round(performance.now() - started) }); throw e; }
}

// ---------- 外殼上的位置 ----------
// 模組可以把小東西放進外殼：nav（側欄上方）、status（頂端狀態，例如專注倒數、錄音中）、dock（畫面底部，例如播放器）、overlay（最上層，例如桌寵、浮動便利貼）
export const slots = new Map();
export function defineSlot(s) { slots.set(s.id, s); return s; }
export const slotList = (at) => { regSig.value; return [...slots.values()].filter((s) => s.at === at && (!s.module || isOn(s.module))).sort((a, b) => (a.order || 9) - (b.order || 9)); };

// ---------- 指令與小工具 ----------
// 指令：{ id, title, icon, keywords, keys:'mod+shift+n' 或 ['mod+shift+n','alt+n'], run(), when? }　小工具：{ id, title, icon, sizes:['s','m','l'], load()→元件 }
export function defineCommand(c) { commands.set(c.id, c); return c; }
export const commandList = () => { regSig.value; return [...commands.values()].filter((c) => (!c.module || isOn(c.module)) && (!c.when || c.when())); };
export function defineWidget(w) { widgets.set(w.id, { sizes: ['m'], ...w }); return w; }
export const widgetList = () => { regSig.value; return [...widgets.values()].filter((w) => !w.module || isOn(w.module)); };
// 搜尋列的額外來源：{ id, title, order, run(q, { signal })→[{ id, icon, title, sub, run, object? }] }
export const finders = new Map();
export function defineFinder(f) { finders.set(f.id, f); return f; }
// 快速記錄的方式：{ id, title, icon, run({ text, done })→已建立的物件或 null }（例如語音、拍照、掃描）
export const captures = new Map();
export function defineCapture(c) { captures.set(c.id, c); return c; }
export const captureList = () => { regSig.value; return [...captures.values()].filter((c) => !c.module || isOn(c.module)).sort((a, b) => (a.order || 9) - (b.order || 9)); };
// 快速建立的一格：{ id, title, icon, tint, order, hint（選了它之後輸入列的提示）, tool?（打了字就用它存）, args?(text, ctx)→參數,
//   run?({ text, date, files })（沒打字時直接打開自己的畫面；沒有 tool 的，打了字也交給它；都沒有就把輸入列切成這一種）,
//   typed?（打了字才出現）, plain?（整段字就是內容，不用預覽）, files?（收得下圖片和檔案）, verb?（按鈕上的字）, open?（建立完打開） }
export const quicks = new Map();
export function defineQuick(q) { quicks.set(q.id, q); return q; }
export const quickList = () => { regSig.value; return [...quicks.values()].filter((q) => !q.module || isOn(q.module)).sort((a, b) => (a.order || 99) - (b.order || 99)); };
