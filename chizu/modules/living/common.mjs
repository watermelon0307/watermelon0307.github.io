import { html, useState } from '../../core/lib.mjs';
import { isOn } from '../../core/registry.mjs';
import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { saveImage } from '../../core/image.mjs';
import { Btn, IconBtn, Icon, Img, Field, Select, toast, sheet, confirm, pickFiles, loadCSS } from '../../core/ui.mjs';

export const choices=l=>l.map(v=>({v,label:v}));
export const opt=(l,empty='全部')=>[{v:'',label:empty},...choices(l)];
export function error(e){toast(e?.message||'無法完成，請再試一次。',{tone:'bad'});}
export function run(fn){
  try{return fn();}catch(e){error(e);}
}
export async function draftExpense(title,category,date,items){
  try{
    const owner=me.peek().id;
    if(!isOn('ledger'))return toast('請先到應用開啟起司錢包。');
    const [{openEntry},L]=await Promise.all([import('../ledger/form.mjs'),import('../ledger/data.mjs'),
      loadCSS(new URL('../ledger/style.css',import.meta.url).href)]);
    if(owner!==me.peek().id||!isOn('ledger'))return;
    if(L.veiled())return toast('請先解鎖起司錢包並顯示金額。');
    return await openEntry({title:title.slice(0,60),category,date,items});
  }catch(e){error(e);}
}
export function Photo({id,change,label='照片'}){
  const [busy,set]=useState(false);
  const pick=async()=>{
    set(true);
    try{
      const [file]=await pickFiles({accept:'image/*'});
      if(file)change((await saveImage(file,1600)).blobId);
    }catch(e){error(e);}finally{set(false);}
  };
  return html`<${Field} row label=${label}><div class="lv-row">
    ${id&&html`<button type="button" class="lv-mini" aria-label="看大圖" onClick=${()=>showImage(id,label)}><${Img} id=${id} alt=""/></button>`}
    <${Btn} size="s" icon="camera" busy=${busy} onClick=${pick}>${id?'換照片':'加照片'}</${Btn}>
    ${id&&html`<${IconBtn} n="x" size="s" label="移除照片" onClick=${()=>change(null)}/>`}
  </div></${Field}>`;
}
export function showImage(id,title){
  return sheet(()=>html`<${Img} class="lv-view" id=${id} alt=${title}/>`,{title,size:'m'});
}
export const select=(label,list,value,fn)=>html`<${Field} row label=${label}>
  <${Select} label=${label} value=${value} options=${choices(list)} onChange=${fn}/></${Field}>`;
export function Actions({old,close,ok='儲存',valid=true,remove,children}){
  const drop=async()=>{
    if(!await confirm({title:'刪除這筆紀錄？',text:old.title,ok:'刪除',danger:true}))return;
    if(remove)remove();else store.remove(old.id);
    close();toast('已移到垃圾桶',{undo:true});
  };
  return html`<footer class="lv-row">${old&&html`<${Btn} kind="plain" icon="trash" onClick=${drop}>刪除</${Btn}>`}
    <span class="sp"/>${children}<${Btn} kind="primary" type="submit" disabled=${!valid}>${ok}</${Btn}>
  </footer>`;
}
export function Form({commit,children}){
  const [message,warn]=useState(''),[pending,busy]=useState(false);
  async function save(e){
    e.preventDefault();if(pending)return;busy(true);warn('');
    try{await commit();}catch(e){warn(e.message||'無法儲存，請檢查欄位。');}finally{busy(false);}
  }
  return html`<form class="lv-form" onSubmit=${save}>${children}
    ${message&&html`<p role="alert" class="lv-warn">${message}</p>`}
  </form>`;
}
export function Line({title,sub,icon,cover,onClick,children}){
  return html`<div class="lv-line">
    <button type="button" class="lv-open" onClick=${onClick}>
      ${cover?html`<${Img} class="lv-thumb" id=${cover} alt=""/>`:icon&&html`<${Icon} n=${icon} size=${20}/>`}
      <span><b>${title}</b>${sub&&html`<small>${sub}</small>`}</span>
    </button>${children}
  </div>`;
}
export function Nav({value,items,go,label}){
  return html`<nav class="lv-nav" aria-label=${label}>
    ${items.map(([id,name,icon])=>html`<button type="button" key=${id} aria-current=${id===value?'page':undefined} onClick=${()=>go(id)}>
      <${Icon} n=${icon} size=${18}/><span>${name}</span></button>`)}
  </nav>`;
}
