// 我們家：這七天家裡的日程、輪到誰做什麼、要買的。
//   #/home/us　自己看的，點了就做好　　#/home/us?see=…　家人傳來的，只能看，不會存進來
import { html, useMemo, useState } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { routeOf } from '../../core/registry.mjs';
import { addDays, today } from '../../core/time.mjs';
import { Btn, Check, Empty, Field, Icon, IconBtn, Input, List, Note, Page, Row, Select, cx, isPhone, sheet } from '../../core/ui.mjs';
import { isHidden } from '../../cal/index.mjs';
import { sayDay, weekName } from '../calendar/create/words.mjs';
import { openCreate, openEvent, openExtra } from '../calendar/open.mjs';
import { Qr, QR_MAX } from '../flow/qr.mjs';
import { wantText, wants } from '../kitchen/data.mjs';
import { attempt, daysTo, shareText, shortDate } from './life/kit.mjs';
import { DAYS, addLink, calendarChoices, callOf, familyCalendar, familyId, familyWeek, fromLink, isBlank, pickCalendar, rowOf, sheetOf, timeText, weekLink, weekText } from './family.mjs';
import { openCommon, openPeople } from './forms.mjs';
import { Who, done } from './view.mjs';

const SOME = 8;
const span = (from) => `${shortDate(from)} – ${shortDate(addDays(from, DAYS - 1))}`;
const near = (d) => { const n = daysTo(d); return n === 0 ? '今天' : n === 1 ? '明天' : weekName(d); };
const under = (r) => [timeText(r), r.place].filter(Boolean).join('・');
const Day = ({ date, children }) => html`<li class=${cx(date === today() && 'is-now')}><time datetime=${date}><b>${+date.slice(8)}</b><small>${near(date)}</small></time><div>${children}</div></li>`;
const Block = ({ title, note, children, class: c }) => html`<section class=${cx('hm-sec', c)}><h2>${title}${note && html`<small>${note}</small>`}</h2>${children}</section>`;

export function Us({ tabs, query }) { return query?.see ? html`<${Shared} text=${query.see} />` : html`<${Mine} tabs=${tabs} />`; }

// ---------- 自己看的 ----------
const add = () => openCreate({ calendarId: familyCalendar() });
function Mine({ tabs }) {
  const w = familyWeek();
  const more = [{ label: '家裡有誰', icon: 'users', run: openPeople }, { label: '家裡用哪個行事曆', icon: 'calendar-range', run: openCalendar }, { label: '打開日程', icon: 'calendar', run: () => go('#/calendar') }];
  return html`<${Page} title="家" tabs=${tabs} more=${more} actions=${html`${isPhone.value ? html`<${IconBtn} n="share-2" label="給家人看" onClick=${openShare} />` : html`<${Btn} size="s" icon="share-2" onClick=${openShare}>給家人看</${Btn}>`}<${Btn} size="s" kind="primary" icon="plus" onClick=${add}>加日程</${Btn}>`}>
    <div class="hm-us">
      <${Block} title="這七天" note=${span(w.from)}>${w.days.length > 0 ? html`<ol class="hm-days">${w.days.map((d) => html`<${Day} key=${d.date} date=${d.date}>${d.births.map((p) => html`<${Birth} key=${p.id} p=${p} />`)}${d.events.map((o) => html`<${Plan} key=${o.key} o=${o} />`)}</${Day}>`)}</ol>` : html`<p class="hm-quiet">這七天家裡沒有排事情。聚餐、回診、繳學費，用「加日程」記在這裡；名片夾裡分到「家人」的，生日也會自己出現。</p>`}</${Block}>
      <div><${Turns} list=${w.turns} /><${Buy} list=${w.buy} /></div>
    </div></${Page}>`;
}
const Plan = ({ o }) => { const r = rowOf(o, { open: true }), line = under(r); return html`<button type="button" class="hm-ev" onClick=${(e) => openEvent(o, e.currentTarget)}><span><b>${r.title}</b>${line && html`<small>${line}</small>`}</span>${isHidden(o) && html`<${Icon} n="lock" label="只有我看得到內容" />`}</button>`; };
const Birth = ({ p }) => html`<a class="hm-ev" href=${routeOf(p)}><span><b>${callOf(p)}生日</b></span><${Icon} n="cake" /></a>`;
function Turns({ list }) {
  return html`<${Block} title="輪到誰">${list.length > 0 ? html`<ul class="hm-turns">${list.map((t) => html`<li key=${t.c.id}><${Check} on=${false} label=${`${t.c.title}做好了`} onChange=${() => done(t.c)} /><span><b>${t.c.title}</b><small>${[near(t.date), t.c.at].filter(Boolean).join(' ')}</small></span>${t.who && html`<em>${t.who}</em><${Who} name=${t.who} size=${26} />`}</li>`)}</ul>`
    : html`<p class="hm-quiet">這七天沒有輪到的家事。<button type="button" class="hm-link" onClick=${openCommon}>從常見的家事挑</button></p>`}</${Block}>`;
}
function Buy({ list }) {
  const [t, set] = useState(''), put = async () => { if (t.trim() && await attempt(() => wantText(t), (r) => (r.length > 1 ? `要買的多了 ${r.length} 樣` : `要買「${r[0].title}」`))) set(''); };
  const got = (w) => attempt(() => wants.save(w.id, { done: true }, { label: `拿了「${w.title}」` }), `拿了「${w.title}」`);
  return html`<${Block} title="要買的" note=${list.length > 0 && `${list.length} 樣`}><${Input} value=${t} placeholder="牛奶 2 瓶 衛生紙" aria-label="要買什麼" onInput=${set} onEnter=${put} end=${html`<${Btn} size="s" disabled=${!t.trim()} onClick=${put}>加</${Btn}>`} />
    ${list.length > 0 && html`<ul class="hm-turns is-buy">${list.slice(0, SOME).map((w) => html`<li key=${w.id}><${Check} on=${false} label=${`拿了${w.title}`} onChange=${() => got(w)} /><span><b>${w.title}</b></span>${w.amount && html`<em>${w.amount}</em>`}</li>`)}</ul>`}
    ${list.length > SOME && html`<p class="hm-quiet"><a class="hm-link" href="#/kitchen/shop">看全部 ${list.length} 樣</a></p>`}</${Block}>`;
}

