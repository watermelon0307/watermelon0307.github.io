import {HiddenForm} from './hidden-form.mjs';
import {checkedLabel} from './bank-model.mjs';
import { moneyValue } from './calc.mjs';
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, Field, Input, Select, Toggle, DateField, sheet, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { usePlanCheck } from './plan-form.mjs';
import { Bar,Entry } from './parts.mjs';
import { shut } from './lock.mjs';
import {books} from './split.mjs';
import {validDate} from './checks.mjs';
import {envelopes,envelopeOf,moveLimit,outlook,samePeriod,setExtra} from './allocation.mjs';

const periods=[{v:'day',label:'每日'}, {v:'week',label:'每週'}, {v:'month',label:'每月'}, {v:'year',label:'每年'}, {v:'range',label:'旅行或活動'}, {v:'all',label:'全期'}];
const text=(v,change,field,label,props={})=>html`<${Field} label=${label}><${Input} aria-label=${label} value=${v[field]??''} onInput=${s=>change({...v,[field]:s})} inputmode="decimal" ...${props}/></${Field}>`;
const label=o=>o.kind==='budget'?L.catOf(o.cat).name:o.title;

function Edit({o,main,close}){
  const check=usePlanCheck();
  const [v,change]=useState(()=>({amount:'',alert:80,period:'month',title:'',reserve:'',...o}));
  const [message,warn]=useState('');
  if(shut())return null;
  if(o&&L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const update=(k,x)=>change({...v,[k]:x});
  const projects=store.all('project',{archived:false}),available=books().filter(L.editable);
  const submit=()=>{
    if(!check(o)||o&&L.veiled())return;
    if(o&&(!L.editable(o)||store.peek(o.id)!==L.rawPlan(o)))return warn('預算已變更，請重新開啟。');
    const raw=String(v.alert).normalize('NFKC').trim();
    const alert=/^\d+$/.test(raw)?Number(raw):NaN;
    if(!Number.isInteger(alert)||alert<1||alert>100)return warn('提醒門檻請填 1 到 100 的整數。');
    if(main){
      const reserve=moneyValue(v.reserve,L.base())??0;
      if(!Number.isFinite(reserve)||reserve<0)return warn('請確認預留金額');
      store.update(o.id,{...(reserve!==(o.reserve||0)&&{reserve,reserveUnit:L.base()}),alert,carry:!!v.carry,keepFixed:!!v.keepFixed},{label:'調整月底預留'});
    } else {
      const amount=moneyValue(v.amount,L.base());
      if(!v.title.trim()||!(Number.isFinite(amount)&&amount>0))return warn('請填入信封名稱及正確額度');
      const range=v.period==='range';
      if(range&&(!validDate(v.from)||!validDate(v.to)||v.from>v.to))return warn('請選好旅行或活動的起迄日期。');
      if(v.bookId&&!available.some(b=>b.id===v.bookId))return warn('請確認帳本權限。');
      try{checkedLabel(v.title);checkedLabel(v.tag);}catch(e){return warn(e.message);}
      const data={title:v.title.trim(),...(amount!==o?.amount&&{amount,amountUnit:L.base()}),alert,period:v.period,cat:v.cat||null,
        from:range?v.from:null,to:range?v.to:null,bookId:v.bookId||null,projectId:v.projectId||null,tag:(v.tag||'').trim().replace(/^#/,'')};
      if(o)store.update(o.id,data,{label:'修改信封預算'});
      else store.create('envelope',data,{label:'新增信封預算'});
    }
    toast('已儲存預算設定',{undo:true});close();
  };
  return html`<form class="le-form" onSubmit=${e=>{e.preventDefault();submit();}}>
    ${main?html`
      <${Field} row label="預算結轉" hint="將有交易且匯率完整的上期剩餘基本額度帶到本期，只延續一期。">
        <${Toggle} label="預算結轉" on=${!!v.carry} onChange=${x=>update('carry',x)}/></${Field}>
      <${Field} row label="預留固定支出" hint="保留本期尚未扣款的固定支出、分期和訂閱。">
        <${Toggle} label="預留固定支出" on=${!!v.keepFixed} onChange=${x=>update('keepFixed',x)}/></${Field}>
      ${text(v,change,'reserve','另外保留的必要支出')}
    `:html`
      ${text(v,change,'title','信封名稱',{placeholder:'例如 每週午餐',inputmode:'text',maxlength:40})}
      ${text(v,change,'amount',`額度（${L.base()}）`)}
      <${Field} row label="統計週期"><${Select} label="統計週期" size="s" value=${v.period} options=${periods} onChange=${x=>update('period',x)}/></${Field}>
      ${v.period==='range'&&html`
        <${Field} row label="開始日"><${DateField} label="開始日" value=${v.from} onChange=${x=>update('from',x)}/></${Field}>
        <${Field} row label="結束日"><${DateField} label="結束日" value=${v.to} onChange=${x=>update('to',x)}/></${Field}>`}
      ${available.length>0&&html`<${Field} row label="指定帳本"><${Select} label="指定帳本" size="s" value=${v.bookId||''}
        options=${[{v:'',label:'依個人份額'},...available.map(b=>({v:b.id,label:titleOf(b)}))]} onChange=${x=>update('bookId',x)}/></${Field}>`}
      <${Field} row label="分類"><${Select} label="分類" size="s" value=${v.cat||''} options=${[{v:'',label:'所有支出'},...L.cats().map(c=>({v:c.id,label:c.name}))]} onChange=${x=>update('cat',x)}/></${Field}>
      ${projects.length>0&&html`<${Field} row label="專案"><${Select} label="專案" size="s" value=${v.projectId||''} options=${[{v:'',label:'不指定'},...projects.map(p=>({v:p.id,label:titleOf(p)}))]} onChange=${x=>update('projectId',x)}/></${Field}>`}
      ${text(v,change,'tag','交易標籤',{inputmode:'text',maxlength:40,placeholder:'例如 旅行'})}
      <p class="cz-dim">${v.bookId?'計入整本帳的支出，換算為 '+L.base()+'。':'使用個人分攤金額。'}只計入符合條件的支出。不同信封可以重疊，不影響帳戶餘額。</p>
    `}
    ${text(v,change,'alert','提醒門檻 (%)')}
    ${message&&html`<p role="alert" class="is-neg">${message}</p>`}
    <footer>${!main&&o&&html`<${Btn} kind="plain" onClick=${()=>{if(!check(o))return;store.remove(o.id);close();toast('已移除信封',{undo:true});}}>移除信封</${Btn}>`}
      <span class="sp"/><${Btn} type="submit" kind="primary">儲存設定</${Btn}></footer>
  </form>`;
}
function Move({close}){
  const check=usePlanCheck();
  const list=[...envelopes(),...[...L.budgets().values()].filter(o=>o.cat!=='all')];
  const [from,set]=useState(''), [to,target]=useState(''), [n,amount]=useState('');
  if(shut())return null;
  const a=list.find(x=>x.id===from), b=list.find(x=>x.id===to), value=moneyValue(n,L.base());
  const opts=list=>list.map(x=>({v:x.id,label:label(x),sub:L.fmt(x.amount)}));
  const save=()=>{
    if(!check(a,b))return;
    try {moveLimit(from,to,value);close();toast('調整完成',{undo:true});}
    catch(e){toast(e.message,{tone:'warn'});}
  };
  return html`<div class="le-form">
    <${Field} label="移出"><${Select} label="移出" value=${from} options=${opts(list)} onChange=${v=>{set(v);target('');}}/></${Field}>
    <${Field} label="移入" hint="可在兩項分類或兩個相同週期的信封間調整。"><${Select} label="移入" value=${to} options=${opts(list.filter(x=>x.id!==from && a&&x.kind===a.kind&&samePeriod(x,a)))} onChange=${target}/></${Field}>
    <${Field} label="要移多少"><${Input} aria-label="要移多少" inputmode="decimal" value=${n} onInput=${amount}/></${Field}>
    ${(value<0||Number.isNaN(value))&&html`<p role="alert" class="le-warn">請核對金額和幣別的小數位數</p>`}
    ${a&&b&&value>0&&html`<p>${label(a)} → ${L.fmt(a.amount-value)} · ${label(b)} → ${L.fmt(b.amount+value)}</p>`}
    <${Btn} kind="primary" disabled=${!a||!b||!(value>0&&a.amount>value)} onClick=${save}>確認調整</${Btn}>
  </div>`;
}

const edit=(o,main=false)=>sheet(({close})=>html`<${Edit} o=${o} main=${main} close=${close}/>`,
  {title:main?'月底預留與提醒':o?'修改信封':'新增信封',icon:'mail',size:'m'});
export function Envelopes({m}) {
  const list=envelopes(), available=[...L.budgets().values()].filter(b=>b.cat!=='all');
  const move=()=>sheet(({close})=>html`<${Move} close=${close}/>`,{title:'調整額度',size:'s'});
  return html`<section class="le-card">
    <header><h2>信封預算</h2><${Btn} size="s" icon="plus" kind="plain" onClick=${()=>edit()}>新增信封</${Btn}></header>
    ${!list.length&&html`<p class="cz-dim">可按日、週、月、年設定，旅行或活動可自訂日期。也能指定帳本、標籤與專案。</p>`}
    ${list.map(o=>{
      const b=envelopeOf(o,m);
      return html`<div class="le-envelope" key=${o.id}>
        <button type="button" class="le-pairline" onClick=${()=>edit(o)}>
          <span>${o.title} · ${periods.find(p=>p.v===o.period)?.label}</span><b>${L.fmt(b.used)} / ${L.fmt(o.amount)}</b>
        </button>
        ${(o.period==='range'||o.bookId)&&html`<small>${[o.bookId&&store.get(o.bookId)?.title,o.period==='range'&&o.from+' – '+o.to].filter(Boolean).join(' · ')}</small>`}
        <${Bar} b=${b} thin/>
        <div class="le-pairline"><span class=${b.over?'is-neg':'cz-dim'}>${b.miss?'待核對匯率':(b.over?'已超過預算':b.alert?'已達提醒門檻':'剩餘')+' · '+L.fmt(Math.abs(b.left))}</span>
          <${Btn} size="s" kind="plain" onClick=${()=>sheet(()=>{
            if(shut())return null;
            const y=envelopeOf(o,m);
            return html`<p class="cz-dim">${y.from?y.from+' – '+y.to:'全期'} · ${y.rows.length} 筆${y.miss?` · ${y.miss} 筆缺匯率`:''}</p>
              ${y.rows.map(e=>html`<${Entry} key=${e.id} e=${e} day/>`)}`;
          },{title:o.title,icon:'mail'})}>明細</${Btn}></div>
      </div>`;
    })}
    ${(available.length>1||list.some(x=>list.some(y=>x!==y&&samePeriod(x,y))))&&html`<div><${Btn} icon="arrow-right" onClick=${move}>調整額度</${Btn}></div>`}
  </section>`;
}

export function Reserved({m}){
  const x=outlook(m);
  if(!x||m!==L.monthKey())return null;
  return html`<section class="le-card">
    <header><h2>月底預留</h2><${Btn} kind="plain" size="s" icon="sliders-horizontal" onClick=${()=>edit(x.main,true)}>預留與提醒</${Btn}></header>
    <dl class="le-pairs">
      ${x.main.carry&&html`<div><dt>上期結轉</dt><dd>${L.fmt(x.all.carry)}</dd></div>`}
      <div><dt>待扣固定支出${x.main.keepFixed?'（已預留）':''}</dt><dd>${L.fmt(x.fixed)}</dd></div>
      <div><dt>另外保留的必要支出</dt><dd>${L.fmt(x.reserve)}</dd></div>
      <div><dt>可用額度</dt><dd class=${x.free<0?'is-neg':''}>${x.all.miss||x.miss&&x.main.keepFixed?'待核對匯率':L.fmt(x.free)}</dd></div>
      ${x.history!=null && html`<div><dt>月底支出估計</dt><dd>${L.fmt(x.history)}</dd></div>`}
    </dl>
    ${x.history!=null && html`<p class="cz-dim">依近 3 期有紀錄月份的平均每日浮動支出和待扣款估算。</p>`}
    ${(x.miss+x.all.miss)>0 && html`<p class="cz-dim">${x.miss+x.all.miss} 筆缺少匯率，沒有計入。</p>`}
    ${!x.all.miss && x.alert && html`<p class="le-warn">已達預算的 ${x.main.alert||80}% 提醒門檻</p>`}
  </section>`;
}

const caption=b=>b.cat==='all'?'每月總預算':L.catOf(b.cat).name;
function EditExtra({m,close}){
  const check=usePlanCheck();
  const map=L.budgets(),options=[...map.values()].map(o=>({v:o.cat,label:caption(o)}));
  const load=key=>({key,original:map.get(key),amount:map.get(key)?.extra?.[m]?.amount||'',note:map.get(key)?.extra?.[m]?.note||''});
  const [v,change]=useState(()=>load(map.has('all')?'all':options[0]?.v)),[issue,warn]=useState('');
  const b=map.get(v.key);
  if(shut()||!b)return null;
  if(L.veiled())return html`<${HiddenForm} close=${close}/>`;
  const value=moneyValue(v.amount,L.base());
  const save=amount=>{
    if(!check(v.original))return;
    try{setExtra(b.id,m,amount,v.note);close();toast('已調整當期額度',{undo:true});}
    catch(e){warn(e.message);}
  };
  return html`<form class="le-form" onSubmit=${e=>{e.preventDefault();if(value>0)save(value);}}>
    <${Field} label="追加項目"><${Select} label="追加項目" options=${options} value=${v.key} onChange=${k=>change(load(k))}/></${Field}>
    ${text(v,change,'amount','當期追加總額')}
    ${(value<0||Number.isNaN(value))&&html`<p role="alert" class="le-warn">請核對金額和幣別的小數位數</p>`}
    ${text(v,change,'note','追加原因',{inputmode:'text',maxlength:'80',placeholder:'選填'})}
    <p class="cz-dim">基本預算 ${L.fmt(b.amount)}。只調整 ${m}，不會延續到下期或變更其他項目的額度。</p>
    ${issue&&html`<p role="alert">${issue}</p>`}
    <footer>${b.extra?.[m]&&html`<${Btn} kind="plain" onClick=${()=>save(0)}>移除追加</${Btn}>`}
      <span class="sp"/><${Btn} type="submit" kind="primary" disabled=${!(value>0)}>確認追加</${Btn}>
    </footer>
  </form>`;
}
export function Extra({m}){
  const list=[...L.budgets().values()].filter(b=>b.extra?.[m]);
  return html`<section class="le-card"><header><h2>本期調整</h2>
    <${Btn} size="s" kind="plain" icon="plus" onClick=${()=>sheet(({close})=>html`<${EditExtra} close=${close} m=${m}/>`,{title:'臨時追加額度',size:'s'})}>臨時追加</${Btn}></header>
    ${list.map(o=>html`<div key=${o.id} class="le-pairline"><span>${caption(o)} ${o.extra[m].note}</span><b>+${L.fmt(o.extra[m].amount)}</b></div>`)}
    ${!list.length&&html`<small>臨時增加這個月的額度，下一期自動回到原設定。</small>`}
  </section>`;
}
