import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Btn, Field, Input, Seg, sheet, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';
import { usePlanCheck } from './plan-form.mjs';
import { divide, exact } from './apportion.mjs';
import { moneyValue } from './calc.mjs';
import { portions } from './split-entry.mjs';
import { shut } from './lock.mjs';

// 每格代表目標的 5%。每次存入都按實際比例增減，保留不足一格的部分。
export function Jar({p,scale=1}){
  const fill=Math.min(1,Math.max(0,p||0))*20;
  return html`<svg class="le-jar" viewBox="0 0 76 80" width=${64*scale} height=${68*scale} aria-hidden="true">
    <path d="M16 13h44v5q7 4 7 12v35q0 10-10 10H19Q9 75 9 65V30q0-8 7-12Z" fill="var(--surface)" stroke="var(--ink-2)" stroke-width="2.5"/>
    <rect x="13" y="5" width="50" height="9" rx="4" fill="var(--fill)" stroke="var(--ink-2)" stroke-width="2"/>
    ${Array.from({length:20},(_,i)=>{
      const x=15+i%4*12, y=61-Math.floor(i/4)*9, n=Math.min(1,Math.max(0,fill-i));
      return html`<g key=${i}><rect x=${x} y=${y} width="10" height="7" rx="2" fill="var(--fill)"/>
        ${n>0&&html`<rect x=${x} y=${y} width=${10*n} height="7" rx="1.8" class="le-saved-block"/>`}</g>`;
    })}
  </svg>`;
}
export function distribute(amount,parts,way=1) {
  if(shut())throw Error('請先打開錢包。');
  const rows=Object.entries(parts).filter(([,v])=>+v>0).map(([id,v])=>[store.peek(id),Number(v)]);
  if(![1,-1].includes(way)||!exact(parts,amount,L.base())||!rows.length)throw Error('請先核對分配的總金額。');
  for(const [f,n] of rows){
    if(!f||f.kind!=='fund'||f.done||f.deletedAt||f.archived)throw Error('存錢目標已變更，請重新開啟。');
    if(way===-1 && L.round(L.savedOf(f)-n)<0)throw Error(`「${titleOf(f)}」沒有存這麼多。`);
  }
  store.tx('分配存錢目標',()=>{
    for(const [f,n] of rows)store.update(f.id,{logs:[...(f.logs||[]),{...L.fundMove(f,n*way),note:'多目標分配'}]});
  });
}
function Distribution({close}){
  const check=usePlanCheck();
  const [amt,set]=useState(''), [parts,split]=useState({}), [way,direction]=useState(1);
  if(shut())return null;
  const goals=L.funds().filter(f=>!f.done), amount=moneyValue(amt,L.base()), values=portions(parts,L.base());
  const paid=Object.values(values).reduce((n,x)=>n+x,0), gap=L.round((amount??0)-paid);
  const invalid=amount<0||!Number.isFinite(gap);
  function even(){
    split(Object.fromEntries(divide(amount,L.base(),Object.fromEntries(goals.map(x=>[x.id,1])))));
  }
  function save(){
    if(!check(...goals.filter(g=>values[g.id]>0)))return;
    try{distribute(amount,values,way);close();toast(`已${way===1?'存入':'取出'} ${L.fmt(amount)}`,{undo:true});}
    catch(e){toast(e.message,{tone:'warn'});}
  }
  return html`<div class="le-form">
    <${Seg} label="分配方式" value=${way} options=${[{v:1,label:'存進去'},{v:-1,label:'拿出來'}]} onChange=${direction}/>
    <${Field} label=${`分配總額 · ${L.base()}`} hint="只更新存錢紀錄，帳戶餘額不變。">
      <${Input} auto value=${amt} aria-label="分配總額" inputmode="decimal" placeholder="0" onInput=${set}/>
    </${Field}>
    <div class="le-pay-h"><b>分到各目標</b><${Btn} size="s" disabled=${!(amount>0)} onClick=${even}>平均分配</${Btn}></div>
    ${goals.map(f=>html`<${Field} key=${f.id} row label=${titleOf(f)} hint=${`已存 ${L.fmt(L.savedOf(f))}`}>
      <${Input} class="le-num-in" aria-label=${titleOf(f)+'分配金額'} inputmode="decimal" value=${parts[f.id]??''}
        placeholder="0" onInput=${x=>split({...parts,[f.id]:x})}/>
    </${Field}>`)}
    <footer><span class=${invalid||gap?'le-warn':'cz-dim'}>${invalid?'請先核對分配的總金額。':gap?`${gap>0?'還差':'多了'} ${L.fmt(Math.abs(gap))}`:`已分配 ${L.fmt(paid)}`}</span><span class="sp"/>
      <${Btn} kind="primary" disabled=${!exact(values,amount,L.base())} onClick=${save}>確認分配</${Btn}></footer>
  </div>`;
}
export const openDistribution=()=>sheet(({close})=>html`<${Distribution} close=${close}/>`,{title:'多目標分配',size:'s',icon:'piggy-bank'});

