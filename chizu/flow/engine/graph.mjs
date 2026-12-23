// 流程圖的語意：現在哪些步驟可以開始、哪些要略過。純函式，不碰時間、資料與畫面。
//
// 規則（FLOW.md 沒寫細的地方，以這裡為準）：
// - 沒有前一步的步驟直接開始；有前一步的，等前面全部有結果才決定。
// - 走到的線都要到齊：有一條線沒走到（條件不成立、前一步被略過）就略過這一步。
// - 例外一「二選一」：沒走到的線和走到的線，來自同一個分支的不同出口（是／否、成功／出錯），
//   代表本來就只會走其中一條，所以照常執行，不必特地放「合併」。
// - 例外二「錯誤線」：接在好幾個步驟的錯誤出口上，只要有一個出錯就會執行。
// - 合併（logic.merge）：all 等全部有結果、有走到任何一條就執行；any 有一條走到就執行。全部都沒走到才略過。
// - 停用的步驟當作不存在：前面的結果直接穿過去。
import { parseDep } from '../model.mjs';
import { nodeType, portsOf, realPort } from '../registry.mjs';

export const SETTLED = new Set(['done', 'skipped', 'failed']);
export const isMerge = (node) => node.type === 'logic.merge' || !!nodeType(node.type)?.merge;
const bodyOf = (flow, parent) => flow.nodes.filter((n) => (n.parent || null) === (parent || null));

/**
 * 一層（最外層，或某個迴圈的某一輪）現在該做什麼。
 * stateOf(id) → { status, port, passed }；passed 是失敗但設定成「略過、繼續」時走的出口（'error' 代表走錯誤線，null 代表到此為止）。
 * → { ready:[id], skip:[{ id, why }], open:還沒有結果的步驟數 }
 */
export function plan(flow, parent, stateOf) {
  const list = bodyOf(flow, parent), byId = new Map(list.map((n) => [n.id, n])), ready = [], skip = []; let open = 0;
  const look = lookThrough(byId, stateOf), only = exclusive(byId);
  for (const n of list) {
    const status = stateOf(n.id)?.status || 'idle';
    if (SETTLED.has(status)) continue;
    open++;
    if (status !== 'idle' || n.off) { if (n.off && status === 'idle' && look.settled(n)) skip.push({ id: n.id, why: 'off' }); continue; }
    const verdict = decide(n, look, only);
    if (verdict === 'run') ready.push(n.id); else if (verdict) skip.push({ id: n.id, why: verdict });
  }
  return { ready, skip, open };
}

/** 'run'｜略過的原因｜null（還要等）。原因：branch＝條件沒走到、upstream＝前一步被略過、failed＝前一步沒有成功 */
function decide(node, look, only) {
  const edges = node.dependsOn.map((d) => ({ ...parseDep(d), dep: d })); if (!edges.length) return 'run';
  for (const e of edges) e.state = look.edge(e);
  const waiting = edges.some((e) => e.state === 'wait'), on = edges.filter((e) => e.state === 'on'), off = edges.filter((e) => e.state !== 'on' && e.state !== 'wait');
  if (isMerge(node)) { if (on.length && (node.params?.mode === 'any' || !waiting)) return 'run'; return waiting ? null : why(off); }
  if (waiting) return null;
  if (!on.length) return why(off);
  const stuck = off.filter((e) => e.port !== 'error' && !on.some((a) => only(e, a)));
  return stuck.length ? why(stuck) : 'run';
}
const why = (off) => (off.some((e) => e.state === 'failed') ? 'failed' : off.some((e) => e.state === 'branch') ? 'branch' : 'upstream');

/** 一條線目前的狀況：on 走到了｜branch 走了別的出口｜upstream 前一步沒執行｜failed 前一步失敗而且到此為止｜wait 還不知道 */
function lookThrough(byId, stateOf) {
  const seen = new Map();
  // 停用的步驟：看它自己的前面有沒有走到
  const through = (n) => { if (seen.has(n.id)) return seen.get(n.id); seen.set(n.id, 'wait'); const list = n.dependsOn.map((d) => edge(parseDep(d))), r = !list.length || (list.includes('on') && !list.includes('wait')) ? 'on' : list.includes('wait') ? 'wait' : list[0]; seen.set(n.id, r); return r; };
  const edge = ({ id, port }) => {
    const src = byId.get(id); if (!src) return 'on';                                // 前一步已經不在流程裡（迴圈外的由迴圈負責），當作走到了
    const want = realPort(src, port) || port;
    if (src.off) { const r = through(src); return r === 'on' && want !== portsOf(src)[0].id ? 'branch' : r; }
    const s = stateOf(id) || {};
    if (s.status === 'done') return want === (s.port || portsOf(src)[0].id) ? 'on' : 'branch';
    if (s.status === 'skipped') return 'upstream';
    if (s.status === 'failed') return s.passed === undefined || s.passed === null ? 'failed' : want === s.passed ? 'on' : 'branch';
    return 'wait';
  };
  return { edge, settled: (n) => through(n) !== 'wait' };
}

/** 兩條線是不是「二選一」：往上找到同一個步驟，但走的是不同的出口。 */
function exclusive(byId) {
  const memo = new Map();
  const origins = (id, port) => {
    const src = byId.get(id); if (!src) return new Map();
    const key = id + ':' + port; if (memo.has(key)) return memo.get(key);
    const out = new Map(); memo.set(key, out); add(out, id, realPort(src, port) || port);
    for (const d of src.dependsOn) { const p = parseDep(d); for (const [node, ports] of origins(p.id, p.port)) for (const x of ports) add(out, node, x); }
    return out;
  };
  return (a, b) => { const A = origins(a.id, a.port), B = origins(b.id, b.port); for (const [node, ports] of A) { const other = B.get(node); if (other && ![...ports].some((p) => other.has(p))) return true; } return false; };
}
const add = (map, k, v) => { let s = map.get(k); if (!s) map.set(k, s = new Set()); s.add(v); };

/** 沒有別的步驟接在後面的步驟：迴圈每一輪、子流程的結果就是它們的輸出。 */
export function lastNodes(flow, parent) {
  const list = bodyOf(flow, parent).filter((n) => !n.off), used = new Set(list.flatMap((n) => n.dependsOn.map((d) => parseDep(d).id)));
  return list.filter((n) => !used.has(n.id));
}
/** 某一步與它後面的全部步驟（重新執行時要清掉的）。 */
export function andAfter(flow, id) {
  const out = new Set([id]); for (let grew = true; grew;) { grew = false; for (const n of flow.nodes) if (!out.has(n.id) && ((n.parent && out.has(n.parent)) || n.dependsOn.some((d) => out.has(parseDep(d).id)))) { out.add(n.id); grew = true; } }
  return out;
}
/** 迴圈裡的 key：'loop1[2].summary' → { id:'summary', path:[{ id:'loop1', index:2 }] } */
export function parseKey(key) { const parts = String(key).split('.'), id = parts.pop(); return { id, path: parts.map((p) => { const m = /^(.*)\[(\d+)\]$/.exec(p); return m ? { id: m[1], index: +m[2] } : { id: p, index: null }; }) }; }
