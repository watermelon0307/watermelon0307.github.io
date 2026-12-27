import { html,useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn,Select,Field,Input,sheet,toast,confirm } from '../../core/ui.mjs';
import { appMode } from '../../core/app-access.mjs';
import { checkpoint,restorePlan,restore } from './versions.mjs';

const modes=[
  {v:'manual',label:'只限手動使用'},
  {v:'read',label:'允許工具讀取'},
  {v:'write',label:'允許工具讀取和修改'}
];
export const controls=id=>sheet(({close})=>html`<${Controls} id=${id} close=${close}/>`,
  {title:'版本與工具權限',icon:'history',size:'m'}).done;
function Controls({id,close}){
  const app=store.get(id),[name,set]=useState('');
  if(!app||app.deletedAt)return html`<p>應用已不存在。</p>`;
  async function change(value){
    if(appMode(app)===value)return;
    if(value!=='manual'&&!await confirm({title:modes.find(m=>m.v===value).label+'？',
      text:app.title+' 的資料表及紀錄都會套用此設定。模型使用內容時，仍受 AI 中心權限限制。',ok:'確認變更'}))return;
    if(store.peek(id)!==app)return toast('設定已變更，請再試一次。');
    store.update(id,{toolMode:value},{label:'變更應用工具權限',undo:false});
    toast('已調整權限');
  }
  function save(){
    try{checkpoint(id,name.trim());set('');toast('已保存目前設計');}catch(e){toast(e.message,{tone:'bad'});}
  }
  async function revert(v){
    try{
      const plan=restorePlan(id,v.id);
      const extra=plan.extra.length+plan.keep.length;
      const ok=await confirm({title:'回復「'+v.design.app.title+'」的設計？',
        text:'會回復欄位、名稱、顏色與版面，保留所有紀錄和目前的權限。'+(extra?'另保留之後新增的 '+extra+' 個欄位、選項或資料表。':''),
        ok:'回復設計'});
      if(ok){restore(id,v.id,plan);close();toast('已回復設計',{undo:true});}
    }catch(e){toast(e.message,{tone:'bad'});}
  }
  return html`<div class="cz-form gn-controls">
    <${Field} label="應用工具權限" hint="套用到芝芝對話與應用、資料庫工具。若要禁止存取，請選手動使用。">
      <${Select} label="應用工具權限" value=${appMode(app)} options=${modes} onChange=${change}/>
    </${Field}>
    <${Field} label="保存目前設計" hint="修改設計前會自動保存。最多 15 版，合計 180 萬字，不含正式紀錄。">
      <${Input} value=${name} aria-label="版本名稱" maxlength="64" onInput=${set} placeholder="版本名稱（可略過）"/>
    </${Field}>
    <${Btn} icon="plus" onClick=${save}>保存設計版本</${Btn}>
    ${(app.designHistory||[]).map(v=>html`<details key=${v.id}>
      <summary>${v.label} <small>${new Date(v.at).toLocaleString('zh-TW')}</small></summary>
      <strong>${v.design.app.title}</strong>
      ${v.design.tables.map(c=>html`<p key=${c.id}>${c.title}　${c.fields.map(f=>f.name).join('、')}</p>`)}
      <${Btn} size="s" onClick=${()=>revert(v)}>回復這一版</${Btn}>
    </details>`)}
  </div>`;
}
