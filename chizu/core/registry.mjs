// 模組、物件種類、工具、指令、小工具的登錄處。
// 芝芝 AI、指令面板、自動化、造物（App 產生器）、開發者中心看到的都是同一份工具清單。
import { signal, untracked } from './lib.mjs';
import { store } from './store.mjs';
import { settings } from './settings.mjs';
import { secrets } from './secrets.mjs';
import { check } from './schema.mjs';
import { nowISO } from './time.mjs';
import { shortId } from './id.mjs';

export const modules = new Map(), kinds = new Map(), tools = new Map(), commands = new Map(), widgets = new Map();
export const regSig = signal(0);
const bump = () => { regSig.value = regSig.peek() + 1; };

// ---------- 模組 ----------
export const GROUPS = [['core', '每天'], ['make', '創作'], ['learn', '學習'], ['life', '生活'], ['ai', '智能'], ['tool', '工具'], ['small', '小應用'], ['system', '系統']];
// { id, name, en, icon, tint, group, order, desc, base:import.meta.url, required?, hidden?, noStyle?, alias:[],
//   kinds:[], tools:[], commands:[], widgets:[], finders:[], captures:[], settings:[], blocks:()=>import('./block.mjs')（放進筆記的區塊，編輯器打開才載）, templates:[] 或 ()=>import(…)→清單（內容多的，用到才載）,
//   tools、finders、commands 也可以寫成 ()=>import(…)→清單：第一個畫面出來之後才一起載入（見 moreReady），程式多的模組都這樣寫，開機才不會拖慢， slots:{ 位置:()=>import('./x.mjs') 或 { load, view, order } }, samples(ctx) 或 { load:()=>import(…)→那個函式 }→建立範例, onBoot(), load()→元件（預設讀 base 旁邊的 view.mjs 與 style.css） }
const later = []; let more = null, gate = null;
/** 開機時先擋著：模組還沒讀完就有人要找工具，要等到讀完（p），不能說沒有 */
export const holdMore = (p) => { gate = p; };
function put(m, key, define) { const add = (l) => (l || []).forEach((x) => define({ module: m.id, ...x })), v = m[key]; if (typeof v === 'function') later.push(async () => { try { add(await v()); } catch (e) { console.error(`「${m.name}」有一部分沒有載入`, key, e); } }); else add(v); }
// 哪個模組先載入完不一定。登記完照模組清單排好，同分的句子才會每次都選到同一個工具，給模型的工具表順序也固定
const inOrder = (map) => { const at = new Map([...modules.keys()].map((k, i) => [k, i])), l = [...map].sort((a, b) => (at.get(a[1].module) ?? 1e3) - (at.get(b[1].module) ?? 1e3)); map.clear(); l.forEach(([k, v]) => map.set(k, v)); };
/** 等後面才載入的工具、搜尋、指令都登記好。畫面出來之後自己會跑一次；要找工具的地方先等它，重複呼叫沒關係 */
export async function moreReady() { await gate; if (later.length) { const now = later.splice(0).map((f) => f()); more = Promise.all([more, ...now]).then(() => { [tools, commands].forEach(inOrder); bump(); }); } await more; arrived(); return more; }
let arrived; /** 第一個畫面出來、後面才載入的也登記好了。模組開機時不急的事接在這後面；直接叫 moreReady 會讓大家提早載入，拖慢第一個畫面 */
export const settled = new Promise((ok) => { arrived = ok; });
/** 開機就要聽資料變動、但程式不急著載入的：先把變動接住，程式到了照順序補給它。load()→import(…)→監聽的函式 */
export function listenLater(load) { const kept = [], off = store.on((e) => kept.push(e)); return settled.then(load).then((fn) => { off(); store.on(fn); kept.splice(0).forEach((e) => fn(e)); }).catch((e) => { off(); console.error('晚一點載入的監聽沒有接上', e); }); }
/** 模組替筆記做的區塊（blocks:()=>import(…)）。編輯器打開時才一起載入 */
let blocks = null; export const moreBlocks = () => (blocks ||= Promise.all([...modules.values()].filter((m) => m.blocks).map((m) => m.blocks().catch((e) => { blocks = null; console.error(`「${m.name}」的區塊沒有載入`, e); }))));
export function defineModule(m) {
  modules.set(m.id, m);
  for (const [at, load] of Object.entries(m.slots || {})) defineSlot({ at, id: m.id + ':' + at, module: m.id, ...(typeof load === 'function' ? { load } : load) });
  (m.kinds || []).forEach((k) => defineKind({ module: m.id, ...k }));
  put(m, 'tools', defineTool); put(m, 'commands', defineCommand); put(m, 'finders', defineFinder);
  (m.widgets || []).forEach((w) => defineWidget({ module: m.id, ...w }));
  (m.captures || []).forEach((c) => defineCapture({ module: m.id, ...c }));
  bump(); return m;
}
/** 名字或別名說的是哪個功能；strict：只認正式名稱（「開發票」不是要打開收據箱） */
export const moduleNamed = (w, { strict = false } = {}) => { const s = String(w || '').trim(); return s ? [...modules.values()].find((m) => !m.hidden && (m.name === s || m.id === s.toLowerCase() || m.alias?.includes(s) || (!strict && m.also?.includes(s)))) || null : null; };
// 精簡模式只留 core；使用者可以逐一開關（關掉只是收起來，資料都還在）
export const isOn = (id) => { const m = modules.get(id); if (!m) return false; if (m.required) return true; const v = settings.get('modules.off', []); return !v.includes(id); };
export const setOn = (id, on) => settings.set('modules.off', (v = []) => (on ? v.filter((x) => x !== id) : [...new Set([...v, id])]));
export const moduleList = () => { regSig.value; return [...modules.values()].filter((m) => !m.hidden).sort((a, b) => GROUPS.findIndex((g) => g[0] === a.group) - GROUPS.findIndex((g) => g[0] === b.group) || (a.order || 99) - (b.order || 99)); };

