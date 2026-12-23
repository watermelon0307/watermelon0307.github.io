// 借出與保固。借出像圖書館的借書卡，一張卡一筆；保固是一條一條會變短的線，快到的在上面。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Field, Icon, Img, Page, TimeField, Toggle, cx, download, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { attempt, daysTo, groupBy, money, shortDate, sum } from '../home/life/kit.mjs';
import { photoOf, savePhoto } from '../home/life/photo.mjs';
import { readPhoto, readable } from '../home/life/read.mjs';
import { covered, giveBack, lent, qtyText, things } from './data.mjs';
import { CATS, worthOf } from './words.mjs';
import { Cover, openLend, openThing } from './thing.mjs';

function Card({ x }) {
  const late = x.lentDue && daysTo(x.lentDue) < 0, soon = x.lentDue && daysTo(x.lentDue) <= 1;
  return html`<li class="bx-card"><a href=${'#/things/' + x.id}><b>${x.title}</b><span><small>${x.lentWay === 'in' ? '跟誰借' : '借給'}</small><em>${x.lentTo}</em></span><span><small>借出日</small><em>${shortDate(x.lentAt) || '沒記'}</em></span><span class=${cx(late ? 'is-late' : soon && 'is-soon')}><small>說好還</small><em>${x.lentDue ? shortDate(x.lentDue) : '沒說'}${late ? '，過了' : ''}</em></span></a><${Btn} size="s" onClick=${() => attempt(() => giveBack(x.id), `「${x.title}」還了`)}>還了</${Btn}></li>`;
}
export function Lent({ tabs }) {
  const all = lent(), out = all.filter((x) => x.lentWay !== 'in'), mine = all.filter((x) => x.lentWay === 'in'), old = things.all().flatMap((t) => (t.history || []).map((h) => ({ ...h, id: t.id, title: t.title }))).sort((a, b) => (a.to < b.to ? 1 : -1)).slice(0, 30), [show, setShow] = useState(false);
  const add = (kind) => html`<${Btn} kind="primary" size=${kind} icon="plus" onClick=${() => openLend()}>記一筆</${Btn}>`;
  return html`<${Page} title="收納盒" tabs=${tabs} actions=${all.length > 0 && add('s')} class="bx">${!all.length && html`<${Empty} icon="hand-heart" title="現在沒有借來借去的東西" text="借書給朋友、跟鄰居借梯子，記一筆就不會忘。" action=${add('m')} />`}
    ${out.length > 0 && html`<section class="bx-sec"><h2>在別人那裡</h2><ul class="bx-cards">${out.map((x) => html`<${Card} key=${x.id} x=${x} />`)}</ul></section>`}
    ${mine.length > 0 && html`<section class="bx-sec"><h2>要還給別人的</h2><ul class="bx-cards">${mine.map((x) => html`<${Card} key=${x.id} x=${x} />`)}</ul></section>`}
    ${old.length > 0 && html`<section class="bx-sec"><button type="button" class="bx-fold" aria-expanded=${show} onClick=${() => setShow(!show)}>還過的 ${old.length} 筆<${Icon} n=${show ? 'chevron-up' : 'chevron-down'} /></button>${show && html`<ul class="bx-old">${old.map((h, i) => html`<li key=${i}><a href=${'#/things/' + h.id}>${h.title}</a><small>${h.who}，${shortDate(h.from)} 到 ${shortDate(h.to)}</small></li>`)}</ul>`}</section>`}</${Page}>`;
}

