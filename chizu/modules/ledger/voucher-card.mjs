// 收據卡使用已核對過的交易。存圖片時只帶入使用者正在看的品項，不含照片或發票編號。
import {html,useState,useLayoutEffect,useRef} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {me} from '../../core/account.mjs';
import {Btn,sheet,toast,download,useMore} from '../../core/ui.mjs';
import {scrubBankText} from './bank-model.mjs';
import {photoSheet} from './journal.mjs';
import {openEntry} from './form.mjs';
import {ticketLines,purchases,receiptsOf,hasVoucher} from './voucher-model.mjs';
import * as L from './data.mjs';

const visible=e=>e?.kind==='expense'&&!e.archived&&!e.locked&&!e.secret&&L.readable(e);
const current=e=>visible(e)&&store.get(e.id)===e;
export function library(book){
  return receiptsOf(store.all('expense',{archived:false}).filter(e=>
    hasVoucher(e)&&e.date&&(!book||e.bookId===book)&&visible(e)).sort(L.byNew));
}
const label=e=>scrubBankText(e.shop||L.nameOf(e));
const name=l=>l.name||label(l.e);
const qty=l=>l.total?'':' × '+l.n;
const showPrice=l=>l.amount==null?'—':L.fmt(l.amount,l.e.currency);

export function openTicket(entry){
  if(!current(entry)||L.veiled())return;
  const card=library(entry.bookId).find(c=>c.records.includes(entry));
  if(!card)return;
  const owner=me.peek().id;
  return sheet(({close})=>html`<${Ticket} card=${card} owner=${owner} close=${close}/>`,
    {title:'起司收據卡',size:'s',icon:'receipt',privateArea:'money'}).done;
}

function Earlier({line,active}){
  const returned=new Set(store.all('expense',{archived:false}).filter(e=>e.refundOf&&visible(e)).map(e=>e.refundOf));
  const rows=purchases(library(line.e.bookId),line,e=>returned.has(e.id));
  const [n,more]=useMore(rows.length,10);
  if(!active())return null;
  if(!rows.length)return html`<small class="cz-dim">有退款的品項不比較單價。</small>`;
  return html`<div class="le-slip-history">
    <small>同帳本、同幣別的購買紀錄，按每件均價比較。</small>
    ${rows.slice(0,n).map(({e,unit,n,amount})=>html`<p>
      <span>${e.date}<b translate="no">${label(e)}</b></span>
      <span>${L.fmt(amount,e.currency)} ÷ ${n}<b>${L.fmt(unit,e.currency)} / 件</b></span>
    </p>`)}
    ${more}
  </div>`;
}

function Ticket({card,owner,close}){
  const {first,records,amount}=card;
  const [picked,choose]=useState(null),[busy,set]=useState(false),live=useRef(true);
  const active=()=>live.current&&owner===me.value.id&&!L.veiled()&&records.every(current);
  useLayoutEffect(()=>()=>{live.current=false;},[]);
  const ok=active();
  useLayoutEffect(()=>{if(!ok)close();},[ok]);
  if(!ok)return null;
  const lines=ticketLines(card);
  const photos=[...new Set(records.map(e=>e.receipt).filter(Boolean))];
  const money=n=>L.fmt(n,first.currency);
  const changed=lines.some(l=>!l.full&&!l.total);
  const total=lines.every(l=>l.amount!=null)&&L.round(lines.reduce((a,l)=>a+l.amount,0),first.currency);
  const delta=total===false?0:L.round(amount-total,first.currency);
  const note=changed?'明細與實付未核對，金額以總額為準。':'';
  const caption=first.type==='out'?'實付':first.refundOf?'退款':first.type==='in'?'收入':'轉帳';
  const title=label(first);
  async function save(){
    if(!active()||busy||records.some(e=>!L.editable(e)))return;
    set(true);
    try{
      const allowed=()=>active()&&records.every(L.editable);
      const {journalPNG}=await import('./journal-png.mjs');
      if(!allowed())return;
      const image=await journalPNG({date:first.date,heading:title,style:'ticket',paper:'oat',available:allowed,
        caption:[first.date,first.time,first.currency,'個人紀錄',note].filter(Boolean).join(' · '),
        rows:lines.map(l=>[name(l)+qty(l),showPrice(l),'']),summary:caption+'  '+money(amount)});
      if(allowed())download(image,'起司收據卡-'+first.date+'.png');
    }catch(e){if(active())toast(e.message||'無法產生圖片',{tone:'warn'});}
    finally{if(live.current)set(false);}
  }
  async function add(l){
    const {editItem}=await import('./items.mjs');
    if(active()&&L.editable(l.e))editItem({entry:l.e,product:{title:name(l),price:l.amount??'',qty:l.n}});
  }
  return html`<div class="le-main le-slip-view">
    <section class="le-slip">
      <header>
        <small lang="en">CHEESE MONEY</small>
        <h2 translate="no">${title}</h2>
        <time>${first.date} ${first.time}</time>
      </header>
      <div class="le-slip-items">
        ${lines.map((l,i)=>{
          const purchase=l.e.type==='out'&&!L.isPoint(l.e.currency);
          const edit=L.editable(l.e),expand=purchase&&l.full||edit;
          const line=html`<span><strong translate="no">${name(l)}</strong>${qty(l)}</span><b>${showPrice(l)}</b>`;
          return html`<div key=${i}>
            ${expand?html`<button type="button" class="le-slip-row" aria-expanded=${picked===i}
              onClick=${()=>choose(picked===i?null:i)}>${line}<span aria-hidden="true">${picked===i?'−':'＋'}</span></button>`:
              html`<p class="le-slip-row">${line}</p>`}
            ${picked===i&&html`<div class="le-slip-detail">
              ${purchase&&l.full&&html`<${Earlier} line=${l} active=${active}/>`}
              ${edit&&html`<div class="le-acts">
                ${purchase&&html`<${Btn} size="s" icon="package" onClick=${()=>add(l)}>加入物品</${Btn}>`}
                <${Btn} size="s" kind="plain" onClick=${()=>active()&&openEntry({id:l.e.id})}>編輯交易</${Btn}>
              </div>`}
            </div>`}
          </div>`;
        })}
        ${note&&html`<small>${note}</small>`}
        ${!!delta&&html`<p class="le-slip-row"><span>總額差異</span><b>${money(delta)}</b></p>`}
      </div>
      <footer>
        <p><span>${caption}</span><b>${money(amount)}</b></p>
        ${first.invoice&&html`<small translate="no">${scrubBankText(first.invoice)}</small>`}
      </footer>
    </section>
    <div class="le-acts">
      ${photos.map((id,i)=>html`<${Btn} size="s" key=${id} icon="image" onClick=${()=>photoSheet(id,'收據',active)}>
        ${photos.length>1?'收據 '+(i+1):'查看收據'}
      </${Btn}>`)}
      ${records.every(L.editable)&&html`<${Btn} kind="primary" size="s" icon="download" disabled=${busy}
        onClick=${save}>儲存收據卡</${Btn}>`}
    </div>
    ${records.every(L.editable)&&html`<small class="cz-dim">圖片包含商家、日期、品項與金額。原始照片與發票號碼不會匯出。</small>`}
  </div>`;
}
