// 走進一場展。上面只留離開、現在在哪一區、布展、分享。
import { html, useCallback, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { useBare, usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, loadCSS, menu, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Gone, Lazy } from '../home/life/kit.mjs';
import { measured } from './shape.mjs';
import { change, showOf } from './data.mjs';
import { HALLS, roomVars } from './halls.mjs';

for (const f of ['./halls.css', '../album/style.css', '../collection/style.css']) loadCSS(new URL(f, import.meta.url).href);
/** 展場本身；布展的預覽也用它，那時候不吃方向鍵 */
export function Room({ show, ...p }) { return html`<div class=${`gy-room is-${show.hall.v} is-${show.light}`} style=${roomVars(show.ex)}>${useMemo(() => html`<${Lazy} key=${show.hall.v} load=${show.hall.load} show=${show} ...${p} />`, [show])}</div>`; }
export default function Visit({ id }) {
  const pane = usePane(), ex = store.get(id), recs = store.all('record'), media = store.all('media'), show = useMemo(() => (ex?.kind === 'exhibition' && !ex.deletedAt ? showOf(ex) : null), [ex, recs, media, measured.value]), api = useRef(null), bar = useRef(), was = useRef(''), [sec, setSec] = useState(''); useBare(true);
  usePlace({ title: show?.title || '展覽', ids: show ? [id] : [], text: show ? `正在看展「${show.title}」，${show.works.length} 件：${show.works.slice(0, 12).map((w) => w.title).filter(Boolean).join('、')}` : '' });
  const onAt = useCallback((s) => { bar.current?.style.setProperty('--p', s.p); if (s.sec !== was.current) { was.current = s.sec; setSec(s.sec); } }, []), look = useCallback(async (w) => (await import('./look.mjs')).openLook(show, w), [show]); if (!show) return html`<${Gone} what="這場展" home="#/gallery" />`;
  const hang = () => pane.go(`#/gallery/${id}/hang`), share = async () => (await import('./share.mjs')).shareShow(show), now = show.sections.find((s) => s.id === sec), named = show.sections.filter((s) => s.title);
  const more = (e) => menu(e.currentTarget, [{ label: '換一種展場', icon: 'frame', sub: HALLS.map((h) => ({ label: h.label, checked: h.v === show.hall.v, run: () => change(id, { venue: h.v, wall: '', light: '' }, '換展場') })) }, { label: '拿給別人看', icon: 'share', run: share }, '-', { label: '拆展', icon: 'trash-2', danger: true, run: () => { store.remove([id], { label: `拆掉「${ex.title}」` }); toast('拆掉了，作品都還在原本的地方', { undo: true }); pane.go('#/gallery', { replace: true }); } }]);
  return html`<div class="gy-visit" style=${roomVars(ex)}><${Room} show=${show} look=${look} api=${api} onAt=${onAt} ends=${{ again: () => api.current?.start(), hang }} />
    <header class=${`gy-top is-${show.hall.v}`}><${IconBtn} n="x" label="離開展場" onClick=${pane.back} />${named.length > 1 ? html`<button type="button" class="gy-now" onClick=${(e) => menu(e.currentTarget, [{ label: '入口', checked: !sec, run: () => api.current?.start() }, ...named.map((s) => ({ label: s.title, checked: s.id === sec, run: () => api.current?.to(s.id) }))])}><span>${now?.title || (sec === 'end' ? '出口' : show.title)}</span><${Icon} n="chevron-down" /></button>` : html`<span class="gy-now"><span>${sec ? show.title : ''}</span></span>`}<${IconBtn} n="hammer" label="布展" onClick=${hang} /><${IconBtn} n="share" label="拿給別人看" onClick=${share} /><${IconBtn} n="dots-three" label="更多" onClick=${more} /></header>
    ${!show.works.length && html`<div class="gy-bare"><p>牆上還沒有東西</p><${Btn} kind="primary" icon="hammer" onClick=${hang}>去掛作品</${Btn}></div>`}<i class="gy-bar" ref=${bar} /></div>`;
}
