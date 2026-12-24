// 整份企劃書的版本：每一章各留一份、用同一個名字，所以單獨打開一章也找得到這一版。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { snapshot, versionsOf } from '../../core/versions.mjs';
import { fmtRelDay, timeOf, ymd } from '../../core/time.mjs';
import { Btn, Empty, Icon, Skeleton, cx, loadCSS, prompt, sheet, toast, useAsync } from '../../core/ui.mjs';
import { compare, sayDiff } from '../history/words.mjs';
import { attempt } from '../home/life/kit.mjs';
import { design, designOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);                                   // 芝芝在別的頁面也會打開「整份的版本」
const WHY = '整份企劃書', GAP = 15000, NONE = [], when = (at) => `${fmtRelDay(ymd(new Date(at)))} ${timeOf(at)}`;
/** 一章標成定稿時留一版，之後怎麼改都回得來 */
export async function setChapter(id, state) { if (design.peek(id)?.state === state) return; design.save(id, { state }, { label: state === 'final' ? '標成定稿' : '改進度' }); if (state === 'final') await snapshot(id, '自己留的', { label: '定稿', force: true }); }
async function keepAll(w, label) { const list = designOf(w.id); if (!list.length) throw new Error('企劃書還沒有章節。'); for (const c of list) await snapshot(c.id, WHY, { label, force: true }); return list.length; }
export async function finishDesign(w) { store.tx('整份標成定稿', () => designOf(w.id).forEach((c) => c.state !== 'final' && design.save(c.id, { state: 'final' }))); return keepAll(w, '定稿'); }
/** 存一整份。給名字就直接存（工具用），沒給就先問 */
export async function keepDesign(w, name) {
  const t = name ?? (await prompt({ title: '整份存一版', text: '取個名字，之後比較好找。空著也可以。', placeholder: '例如：給隊友看的第一版', ok: '存起來' })); if (t === null || t === undefined || t === false) return 0; const n = await keepAll(w, String(t).trim() || '整份存的');
  if (name === undefined) toast(`${n} 章都存好了`, { action: { label: '看版本', run: () => openDesignPast(w) } }); return n;
}
/** 同一次存的章節兜回一份 → [{ at, label, chapters: [{ id, data }] }]，新的在前。已經丟掉的章節也算 */
export async function designVersions(w) {
  const home = design.ensure().id, raws = store.all('record', { trash: true, archived: true }).filter((r) => r.collectionId === home && (r.props?.work || NONE).includes(w.id)), live = designOf(w.id).map((c) => c.raw), all = [...new Map([...raws, ...live].map((r) => [r.id, r])).values()];
  const rows = (await Promise.all(all.map(async (r) => (await versionsOf(r.id)).filter((v) => v.reason === WHY).map((v) => ({ id: r.id, at: v.at, label: v.label, data: v.data }))))).flat().sort((a, b) => b.at.localeCompare(a.at)), out = [];
  for (const r of rows) { const g = out.find((x) => x.label === r.label && Date.parse(x.at) - Date.parse(r.at) < GAP); if (!g) out.push({ at: r.at, label: r.label, chapters: [r] }); else if (!g.chapters.some((c) => c.id === r.id)) g.chapters.push(r); }
  return out.map((g) => ({ ...g, chapters: g.chapters.sort((a, b) => (a.data.order || 0) - (b.data.order || 0)) }));
}
/** 和現在比：哪幾章改了、那時候還沒有哪幾章、哪幾章後來丟掉了 */
export function designDiff(w, v) {
  const now = designOf(w.id), had = new Set(v.chapters.map((c) => c.id)); return { changed: v.chapters.map((c) => { const o = store.peek(c.id), d = o && !o.deletedAt ? compare(c.data, o) : null; return { id: c.id, title: c.data.title, gone: !d, say: d ? (d.same ? '' : sayDiff(d)) : '後來刪掉了' }; }).filter((x) => x.say), added: now.filter((c) => !had.has(c.id)) };
}
export async function backToDesign(w, v) {
  await keepAll(w, '回到舊版之前');
  store.tx('企劃書回到之前的版本', () => v.chapters.forEach(({ id, data }) => { const { id: _i, kind: _k, version: _v, createdAt: _c, comments: _m, ...rest } = data, o = store.peek(id); if (!o) return store.create('record', rest); if (o.deletedAt) store.restore([id]); return store.update(id, { ...rest, deletedAt: null }); }));
}
export const openDesignPast = (w) => sheet(({ close }) => html`<${Past} w=${w} close=${close} />`, { title: '整份企劃書的版本', size: 'm' });
function Past({ w, close }) {
  const [turn, again] = useState(0), [list] = useAsync(() => designVersions(w), [w.id, turn]), [open, setOpen] = useState(null); if (!list) return html`<${Skeleton} lines=${4} />`;
  const keep = async () => { await keepDesign(w); again((n) => n + 1); }, back = async (v) => { if (await attempt(async () => { await backToDesign(w, v); return true; })) { toast(`回到「${v.label}」了`, { undo: true }); close(); } };
  // 版本的時間只記到秒：同一秒存的兩版（剛存的、和「回到舊版之前」）要連名字一起才分得開，不然會一起展開
  return html`<div class="cr-past-d"><${Btn} block icon="bookmark" onClick=${keep}>把現在這一份存一版</${Btn}>${list.length ? html`<ol>${list.map((v) => { const key = v.at + ' ' + v.label, on = open === key, d = on && designDiff(w, v); return html`<li key=${key} class=${cx(on && 'is-on')}><button type="button" aria-expanded=${on} onClick=${() => setOpen(on ? null : key)}><span><b>${v.label}</b><small>${when(v.at)}・${v.chapters.length} 章</small></span><${Icon} n="chevron-down" /></button>
    ${on && html`<div>${d.changed.length ? html`<p>後來改過的 ${d.changed.length} 章</p><ul>${d.changed.map((c) => html`<li key=${c.id}><b>${c.title}</b><span>${c.say}</span></li>`)}</ul>` : html`<p>每一章都和現在一樣</p>`}${d.added.length > 0 && html`<p class="cz-side">之後才加的 ${d.added.length} 章會留著：${d.added.map((c) => c.title).join('、')}</p>`}<${Btn} kind="primary" disabled=${!d.changed.length} onClick=${() => back(v)}>整份回到這一版</${Btn}></div>`}</li>`; })}</ol>` : html`<${Empty} small icon="clock" title="還沒有存過整份" text="每一章自己的紀錄在那一章的「更多」裡。" />`}</div>`;
}
