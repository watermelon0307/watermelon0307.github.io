'use strict';
/* One ledger entry per document. Lines are local annotations, never
   separate payments. Only explicitly selected items leave the draft. */
const BluuReceipt=window.BluuReceipt=(()=>{
 const D=BluuDay,K=BluuKit,{text,assert,enabled}=D,{attr,input,group,check,quiet}=K;
 const Max=40,perPage=5;
 const hints=[
   ['TWD',/NT\$|新台幣|新臺幣|台幣|臺幣/i],['USD',/US\$|美[元金]/i],['JPY',/日[元圓]|円/i],
   ['CNY',/RMB|人民幣|人民币/i],['KRW',/₩|韓元|\d\s*원/i],['HKD',/港[幣元]|HK\$/i],
   ['EUR',/€|歐元/],['GBP',/£|英鎊/],['CAD',/CA\$|加幣/i],['SGD',/SG\$|新加坡元/i],
   ['AUD',/AU\$|澳幣/i]
 ];
 function codes(s){
   const found=new Set(hints.filter(([,p])=>p.test(s)).map(([c])=>c));
   for(const w of s.toUpperCase().match(/[A-Z]+/g)||[])if(BluuMoney.currencies.includes(w))found.add(w);
   return [...found]
 }
 const moneyPattern=()=>{
    const unit='(?:新臺幣|新台幣|台幣|臺幣|人民幣|人民币|港幣|美金|美元|日[元圓]|韓元|歐元|RMB|'+
       BluuMoney.currencies.join('|')+'|(?:NT|HK|US|CA|AU|SG)?[$£€¥₩])';
    return '(?:'+unit+'\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(?:[円元圓원]|'+unit+'))?'
 };
 let lead,item;
 function money(s,line=false){
   lead??=new RegExp('^('+moneyPattern()+')(?=$|\\s|[|;])','i');
   item??=new RegExp('^(.+?)\\s+('+moneyPattern()+')$','i');
   const match=s.match(line?item:lead);
   if(!match)return;
   const amt=match.at(-1);
   if(!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(amt))return;
   const n=amt.replaceAll(',','');
   if(+n>0&&+n<100000000)return {n,part:match.at(-2),prefix:line?match[1]:''}
 }
 const labels=[
    /(?:實付(?:金額)?|实付(?:金额)?|已付(?:金額)?|支付金[額额]|お支払(?:い)?金額|결제\s*금액|\bamount\s+paid\b|\bpaid\s+total\b)/ig,
    /(?:應付(?:金額)?|应付(?:金额)?|總計(?:金額)?|总计(?:金额)?|消費總額|价税合计|総合計|총\s*결제|합계|\bgrand\s+total\b|\btotal\s+(?:paid|due)\b|\bamount\s+due\b)/ig,
    /(?:總額|总额|合計(?:金額)?|合计(?:金额)?|\btotal(?:\s+amount)?\b)/ig
 ];
 const ignored=/(?:小[計计]|[稅税]額|[税稅]金|[稅税]前|[稅税]率|折扣|優惠|件數|数量|數量|點數|現金|找零|找續|付款方式|부가세|거스름돈|\b(?:sub[\s-]*total|tax|vat|tip|cash|change|discount|savings?|items?)\b)/i;
 // Never silently choose between two conflicting totals. A bare dollar
 // or yen sign is ambiguous. Keep the selection blank in those cases.
 function bill(raw){
   const s=String(raw||'').slice(0,6000).normalize('NFKC');
   const rows=s.split(/[\r\n]+/).map(x=>x.trim()).filter(Boolean),candidates=[];
   for(const re of labels){
      for(const row of rows){
         re.lastIndex=0;
         for(const m of row.matchAll(re)){
            const left=row.slice(0,m.index).split(/[|;，,]/).pop();
            if(ignored.test(left+m[0]))continue;
            const right=row.slice(m.index+m[0].length).replace(/^\s*[:=]?\s*/,'');
            const value=money(right);
            if(!value||/^\s*(?:件|項|個|點|枚|品|%|x\b|×|[+\-*\/]|\d)/i.test(right.slice(value.part.length)))continue;
            candidates.push(value)
         }
      }
      if(candidates.length)break
   }
   const vals=new Set(candidates.map(v=>+v.n));
   const local=codes(candidates.map(v=>v.part).join(' '));
   const list=local.length?local:codes(s);
   const amb=list.length>1||(!list.length&&/[$¥£₩€]/.test(s)),mixed=vals.size>1||local.length>1;
   return {amount:mixed?'':candidates[0]?.n||'',cur:amb?'':list[0]||'TWD',mixed}
 }
 const excluded=/(?:稅|税|小計|小计|單價|會員|條碼|電話|地址|編號|發票|單號|單據|收據|時間|日期|號碼|統編|折讓|服務費|運費|信用卡|卡號|卡別|簽單|收銀|付款|應收|實收|お釣り|預り|割引|預かり|預り金|할인|카드|현금|\b(?:subtotal|visa|card|credit|debit|auth|date|time|tel|balance|gst|refund|receipt|invoice|shipping|coupon|member|store|payment|service\s+charge)\b)/i;
 const blocked=/(?:酒|啤|香檳|威士忌|伏特加|菸|烟|彩票|彩券|\b(?:wine|liquor|vodka|whisky|whiskey|beer|champagne|tobacco|cigarettes?|vape|lottery)\b|ビール|ワイン|たばこ|맥주|소주|담배)/i;
 function quantity(v){
    const m=String(v||'').normalize('NFKC').trim().match(/^(\d{1,6}(?:\.\d{1,3})?)\s*([A-Za-z]{1,5}|[\u3400-\u9fff]{1,3})?$/);
    return m&&+m[1]>0?{q:+m[1],u:m[2]||''}:null
 }
 // No inferred unit prices, no ambiguous "2 x $5" arithmetic.
 function detect(raw,cur){
   const s=String(raw||'').slice(0,6000).normalize('NFKC'),out=[];
   for(const line of s.split(/[\r\n]+/)){
     const row=line.trim().replace(/\s+/g,' ');
     if(row.length>108||ignored.test(row)||excluded.test(row)||blocked.test(row)||labels.some(re=>{re.lastIndex=0;return re.test(row)})||
        /(?:\d[\s-]?){7}|[\d][-/.:]\d\d[-/:]|@|https?:|www\.|[<>#%]|[*×]\s*[$¥£₩€]/i.test(row))continue;
     const match=money(row,true);if(!match||cur&&codes(match.part).some(c=>c!==cur))continue;
     let n=match.prefix.trim(),qty='';
     if(/(?:^|\s)[-+]|[\d]\s*[*×x]\s*$|(?:\d+\.\d+|[×*])$/.test(n))continue;
     const front=n.match(/^(\d{1,5})\s*[x×*]\s+(.+)$/i);
     const back=n.match(/^(.+?)(?:\s*[x×*]\s*|\s+)(\d{1,5}(?:\.\d{1,3})?\s*(?:件|盒|包|支|個|顆|公斤|公克|瓶|袋|本|杯|罐|kg|g|ml|l)?)$/i);
     if(front){qty=front[1];n=front[2]}else if(back){n=back[1];qty=back[2]}
     if(n.length>64||!/[A-Za-z\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(n)||/[\dA-Za-z][-.]\d{2}$/i.test(n)||qty&&!quantity(qty))continue;
     out.push({n,qty,amount:match.n})
   }
   return out
 }

 function readLine(s,cur){
   if(typeof s!=='string')throw Error('明細格式有誤');
   const [n,qty,amount,...other]=s.split('\t');
   assert(!other.length&&n&&n===text(n,64)&&qty===text(qty,12)&&(!qty||quantity(qty))&&amount===text(amount,16),'請核對品名與數量');
   return {n,qty,amount,cost:amount?BluuMoney.minor(amount,cur):null}
 }
 const rows=x=>(x.slipLines||[]).map(s=>readLine(s,x.cur));
 function valid(x){
    if(Object.hasOwn(x,'slipDraft'))return false;
    if(!Object.hasOwn(x,'slipLines'))return true;
    if(!Array.isArray(x.slipLines)||x.slipLines.length>Max)return false;
    try{return !x.slipLines.length||x.flow==='支出'&&rows(x).length===x.slipLines.length}catch{return false}
 }
 const controls=(r,i,on)=>h`<div class="drItem">
    ${check('slUse'+i,'保留第 '+(i+1)+' 項',on)}
    ${input('slName'+i,'品名',r.n,'text',{maxlength:64,ph:'商品名稱'})}
    ${group(input('slQty'+i,'數量',r.qty,'text',{maxlength:12,ph:'例　2 盒'}),input('slSum'+i,'小計',r.amount,'text',{maxlength:16,ph:'選填'}))}
 </div>`;
 // Duplicates are advisory and private. A second purchase is possible.
 const sameKey=v=>String(v).normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 function duplicate(f){
    if(BluuSpace.privateView())return '';
    const {flow,n,d,amount,cur}=f.elements;
    if(flow.value!=='支出'||!d.value||!n.value||!amount.value)return '';
    let cost;
    try{cost=BluuMoney.minor(amount.value,cur.value)}catch{return ''}
    const merchant=sameKey(n.value);
    const item=D.all('wallet').find(x=>x.d===d.value&&x.flow==='支出'&&x.cur===cur.value&&
       x.cost===cost&&sameKey(x.n)===merchant);
    return item?item.id+'@'+item.updated:''
 }
 function editor(x){
    const manual=rows(x),incoming=x.slipDraft||[],list=manual.length?manual:incoming;
    return h`${Array.isArray(x.slipDraft)?h`<div class="drDup" hidden>
       ${quiet('當天已有同名同額支出','wallet')}${check('slSame','確認是另一筆消費')}
    </div>`:''}<details class="drSlip"${attr('open',!!incoming.length)}><summary>收據明細 <span>${list.length?Math.min(list.length,Max)+' 項':'選填'}</span></summary>
        ${quiet('只保留勾選的品項')}
        ${list.length>Max?quiet('顯示前 40 項，請逐項核對'):''}
        <div class="drTools"><button type="button" data-slip="fill">全選</button><button type="button" data-slip="clear">全不選</button><span class="drChecked"></span></div>
        <div class="drSum" aria-live="polite"></div>
        <div class="drLines">${list.slice(0,Max).map((r,i)=>controls(r,i,!!manual.length))}</div>
        <div class="drPages"><button type="button" data-slip="prev" aria-label="上一頁">${ic('left')}</button>
          <span aria-live="polite"></span>
          <button type="button" data-slip="next" aria-label="下一頁">${ic('right')}</button></div>
        <button type="button" class="drMore" data-slip="add">${ic('plus')}增加品項</button>
     </details>`
 }
 function collect(f,cur){
    const values=[],els=f.elements;
    const count=f.querySelector('.drLines').children.length;
    for(let i=0;i<count;i++){
       if(!els['slUse'+i].checked)continue;
       const entry=[text(els['slName'+i].value,64),text(els['slQty'+i].value,12),text(els['slSum'+i].value,16)].join('\t');
       try{values.push(readLine(entry,cur))}catch(err){throw Object.assign(Error('第 '+(i+1)+' 項 · '+err.message),{rowIndex:i})}
    }
    return values
 }
 function compare(list,total,cur){
    if(!list.length)return '明細不會改變實付總額';
    if(list.some(v=>v.cost==null))return '部分小計未填 · 只記總額';
    const sum=list.reduce((v,r)=>v+r.cost,0),diff=total-sum;
    return diff?'已選 '+BluuMoney.money(sum,cur)+' · 差 '+BluuMoney.money(diff,cur):'與實付相符 · '+BluuMoney.money(sum,cur)
 }
 function bind(f){
    const warning=f.querySelector('.drDup');
    const root=f.querySelector('.drSlip'),el=f.elements,items=root.querySelector('.drLines'),total=root.querySelector('.drSum');
    const nav=root.querySelector('.drPages');
    let page=0;
    function reveal(i,focus){
        page=Math.floor(i/perPage);root.open=true;
        refresh();root.scrollIntoView({block:'start'});
        if(focus)el['slName'+i].focus()
    }
    function refresh(event){
       if(warning&&(!event||['flow','n','d','amount','cur','account'].includes(event.target.name))){
          const key=duplicate(f);
          if(warning.dataset.found!==key)el.slSame.checked=false;
          warning.dataset.found=key;warning.hidden=!key
       }
       const n=items.children.length,hasPages=n>perPage;
       nav.hidden=!hasPages;
       nav.querySelector('span').textContent=(page+1)+' / '+Math.ceil(n/perPage);
       nav.querySelector('[data-slip=prev]').disabled=page===0;
       nav.querySelector('[data-slip=next]').disabled=(page+1)*perPage>=n;
       root.querySelector('[data-slip=fill]').textContent=hasPages?'勾選此頁':'全選';
       root.querySelector('[data-slip=clear]').textContent=hasPages?'取消此頁':'全不選';
       root.querySelector('.drChecked').textContent='已選 '+items.querySelectorAll(':checked').length+'/'+n;
       Array.from(items.children).forEach((row,i)=>row.hidden=Math.floor(i/perPage)!==page);
       root.hidden=el.flow.value!=='支出'&&!n;
       root.querySelector('summary span').textContent=n?n+' 項':'選填';
       root.querySelector('.drMore').hidden=n>=Max;
       root.querySelector('.drTools').hidden=!n;
       try{
          const list=collect(f,el.cur.value);
          total.textContent=list.length&&el.flow.value!=='支出'?'明細僅供支出使用':compare(list,el.amount.value?BluuMoney.minor(el.amount.value,el.cur.value):0,el.cur.value);
          if(list.length&&!el.amount.value)total.textContent='請核對上方實付總額'
       }catch(err){total.textContent=err.message}
    }
    root.addEventListener('click',e=>{
       const key=e.target.closest('[data-slip]')?.dataset.slip;
       if(!key)return;
       if(key==='add'){
          const i=items.children.length;if(i>=Max)return;
          items.insertAdjacentHTML('beforeend',val(controls({n:'',qty:'',amount:''},i,true)));
          return reveal(i,true)
       }else if(key==='clear'||key==='fill'){
          for(const b of items.querySelectorAll('.drItem:not([hidden]) input[type=checkbox]'))b.checked=key==='fill'
       }else if(key==='prev'||key==='next'){
          const i=(page+(key==='next'?1:-1))*perPage;
          if(i>=0&&i<items.children.length)return reveal(i,false)
       }
       refresh()
    });
    root.revealSlip=i=>reveal(i,true);
    f.addEventListener('input',refresh);f.addEventListener('change',refresh);refresh()
 }
 function read(v,f,x){
    if(Array.isArray(x.slipDraft)){
       const warning=f.querySelector('.drDup'),key=duplicate(f);
       if(key&&(warning.dataset.found!==key||!v.slSame)){
          warning.dataset.found=key;warning.hidden=false;f.elements.slSame.checked=false;
          f.elements.slSame.focus();throw Error('請核對當天的同名支出')
       }
    }
    let values;
    try{values=collect(f,v.cur)}catch(e){if(Number.isInteger(e.rowIndex))f.querySelector('.drSlip').revealSlip(e.rowIndex);throw e}
    if(!values.length&&!Object.hasOwn(x,'slipLines'))return {};
    assert(!values.length||v.flow==='支出','請先取消明細勾選');
    const slipLines=values.map(r=>[r.n,r.qty,r.cost==null?'':String(r.cost/BluuMoney.factor(v.cur))].join('\t'));
    return {slipLines}
 }
 function summary(x){
    if(!x.slipLines?.length)return '';
    const data=rows(x);
    return h`<details class="drSaved"${attr('open',data.length<=perPage)}><summary>收據明細 · ${data.length} 項</summary>
       ${quiet(compare(data,x.cost,x.cur))}
       ${data.map((v,i)=>jump('drPick:'+x.id+':'+i,'pantryBag',v.n,D.words([v.qty,v.cost?BluuMoney.money(v.cost,x.cur):''])))}
    </details>`
 }
 const canTake=()=>enabled('wallet')&&!BluuSpace.privateView();
 const isFood=v=>enabled('pantry')&&v.n.length<=24;
 ACTS.drPick=(id,i)=>{
    const x=D.get(id);
    if(!canTake()||x?.kind!=='wallet'||!Number.isInteger(+i)||+i<0||+i>39||!x.slipLines?.[+i])return toast('請確認隱私與應用設定');
    const v=rows(x)[+i],o={title:'收據品項',slip:x,ix:+i,protected:true,body:()=>h`<div class="dyDetails">
     <div class="dySummary">${img('dy_shopping')}<div><b>${v.n}</b><small>${D.words([v.qty,v.cost?BluuMoney.money(v.cost,x.cur):''])}</small></div></div>
     ${blocked.test(v.n)?quiet('此項僅能查看'):h`${enabled('shopping')?jump('drUse:shopping','pantryBag','加入回購清單'):''}
     ${enabled('prices')&&v.cost?jump('drUse:prices','compare','加入商品比價'):''}
     ${enabled('supplies')?jump('drUse:stock','hmRack','登記家用品'):''}
     ${isFood(v)?jump('drUse:food','pot','核對食材入庫'):''}`}
    </div>`};Sheet.open(o)
 };
 ACTS.drUse=k=>{
    const o=Sheet.top(),x=o?.slip;
    if(!x||x!==D.get(x.id)||!canTake())return toast('紀錄已變更，請重新開啟');
    const v=rows(x)[o.ix];if(!v||blocked.test(v.n))return;
    const a=quantity(v.qty)||{},n=v.n;
    const qty={qty:a.q||1,unit:['件','盒','瓶','包','g','kg','mL','L'].includes(a.u)?a.u:'件'};
    const price={cur:x.cur,cost:v.cost, ...qty,n};
    if(k==='food'&&isFood(v)){
       try{return BluuKitchenScan.review([{n,q:a.q,u:a.u}],false,x.d)}catch{return toast('請改用手動入庫')}
    }
    if(k==='stock'&&enabled('supplies'))return BluuHomeUI.editors.stock(null,'','',{n});
    const tip={notice:'請核對品名、數量和單位'};
    if(k==='shopping'&&enabled(k))return D.edit('shopping','',{...price,category:'回購',d:today(),place:x.n},tip);
    if(k==='prices'&&v.cost&&enabled(k))return D.edit('prices','',{...price,d:x.d,store:x.n},tip)
 };
 return {bill,detect,valid,editor,bind,read,summary,rows}
})();
