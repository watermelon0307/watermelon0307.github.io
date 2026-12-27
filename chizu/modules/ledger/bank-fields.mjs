import {html} from '../../core/lib.mjs';
import {Field,Input,Select,Btn,menu} from '../../core/ui.mjs';
import {bankType,cardTypes,issuers} from './bank-model.mjs';

const reminds=[{v:'none',label:'不提醒'},...[0,1,2,3,5,7,10,14,21,28].map(n=>({v:String(n),label:n?'提前 '+n+' 天':'當天'}))];
export function BankFields({v,up,choose,linked}){
  if(!bankType(v.type))return null;
  const bank=v.bank;
  const set=patch=>up({bank:{...bank,...patch}});
  const put=name=>{set({issuer:name});choose(name);};
  return html`<fieldset class="le-bank-fields">
    <legend>卡片識別</legend>
    <p>只記錄已有的帳戶。請勿填寫完整卡號、密碼、安全碼或簡訊驗證碼。</p>
    <${Field} label="銀行名稱">
      <div class="le-bank-name">
        <${Input} value=${bank.issuer} disabled=${linked} maxlength="40" autocomplete="off" placeholder="可自訂名稱" aria-label="銀行名稱" onInput=${put}/>
        <${Btn} size="s" disabled=${linked} icon="landmark" onClick=${e=>menu(e.currentTarget,issuers.map(label=>({label,checked:label===bank.issuer,run:()=>put(label)})),{title:'選擇銀行'})}>選銀行</${Btn}>
      </div>
    </${Field}>
    <div class="le-bank-pair">
      <${Field} label="卡片類型">
        <${Select} label="卡片類型" value=${v.type==='card'?'credit':bank.kind==='credit'?'debit':bank.kind}
          options=${cardTypes} disabled=${linked} onChange=${kind=>up({type:kind==='credit'?'card':kind==='term'?'save':'bank',bank:{...bank,kind}})}/>
      </${Field}>
      <${Field} label="卡片尾號">
        <${Input} aria-label="卡片尾號" inputmode="numeric" autocomplete="off" value=${bank.last4} disabled=${linked}
          placeholder="末四碼，選填" onInput=${s=>set({last4:s.normalize('NFKC').replace(/\D/g,'').slice(-4)})}/>
      </${Field}>
    </div>
    ${v.type==='card'&&html`<${Field} label="還款提醒" row hint="在錢包的待繳帳單中顯示">
      <${Select} label="還款提醒" value=${bank.remind===false?'none':String(bank.remind??3)} options=${reminds}
        onChange=${n=>set({remind:n==='none'?false:+n})}/>
    </${Field}>`}
  </fieldset>`;
}
