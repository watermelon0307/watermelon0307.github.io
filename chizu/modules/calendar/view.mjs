// 日程頁：標題、前後、檢視切換、搜尋、圖層；內容交給 views/ 裡的每一種檢視。
// 別的頁面要嵌日曆：<CalendarBody kind="month" date="2026-12-24" onDate=${fn} embed />（外層要有高度）
//   onOpen(檢視, 日期)　點日期想看別的檢視時　　onLook(日期)　清單捲到哪一天　　canAdd=${false}　只看不加
import { html, useEffect, useRef, useState, useMemo, Component } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { link, usePane } from '../../core/router.mjs';
import { today, isDate } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Skeleton, Note, menu, sheet, loadCSS, useSize, useLatest, inField, cx } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { openCreate, openEvent, calendarMenu, QuickBar } from './open.mjs';
import { itemsIn, openLayers } from './layers.mjs';
import { MiniMonth, jumpMonth, landing, monthOf } from './mini.mjs';
import { DayList, Backlog, dayTitle, sayItem, unplanned } from './views/parts.mjs';
import { VIEWS, viewOf, isView, titleFor, stepName } from './views/index.mjs';
import { MonthView } from './views/month.mjs';
import { TimeView } from './views/time.mjs';

if (typeof document !== 'undefined') await loadCSS(new URL('./style.css', import.meta.url).href);   // 嵌在別的頁面時，沒有人會幫忙載入樣式

