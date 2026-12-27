// 看診：下一次放最上面，看完的留著當紀錄。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, toDate, fmtRelDay, weekday, WEEK } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { draftExpense } from '../living/common.mjs';
import { Btn, confirm, Check, Empty, IconBtn, menu, toast, usePress, cx } from '../../core/ui.mjs';
import * as H from './data.mjs';
import { openVisit } from './forms.mjs';

const YEAR = () => new Date().getFullYear();
// 由本人開啟一筆新的草稿，醫師、地點、提問、備註與健康紀錄編號全部留在健康模組。
async function medicalCharge(v){
  const ok=await confirm({title:'在起司錢包記看診費？',
    text:'只帶入日期與「醫療費用」。你可以修改金額、日期和名稱，儲存後依錢包的隱私設定處理。',
    ok:'填寫費用'});
  if(!ok)return;
  if(v.date>today()||store.get(v.id)!==v)return toast('看診紀錄有變動，請重新選擇。');
  await draftExpense('醫療費用','health',v.date);
}
function One({ v, big }) {
  const t = toDate(v.date), opt = (at) => menu(at, [{ label: '改內容', icon: 'pencil', run: () => openVisit(v.id) }, { label: '照這次再約', icon: 'copy', run: () => openVisit(null, { title: v.title, place: v.place, doctor: v.doctor }) }, ...(isOn('ledger')&&v.date<=today()?[{label:'記看診費',icon:'wallet',run:()=>medicalCharge(v)}]:[]), '-', { label: '刪除', icon: 'trash', danger: true, run: () => { store.remove([v.id], { label: '刪除看診紀錄' }); toast('移到垃圾桶', { undo: true, icon: 'trash' }); } }], { title: v.title || '看診' }), press = usePress(opt, (e) => { if (!e.target.closest('.cz-ck,.cz-ib,label')) openVisit(v.id); });
  return html`<article class=${cx('he-visit', big && 'is-big')} ...${press}><div class="he-v-d"><b>${t.getDate()}</b><span>${t.getFullYear() !== YEAR() ? t.getFullYear() + ' 年 ' : ''}${t.getMonth() + 1} 月<br />星期${WEEK[weekday(v.date) % 7]}</span></div><div class="he-v-t"><h3>${v.title || '看診'}</h3><p>${[v.time, v.place, v.doctor].filter(Boolean).join('・') || (big ? '還沒寫時間和地點' : '')}</p>${v.note && html`<p class="he-v-n">${v.note}</p>`}${v.asks?.length > 0 && html`<ul>${v.asks.map((a, i) => html`<li key=${i}><${Check} size="s" on=${a.done} label=${a.text} onChange=${(done) => store.update(v.id, (o) => { o.asks[i].done = done; }, { label: '勾掉要問的' })} /><span class=${a.done ? 'is-done' : ''}>${a.text}</span></li>`)}</ul>`}</div>${big && html`<span class="he-v-w">${fmtRelDay(v.date)}</span>`}<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => opt(e.currentTarget)} /></article>`;
}
export function Visits() {
  const T = today(), all = H.visits(), next = all.filter((v) => v.date >= T), past = all.filter((v) => v.date < T).reverse();
  if (!all.length) return html`<${Empty} icon="stethoscope" title="還沒有看診紀錄" text="記下時間、要問醫生的事，前一天提醒你。" action=${html`<${Btn} kind="primary" onClick=${() => openVisit()}>加看診</${Btn}>`} />`;
  return html`<div class="he-visits">${next.map((v, i) => html`<${One} key=${v.id} v=${v} big=${!i} />`)}${past.length > 0 && html`<h2>看過的</h2>${past.map((v) => html`<${One} key=${v.id} v=${v} />`)}`}</div>`;
}
