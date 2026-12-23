// 手帳的入口：照網址決定要看哪一種。打開就是今天那一頁。
import { html, useState, useRef, useEffect, useMemo } from '../../core/lib.mjs';
import { Page, Seg, Btn, IconBtn, Icon, Empty, cx, useSize, toast, menu, pickDate, useFileDrop, useHotkey } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { today, addDays, isDate, fmtRelDay, toDate, WEEK } from '../../core/time.mjs';
import { PageView, W, H } from './page.mjs';
import { usePage, useWriter, PenBar, choosePhotos, addFiles } from './write.mjs';
import { pagesOn, draftOf, mainBook, books, addPage, saveTemplate, spareOf, titleOfPage, pageText } from './data.mjs';
import { placePhotos } from './photos.mjs';
import { pickLayout, pickNew } from './pick.mjs';
import { Side } from './side.mjs';
import { isShut } from './shut.mjs';

export const TABS = [{ v: '', label: '今天' }, { v: 'shelf', label: '書架' }, { v: 'month', label: '月曆' }, { v: 'look', label: '回顧' }];
export const Tabs = ({ at }) => { const pane = usePane(); return html`<${Seg} block=${pane.size === 'narrow'} value=${at} label="手帳" options=${TABS} onChange=${(v) => pane.go('#/journal' + (v && '/' + v))} />`; };
/** 用到才載入的畫面 */
const later = (load) => { let C = null; return function Later(p) { const [, up] = useState(0), [bad, setBad] = useState(false); useEffect(() => { if (!C) load().then((m) => { C = m.default; up((n) => n + 1); }, () => setBad(true)); }, []); return C ? html`<${C} ...${p} />` : bad ? html`<${Page} title="手帳"><${Empty} icon="cloud-slash" title="這一頁沒有載入成功" text="連上網路後再打開一次。" /></${Page}>` : html`<div class="cz-page"></div>`; }; };
const Shelf = later(() => import('./shelf.mjs')), Month = later(() => import('./month.mjs')), Look = later(() => import('./look.mjs')), Editor = later(() => import('./edit.mjs')), Book = later(() => import('./read.mjs')), Report = later(() => import('./report-view.mjs'));

export default function Journal({ path }) {
  const [a, b] = path; let body;
  if (a === 'shelf') body = html`<${Shelf} />`; else if (a === 'month') body = html`<${Month} ym=${b} />`; else if (a === 'look') body = html`<${Look} />`; else if (a === 'book') body = html`<${Book} key=${b} id=${b} />`; else if (a === 'report') body = html`<${Report} key=${b} year=${b} />`; else if (a === 'edit') body = html`<${Editor} key=${b} id=${b} />`;
  else if (a && !isDate(a)) { const p = store.get(a); body = p && !p.deletedAt ? html`<${Day} date=${p.date} pageId=${p.id} />` : html`<${Page} title="手帳" back><${Empty} icon="notebook" title="這一頁不在了" text="可能刪掉了，垃圾桶裡還找得到。" /></${Page}>`; }
  else body = html`<${Day} date=${a || today()} />`;
  return html`<div class="jn">${body}</div>`;
}

const dayTitle = (d) => `${+d.slice(0, 4) === +today().slice(0, 4) ? '' : +d.slice(0, 4) + ' 年 '}${+d.slice(5, 7)} 月 ${+d.slice(8)} 日`;
function Day({ date, pageId }) {
  const pane = usePane(), list = pagesOn(date), book = mainBook(), own = pageId && store.get(pageId), at = own ? Math.max(0, list.findIndex((p) => p.id === pageId)) : 0, page = own || list[at] || draftOf(date), T = today();
  const api = usePage(page), locked = !list.length && book && isShut(book), hidden = store.all('jbook').some((b) => isShut(b) && store.all('journal').some((p) => p.bookId === b.id && p.date === date));
  if (locked || (own && isShut(store.get(own.bookId)))) return html`<${Page} title=${dayTitle(date)} tabs=${html`<${Tabs} at="" />`}><${Empty} icon="lock-keyhole" title=${`「${(own ? store.get(own.bookId) : book).title}」鎖著`} text="打開鎖才看得到裡面寫的。" action=${html`<${Btn} kind="primary" onClick=${async () => (await import('./lock.mjs')).askOpen(own ? own.bookId : book.id)}>打開</${Btn}>`} /></${Page}>`;
  return html`<${DayPage} key=${page.id && list.length > 1 ? date + at : date} ...${{ pane, date, list, at, page, api, T, hidden }} />`;
}

