// 分支劇情的資料（純函式）。
// 劇情 = { title, workId, vars:[{ id, name, type:'number'|'flag'|'text', init, who? 誰的好感 }], doc:{ nodes, edges, view }, seen:[看過的結局] }
// 節點 data：
//   talk { lines:[{ id, who|null 旁白, face, text }], bg 圖, place 場景名, music, save 存檔點, flash 回憶 }　pick { ask, options:[{ id, text, if:[條件], set:[變動] }] } 每個選項一個出口
//   if { rules:[條件], any } 出口 yes／no　　do { sets:[變動], out:[退場的角色] }　　go { to 節點 }　　end { title, tone, text }　　start、note { text }
// 條件 { v 變數 id, op:'>='|'<='|'>'|'<'|'='|'!=', x }　變動 { v, op:'+'|'-'|'=', x }
import { newId } from '../../canvas/model.mjs';
import { layered } from '../../graph/layout.mjs';
import { shortId } from '../../core/id.mjs';

export const W = 232, uid = () => shortId(8);
export const TONES = [['good', '好結局', 'matcha'], ['bad', '壞結局', 'strawberry'], ['normal', '普通結局', 'caramel'], ['true', '真結局', 'cheese'], ['secret', '隱藏結局', 'taro']];
export const toneName = (id) => (TONES.find((t) => t[0] === id) || TONES[2])[1];
export const TYPES = {
  start: { name: '開頭', icon: 'play', color: 'cheese' }, talk: { name: '對話', icon: 'message-square-text', color: 'sea', make: () => ({ lines: [{ id: uid(), who: null, text: '' }] }) }, pick: { name: '選項', icon: 'split', color: 'cheese', make: () => ({ ask: '', options: [{ id: uid(), text: '' }, { id: uid(), text: '' }] }) },
  if: { name: '條件', icon: 'git-branch', color: 'taro', make: () => ({ rules: [], any: false }) }, do: { name: '事件', icon: 'zap', color: 'matcha', make: () => ({ sets: [], out: [] }) }, go: { name: '跳到', icon: 'corner-up-right', color: 'gray', make: () => ({ to: null }) }, end: { name: '結局', icon: 'flag', color: 'strawberry', make: () => ({ title: '', tone: 'normal', text: '' }) },
  note: { name: '便條', icon: 'sticky-note', color: 'caramel', make: () => ({ text: '' }) }
};
export const outsOf = (n) => (n.type === 'pick' ? (n.data.options || []).map((o, i) => ({ id: o.id, label: o.text || `選項 ${i + 1}` })) : n.type === 'if' ? [{ id: 'yes', label: '成立' }, { id: 'no', label: '不成立' }] : ['go', 'end', 'note'].includes(n.type) ? [] : [{ id: 'out', label: '接著' }]);
/** 卡片高度跟著內容，要先算好，連線的出口才會對準那一行 */
export function sizeOf(n) {
  const d = n.data || {}; if (n.type === 'start') return { w: 116, h: 44 }; if (n.type === 'note') return { w: 200, h: Math.min(240, 44 + Math.ceil((d.text || '').length / 13) * 21) };
  if (n.type === 'talk') return { w: W, h: 48 + Math.max(1, Math.min(3, (d.lines || []).length)) * 26 + ((d.lines || []).length > 3 ? 22 : 0) }; if (n.type === 'pick') return { w: W, h: 50 + (d.ask ? 24 : 0) + Math.max(1, (d.options || []).length) * 34 }; if (n.type === 'if') return { w: W, h: 48 + 2 * 34 + Math.max(0, (d.rules || []).length - 1) * 20 };
  if (n.type === 'do') return { w: W, h: 50 + Math.max(1, Math.min(4, (d.sets || []).length + ((d.out || []).length ? 1 : 0))) * 24 }; return { w: n.type === 'go' ? 184 : 200, h: 64 };
}
export const rowTop = (n, i) => 48 + (n.type === 'pick' && n.data.ask ? 24 : 0) + (n.type === 'if' ? Math.max(0, (n.data.rules || []).length - 1) * 20 : 0) + i * 34 + 17;
export const makeNode = (type, data, at = {}) => { const n = { id: newId(), type, x: 0, y: 0, ...at, data: { ...TYPES[type].make?.(), ...data } }; return { ...n, ...sizeOf(n) }; };
export const link = (from, port, to) => ({ id: newId(), from: { node: from, port }, to: { node: to, port: 'in' }, kind: 'curve', arrow: 'end' });
export const emptyDoc = () => { const s = makeNode('start', {}, { x: 0, y: 0 }), t = makeNode('talk', {}, { x: 190, y: -20 }); return { nodes: [s, t], edges: [link(s.id, 'out', t.id)] }; };
/** 從哪個出口走到哪：Map(節點 → Map(出口 → 目的地)) */
export function wires(doc) {
  const m = new Map(), alive = new Set((doc?.nodes || []).map((n) => n.id)); for (const e of doc?.edges || []) { if (!alive.has(e.from?.node) || !alive.has(e.to?.node)) continue; if (!m.has(e.from.node)) m.set(e.from.node, new Map()); m.get(e.from.node).set(e.from.port || 'out', e.to.node); }
  for (const n of doc?.nodes || []) if (n.type === 'go' && alive.has(n.data?.to)) m.set(n.id, new Map([['out', n.data.to]])); return m;
}
export const startOf = (doc) => (doc?.nodes || []).find((n) => n.type === 'start') || null;
export const nameOf = (n, cast) => (!n ? '' : n.data?.name || (n.type === 'talk' ? sayLine(n.data.lines?.[0], cast) : n.type === 'end' ? n.data.title : n.type === 'pick' ? n.data.ask || n.data.options?.[0]?.text : n.type === 'note' ? n.data.text : '') || TYPES[n.type]?.name || '').slice(0, 40);
const sayLine = (l, cast) => (!l ? '' : `${l.who && cast ? cast(l.who) + '：' : ''}${l.text || ''}`);

