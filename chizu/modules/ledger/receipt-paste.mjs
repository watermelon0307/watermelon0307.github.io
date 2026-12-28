// 貼上的全文只在面板內使用。解析完成後只把已篩選的交易欄位交給核對表單。
import {html,useLayoutEffect,useState} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {today} from '../../core/time.mjs';
import {Area,Btn,sheet} from '../../core/ui.mjs';
import {activeTarget} from './capture-target.mjs';
import {receiptFromText} from './receipt-text.mjs';
import * as L from './data.mjs';

export const optionsFor=scope=>({today:scope?.date||today(),base:scope?.currency||L.base(),guess:L.classifier(scope?.bookId)});
export function receiptPaste(scope,accept,initial=''){
  if(!activeTarget(scope))return;
  const id=me.peek().id;
  return sheet(({close})=>html`<${Paste} scope=${scope} id=${id} accept=${accept} initial=${initial} close=${close}/>`,
    {title:initial?'校對讀字':'收據文字',icon:'receipt',size:'s',privateArea:'money'}).done;
}
function Paste({id,scope,accept,initial,close}){
  const [text,set]=useState(initial),[warning,warn]=useState('');
  const active=()=>me.value.id===id&&activeTarget(scope)&&!L.veiled();
  const visible=active();
  useLayoutEffect(()=>{if(!visible)set('');},[visible]);
  if(!visible)return html`<p class="cz-dim">請先顯示金額，再貼上收據。</p>`;
  function read(){
    if(!active())return;
    const result=receiptFromText(text,optionsFor(scope));
    if(!result.row)return warn(result.reason);
    set('');close();accept(result);
  }
  return html`<div class="le-main">
    <p class="cz-dim">${initial?'請對照原圖修正總額和幣別，移除卡號與驗證碼。原文只在這裡使用。':
      '貼上一張收據的商家、日期、品項和總額。請先移除卡號和驗證碼。原文只在這裡使用。'}</p>
    <${Area} aria-label="收據文字" autocomplete="off" spellcheck="false" rows=${5} max=${240} maxlength="12000"
      value=${text} onInput=${v=>{set(v);warn('');}} placeholder="保留金額旁的「總計」或「實付」字樣"/>
    ${warning&&html`<p role="alert" class="le-warn">${warning}</p>`}
    <div class="le-acts"><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="primary" onClick=${read} disabled=${!text.trim()}>預覽記帳</${Btn}>
    </div>
  </div>`;
}
