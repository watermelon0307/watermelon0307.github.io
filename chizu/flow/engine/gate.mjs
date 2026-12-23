// 做之前先過的關卡：權限、費用、整批預覽、緊急停止。只有這裡能決定「可不可以做」，節點自己不能跳過。
import { settings } from '../../core/settings.mjs';
import { PERMS, PERM_DEFAULT, nameOfId } from '../../core/registry.mjs';
import { previewWords } from '../../core/preview.mjs';
import { permOf, order } from '../model.mjs';
import { nodeType } from '../registry.mjs';
import { refsIn } from '../expr.mjs';
import { limitsLeft, costRange, toYuan } from '../cost.mjs';
import { FlowError, readError, stopError } from './errors.mjs';
import { makeCtx } from './ctx.mjs';

/** 對外送出、不能自己重做一次的動作。節點沒寫 once 的，看它屬於哪一級 */
export function isOnce(def, params) {
  const once = typeof def?.once === 'function' ? def.once(params || {}) : def?.once;
  return once === undefined || once === null ? ['external', 'share'].includes(def?.level) : !!once;
}
/** 會不會改到東西：改你的資料，或對外送出。只是讀取外部資料（天氣、RSS）不算 */
export const changesThings = (def, params) => !!def?.level && def.level !== 'read' && (def.level !== 'external' || isOnce(def, params));

// ---------- 緊急停止 ----------
/** 餘溫的「緊急停止 MCP」有沒有開著（還沒載入時直接看它存的記號） */
export function emergencyOn() {
  try {
    const w = globalThis.WMCP || globalThis.parent?.WMCP; if (typeof w?.stopped === 'function') return !!w.stopped();
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('warmth.local.mcp-stopped.')) { const v = localStorage.getItem(k); if (v !== null && v !== '0') return true; } }
  } catch { /* 讀不到就當作沒有開 */ }
  return false;
}
export function passEmergency() { if (emergencyOn()) throw new FlowError('緊急停止開著，對外的動作都先停住了。', 'emergency', { steps: ['到 AI 中心的 MCP 解除緊急停止', '解除後從這一步接著跑'] }); }
/** 全部自動化的總開關（設定頁的 flow.on）。只管自動開始，手動按的不受影響 */
export const masterOn = () => settings.peek('flow.on', true) !== false;

