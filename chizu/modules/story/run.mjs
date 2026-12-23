// 試玩的規則（純函式）：狀態是一個普通物件，存檔就是把它存起來。
//   let s = begin(story);  look(story, s) → { kind:'line'|'pick'|'end'|'stuck', … };  s = next(story, s);  s = choose(story, s, 選項 id)
import { allHold, applySets, initial, startOf, wires } from './model.mjs';

const nodeAt = (story, id) => story.doc.nodes.find((n) => n.id === id), LOG = 400;
/** 事件、條件、跳轉自己走完，停在下一個要給人看的地方 */
function settle(story, s) {
  const w = wires(story.doc), vars = story.vars || []; let { at, state } = s, { scene, from } = s;
  for (let i = 0; i < 500; i++) {
    const n = nodeAt(story, at); if (!n) return { ...s, at: null, from, state, scene };
    if (n.type === 'talk' && (n.data.lines || []).some((l) => l.text?.trim())) { const d = n.data; scene = { bg: d.bg?.length ? d.bg : d.place && d.place !== scene.place ? null : scene.bg, place: d.place || scene.place, music: d.music || scene.music, cast: scene.cast, flash: !!d.flash }; return { ...s, at, from, state, scene, line: s.line || 0 }; }
    if (n.type === 'pick' || n.type === 'end') return { ...s, at, from, state, scene, line: 0 };
    let port = 'out'; if (n.type === 'if') port = allHold(n.data.rules, state, vars, n.data.any) ? 'yes' : 'no'; if (n.type === 'do') { state = applySets(n.data.sets, state, vars); if (n.data.out?.length) scene = { ...scene, cast: scene.cast.filter((c) => !n.data.out.includes(c)) }; }
    from = at; at = w.get(n.id)?.get(port) || null; if (!at) return { ...s, at: null, from, state, scene };
  }
  return { ...s, at: null, from, state, scene, loop: true };
}
export function begin(story, at = null) { const first = at || startOf(story.doc)?.id || story.doc.nodes[0]?.id || null; return enter(story, settle(story, { at: first, from: null, line: 0, state: initial(story.vars), scene: { bg: null, place: '', music: '', cast: [] }, log: [], picks: [] })); }
/** 說話的人站上台；最多三個，最久沒開口的先離開 */
function enter(story, s) {
  const n = nodeAt(story, s.at); if (n?.type !== 'talk') return s; const lines = n.data.lines.filter((l) => l.text?.trim()), l = lines[Math.min(s.line, lines.length - 1)]; if (!l) return s;
  const cast = l.who ? [...s.scene.cast.filter((c) => c !== l.who), l.who].slice(-3) : s.scene.cast, stage = s.scene.cast.includes(l.who) || !l.who ? s.scene.cast : cast.length === s.scene.cast.length + 1 ? [...s.scene.cast, l.who] : [...s.scene.cast.slice(1), l.who];
  return { ...s, scene: { ...s.scene, cast: stage, faces: { ...s.scene.faces, ...(l.who ? { [l.who]: l.face || '' } : {}) } }, log: [...s.log, { who: l.who, text: fill(l.text, s.state, story.vars) }].slice(-LOG) };
}
/** 台詞裡的 {變數名稱} 換成現在的值 */
export const fill = (text, state, vars = []) => String(text || '').replace(/\{([^{}]{1,24})\}/g, (m, name) => { const v = vars.find((x) => x.name === name.trim()); return v ? (v.type === 'flag' ? (state[v.id] ? '是' : '否') : state[v.id]) : m; });
export function look(story, s) {
  const n = s.at && nodeAt(story, s.at); if (!n) return { kind: 'stuck', node: s.from, loop: !!s.loop }; if (n.type === 'end') return { kind: 'end', node: n.id, ...n.data };
  if (n.type === 'pick') return { kind: 'pick', node: n.id, ask: fill(n.data.ask, s.state, story.vars), options: (n.data.options || []).map((o) => ({ ...o, text: fill(o.text, s.state, story.vars), ok: allHold(o.if, s.state, story.vars || []) })) };
  const lines = n.data.lines.filter((l) => l.text?.trim()), l = lines[Math.min(s.line, lines.length - 1)]; return { kind: 'line', node: n.id, id: l.id, who: l.who, face: l.face, text: fill(l.text, s.state, story.vars), first: s.line === 0, save: !!n.data.save && s.line === 0, last: s.line >= lines.length - 1 };
}
const follow = (story, s, port, more = {}) => enter(story, settle(story, { ...s, ...more, from: s.at, at: wires(story.doc).get(s.at)?.get(port) || null, line: 0 }));
export function next(story, s) { const v = look(story, s); if (v.kind !== 'line') return s; return v.last ? follow(story, s, 'out') : enter(story, { ...s, line: s.line + 1 }); }
export function choose(story, s, optionId) { const n = nodeAt(story, s.at), o = n?.type === 'pick' && n.data.options.find((x) => x.id === optionId); if (!o || !allHold(o.if, s.state, story.vars || [])) return s; return follow(story, s, o.id, { state: applySets(o.set, s.state, story.vars || []), picks: [...s.picks, { node: n.id, option: o.id }], log: [...s.log, { pick: true, text: fill(o.text, s.state, story.vars) }].slice(-LOG) }); }
/** 照一條路線自動走（測試、從編輯器看某個結局用） */
export function replay(story, picks) { let s = begin(story); for (let i = 0, k = 0; i < 5000; i++) { const v = look(story, s); if (v.kind === 'line') s = next(story, s); else if (v.kind === 'pick' && picks[k]) s = choose(story, s, picks[k++].option); else break; } return s; }