const SHAPE = '{"title":"商品名稱","bought":"購買日 YYYY-MM-DD","until":"保固到期日 YYYY-MM-DD","price":金額數字,"shop":"店名","serial":"序號"}';
/** 拍保固卡或發票：讀得懂照片時先幫忙填好，讀不了就附上照片、自己填 */
async function addCover() {
  const [f] = await pickFiles({ accept: 'image/*,application/pdf' }); if (!f) return;
  if (!f.type.startsWith('image/')) { const { saveFile } = await import('../home/life/photo.mjs'), p = await attempt(() => saveFile(f)); if (p) openThing({ value: { proof: [p] } }); return; }
  if (!await readable()) { const p = await attempt(() => savePhoto(f)); if (p) { toast('照片附上了，日期要自己填'); openThing({ value: { proof: [p] } }); } return; }
  toast('正在讀照片上的字'); const r = await attempt(() => readPhoto(f, SHAPE)); if (r?.data) openThing({ value: { ...Object.fromEntries(Object.entries(r.data).filter(([, v]) => v)), proof: [r.photo] } });
}
export function Warranty({ tabs }) {
  const all = covered(), live = all.filter((x) => x.until >= today()), over = all.filter((x) => x.until < today()).reverse(), [show, setShow] = useState(false), soon = live.filter((x) => daysTo(x.until) < 90), far = live.filter((x) => daysTo(x.until) >= 90);
  const add = (size) => html`<${Btn} kind="primary" size=${size} icon="camera" onClick=${addCover}>拍保固卡</${Btn}>`, more = () => [{ label: '自己填一筆', icon: 'plus', run: () => openThing({ value: { bought: today() } }) }, { label: '財產清單', icon: 'clipboard-list', run: openWorth }, '-', { label: '提醒', icon: 'bell', run: openReminders }];
  const row = (x) => html`<li key=${x.id}><a href=${'#/things/' + x.id}>${photoOf(x) ? html`<${Img} id=${photoOf(x)} />` : html`<span class="bx-no"><${Icon} n="shield-check" /></span>`}<span><b>${x.title}</b><${Cover} x=${x} /></span>${(x.proof || []).length > 0 && html`<${Icon} n="paperclip" class="bx-clip" />`}</a></li>`;
  return html`<${Page} title="收納盒" tabs=${tabs} actions=${all.length > 0 && add('s')} more=${more} class="bx">${!all.length ? html`<${Empty} icon="shield-check" title="保固書拍下來，紙本就能收起來" text="到期前 30 天和 7 天會提醒你，還來得及送修。" action=${add('m')} />` : html`
    ${soon.length > 0 && html`<section class="bx-sec"><h2>三個月內到期</h2><ul class="bx-covers">${soon.map(row)}</ul></section>`}${far.length > 0 && html`<section class="bx-sec"><h2>還在保固</h2><ul class="bx-covers">${far.map(row)}</ul></section>`}
    ${over.length > 0 && html`<section class="bx-sec"><button type="button" class="bx-fold" aria-expanded=${show} onClick=${() => setShow(!show)}>過了保固 ${over.length} 樣<${Icon} n=${show ? 'chevron-up' : 'chevron-down'} /></button>${show && html`<ul class="bx-covers">${over.map(row)}</ul>`}</section>`}`}</${Page}>`;
}

// ---------- 財產清單：保險、報稅、搬家估價用得到 ----------
const cell = (s) => { const t = String(s ?? ''), safe = /^[=+\-@]/.test(t) ? "'" + t : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function worthCSV() {
  const rows = things.all().map((t) => { const w = worthOf(t, today()); return [t.title, qtyText(t) || 1, t.where, t.bought, t.shop, t.price, w?.amount, w ? (w.how === 'own' ? '自己填的' : '粗估') : '', t.serial, t.until]; });
  return '\ufeff' + [['名稱', '數量', '位置', '買的日期', '哪裡買的', '買的價格', '現在大概值', '怎麼來的', '序號', '保固到'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
const openWorth = () => sheet(() => html`<${Worth} />`, { title: '財產清單', size: 's' });
function Worth() {
  const all = things.all().map((t) => ({ t, w: worthOf(t, today()) })), known = all.filter((x) => x.w?.amount), groups = [...groupBy(known, (x) => x.t.cat || 'misc')].map(([k, l]) => ({ name: CATS.find((c) => c.v === k)?.label || '其他', n: l.length, total: sum(l, (x) => x.w.amount) })).sort((a, b) => b.total - a.total);
  return html`<div class="bx-worth"><p><small>有填價格的 ${known.length} 樣，現在大概值</small><b>${money(sum(known, (x) => x.w.amount)) || 'NT$0'}</b></p>${groups.map((g) => html`<div key=${g.name}><span>${g.name}</span><small>${g.n} 樣</small><em>${money(g.total)}</em></div>`)}<p class="lf-note">沒填現值的，照買的價格和用了多久粗估，只能當參考。另外 ${all.length - known.length} 樣沒有價格，沒算進來。</p><${Btn} block icon="download" onClick=${() => { download(worthCSV(), `財產清單 ${today()}.csv`, 'text/csv'); toast('存好了，可以用試算表打開'); }}>下載試算表</${Btn}></div>`;
}

export const openReminders = () => sheet(() => html`<${Prefs} />`, { title: '收納盒的提醒', size: 's' });
function Prefs() {
  const on = settings.get('things.remind', true);
  return html`<div class="lf-form"><div class="lf-full"><${Field} label="保固快到期、東西該還的時候提醒" row><${Toggle} on=${on} label="提醒" onChange=${(v) => settings.set('things.remind', v)} /></${Field}></div>${on && html`<div class="lf-full"><${Field} label="什麼時候提醒" hint="保固在到期前 30 天和 7 天各說一次"><${TimeField} value=${settings.get('things.remindAt', '10:10')} label="提醒時間" onChange=${(v) => v && settings.set('things.remindAt', v)} /></${Field}></div>`}</div>`;
}