function DayPage({ pane, date, list, at, page, api, T, hidden }) {
  const pen = useWriter(api), desk = useRef(), root = useRef(), { w: dw, h: dh } = useSize(desk), wide = pane.size === 'wide', narrow = pane.size === 'narrow', to = (d) => pane.go(d === T ? '#/journal' : '#/journal/' + d);
  // 紙盡量大，但一眼要看得到整張（寬的畫面）；手機就佔滿寬
  const w = Math.max(240, Math.floor(narrow ? dw : Math.min(dw, wide ? Math.max(380, ((dh - 76) * W) / H) : 540, 640))), spare = spareOf(page);
  usePlace({ title: `${dayTitle(date)}的手帳`, ids: page.id ? [page.id] : [], text: pageText(page) });
  useHotkey('alt+arrowleft', () => to(addDays(date, -1))); useHotkey('alt+arrowright', () => to(addDays(date, 1)));
  useFileDrop(desk, (d) => { const f = d.files.filter((x) => x.type.startsWith('image/')), r = desk.current.querySelector('.jn-sheet')?.getBoundingClientRect(); if (f.length && r) addFiles(f, api, { at: { x: ((d.clientX - r.left) * W) / r.width, y: ((d.clientY - r.top) * W) / r.width } }); });
  const decorate = () => { pen.end(); pane.go('#/journal/edit/' + (api.peek().id || date)); };
  const another = async () => { const id = await pickNew(date); if (id) { const p = addPage(date, id); pane.go('#/journal/' + p.id); } };
  const share = async (e) => { const { shareMenu } = await import('./share.mjs'); shareMenu(e.currentTarget, api.peek()); };
  const drop = () => { store.remove([page.id], { label: '刪除一頁手帳' }); toast('放進垃圾桶了', { undo: true }); if (list.length > 1) to(date); };
  const more = () => { const bs = books().filter((b) => !b.report), cur = store.get(page.bookId); return [
    { icon: 'file-plus', label: '同一天再加一頁', run: another }, { icon: 'layout-template', label: '存成我的版型', run: async () => { const { askTemplate } = await import('./share.mjs'); askTemplate(api.peek()); } },
    page.id && bs.length > 1 && { icon: 'book-open', label: '放進哪一本', sub: bs.map((b) => ({ label: b.title, checked: b.id === cur?.id, run: () => { store.update(page.id, { bookId: b.id, secret: !!b.lock }, { label: '換一本' }); toast(`放進「${b.title}」了`, { undo: true }); } })) },
    page.id && { icon: 'calendar-blank', label: '改成別天的', run: async () => { const d = await pickDate(root.current, date, { clear: false }); if (d && d !== date) { store.update(page.id, { date: d }, { label: '改日期' }); to(d); } } },
    { icon: 'sliders-horizontal', label: '手帳設定', run: () => pane.go('#/settings/journal') }, page.id && { icon: 'trash', label: '刪除這一頁', danger: true, run: drop }]; };
  const act = (n, l, run) => html`<button type="button" class="jn-act" onClick=${run}><${Icon} n=${n} size=${20} /><span>${l}</span></button>`;
  const title = html`<button type="button" class="jn-date" aria-label=${`${dayTitle(date)}，換一天`} onClick=${async (e) => { const d = await pickDate(e.currentTarget, date, { clear: false, quick: false, marks: undefined }); if (d) to(d); }}><h1>${dayTitle(date)}</h1><span>週${WEEK[toDate(date).getDay()]}${date === T ? '' : '・' + fmtRelDay(date)}</span></button>`;
  return html`<${Page} class=${cx('jn-day', pen.at && 'is-writing')} wide title=${title} tabs=${html`<${Tabs} at="" />`} more=${more} foot=${pen.at && html`<${PenBar} pen=${pen} page=${pen.page} />`}
    actions=${html`${date !== T && html`<${Btn} size="s" kind="plain" onClick=${() => to(T)}>今天</${Btn}>`}<${IconBtn} n="caret-left" label="前一天" onClick=${() => to(addDays(date, -1))} /><${IconBtn} n="caret-right" label="後一天" onClick=${() => to(addDays(date, 1))} />`}>
    <div class=${cx('jn-open', wide && 'is-wide')} ref=${root}>
      <div class="jn-desk" ref=${desk}>${dw > 0 && html`<div class="jn-paper" style=${{ width: w + 'px' }}><${PageView} page=${pen.page} w=${w} mode="view" writing=${pen.at} ...${pen.on}>${pen.field}</${PageView}></div>`}
        ${list.length > 1 && html`<nav class="jn-pager" aria-label="這一天的頁">${list.map((p, i) => html`<a key=${p.id} href=${'#/journal/' + p.id} class=${cx(i === at && 'is-on')} aria-label=${`第 ${i + 1} 頁${titleOfPage(p) ? '：' + titleOfPage(p) : ''}`}>${i + 1}</a>`)}</nav>`}
        ${spare.photos.length > 0 && html`<p class="jn-spare">這個版型放不下，還有 ${spare.photos.length} 張照片收著。<button type="button" class="cz-link" onClick=${() => api.save((p) => ({ elements: placePhotos(p, p.keep.photos), keep: { ...p.keep, photos: [] } }), { label: '貼上照片' })}>貼出來</button></p>`}
        <div class="jn-acts">${act('image-plus', '照片', () => choosePhotos(api))}${act('sticker', '裝飾', decorate)}${act('layout-template', '版型', () => { pen.end(); pickLayout(api); })}${act('share', '分享', share)}</div>
        ${hidden && html`<p class="jn-spare">這一天還有一頁，在上鎖的本子裡。</p>`}
      </div>
      <aside class="jn-side"><${Side} date=${date} page=${page} save=${api.save} pen=${pen} /></aside>
    </div></${Page}>`;
}
