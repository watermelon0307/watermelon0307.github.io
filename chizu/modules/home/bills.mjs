// 帳單：家裡接下來要付的錢。資料就是記帳的固定收支、訂閱和信用卡，這裡付了，記帳那邊也會多一筆。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Icon, Page, menu, prompt, toast } from '../../core/ui.mjs';
import { openBill } from '../ledger/bills.mjs';
import { ahead, pay, pending, skip } from '../ledger/plan.mjs';
import { money } from '../ledger/money.mjs';
import { rates } from '../ledger/data.mjs';
import { costOf } from '../ledger/sums.mjs';
import { attempt, daysTo, shortDate } from './life/kit.mjs';

const ICON = [[/水費|水$/, 'droplet'], [/電費|電$/, 'zap'], [/瓦斯|天然氣/, 'flame'], [/房租|租金|房貸/, 'house'], [/網路|寬頻|Wi-?Fi/i, 'wifi'], [/電話|手機|電信/, 'smartphone'], [/管理費/, 'building-2'], [/保險|保費/, 'shield-check'], [/稅/, 'landmark'], [/學費|補習/, 'graduation-cap'], [/停車/, 'car']];
const iconFor = (d) => (d.what === 'card' ? 'credit-card' : d.what === 'sub' ? 'repeat' : ICON.find(([re]) => re.test(d.title))?.[1] || 'receipt');
/** 水電這種每次不一樣的，付的時候問一下金額 */
async function payIt(d) {
  let amount = d.amount; if (!(amount > 0) || d.item?.varies) { const t = await prompt({ title: `${d.title}這次多少？`, value: amount ? String(amount) : '', placeholder: '1280', ok: '付了' }); if (t === null) return; amount = Number(String(t).replace(/[^\d.]/g, '')); if (!(amount > 0)) { toast('寫個金額，才能記進帳本', { tone: 'warn' }); return; } }
  attempt(() => pay(d, { amount, date: today() }), `付了 ${money(amount, d.currency)}，記進帳本了`);
}
function Bill({ d, due }) {
  const n = daysTo(d.date), open = (e) => menu(e.currentTarget, [{ label: '付了', icon: 'check', run: () => payIt(d) }, { label: '這次跳過', icon: 'skip-forward', run: () => attempt(() => skip(d), '跳過這一次') }, d.what === 'bill' && { label: '修改', icon: 'pencil', run: () => openBill(d.item) }].filter(Boolean), { title: d.title });
  return html`<li class=${due ? 'is-due' : ''}><button type="button" class="hm-bill" onClick=${open}><time><b>${+d.date.slice(8)}</b><small>${+d.date.slice(5, 7)} 月</small></time><${Icon} n=${iconFor(d)} /><span><b>${d.title}</b><small>${n < 0 ? `晚了 ${-n} 天` : n === 0 ? '今天' : n === 1 ? '明天' : `${n} 天後`}${d.what === 'sub' ? '・訂閱' : d.what === 'card' ? '・信用卡' : ''}</small></span><em>${d.amount ? money(d.amount, d.currency) : '金額不一定'}</em></button>${due && html`<${Btn} size="s" onClick=${() => payIt(d)}>付了</${Btn}>`}</li>`;
}
export function Bills({ tabs }) {
  const out = (d) => d.type !== 'in', due = pending().filter(out), next = ahead(45).filter(out), all = [...due, ...next], month = today().slice(0, 7), r = rates(), sumOf = (l) => l.reduce((s, d) => s + (costOf(d, r) || 0), 0), now = all.filter((d) => d.date.slice(0, 7) <= month);
  const add = (size) => html`<${Btn} kind="primary" size=${size} icon="plus" onClick=${() => openBill()}>加一筆</${Btn}>`, more = () => [{ label: '記帳', icon: 'wallet', run: () => open('#/ledger') }, { label: '訂閱', icon: 'repeat', run: () => open('#/subs') }];
  const open = (h) => import('../../core/router.mjs').then((m) => m.go(h));
  return html`<${Page} title="家" tabs=${tabs} actions=${all.length > 0 && add('s')} more=${more}>${!all.length ? html`<${Empty} icon="receipt" title="接下來沒有要付的帳單" text="水電、房租、管理費加進來，到期前會提醒，付了也會自動記帳。" action=${add('m')} />` : html`
    <p class="hm-sum"><small>這個月還要付</small><b>${money(sumOf(now))}</b>${now.length > 0 && html`<span>${now.length} 筆</span>`}</p>
    ${due.length > 0 && html`<section class="hm-sec"><h2>該付了</h2><ul class="hm-bills">${due.map((d) => html`<${Bill} key=${d.key} d=${d} due />`)}</ul></section>`}
    ${next.length > 0 && html`<section class="hm-sec"><h2>接下來</h2><ul class="hm-bills">${next.map((d) => html`<${Bill} key=${d.key} d=${d} />`)}</ul></section>`}<p class="hm-quiet">這裡和「記帳」是同一份，在哪邊付都一樣。最近的一筆是 ${shortDate(all[0].date)}。</p>`}</${Page}>`;
}
