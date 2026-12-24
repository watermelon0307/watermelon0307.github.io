// 家的首頁是家務：每件事一個圈，做完從零開始慢慢轉滿，滿了就是可以做了。點一下就是做好了，會換下一個人。
import { html, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { addDays, today } from '../../core/time.mjs';
import { Btn, Empty, Icon, Page, cx, menu, usePress } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { pending } from '../ledger/plan.mjs';
import { Gone, Lazy, Tabs, attempt, daysTo, relDate, shortDate } from './life/kit.mjs';
import { choreList, chores, doChore, everyText, gear, info, inkFor, toneFor, later, partsDue, people, awayNow } from './data.mjs';
import { shares, turnOf } from './facts.mjs';
import { openAway, openChore, openCommon, openReminders } from './forms.mjs';

const PAGES = { us: () => import('./us.mjs').then((m) => m.Us), bills: () => import('./bills.mjs').then((m) => m.Bills), gear: () => import('./gear.mjs').then((m) => m.GearPage), info: () => import('./info.mjs').then((m) => m.InfoPage), guest: () => import('./info.mjs').then((m) => m.Guest) };
export const homeTabs = (value) => html`<${Tabs} base="home" value=${value} label="家" list=${[['', '家務'], ['us', '我們家'], ['bills', '帳單', pending().length], ['gear', '設備', partsDue(0).length], ['info', '家裡的事']]} />`;
export default function Home({ path = [], query }) {
  const [a, b] = path;
  if (PAGES[a]) return html`<${Lazy} key=${a} load=${PAGES[a]} id=${b} query=${query} tabs=${homeTabs(a)} />`;
  if (a) { if (chores.get(a)) return html`<${Chores} open=${a} />`; return gear.get(a) ? html`<${Lazy} load=${PAGES.gear} id=${a} />` : info.get(a) ? html`<${Lazy} load=${PAGES.info} id=${a} tabs=${homeTabs('info')} />` : html`<${Gone} what="這一筆" home="#/home" />`; }
  return html`<${Chores} />`;
}
function Chores({ open }) {
  const pane = usePane(), list = choreList(), day = today(), due = list.filter((x) => x.next <= day), rest = list.filter((x) => x.next > day), away = awayNow(), fair = people().length > 1 ? shares(chores.all(), day) : [];
  useEffect(() => { if (open) openChore({ id: open }); }, [open]);
  const more = () => [{ label: '常見的家事', icon: 'list-checks', run: openCommon }, { label: '出門幾天', icon: 'luggage', run: openAway }, { label: '家裡有誰', icon: 'users', run: () => import('./forms.mjs').then((m) => m.openPeople()) }, '-', { label: '提醒', icon: 'bell', run: openReminders }, { label: '用表格看', icon: 'table', run: () => pane.go(chores.table()) }];
  const add = html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => openChore()}>加家事</${Btn}>`;
  if (!list.length) return html`<${Page} title="家" tabs=${homeTabs('')} more=${more}><${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="家裡有哪些要輪著做的？" text="寫下多久做一次、誰做。做完點一下，下次的日子和輪到誰會自己換。" action=${html`<${Btn} kind="primary" icon="list-checks" onClick=${openCommon}>從常見的家事挑</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="家" tabs=${homeTabs('')} actions=${add} more=${more}>
    ${away && html`<button type="button" class="hm-away" onClick=${openAway}><${Icon} n="luggage" /><span><b>${away.title ? `去${away.title}了` : '出門中'}，家事先停</b><small>${shortDate(away.to)} 回來，隔天重新開始</small></span><${Icon} n="chevron-right" /></button>`}
    <section class="hm-sec"><h2>${due.length ? `可以做了` : '今天都做好了'}${due.length > 0 && html`<small>${due.length} 件</small>`}</h2>${due.length > 0 ? html`<div class="hm-dials">${due.map((x) => html`<${Dial} key=${x.c.id} x=${x} />`)}</div>` : html`<p class="hm-quiet">${rest[0] ? `下一件是「${rest[0].c.title}」，${relDate(rest[0].next)}` : ''}</p>`}</section>
    ${rest.length > 0 && html`<section class="hm-sec"><h2>還不急</h2><div class="hm-dials">${rest.map((x) => html`<${Dial} key=${x.c.id} x=${x} />`)}</div></section>`}
    ${fair.length > 1 && html`<section class="hm-fair"><h2>這 30 天</h2><div>${fair.map((f) => html`<span key=${f.name} style=${{ flexGrow: f.n, '--c': inkFor(f.name) }}><i></i><b>${f.name}</b><small>${f.n} 次</small></span>`)}</div></section>`}</${Page}>`;
}
// 用淡底配同色深字：夜晚的字才看得清楚
export const Who = ({ name, size = 22 }) => html`<span class=${`hm-face t-${toneFor(name)}`} style=${{ '--av': size + 'px' }} aria-hidden="true">${[...String(name || '').trim()][0] || '？'}</span>`;
export const Ring = ({ part, icon, size = 84, ripe }) => { const r = 36, L = 2 * Math.PI * r; return html`<span class=${cx('hm-ring', ripe && 'is-ripe')} style=${{ width: size + 'px', height: size + 'px' }}><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r=${r} /><circle cx="42" cy="42" r=${r} stroke-dasharray=${L} stroke-dashoffset=${L * (1 - Math.max(0.015, part))} /></svg><${Icon} n=${icon || 'house'} /></span>`; };
export function whenText(next) { const n = daysTo(next); return n <= 0 ? '今天' : n === 1 ? '明天' : n < 30 ? `${n} 天後` : shortDate(next); }
export function done(c, who, day) { return attempt(() => doChore(c.id, { who, day }), (r) => { const next = turnOf(r); return next && (c.who || []).length > 1 ? `${c.title}做好了，下次輪到${next}` : `${c.title}做好了`; }); }
function Dial({ x }) {
  const { c, next, part } = x, ripe = next <= today(), who = turnOf(c), everyone = people();
  const more = (el) => menu(el, [...everyone.filter((n) => n !== who).slice(0, 5).map((n) => ({ label: `是${n}做的`, icon: 'user-round', run: () => done(c, n) })), { label: '其實是昨天做的', icon: 'history', run: () => done(c, null, addDays(today(), -1)) }, ripe && { label: '過兩天再做', icon: 'clock', run: () => attempt(() => later(c.id), '好，過兩天再說') }, '-', { label: '修改', icon: 'pencil', run: () => openChore({ id: c.id }) }].filter(Boolean), { title: `${c.title}・${everyText(c)}` });
  const press = usePress(({ target }) => more(target), () => done(c));
  return html`<div class=${cx('hm-dial', ripe && 'is-ripe')}><button type="button" class="hm-do" aria-label=${`${c.title}，${ripe ? '可以做了' : whenText(next)}${who ? `，輪到${who}` : ''}。點一下就是做好了`} ...${press}><${Ring} part=${part} icon=${c.icon} ripe=${ripe} />${who && everyone.length > 1 && html`<span class="hm-who"><${Who} name=${who} size=${26} /></span>`}</button><button type="button" class="hm-name" onClick=${(e) => more(e.currentTarget)}><b>${c.title}</b><small>${ripe ? (c.last ? `上次 ${relDate(c.last)}` : everyText(c)) : whenText(next)}</small></button></div>`;
}