// 以曾經達標的存款紀錄解鎖裝飾。後來取用存款仍保有裝飾，取消誤記則重新計算。
export function achieved(f){
  let n=0;
  return f.goal>0&&(f.logs||[]).some(l=>{n+=l.n;return L.round(n)>=f.goal;});
}
const trims={none:'素色',leaf:'嫩芽',star:'星星',heart:'愛心'};
export function Trim({f}){
  const current=f.trim||'none';
  if(!f.logs?.length&&!achieved(f))return null;
  if(!achieved(f))return html`<p class="cz-dim">達到目標後，可以替存錢罐掛上裝飾。</p>`;
  return html`<div class="le-trim">
    <p>已解鎖像素裝飾</p>
    <${Seg} label="像素裝飾" size="s" options=${Object.entries(trims).map(([v,label])=>({v,label}))} value=${current}
      onChange=${trim=>{if(!shut())store.update(f.id,{trim},{label:'更換存錢罐裝飾'});}}/>
  </div>`;
}
export function PixelJar({p,scale=1,f}){
  const fill=Math.min(1,Math.max(0,p||0))*20;
  const trim=f&&achieved(f)?f.trim:null;
  return html`<svg class="le-pixel-jar" viewBox="0 0 32 34" width=${64*scale} height=${68*scale} shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#745338" d="M6 4h20v5h-2v2h3v2h2v16h-2v2H5v-2H3V13h2v-2h3V9H6Z"/>
    <path fill="#fffcdf" d="M10 9h12v4h3v2h2v12h-2v2H7v-2H5V15h2v-2h3Z"/>
    <path fill="#9dbcb2" d="M5 23h2v4h18v-4h2v4h-2v2H7v-2H5Z"/>
    <path fill="#f2b45b" d="M8 6h16v2H8Z"/>
    <path fill="#ffe199" d="M9 6h12v1H9Z"/>
    ${Array.from({length:20},(_,i)=>{
      const x=8+i%4*4,y=24-Math.floor(i/4)*3,n=Math.min(1,Math.max(0,fill-i));
      return html`<g key=${i}><rect x=${x} y=${y} width="3" height="2" fill="#eae4c4"/>
        ${n>0&&html`<rect x=${x} y=${y} width=${3*n} height="2" fill=${i%2?'#eb992d':'#ffbe45'}/><rect x=${x} y=${y} width=${2*n} height="1" fill="#ffdd79"/>`}</g>`;
    })}
    ${trim==='star'&&html`<path fill="#d58e18" d="M24 1h2v3h4v2h-2v4h-2V8h-2v2h-2V6h-2V4h4Z"/><path fill="#fff472" d="M24 3h2v2h2v1h-2v1h-2V6h-2V5h2Z"/>`}
    ${trim==='leaf'&&html`<path fill="#3a9070" d="M25 10h-2V6h-4V4h-1V1h4v1h2v3h1V3h2V2h4v4h-2v1h-4Z"/>`}
    ${trim==='heart'&&html`<path fill="#dc706a" d="M19 2h4v2h2V2h4v2h2v3h-2v1h-2v2h-2v2h-2v-2h-2V8h-2V7h-2V4h2Z"/><path fill="#ffe0c9" d="M19 4h3v1h-2v1h-1Z"/>`}
  </svg>`;
}
