// 紀念冊：一面牆的日子，點進去一頁一頁看。大大的數字、一張照片，其他都放在下面。
import { html, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate } from '../../core/time.mjs';
import { Btn, EditText, Empty, Icon, IconBtn, Page, Img, cx, lightbox, loadCSS, menu, toast } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Gone } from '../home/life/kit.mjs';
import { lunarLine } from '../countdown/days.mjs';
import { ahead, allDays, dayOf, faceOf, nextOf, sayFace, setShot, typeOf, yearSlots } from './data.mjs';
import { REMIND, editDay, photoMenu } from './edit.mjs';
import { Face } from './face.mjs';
import { shareDay } from './share.mjs';
import { STYLES } from './paint.mjs';

loadCSS(new URL('../home/life/life.css', import.meta.url).href);
export default function Keepsake({ path = [], query = {} }) { return path[0] ? html`<${One} id=${path[0]} />` : html`<${Wall} query=${query} />`; }

function Wall({ query }) {
  const pane = usePane(), list = allDays(), add = async (more, replace) => { const a = await editDay(null, more); if (a?.id) pane.go('#/keepsake/' + a.id, { replace }); return a; }; usePlace({ title: '紀念冊', text: list.slice(0, 8).map((a) => sayFace(faceOf(a))).join('；') });
  useEffect(() => { if (!query.add) return undefined; let on = true; add(query.photo ? { photo: [{ blobId: query.photo }] } : {}, true).then((x) => { if (on && !x?.id) pane.go('#/keepsake', { replace: true }); }); return () => { on = false; }; }, [query.add]);
  return html`<${Page} wide title="紀念冊" actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => add()}>加一個日子</${Btn}>`}>${!list.length ? html`<${Empty} art=${html`<${Chizu} state="happy" size=${116} label="" />`} title="放第一個日子" text="在一起的那天、毛孩來家裡的那天、家人的生日。" action=${html`<${Btn} kind="primary" size="l" icon="heart" onClick=${() => add()}>加一個日子</${Btn}>`} />` : html`<div class="ks-wall">${list.map((a, i) => { const n = nextOf(a), f = faceOf(a); return html`<a key=${a.id} class=${cx(i === 0 && 'is-big')} href=${'#/keepsake/' + a.id}><${Face} a=${a} /><b>${a.title}</b><small class=${n.days <= 7 ? 'is-soon' : ''}>${f.today ? f.next : n.days <= 60 ? f.next || `再 ${n.days} 天` : fmtDate(n.target)}</small></a>`; })}</div>`}</${Page}>`;
}

function One({ id }) {
  const pane = usePane(), a = dayOf(id), list = allDays(), i = list.findIndex((x) => x.id === id), deck = useRef(), quiet = useRef(0), narrow = pane.size === 'narrow'; usePlace({ title: a?.title || '紀念冊', ids: a && !a.person ? [a.id] : [], text: a ? sayFace(faceOf(a)) : '' });
  const to = (k) => { const x = list[(k + list.length) % list.length]; if (x) pane.go('#/keepsake/' + x.id, { replace: true }); };
  // 手機上左右滑換一頁；換頁由網址決定，所以滑完才改網址，免得兩邊互相拉
  useEffect(() => { const el = deck.current; if (!el || i < 0) return; const x = el.children[i]?.offsetLeft - el.children[0].offsetLeft; if (Math.abs(el.scrollLeft - x) > 4) { quiet.current = Date.now() + 500; el.scrollTo({ left: x, behavior: 'instant' }); } }, [id, narrow, pane.width]);
  const slide = useRef(); const onScroll = () => { if (Date.now() < quiet.current) return; clearTimeout(slide.current); slide.current = setTimeout(() => { const el = deck.current; if (!el) return; const k = Math.round(el.scrollLeft / el.clientWidth); if (list[k] && list[k].id !== id) pane.go('#/keepsake/' + list[k].id, { replace: true }); }, 140); };
  if (!a) return html`<${Gone} what="這一天" home="#/keepsake" />`;
  const own = !a.person, edit = () => (own ? editDay(a) : editDay(null, { type: 'birthday', title: a.title, date: a.date || a.next.date, count: 'next', lunar: a.lunar, personId: a.person, photo: a.photo, style: a.style, color: 'cheese', remind: [] }).then((x) => x?.id && pane.go('#/keepsake/' + x.id, { replace: true })));
  const more = () => (own ? [{ label: '修改', icon: 'pencil', run: edit }, { label: a.pinned ? '不固定在最前面' : '固定在最前面', icon: 'pin', run: () => store.update(a.id, { pinned: !a.pinned }, { label: a.pinned ? '取消固定' : '固定' }) }, { label: '換樣子', icon: 'palette', sub: STYLES.map((s) => ({ label: s.label, checked: a.style === s.v, run: () => store.update(a.id, { style: s.v }, { label: '換樣子' }) })) }, { label: '做成圖片', icon: 'image-down', run: () => shareDay(a) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { store.remove([a.id], { label: `刪除「${a.title}」` }); toast('移到垃圾桶', { undo: true }); pane.go('#/keepsake', { replace: true }); } }] : [{ label: '看聯絡人', icon: 'user', run: () => pane.go('#/contacts/' + a.person) }, { label: '做成圖片', icon: 'image-down', run: () => shareDay(a) }]);
  return html`<${Page} back=${() => pane.go('#/keepsake')} title=${a.title} more=${more} actions=${html`<${IconBtn} n=${own ? 'pencil' : 'image-plus'} label=${own ? '修改' : '放照片、換樣子'} onClick=${edit} />`} class="ks-page"><div class="ks-one">
    <div class="ks-deck-w">${narrow ? html`<div class="ks-deck" ref=${deck} onScroll=${onScroll}>${list.map((x, k) => html`<div key=${x.id}><${Face} a=${x} idle=${Math.abs(k - i) > 1} /></div>`)}</div>` : html`<${Face} key=${a.id} a=${a} />`}${list.length > 1 && html`<nav class="ks-nav" aria-label="換一天"><${IconBtn} n="chevron-left" label="前一個" onClick=${() => to(i - 1)} /><span>${i + 1} / ${list.length}</span><${IconBtn} n="chevron-right" label="後一個" onClick=${() => to(i + 1)} /></nav>`}</div>
    <${Below} key=${a.id} a=${a} own=${own} edit=${edit} /></div></${Page}>`;
}
function Below({ a, own, edit }) {
  const list = ahead(a), slots = own ? yearSlots(a) : [], shots = slots.filter((s) => s.shot), put = (year) => (e) => { const s = slots.find((x) => x.year === year)?.shot, pick = (id) => { setShot(a, year, id); toast(`放上 ${year} 年的`, { undo: true }); }; if (!s) return photoMenu(e.currentTarget, pick); menu(e.currentTarget, [{ label: '看大圖', icon: 'eye', run: () => lightbox(shots.map((x) => ({ blobId: x.shot.blobId, caption: `${x.year} 年` })), shots.findIndex((x) => x.year === year)) }, { label: '換一張', icon: 'image', run: () => photoMenu(e.target, pick, () => setShot(a, year, null)) }]); };
  return html`<div class="ks-below">${own && html`<${EditText} tag="p" class="ks-note" multiline value=${a.note} placeholder="寫一句想記得的話" onSave=${(note) => store.update(a.id, { note }, { label: '寫一句話' })} />`}
    ${list.length > 0 && html`<section><h2>接下來</h2><ul class="ks-next">${list.map((m) => html`<li key=${m.name}><b>${m.name}</b><span>${fmtDate(m.date)}</span><em>${m.left ? `${m.left.toLocaleString('en-US')} 天後` : '今天'}</em></li>`)}</ul></section>`}
    ${slots.length > 0 && html`<section><h2>每年一張</h2><div class="ks-years">${slots.map((s) => html`<button type="button" key=${s.year} class=${s.shot ? '' : 'is-empty'} aria-label=${s.shot ? `${s.year} 年的照片` : `放一張 ${s.year} 年的照片`} onClick=${put(s.year)}><span>${s.shot ? html`<${Img} id=${s.shot.blobId} />` : html`<${Icon} n="plus" />`}</span><b>${s.year}</b><small>${s.n ? (typeOf(a).v === 'birthday' ? `${s.n} 歲` : `第 ${s.n + 1} 年`) : '那一年'}</small></button>`)}</div></section>`}
    <dl class="lf-kv ks-kv">${a.date && html`<dt>那一天</dt><dd>${fmtDate(a.date)}<small>${lunarLine(a.date)}</small></dd>`}<dt>提醒</dt><dd>${own ? html`<button type="button" onClick=${edit}>${a.personId && a.type === 'birthday' ? '由聯絡人提醒' : REMIND.filter((r) => (a.remind || []).includes(r.v)).map((r) => r.label).join('、') || '不提醒'}</button>` : html`<a href="#/contacts/settings">由聯絡人提醒</a>`}</dd></dl>${!own && html`<${Btn} block icon="image-plus" onClick=${edit}>放照片、換樣子</${Btn}>`}</div>`;
}
