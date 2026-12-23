// 日程頁：標題、前後、檢視切換、搜尋、圖層；內容交給 views/ 裡的每一種檢視。
// 別的頁面要嵌日曆：<CalendarBody kind="month" date="2026-12-24" onDate=${fn} embed />（外層要有高度）
import { html, useEffect, useRef, useState, useMemo, Component } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { link, usePane } from '../../core/router.mjs';
import { today, isDate } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Skeleton, Note, menu, sheet, loadCSS, useSize, useLatest, inField, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { openCreate, openEvent, calendarMenu, QuickBar } from './open.mjs';
import { itemsIn, openLayers } from './layers.mjs';
import { MiniMonth, jumpMonth, landing, monthOf } from './mini.mjs';
import { DayList, Backlog, dayTitle, sayItem, unplanned } from './views/parts.mjs';
import { VIEWS, viewOf, isView, titleFor } from './views/index.mjs';
import { MonthView } from './views/month.mjs';
import { TimeView } from './views/time.mjs';

if (typeof document !== 'undefined') await loadCSS(new URL('./style.css', import.meta.url).href);   // 嵌在別的頁面時，沒有人會幫忙載入樣式

// ---------- 檢視：最常用的直接帶著，其他第一次打開才載入 ----------
const ready = new Map([['day', TimeView], ['three', TimeView], ['week', TimeView], ['month', MonthView]]);
function useView(id) {
  const [, tick] = useState(0), [error, setError] = useState(null), View = ready.get(id);
  useEffect(() => { setError(null); if (View) return; let on = true; viewOf(id).load().then((v) => { ready.set(id, v); if (on) tick((n) => n + 1); }, (e) => { console.error(e); if (on) setError(e); }); return () => { on = false; }; }, [id]);
  return [View, error];
}
// 一種檢視壞掉時，其他的還能用
class Safe extends Component {
  componentDidCatch(error) { console.error(error); this.setState({ error }); }
  componentDidUpdate(prev) { if (prev.id !== this.props.id && this.state.error) this.setState({ error: null }); }
  render({ children }, { error }) { return error ? html`<div class="cv-scroll"><${Note} tone="bad">這個檢視打不開。先換別的檢視看，你的日程都還在。</${Note}></div>` : children; }
}
/** 過了午夜，「今天」要自己換到新的一天 */
function useToday() { const [d, set] = useState(today()); useEffect(() => { const t = setInterval(() => set(today()), 30000); return () => clearInterval(t); }, []); return d; }
/** 旁邊放得下另一塊嗎：日檢視只有一欄，平板直放也可以；月檢視在橫放的平板上，左右排比上下排看得到更多 */
const roomFor = (v, size, w, h) => size === 'wide' || (v.id === 'day' && w >= 700) || (v.id === 'month' && w >= 840 && w > h);
const sizeOf = (w) => (w < 600 ? 'narrow' : w < 960 ? 'mid' : 'wide');

export function CalendarBody({ kind = 'month', date, onDate, onOpen, embed, side, bare, canAdd = true, query }) {
  const box = useRef(), pane = usePane(), { w, h } = useSize(box), size = w ? sizeOf(w) : pane.size, [own, setOwn] = useState(isDate(date) ? date : today()), day = isDate(date) && onDate ? date : own, v = viewOf(kind), [View, error] = useView(v.id);
  useToday(); const go = (d) => { setOwn(d); onDate?.(d); }, first = settings.get('week.first', 1), lists = !!side && !!v.side && roomFor(v, size, w || pane.width, h || innerHeight);
  const ctx = { kind: v.id, date: day, go, first, size, embed: !!embed, bare: !!bare, items: itemsIn, canAdd, lists: lists && v.side === 'day', query, add: (o, el) => openCreate(o, el), open: (k, d = day) => (onOpen ? onOpen(k, d) : go(d)) };
  return html`<div class=${cx('cv', 's-' + size, 'v-' + v.id, embed && 'is-embed')} ref=${box}><div class="cv-main"><${Safe} id=${v.id}>${View ? html`<${View} key=${v.id === 'three' || v.id === 'week' || v.id === 'day' ? 'time' + v.id : v.id} ctx=${ctx} />` : error ? html`<div class="cv-scroll"><${Note} tone="bad">這個檢視沒有載入成功。檢查網路後再切換一次。</${Note}></div>` : html`<div class="cv-wait"><${Skeleton} lines=${6} /></div>`}</${Safe}></div>${lists && html`<${Side} ctx=${ctx} type=${v.side} />`}</div>`;
}
/** 旁邊：月檢視放那天的清單，時間格線放小月曆；下面都是還沒排的待辦 */
function Side({ ctx, type }) {
  return html`<aside class="cv-side" aria-label="旁邊">${type === 'day' ? html`<${DayList} ctx=${{ ...ctx, canAdd: false }} date=${ctx.date} key=${ctx.date} /><${QuickBar} date=${ctx.date} placeholder="加日程，例如：三點開會" />` : html`<${MiniMonth} ctx=${ctx} />`}${settings.get('cal.showTasks', true) && (type !== 'day' || unplanned().length > 0) && html`<${Backlog} max=${20} day=${type === 'day'} />`}</aside>`;
}

