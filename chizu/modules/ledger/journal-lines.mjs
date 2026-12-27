import {checkedLabel} from './bank-model.mjs';
// 交易上的心情、地點和照片屬於私人的手帳，絕不寫進共同帳本的交易或匯出明細。
import { html, useState } from '../../core/lib.mjs';
import {screen} from './deferred.mjs';
import {pinOf} from './place-data.mjs';
import {me} from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Icon, Area, Input, Field, Img, sheet, toast } from '../../core/ui.mjs';
import * as L from './data.mjs';

export const details=x=>x?[x.mood,x.place,x.text].filter(Boolean).join(' · '):'';
export const dayOf=(date,bookId)=>store.where('moneyday',x=>x.date===date&&(x.bookId||null)===(bookId||null)&&L.readable(x))[0];
export const lineOf=(day,e)=>day?.stories?.find(x=>x.id===e.id);
const PinPicker=screen(()=>import('./place-picker.mjs'),'PinPicker');
const moods=['開心','期待','療癒','值得','普通','猶豫'];
import {useGallery} from './receipt-photo.mjs';
export function editStory(e,bookId,Photos,mark=false){
  const who=me.peek();
  sheet(({close})=>html`<${Editor} origin=${e} who=${who} start=${mark} bookId=${bookId} Photos=${Photos} close=${close}/>`,
    {title:'消費心得',privateArea:'money',icon:'notebook-pen',size:'s'});
}
function Editor({origin,bookId,close,Photos,who,start}){
  const {id,date}=origin;
  const [picking,pick]=useState(start);
  const gallery=useGallery();
  const e=store.get(id), page=dayOf(date,bookId), now=lineOf(page,{id});
  const [before]=useState(()=>JSON.stringify(now));
  const [v,set]=useState(()=>({id,mood:'',place:'',text:'',photos:[],...now,pin:pinOf(now?.pin)}));
  const patch=part=>set(old=>({...old,...part}));
  const valid=row=>me.value===who&&origin===row&&L.readable(row)&&L.readable({bookId})&&(!bookId||row.bookId===bookId);
  if(!valid(e))return html`<p>請回到交易確認帳本。</p>`;
  const canPin=e.type==='out'&&!e.adjust&&!e.secret&&!e.locked&&!page?.secret&&!page?.locked&&!L.veiled();
  if(picking&&canPin)return html`<${PinPicker} value=${v} apply=${next=>{patch(next);pick(false);}} back=${()=>pick(false)}/>`;
  const save=remove=>gallery.store(remove?[]:v.photos,photos=>{
    const latest=store.peek(id), page=dayOf(date,bookId);
    if(!valid(latest)||before!==JSON.stringify(lineOf(page,{id})))throw Error('交易或手帳有變動，請重新開啟。');
    const stories=(page?.stories||[]).filter(x=>x.id!==id);
    if(!remove)for(const text of [v.text,v.place,v.mood])checkedLabel(text);
    if(!remove)stories.push({...v,pin:pinOf(v.pin),photos,text:v.text.trim(),place:v.place.trim(),mood:v.mood.trim()});
    if(page) {
      if(!stories.length&&!page.caption&&!page.photos?.length)store.remove(page.id,{label:'移除消費心得'});
      else store.update(page.id,{stories},{label:'修改消費心得'});
    } else if(stories.length)store.create('moneyday',{title:date+' 消費手帳',date,bookId,stories},{label:'新增消費心得'});
    close();toast(remove?'心得已移除，交易仍保留':'心得已存入手帳',{undo:true});
  });
  return html`<div class="le-form">
    <h3>${L.nameOf(e)} · ${L.fmt(e.amount,e.currency)}</h3>
    <${Field} label="心情"><${Input} value=${v.mood} maxlength="24" onInput=${mood=>patch({mood})} placeholder="這次的感受…"/></${Field}>
    <div class="le-acts">${moods.map(m=>html`<button type="button" class="cz-chip" key=${m} aria-pressed=${m===v.mood} onClick=${()=>patch({mood:v.mood===m?'':m})}>${m}</button>`)}</div>
    <${Field} label="地點" hint="位置只會出現在自己的手帳。"><${Input} value=${v.place} maxlength="80" onInput=${place=>patch({place})} placeholder="店家、街道或城市"/></${Field}>
    ${canPin&&html`<div class="le-acts"><${Btn} size="s" icon="map-pin" onClick=${()=>pick(true)}>${v.pin?'調整標記':'標記地點'}</${Btn}>
      ${v.pin&&html`<${Btn} kind="plain" size="s" onClick=${()=>patch({pin:null})}>移除標記</${Btn}>`}
    </div>`}
    <${Field} label="消費心得"><${Area} value=${v.text} rows=${3} maxlength="800" onInput=${text=>patch({text})} placeholder="記下這次買到的東西…"/></${Field}>
    <${Field} label="商品與紀念照片" hint="照片不會隨共同帳本分享。"><${Photos} ids=${v.photos} onLoad=${gallery.onLoad} change=${photos=>patch({photos})}/></${Field}>
    <footer>${now&&html`<${Btn} kind="plain" icon="trash" onClick=${()=>save(true)}>移除心得</${Btn}>`}
      <span class="sp"/><${Btn} disabled=${gallery.busy||!v.pin&&!v.photos.length&&![v.text,v.mood,v.place].some(x=>x.trim())} kind="primary" onClick=${()=>save(false)}>儲存心得</${Btn}></footer>
  </div>`;
}
export function Story({e,page,bookId,Photos,photoSheet}){
  const story=lineOf(page,e), edit=()=>editStory(e,bookId,Photos);
  return html`<div class="le-story">
    ${story&&html`<div class="le-acts">
      ${story.mood&&html`<span translate="no"><${Icon} n="smiley"/>${story.mood}</span>`}
      ${story.place&&!L.veiled()&&html`<span translate="no"><${Icon} n="map-pin"/>${story.place}</span>`}
    </div>
    ${story.text&&html`<p translate="no">${story.text}</p>`}
    <div class="le-snap">${!L.veiled()&&story.photos?.map((id,i)=>html`<button type="button" key=${i} onClick=${()=>photoSheet(id,'紀念照片',()=>L.readable(e)&&L.readable(page))}><${Img} id=${id} alt=${L.nameOf(e)+' 照片 '+(i+1)}/></button>`)}</div>`}
    <${Btn} kind="plain" size="s" icon="pencil-line" onClick=${edit} aria-label=${(story?'編輯':'寫')+L.nameOf(e)+'心得'}>${story?'編輯心得':'寫心得'}</${Btn}>
  </div>`;
}
