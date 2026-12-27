import { html } from '../../core/lib.mjs';
import {ReceiptPicture} from './receipt-photo.mjs';
import { Field,Select,Icon } from '../../core/ui.mjs';
import { papers,layouts,galleryFor,layoutOf,paperStyle } from './papers.mjs';
import { WEEK,toDate } from '../../core/time.mjs';

export function Papers({paper,tint}){
  return html`<div class="le-paper-tones" role="group" aria-label="紙張配色">
    ${papers.map(p=>html`<button key=${p.id} type="button" onClick=${()=>tint(p.id)} style=${paperStyle(p.id)}
      aria-pressed=${paper===p.id}><i>${paper===p.id&&html`<${Icon} n="check"/>`}</i>${p.name}</button>`)}
  </div>`;
}
export function StoryPage({page,date,show}){
  const {photos=[],caption=''}=page,style=layoutOf(page.style).id;
  const g=galleryFor(style,photos.length), first=['letter','strip'].includes(style);
  const story=caption&&html`<p>${caption}</p>`;
  const images=photos.length>0&&html`<div class="le-print-photos" style=${{aspectRatio:'820/'+g.height}}>
    ${photos.map((id,i)=>{
      const box=g.cells[i],place={width:100*box.w/820+'%',height:100*box.h/g.height+'%',left:100*box.x/820+'%',top:100*box.y/g.height+'%'};
      const pic=html`<${ReceiptPicture} photo=${id} alt=${'手帳照片 '+(i+1)}/>`;
      return show?html`<button type="button" key=${id+i} style=${place} onClick=${()=>show(id)}>${pic}</button>`:
        html`<span key=${id+i} style=${place}>${pic}</span>`;
    })}
  </div>`;
  return html`<article class=${'le-paper is-'+style} style=${paperStyle(page.paper,style)}>
    <small lang="en">CHEESE MONEY JOURNAL</small>
    <h3>${date}<span>星期${WEEK[toDate(date)?.getDay()]}</span></h3>
    ${first?story:images}${first?images:story}
  </article>`;
}
export function PageDesign({date,style,change,paper,tint,caption,photos}){
  return html`<details class="le-design"><summary>手帳版面與紙色</summary>
    <${Field} row label="版面"><${Select} label="手帳版面" value=${style} options=${layouts.map(t=>({v:t.id,label:t.name}))} onChange=${change}/></${Field}>
    <${Papers} paper=${paper} tint=${tint}/>
    <${StoryPage} date=${date} page=${{paper,style,caption,photos}}/>
  </details>`;
}
