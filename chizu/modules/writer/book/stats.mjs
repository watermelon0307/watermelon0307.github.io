// 統計：寫了多少、哪幾天在寫、哪個詞用得最多。數字都從內文算出來，沒有就不顯示。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Skeleton, sheet } from '../../../core/ui.mjs';
import { BarChart } from '../../../charts/index.mjs';
import { STATUS, chaptersOf, lastDays, partName, peopleOf, placesOf, unitOf, urlOf, wordsOf, statusOf } from '../data.mjs';
import { fmtCount } from '../count.mjs';
import { parasOf, topWords, repeats } from '../check.mjs';
import { lengthOf, shotTime } from '../script/format.mjs';
import { sayLength } from '../script/time.mjs';
import { rowsFor } from './checks.mjs';

const near = (paras, w) => paras.filter((p) => p.text.includes(w)).map((p) => { const i = p.text.indexOf(w), a = Math.max(0, i - 12); return { ...p, quote: (a ? '…' : '') + p.text.slice(a, i + 26) + (p.text.length > i + 26 ? '…' : '') }; });
function Words({ book, parts, go }) {
  const [d, set] = useState(null); useEffect(() => { const t = setTimeout(() => { const paras = parasOf(rowsFor(book, parts)), names = [...peopleOf(book).flatMap((p) => [p.name, ...(p.aliases || [])]), ...placesOf(book).map((p) => p.name)]; set({ paras, top: topWords(paras, { names, max: 24 }), rep: repeats(paras, { names }) }); }, 40); return () => clearTimeout(t); }, [book.id]);
  if (!d) return html`<${Skeleton} lines=${3} />`; const where = (w) => sheet(({ close }) => html`<ul class="wr-where">${near(d.paras, w).slice(0, 80).map((p, i) => html`<li key=${i}><button type="button" onClick=${() => { close(); go(p.part, p.b); }}><small>${p.title}</small>${p.quote}</button></li>`)}</ul>`, { title: `「${w}」`, size: 'm' });
  return html`${d.top.length > 0 && html`<section><h2>常用的詞</h2><div class="wr-tw">${d.top.map((x) => html`<button type="button" key=${x.word} onClick=${() => where(x.word)}>${x.word}<small>${x.count}</small></button>`)}</div></section>`}
    ${d.rep.length > 0 && html`<section><h2>靠得很近的重複</h2><ul class="wr-where">${d.rep.slice(0, 12).map((x, i) => html`<li key=${i}><button type="button" onClick=${() => go(x.part, x.b)}><small>${x.title}・${x.type === 'head' ? `連續 ${x.count} 句用「${x.word}」開頭` : `「${x.word}」${x.count} 次`}</small>${x.quote}</button></li>`)}</ul>${d.rep.length > 12 && html`<p class="wr-quiet">還有 ${d.rep.length - 12} 處。先改這些，剩下的會再排上來。</p>`}</section>`}`;
}
export function Stats({ book, parts }) {
  const pane = usePane(), chapters = chaptersOf(book.id), kids = (id) => parts.filter((p) => p.parentId === id && p.type === 'scene'), len = (p) => p.words + wordsOf(kids(p.id)), words = wordsOf(parts), most = Math.max(1, ...chapters.map((r) => len(r.part))), days = lastDays(book, 30), wrote = days.filter((d) => d.n > 0), go = (id, at) => pane.go(urlOf(book.id, id, at ? { at } : null)), sec = book.style === 'short' ? parts.reduce((n, p) => n + shotTime(p.shots), 0) : book.form === 'script' && book.style !== 'comic' ? parts.reduce((n, p) => n + lengthOf(p.blocks), 0) : 0;
  const facts = [[fmtCount(words), '字'], book.form !== 'article' && [chapters.length, unitOf(book)], sec > 0 ? [sayLength(sec).replace('大約 ', ''), '長度'] : words > 400 && [sayLength(words / 450 * 60).replace('大約 ', ''), '讀完'], wrote.length > 0 && [`${wrote.length} 天`, '這個月有寫']].filter(Boolean), per = STATUS.map((s) => ({ ...s, n: chapters.filter((r) => statusOf(r.part).id === s.id).length })).filter((s) => s.n);
  return html`<div class="wr-sx"><dl>${facts.map(([v, l]) => html`<div key=${l}><dd>${v}</dd><dt>${l}</dt></div>`)}</dl>
    ${wrote.length > 0 && html`<section><h2>每天寫了多少</h2><${BarChart} data=${days.map((d) => ({ date: d.day, value: Math.max(0, d.n) }))} every="day" unit="字" height=${168} color="var(--accent)" /></section>`}
    ${book.form !== 'article' && chapters.length > 1 && html`<section><h2>每一${unitOf(book)}${per.length > 1 && html`<small>${per.map((s) => html`<span key=${s.id}><i class=${'wr-st is-' + s.id} />${s.name} ${s.n}</span>`)}</small>`}</h2><ul class="wr-ln is-ch">${chapters.map(({ part }) => html`<li key=${part.id}><button type="button" onClick=${() => go(part.id)}><i class=${'wr-st is-' + statusOf(part).id} /><b>${partName(book, part, parts)}</b><span class="wr-hb"><i style=${{ width: `${len(part) / most * 100}%` }} /></span><em>${fmtCount(len(part))}</em></button></li>`)}</ul></section>`}
    ${words > 0 && html`<${Words} book=${book} parts=${parts} go=${go} />`}${!words && html`<p class="wr-quiet">寫一點之後，這裡會有數字。</p>`}</div>`;
}