// ---------- 切換檢視 ----------
function Switch({ kind, open, block }) {
  const box = useRef(), cur = viewOf(kind), rest = VIEWS.filter((v) => !v.main), last = cur.main ? { v: 'more', label: '更多' } : { v: cur.id, label: cur.name };
  const more = () => menu(box.current.querySelector('.cz-seg > button:last-child'), rest.map((v) => ({ label: v.name, icon: v.icon, checked: v.id === kind, run: () => open(v.id) })), { title: '其他檢視' });
  return html`<div class=${cx('cv-sw', block && 'is-block')} ref=${box}><${Seg} label="檢視" block=${block} value=${kind} options=${[...VIEWS.filter((v) => v.main).map((v) => ({ v: v.id, label: v.name })), last]} onChange=${(v) => (v === last.v ? more() : open(v))} /></div>`;
}

const Search = (p) => { const [S, set] = useState(null); useEffect(() => { import('./views/search.mjs').then((m) => set(() => m.SearchView)); }, []); return S ? html`<${S} ...${p} />` : null; };

export default function CalendarPage({ path, query, pane }) {
  const date = isDate(path[0]) ? path[0] : today(), saved = settings.get('cal.view', 'month'), kind = isView(query.v) ? query.v : isView(saved) ? saved : 'month', v = viewOf(kind), [find, setFind] = useState(null), narrow = pane.size === 'narrow', tight = pane.width < 720, side = settings.get('cal.side', true), beside = !!v.side && roomFor(v, pane.size, pane.width, innerHeight - 70);
  const url = (d, k = kind) => link('calendar', [d], k === saved || !query.v ? (query.v ? { v: k } : {}) : { v: k });
  const go = (d) => { if (d !== date || path.length !== 1) pane.go(url(d), { replace: true }); };
  const open = (k, d = date) => { settings.set('cal.view', k); if (k !== kind || d !== date) pane.go(link('calendar', [d], { v: k })); };
  const step = (n) => go(v.step(date, n)), add = (el, more) => openCreate({ date, ...more }, el), tools = useRef();
  useEffect(() => { if (query.v && isView(query.v) && query.v !== saved) settings.set('cal.view', query.v); }, [query.v]);
  // 從通知、連結、桌面捷徑進來：直接打開那一個日程，或開始新增
  useEffect(() => { if (path[1]) { openEvent(`${path[1]}@${date}`); pane.go(url(date), { replace: true }); } else if (query.new) { add(null, query.title ? { title: query.title } : null); pane.go(url(date), { replace: true }); } }, [path[1], query.new]);

  // 找日程時從別的地方跳到某一天、換了檢視，就回到日曆
  useEffect(() => { setFind(null); }, [path.join('/'), query.v]);
  const key = useLatest((e) => {
    if (e.isComposing || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || inField(e.target) || document.querySelector('.cz-sheet, .cz-pop')) return;
    const act = { t: () => go(today()), d: () => open('day'), w: () => open('week'), m: () => open('month'), l: () => open('list'), y: () => open('year'), n: () => add(null), '/': () => setFind(''), ArrowLeft: () => step(-1), ArrowRight: () => step(1), '[': () => step(-1), ']': () => step(1) }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (act && !(e.key.startsWith('Arrow') && e.target.closest?.('[data-cal], [role=tablist], .cv-side'))) { e.preventDefault(); act(); }
  });
  useEffect(() => { const h = (e) => key.current(e); document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);

  const list = itemsIn(date), text = useMemo(() => list.map((i) => `- ${sayItem(i)}`).join('\n'), [list]);
  usePlace({ title: `日程：${titleFor(v, date)}，選到 ${dayTitle(date)}`, ids: list.map((i) => i.occ?.event.id || i.task?.id).filter(Boolean).slice(0, 20), text: text || '這天沒有安排' });

  const pickMonth = (e) => jumpMonth(e.currentTarget, date, (m) => go(v.id === 'year' || v.id === 'heat' ? m.slice(0, 4) + date.slice(4) : landing(m)), { years: v.id === 'year' || v.id === 'heat' });
  const more = () => [
    beside && { label: side ? '收起旁邊' : '打開旁邊', icon: 'panel-right', run: () => settings.set('cal.side', !side) },
    tight && { label: '圖層', icon: 'layers-2', run: () => openLayers(null) }, !(beside && side) && settings.peek('cal.showTasks', true) && { label: '還沒排的待辦', icon: 'list-checks', run: () => sheet(() => html`<div class="cv-bk-s"><${Backlog} max=${40} bare /></div>`, { title: '還沒排的待辦', size: 's' }) }, { label: '列印或存成圖片', icon: 'printer', run: () => import('./views/print.mjs').then((m) => m.openPrint({ date, kind })) },
    ['day', 'three', 'week'].includes(kind) && { label: '時間格', icon: 'clock', run: () => import('./views/print.mjs').then((m) => m.openGridOptions()) }, '-', ...calendarMenu({ date }), '-', { label: '日程設定', icon: 'settings-2', run: () => pane.go('#/settings/calendar') }
  ].filter(Boolean);
  if (find != null) return html`<${Page} class="cv-page" flush wide headless><${Search} q=${find} onQ=${setFind} close=${() => setFind(null)} date=${date} open=${(d) => { setFind(null); pane.go(url(d), { replace: true }); }} /></${Page}>`;

  const now = monthOf(date) === monthOf(today()), title = titleFor(v, date), brief = narrow && !v.title, sw = html`<${Switch} kind=${kind} open=${open} block=${narrow} />`, room = pane.width >= 800;
  return html`<${Page} class="cv-page" flush wide more=${more} tabs=${!room && sw}
    title=${html`<h1 class=${cx('cv-h1', tight && 'is-tight', narrow && (v.id === 'classes' || (brief && date.slice(0, 4) !== today().slice(0, 4))) && 'is-long')}><button type="button" onClick=${pickMonth} aria-label=${`${title}，跳到別的月份`}>${brief ? html`${+date.slice(5, 7)}月${date.slice(0, 4) !== today().slice(0, 4) && html`<small>${date.slice(0, 4)}</small>`}` : title}<${Icon} n="chevron-down" /></button></h1>${!narrow && html`<div class="cv-step"><${IconBtn} n="chevron-left" label=${`前一${v.unit}`} onClick=${() => step(-1)} /><${Btn} size="s" onClick=${() => go(today())} disabled=${date === today()}>今天</${Btn}><${IconBtn} n="chevron-right" label=${`後一${v.unit}`} onClick=${() => step(1)} /></div>`}`}
    actions=${html`${room && sw}${narrow && (!now || date !== today()) && html`<${Btn} size="s" kind="plain" onClick=${() => go(today())}>今天</${Btn}>`}<${IconBtn} n="search" label="找日程" onClick=${() => setFind('')} />${!tight && html`<${IconBtn} n="layers-2" label="圖層" onClick=${(e) => openLayers(e.currentTarget)} />`}${tight ? html`<${IconBtn} n="plus" label="新增日程" onClick=${(e) => add(e.currentTarget)} />` : html`<${Btn} kind="primary" icon="plus" onClick=${(e) => add(e.currentTarget)}>新增</${Btn}>`}`}>
    <${CalendarBody} kind=${kind} date=${date} onDate=${go} onOpen=${open} side=${side} query=${query} /></${Page}>`;
}
