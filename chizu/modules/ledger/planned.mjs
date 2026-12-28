import {textFilter} from './text-filter.mjs';
import {tr} from '../../core/lang.mjs';
import {html,useState} from '../../core/lib.mjs';
import {usePane} from '../../core/router.mjs';
import {today,fmtShort,fmtDate,addDays} from '../../core/time.mjs';
import {Btn,Icon,IconBtn,Seg,Search,useMore} from '../../core/ui.mjs';
import {CatIcon,Entry,iconFor} from './parts.mjs';
import {openEntry} from './form.mjs';
import {openSub} from './fixed.mjs';
import {openOne} from './subs.mjs';
import {editPlan,payPlan} from './scheduled-form.mjs';
import {cycleText,expected} from './scheduled.mjs';
import {openUtility} from './utilities.mjs';
import {bookOf} from './split.mjs';
import {openPrefs} from './manage.mjs';
import {netPosition} from './position.mjs';
import * as L from './data.mjs';

const role=s=>L.asOf(s)==='sub'?'訂閱':L.asOf(s)==='plan'?'分期':s.service||(s.type==='in'?'收入':'生活費用');
const when=s=>s.next?fmtShort(s.next)+(s.paused?' · 已暫停':s.next<today()?' · 已逾期':s.next===today()?' · 今天':''):'已結束';
function PlanLine({s}){
  const account=L.accOf(s.account),on=L.live(s);
  const edit=()=>s.service?editPlan(s.type,s):L.asOf(s)==='fixed'?openSub(s.id):openOne(s.id);
  return html`<article class="le-plan-row">
    <div class="le-draft-title"><${CatIcon} c=${iconFor(s)}/>
      <div><strong translate=${s.title?'no':null}>${L.nameOf(s)}</strong><small>${role(s)===L.nameOf(s)?cycleText(s):role(s)+' · '+cycleText(s)}</small></div>
      <b>${account?.hide?'••••':L.fmt(expected(s),s.currency)}</b>
    </div>
    <small>${when(s)} · ${account?.title||'未指定帳戶'}${s.autoBlocked?' · 請核對這筆安排':s.auto?' · 自動記錄':''}</small>
    <div class="le-acts">
      <${Btn} size="s" kind="plain" onClick=${edit}>${L.asOf(s)==='fixed'?'編輯':'詳情'}</${Btn}>
      ${on&&html`<${Btn} size="s" icon="check" onClick=${()=>payPlan(s)}>${s.type==='in'?'登記入帳':'登記繳費'}</${Btn}>`}
    </div>
  </article>`;
}

function HistoryLine({e}){
  const n=e.plannedAmount;
  return html`<article class="le-history-line">
    <${Entry} e=${e} day/>
    ${n!=null&&html`<small>${e.plannedDate} · 預計 ${L.fmt(n,e.currency)}
      ${L.veiled()?'':n===e.amount?' · 一致':' · 差額 '+L.fmt(e.amount-n,e.currency)}</small>`}
  </article>`;
}

function PlanList({type}){
  const [mode,choose]=useState('due'),[q,setQ]=useState('');
  const income=type==='in',match=textFilter(q);
  const filter=x=>!match||match([L.nameOf(x),L.accOf(x.account)?.title,x.note,x.service],x.date,x.next);
  const list=mode==='history'?L.pick({type}).filter(e=>e.fixId&&!e.refundOf&&filter(e)):
    L.subs().filter(s=>s.type===type&&(mode==='all'||L.live(s))&&filter(s))
      .sort((a,b)=>+L.live(b)- +L.live(a)||(a.next||'9999').localeCompare(b.next||'9999'));
  const [n,more]=useMore(list.length,20);
  return html`<div class="le-main le-plan-list">
    <${Seg} label="收支狀態" value=${mode} onChange=${choose} block
      options=${[{v:'due',label:income?'待入帳':'待繳費'},{v:'all',label:'全部安排'},{v:'history',label:income?'歷史入帳':'歷史帳單'}]}/>
    ${(q||list.length>4)&&html`<${Search} value=${q} placeholder="名稱、帳戶、備註" onInput=${setQ}/>`}
    <section class="le-card">
      <header><h2>${mode==='history'?'實際紀錄':income?'收入安排':'生活繳費'}</h2><small>${list.length} 筆</small></header>
      ${list.slice(0,n).map(x=>mode==='history'?html`<${HistoryLine} key=${x.id} e=${x}/>`:html`<${PlanLine} key=${x.id} s=${x}/>`)}
      ${!list.length&&html`<p class="cz-dim">${q?'沒有符合的項目。':mode==='history'?'完成登記後，這裡會列出計畫和實際金額。':income?
        '為薪資、兼職或零用錢設定預計入帳日。':'可以加入房租、水電和網路費。已建立的訂閱和分期也會在這裡。'}</p>`}
      ${more}
    </section>
    <p class="cz-dim">只管理收付紀錄與提醒，不會扣款。提醒依「我的」設定及裝置通知權限顯示。</p>
  </div>`;
}

