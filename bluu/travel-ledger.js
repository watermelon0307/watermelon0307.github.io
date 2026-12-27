'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const money=T.money,round=T.round;
 const modes=[['expense','支出'],['refund','退款'],['transfer','還款']];
 const method=['現金','卡片','電子支付','其他'];
 const wallets=p=>K.uniq([...p.cities.map(c=>c.currency),p.base,...T.currencies].filter(x=>T.currencies.includes(x)));
 const member=(p,id)=>item(p,'members',id)?.n||'未指定';
 const memberOptions=p=>p.members.map(m=>[m.id,m.n]);
 const history=(p,base,quote)=>p.rates?.[base+'_'+quote]||[];
 const stored=(p,base,quote,d=today())=>{
  if(base===quote)return {d,rate:1};
  const same=history(p,base,quote),inv=history(p,quote,base);
  const sorted=[...same,...inv.map(x=>({...x,rate:+(1/x.rate).toPrecision(9)}))].filter(x=>x.d<=d).sort((a,b)=>b.d.localeCompare(a.d)||b.at-a.at);
  return sorted[0]||null
 };
 function keepRate(q,a,b,rate,d,source='自行輸入'){
  if(a===b||!T.date(d)||!rate)return;
  const list=history(q,a,b);
  q.rates[a+'_'+b]=[{rate,d,source,at:Date.now()},...list.filter(x=>x.d!==d||x.rate!==rate)].slice(0,100)
 }
 async function fx(base,quote,d){
  if(!T.currencies.includes(base)||!T.currencies.includes(quote))throw Error('請選擇幣別。');
  if(!T.date(d)||d>today())throw Error('請選今天或以前的日期。');
  if(base===quote)return {rate:1,d};
  const a=await K.read('https://api.frankfurter.dev/v2/rates?base='+base+'&quotes='+quote+'&date='+d);
  const x=Array.isArray(a)&&a.find(x=>x.base===base&&x.quote===quote&&T.date(x.date)&&x.date<=d&&Number.isFinite(x.rate)&&x.rate>0);
  if(!x)throw Error('找不到這組牌告參考匯率，請手動輸入。');
  return {d:x.date,rate:x.rate,source:'Frankfurter'}
 }
 function settle(p){
  const shares=T.stats(p).shared,out=[],need=[],plus=[];
  for(const m of p.members){const val=Math.round(shares[m.id]*100);if(val)(val>0?plus:need).push({id:m.id,v:Math.abs(val)})}
  while(need.length&&plus.length){
   const a=need[0],b=plus[0],n=Math.min(a.v,b.v);out.push({by:a.id,to:b.id,value:n/100});a.v-=n;b.v-=n;
   if(!a.v)need.shift();if(!b.v)plus.shift()
  }
  return out
 }
 const cash=(p,c)=>round((p.cash?.[c]||0)-p.ledger.filter(x=>x.currency===c&&x.method==='現金'&&x.mode!=='transfer').reduce((a,x)=>a+x.raw*(x.mode==='refund'?-1:1),0));
 function entry(p,x){
  const type=x.mode==='transfer'?'還款':x.mode==='refund'?'退款':x.kind;
  return h`<button class="trCharge" data-a="trCharge:${x.id}">
   <i>${ic(({交通:'transit',住宿:'lodge',餐飲:'pot',退款:'rewind',門票:'pass',還款:'pals'})[type]||'wallet')}</i>
   <span><b>${x.n}</b><small>${J.stamp(x.d)} · ${type}${x.split?' · 分帳':''}${x.method?' · '+x.method:''}</small></span>
   <span><b>${money(x.value,p.base)}</b><small>${x.currency!==p.base?money(x.raw,x.currency):member(p,x.by)}</small></span>${ic('right')}</button>`
 }
 function expenses(p,s){
  const list=p.ledger.slice().sort(T.compare).reverse();
  const kind=s.costFilter||'',shown=list.filter(x=>!kind||x.kind===kind),total=shown.reduce((a,x)=>a+(x.mode!=='transfer'?x.value:0),0);
  return h`<div class="trColumns"><div>${head2('逐筆紀錄','trCSV','匯出 CSV')}
    ${list.length?h`<div class="trShortcuts">${['',...T.expenseTypes.filter(k=>list.some(x=>x.kind===k))].map(k=>chip('trCostFilter:'+k,k||'全部',kind===k))}</div>
     ${shown.map(x=>entry(p,x))}
     ${quiet('合計 '+money(total,p.base)+' · 退款已扣除，旅伴間還款另計。','wallet')}`:empty('wallet','還沒有支出','可以先分配預算，或記下第一筆花費。')}
   </div><div>${head2('隨身錢包','trCash','設定現金')}
    <div class="trWallets">${K.uniq([...Object.keys(p.cash||{}),...list.filter(x=>x.method==='現金'&&x.mode!=='transfer').map(x=>x.currency)]).map(c=>jump('trCash:'+c,'wallet',money(cash(p,c),c),'起始現金 '+money(p.cash?.[c],c)))}</div>
    ${jump('trFX','swap','匯率換算','手動或連線查詢，另存日期和來源')}
    ${jump('trLedgerMore','paper','速記、收據與匯入')}
    ${quiet('本機帳目不會轉帳，也不保存卡號。手帳中的預估費用不會自動變成支出。')}
   </div></div>`
 }
 function budget(p,a){
  const spend=a.by,k=Object.keys(p.allocation),sum=T.expenseTypes.reduce((n,c)=>n+(p.allocation[c]||0),0);
  const by=new Map(),byCity=new Map();
  for(const x of p.ledger.filter(x=>x.mode!=='transfer')){
   const name=x.region||'未指定';
   by.set(x.d,round((by.get(x.d)||0)+x.value));byCity.set(name,round((byCity.get(name)||0)+x.value))
  }
  return h`<div class="trColumns"><div>${head2('分類預算','trBudget','調整預算')}
   ${T.expenseTypes.map((c,i)=>{
    const limit=p.allocation[c]||0,total=k.length?limit:a.budget;
    return h`<div class="trExpenseMeter"><span>${c}</span>
     <i>${K.progress(Math.max(0,spend[i]),Math.max(1,total,spend[i]),c)}</i>
     <b class="${total&&spend[i]>total?'trWarm':''}">${money(spend[i],p.base)}<small>${limit?' / '+money(limit,p.base):''}</small></b></div>`
   })}
   ${quiet('已分配 '+money(sum,p.base)+' · 日均預算 '+money(a.budget/T.days(p),p.base))}
    </div><div>${head2('各地支出')}
    ${[...byCity].map(([n,v])=>h`<div class="trSum"><span>${n}</span><b>${money(v,p.base)}</b></div>`)}
    ${head2('每天的支出')}${[...by].sort().map(([d,v])=>h`<div class="trSum"><span>${day(d)}</span><b>${money(v,p.base)}</b></div>`)}
    ${by.size?'':quiet('新增支出後可以看見統計。')}
    ${jump('trEdit','edit','人數與每人預算',p.size+' 人 · '+money(p.per,p.base)+' / 人')}
   </div></div>`
 }
 function divide(p,a){
  const due=settle(p);
  return h`<div class="trColumns"><section>${head2('分帳餘額',url('group',p),'旅伴')}
   ${p.members.map(m=>{const v=a.shared[m.id]||0;return h`<div class="trSum"><b>${m.n}</b><span>${v>0?'應收':v<0?'應付':'已平衡'}　${money(Math.abs(v),p.base)}</span></div>`})}
   ${head2('結算參考')}${due.length?due.map((r,i)=>jump('trSettle:'+i,'pals',member(p,r.by)+' → '+member(p,r.to),money(r.value,p.base)+' · 登記已還款')):quiet('目前沒有待結算的差額。','check')}
   ${quiet('按本趟旅行的帳本幣別計算到小數點後兩位。只作分帳紀錄，沒有實際扣款或通知旅伴。')}
   </section><section>${head2('共同花費與還款')}${p.ledger.filter(x=>x.mode==='transfer'||x.split).sort(T.compare).reverse().map(x=>entry(p,x))}
   ${p.size===1?jump('trEdit','edit','新增旅行人數','兩人以上可以記下代墊和分帳。'):''}
   </section></div>`
 }
 function page(p,s){
  const a=T.stats(p),m=s.ledger||'items';
  return h`<div class="trLedgerTop"><div><span>整趟預算 · ${money(a.budget,p.base)}</span>
   <h2>${money(a.spent,p.base)}</h2><b>${a.budget?'餘額 '+money(a.left,p.base):'尚未設定預算'}</b>
    <small>行程與票券估計 ${money(a.planned,p.base)}，另計</small></div>
    <div>${icoBtn('trFX','swap','匯率換算')}${btn('trCharge','記一筆','','plus')}</div></div>
    ${J.mode('trLedgerTab',[['items','帳本'],['budget','預算'],['shared','分帳']],m)}
    ${m==='items'?expenses(p,s):m==='budget'?budget(p,a):divide(p,a)}`
 }
 sub('ledger','旅行帳本','wallet',page,'預算');
 ACTS.trLedgerTab=m=>{state(work()).ledger=m;UI.render()};
 ACTS.trCostFilter=k=>{state(work()).costFilter=k;UI.render()};
 ACTS.trCSV=()=>{
  const p=work();K.saveCSV('BLUU-'+p.start+'-ledger',[
   ['日期','項目','類別','地區','付款人','方式','幣別','原幣','換算率','換算日期',p.base+' 金額',...p.members.map(m=>m.n+' 分攤'),'備註'],
   ...p.ledger.slice().sort(T.compare).map(x=>[x.d,x.n,x.mode==='transfer'?'還款':x.kind,x.region,member(p,x.by),x.method,x.currency,x.mode==='refund'?-x.raw:x.raw,x.rate,x.used,x.value,...p.members.map(m=>x.split?.[m.id]||0),x.note])
  ])
 };
 ACTS.trBudget=()=>{
  const p=work(),a=T.stats(p);
  form('分配旅行預算',()=>h`${quiet('整趟 '+money(a.budget,p.base)+' · 這裡填所有旅伴合計的金額。')}
   <div class="bkFields">${T.expenseTypes.map((k,i)=>num('k'+i,k,p.allocation[k]||'',{step:.01,max:6e10,input:'trBudgetCount'}))}</div>
   <p class="trMuted" id="trLeft"></p>${btn('trBudgetEven','均分到各類','s sm','layers')}`,v=>{
    const alloc=Object.fromEntries(T.expenseTypes.map((k,i)=>[k,+v['k'+i]]).filter(x=>x[1]>0)),sum=Object.values(alloc).reduce((a,b)=>a+b,0);
    if(round(sum)>a.budget)throw Error('合計超出總預算，請調整或到旅行資料提高預算。');
    edit(q=>q.allocation=alloc,{p,all:true,msg:'預算已更新'})
   },{after:()=>ACTS.trBudgetCount()})
 };
 ACTS.trBudgetEven=()=>{
  const total=Math.round(T.stats(work()).budget*100),n=T.expenseTypes.length;
  T.expenseTypes.forEach((k,i)=>{$('#modal [name=k'+i+']').value=(Math.round(total*(i+1)/n)-Math.round(total*i/n))/100});
  ACTS.trBudgetCount()
 };
 ACTS.trBudgetCount=()=>{
  const sum=T.expenseTypes.reduce((v,k,i)=>v+Number($('#modal [name=k'+i+']').value),0),p=work();
  $('#trLeft').textContent='未分配 '+money(T.stats(p).budget-sum,p.base)
 };
 ACTS.trCash=k=>{
  const p=work(),c=T.currencies.includes(k)?k:wallets(p)[0];
  form('起始現金',()=>h`${select('c','幣別',wallets(p),c,'trChangeCash')}${num('val','攜帶金額',p.cash?.[c]??'',{req:true,step:.01})}
   ${quiet('會加減同幣別、以現金支付的收支。旅伴間的還款請自行另記。')}`,v=>edit(q=>{q.cash=q.cash||{};q.cash[v.c]=+v.val},{p,all:true,msg:'已更新現金餘額'}))
 };
 ACTS.trChangeCash=(c,el)=>el.form.elements.val.value=work().cash?.[c]??'';
 ACTS.trSettle=i=>{
  const p=work(),v=settle(p)[i];
  if(v)charge(p,null,{by:v.by,to:v.to,n:'還款紀錄',mode:'transfer',raw:v.value,currency:p.base})
 };


 function charge(p,x,preset={}){
  const a=x||{mode:'expense',currency:wallets(p)[0],d:today(),by:p.members[0].id,method:'現金',kind:'餐飲',...preset},members=memberOptions(p);
  const c=a.currency||p.base,info=stored(p,c,p.base,a.d),rate=a.rate||info?.rate;
  const weights=p.members.map(m=>num('w'+m.id,m.n,a.weights?a.weights[m.id]||0:1,{min:0,max:10000,input:'trCalc'}));
  form(x?'修改帳目':'記一筆',()=>h`
   ${group(select('mode','紀錄',p.size===1?modes.slice(0,2):modes,a.mode,'trCalc'),input('d','日期',a.d,'date',{req:true,change:'trRateChanged'}))}
   ${input('n','項目',a.n,'text',{ph:'例　回程車票',req:true})}
   ${group(select('currency','幣別',wallets(p),c,'trRateChanged'),num('raw','原幣金額',a.raw,{min:.01,max:1e10,step:.01,req:true,input:'trCalc'}))}
   <div class="trExBox">
    ${num('rate','換算率 · 每一單位折合 '+p.base,rate,{min:1e-10,max:1e7,input:'trCalc'})}
    <small id="trRateMsg">${a.used?'紀錄採用 '+a.used:info?'上次參考 '+info.d:''}</small>
    ${btn('trLookRate','查詢參考匯率','s sm','globe')}
   </div>
   <div class="trTotal" aria-live="polite"></div>
   <div class="trReal">
    ${group(select('kind','分類',T.expenseTypes,a.kind),select('method','支付方式',method,a.method))}
    ${select('region','地區',[['','未指定'],...K.uniq(p.cities.map(c=>c.name))],a.region)}
   </div>
   ${p.members.length>1?h`
    ${select('by','付款人或收退款的人',members,a.by)}
    <div class="trTransfer">${select('to','還給誰',members,a.to||p.members[1]?.id)}${quiet('請在實際還款之後登記，不會執行轉帳。')}</div>
    <div class="trReal">${check('share','多人分攤',!!a.split,'1','trCalc')}
     <div id="trWeights"><p>用比例分帳。平均分攤可維持 1，未參與的人填 0。</p><div class="bkFields">${weights}</div><div id="trDueNow"></div></div>
    </div>`:''}
   ${area('note','備註',a.note,'不要寫卡號或銀行資料。')}
   ${K.filePick(a.photo,'ph','收據照片')}${quiet('收據只用於核對這筆帳目，請避開敏感卡號。')}`,
   async(v,f,o)=>{
    const n=ensure(v.n),fee=v.mode==='transfer',by=v.by||p.members[0].id,cur=v.currency;
    if(fee&&(!v.to||v.to===by))throw Error('請選擇不同的兩位旅伴。');
    const raw=amount(v.raw,1e10,.01),rate=cur===p.base?1:amount(v.rate,1e7,1e-10),value=round(raw*rate*(v.mode==='refund'?-1:1));
    if(Math.abs(value)>1e12||!value)throw Error('換算後的金額超出範圍，請再確認。');
    const weights=v.share&&!fee?Object.fromEntries(p.members.map(m=>[m.id,amount(v['w'+m.id],10000)])):null;
    const split=weights?T.shares(value,weights):null;
    const use=f._rateRecord?.rate===rate&&f._rateRecord?.cur===cur?f._rateRecord:null;
    const used=use?.d||v.d,source=use?.source||'自行輸入',photo=await K.upload(f,o,x?.photo);
    const r={id:x?.id||uid('l'),mode:v.mode,raw,n,by,weights,split,value,rate,used,source,photo,d:v.d,kind:fee?'還款':v.kind,method:fee?'':v.method,to:fee?v.to:'',region:v.region,note:v.note,currency:cur};
    edit(q=>{J.upsert(q,'ledger',r);keepRate(q,cur,q.base,rate,used,source)},{p,all:true,msg:'已記入帳本',after:()=>K.drop(x?.photo)})
   },{button:x?'更新帳目':'加入帳本',after:f=>{
    if(!f.initialized){f._rateRecord=x?{d:x.used||x.d,rate:x.rate,source:x.source,cur:c}:info?{...info,cur:c}:null;f.initialized=true}
    ACTS.trCalc()
   },extra:()=>x?btn('trDelCharge:'+x.id,'移除','s warn'):''})
 }
 ACTS.trCharge=id=>{
  const p=work();if(!p)return;charge(p,item(p,'ledger',id))
 };
 ACTS.trDelCharge=id=>{const x=item(work(),'ledger',id);remove('ledger',id,'帳目',null,{after:()=>K.drop(x?.photo)})};
 ACTS.trRateChanged=()=>{
  const f=$('#modal form'),e=f.elements,p=work(),cur=e.currency.value,info=stored(p,cur,p.base,e.d.value);
  e.rate.value=info?.rate||'';f._rateRecord=info?{...info,cur}:null;
  $('#trRateMsg').textContent=info?'上次參考 '+info.d:'請填寫換算率。';ACTS.trCalc()
 };
 ACTS.trCalc=()=>{
  const f=$('#modal form');if(!f||!f.elements.currency)return;
  const e=f.elements,p=work(),same=e.currency.value===p.base,fee=e.mode.value==='transfer';
  $('.trExBox',f).hidden=same;e.rate.disabled=same;e.rate.required=!same;
  for(const a of $$('.trReal',f))a.hidden=fee;
  if(e.to){$('.trTransfer',f).hidden=!fee;$('#trWeights').hidden=fee||!e.share.checked}
  const value=round(+e.raw.value*(same?1:+e.rate.value)*(e.mode.value==='refund'?-1:1));
  $('.trTotal',f).textContent=value?money(value,p.base)+(fee?'　不列為支出':''):'等待輸入金額';
  if(f._rateRecord&&f._rateRecord.rate!==+e.rate.value)$('#trRateMsg').textContent='自行輸入';
  if(e.share?.checked&&!fee)try{
   const s=T.shares(value,Object.fromEntries(p.members.map(m=>[m.id,+e['w'+m.id].value])));
   $('#trDueNow').innerHTML=val(Object.entries(s).map(([id,v])=>h`<div class="trSum">${member(p,id)}<b>${money(v,p.base)}</b></div>`))
  }catch{$('#trDueNow').textContent='請設定分攤比例。'}
 };
 function queryFX(f,c,to,d,callback){
  if(!T.date(d)||d>today())return toast('請選今天或以前的日期查詢。');
  if(c===to)return callback({d,rate:1});
  const owner=Sheet.top();
  const dlg={title:'查詢參考匯率',body:()=>h`<p>向 Frankfurter 傳送 ${c}、${to} 和日期 ${d}。只查詢這三項。</p>
    ${quiet('牌告日期可能是上一個交易日。銀行、卡片與現場換匯價格可能不同。')}<p id="trRateStatus" role="status"></p>`,
    foot:()=>h`${btn('close','取消','s')}${btn('trFXAllow','查詢','','globe')}`,
    async query(button){
     button.disabled=true;
     const info=$('#trRateStatus');info.textContent='查詢中…';
     try{
      const r=await fx(c,to,d);
      if(Sheet.top()!==dlg)return;
      Sheet.close();if(Sheet.top()===owner&&f.isConnected)callback(r)
     }catch(e){info.textContent=e.message;button.disabled=false}
    }};
  Sheet.open(dlg)
 }
 ACTS.trFXAllow=el=>Sheet.top()?.query?.(el);
 ACTS.trLookRate=()=>{
  const f=$('#modal form'),e=f.elements,p=work(),c=e.currency.value;
  queryFX(f,c,p.base,e.d.value,info=>{f._rateRecord={...info,cur:c};e.rate.value=info.rate;$('#trRateMsg').textContent=info.d+' · Frankfurter';ACTS.trCalc()})
 };


 function fxPanel(p=work()){
  const a=p?wallets(p):T.currencies,b=p?.base||'TWD',c=a.find(x=>x!==b),d=today();
  const help=(x,y)=>p?stored(p,x,y,d):null;
  form('匯率換算',()=>h`
   ${group(select('src','原幣',a,c,'trPair'),select('to','換算成',a,b,'trPair'))}
   ${group(num('amount','金額',100,{input:'trFXCalc',req:true}),input('d','參考日期',d,'date',{req:true,max:d,change:'trPair'}))}
   ${num('fx','1 原幣的換算率',help(c,b)?.rate||'',{min:1e-10,max:1e7,req:true,input:'trFXCalc'})}
   <div class="trTotal" role="status"></div>
   ${row(btn('trInvert','對調','s sm','swap'),btn('trRateQuery','連線查詢','s sm','globe'))}
   <div id="trPast"></div>
   ${quiet(p?'可手動輸入匯率，儲存後本趟旅行離線也能用。已儲存的支出不會變動。':'可手動輸入匯率。從旅行帳本開啟時，也能為該趟旅行儲存匯率。')}
   ${link('https://frankfurter.dev/','參考匯率 · Frankfurter')}`,(v,f)=>{
    if(!p){Sheet.close();return}
    if(v.src===v.to)throw Error('相同幣別不需要保存。');
    const rate=amount(v.fx,1e7,1e-10),x=f._rateRecord?.rate===rate?f._rateRecord:null;
    edit(q=>keepRate(q,v.src,v.to,rate,x?.d||v.d,x?.source),{p,all:true,msg:'已儲存匯率'})
   },{after:f=>{f.sourceTrip=p||null;if(!f.initialized){f.initialized=true;ACTS.trPair()}},button:p?'儲存這次匯率':'完成'})
 }
 ACTS.trPair=()=>{
  const f=$('#modal form'),e=f.elements,p=f.sourceTrip,a=e.src.value,b=e.to.value,d=e.d.value;
  const x=a===b?{rate:1}:p?stored(p,a,b,d):null;
  f._rateRecord=x||null;e.fx.value=x?.rate||'';e.fx.readOnly=a===b;
  const past=p?history(p,a,b):[];
  $('#trPast').innerHTML=val(h`<p class="trMuted" id="trRateMsg"></p>${past.length?head2('本機紀錄'):''}${past.slice(0,8).map((r,i)=>jump('trRateChoose:'+i,'rewind',r.d+'　'+r.rate,r.source))}`);
  ACTS.trFXCalc()
 };
 ACTS.trFXCalc=()=>{
  const f=$('#modal form'),e=f.elements;
  const rate=e.src.value===e.to.value?1:Number(e.fx.value);
  $('.trTotal',f).textContent=rate?money(rate*+e.amount.value,e.to.value):'等待輸入匯率';
  $('#trRateMsg').textContent=f._rateRecord&&f._rateRecord.rate===rate&&f._rateRecord.d?[f._rateRecord.d,f._rateRecord.source].filter(Boolean).join(' · '):'自行輸入'
 };
 ACTS.trRateChoose=i=>{
  const f=$('#modal form'),e=f.elements;
  const x=history(f.sourceTrip,e.src.value,e.to.value)[i];
  if(x){e.fx.value=x.rate;e.d.value=x.d;f._rateRecord=x;ACTS.trFXCalc()}
 };
 ACTS.trInvert=()=>{
  const f=$('#modal form'),e=f.elements,a=e.src.value,rate=+e.fx.value;
  e.src.value=e.to.value;e.to.value=a;ACTS.trPair();
  if(rate>0){e.fx.value=+(1/rate).toPrecision(9);f._rateRecord=null;ACTS.trFXCalc()}
 };
 ACTS.trRateQuery=()=>{
  const f=$('#modal form'),e=f.elements;
  queryFX(f,e.src.value,e.to.value,e.d.value,info=>{f._rateRecord=info;e.fx.value=info.rate;ACTS.trFXCalc()})
 };
 ACTS.trFX=()=>fxPanel();
 ACTS.trLedgerMore=()=>{
   const p=work();
   form('支出速記',()=>h`${area('line','一行一筆','','例　2027-04-03　地鐵　JPY 480\n午餐 TWD 250',5000,5,true)}
    ${quiet('金額請放在行末，使用三字母幣別。可貼上收據文字或用鍵盤語音輸入。先預覽再確認。')}
    ${J.scanButton?.('line','receipt')||''}`,v=>{
    const rows=v.line.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>{
      const m=s.match(/^(?:(\d{4}-\d\d-\d\d)\s+)?(.+?)\s+(?:([A-Z]{3})\s*)?([\d,]+(?:\.\d\d?)?)$/i);
      if(!m)throw Error('讀不到這一行 · '+s.slice(0,66));
      const [,d=today(),n,c=p.base,r]=m,cur=c.toUpperCase();
      if(!T.date(d)||!T.currencies.includes(cur)||!/^(\d+|\d{1,3}(,\d{3})+)(\.\d\d?)?$/.test(r))throw Error('請確認日期、幣別和金額。');
      const info=stored(p,cur,p.base,d);if(!info)throw Error('請先在匯率換算中儲存 '+cur+' → '+p.base+' 參考匯率。');
      const raw=amount(r.replaceAll(',',''),1e10,.01),kind=/車|鐵|交通|地鐵|公車|航班/.test(n)?'交通':/餐|食|飲|麵|咖啡/.test(n)?'餐飲':/房|住宿/.test(n)?'住宿':'其他';
      const value=round(raw*info.rate);if(!value||value>1e12)throw Error('請確認金額。');
      return {id:uid('l'),n:T.str(n),d,kind,currency:cur,mode:'expense',raw,value,rate:info.rate,used:info.d,source:info.source,by:p.members[0].id,method:'其他'}
    });
    if(!rows.length||rows.length>100)throw Error('請一次預覽 1 至 100 筆。');
    form('核對收據草稿',()=>h`${rows.map(x=>check('take',h`<b>${x.n} · ${money(x.value,p.base)}</b><small>${x.d} · ${x.kind} · ${money(x.raw,x.currency)} × ${x.rate}</small>`,true,x.id))}${quiet('只會記在本趟帳本，可以再修改付款方式和分攤對象。')}`,(v,f)=>{
     const ids=new FormData(f).getAll('take');if(!ids.length)throw Error('請選擇要加入的紀錄。');
     edit(q=>q.ledger.push(...rows.filter(x=>ids.includes(x.id))),{p,all:true,msg:'帳本已更新'})
    },{button:'加入勾選項目'})
   },{button:'預覽帳目'})
 };
 Object.assign(J,{charge,fxPanel,settle,stored,keepRate,member,history,cash,wallets})
})();
