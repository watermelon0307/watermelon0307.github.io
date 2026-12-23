// 芝芝改內容之前的差異預覽：一段一段看原本與改成什麼，各自決定用哪個；沒有按「套用」就什麼都不會變。
//   await reviewEdit({ title, before, after }) → 區塊陣列，或 null（不改）　　await reviewText({ title, before, after }) → 字串或 null
import { html, useMemo, useState } from '../core/lib.mjs';
import { cx, loadCSS } from '../core/ui/hooks.mjs';
import { Btn, Icon } from '../core/ui/base.mjs';
import { sheet, toast } from '../core/ui/overlay.mjs';
import { diffLines } from '../text/diff.mjs';
import { blockName } from './registry.mjs';
import { inlineText, RICH_TYPES } from '../fmt/blocks.mjs';
import { BlockView } from './view.mjs';
import { hunksOf, mergeHunks, countOf, textRows } from './review-merge.mjs';

loadCSS(new URL('./blocks.css', import.meta.url).href);
export const reviewEdit = (o) => open({ ...o, before: o.before || [], after: o.after || [] });
export const reviewText = async (o) => { const got = await open({ ...o, before: String(o.before ?? '') ? textRows(o.before) : [], after: textRows(o.after), plain: true }); return got && got.map((b) => b.content).join('\n'); };

async function open({ title = '要改成這樣嗎', before, after, plain, ok }) {
  const hunks = hunksOf(before, after);
  if (!countOf(hunks)) { toast('和原本一樣，沒有要改的'); return null; }
  const [name, ...rest] = String(title).split('：');
  return (await sheet(({ close }) => html`<${Review} ...${{ hunks, before, plain, ok, close }} />`, { title: name, sub: rest.join('：') || undefined, size: 'l', cls: 'is-review' }).done) || null;
}

const RAW = new Set(['code', 'terminal', 'json', 'math', 'calc', 'mindmap', 'diagram', 'raw']);
const markOf = (b) => ({ bullet: '•', numbered: '1.', checkbox: b.checked ? '☑' : '☐', toggle: '▸' }[b.type] || '');
const Text = ({ b, plain, children }) => html`<p class=${cx('eb-rv-p', !plain && b.type === 'heading' && 'is-h', !plain && b.type === 'quote' && 'is-q')} style=${b.indent ? { '--in': b.indent } : undefined}>${!plain && markOf(b) && html`<i aria-hidden="true">${markOf(b)}</i>`}<span>${children}</span></p>`;
const said = (b, plain) => (plain ? b.content : inlineText(b.content || '')) || '（空白的一行）';
// 整塊新增或刪除
function Whole({ b, plain }) { return plain || RICH_TYPES.has(b.type) ? html`<${Text} b=${b} plain=${plain}>${said(b, plain)}</${Text}>` : html`<${BlockView} blocks=${[b]} compact />`; }
const Words = ({ words, side }) => words.filter((w) => w.op === 'same' || w.op === side).map((w, i) => (w.op === 'same' ? w.text : side === 'add' ? html`<ins key=${i}>${w.text}</ins>` : html`<del key=${i}>${w.text}</del>`));
function Side({ row, side, plain }) {
  const b = side === 'add' ? row.b : row.a;
  if (!b) return null;
  if (row.op === 'add' || row.op === 'del') return html`<${Whole} b=${b} plain=${plain} />`;
  if (RAW.has(b.type) && row.a.type === row.b.type) return html`<pre class="eb-rv-c">${diffLines(row.a.content || '', row.b.content || '').filter((l) => l.op === 'same' || l.op === side).map((l, i) => html`<span key=${i} class=${l.op === 'same' ? '' : 'is-' + l.op}>${l.text || '\u200b'}</span>`)}</pre>`;
  if ((plain || (RICH_TYPES.has(row.a.type) && RICH_TYPES.has(row.b.type))) && row.words?.length) return html`<${Text} b=${b} plain=${plain}><${Words} words=${row.words} side=${side} /></${Text}>`;
  return html`<${Whole} b=${b} plain=${plain} />`;
}
const FIELD = { type: '', level: '', checked: '勾選', indent: '縮排', color: '文字顏色', bg: '底色', align: '對齊', due: '期限', tone: '提示樣式', icon: '圖示', caption: '說明', title: '標題', w: '寬度', h: '高度', lang: '語言' };
function noteOf(h) {
  const r = h.rows[0]; if (h.rows.length > 1 || !r.a || !r.b) return '';
  const out = [], from = blockName(r.a), to = blockName(r.b); if (from !== to) out.push(`${from}改成${to}`);
  const names = [...new Set((r.fields || []).map((f) => FIELD[f]).filter(Boolean))]; if (names.length && !(r.words || []).some((w) => w.op !== 'same')) out.push('改了' + names.join('、'));
  if (r.op === 'move' || r.moved) out.push('換了位置');
  return out.join('，');
}

