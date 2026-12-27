import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Input, Field, Select, loadCSS, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';
import {assignedBook,projectEntries,attributes,exportProject,startBook} from './project-book.mjs';
import {bookShut} from './lock.mjs';
import { costs, revenues, usage, costKind, estimate } from './profit.mjs';
import { Entry } from './parts.mjs';
import {useQuickFocus,targetOf} from './capture-target.mjs';
import { openEntry } from './form.mjs';

export function CostFields({ value, change, income=false }) {
  const cost=value||{};
  const label=income?'收入來源':'成本項目',kinds=income?revenues:costs;
  return html`<${Field} row label=${label}><${Select} size="s" label=${label}
      value=${kinds.find(x=>x.v===cost.costKind)?.v||'other'} options=${kinds}
      onChange=${costKind=>change({costKind,feature:cost.feature,tier:cost.tier})}/></${Field}>
    <div class="le-fields">${[['feature','對應功能'],['tier','會員方案']].map(([k,name])=>html`<${Field} key=${k} label=${name}>
      <${Input} aria-label=${name} value=${cost[k]||''} maxlength="48" onInput=${text=>change({...cost,[k]:text})}/></${Field}>`)}</div>
    ${!income&&['api','tts','image','model3d'].includes(cost.costKind) && html`<div class="le-fields">
      ${usage.map(([k,label])=>html`<${Field} key=${k} label=${label}><${Input} inputmode=${k==='model'?'text':'numeric'}
        value=${cost[k]??''} onInput=${v=>change({...cost,[k]:v})} maxlength=${k==='model'?80:14}/></${Field}>`)}
    </div>`}`;
}

// 退款跟著原本的費用分組，Token 只算實際紀錄的用量。
export function projectTotals(rows) {
  const groups=new Map(),models=new Map();
  for (const e of rows) {
    if (e.type==='move' || (e.type==='in' && !e.refundOf)) continue;
    const c=attributes(e), k=costKind(c);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(e);
    if(!c || !(c.model||c.input||c.output||c.cache||c.coins)) continue;
    const model=c.model||'未指定模型', group=models.get(model)||{model,rows:[],input:0,output:0,cache:0,coins:0};
    group.rows.push(e);
    if(!e.refundOf) for(const [name] of usage.slice(1)) group[name]+=Number(c[name])||0;
    models.set(model,group);
  }
  const byKind=costs.filter(x=>groups.has(x.v)).map(x=>({...x,amount:L.total(groups.get(x.v)).out}));
  const byModel=Array.from(models.values(),({rows,...g})=>({...g,amount:L.total(rows).out})).sort((a,b)=>b.amount-a.amount);
  const all=L.total(rows), sum=keys=>byKind.filter(g=>keys.includes(g.v)).reduce((a,g)=>a+g.amount,0);
  const api=sum(['api','tts','image','model3d']), server=sum(['server','storage']);
  const collect=(key,allRows)=>{
    const groups=new Map();
    for(const e of allRows){
      const k=attributes(e)[key];
      if(!k)continue;
      if(!groups.has(k))groups.set(k,[]);
      groups.get(k).push(e);
    }
    return [...groups].map(([label,rows])=>({label,...L.total(rows)})).sort((a,b)=>b.out-a.out||b.in-a.in);
  };
  return {all,byKind,byModel,features:collect('feature',rows),tiers:collect('tier',rows),
    sales:collect('label',rows.filter(e=>e.type==='in'&&!e.refundOf)),actual:{sales:all.in,api,server,other:all.out-api-server,fee:0,users:''}};
}

