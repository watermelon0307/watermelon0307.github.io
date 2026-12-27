import {html,useState,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {today} from '../../core/time.mjs';
import {me} from '../../core/account.mjs';
import {Btn,IconBtn,Field,Check,DateField,Input,Area,useMore,pickFiles,download,sheet,toast} from '../../core/ui.mjs';
import {currencyIndex,digits} from './currencies.mjs';
import {fmt,veiled} from './data.mjs';
import {isCurrentItem,saveQuotes,removeQuote} from './possessions.mjs';
import {checkedQuote,comparablePrice,priceHistory,pricePerUnit,quotePreview,vendor} from './price-history.mjs';

const size=x=>x.qty+' '+(x.unit||'件');
const label=q=>[q.date,vendor(q)].filter(Boolean).join(' · ');
export const openQuote=(x,batch=false)=>sheet(({close})=>html`<${QuoteForm} x=${x} batch=${batch} close=${close}/>`,
  {title:batch?'匯入報價':'記下報價',icon:'tags',size:'m',privateArea:'money'});
const active=(x,id)=>!veiled()&&me.value.id===id&&isCurrentItem(x);

function QuoteForm({x,batch,close}){
  const owner=useRef(me.peek().id),live=useRef(true);
  const [v,set]=useState({date:today(),qty:x.qty,unit:x.unit||'件',shop:x.shop||'',price:''});
  const [input,write]=useState(''),[preview,show]=useState(null),[checked,select]=useState(new Set());
  const [error,warn]=useState(''),[busy,wait]=useState(false);
  const [n,more]=useMore(preview?.length||0,24);
  const usable=active(x,owner.current);
  useLayoutEffect(()=>()=>{live.current=false;},[]);
  useLayoutEffect(()=>{if(!usable){live.current=false;write('');show(null);set({});}},[usable]);
  if(!usable||!live.current)return html`<p role="alert">物品或隱私設定已變動，請重新開啟。</p>`;
  const ok=()=>live.current&&active(x,owner.current);
  const reset=()=>{show(null);select(new Set());warn('');};
  const patch=k=>val=>{set(old=>({...old,[k]:val}));warn('');};
  async function read(file=false){
    if(busy||!ok())return;
    wait(true);reset();
    try{
      const f=file&&(await pickFiles({accept:'.csv,.tsv,.txt'}))[0];
      if(!ok()||file&&!f)return;
      if(f?.size>512*1024||!file&&input.length>512*1024)throw Error('報價表太大，請拆成 512 KB 以內的檔案');
      const {parseDelimited}=await import('../../calc/delimited.mjs');
      const text=file?await f.arrayBuffer():input;
      if(!ok())return;
      const {rows,broken}=parseDelimited(text);
      if(broken)throw Error('請核對表格中的引號');
      const found=quotePreview(x,rows,today());
      show(found);select(new Set(found.filter(r=>r.q).map(r=>r.line)));
      if(file)write('');
    }catch(e){if(ok())warn(e.message);}
    finally{if(ok())wait(false);}
  }
  function save(){
    if(!ok()||busy||batch&&(!preview||!checked.size))return;
    try{
      const values=batch?preview.filter(r=>r.q&&checked.has(r.line)).map(r=>r.q):[v];
      saveQuotes(x,values);close();toast('已儲存報價',{undo:true});
    }catch(e){warn(e.message);}
  }
  let amount=null;
  if(!batch&&v.price)try{amount=comparablePrice(x,checkedQuote(x,v,today()));}catch{}
  const skipped=preview?.filter(r=>!r.q).length;
  return html`<form class="le-form le-quotes" onSubmit=${e=>{e.preventDefault();if(!batch||preview)save();}}>
    <div><b translate="no">${x.title}</b><p class="cz-dim">${x.currency} · ${size(x)} · 報價不會記入支出</p></div>
    ${batch?!preview?html`
      <p class="cz-dim">貼上或選取同一件物品的 CSV、TSV。省略數量與單位時沿用物品規格，省略幣別時沿用物品幣別。</p>
      <${Area} aria-label="報價表" rows=${6} max=${250} autocomplete="off" spellcheck="false" value=${input} onInput=${value=>{write(value);warn('');}}
        placeholder=${'日期,價格,數量,單位,商家,幣別\n'+[today(),120,x.qty,x.unit||'件','商店',x.currency].join(',')}/>
      <div class="le-acts"><${Btn} icon="upload" disabled=${busy} onClick=${()=>read(true)}>選擇報價檔</${Btn}></div>`:
      html`<div class="le-acts"><b>勾選 ${checked.size} 筆</b><span class="sp"/><span class="cz-dim">略過 ${skipped} 筆</span></div>
      <div class="le-quote-table">
        ${preview.slice(0,n).map(({line,q,amount,error})=>html`<div class="le-pairline" key=${line}>
          ${q&&html`<${Check} label=${'報價第 '+line+' 列'} on=${checked.has(line)} onChange=${on=>select(old=>{const s=new Set(old);on?s.add(line):s.delete(line);warn('');return s;})}/>`}
          <span>第 ${line} 列<small>${error||label(q)}</small></span>
          ${q&&html`<b>${fmt(q.price,q.currency)} / ${size(q)}<small>折合 ${fmt(amount,x.currency)}</small></b>`}
        </div>`)}${more}
      </div>`:html`
      <${Field} label=${`報價（${x.currency}）`}><${Input} aria-label=${`報價（${x.currency}）`} auto inputmode="decimal" maxlength=${32} value=${v.price} onInput=${patch('price')}/></${Field}>
      <div class="le-fields">
        <${Field} label="數量或容量"><${Input} aria-label="數量或容量" inputmode="decimal" value=${v.qty} onInput=${patch('qty')}/></${Field}>
        <${Field} label="單位"><${Input} aria-label="單位" value=${v.unit} maxlength=${12} onInput=${patch('unit')}/></${Field}>
      </div>
      <${Field} row label="報價日期"><${DateField} value=${v.date} label="報價日期" clear=${false} onChange=${patch('date')}/></${Field}>
      <${Field} label="比較來源"><${Input} aria-label="比較來源" value=${v.shop} maxlength=${60} onInput=${patch('shop')}/></${Field}>
      ${amount!=null&&html`<div class="le-pairline"><span>折合 ${size(x)}</span><b>${fmt(amount,x.currency)}</b></div>`}
    `}
    ${error&&html`<p role="alert" class="le-warn">${error}</p>`}
    <footer><${Btn} onClick=${preview?reset:()=>close()}>${preview?'重新選擇':'取消'}</${Btn}><span class="sp"/>
      ${/* WebKit 可能在 click 結束前重繪。預覽與儲存必須是不同的按鈕。 */batch&&!preview?html`<${Btn} key="preview" kind="primary" disabled=${busy||!input.trim()} onClick=${e=>{e.preventDefault();read();}}>預覽報價</${Btn}>`:
        html`<${Btn} key="save" type="submit" kind="primary" disabled=${busy||(batch?!checked.size:!v.price)}>儲存報價</${Btn}>`}
    </footer>
  </form>`;
}

function QuoteChart({history,x}){
  const {last,same,target,low,high,alert}=history;
  const list=same.slice(0,30).reverse(),values=list.map(r=>r.amount);
  const min=Math.min(...values,target??Infinity),max=Math.max(...values,target??-Infinity);
  const y=v=>max===min?35:62-(v-min)/(max-min)*54;
  const dx=300/Math.max(list.length-1,1);
  const points=list.map((r,i)=>(10+i*dx)+','+y(r.amount)).join(' ');
  return html`<div class="le-quote-graph">
    <div class="le-pairline"><span>折合 ${size(x)}<small>${last.q.date}</small></span>
      <b>${fmt(last.amount,x.currency)}${alert&&html`<small>${alert}</small>`}</b></div>
    ${list.length>=2&&html`<svg viewBox="0 0 320 70" aria-hidden="true">
      ${target!=null&&html`<line x1="4" x2="316" y1=${y(target)} y2=${y(target)} stroke="currentColor" stroke-dasharray="5 4"/>`}
      <polyline points=${points} stroke="currentColor" fill="none" stroke-width="2.5" stroke-linejoin="round"/>
      ${list.map((r,i)=>html`<circle key=${i} cx=${10+i*dx} cy=${y(r.amount)} r=${i===list.length-1?4:2.5} fill="currentColor"/>`)}
    </svg>`}
    <div class="le-acts">
      ${target!=null&&html`<span>期望 ${fmt(target,x.currency)}</span>`}
      ${same.length>1&&html`<span>最低 ${fmt(low,x.currency)}</span><span>最高 ${fmt(high,x.currency)}</span>`}
    </div>
    ${same.length>30&&html`<small>圖表只列最近 30 筆。</small>`}
  </div>`;
}

async function exportQuotes(x){
  const owner=me.peek().id;
  const {toDelimited}=await import('../../calc/delimited.mjs');
  if(!active(x,owner))return;
  const rows=x.quotes.map(q=>[x.title,q.date,q.price,q.currency,q.qty,q.unit,vendor(q)]);
  download('\ufeff'+toDelimited([['物品','日期','價格','幣別','數量','單位','商家'],...rows],',',{guard:true}),
    '報價-'+today()+'.csv','text/csv;charset=utf-8');
}
export function PriceWatch({x}){
  const h=priceHistory(x),[n,more]=useMore(h.rows.length,12),edit=isCurrentItem(x);
  const lowest=h.best&&pricePerUnit(x,h.best.q),per=10**-digits(x.currency);
  const bySpec=lowest<per||x.qty!==1&&Math.abs(lowest-Math.round(lowest/per)*per)>1e-9;
  if(veiled()||!currencyIndex.has(x.currency)||!edit&&!h.rows.length)return null;
  function remove(index){
    try {removeQuote(x,index);toast('已移除報價',{undo:true});}
    catch(e){toast(e.message,{tone:'warn'});}
  }
  return html`<section class="le-card le-quotes">
    <header><h2>價格追蹤</h2>${edit&&html`<${Btn} size="s" icon="plus" onClick=${()=>openQuote(x)}>記下報價</${Btn}>`}</header>
    ${h.last&&html`<${QuoteChart} history=${h} x=${x}/>`}
    ${h.best&&vendor(h.best.q)&&html`<p>${vendor(h.best.q)} · 每${bySpec?size(x):x.unit||'件'}最低 ${fmt(bySpec?h.low:lowest,x.currency)}</p>`}
    <p class="cz-dim">${h.same.length<h.rows.length?'不同幣別或規格的舊報價只保留原價。':
      '新增或匯入報價後，芝芝會按同一規格比較並標出降價。沒有連線查價。'}</p>
    ${edit&&html`<div class="le-acts"><${Btn} size="s" icon="upload" onClick=${()=>openQuote(x,true)}>匯入報價</${Btn}>
      ${h.rows.length>0&&html`<${Btn} size="s" icon="download" onClick=${()=>exportQuotes(x)}>匯出報價</${Btn}>`}</div>`}
    ${h.rows.length>0&&html`<div class="le-quote-table">
      ${h.rows.slice(0,n).map(({q,index,amount})=>html`<div key=${index} class="le-pairline">
        <span>${q.date}<small translate="no">${vendor(q)}</small></span>
        <b>${fmt(q.price,q.currency)} / ${size(q)}
          ${amount!=null&&size(q)!==size(x)&&html`<small>折合 ${fmt(amount,q.currency)}</small>`}</b>
        ${edit&&html`<${IconBtn} size="s" n="trash" label=${'移除報價 '+label(q)} onClick=${()=>remove(index)}/>`}
      </div>`)}
      ${more}
    </div>`}
  </section>`;
}
