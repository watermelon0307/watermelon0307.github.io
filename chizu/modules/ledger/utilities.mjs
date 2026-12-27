import {html,useState} from '../../core/lib.mjs';
import {Btn,Field,Input,IconBtn,Select,sheet,toast} from '../../core/ui.mjs';
import {fmtDuration} from '../../core/time.mjs';
import {isOn} from '../../core/registry.mjs';
import {me} from '../../core/account.mjs';
import {editPlan} from './scheduled-form.mjs';
import {pickHours} from './work-picker.mjs';
import {Currency} from './currency-select.mjs';
import {openEntry} from './form.mjs';
import {toolById} from './tool-list.mjs';
import {shut} from './lock.mjs';
import {moneyValue} from './calc.mjs';
import {incomeOf,discountOf,compareUnit,fxOf} from './utility-math.mjs';
import * as L from './data.mjs';

const precision=n=>n.toLocaleString('zh-TW',{maximumFractionDigits:6});
function cross(a,b){
  const x=L.rateFor(a),y=L.rateFor(b);
  return a===b?'1':x&&y?String(Number((x/y).toFixed(10))):'';
}
export function openUtility(id){
  if(shut())return;
  const tool=toolById.get(id),owner=me.peek().id;
  return sheet(({close})=>html`<${Utility} mode=${id} owner=${owner} close=${close}/>`,{privateArea:'money',title:tool.name,icon:tool.icon,size:'m'});
}
function Utility({mode,owner,close}){
  const base=L.base(),[v,set]=useState(()=>{
    const from=base==='USD'?'TWD':'USD';
    return {from,to:base,rate:cross(from,base),currency:base,unit:'件'};
  });
  if(shut()||owner!==me.value.id)return null;
  const change=patch=>set(x=>({...x,...(('hours' in patch||'minutes' in patch)&&{count:null}),...patch}));
  const field=(key,label,hint='',other={})=>html`<${Field} key=${key} label=${label}>
    <${Input} inputmode="decimal" maxlength="16" aria-label=${label} placeholder=${hint} value=${v[key]||''} onInput=${n=>change({[key]:n})} ...${other}/>
  </${Field}>`;
  const pair=(a,b)=>html`<div class="le-bank-pair">${a}${b}</div>`;
  const answer=(label,n,other='',currency=v.currency)=>html`<section class="le-card le-utility-total" aria-live="polite">
    <small>${label}</small><b class="le-big">${n==null?'—':L.fmt(n,currency)}</b>
    ${other&&html`<p class="cz-dim">${other}</p>`}
  </section>`;
  let body,type='out',amount=null,category=null,note='',title='';
  const {currency}=v;
  if(mode==='calculator'){
    const expr=v.expr||'',clean=expr.trim(),n=moneyValue(clean,currency);
    if(Number.isFinite(n))amount=n;
    note=clean;
    body=html`${field('expr','算式','例如 55 + 85 × 2',{maxlength:100,inputmode:'text'})}
      <div class="le-acts">${['+','−','×','÷','清除'].map(op=>html`<${Btn} key=${op} onClick=${()=>change({expr:op==='清除'?'':clean.replace(/[+−×÷]$/,'')+op})}>${op}</${Btn}>`)}</div>
      ${answer('結果',amount,amount==null&&expr?'請檢查算式和除數。':'先乘除後加減。正數可以帶入記帳。')}`;
  }else if(mode==='work'){
    const r=incomeOf(v,currency);
    type='in';category='pay';amount=r?.net||null;title=v.name?.trim()||'工時收入';
    if(r){
      const mins=r.hours*60;
      const duration=Math.abs(mins-Math.round(mins))<1e-8?fmtDuration(mins):precision(r.hours)+' 小時';
      note=duration+' × '+r.wage+(r.bonus?'，津貼 '+r.bonus:'')+(r.fee?'，扣除費用 '+r.fee:'');
    }
    body=html`${field('name','工作名稱','可不填',{inputmode:'text',maxlength:48})}
      ${isOn('focus')&&html`<${Btn} icon="clock" size="s" onClick=${()=>pickHours(owner,change)}>從工作計時帶入${v.count?' · '+v.count+' 段':''}</${Btn}>`}
      ${field('wage','時薪')}${pair(field('hours','小時'),field('minutes','分鐘','0'))}
      ${pair(field('bonus','津貼與獎金','0'),field('fee','扣除費用','0'))}
      ${answer('預計實收',r?.net,r?'應收 '+L.fmt(r.gross,currency)+' · 費用 '+L.fmt(r.fee,currency):'填入時薪與工時。分鐘請填 0 至 59。')}
      <small>還沒收到款項時，可以先加入預計收入。確認實收後才會記帳。</small>`;
  }else if(mode==='discount'){
    const r=discountOf(v,currency);amount=r?.due||null;
    body=html`${field('price','原價')}${pair(field('off','折扣百分比','八折填 20'),field('less','再折金額','0'))}
      ${answer('折後價格',r?.due,r?'省下 '+L.fmt(r.save,currency):'請輸入原價和 0 至 100 之間的折扣百分比。')}`;
  }else if(mode==='unit'){
    const r=compareUnit(v),fmt=n=>L.veiled()?'••••':L.displaySign(currency)+precision(n);
    body=html`<${Field} label="相同計量單位" row><${Select} label="相同計量單位" value=${v.unit} options=${['件','毫升','公克','公尺','張','包','次'].map(s=>({v:s,label:s}))} onChange=${unit=>change({unit})}/></${Field}>
      ${pair(field('a','A 總價'),field('x','A 數量'))}${pair(field('b','B 總價'),field('y','B 數量'))}
      <section class="le-card le-utility-total" aria-live="polite">
        ${r?html`<b>${L.veiled()?'比價結果已隱藏':!r.cheaper?'兩者單價相同':r.cheaper+' 的單價低 '+r.diff.toFixed(1)+'%'}</b>
          <p>每${v.unit}　A　${fmt(r.A)}　·　B　${fmt(r.B)}</p>`:html`<small>兩份商品請用相同單位輸入。</small>`}
      </section>`;
  }else{
    const {from,to}=v;
    const pick=(x,y)=>change({from:x,to:y,rate:cross(x,y)});
    const n=fxOf(v,to),save=()=>{
      if(shut()||from===to||!(v.rate>0)||n==null)return;
      L.setRate(to===base?from:to,to===base?+v.rate:1/v.rate);
      toast('已儲存換算匯率');
    };
    body=html`<div class="le-utility-currency">
        <${Currency} label="原幣別" value=${from} onChange=${x=>pick(x,to)}/>
        <${IconBtn} label="交換幣別" n="arrow-left-right" onClick=${()=>change({from:to,to:from,rate:+v.rate>0?String(Number((1/v.rate).toFixed(10))):''})}/>
        <${Currency} label="目標幣別" value=${to} onChange=${y=>pick(from,y)}/>
      </div>
      ${field('amount','原幣金額')}${field('rate','1 '+from+' 可換多少 '+to,'請輸入匯率',{disabled:from===to})}
      ${answer('換算結果',n,'使用自行輸入或先前儲存的匯率，沒有連線取得即時報價。',to)}
      ${from!==to&&[from,to].includes(base)&&html`<${Btn} disabled=${n==null} onClick=${save}>儲存為帳本匯率</${Btn}>`}`;
  }
  const plan=()=>{
    if(shut()||owner!==me.peek().id||!(amount>0))return;
    editPlan('in',null,{title,amount,currency,note,owner})?.done.then(saved=>{if(saved)close();});
  };
  const enter=()=>{
    if(shut()||owner!==me.peek().id||!(amount>0))return;
    close();openEntry({amount,currency,category,type,title,note});
  };
  return html`<div class="le-form le-utility">
    ${mode!=='exchange'&&html`<${Field} row label="計算幣別"><${Currency} label="計算幣別" value=${currency} onChange=${c=>change({currency:c})}/></${Field}>`}
    ${body}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>完成</${Btn}><span class="sp"/>
      ${mode==='work'&&html`<${Btn} disabled=${!(amount>0)} onClick=${plan}>預計入帳</${Btn}>`}
      ${!['unit','exchange'].includes(mode)&&html`<${Btn} kind="primary" disabled=${!(amount>0)} onClick=${enter}>${type==='in'?'記實收':'帶入記帳'}</${Btn}>`}
    </footer>
  </div>`;
}
