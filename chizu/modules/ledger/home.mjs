// 起司錢包。總覽只讀取個人份額，圖表和文字共用同一個結算期間。
import {viewImports,openAccount} from './deferred.mjs';
import { html, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today, daysOf, fmtDate } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, Icon } from '../../core/ui.mjs';
import * as L from './data.mjs';
import {shortSign,homePrice} from './short-price.mjs';
export {homePrice};
import { bookShut } from './lock.mjs';
import { books } from './split.mjs';
import { openPrefs } from './manage.mjs';
import { chooseCurrency } from './currency-select.mjs';
import { selectBase } from './base-change.mjs';
import { netPosition } from './position.mjs';
import { QuickTools } from './toolbox.mjs';
import { MoneyPickup, selectWalletFiles } from './launch.mjs';
import { suggestions } from './rule-data.mjs';
import { pending } from './review-data.mjs';
import { digits } from './currencies.mjs';
import { Capture } from './capture.mjs';
import { Bar, Due, Entry, MonthNav } from './parts.mjs';

export const sections = [
  ['list', '記帳中心', 'receipt'], ['fixed', '訂閱管家', 'repeat', {t:'sub'}],
  ['funds', '起司存錢罐', 'piggy-bank'], ['journal', '消費手帳', 'notebook-pen'],
  ['items', '物品管理', 'boxes'], ['books', '多人分帳', 'users'],
  ['costs', '專案成本', 'chart-column'], ['desk', 'AI 財務工作台', 'sparkles']
];

function Trend({ from, to, rows }) {
  const byDate = new Map(L.byDay(rows)), days = daysOf(from, to < today() ? to : today());
  let spent = 0;
  const series = days.map(d => (spent += L.total(byDate.get(d) || []).out));
  if (series.length < 2 || !spent || L.veiled()) return null;
  const max = Math.max(0, ...series), min = Math.min(0, ...series);
  const points = series.map((n,i) => `${i*160/(series.length-1)},${48-(n-min)*42/(max-min)}`).join(' ');
  return html`<div class="le-trend"><svg viewBox="0 0 160 52" aria-hidden="true">
    <polygon points=${`0,52 ${points} 160,52`} fill="currentColor" opacity=".1"/>
    <polyline points=${points} stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" />
  </svg><small>累計支出</small></div>`;
}

