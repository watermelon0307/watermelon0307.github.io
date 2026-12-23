// 簡報清單。每張卡片就是封面，點了直接打開編輯；要上台時從選單播放。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Icon, Search, Empty, menu, prompt, usePress, useMore, toast, pickFiles, cx, loadCSS } from '../../core/ui.mjs';
import { removeObject } from '../../core/ui/object.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { go, usePane } from '../../core/router.mjs';
import { allDecks, createDeck } from './deck.mjs';
import { deckText, copySlide, ratioOf } from './model.mjs';
import { Thumb } from './page.mjs';
import { list as templates } from './templates.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const copyDeck = (o) => { const c = createDeck({ title: titleOf(o) + '（副本）', slides: o.slides.map(copySlide), ratio: o.ratio, look: o.look, trans: o.trans, foot: o.foot, no: o.no, auto: o.auto }, { label: '複製簡報' }); toast('已複製一份', { undo: true }); return c; };
export async function importFile() {
  const [f] = await pickFiles({ accept: '.pptx,.md,.markdown,.txt,.docx' }); if (!f) return null;
  const { openFile } = await import('./import.mjs'); return openFile(f);
}
export const Cover = ({ o, w }) => { const tall = ratioOf(o.ratio).h > ratioOf(o.ratio).w; return html`<span class=${cx('sl-frame', tall && 'is-tall')}><${Thumb} deck=${o} i=${0} w=${w} /></span>`; };
export const playDeck = (id, at) => { document.documentElement.requestFullscreen?.().catch(() => {}); go(`#/slides/${id}/play${at ? '?at=' + at : ''}`); };

function Item({ o }) {
  const pane = usePane(), to = routeOf(o), more = (e) => menu(e, [
    { label: '播放', icon: 'play', run: () => playDeck(o.id) }, { label: o.pinned ? '取消釘選' : '釘在前面', icon: 'push-pin', run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選' }) },
    { label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名字', value: o.title }); if (t != null) store.update(o.id, { title: t.trim() }, { label: '改簡報名稱' }); } },
    { label: '複製一份', icon: 'copy', run: () => copyDeck(o) }, { label: '匯出', icon: 'download', run: () => import('./export.mjs').then((m) => m.exportSheet(o.id)) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => removeObject(o) }
  ]), press = usePress(more, (e) => { e.preventDefault(); pane.go(to, e.metaKey || e.ctrlKey ? { tab: true } : undefined); });
  return html`<article class="sl-item"><a href=${to} ...${press} aria-label=${titleOf(o)}><${Cover} o=${o} /></a><footer><div><b title=${titleOf(o)}>${o.pinned && html`<${Icon} n="push-pin" size=${14} title="釘選" />`}${titleOf(o)}</b><small>${o.count || o.slides.length} 張・${fmtAgo(o.updatedAt)}</small></div><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(o)}」的更多動作`} onClick=${(e) => more(e.currentTarget)} /></footer></article>`;
}
const made = new Map(), sampleOf = (t) => { if (!made.has(t.id)) made.set(t.id, t.make()); return made.get(t.id); };
export const TemplateGrid = ({ value, onPick }) => html`<div class="sl-tpls">${templates.map((t) => html`<button type="button" key=${t.id} class=${cx('sl-tpl', value === t.id && 'is-on')} aria-pressed=${value === undefined ? undefined : value === t.id} onClick=${() => onPick(t)}><${Cover} o=${sampleOf(t)} /><b>${t.title}</b><small>${t.desc}</small></button>`)}</div>`;

export default function SlidesList() {
  const [q, set] = useState(''), all = allDecks(), pane = usePane();
  const found = useMemo(() => { const t = q.trim().toLowerCase(); return all.filter((o) => !t || has([titleOf(o), deckText(o)], t)).sort((a, b) => !!b.pinned - !!a.pinned || b.updatedAt.localeCompare(a.updatedAt)); }, [all, q]), [n, end] = useMore(found.length, 30);
  const more = () => [{ label: '匯入檔案', icon: 'folder-input', hint: '.pptx、Markdown、文字、Word', run: importFile }, { label: '拿這台當遙控器', icon: 'device-mobile', run: () => pane.go('#/slides/remote') }];
  if (!all.length) return html`<${Page} title="簡報" wide more=${more}><div class="sl-first"><${Chizu} state="idle" size=${92} /><div><h2>想講什麼？</h2><p>貼上大綱或一則筆記，排好再改字就行。</p></div><${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/slides/new')}>新增簡報</${Btn}></div><h2 class="sl-h">從範本開始</h2><${TemplateGrid} onPick=${(t) => pane.go('#/slides/new?template=' + t.id.slice(7))} /></${Page}>`;
  return html`<${Page} title="簡報" wide more=${more} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/slides/new')}>新增簡報</${Btn}>`}>${all.length > 6 && html`<div class="sl-search"><${Search} value=${q} onInput=${set} placeholder="找標題，也會找投影片裡的字" /></div>`}${found.length ? html`<div class="sl-list">${found.slice(0, n).map((o) => html`<${Item} key=${o.id} o=${o} />`)}</div>${end}` : html`<${Empty} icon="search" title="沒有找到" text="換一個字試試" />`}</${Page}>`;
}