// ---------- 權限 ----------
const permsOf = (node) => [...permOf(node), ...(node.onError?.fallback?.type ? permOf(node.onError.fallback) : [])];
export const lacking = (run, node) => [...new Set(permsOf(node))].filter((p) => !(run.flow.granted || []).includes(p) && !run.allow.has(p));
/** 這一步還缺、而且這次真的用得到的權限 */
async function wanted(run, node) {
  const lack = lacking(run, node); if (!lack.length) return []; const { permInfo } = await import('../nodes/perms.mjs'), list = lack.map(permInfo), def = nodeType(node.type);
  if (run.mode !== 'live' && !run.real && list.every((p) => p.level === 'read' || changesThings(def, node.params))) return [];   // 試跑：讀自己的資料、只看預覽的，不會有影響
  return list;
}
const refused = (node, list) => new FlowError(`「${node.name}」要用到的權限（${list.map((p) => p.name).join('、')}），你沒有允許。`, 'permission', { perms: list.map((p) => p.id) });
// 「權限」頁設成不允許的那幾類，流程也不能做，以前允許過的也一樣。發通知、用模型不碰你的內容，另外有自己的開關
const APART = /^(ai\.|notification\.)/;
const ruleFor = (run, level) => ({ ...PERM_DEFAULT, ...settings.peek('perm.class', {}), ...(run.flow.spaceId ? settings.peek('perm.space', {})[run.flow.spaceId] : null) })[level];
async function passRule(run, node) {
  const mine = permsOf(node).filter((p) => !APART.test(p)); if (!mine.length) return; const { permInfo } = await import('../nodes/perms.mjs');
  const no = [...new Set(mine.map((p) => permInfo(p).level).filter((l) => ruleFor(run, l) === 'deny'))].map((l) => PERMS[l]);
  if (no.length) throw new FlowError(`「權限」頁把「${no.join('、')}」設成不允許，所以「${node.name}」沒有做。`, 'ruled');
}
/** 沒有允許過的權限：停下來問。後面步驟也缺的一起列出來，只問一次。答應只算這一次，流程自己不能把權限加進去 */
export async function passPermission(run, box) {
  const { node } = box; await passRule(run, node); let mine = await wanted(run, node); if (!mine.length) return;
  if (run.askingPerm) { await run.park(box, { status: 'waiting', why: 'batch' }, () => run.askingPerm); if (box.signal.aborted) throw stopError(); mine = await wanted(run, node); if (!mine.length) return; }
  if (mine.some((p) => run.refused?.has(p.id))) throw refused(node, mine);
  let free; run.askingPerm = new Promise((ok) => { free = ok; });
  try {
    const later = run.flow.nodes.filter((n) => n.id !== node.id && !n.off && !isSettled(run, n.id)), more = (await Promise.all(later.map((n) => wanted(run, n)))).flat(), list = [...new Map([...mine, ...more].map((p) => [p.id, p])).values()], alone = list.length === mine.length;
    const r = await run.ask(box, { title: alone ? `「${node.name}」需要你的允許` : `這次${run.mode === 'live' ? '執行' : '試跑'}需要你的允許`, show: `${list.map((p) => `- **${p.name}**${p.desc ? `：${p.desc}` : ''}`).join('\n')}\n\n只算這一次。要以後都可以，請到這條流程的「權限」打開。`, kind: 'permission', perms: list.map((p) => p.id), allowEdit: false, value: null }, 'perm');
    if (!r.ok) { run.refused = new Set([...(run.refused || []), ...list.map((p) => p.id)]); throw refused(node, mine); }
    for (const p of list) run.allow.add(p.id); run.log(`你允許了：${list.map((p) => p.name).join('、')}（只算這一次）`, 'info', box.key); await run.keepOpen();
  } finally { run.askingPerm = null; free(); }
}

// ---------- 費用 ----------
const CAPS = { run: '單次', day: '每天', month: '每月' };
/** 還能花多少虹幣 → { room, which } */
export function roomLeft(run) {
  const left = limitsLeft(run.flow), all = { run: left.run - run.now.cost, day: left.day, month: left.month }, which = Object.keys(all).sort((a, b) => all[a] - all[b])[0];
  return { room: all[which], which, cap: left.caps[which] };
}
export function budgetError(run) {
  const { which, cap } = roomLeft(run), spent = which === 'run' ? run.now.cost : cap - Math.max(0, limitsLeft(run.flow)[which]);
  return new FlowError(`到了${CAPS[which]}的費用上限：最多 ${cap.toLocaleString('en-US')} 虹幣（約 ¥${toYuan(cap)}），已經用了 ${Math.round(spent).toLocaleString('en-US')}。先停在這一步，不會再多花。`, 'budget', { cap: which });
}
/** 會花虹幣的步驟，開始之前先看剩下的夠不夠 */
export function passBudget(run, node, params) {
  const [low, high] = costRange(node, params); if (!high) return; const { room } = roomLeft(run); if (room <= 0 || low > room) throw budgetError(run);
}

// ---------- 整批預覽 ----------
const BIG = new Set(['delete', 'share', 'external']);
/**
 * 會改東西的步驟，現在能不能真的做。回傳 true＝只給預覽（草稿、試跑），false＝可以做；要問的在這裡問完。
 * 「先問我」的流程：第一個會改東西的步驟之前，把後面會做的事一次列出來；當時還不知道內容、又收不回來的，輪到時再給你看一次。
 */
