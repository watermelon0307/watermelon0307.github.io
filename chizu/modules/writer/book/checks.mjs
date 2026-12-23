// 一致性檢查：名字、年齡、稱謂、時間、用字。只指出來，不替人決定；說過「沒問題」的就不再提。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { settings } from '../../../core/settings.mjs';
import { Btn, Icon, Empty, Skeleton, menu, toast, loadCSS } from '../../../core/ui.mjs';
import { flat } from '../tree.mjs';
import { checkAll, replaceIn, TYPES } from '../check.mjs';
import { defaultRules } from '../tidy.mjs';
import { partName, peopleOf, placesOf, urlOf } from '../data.mjs';
import { tidyChanges, openTidy, reviewMany } from '../tidy-view.mjs';
import { toBlocks } from '../script/format.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const iconOf = (t) => TYPES.find((x) => x.id === t)?.icon || 'circle-alert';
/** 檢查要看的各部分，照書的順序。短影片把旁白當成內文 */
export const rowsFor = (book, parts) => flat(parts).filter((r) => r.part.type !== 'volume').map((r) => ({ id: r.part.id, no: r.no, title: partName(book, r.part, parts), blocks: book.style === 'short' ? toBlocks([], { style: 'short', shots: r.part.shots }) : r.part.blocks }));
export const runCheck = (book, parts) => checkAll(rowsFor(book, parts), { people: peopleOf(book), places: placesOf(book).map((p) => p.name) });
function Issue({ x, book, parts, fine, onFine }) {
  const pane = usePane(), [more, setMore] = useState(false), where = more ? x.where : x.where.slice(0, 3);
  const swap = (f) => { const got = replaceIn(parts, f.from, f.to); if (!got.length) return toast('內文已經沒有這個寫法了'); return reviewMany(got.map((g) => ({ part: parts.find((p) => p.id === g.id), blocks: g.blocks })), { title: f.label, why: '換字前' }); };
  const fixes = (e) => (x.fixes.length === 1 ? swap(x.fixes[0]) : menu(e.currentTarget, x.fixes.map((f) => ({ label: f.label, run: () => swap(f) })), { title: '整本改成' }));
  return html`<li><h3><${Icon} n=${iconOf(x.type)} />${x.text}</h3>${x.tip && html`<p>${x.tip}</p>`}<ul>${where.map((w, i) => html`<li key=${i}><button type="button" onClick=${() => pane.go(urlOf(book.id, w.part, { at: w.b }))}><small>${w.title}</small><q>${w.quote}</q></button></li>`)}</ul>
    <footer>${x.fixes?.length > 0 && !fine && html`<${Btn} size="s" onClick=${fixes}>${x.fixes.length === 1 ? x.fixes[0].label : '改成同一種'}</${Btn}>`}<${Btn} size="s" kind="plain" onClick=${onFine}>${fine ? '再提醒我' : '沒有問題'}</${Btn}>${x.where.length > 3 && html`<${Btn} size="s" kind="plain" onClick=${() => setMore(!more)}>${more ? '收起來' : `還有 ${x.where.length - 3} 處`}</${Btn}>`}</footer></li>`;
}
export function Checks({ book, parts }) {
  const [list, set] = useState(null), [old, setOld] = useState(false), fine = book.fine || [], key = parts.map((p) => p.id + p.version).join() + (book.people?.length || 0);
  // 長篇要算一下，先讓畫面出來
  useEffect(() => { const t = setTimeout(() => set({ issues: runCheck(book, parts), tidy: book.style === 'short' ? 0 : tidyChanges(parts, new Set(settings.peek('writer.tidy', [...defaultRules()]))).reduce((n, x) => n + x.count, 0) }), 30); return () => clearTimeout(t); }, [key]);
  if (!list) return html`<${Skeleton} lines=${6} />`; const { issues, tidy } = list, now = issues.filter((x) => !fine.includes(x.id)), done = issues.filter((x) => fine.includes(x.id)), mark = (id, on) => store.update(book.id, { fine: on ? [...fine, id] : fine.filter((x) => x !== id) }, { label: '檢查：沒有問題' });
  if (!now.length && !tidy && !done.length) return html`<${Empty} title="前後都對得起來" text="名字、年齡、稱謂、時間和用字都一致。" />`;
  return html`<div class="wr-ck">${tidy > 0 && html`<div class="wr-ck-t"><${Icon} n="spell-check" /><p><b>${tidy} 段標點可以整理</b><small>全形半形、引號、刪節號</small></p><${Btn} onClick=${() => openTidy(book, parts.find((p) => p.type === 'chapter'), true)}>看看</${Btn}></div>`}
    ${now.length ? html`<ul class="wr-ck-l">${now.map((x) => html`<${Issue} key=${x.id} x=${x} book=${book} parts=${parts} onFine=${() => mark(x.id, true)} />`)}</ul>` : html`<p class="wr-quiet">名字、年齡、稱謂、時間和用字都一致。</p>`}
    ${done.length > 0 && html`<${Btn} kind="plain" onClick=${() => setOld(!old)}>${old ? '收起來' : `你說沒問題的 ${done.length} 項`}</${Btn}>`}${old && html`<ul class="wr-ck-l">${done.map((x) => html`<${Issue} key=${x.id} x=${x} book=${book} parts=${parts} fine onFine=${() => mark(x.id, false)} />`)}</ul>`}</div>`;
}