function Change({ h, old, set, plain }) {
  const del = h.rows.filter((r) => r.a), add = h.rows.filter((r) => r.b), note = noteOf(h), words = h.rows.some((r) => (r.words || []).some((w) => w.op !== 'same')) || !h.rows.every((r) => r.a && r.b) || h.rows.some((r) => !RICH_TYPES.has((r.a || r.b).type));
  const pick = (v, label) => html`<button type="button" role="radio" aria-checked=${old === v} class=${old === v ? 'is-on' : ''} onClick=${() => set(v)}>${label}</button>`;
  return html`<section class=${cx('eb-rv-h', old && 'is-old')} aria-label=${`第 ${h.n + 1} 處修改`}>
    <div class="eb-rv-2">${words && del.length > 0 && html`<div class="eb-rv-a"><small>${add.length ? '原本' : '刪掉'}</small>${del.map((r, i) => html`<${Side} key=${i} row=${r} side="del" plain=${plain} />`)}</div>`}
      ${words ? add.length > 0 && html`<div class="eb-rv-b"><small>${del.length ? '改成' : '加上'}</small>${add.map((r, i) => html`<${Side} key=${i} row=${r} side="add" plain=${plain} />`)}</div>` : html`<div class="eb-rv-n"><${Whole} b=${add[0].b} plain=${plain} /></div>`}</div>
    <footer>${note && html`<small>${note}</small>`}<div role="radiogroup" aria-label="要用哪一個">${pick(true, add.length ? '保留原本' : '留著')}${pick(false, add.length ? '用這個' : '刪掉')}</div></footer></section>`;
}
// 沒改到的段落只留前後各一段，中間收起來
function Calm({ rows, plain, first, last }) {
  const [open, set] = useState(false), line = (r) => html`<div class="eb-rv-s" key=${r.id}><${Whole} b=${r.a || r.b} plain=${plain} /></div>`, a = first ? 0 : 1, z = last ? 0 : 1;
  if (open || rows.length <= a + z + 1) return rows.map(line);
  return html`${rows.slice(0, a).map(line)}<button type="button" class="eb-rv-m" onClick=${() => set(true)}><${Icon} n="unfold-vertical" />${rows.length - a - z} 段沒有改</button>${rows.slice(rows.length - z).map(line)}`;
}
function Review({ hunks, before, plain, ok = '套用', close }) {
  const [keep, setKeep] = useState(() => new Set()), n = useMemo(() => countOf(hunks), [hunks]), used = n - keep.size, all = (on) => setKeep(new Set(on ? [] : hunks.filter((h) => h.kind === 'change').map((h) => h.n)));
  const set = (k, old) => setKeep((s) => { const next = new Set(s); if (old) next.add(k); else next.delete(k); return next; });
  return html`<div class="eb-rv">${n > 1 && html`<header><span>${n} 處修改</span><button type="button" class="eb-link" disabled=${!used} onClick=${() => all(false)}>全部保留原本</button><button type="button" class="eb-link" disabled=${used === n} onClick=${() => all(true)}>全部用新的</button></header>`}
    <div class="eb-rv-l">${hunks.map((h, i) => (h.kind === 'same' ? html`<${Calm} key=${'s' + i} rows=${h.rows} plain=${plain} first=${i === 0} last=${i === hunks.length - 1} />` : html`<${Change} key=${h.n} h=${h} old=${keep.has(h.n)} set=${(v) => set(h.n, v)} plain=${plain} />`))}</div>
    <footer class="eb-rv-f"><${Btn} onClick=${() => close(null)}>不改了</${Btn}><${Btn} kind="primary" disabled=${!used} onClick=${() => close(mergeHunks(hunks, keep, before))}>${used === n ? ok : `${ok} ${used} 處`}</${Btn}></footer></div>`;
}
