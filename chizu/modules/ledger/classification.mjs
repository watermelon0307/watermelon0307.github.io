import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Input, Search, Select, Btn, sheet, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { paths } from './catalog.mjs';
import { shut } from './lock.mjs';

export const pathText=path=>Array.isArray(path)?path.filter(Boolean).join(' / '):'';
const custom=()=>settings.get('ledger.paths',[]);
export const choosePath=(type,id,change)=>sheet(({close})=>html`<${PathPicker} id=${id} type=${type} pick=${(category,path)=>{change(category,path);close();}}/>`,
  {title:'選擇細分類',icon:'list-tree',size:'m'}).done;
function PathPicker({type,id,pick}) {
  const [q,set]=useState(''),[cat,sel]=useState(id||''),[sub,choose]=useState(''),[newSub,create]=useState(''),[newItem,edit]=useState('');
  const roots=L.cats(type), names=new Map(roots.map(c=>[c.id,c.name]));
  const all=[...paths,...custom()].filter(x=>names.has(x.id)), match=x=>[names.get(x.id),x.sub,x.item].join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const list=all.filter(x=>q.trim()?match(x):x.id===cat&&(!sub||x.sub===sub));
  const branches=[...new Set(all.filter(x=>x.id===cat).map(x=>x.sub))];
  const save=()=>{
    const p={id:cat,sub:newSub.trim()||sub,item:newItem.trim()};
    if(!names.has(cat)||!p.sub)return;
    if(!all.some(x=>x.id===cat&&p.sub===x.sub&&p.item===x.item))settings.set('ledger.paths',[...custom(),p]);
    pick(cat,[p.sub,p.item].filter(Boolean));
  };
  return html`<div class="le-form">
    <${Search} placeholder="搜尋所有細分類" value=${q} onInput=${set}/>
    ${!q.trim()&&html`<${Field} label="一級分類" row><${Select} label="一級分類" value=${cat} options=${roots.map(c=>({v:c.id,label:c.name,icon:c.icon}))} onChange=${x=>{sel(x);choose('');create('');}}/></${Field}>
      ${cat&&html`<div class="cz-chips">
        <${Btn} kind="plain" size="s" onClick=${()=>pick(cat,[])}>只用一級分類</${Btn}>
        ${branches.map(k=>html`<button type="button" key=${k} class=${'cz-chip'+(k===sub?' is-on':'')} aria-pressed=${k===sub} onClick=${()=>{choose(k===sub?'':k);create('');}}>${k}</button>`)}
      </div>`}
    `}
    <div class="le-choice">
      ${!q.trim() && sub&&html`<button type="button" class="le-pairline" onClick=${()=>pick(cat,[sub])}>只用 ${sub}</button>`}
      ${list.map((x,i)=>html`<button type="button" key=${i} class="le-pairline" onClick=${()=>pick(x.id,[x.sub,x.item].filter(Boolean))}>
        <span>${names.get(x.id)} / ${x.sub}</span><b>${x.item}</b></button>`)}
      ${!list.length&&html`<p class="cz-dim">${q?'沒有符合的細分類':cat?'可以自己加一個分類':'先選一個分類，或直接搜尋。'}</p>`}
    </div>
    ${cat&&!q.trim()&&html`<details class="le-pref"><summary>新增自訂細分類</summary>
      <div class="le-fields">
        <${Field} label="二級分類"><${Input} value=${newSub||sub} onInput=${v=>{create(v);choose('');}} maxlength="24"/></${Field}>
        <${Field} label="三級分類"><${Input} value=${newItem} onInput=${edit} placeholder="可以不填" maxlength="24"/></${Field}>
      </div>
      <${Btn} icon="plus" disabled=${!newSub.trim()&&!sub} onClick=${save}>新增並使用</${Btn}>
    </details>`}
  </div>`;
}

export const openMerge=(type,source)=>sheet(({close})=>html`<${Merge} type=${type} source=${source} close=${close}/>`,
  {title:'合併分類',icon:'git-merge',size:'s'}).done;
function Merge({type,source,close}){
  const [id,set]=useState(''), cats=L.cats(type), target=cats.find(c=>c.id===id);
  if(shut())return null;
  const entries=store.all('expense').filter(e=>e.category===source.id), subs=L.subs().filter(s=>s.category===source.id);
  const budget=L.budgets().get(source.id), other=L.budgets().get(id);
  const blocked=entries.some(e=>!L.editable(e));
  const merge=()=>{
    if(!target||blocked||shut())return;
    const old=custom(), before=store.history()[0]?.id;
    store.tx('合併收支分類',()=>{
      for(const o of [...entries,...subs])store.update(o.id,{category:id});
      for(const o of store.all('envelope'))if(o.cat===source.id)store.update(o.id,{cat:id});
      if (budget&&other) {store.update(other.id,{amount:L.round(other.amount+budget.amount),amountUnit:L.base()});store.remove(budget.id);}
      else if(budget)store.update(budget.id,{cat:id});
      for(const b of store.all('lbook'))if(b.favorites?.includes(source.id)&&L.editable({bookId:b.id}))store.update(b.id,{favorites:[...new Set(b.favorites.map(c=>c===source.id?id:c))]});
    });
    const step=store.history()[0]?.id;
    const copied=[...paths,...old].filter(p=>p.id===source.id).map(p=>({...p,id}));
    settings.set('ledger.paths',[...old.filter(p=>p.id!==source.id),...copied]);
    L.setCats(type,cats.filter(c=>c.id!==source.id));
    close();
    toast('已合併分類',{action:{label:'復原',run:()=>{
      if(step!==before && !store.undoStep(step))return toast('這一步已復原或不在歷史中');
      L.setCats(type,cats);settings.set('ledger.paths',old);
    }}});
  };
  return html`<div class="le-form">
    <${Field} label=${`將「${source.name}」併入`}><${Select} label="目標分類" value=${id} options=${cats.filter(c=>c.id!==source.id).map(c=>({v:c.id,label:c.name,icon:c.icon}))} onChange=${set}/></${Field}>
    ${blocked?html`<p>這個分類有上鎖或唯讀帳本的交易，無法一起變更。</p>`:html`<p>會移動 ${entries.length} 筆交易及 ${subs.length} 筆固定收支，保留細分類。${budget?'兩邊的分類預算會相加。':''}</p>`}
    <footer><span class="sp"/><${Btn} disabled=${!target||blocked} kind="primary" onClick=${merge}>確認合併</${Btn}></footer>
  </div>`;
}