function TotalAmount({amount}){
  const c=L.base(),symbol=shortSign(c);
  const n=digits(c);
  const [whole,fraction]=L.veiled()?['••••']:Math.abs(L.round(amount)).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}).split('.');
  return html`<b class=${(amount<0&&!L.veiled()?'is-neg ':'')+(whole.length>8?'is-long':'')}>${amount<0&&!L.veiled()?'−':''}${symbol}${whole}${fraction&&html`<span class="le-decimals">.${fraction}</span>`}</b>`;
}
// 量同一排數字的實際寬度。切換成直排後仍依原欄寬判斷，避免縮放時來回跳動。
function useSummaryFit(){
  const ref=useRef();
  useLayoutEffect(()=>{
    const card=ref.current, head=card.querySelector('header');
    const gross=card.querySelector('.le-gross'), flow=card.querySelector('dl');
    const range=document.createRange();
    function textWidth(el){
      // 小數部分字級不同，逐個文字節點量，已經換行的片段也算入。
      const nodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      let total=0;
      for(let node=nodes.nextNode();node;node=nodes.nextNode()){
        range.selectNodeContents(node);
        for(const rect of range.getClientRects())total+=rect.width;
      }
      return Math.ceil(total);
    }
    function fit(){
      if(!card.isConnected||!head.clientWidth)return;
      const width=head.clientWidth;
      const net=textWidth(card.querySelector('.le-total-link b'));
      const assets=gross&&Array.from(gross.querySelectorAll('b')).some(el=>textWidth(el)>(width-60)/2);
      const count=flow.children.length;
      const inner=flow.clientWidth-parseFloat(getComputedStyle(flow).paddingLeft)*2;
      const rows=!flow.hidden&&Array.from(flow.children).some(el=>textWidth(el.lastElementChild)>(inner-10*(count-1))/count-11);
      card.classList.toggle('le-wide-net',net>width*.6);
      gross?.classList.toggle('is-rows',!!assets);
      flow.classList.toggle('is-rows',rows);
    }
    fit();
    let frame=0;
    const watch=new ResizeObserver(()=>{
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;fit();});
    });
    watch.observe(head);
    for(const el of card.querySelectorAll('b,dd'))watch.observe(el);
    return ()=>{watch.disconnect();cancelAnimationFrame(frame);};
  });
  return ref;
}
function Balance({ list, m, goM, go }) {
  const summary=useSummaryFit();
  const [from,to]=L.monthSpan(m), t=L.total(list), b=L.budgetOf('all',m), veil=L.veiled();
  const {worth}=netPosition(), asset=m===L.monthKey();
  const total=asset?worth.n:t.net;
  const first=asset&&!worth.plus&&!worth.minus&&!worth.miss&&!L.accounts().some(a=>!L.isPoint(a.currency));
  const compact=asset&&settings.get('ledger.compact',true);
  const repeated=!b&&L.duplicateBudgets().some(([cat])=>cat==='all');
  return html`<section class="le-sum le-balance" ref=${summary}>
    <header><span lang="en">CHEESE MONEY</span><${MonthNav} compact m=${m} go=${goM} /></header>
    <div class="le-balance-main">
      <div><p>${asset?'淨資產':'結餘'}${veil?
          html`<span class="le-base-code" lang="en" translate="no">${L.base()}</span>`:
          html`<button type="button" class="le-base-code" title="切換主要幣別" aria-label=${`切換主要幣別 ${L.base()}`} aria-haspopup="dialog"
            onClick=${()=>chooseCurrency(L.base(),selectBase)}><span lang="en" translate="no">${L.base()}</span><${Icon} n="caret-down"/></button>`}<${IconBtn} n=${veil?'eye-off':'eye'} label=${veil?'顯示金額':'遮住金額'} size="s" onClick=${()=>settings.set('ledger.veil',veil?undefined:true)} /></p>
        <button type="button" class="le-total-link" onClick=${()=>go(asset?'accounts':'list')}>
          <${TotalAmount} amount=${total}/>
        </button></div>
      <${Trend} rows=${list} from=${from} to=${to} />
    </div>
    ${asset&&html`<div class="le-gross">
      ${first?html`<button type="button" class="le-first-account" onClick=${()=>openAccount()}>
        <small>資產</small><b><${Icon} n="plus"/>加帳戶</b>
      </button>`:html`<button type="button" onClick=${()=>go('accounts')}><small>資產</small><b>${homePrice(worth.plus)}</b></button>`}
      <button type="button" title="待付款" onClick=${()=>go('bills',{t:'payable'})}>
        <small>${compact?html`<span class="le-due-short" role="img" aria-label="待付款"><${Icon} n="clock"/><span>款</span></span>`:'待付款'}</small>
        <b>${homePrice(worth.minus)}</b>
      </button>
      <button type="button" class="le-fold" aria-expanded=${String(!compact)}
        aria-label=${compact?'展開收支':'收起收支'} title=${compact?'展開收支':'收起收支'}
        onClick=${()=>settings.set('ledger.compact',compact?false:undefined)}><${Icon} n="caret-down"/></button>
    </div>`}
    <dl hidden=${compact}><div><dt>收入</dt><dd>${homePrice(t.in)}</dd></div><div><dt>支出</dt><dd>${homePrice(t.out)}</dd></div>
      ${asset&&html`<div><dt>結餘</dt><dd>${homePrice(t.net)}</dd></div>`}
    </dl>
    ${asset&&worth.miss>0&&html`<button type="button" class="le-link" onClick=${openPrefs}>尚有 ${worth.miss} 筆資產或分帳缺少匯率</button>`}
    ${books().some(bookShut) && html`<small class="cz-dim">未計入上鎖帳本的交易</small>`}
    ${L.first()!==1 && html`<small class="cz-dim">${fmtDate(from)} – ${fmtDate(to)}</small>`}
    ${L.missingPlans().length>0 && html`<button type="button" class="le-link" onClick=${openPrefs}>有預算或目標無法換算，請核對匯率與金額精度。</button>`}
    ${t.miss > 0 && html`<button type="button" class="le-link" onClick=${openPrefs}>有 ${t.miss} 筆外幣還沒設匯率，沒有算進來</button>`}
    <button type="button" class="le-budget-link" onClick=${()=>go('budget')}>
      <span><${Icon} n="wallet"/><span class="le-b-label">${b||repeated?'預算':'設定預算'}</span><span class="sp"/><span>${b?(veil?'••••':b.miss?'待核對匯率':(b.over?'超過 ':'剩餘 ')+homePrice(Math.abs(b.left))):repeated?'核對重複預算':'每月與分類額度'}</span><${Icon} n="caret-right"/></span>
      ${b && !b.miss && !veil && html`<${Bar} b=${b} thin /><small class="le-allowance">
        <span>${homePrice(b.used)} / ${homePrice(b.amount)}</span>
        ${b.day!=null&&html`<span>日均可用 ${homePrice(b.daily)}</span>`}
      </small>`}
    </button>
  </section>`;
}