function Calculator({ actual }) {
  const init={sales:'',api:'',server:'',other:'',fee:'',users:''};
  const [v,set]=useState(init), x=estimate(v);
  const fill=()=>{
    if(Object.values(actual).some(n=>n<0)) return toast('退款大於這個月的支出，請手動填入預估值。');
    set(Object.fromEntries(Object.entries(actual).map(([k,n])=>[k,n===''?'':L.round(n)])));
  };
  return html`<section class="le-card le-estimate">
    <header><h2>每月損益試算</h2><${Btn} size="s" kind="plain" onClick=${()=>set(init)}>重設</${Btn}></header>
    <p class="cz-dim">${L.base()} · 未計稅，調整試算不會更動帳目。</p>
    ${L.veiled()?html`<p>先顯示金額才能使用試算。</p>`:html`
      <div class="le-fields">${[['sales','每月營收'],['api','API 成本'],['server','伺服器成本'],['other','其他成本'],['fee','假設平台抽成 (%)'],['users','服務會員數']].map(([k,label])=>
        html`<${Field} key=${k} label=${label}><${Input} placeholder="0" inputmode="decimal" value=${v[k]} maxlength="15" onInput=${n=>set({...v,[k]:n})}/></${Field}>`)}
      </div>
      <div><${Btn} size="s" kind="plain" icon="copy" onClick=${fill}>帶入當月帳目，抽成先設為零</${Btn}></div>
      ${x?html`<div role="status">
        <p class="cz-dim">預估每月剩餘金額</p><p class=${'le-big'+(x.net<0?' is-neg':'')}>${L.fmt(x.net)}</p>
        <dl class="le-pairs">
          <div><dt>平台費用</dt><dd>${L.fmt(x.commission)}</dd></div>
          <div><dt>總成本</dt><dd>${L.fmt(x.total)}</dd></div>
          <div><dt>剩餘金額占營收</dt><dd>${x.margin==null?'—':x.margin.toFixed(1)+'%'}</dd></div>
          ${x.perUser!=null&&html`<div><dt>每位會員平均成本</dt><dd>${L.fmt(x.perUser)}</dd></div>`}
        </dl>
      </div>`:html`<p role="alert" class="is-neg">請填入非負數，抽成介於 0 到 100，會員數要是整數。</p>`}
    `}
  </section>`;
}