// ---------- 給家人看 ----------
export const openShare = () => sheet(({ close }) => html`<${Share} close=${close} />`, { title: '給家人看', sub: `這七天，${span(today())}`, size: 's' }).done;
function Share({ close }) {
  const w = familyWeek(), s = sheetOf(w), url = weekLink(s), none = isBlank(s), to = (run) => () => { close(); run(); };
  return html`<div class="hm-share">
    ${none ? html`<p class="hm-quiet">這七天還沒有日程、家事或要買的，先加一件再傳。</p>` : url.length <= QR_MAX ? html`<div class="hm-code"><${Qr} text=${url} label="這七天的 QR" /></div><p class="hm-quiet is-mid">用手機相機掃，不用裝芝芝也看得到。</p>` : html`<p class="hm-quiet">這七天的事比較多，QR 放不下，直接傳過去就好。</p>`}
    ${w.hidden > 0 && html`<${Note} icon="lock">其中 ${w.hidden} 件設成「只有我」，家人只看得到時間和「忙碌」。</${Note}>`}
    <${Btn} kind="primary" size="l" block icon="share-2" disabled=${none} onClick=${() => shareText(`${weekText(s)}\n\n${url}`, '我們家這七天')}>傳給家人</${Btn}>
    <p class="hm-quiet">芝芝沒有自己的伺服器，傳出去的是現在這一份，之後改了要再傳一次。想一直保持最新，就共用一個行事曆。</p>
    <${List}><${Row} icon="calendar-range" title="共用一個行事曆" sub="全家的 Google 日曆連進來，誰改了都會更新" onClick=${to(openCalendar)} /><${Row} icon="file-down" title="加進家人的手機行事曆" sub="存成 .ics 檔傳過去，點開就加好；改了要再傳" onClick=${to(() => openExtra('export', { calendars: [familyId()] }))} /><${Row} icon="refresh-cw" title="家裡共用的平板" sub="選同一個同步資料夾；全部內容都會過去" onClick=${to(() => go('#/sync'))} /></${List}></div>`;
}
/** 家裡用哪個行事曆：自己的「家庭」，或連進來的全家共用日曆 */
export const openCalendar = () => sheet(({ close }) => html`<${PickCalendar} close=${close} />`, { title: '家裡用哪個行事曆', sub: '「我們家」看的、新日程放的都是它', size: 's' }).done;
function PickCalendar({ close }) {
  return html`<div class="hm-share"><${Field} label="行事曆"><${Select} label="家裡用哪個行事曆" value=${familyId()} options=${calendarChoices()} onChange=${pickCalendar} /></${Field}>
    <p class="hm-quiet">想讓家人也能改：在 Google 日曆開一個全家共用的，連進芝芝，再回來選它。Apple 的共用行事曆可以用訂閱網址連進來，只能看。</p>
    <${Btn} block icon="calendar-sync" onClick=${() => { close(); openExtra('sync'); }}>連別的行事曆</${Btn}></div>`;
}

// ---------- 家人傳來的 ----------
function Shared({ text }) {
  const got = useMemo(() => { try { return { s: fromLink(text) }; } catch (e) { return { error: e.message }; } }, [text]), s = got.s;
  if (!s) return html`<${Page} title="家裡的安排"><${Empty} icon="unlink" title="打不開這個連結" text=${got.error} /></${Page}>`;
  return html`<${Page} title="家裡的安排" note=${span(s.from)}><p class="hm-quiet hm-from">${sayDay(s.from, { plain: true })} 傳來的。之後有改，請家人再傳一次。</p>
    <div class="hm-us is-sent">
      ${s.days.length > 0 && html`<${Block} title="日程"><ol class="hm-days">${s.days.map((d) => html`<${Day} key=${d.date} date=${d.date}>${d.rows.map((r, i) => html`<div class="hm-ev" key=${i}><span><b>${r.title}</b>${under(r) && html`<small>${under(r)}</small>`}</span><${IconBtn} n="calendar-plus" label=${`把「${r.title}」加進我的日程`} onClick=${() => go(addLink(s, d.date, r).replace(/^[^#]*/, ''))} /></div>`)}</${Day}>`)}</ol></${Block}>`}
      ${s.turns.length + s.buy.length > 0 && html`<div>${s.turns.length > 0 && html`<${Block} title="輪到誰"><ul class="hm-turns">${s.turns.map((t, i) => html`<li key=${i}><span><b>${t.title}</b><small>${near(t.date)}</small></span>${t.who && html`<em>${t.who}</em><${Who} name=${t.who} size=${26} />`}</li>`)}</ul></${Block}>`}${s.buy.length > 0 && html`<${Block} title="要買的"><ul class="hm-turns is-buy">${s.buy.map((v, i) => html`<li key=${i}><span><b>${v}</b></span></li>`)}</ul></${Block}>`}</div>`}
    </div></${Page}>`;
}