// 欠款總額是完整負餘額。信用卡本期應繳另標，才不會把未出帳刷卡當成即將到期。
function paymentRow(r){
  if(r.order)return {...r,icon:'shopping-bag',hint:'未付款訂單'};
  if(!r.accountType)return {...r,icon:'users',name:(r.book?bookOf(r.book)?.title:r.who)||r.name,hint:r.group};
  const a=L.accOf(r.id);
  if(a?.type!=='card')return {...r,icon:L.accIcon(a),hint:a?.type==='due'?'應付款項':'帳戶負餘額',due:a?.loan?.due};
  const b=L.billOf(a),due=b?.left>0?b.due:null;
  let hint='請設定結帳與繳款日';
  if(b?.due)hint=due?'本期'+(b.left!==-r.amount&&!r.hidden&&!L.veiled()?' '+L.fmt(b.left,r.currency):''):'未出帳';
  return {...r,icon:'credit-card',hint,due,route:'credit?id='+r.id};
}

function Payables({position,go}){
  const pane=usePane(),{worth,splitMiss}=position;
  const list=position.rows.filter(r=>r.amount<0).map(paymentRow)
    .sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
  const [n,more]=useMore(list.length,24);
  const miss=list.filter(r=>r.value==null).length+splitMiss+position.rows.reduce((n,r)=>n+(r.miss||0),0);
  const residual=L.round(worth.minus-list.reduce((s,r)=>s+L.round(-(r.value||0)),0));
  return html`<section class="le-card le-bill-credit">
    <header><h2>待支付款項</h2><b>${L.fmt(worth.minus)}</b></header>
    <small>${list.length?'淨資產已扣除這些款項。':'目前沒有待付款。'}固定費用另列預估。</small>
    ${L.missingEntries()&&html`<small>未計入上鎖帳本的交易</small>`}
    ${miss>0&&html`<button type="button" class="le-link" onClick=${openPrefs}>${miss} 筆缺少匯率，未計入合計</button>`}
    ${list.slice(0,n).map(r=>{
      const due=r.due?' · '+tr('到期日 '+fmtShort(r.due)):'',local=r.value!=null;
      const foreign=local&&r.currency!==L.base()&&!r.hidden&&!L.veiled();
      return html`<button type="button" class="le-row" key=${r.id} onClick=${()=>pane.go('#/ledger/'+r.route)}>
        <${Icon} n=${r.icon}/><span class="le-row-t"><b translate="no">${r.name}</b><small>${tr(r.hint)}${due}</small></span>
        <span class="le-pay-amount">
          <b>${r.hidden?'••••':local?L.fmt(-r.value):L.fmt(-r.amount,r.currency)}</b>
          ${!local?html`<small>未換算</small>`:foreign&&html`<small>${L.fmt(-r.amount,r.currency)}</small>`}
        </span>
      </button>`;
    })}
    ${more}
    ${residual!==0&&!L.veiled()&&!list.some(r=>r.hidden)&&html`<small>匯率換算尾差 ${L.fmt(residual)}</small>`}
    <div class="le-acts">
      <${Btn} size="s" kind="plain" onClick=${()=>go('credit')}>信用卡帳單</${Btn}>
      <${Btn} size="s" kind="plain" onClick=${()=>go('dues')}>借還款</${Btn}>
      <${Btn} size="s" kind="plain" onClick=${()=>go('accounts')}>資產明細</${Btn}>
    </div>
  </section>`;
}

export function Bills({at,payable}){
  const pane=usePane(),go=(k,q)=>pane.go(at(k,q)),position=netPosition(),active=L.subs().filter(s=>s.type==='out'&&L.live(s));
  const due=active.filter(s=>s.next<=today());
  const outstanding=html`<${Payables} position=${position} go=${go}/>`;
  const upcoming=L.ahead(today(),addDays(today(),29)).filter(r=>r.sub.type==='out');
  const next=L.total(upcoming.map(({sub:s,date})=>({...s,amount:expected(s,date)})));
  return html`<div class="le-planned">
    <div class="le-main">
      ${payable&&outstanding}
      <section class="le-card le-worth le-plan-summary">
        <header><h2>未來 30 天 · 排定費用</h2><${IconBtn} n="chart-line" label="未來現金流" onClick=${()=>go('forecast')}/></header>
        <p class="le-big">${L.fmt(next.out)}</p>
        <small>含今天起的生活費、訂閱和分期。到期未登記 ${due.length} 項。${next.miss?next.miss+' 筆缺匯率。':''}</small>
        <div class="le-acts"><${Btn} size="s" icon="repeat" onClick=${()=>go('fixed',{t:'sub'})}>訂閱管家</${Btn}>
          <${Btn} size="s" icon="calendar-days" onClick=${()=>go('fixed',{t:'plan'})}>分期紀錄</${Btn}>
          <${Btn} size="s" icon="bell" onClick=${()=>pane.go('#/settings/alerts')}>提醒</${Btn}></div>
      </section>
      ${!payable&&outstanding}
    </div>
    <${PlanList} type="out"/>
  </div>`;
}