// ---------- 變數 ----------
export const initial = (vars) => Object.fromEntries((vars || []).map((v) => [v.id, v.type === 'flag' ? !!v.init : v.type === 'text' ? String(v.init ?? '') : +v.init || 0]));
const read = (v, x) => (v?.type === 'flag' ? x === true || x === 'true' : v?.type === 'text' ? String(x ?? '') : +x || 0);
export function holds(rule, state, vars) { const v = vars.find((x) => x.id === rule.v); if (!v) return false; const a = state[rule.v], b = read(v, rule.x); return rule.op === '!=' ? a !== b : rule.op === '=' ? a === b : rule.op === '>' ? a > b : rule.op === '<' ? a < b : rule.op === '<=' ? a <= b : a >= b; }
export const allHold = (rules = [], state, vars, any = false) => !rules.length || (any ? rules.some((r) => holds(r, state, vars)) : rules.every((r) => holds(r, state, vars)));
export function applySets(sets = [], state, vars) { if (!sets.length) return state; const next = { ...state }; for (const s of sets) { const v = vars.find((x) => x.id === s.v); if (!v) continue; next[s.v] = v.type === 'number' && s.op !== '=' ? (+next[s.v] || 0) + (s.op === '-' ? -1 : 1) * (+s.x || 0) : read(v, s.x); } return next; }
const show = (v, x) => (v?.type === 'flag' ? (read(v, x) ? '是' : '否') : v?.type === 'text' ? `「${x ?? ''}」` : +x || 0), SIGN = { '>=': '≥', '<=': '≤', '!=': '不是', '=': '是' };
export const sayRule = (r, vars) => { const v = vars.find((x) => x.id === r.v); return v ? (v.type === 'flag' ? (read(v, r.x) === (r.op !== '!=') ? v.name : `沒有${v.name}`) : `${v.name} ${SIGN[r.op] || r.op} ${show(v, r.x)}`) : '變數不見了'; };
export const saySet = (s, vars) => { const v = vars.find((x) => x.id === s.v); return v ? (v.type === 'number' && s.op !== '=' ? `${v.name} ${s.op === '-' ? '−' : '+'}${+s.x || 0}` : `${v.name} = ${show(v, s.x)}`) : '變數不見了'; };

