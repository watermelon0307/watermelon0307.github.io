// 預先帶入的金額也會出現在輸入框和輔助讀屏，遮蔽時不要掛上這些欄位。
// 純新增不帶既有金額時，仍可直接編輯自己的輸入。
import {html} from '../../core/lib.mjs';
import {Btn,Icon} from '../../core/ui.mjs';
import {settings} from '../../core/settings.mjs';
import {shut} from './lock.mjs';

export function HiddenForm({close}){
  if(shut())return null;
  return html`<div class="le-form le-hidden-form"><p role="status"><span><${Icon} n="eye-off"/></span>已隱藏金額與收據。</p>
    <footer><${Btn} onClick=${()=>close()}>關閉</${Btn}>
      <${Btn} kind="primary" icon="eye" onClick=${()=>{if(!shut())settings.set('ledger.veil',undefined);}}>顯示金額並編輯</${Btn}>
    </footer>
  </div>`;
}
