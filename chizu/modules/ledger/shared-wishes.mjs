import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {Btn,Input,Field,DateField,confirm,sheet,toast} from '../../core/ui.mjs';
import {bookShut,shut} from './lock.mjs';
import {isOwner,localRole,progressOf,changeGoals} from './shared-goals.mjs';
import {fmt,veiled} from './data.mjs';

const names={create:'建立共同願望',deposit:'登記存入',withdraw:'登記取出',close:'封存共同願望'};
function save(b,w,fields){
  if(shut()||bookShut(b)||store.peek(b.id)!==b||b.deletedAt)throw Error('帳本已更新或上鎖，請重新開啟。');
  const wishes=changeGoals(b,w?.id,fields);
  store.update(b.id,{wishes},{label:names[fields.mode]});
  toast('已記在共同願望裡',{undo:true});
}
function edit(b,w,mode){
  sheet(({close})=>{
    const [title,setT]=useState(''),[amount,set]=useState(''),[due,setD]=useState(null),[err,warn]=useState('');
    const create=mode==='create',field=create?'目標金額':mode==='deposit'?'存入金額':'取出金額';
    const submit=e=>{
      e.preventDefault();
      try{save(b,w,{title,amount,due,mode});close();}
      catch(e){warn(e.message);}
    };
    return html`<form class="le-form" onSubmit=${submit}>
      ${create&&html`<${Field} label="願望名稱"><${Input} auto label="願望名稱" aria-label="願望名稱" value=${title} maxlength="36" onInput=${setT} placeholder="例如，一起去看海"/></${Field}>`}
      <${Field} label=${field+' · '+b.currency}><${Input} auto=${!create} aria-label=${field} inputmode="decimal" value=${amount} onInput=${set} placeholder="0"/></${Field}>
      ${create&&html`<${Field} row label="目標日期"><${DateField} value=${due} onChange=${setD}/></${Field}>`}
      <p class="cz-dim">各自記錄為願望預留的金額。只會更新共同進度，不移動帳戶餘額。</p>
      ${err&&html`<p role="alert" class="le-warn">${err}</p>`}
      <footer><span class="sp"/><${Btn} kind="primary" type="submit">${create?'建立':'確認登記'}</${Btn}></footer>
    </form>`;
  },{title:names[mode],sub:w?.title||b.title,icon:'piggy-bank',size:'s',center:true});
}
const closeWish=async(b,w)=>{
  if(await confirm({title:'封存「'+w.title+'」？',text:'封存後保留明細，不能再存入或取出。',ok:'封存'})){
    try{save(b,w,{mode:'close'});}catch(e){toast(e.message);}
  }
};
function Wish({b,w}){
  const {members,pct,have,left}=progressOf(w,b.currency),mine=members.get(b.me)||0;
  return html`<article class="le-shared-wish">
    <div class="le-acts"><strong>${w.title}</strong><span class="sp"/><strong>${veiled()?'••••':pct+'%'}</strong></div>
    <small>${fmt(have,b.currency)} / ${fmt(w.target,b.currency)}${w.due&&' · '+w.due}</small>
    ${!veiled()&&html`<progress max=${w.target} value=${have} aria-label=${w.title+'進度'}/>`}
    <small>${w.closed?'已封存':veiled()?'已隱藏進度':left?'還差 '+fmt(left,b.currency):'已達標'} · 我的部分 ${fmt(mine,b.currency)}</small>
    <details><summary>各自進度與紀錄 (${w.logs.length})</summary>
      ${b.members.map(m=>html`<p key=${m.id}>${m.name} · ${fmt(members.get(m.id)||0,b.currency)}</p>`)}
      <div class="le-gift-logs">${[...w.logs].sort((a,b)=>b.id.localeCompare(a.id)).map(l=>html`<small key=${l.id}>${l.date} · ${b.members.find(m=>m.id===l.who)?.name} · ${l.n>0?'存入':'取出'} ${fmt(Math.abs(l.n),b.currency)}</small>`)}</div>
    </details>
    ${!w.closed&&b.role!=='view'&&html`<div class="le-acts">
      <${Btn} size="s" kind="primary" onClick=${()=>edit(b,w,'deposit')}>登記存入</${Btn}>
      ${mine>0&&html`<${Btn} size="s" onClick=${()=>edit(b,w,'withdraw')}>登記取出</${Btn}>`}
      ${isOwner(b)&&html`<${Btn} size="s" kind="plain" onClick=${()=>closeWish(b,w)}>封存</${Btn}>`}
    </div>`}
  </article>`;
}
export function SharedWishes({b}){
  if(!b||b.solo||shut()||bookShut(b))return null;
  const list=b.wishes||[],closed=list.filter(w=>w.closed);
  return html`<section class="le-card le-wishes">
    <header><h2>共同願望</h2>${isOwner(b)&&html`<${Btn} size="s" icon="plus" onClick=${()=>edit(b,null,'create')}>新增願望</${Btn}>`}</header>
    <p class="cz-dim">${localRole(b)} · ${b.members.find(m=>m.id===b.me)?.name}。和成員交換帳本檔案後才會更新進度。</p>
    ${list.filter(w=>!w.closed).map(w=>html`<${Wish} key=${w.id} b=${b} w=${w}/>`)}
    ${closed.length>0&&html`<details><summary>已封存 (${closed.length})</summary>
      ${closed.map(w=>html`<${Wish} key=${w.id} b=${b} w=${w}/>`)}</details>`}
  </section>`;
}