// ---------- 檢查 ----------
/** 走不到、沒有出口、選項沒接、變數不見、繞圈出不去、已退場又說話、台詞太長 */
export function check(story, cast = () => '') {
  const { nodes = [] } = story.doc || {}, vars = story.vars || [], out = [], w = wires(story.doc), by = new Map(nodes.map((n) => [n.id, n])), say = (id, level, text, hint) => out.push({ id, level, text, hint }), start = startOf(story.doc), label = (n) => `「${nameOf(n, cast) || TYPES[n.type].name}」`;
  if (!start) say(null, 'bad', '沒有開頭', '加一個「開頭」節點，試玩才知道從哪裡開始。');
  const seen = new Set(), queue = start ? [start.id] : []; while (queue.length) { const id = queue.pop(); if (seen.has(id)) continue; seen.add(id); for (const to of w.get(id)?.values() || []) queue.push(to); }
  for (const n of nodes) {
    if (n.type === 'note') continue; const d = n.data || {}; if (!seen.has(n.id) && n.type !== 'start') say(n.id, 'warn', `${label(n)}走不到`, '沒有任何一條線會來到這裡。');
    for (const o of outsOf(n)) if (!w.get(n.id)?.has(o.id)) say(n.id, 'bad', n.type === 'pick' ? `選項「${o.label}」沒有接下去` : n.type === 'if' ? `條件${o.label}時沒有接下去` : `${label(n)}後面沒有東西`, '拉一條線，或放一個結局。');
    if (n.type === 'go' && !by.has(d.to)) say(n.id, 'bad', '「跳到」還沒選要去哪', '點開它，挑一個節點。'); if (n.type === 'pick' && !(d.options || []).length) say(n.id, 'bad', '這個選項節點沒有任何選項', '至少放一個。'); if (n.type === 'pick' && (d.options || []).length && d.options.every((o) => o.if?.length)) say(n.id, 'warn', `${label(n)}的每個選項都有條件`, '全部不成立時，玩家會卡住。');
    if (n.type === 'if' && !(d.rules || []).length) say(n.id, 'warn', '這個條件還沒寫', '沒有寫的話一定會走「成立」。');
    for (const r of [...(d.rules || []), ...(d.sets || []), ...(d.options || []).flatMap((o) => [...(o.if || []), ...(o.set || [])])]) if (!vars.some((v) => v.id === r.v)) { say(n.id, 'bad', `${label(n)}用到不存在的變數`, '可能刪掉了。重新選一個。'); break; }
    if (n.type === 'talk') { const long = (d.lines || []).find((l) => [...(l.text || '')].length > 90); if (long) say(n.id, 'warn', `${label(n)}有一句超過 90 個字`, '手機的文字框放不下，拆成兩句比較好讀。'); if (!(d.lines || []).some((l) => l.text?.trim())) say(n.id, 'warn', '有一段對話是空的', '寫一句，或刪掉它。'); }
  }
  // 能不能走到結局：從結局倒著走回來
  const back = new Map(); for (const [from, m] of w) for (const to of m.values()) { if (!back.has(to)) back.set(to, []); back.get(to).push(from); } const good = new Set(), q = nodes.filter((n) => n.type === 'end').map((n) => n.id); while (q.length) { const id = q.pop(); if (good.has(id)) continue; good.add(id); q.push(...(back.get(id) || [])); }
  if (good.size) for (const id of seen) { const n = by.get(id); if (!good.has(id) && n.type !== 'go' && (w.get(id)?.size || 0) === outsOf(n).length && outsOf(n).length) { say(id, 'warn', `從${label(n)}開始走不到任何結局`, '可能一直在繞圈。'); break; } } else if (nodes.some((n) => n.type === 'talk')) say(null, 'warn', '還沒有結局', '故事停在哪裡，就在那裡放一個。');
  if (start) for (const x of goneSpeakers(story, w, by, start.id)) say(x.id, 'warn', `${cast(x.who) || '有角色'}已經退場，又說話了`, '如果是回憶，把那段標成「回憶」。');
  const rank = { bad: 0, warn: 1 }; return out.sort((a, b) => rank[a.level] - rank[b.level]);
}
function goneSpeakers(story, w, by, start) {
  if (!story.doc.nodes.some((n) => n.type === 'do' && n.data.out?.length)) return []; const at = new Map([[start, new Set()]]), queue = [start], out = new Map(); let guard = 0;
  // 只算「不管怎麼走都已經退場」的人：不同路線會合時取交集，才不會誤報
  while (queue.length && guard++ < 5000) { const id = queue.shift(), n = by.get(id), gone = new Set(at.get(id)); if (n.type === 'do') for (const x of n.data.out || []) gone.add(x); for (const to of w.get(id)?.values() || []) { const old = at.get(to), next = old ? new Set([...old].filter((x) => gone.has(x))) : gone; if (!old || next.size !== old.size) { at.set(to, next); queue.push(to); } } }
  for (const [id, gone] of at) { const n = by.get(id); if (n?.type === 'talk' && !n.data.flash) for (const l of n.data.lines || []) if (l.who && gone.has(l.who) && !out.has(id)) out.set(id, { id, who: l.who }); } return [...out.values()];
}