export async function passBatch(run, box, def, params) {
  if (!def.level || def.level === 'read') return false; const changing = changesThings(def, params);
  if (!run.real && (run.mode !== 'live' || run.flow.executionMode === 'draft')) return changing;
  if (run.flow.executionMode !== 'approval' || !changing) return false;
  if (!run.batch) { const ask = (run.asking ||= askBatch(run, box).finally(() => { run.asking = null; })); if (run.askingBox && run.askingBox !== box) await run.park(box, { status: 'waiting', why: 'batch' }, () => ask); else { run.askingBox = box; await ask; } }
  if (!run.batch.answer) { run.stop('cancelled', stopError('你看過之後選擇不做，後面的步驟都沒有執行。')); throw stopError(); }
  const item = run.batch.items.find((x) => x.id === box.node.id); if (item && (item.known || !BIG.has(def.level) || box.layer.frame?.index > 0)) return false;
  const show = await previewText(run, box, box.node, def, params), r = await run.ask(box, { title: `要「${box.node.name}」了，內容可以嗎`, show, kind: 'preview', allowEdit: false, value: null }, 'preview');
  if (!r.ok) throw new FlowError(`你看過內容之後，選擇不要「${box.node.name}」。`, 'denied'); return false;
}
async function previewText(run, box, node, def, params) {
  try { const t = await def.preview?.(makeCtx(run, box, node, params, run.scopeOf(box.layer))); const s = previewWords(t, { title: nameOfId }); if (s) return s; } catch (e) { return `內容還看不出來：${readError(e).message}`; }
  return def.summary ? String(def.summary(params, { flow: run.flow }) || def.desc || def.name) : def.desc || def.name;
}
const isSettled = (run, id) => ['done', 'skipped', 'failed'].includes(run.stateOf(id)?.status);
async function foresee(run, box, node) {
  const def = nodeType(node.type), first = node.id === box.node.id, roots = refsIn(node.params).map((r) => String(r).split(/[.[]/)[0]).filter((r) => run.flow.nodes.some((n) => n.id === r)), before = (node.dependsOn || []).map((d) => String(d).split(':')[0]);
  const known = first || (!node.parent && [...roots, ...before].every((id) => isSettled(run, id))); let text = '';
  if (known) { const layer = first ? box.layer : { up: null, parent: null, prefix: '', frame: null }, look = { ...box, node, def, layer }; try { text = await previewText(run, look, node, def, run.fill(look, node, def).params); } catch { /* 還換不出內容，用設定來說明 */ } }
  if (!text) { const sum = String(def.summary?.(node.params, { flow: run.flow }) || ''); text = sum ? `${def.name}：${sum}` : def.desc || def.name; }
  return { id: node.id, name: node.name, icon: def.icon, level: def.level, text: text.slice(0, 1500), known, again: !known && BIG.has(def.level) };
}
// 照順序列出全部步驟，迴圈裡面的接在迴圈後面
const inOrder = (flow, parent = null) => order(flow, parent).flatMap((id) => { const n = flow.nodes.find((x) => x.id === id); return [n, ...(nodeType(n.type)?.container ? inOrder(flow, id) : [])]; });
async function askBatch(run, box) {
  const nodes = inOrder(run.flow).filter((n) => { const def = n && nodeType(n.type); return def && !n.off && !def.container && changesThings(def, n.params) && (n.id === box.node.id || !isSettled(run, n.id)); });
  const items = await Promise.all(nodes.map((n) => foresee(run, box, n)));
  const show = items.map((x, i) => `**${i + 1}. ${x.name}**${x.again ? '（內容要等前面做完才知道，輪到時會再給你看一次）' : ''}\n\n${x.text}`).join('\n\n');
  const r = await run.ask(box, { title: items.length > 1 ? `接下來會做 ${items.length} 件事，可以嗎` : `要「${box.node.name}」了，可以嗎`, show, kind: 'batch', items: items.map(({ text, ...x }) => x), allowEdit: false, value: null }, 'batch');
  run.batch = { answer: r.ok, items: items.map(({ id, known }) => ({ id, known })) }; if (r.ok) await run.keepOpen();
}