// ---------- 物件種類 ----------
// { kind, name, icon, color, defaults, route(o)→'#/notes/id', text(o)→可搜尋的文字, when(o)→日期, sub(o)→一行說明,
//   recent:false（設定類的東西，不列在「最近改過」）、private:true（健康、證件這類：AI、搜尋摘要、匯出預設都不碰，要使用者在權限頁另外打開） }
export function defineKind(k) { kinds.set(k.kind, { icon: 'cube', route: () => null, text: (o) => o.title, ...k }); if (k.defaults) store.setDefaults(k.kind, k.defaults); return k; }
export const kindInfo = (kind) => kinds.get(kind) || { kind, name: kind, icon: 'cube', route: () => null, text: (o) => o?.title || '' };
export const routeOf = (o) => (o ? kindInfo(o.kind).route(o) : null);
export const iconOf = (o) => o?.icon || kindInfo(o?.kind).iconFor?.(o) || kindInfo(o?.kind).icon;
// 這個物件的內容能不能給 AI 看（設了密碼的、私密種類、使用者關掉的種類都不行）
export function canShareWithAI(o) { if (!o || o.secret || store.veiled(o)) return false; const own = settings.peek('ai.kinds', {})[o.kind]; return own === undefined ? !kindInfo(o.kind).private : !!own; }
// 沒有標題的，用內容的第一行當名字；設了密碼的不透露內容
const firstLine = (s) => { const t = String(s || '').split('\n').map((l) => l.replace(/^[#>\-*+\s]+/, '').trim()).find(Boolean) || ''; return [...t].length > 40 ? [...t].slice(0, 40).join('') + '…' : t; };
// 名稱到處都在用：一筆壞掉的資料（標題不是文字、少了欄位）不能讓整頁打不開
const wordsOfKind = (o) => { try { return kindInfo(o.kind).text?.(o) || ''; } catch { return ''; } };
export const titleOf = (o) => (store.veiled(o) && '鎖著的內容') || String(o?.title ?? '').trim() || (o && !o.secret && firstLine(wordsOfKind(o))) || `未命名的${kindInfo(o?.kind).name}`;

export const nameOfId = (id) => { const o = store.peek(id); return o ? titleOf(o) : '已經不在的東西'; };

// ---------- 工具 ----------
export const PERMS = { read: '讀取', create: '建立', update: '修改', delete: '刪除', share: '分享', external: '外部連線' };
export const PERM_DEFAULT = { read: 'allow', create: 'allow', update: 'ask', delete: 'ask', share: 'ask', external: 'ask' };
// { name, title, desc, perm, params(JSON Schema), run(args, ctx)→{ message, data?, ids?, open? }, preview?(args)→文字或變更清單, bulk?(args)→筆數,
//   over?:'模組'（功能包含那個模組的同名工具，由這一支接手），always?:true（付款、寄信這類：就算設成允許也每次都問）, tick?:true 或 (args)→真假（打勾這種小事：「寫完週報了」是使用者自己說的，照做就好，附復原）, dry?(args)→這一次只是看看、不會改東西（照「讀取」的權限走）,
//   rich?:['repeat']（這幾個參數也收得下一整組資料，見 schema.mjs）, offline?:true（只給離線規則用，不列給模型）, match?(text, ctx)→null|{ args, score } }
export function defineTool(t) { if (!PERMS[t.perm]) throw new Error(`工具 ${t.name} 沒有標明權限`); const had = tools.get(t.name); if (had && had.over === t.module) return; if (had && had.module !== t.module && t.over !== had.module) console.error(`工具 ${t.name} 有兩個模組在用：${had.module}、${t.module}`); tools.set(t.name, { params: { type: 'object', properties: {} }, ...t }); return t; }
export const toolList = () => { regSig.value; return [...tools.values()].filter((t) => !t.module || isOn(t.module)); };
/** 工具的圖示：自己沒寫就用它那個模組的 */
export const toolIcon = (t) => t?.icon || modules.get(t?.module)?.icon || 'magic-wand';
export const isTick = (t, args) => !t.always && (typeof t.tick === 'function' ? !!t.tick(args) : !!t.tick) && (t.bulk?.(args) || 1) <= 5;
export function permFor(tool, ctx = {}) {
  const t = typeof tool === 'string' ? tools.get(tool) : tool; if (!t) return 'deny';
  if (!ctx.source || ctx.source === 'user') return 'allow';                        // 使用者自己按的按鈕
  const own = settings.peek('perm.tool', {})[t.name]; const first = t.always || ctx.always?.includes(t.perm); if (own) return own === 'allow' && first ? 'ask' : own;      // ctx.always：這一段對話哪幾類一定要先問
  const base = { ...PERM_DEFAULT, ...settings.peek('perm.class', {}), ...(ctx.spaceId ? settings.peek('perm.space', {})[ctx.spaceId] : null) }[t.perm];
  return base === 'allow' && first ? 'ask' : base;
}
export const toolLog = signal([]);
const MAXLOG = 400;
function writeLog(e) { const hush = e.args && tools.get(e.tool)?.hush; if (hush) e = { ...e, args: Object.fromEntries(Object.entries(e.args).filter(([k]) => !hush.includes(k))) };   // 工具說不能留下的欄位（膠囊裡的信），紀錄裡也不留
  const list = [secrets.redact(e), ...toolLog.peek()].slice(0, MAXLOG); toolLog.value = list; settings.set('log.tools', list.slice(0, 120)); }
untracked(() => { toolLog.value = settings.peek('log.tools', []); });

export class Denied extends Error {}
// 芝芝或流程一次動很多筆之前，先留一個還原點（時光機開機時登記；沒有開就略過）
export const beforeBulk = { fn: null };
// ctx：{ source:'user'|'ai'|'flow'|'plugin'|'app'|'voice', confirm(info)→Promise<false|true|改過的參數>, signal, spaceId, who }
export async function runTool(name, args = {}, ctx = {}) {
  if (!tools.has(name)) await moreReady(); const t = tools.get(name), started = performance.now();
  if (!t) throw new Error(`沒有「${name}」這個工具`);
  if (t.module && !isOn(t.module)) throw new Error(`「${modules.get(t.module)?.name || t.module}」目前是關閉的，到應用中心打開就能用`);
  const v = check(t.params, args, '', t.rich); if (v.errors.length) throw new Error(v.errors.join('；'));
  args = v.value;
  const base = { id: shortId(8), tool: name, title: t.title, perm: t.perm, source: ctx.source || 'user', who: ctx.who || null, at: nowISO(), args };
  const dry = !!t.dry?.(args); let perm = permFor(dry ? { ...t, perm: 'read', always: false } : t, ctx);
  if (perm === 'allow' && ctx.source && ctx.source !== 'user' && t.perm !== 'read' && !dry && (t.bulk?.(args) || 1) > 5) perm = 'ask';   // 一次動很多筆，一律先問
  if (perm === 'ask' && ctx.said && isTick(t, args)) perm = 'allow';           // 使用者自己說做完了：打勾就好，不用再問一次
  if (perm === 'deny') { writeLog({ ...base, ok: false, error: '沒有權限' }); throw new Denied(`「${t.title}」目前不允許自動執行，可以到權限設定打開`); }
  if (perm === 'ask') {
    if (!ctx.confirm) throw new Denied(`「${t.title}」需要你確認才能執行`);
    let preview = null; try { preview = await t.preview?.(args, ctx); } catch (e) { console.warn(`「${t.title}」的預覽做不出來，改成列出參數`, e); }
    if (preview?.none) { writeLog({ ...base, ok: true, message: preview.none, ms: Math.round(performance.now() - started) }); return { ok: true, undoId: null, message: preview.none, data: { changed: false } }; }   // 沒有東西要改：直接說，不要人確認一件不會發生的事
    const ans = await ctx.confirm({ tool: t, args, preview });
    if (!ans) { writeLog({ ...base, ok: false, error: '你選擇不執行' }); throw new Denied('你選擇不執行'); }
    if (typeof ans === 'object') args = ans;
  }
  if (ctx.signal?.aborted) throw new Denied('已停止');
  if (beforeBulk.fn && ctx.source && ctx.source !== 'user' && t.perm !== 'read' && (t.bulk?.(args) || 1) >= 20) await beforeBulk.fn(`「${t.title}」之前`);
  try {
    const before = store.lastTx, r = (await t.run(args, ctx)) || {}, out = typeof r === 'object' && !Array.isArray(r) ? r : { data: r };
    let undoId = store.lastTx !== before ? store.lastTx : null; if (typeof out.undo === 'function') { undoId = store.addUndo(out.message || t.title, out.undo); delete out.undo; } // 工具自己給的復原優先：分好幾步做的事，要一次全部還原
    writeLog({ ...base, args, ok: true, message: out.message || '', undoId, ms: Math.round(performance.now() - started) });
    return { ok: true, undoId, ...out };
  } catch (e) { writeLog({ ...base, args, ok: false, error: e.message, ms: Math.round(performance.now() - started) }); throw e; }
}

// ---------- 外殼上的位置 ----------
// 模組可以把小東西放進外殼：nav（側欄上方）、status（頂端狀態，例如專注倒數、錄音中）、dock（畫面底部，例如播放器）、overlay（最上層，例如桌寵、浮動便利貼）
export const slots = new Map();
export function defineSlot(s) { slots.set(s.id, s); return s; }
export const slotList = (at) => { regSig.value; return [...slots.values()].filter((s) => s.at === at && (!s.module || isOn(s.module))).sort((a, b) => (a.order || 9) - (b.order || 9)); };

// ---------- 模板 ----------
// 各模組帶的模板收在一起：{ id, title, desc, icon, kind, group, vars, make(values)→物件 }。一個模組壞了不影響別的
export async function templateList() {
  const lists = await Promise.all([...modules.values()].filter((m) => m.templates && isOn(m.id)).map(async (m) => {
    try { const l = typeof m.templates === 'function' ? await m.templates() : m.templates; return (l || []).map((t) => ({ module: m.id, ...t })); } catch (e) { console.error(`「${m.name}」的模板讀不到`, e); return []; }
  }));
  return lists.flat();
}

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
