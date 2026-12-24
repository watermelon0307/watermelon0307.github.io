// 劇本變分鏡：一場一場、一句一句拆開，秒數先照字數估。也可以把分支劇情拆成分鏡。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { Area, Btn, pickObject, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { castFor, create, newShot, save } from './data.mjs';
import { store } from '../../core/store.mjs';
import { readLines } from './model.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const secs = (t, min = 1.5) => Math.max(min, Math.round(([...String(t)].length / 4.5) * 2) / 2);
/** 純函式。認得：「場景一　海灘　清晨」「【海灘】」「△ 動作」「（動作）」「名字：台詞」「音效：潮聲」；其他當動作 */
export function scriptShots(text, cast = []) {
  const out = []; let scene = '', fresh = false; const push = (d) => { out.push(newShot({ scene, size: fresh ? '遠景' : d.line ? '近景' : '中景', ...d })); fresh = false; };
  for (const raw of String(text || '').split('\n')) {
    const row = raw.trim(); if (!row) continue; let m; if ((m = /^(?:第[\d一二三四五六七八九十百]+[場幕景]|場景?\s*[\d一二三四五六七八九十]+|S(?:cene)?\s*\d+|INT\.|EXT\.)[\s　.:：、-]*(.*)$/i.exec(row)) || (m = /^【([^】]+)】$/.exec(row)) || (m = /^場景[：:]\s*(.+)$/.exec(row))) { scene = m[1].trim() || row; fresh = true; continue; }
    if ((m = /^(?:音效|音樂|BGM|SE)[：:]\s*(.+)$/i.exec(row))) { if (out.length && !fresh) out[out.length - 1].sound = [out.at(-1).sound, m[1]].filter(Boolean).join('、'); else push({ sound: m[1], act: scene, sec: 2 }); continue; }
    if ((m = /^(?:△|▲|\*)\s*(.+)$/.exec(row)) || (m = /^[（(](.+)[）)]$/.exec(row))) { push({ act: m[1], sec: secs(m[1], 2) }); continue; }
    const [l] = readLines(row, cast), name = /^([^：:（(「，。！？\s]{1,10})(?:[（(]([^）)]*)[）)])?\s*[：:]\s*(.+)$/.exec(row); if (l.who) push({ who: l.who, line: l.text, act: l.face || '', sec: secs(l.text) }); else if (name) push({ who: name[1] === '旁白' ? '' : name[1], line: name[3], act: name[2] || '', sec: secs(name[3]) }); else push({ act: row, sec: secs(row, 2) });
  }
  return out;
}
export function fromStory(story) {
  const by = new Map(story.doc.nodes.map((n) => [n.id, n])), order = [...by.values()].filter((n) => n.type === 'talk').sort((a, b) => a.x - b.x || a.y - b.y), shots = []; let place = ''; if (!order.length) { toast('這份劇情還沒有台詞', { tone: 'warn' }); return null; }
  for (const n of order) for (const l of n.data.lines || []) { if (!l.text?.trim()) continue; const first = n.data.place && n.data.place !== place; if (first) place = n.data.place; shots.push(newShot({ scene: place, size: first ? '遠景' : l.who ? '近景' : '中景', who: l.who || '', line: l.who ? l.text : '', act: l.who ? l.face || '' : l.text, sound: first ? n.data.music || '' : '', sec: secs(l.text) })); }
  toast(`拆成 ${shots.length} 格`, { undo: true }); return create('shots', { title: `${story.title} 分鏡`, workId: story.workId, shots });
}
function Paste({ workId, done }) {
  const [t, set] = useState(''), list = useMemo(() => scriptShots(t, castFor({ workId })), [t]);
  const take = async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['note'], title: '從哪一則筆記' }); if (!o) return; const { blockShots } = await import('./note-in.mjs'), shots = store.peek(o.id)?.sealed ? [] : blockShots(store.peek(o.id)?.blocks, castFor({ workId })); if (shots.length) done(shots, o); else toast('這則筆記還沒有可以拆成分鏡的內容', { tone: 'warn' }); };
  return html`<div class="ju-ask"><${Area} value=${t} rows=${9} max=${420} auto placeholder=${'場景一　退潮的海灘　清晨\n△ 石板路從水裡露出來。\n沈渡：第一天上班，千萬不要遲到。\n音效：遠遠的潮聲'} aria-label="劇本" onInput=${set} />${!t.trim() && html`<${Btn} icon="notebook-pen" block onClick=${take}>從筆記拿</${Btn}>`}<${Btn} kind="primary" size="l" block disabled=${!list.length} onClick=${() => done(list)}>${list.length ? `拆成 ${list.length} 格` : '貼上劇本'}</${Btn}></div>`;
}
export const pasteScript = (workId = null) => sheet(({ close }) => html`<${Paste} workId=${workId} done=${(shots, note) => close(create('shots', { workId, shots, ...(note && { title: `${note.title || '筆記'} 分鏡`, fromNote: note.id }) }))} />`, { title: '劇本拆成分鏡', size: 'm' }).done;
export const pasteInto = (b) => sheet(({ close }) => html`<${Paste} workId=${b.workId} done=${(shots) => { const now = store.peek(b.id).shots || [], keep = now.filter((s) => s.act || s.line || s.pic || s.ink || s.thumb); save(b.id, { shots: [...keep, ...shots] }, '貼上劇本'); toast(`加了 ${shots.length} 格`, { undo: true }); close(); }} />`, { title: '貼上劇本', size: 'm' });