export function Costs({ focus:quick,query,m,at }) {
  const pane=usePane(), projects=store.all('project',{archived:false}), [from,to]=L.monthSpan(m);
  const p=projects.find(x=>x.id===query.id), id=p?.id||'';
  const book=assignedBook(id),personal=query.source==='tags', scope={id,from,to,personal};
  useQuickFocus(quick,!personal&&book?.id);
  const rows=projectEntries(scope), legacy=projectEntries({id,personal:true}).length;
  const {all,byKind,byModel,actual,features,tiers,sales}=projectTotals(rows);
  const set=(project,tagged=false)=>pane.go(at('costs',{id:project,source:tagged?'tags':null}),{replace:true});
  const download=xlsx=>exportProject(scope,xlsx).catch(e=>toast(e.message,{tone:'warn'}));
  const make=()=>{
    try{startBook(id);set(id);toast('已開獨立專案帳本',{undo:true});}catch(e){toast(e.message,{tone:'warn'});}
  };
  const locked=bookShut(book)&&!personal;
  const loadUsage=async()=>{
    const scope=targetOf(book.id),hash=location.hash;
    try{
      const {openUsage}=await import('./usage-import.mjs');
      if(hash===location.hash)openUsage(scope);
    }catch{toast('無法開啟用量匯入，請重新載入。',{tone:'warn'});}
  };
  const create=async()=>{
    const [tools]=await Promise.all([import('../projects/create.mjs'),loadCSS(new URL('../projects/style.css',import.meta.url).href)]);
    const project=await tools.openCreate();
    if(project?.id) set(project.id);
  };
  const add=type=>openEntry({type,bookId:book.id,account:null,projectId:id,date:m===L.monthKey()?today():to,category:type==='in'?'side':'dev',cost:{costKind:type==='out'?'api':'member'}});
  return html`<div class="le-main">
    <div class="le-acts"><${Select} label="專案" value=${id} options=${[{v:'',label:'全部專案'},...projects.map(x=>({v:x.id,label:titleOf(x)}))]} onChange=${set}/>
      <${Btn} kind=${p?'plain':'primary'} icon="plus" onClick=${create}>開新專案</${Btn}>
      ${p&&!book&&!personal&&html`<${Btn} kind="primary" icon="plus" onClick=${make}>開獨立專案帳本</${Btn}>`}
      ${book&&!personal&&html`<${Btn} icon="book-open" onClick=${()=>pane.go('#/ledger/book/'+book.id)}>${locked?'解鎖帳本':'查看帳本'}</${Btn}>`}
      ${book&&!locked&&!personal&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>add('out')}>記成本</${Btn}><${Btn} onClick=${()=>add('in')}>記收入</${Btn}>`}
    </div>
    <div class="le-acts">
      ${book&&!locked&&!personal&&!L.veiled()&&html`<${Btn} size="s" icon="upload" onClick=${loadUsage}>匯入模型用量</${Btn}>`}
      ${(personal||legacy>0)&&html`<${Btn} size="s" onClick=${()=>set(id,!personal)}>${personal?'看獨立專案帳本':'看個人帳本的專案標記'}</${Btn}>`}
      ${rows.length>0&&!L.veiled()&&html`<${Btn} icon="download" size="s" onClick=${()=>download(false)}>匯出 CSV</${Btn}>
        <${Btn} icon="download" size="s" onClick=${()=>download(true)}>匯出 Excel</${Btn}>`}
    </div>
    <p class="cz-dim">${locked?'請解鎖後查看專案損益。':personal?'這裡只看個人收支中標記的專案。這些紀錄不會重複計入獨立專案帳本。':'獨立帳本不會更動個人餘額或預算。上鎖的帳本不列入合計。'}</p>
    ${!locked&&html`<div class="le-panels">
      <div class="le-main">
        <section class="le-card">
          <h2>${personal?'個人收支中的專案':'當月專案損益'}</h2>
          <p class=${'le-big'+(all.net<0?' is-neg':'')}>${L.fmt(all.net)}</p>
          <dl class="le-pairs">
            <div><dt>專案收入</dt><dd>${L.fmt(all.in)}</dd></div>
            <div><dt>專案成本</dt><dd>${L.fmt(all.out)}</dd></div>
            ${sales.map(g=>html`<div key=${g.label}><dt>${g.label}</dt><dd>${L.fmt(g.in)}</dd></div>`)}
            ${byKind.map(g=>html`<div key=${g.v}><dt>${g.label}</dt><dd>${L.fmt(g.amount)}</dd></div>`)}
          </dl>
          ${all.miss>0 && html`<p class="cz-dim">${all.miss} 筆缺少匯率，沒有計入。</p>`}
          ${p?.budget>0 && html`<p class="cz-dim">專案全期預算 ${L.fmt(p.budget)} · 已用 ${L.fmt(L.total(projectEntries({id,personal})).out)}</p>`}
          ${!p&&html`<p class="cz-dim">選一個專案，就可以登記 API、主機費用或收入。</p>`}
        </section>
        ${[['功能損益',features],['會員方案損益',tiers]].map(([name,list])=>list.length>0&&html`<section class="le-card" key=${name}>
          <h2>${name}</h2>${list.map(g=>html`<div key=${g.label}><div class="le-pairline"><b>${g.label}</b><b>${L.fmt(g.net)}</b></div>
            <p class="cz-dim">收入 ${L.fmt(g.in)} · 成本 ${L.fmt(g.out)}</p></div>`)}
        </section>`)}
        ${byModel.length>0&&html`<section class="le-card">
          <h2>模型費用與用量</h2>
          ${byModel.map(g=>html`<div key=${g.model}><div class="le-pairline"><b>${g.model}</b><b>${L.fmt(g.amount)}</b></div>
            ${!L.veiled()&&html`<p class="cz-dim">${usage.slice(1).map(([k,label])=>`${label} ${g[k].toLocaleString()}`).join(' · ')}</p>`}
          </div>`)}
        </section>`}
      </div>
      <${Calculator} key=${m+id+personal} actual=${actual}/>
    </div>`}
    ${rows.length>0 && html`<section class="le-day"><header><h2>專案明細</h2></header><div>${rows.map(e=>html`<${Entry} key=${e.id} e=${e} day/>`)}</div></section>`}
  </div>`;
}