// ---------- 檢視：最常用的直接帶著，其他第一次打開才載入 ----------
const ready = new Map([['day', TimeView], ['three', TimeView], ['week', TimeView], ['month', MonthView]]);
function useView(id) {
  const [, tick] = useState(0), [error, setError] = useState(null), View = ready.get(id);
  useEffect(() => {
    setError(null); if (View) return; let on = true;
    viewOf(id).load().then((v) => { ready.set(id, v); if (on) tick((n) => n + 1); }, (e) => { console.error(e); if (on) setError(e); });
    return () => { on = false; };
  }, [id]);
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

const sizeOf = (w) => (w < 600 ? 'narrow' : w < 960 ? 'mid' : 'wide');
/** 旁邊放得下另一塊嗎：日檢視只有一欄，平板直放也可以；月檢視在橫放的平板上，左右排比上下排看得到更多 */
const roomFor = (v, size, w, h) => size === 'wide' || (v.id === 'day' && w >= 700) || (v.id === 'month' && w >= 840 && w > h);
const keyFor = (id) => (['day', 'three', 'week'].includes(id) ? 'time' + id : id);

export function CalendarBody({ kind = 'month', date, onDate, onOpen, onLook, embed, side, bare, canAdd = true, home = 0 }) {
  const box = useRef(), pane = usePane(), { w, h } = useSize(box), size = w ? sizeOf(w) : pane.size;
  const [own, setOwn] = useState(isDate(date) ? date : today()), day = isDate(date) && onDate ? date : own;
  const v = viewOf(kind), [View, error] = useView(v.id), beside = !!side && !!v.side && roomFor(v, size, w || pane.width, h || pane.height || innerHeight);
  useToday();
  const go = (d) => { setOwn(d); onDate?.(d); };
  const ctx = {
    kind: v.id, date: day, first: settings.get('week.first', 1), size, home, embed: !!embed, bare: !!bare, canAdd, lists: beside && v.side === 'day',
    items: itemsIn, go, add: openCreate, open: (k, d = day) => (onOpen ? onOpen(k, d) : go(d)), look: (d) => onLook?.(d)
  };
  const wait = error ? html`<div class="cv-scroll"><${Note} tone="bad">這個檢視沒有載入成功。檢查網路後再切換一次。</${Note}></div>` : html`<div class="cv-wait"><${Skeleton} lines=${6} /></div>`;
  return html`<div class=${cx('cv', 's-' + size, 'v-' + v.id, embed && 'is-embed')} ref=${box}>
    <div class="cv-main"><${Safe} id=${v.id}>${View ? html`<${View} key=${keyFor(v.id)} ctx=${ctx} />` : wait}</${Safe}></div>
    ${beside && html`<${Side} ctx=${ctx} type=${v.side} />`}</div>`;
}
/** 旁邊：月檢視放那天的清單，時間格線放小月曆；下面都是還沒排的待辦 */
function Side({ ctx, type }) {
  const day = type === 'day', loose = settings.get('cal.showTasks', true) && (!day || unplanned().length > 0);
  const top = day ? html`<${DayList} ctx=${{ ...ctx, canAdd: false }} date=${ctx.date} key=${ctx.date} /><${QuickBar} date=${ctx.date} placeholder="加日程，例如：三點開會" />` : html`<${MiniMonth} ctx=${ctx} />`;
  return html`<aside class="cv-side" aria-label="旁邊">${top}${loose && html`<${Backlog} max=${20} day=${day} />`}</aside>`;
}

// ---------- 切換檢視 ----------
const MAIN = VIEWS.filter((v) => v.main), REST = VIEWS.filter((v) => !v.main);
function Switch({ kind, open, block }) {
  const box = useRef(), cur = viewOf(kind), last = cur.main ? { v: 'more', label: '更多' } : { v: cur.id, label: cur.name };
  const more = () => menu(box.current.querySelector('.cz-seg > button:last-child'), REST.map((v) => ({ label: v.name, icon: v.icon, checked: v.id === kind, run: () => open(v.id) })), { title: '其他檢視' });
  return html`<div class=${cx('cv-sw', block && 'is-block')} ref=${box}><${Seg} label="檢視" block=${block} value=${kind} options=${[...MAIN.map((v) => ({ v: v.id, label: v.name })), last]} onChange=${(v) => (v === last.v ? more() : open(v))} /></div>`;
}
/** 頁首左邊：月份（點了跳月）、前後、今天 */
function Heading({ v, date, narrow, tight, pick, step, home }) {
  const other = date.slice(0, 4) !== today().slice(0, 4), brief = narrow && !v.title, title = titleFor(v, date), long = narrow && (v.id === 'classes' || (brief && other));
  return html`<h1 class=${cx('cv-h1', tight && 'is-tight', long && 'is-long')}><button type="button" onClick=${pick} aria-label=${`${title}，跳到別的月份`}>${brief ? html`${+date.slice(5, 7)}月${other && html`<small>${date.slice(0, 4)}</small>`}` : title}<${Icon} n="chevron-down" /></button></h1>
    ${!narrow && html`<div class="cv-step"><${IconBtn} n="chevron-left" label=${stepName(v, -1)} onClick=${() => step(-1)} /><${Btn} size="s" onClick=${home}>今天</${Btn}><${IconBtn} n="chevron-right" label=${stepName(v, 1)} onClick=${() => step(1)} /></div>`}`;
}
function Search(p) {
  const [View, set] = useState(null); useEffect(() => { import('./views/search.mjs').then((m) => set(() => m.SearchView)); }, []);
  return View ? html`<${View} ...${p} />` : null;
}
/** 一個字母換檢視、方向鍵前後走。正在打字、開著小視窗時不搶 */
function useKeys(acts) {
  const now = useLatest(acts);
  useEffect(() => {
    const press = (e) => {
      if (e.isComposing || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || inField(e.target) || document.querySelector('.cz-sheet, .cz-pop')) return;
      const act = now.current[e.key.length === 1 ? e.key.toLowerCase() : e.key], busy = e.key.startsWith('Arrow') && e.target.closest?.('[data-cal], [role=tablist], .cv-side');
      if (act && !busy) { e.preventDefault(); act(); }
    };
    document.addEventListener('keydown', press); return () => document.removeEventListener('keydown', press);
  }, []);
}
const openPrint = (date, kind) => import('./views/print.mjs').then((m) => m.openPrint({ date, kind }));
const openGrid = () => import('./views/print.mjs').then((m) => m.openGridOptions());
const openLoose = () => sheet(() => html`<div class="cv-bk-s"><${Backlog} max=${40} bare /></div>`, { title: '還沒排的待辦', size: 's' });

export default function CalendarPage({ path, query, pane }) {
  const date = isDate(path[0]) ? path[0] : today(), saved = settings.get('cal.view', 'month'), kind = [query.v, saved, 'month'].find(isView), v = viewOf(kind);
  const [find, setFind] = useState(null), [seen, setSeen] = useState(null), [home, setHome] = useState(0);   // 正在找的字｜清單捲到哪天｜按了幾次「今天」
  const narrow = pane.size === 'narrow', tight = pane.width < 720, roomy = pane.width >= 920, side = settings.get('cal.side', true), beside = !!v.side && roomFor(v, pane.size, pane.width, (pane.height || innerHeight) - 70);
  const url = (d, k = kind) => link('calendar', [d], query.v || k !== saved ? { v: k } : {});
  const go = (d) => { if (d !== date || path.length !== 1) pane.go(url(d), { replace: true }); };
  const open = (k, d = date) => { settings.set('cal.view', k); if (k !== kind || d !== date) pane.go(link('calendar', [d], { v: k })); };
  const step = (n) => go(v.step(seen || date, n)), add = (el, more) => openCreate({ date, ...more }, el);
  const toToday = () => { setSeen(null); setHome((n) => n + 1); go(today()); };

  useEffect(() => { if (query.v && isView(query.v) && query.v !== saved) settings.set('cal.view', query.v); }, [query.v]);
  useEffect(() => { setFind(null); setSeen(null); }, [path.join('/'), query.v]);
  // 從通知、連結、桌面捷徑進來：直接打開那一個日程，或開始新增
  useEffect(() => {
    if (path[1]) openEvent(`${path[1]}@${date}`); else if (query.new) add(null, query.title ? { title: query.title } : null); else return;
    pane.go(url(date), { replace: true });
  }, [path[1], query.new]);
  useKeys({
    t: toToday, d: () => open('day'), w: () => open('week'), m: () => open('month'), l: () => open('list'), y: () => open('year'), n: () => add(null), '/': () => setFind(''),
    ArrowLeft: () => step(-1), ArrowRight: () => step(1), '[': () => step(-1), ']': () => step(1)
  });

  const list = itemsIn(date), text = useMemo(() => list.map((i) => `- ${sayItem(i)}`).join('\n'), [list]);
  usePlace({ title: `日程：${titleFor(v, date)}，選到 ${dayTitle(date)}`, ids: list.map((i) => i.occ?.event.id || i.task?.id).filter(Boolean).slice(0, 20), text: text || '這天沒有安排' });

  const byYear = v.unit === '年', pick = (e) => jumpMonth(e.currentTarget, seen || date, (m) => go(byYear ? m.slice(0, 4) + date.slice(4) : landing(m)), { years: byYear });
  const more = () => [
    beside && { label: side ? '收起旁邊' : '打開旁邊', icon: 'panel-right', run: () => settings.set('cal.side', !side) },
    tight && { label: '圖層', icon: 'layers-2', run: () => openLayers(null) },
    !(beside && side) && settings.peek('cal.showTasks', true) && { label: '還沒排的待辦', icon: 'list-checks', run: openLoose },
    { label: '列印或存成圖片', icon: 'printer', run: () => openPrint(date, kind) },
    ['day', 'three', 'week'].includes(kind) && { label: '時間格', icon: 'clock', run: openGrid },
    '-', ...calendarMenu({ date }), '-', { label: '日程設定', icon: 'settings-2', run: () => pane.go('#/settings/calendar') }
  ].filter(Boolean);
  if (find != null) return html`<${Page} class="cv-page" flush wide headless><${Search} q=${find} onQ=${setFind} close=${() => setFind(null)} date=${date} open=${(d) => { setFind(null); pane.go(url(d), { replace: true }); }} /></${Page}>`;

  const away = date !== today() || (seen && monthOf(seen) !== monthOf(date)), views = html`<${Switch} kind=${kind} open=${open} block=${narrow} />`;
  const actions = html`${roomy && views}${narrow && away && html`<${Btn} size="s" kind="plain" onClick=${toToday}>今天</${Btn}>`}<${IconBtn} n="search" label="找日程" onClick=${() => setFind('')} />
    ${!tight && html`<${IconBtn} n="layers-2" label="圖層" onClick=${(e) => openLayers(e.currentTarget)} />`}
    ${tight ? html`<${IconBtn} n="plus" label="新增日程" onClick=${(e) => add(e.currentTarget)} />` : html`<${Btn} kind="primary" icon="plus" onClick=${(e) => add(e.currentTarget)}>新增</${Btn}>`}`;
  return html`<${Page} class="cv-page" flush wide more=${more} tabs=${!roomy && views} actions=${actions} title=${html`<${Heading} v=${v} date=${seen || date} narrow=${narrow} tight=${tight} pick=${pick} step=${step} home=${toToday} />`}>
    <${CalendarBody} kind=${kind} date=${date} onDate=${go} onOpen=${open} onLook=${setSeen} side=${side} home=${home} /></${Page}>`;
}
