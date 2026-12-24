// 展覽館大廳：一面貼滿海報的牆，點一張就走進去。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { link, usePane } from '../../core/router.mjs';
import { Btn, Empty, Icon, Page, cx, loadCSS, menu, toast, usePress } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Lazy } from '../home/life/kit.mjs';
import { attempt } from '../home/life/kit.mjs';
import { countOf, hang as hangUp, museums, showOf, shows, sources, workOf } from './data.mjs';
import { Piece } from './piece.mjs';
import { Poster } from './poster.mjs';

loadCSS(new URL('../album/style.css', import.meta.url).href); loadCSS(new URL('../collection/style.css', import.meta.url).href);
const page = (f, k = 'default') => () => f().then((m) => m[k]), start = page(() => import('./start.mjs')), visit = page(() => import('./visit.mjs')), hang = page(() => import('./hang.mjs'));
export default function Gallery({ path = [], query = {} }) { const [a, b] = path; return a === 'new' ? html`<${Lazy} key=${JSON.stringify(query)} load=${start} query=${query} />` : a && b === 'hang' ? html`<${Lazy} key=${a} load=${hang} id=${a} />` : a ? html`<${Lazy} key=${a} load=${visit} id=${a} />` : html`<${Lobby} />`; }
const faces = (s) => (s.sections ? s.sections.flatMap((x) => x.list.slice(0, 2)) : s.list).slice(0, 3).map((v) => workOf({ id: v.id, ref: v.id })).filter(Boolean);
export const SourceRow = ({ s, on, ...rest }) => html`<${rest.href ? 'a' : 'button'} class=${cx('gy-src', on && 'is-on')} type=${rest.href ? null : 'button'} aria-pressed=${rest.href ? null : !!on} ...${rest}><span>${faces(s).map((w) => html`<i key=${w.id} style=${{ '--k': Math.min(1, w.ratio) }}><${Piece} w=${w} small /></i>`)}</span><b>${s.title}</b><small>${countOf(s)} ${s.unit || '件'}</small></${rest.href ? 'a' : 'button'}>`;

/** 一座館：有東西就一按掛好，還沒有就說先去哪裡放 */
function Museum({ m }) {
  const pane = usePane(); if (!m.n) return html`<a class="gy-src is-none" href=${m.go}><span><${Icon} n=${m.icon} /></span><b>${m.title}<small>${m.none}</small></b><${Icon} n="chevron-right" /></a>`;
  return html`<${SourceRow} s=${m.src} onClick=${() => attempt(() => { const ex = hangUp(m.src); pane.go('#/gallery/' + ex.id); return ex; }, '掛好了，只有你看得到', { undo: true })} />`;
}
const Card = ({ ex }) => { const press = usePress((e) => menu(e, [{ label: '布展', icon: 'hammer', run: () => import('../../core/router.mjs').then((m) => m.go(`#/gallery/${ex.id}/hang`)) }, { label: '複製一場', icon: 'copy', run: () => { const { id: _, createdAt, updatedAt, ...d } = store.peek(ex.id); store.create('exhibition', { ...d, title: ex.title + '（複製）' }, { label: '複製展覽' }); toast('複製好了', { undo: true }); } }, '-', { label: '拆展', icon: 'trash-2', danger: true, run: () => { store.remove([ex.id], { label: `拆掉「${ex.title}」` }); toast('拆掉了，作品都還在原本的地方', { undo: true }); } }])), show = showOf(ex); return html`<a class="gy-card" href=${'#/gallery/' + ex.id} aria-label=${`${show.title}，${show.works.length} 件`} ...${press}><${Poster} show=${show} /></a>`; };
function Lobby() {
  const pane = usePane(), list = shows(), halls = museums().filter((m) => !list.some((x) => x.source === m.id)), more = sources().filter((s) => !s.id.startsWith('my:') && !list.some((x) => x.source === s.id)).slice(0, list.length ? 6 : 8); usePlace({ title: '展覽館', text: `有 ${list.length} 場展：${list.slice(0, 6).map((x) => x.title).join('、')}` });
  return html`<${Page} wide title="展覽館" actions=${html`<${Btn} kind="primary" icon="plus" href="#/gallery/new">策一場展</${Btn}>`}>${list.length ? html`<div class=${cx('gy-lobby', list.length < 3 && 'is-few')}>${list.map((ex) => html`<${Card} key=${ex.id} ex=${ex} />`)}</div><p class="gy-lock"><${Icon} n="lock" />都只有你看得到。要給別人看，再匯出成檔案。</p>` : html`<${Empty} art=${html`<${Chizu} state="photo" size=${116} label="" />`} title="把喜歡的東西掛起來" text=${more.length || halls.some((m) => m.n) ? '挑一份材料，自動幫你分區、排好大小，馬上可以走進去看。' : '先在收藏館或相冊放幾件東西，就能辦第一場展。'} action=${more.length || halls.some((m) => m.n) ? null : html`<${Btn} size="l" icon="library-big" href="#/collection">去收藏館</${Btn}>`} />`}
    ${halls.length > 0 && html`<section class="gy-more"><h2>開一座自己的館<small>按一下就掛好</small></h2><div class="gy-srcs">${halls.map((m) => html`<${Museum} key=${m.id} m=${m} />`)}</div></section>`}
    ${more.length > 0 && html`<section class="gy-more"><h2>可以拿來展的</h2><div class="gy-srcs">${more.map((s) => html`<${SourceRow} key=${s.id} s=${s} href=${link('gallery', ['new'], { src: s.id })} />`)}</div></section>`}</${Page}>`;
}