function IncomeMonth({m,at}){
  const pane=usePane(),[from,to]=L.monthSpan(m),[p0,p1]=L.monthSpan(L.stepMonth(m,-1));
  const list=L.pick({type:'in',from,to}).filter(e=>!e.refundOf);
  const total=L.total(list),prev=L.total(L.pick({type:'in',from:p0,to:p1}).filter(e=>!e.refundOf));
  const planned=L.ahead(from,to).filter(({sub})=>sub.type==='in'),t=L.total(planned.map(({sub:s,date})=>({...s,amount:expected(s,date)})));
  const group=new Map(),calendar=new Map();
  function put(date,x){
    if(!calendar.has(date))calendar.set(date,[]);
    calendar.get(date).push(x);
  }
  for(const e of list){
    const key=e.service||L.catOf(e.category,'in').name;
    if(!group.has(key))group.set(key,[]);
    group.get(key).push(e);
    put(e.date,{e});
  }
  for(const {sub:s,date} of planned)put(date,{s,date});
  const bySource=[...group].map(([name,rows])=>({name,n:rows.length,amount:L.total(rows).in})).sort((a,b)=>b.amount-a.amount);
  const dates=[...calendar.keys()].sort(),[n,more]=useMore(dates.length,12);
  const missing=prev.miss+total.miss+t.miss;
  return html`<div class="le-main">
    <section class="le-card le-worth le-plan-summary">
      <header><h2>這個月已入帳</h2><${IconBtn} n="chart-line" label="未來現金流" onClick=${()=>pane.go(at('forecast'))}/></header>
      <p class="le-big">${L.fmt(total.in)}</p>
      <dl class="le-dl"><div><dt>上月收入</dt><dd>${L.fmt(prev.in)}</dd></div>
        <div><dt>較上月</dt><dd>${L.fmt(total.in-prev.in)}</dd></div><div><dt>尚待入帳</dt><dd>${L.fmt(t.in)}</dd></div></dl>
      ${missing>0&&html`<p class="cz-dim">${missing} 筆未換算，未加入統計。</p>`}
      <div class="le-acts"><${Btn} size="s" icon="plus" onClick=${()=>openEntry({type:'in'})}>記收入</${Btn}>
        <${Btn} size="s" icon="clock" onClick=${()=>openUtility('work')}>工時計算</${Btn}>
        <${Btn} size="s" icon="file-check" onClick=${()=>pane.go(at('dues',{t:'claims'}))}>報銷中心</${Btn}></div>
    </section>
    ${bySource.length>0&&html`<section class="le-card le-income-group">
      <header><h2>來源分布</h2><small>${list.length} 筆</small></header>
      ${bySource.map(g=>html`<div key=${g.name}>
        <span>${g.name} · ${g.n} 筆</span><b>${L.fmt(g.amount)}</b>
        ${total.in>0&&!L.veiled()&&html`<progress aria-label=${g.name} max=${total.in} value=${g.amount}/>`}
      </div>`)}
    </section>`}
    <section class="le-card le-income-calendar">
      <header><h2>收入日曆</h2><small>${fmtShort(from)} – ${fmtShort(to)}</small></header>
      ${!dates.length&&html`<small>這個月還沒有收入或預計入帳。</small>`}
      ${dates.slice(0,n).map(d=>html`<div key=${d}><small>${fmtDate(d)}</small>
        ${calendar.get(d).map(({e,s,date})=>e?html`<${Entry} key=${e.id} e=${e}/>`:html`
          <div class="le-review-check" key=${s.id}><span>${s.title} · 預計</span><b>${L.fmt(expected(s,date),s.currency)}</b></div>`)}
      </div>`)}
      ${more}
    </section>
  </div>`;
}
export function Income({m,at}){
  return html`<div class="le-planned"><${IncomeMonth} m=${m} at=${at}/><${PlanList} type="in"/></div>`;
}
