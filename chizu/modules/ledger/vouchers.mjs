import {html,useState} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {library,openTicket} from './voucher-card.mjs';
import {usePane} from '../../core/router.mjs';
import {today,fmtDate} from '../../core/time.mjs';
import {Btn,Empty,Icon,Search,Seg,Select,Img,useMore} from '../../core/ui.mjs';
import {Cover,shown,openAccount} from './accounts.mjs';
import {openEntry} from './form.mjs';
import {importInvoices,openScan} from './capture.mjs';
import {photoSheet} from './journal.mjs';
import {voucherExport} from './voucher-export.mjs';
import {findVouchers} from './voucher-model.mjs';
import {books} from './split.mjs';
import * as L from './data.mjs';

export function GiftCards(){
  const pane=usePane();
  const all=L.accounts().filter(a=>a.type==='giftcard'||a.type==='transit').sort((a,b)=>(a.expires||'9999').localeCompare(b.expires||'9999'));
  return html`<div class="le-main">
    <div class="le-acts">
      <${Btn} icon="gift" kind="primary" onClick=${()=>openAccount(null,{type:'giftcard',title:'禮品卡'})}>新增禮品卡</${Btn}>
      <${Btn} icon="train" onClick=${()=>openAccount(null,{type:'transit',title:'交通卡'})}>新增交通卡</${Btn}>
    </div>
    <p class="cz-dim">只記名稱、餘額和效期。請勿輸入卡號或兌換碼。儲值可用帳戶轉帳記錄。</p>
    <div class="le-order-grid">
      ${all.map(a=>{
        const b=L.balance(a);
        return html`<section key=${a.id} class="le-card">
          <button type="button" class="le-gift-face" onClick=${()=>pane.go('#/ledger/acc/'+a.id)}><${Cover} a=${a} big/></button>
          <div class="le-pairline"><span>${a.expires?(a.expires<today()?'已到期 · ':'到期 · ')+fmtDate(a.expires):'未設到期日'}</span><b>${shown(a,b)}</b></div>
          <div class="le-acts">
            <${Btn} size="s" icon="arrow-right-left" onClick=${()=>openEntry({type:'move',title:'儲值',account:L.accounts().find(x=>x.type==='bank'&&x.id!==a.id&&x.currency===a.currency)?.id||null,to:a.id,currency:a.currency})}>記錄儲值</${Btn}>
            <${Btn} size="s" onClick=${()=>openEntry({account:a.id,currency:a.currency})}>記錄使用</${Btn}>
            <${Btn} size="s" kind="plain" onClick=${()=>openAccount(a.id)}>編輯</${Btn}>
          </div>
        </section>`})}
    </div>
    ${!all.length&&html`<${Empty} icon="gift" title="還沒有禮品卡或交通卡" text="卡片會依到期日排序，點開可查看餘額和使用紀錄。"/>`}
  </div>`;
}

export function Invoices({at}){
  const pane=usePane();
  const [q,setQ]=useState(''),[mode,pick]=useState('all'),[book,setBook]=useState('');
  const veil=L.veiled(),list=findVouchers(library(book),{query:q,mode}),available=books().filter(L.readable);
  const [n,more]=useMore(list.length,30);
  return html`<div class="le-main">
    <div class="le-acts"><${Btn} icon="scan" kind="primary" onClick=${()=>openScan('photo')}>掃描發票</${Btn}>
      <${Btn} icon="upload" onClick=${importInvoices}>匯入電子發票</${Btn}></div>
    <${Search} value=${q} onInput=${setQ} placeholder="發票號碼、品項、商家或日期"/>
    <div class="le-acts">
      <${Seg} label="憑證類型" size="s" value=${mode} options=${[{v:'all',label:'全部'},{v:'photo',label:'有收據'},{v:'invoice',label:'有號碼'},{v:'lines',label:'有品項'}]} onChange=${pick}/>
      ${available.length>0&&html`<${Select} size="s" label="查看帳本" value=${book} onChange=${setBook}
        options=${[{v:'',label:'可查看的帳本'},...available.map(b=>({v:b.id,label:b.title}))]}/>`}
    </div>
    <section class="le-card le-invoices">
      <header><h2>電子收據庫</h2><small>${list.length} 筆</small></header>
      ${!veil&&list.some(c=>L.editable(c.first))&&html`<${Btn} size="s" kind="plain" icon="download"
        onClick=${()=>voucherExport(list.flatMap(c=>c.records))}>匯出品項 CSV</${Btn}>`}
      ${list.slice(0,n).map(c=>{
        const {first:e,amount,records}=c;
        const photo=records.find(r=>r.receipt);
        const label=(records.length>1?e.shop:'')||L.nameOf(e);
        const items=records.flatMap(r=>(r.items||[]).map(i=>i?.name).filter(Boolean));
        const info=[e.date,!veil&&e.invoice,e.shop!==label&&e.shop].filter(Boolean).join(' · ');
        return html`<article key=${e.id} class="le-draft-title">
          ${photo&&!veil?html`<button type="button" aria-label="查看收據" onClick=${()=>photoSheet(photo.receipt,'收據',
            ()=>store.get(photo.id)===photo&&L.readable(photo)&&!L.veiled())}>
            <${Img} id=${photo.receipt} alt="收據"/></button>`:html`<${Icon} n="receipt"/>`}
          <div><strong translate="no">${label}</strong><small translate="no">${info}</small>
            ${items.length>0&&html`<small translate="no">${items.slice(0,5).join('、')}${items.length>5?'…':''}</small>`}
            ${records.length>1&&html`<small>分開記帳 · ${records.length} 筆</small>`}
          </div>
          <div class="le-check-amount">
            <b>${L.fmt(amount,e.currency)}</b>
            ${!veil&&html`<${Btn} size="s" onClick=${()=>openTicket(e)}>收據卡</${Btn}>`}
            ${records.length===1&&html`<${Btn} size="s" kind="plain" onClick=${()=>L.editable(e)?openEntry({id:e.id}):pane.go(at('book/'+e.bookId))}>${L.editable(e)?'編輯':'查看帳本'}</${Btn}>`}
          </div>
        </article>`;
      })}
      ${more}
      ${!list.length&&html`<p class="cz-dim">沒有符合的憑證。可在「記一筆」的更多選項加入發票號碼或收據照片。</p>`}
    </section>
  </div>`;
}