// ---------- 每個結局怎麼走到 ----------
/** 每個結局最短的選法 → Map(結局 → [{ node, option }])。條件和變數都算進去；走法太多時只看前兩萬種狀況 */
export function routes(story, limit = 20000) {
  const { nodes = [] } = story.doc || {}, vars = story.vars || [], by = new Map(nodes.map((n) => [n.id, n])), w = wires(story.doc), start = startOf(story.doc), found = new Map(); if (!start) return { found, full: true };
  const seen = new Set(), queue = [{ id: start.id, s: initial(vars), p: null }]; let head = 0;
  while (head < queue.length && head < limit) {
    const { id, s, p } = queue[head++], n = by.get(id); if (!n) continue; const key = id + JSON.stringify(s); if (seen.has(key)) continue; seen.add(key); const next = (port, state = s, path = p) => { const to = w.get(id)?.get(port); if (to) queue.push({ id: to, s: state, p: path }); };
    if (n.type === 'end') { if (!found.has(id)) { const list = []; for (let x = p; x; x = x.up) list.unshift({ node: x.node, option: x.option }); found.set(id, list); } }
    else if (n.type === 'pick') { for (const o of n.data.options || []) if (allHold(o.if, s, vars)) next(o.id, applySets(o.set, s, vars), { node: id, option: o.id, up: p }); } else if (n.type === 'if') next(allHold(n.data.rules, s, vars, n.data.any) ? 'yes' : 'no'); else if (n.type === 'do') next('out', applySets(n.data.sets, s, vars)); else next('out');
  }
  return { found, full: head >= queue.length };
}
export function stats(story) {
  const nodes = story.doc?.nodes || [], count = (t) => nodes.filter((n) => n.type === t).length, words = nodes.reduce((n, x) => n + (x.data?.lines || []).reduce((k, l) => k + [...(l.text || '')].length, 0) + (x.data?.options || []).reduce((k, o) => k + [...(o.text || '')].length, 0), 0), ends = nodes.filter((n) => n.type === 'end');
  return { parts: nodes.filter((n) => !['start', 'note'].includes(n.type)).length, talks: count('talk'), picks: count('pick'), ends: ends.length, seen: ends.filter((e) => (story.seen || []).includes(e.id)).length, words, minutes: Math.max(1, Math.round(words / 380)) };
}
/** 由左到右排好。沒連上的放在最下面一排 */
export function tidy(doc) {
  const main = doc.nodes.filter((n) => n.type !== 'note'), sized = main.map((n) => ({ ...n, ...sizeOf(n) })), port = new Map(sized.map((n) => [n.id, outsOf(n).map((o) => o.id)])), pos = layered(sized.map(({ id, w, h, type }) => ({ id, w, h, start: type === 'start' })), doc.edges.map((e) => ({ from: e.from.node, to: e.to.node, fromPort: Math.max(0, (port.get(e.from.node) || []).indexOf(e.from.port)) })), { dir: 'LR', gapLayer: 84, gapNode: 36 }), at = new Map(pos.nodes.map((n) => [n.id, n]));
  return { ...doc, nodes: doc.nodes.map((n) => { const p = at.get(n.id), s = sizeOf(n); return p ? { ...n, ...s, x: Math.round(p.x), y: Math.round(p.y) } : { ...n, ...s }; }) };
}
/** 「沈渡（驚訝）：可是鐘還沒……」一行一句；沒有名字的是旁白。cast：[{ id, title, aliases }] */
export function readLines(text, cast = []) {
  const who = (name) => cast.find((p) => p.title === name || (p.aliases || []).includes(name)); return String(text || '').split('\n').map((x) => x.trim()).filter(Boolean).map((row) => {
    const m = /^([^：:（(「]{1,16})(?:[（(]([^）)]{1,12})[）)])?\s*[：:]\s*(.+)$/.exec(row), p = m && who(m[1].trim()); if (p) return { id: uid(), who: p.id, face: m[2]?.trim() || '', text: m[3].replace(/^「([^」]*)」$/, '$1') }; if (m && /^旁白$/.test(m[1].trim())) return { id: uid(), who: null, text: m[3] }; return { id: uid(), who: null, text: row }; });
}