function Breakdown({ list, go }) {
  // 跨月退款可能讓某類小於零，圖例的分母只取正的類別，避免比例超過一圈。
  const cats = L.byCat(list), total = cats.reduce((n,c)=>n+c.amount,0), groups=cats.slice(0,4);
  if (cats.length>4) groups.push({cat:{name:'其餘分類',tint:'gray'},amount:cats.slice(4).reduce((n,g)=>n+g.amount,0)});
  let at=0;
  const segments=groups.map(({cat,amount})=>{
    const start=at;
    at+=amount/total*100;
    return `var(--${cat.tint}) ${start}% ${at}%`;
  });
  return html`<section class="le-card le-dist">
    <header><h2>消費分布</h2><${Btn} kind="plain" size="s" onClick=${()=>go('stats')}>看統計</${Btn}></header>
    ${groups.length ? html`<div class="le-plot">
      ${!L.veiled() && html`<div class="le-ring" aria-hidden="true" style=${{background:`conic-gradient(${segments.join(',')})`}}><span>${cats.length} 類</span></div>`}
      <div>${groups.map(({cat,amount},i)=>html`<button type="button" key=${i} class=${'t-'+cat.tint} onClick=${()=>cat.id?go('list',{cat:cat.id}):go('stats')}>
        <i/><span>${cat.name}</span><b>${homePrice(amount)}</b></button>`)}</div>
    </div>`:html`<p class="cz-dim">記下支出後，這裡會依分類顯示金額和占比。</p>`}
  </section>`;
}

function Assistant({go}){
  const plans=L.waitingPlans(),count=pending().length+plans.length,card=L.cardNotices().length;
  const matched=suggestions().length;
  const reminders=card?[card+' 筆卡費待核對']:[];
  return html`<section class="le-card le-assistant">
    <header><h2><${Icon} n="sparkles"/>芝芝財務助手</h2>
      <${Btn} size="s" kind="plain" onClick=${()=>go('desk')} iconEnd="caret-right">查帳</${Btn}>
    </header>
    <button type="button" onClick=${()=>go('review')}><${Icon} n="inbox"/>
      <span>${count?'有 '+count+' 筆帳單等待確認':'查看待確認帳單'}</span><${Icon} n="caret-right"/></button>
    ${matched>0&&html`<button type="button" onClick=${()=>go('rules')}><${Icon} n="workflow"/>
      <span>有 ${matched} 項財務規則建議</span><${Icon} n="caret-right"/></button>`}
    ${reminders.length>0&&html`<button type="button" onClick=${()=>go('bills')}><${Icon} n="bell"/>
      <span>${reminders.join('、')}</span><${Icon} n="caret-right"/></button>`}
  </section>`;
}
export function Wallet({ m, goM, at, accounts, draft }) {
  const pane=usePane(), go=(tab,params)=>pane.go(at(tab,params)), [from,to]=L.monthSpan(m), list=L.pick({from,to});
  const split=pane.width>=760;
  const daily=m===L.monthKey()?list.filter(e=>e.date===today()):[], recent=daily.length?daily:list;
  return html`<div class="le-wallet">
    <div class="le-main">
      <${MoneyPickup}/>
      <${Balance} list=${list} m=${m} goM=${goM} go=${go}/>
      <${Capture} home draft=${draft} shortcuts=${html`<${QuickTools} at=${at}/>`} />
      <div class="le-homelinks">
        <${Btn} kind="plain" size="s" icon="book-open" onClick=${()=>go('books')}>我的帳本</${Btn}>
        <${Btn} kind="plain" size="s" icon="calendar-days" onClick=${()=>go('journal')}>消費日曆</${Btn}>
        <${Btn} kind="plain" size="s" icon="upload" onClick=${()=>selectWalletFiles('home')}>匯入帳單</${Btn}>
      </div>
      <${Assistant} go=${go}/>
      ${!split&&accounts}
      ${m===L.monthKey() && html`<${Due} money=${homePrice}/>`}
      <section class="le-card le-recent le-day">
        <header><h2>${daily.length?"今日帳單":"最近交易"}</h2><${Btn} kind="plain" size="s" iconEnd="caret-right" onClick=${()=>go('list')}>全部紀錄</${Btn}></header>
        ${recent.length?recent.slice(0,5).map(e=>html`<${Entry} key=${e.id} e=${e} money=${homePrice} day=${!daily.length} />`):html`<p class="cz-dim">這個月還沒有交易。試著輸入「午餐 120」。</p>`}
      </section>
    </div>
    <aside class="le-home-aside">
      <${Breakdown} list=${list} go=${go} />
      ${split&&accounts}
      <section class="le-card le-dir">
        <header><h2>錢包工具</h2><${Btn} kind="plain" size="s" icon="history" onClick=${()=>viewImports()}>匯入紀錄</${Btn}></header>
        <nav aria-label="錢包工具">${sections.map(([tab,name,icon,q])=>html`<button key=${tab} type="button" onClick=${()=>go(tab,q)}><${Icon} n=${icon}/><span>${name}</span></button>`)}</nav>
      </section>
    </aside>
  </div>`;
}
