'use strict';
/* Manual ledgers and stationery. Monetary values are exact minor units.
   This component does not sign in to any bank, place orders or pay bills. */
const BluuMoney=window.BluuMoney=(()=>{
 const D=BluuDay,K=BluuKit,J=BluuAgenda,T=BluuTravel,A=BluuApps,H=BluuHome;
 const {input,num,area,form,group,quiet,check,attr,row,select,ensure,uniq}=K;
 const {all,get,history,app,words,assert,text,dayName,enabled,item,done}=D;
 const nav=['wallet','accounts','shares','subscription','shopping','parcels','returns','prices','coupon','gift'];
 const mode=['支出','收入','退款'],categories=['日用','餐飲','交通','學習','購物','娛樂','居住','旅行','家用','寵物','薪資','獎學金','其他'];
 const currencies=T.currencies.slice();
 const digits=c=>['TWD','JPY','KRW','VND','ISK'].includes(c)?0:2;
 const factor=c=>10**digits(c);
 const formatters=new Map();
 const fmt=(v,c)=>{
   if(!formatters.has(c))formatters.set(c,new Intl.NumberFormat('zh-TW',{minimumFractionDigits:digits(c),maximumFractionDigits:digits(c)}));
   return formatters.get(c).format(v/factor(c))
 };
 const money=(v,c='TWD')=>c+' '+fmt(v,c);
 const moneyOf=x=>x.cost==null?'':money(x.cost,x.cur);
 const strings=J.basicStrings;
 const limit=99_999_999;
 const minor=(v,c,zero=false,signed=false)=>{
    assert(currencies.includes(c),'請選擇幣別');
    let str=String(v??'').trim().normalize('NFKC');
    if(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(str))str=str.replaceAll(',','');
    if(str[0]==='.')str='0'+str;
    const m=str.match(/^(-?)(\d+)(?:\.(\d*))?$/);
    assert(m&&(signed||!m[1])&&+m[2]<=limit,'請輸入有效金額');
    const count=digits(c),decimal=(m[3]||'').replace(/0+$/,'');
    assert(decimal.length<=count,count?'請保留兩位小數以內':c+' 請填整數');
    const result=(+m[2]*factor(c)+Number(decimal.padEnd(count,'0')))*(m[1]?-1:1);
    assert(zero||result!==0,'金額需大於零');return result
 };
 const correct=(x,optional=false,signed=false)=>currencies.includes(x.cur)&&(optional&&x.cost===null||
     Number.isSafeInteger(x.cost)&&(signed||x.cost>0)&&Math.abs(x.cost)<(limit+1)*factor(x.cur));
 const price=(x,name='金額',opt={})=>group(
    num('amount',name,x.cost!=null?x.cost/factor(x.cur||'TWD'):x.amount??'',{min:opt.signed?-limit:0,max:limit+.99,req:!opt.optional,step:'any',ph:opt.optional?'選填':'0'}),
    select('cur','幣別',currencies,x.cur||'TWD'));
 const readPrice=(v,optional=false,signed=false)=>({cur:v.cur,cost:v.amount===''&&optional?null:minor(v.amount,v.cur,signed,signed)});
 const ref=(x,kind)=>x?.kind===kind?x:null;
 const sign=x=>x.flow==='支出'?-1:1;
 const signed=x=>sign(x)*x.cost;
 const asOf=()=>today().slice(0,7);
 const confirmLink=x=>x.url?J.ensureURL(x.url):'';
 const account=id=>ref(get(id),'accounts');
 // A single ledger scan joins accounts and scheduled payments. Never
 // coalesce currencies. An edit or an undo replaces the entry index.
 // One purchase can have several parcels and several partial returns.
 // A ledger movement is user-confirmed. Shipping status alone is never money.
 const orderKinds=['shopping','parcels','returns','gift','wallet'];
 const validOrder=x=>x.orderRef===undefined||x.orderRef===''||T.validId(x.orderRef)&&x.id!==x.orderRef;
 const orderKey=x=>x.orderRef||x.id;
 const linked=x=>x&&orderKinds.includes(x.kind)&&(x.kind!=='wallet'||x.flow!=='收入'&&(!x.origin||!!x.orderRef));
 const orderRows=x=>linked(x)?links().byOrder.get(orderKey(x))||[]:[];
 const orderVisible=x=>enabled(x.kind)&&!BluuSpace.privateView();
 const orderCaption=x=>words([x.status||x.flow||x.category,dayName(x.d),moneyOf(x)]);
 const purchase=x=>orderRows(x).find(y=>y.kind==='wallet'&&y.flow==='支出');
 const paid=(x,d)=>x.kind==='subscription'?exists(x.id,d):x.kind==='returns'?
    links().refunded.get(x.id):purchase(x);
 function attachable(x,z){
    if(!linked(x)||!linked(z)||!orderVisible(x)||!orderVisible(z)||x.id===z.id||orderKey(x)===orderKey(z))return false;
    if(x.orderRef||orderRows(x).length!==1||x.kind==='wallet'&&x.origin)return false;
    if(x.kind==='wallet'&&x.flow==='支出'&&purchase(z))return false;
    return true
 }
 function isSingle(x){return !x.orderRef&&orderRows(x).length===1}
 function orderButtons(x){
    if(!linked(x)||!orderVisible(x))return '';
    const list=orderRows(x).filter(y=>x.id!==y.id&&orderVisible(y)).sort(D.dateSort),single=isSingle(x);
    const mayAdd=single&&orderKinds.some(k=>enabled(k)&&D.index().groups.get(k)?.some(y=>attachable(x,y)));
    const hasLink=!!x.orderRef;
    if(!list.length&&!mayAdd&&!hasLink)return '';
    const a=list.length?aggregate([x,...list].filter(y=>y.kind==='wallet')):[];
    const net=a.map(b=>b.expenses&&b.refunds?'扣除退款 '+money(b.expenses-b.refunds,b.cur):'').filter(Boolean);
    return h`<section class="dwOrder">
        <div><b>同一筆購物</b>${mayAdd?btn('dwMatch:'+x.id,'連結紀錄','g sm','plus'):
           hasLink?btn('dwDetach:'+x.id,'解除連結','g sm','close'):''}</div>
        ${net.map(n=>h`<strong>${n}</strong>`)}
        ${list.length?h`<div class="dyStack">${list.map(y=>jump('dwFollow:'+y.id,app(y.kind).icon,D.title(y.kind)+' · '+y.n,orderCaption(y)))}</div>`:
           quiet(hasLink?'未顯示其他紀錄':'可連結收據、包裹或退貨')}
    </section>`
 }
 ACTS.dwFollow=id=>{
    const v=get(id),open=get(Sheet.top()?.dyView);
    if(!v||!open||!orderVisible(v)||!orderVisible(open)||!orderRows(v).includes(open))return;
    if(Sheet.st.at(-2)?.dyView===id)Sheet.close();
    else{
       if(Sheet.top().orderFollow)Sheet.close();
       if(Sheet.top()?.dyView!==id){D.view(id);Sheet.top().orderFollow=true}
    }
 };
 function matches(x,q=''){
    const terms=BluuFind.terms(q),name=H.clean(x.n);
    const rows=orderKinds.filter(enabled).flatMap(k=>D.index().groups.get(k)||[]).filter(y=>{
       if(!attachable(x,y))return false;
       return !terms.length||BluuFind.match({title:y.n,detail:words([y.code,y.store,y.place,D.title(y.kind),y.d,y.status,moneyOf(y)])},terms)
    });
    const scores=new Map(rows.map(y=>[y,(name&&H.clean(y.n)===name?16:0)+(x.code&&x.code===y.code?32:0)+
       (x.cur===y.cur&&x.cost&&x.cost===y.cost?4:0)+(y.kind==='parcels'?2:y.kind!==x.kind?1:0)]));
    // A parcel and all its returns may have an identical tracking number.
    // Present one destination per order. Prefer the original parcel.
    const seen=new Set();
    return rows.sort((a,b)=>scores.get(b)-scores.get(a)||(b.kind==='parcels')-(a.kind==='parcels')||b.updated-a.updated)
       .filter(y=>{const id=orderKey(y);if(seen.has(id))return false;seen.add(id);return true})
 }
 function drawMatches(o){
    const a=matches(o.matchOrder,o.query);
    return h`<div class="dyStack">${a.slice(0,o.count).map(y=>{
        const count=orderRows(y).filter(orderVisible).length;
        return jump('dwAttach:'+y.id,app(y.kind).icon,D.title(y.kind)+' · '+y.n,
              words([orderCaption(y),y.store||y.place,y.code,count>1?'已連結 '+count+' 筆':'']))
    })}
        ${!a.length?quiet('找不到可連結的紀錄'):''}
        ${a.length>o.count?btn('dwNextMatches','顯示更多','g wide'):''}</div>`
 }
 ACTS.dwMatch=id=>{
    const x=get(id);
    if(!linked(x)||!orderVisible(x)||!isSingle(x))return;
    const o={matchOrder:x,title:'連結已有紀錄',protected:true,count:28,query:'',
       body:()=>h`<div class="dyDetails"><div class="dySummary">${D.art(x)}<div><b>${x.n}</b><small>${orderCaption(x)}</small></div></div>
          ${quiet('只做連結，不會新增收支')}
          <input class="in" placeholder="搜尋品名、店家或單號" aria-label="搜尋購物紀錄" data-i="dwFindOrder" value="${o.query}" maxlength="100">
          <div id="dwMatches">${drawMatches(o)}</div></div>`};
    Sheet.open(o)
 };
 ACTS.dwFindOrder=v=>{
    const o=Sheet.top(),a=$('#dwMatches');if(!o?.matchOrder||!a)return;
    o.query=v;o.count=28;a.innerHTML=val(drawMatches(o))
 };
 ACTS.dwNextMatches=()=>{
    const o=Sheet.top(),a=$('#dwMatches');if(!o?.matchOrder||!a)return;
    o.count+=28;a.innerHTML=val(drawMatches(o))
 };
 ACTS.dwAttach=id=>{
    const x=Sheet.top()?.matchOrder,y=get(id);
    if(!attachable(x,y))return;
    ask2('連結為同一筆購物？',words([x.n,y.n],' ↔ '),'連結',()=>{
       if(get(x.id)!==x||get(id)!==y||!attachable(x,y))return toast('紀錄已變更');
       try{
          D.record(x,{orderRef:orderKey(y)},{title:'連結購物紀錄',toast:'已連結'});
          Sheet.close();D.update()
       }catch(e){toast(e.message)}
    })
 };
 ACTS.dwDetach=id=>{
    const x=get(id);if(!linked(x)||!x.orderRef||!orderVisible(x))return;
    if(orderRows(x).some(y=>y.kind==='wallet'&&y.origin===id))return toast('請先解除收支連結');
    ask2('解除這筆連結？','收支與其他紀錄都會保留','解除',()=>{
       if(get(x.id)!==x||!orderVisible(x))return toast('紀錄已變更');
       try{
          D.record(x,{orderRef:'',...(x.kind==='wallet'?{origin:'',on:''}:{})},{title:'解除購物連結',toast:'已解除'});
          D.update()
       }catch(e){toast(e.message)}
    })
 };
 ACTS.dwReceive=(id,k)=>{
    const x=get(id);
    if(!x||x.kind!=='parcels'||x.status!=='已收到'||!orderVisible(x)||!['outfits','appliances'].includes(k))return;
    const b=enabled('wallet')?purchase(x):null;
    copyForm(x,k,{n:x.n,...(k==='appliances'&&b?{purchase:b.d}:{})},{
       notice:k==='appliances'?'請核對購買日和保固期限':'加上照片或選擇衣物圖示',show:true
    })
 };
 let ledger;
 function links(){
   const entry=D.index().entry;
   if(ledger?.entry===entry)return ledger;
   const labels=new Set(['日常']),used=new Set(),sums=new Map(),bills=new Map();
   for(const r of entry.groups.get('wallet')||[]){
      labels.add(r.book);
      if(r.account){
         used.add(r.account);
         const key=r.account+'/'+r.cur;sums.set(key,(sums.get(key)||0)+signed(r))
      }
      if(r.origin&&r.on){
         const key=r.origin+'/'+r.on;
         if(!bills.has(key))bills.set(key,[]);
         bills.get(key).push(r)
      }
   }
   const byOrder=new Map(),refunded=new Map();
   for(const k of orderKinds)for(const r of entry.groups.get(k)||[]){
      if(!linked(r))continue;
      const key=orderKey(r);
      if(!byOrder.has(key))byOrder.set(key,[]);
      byOrder.get(key).push(r);
      if(r.kind==='wallet'&&r.flow==='退款'&&r.origin)refunded.set(r.origin,r)
   }
   return ledger={entry,labels,used,sums,bills,byOrder,refunded}
 }
 const books=()=>[...links().labels];
 const balance=x=>x.cost+(links().sums.get(x.id+'/'+x.cur)||0);
 const isUsed=x=>links().used.has(x.id);
 const exists=(id,d,editing='')=>links().bills.get(id+'/'+d)?.find(r=>r.id!==editing);
 const send=x=>A.allowed('chizu')&&BluuChizu.hosted&&x.flow==='支出'?jump('czSendDay:'+x.id,'wallet','交給芝芝','先核對支出草稿'):'';
 const shell=(k,en,content,opts={})=>D.shell(k,content,{en,nav,...opts});
 const side=(k,ico,n,m,cmd=D.route(k))=>enabled(k)?jump(cmd,ico,n,m):'';
 function linkActions(x){
    return h`${orderButtons(x)}${send(x)}
      ${enabled('shares')&&x.flow==='支出'?jump('dwSplit:'+x.id,'pals','用這項支出分帳'):''}
      ${enabled('returns')&&x.flow==='支出'?jump('dwCopy:'+x.id+':returns','swap','建立退換貨提醒'):''}
      ${x.origin&&!x.orderRef&&get(x.origin)&&enabled(get(x.origin).kind)?jump('dyView:'+x.origin,'right','查看來源'):''}`
 }
 D.define('accounts',{title:'帳戶',date:false,name:'帳戶暱稱',example:'例　隨身零用錢',
    first:x=>h`${quiet('只記暱稱，不填卡號或密碼','lock')}
      ${select('type','類別',['現金','電子錢包','銀行帳戶','信用卡','其他'],x.type)}
      ${price(x,'期初餘額',{signed:true})}`,
    read:(v,f,x)=>{
      assert(!isUsed(x)||x.cur===v.cur,'已有收支，無法改幣別');
      return {type:text(v.type),...readPrice(v,false,true)}
    },
    valid:x=>correct(x,false,true)&&typeof x.type==='string',
    blocked:x=>isUsed(x)?'請先移除收支的帳戶連結':'',
    caption:x=>words([x.type,money(balance(x),x.cur)]),
    details:x=>[['期初餘額',moneyOf(x)],['目前餘額',money(balance(x),x.cur)]],
    actions:x=>enabled('wallet')?h`${head2('相關收支','dwByAccount:'+x.id,'全部')}
       ${all('wallet').filter(y=>y.account===x.id).sort(D.recent).slice(0,6).map(y=>item(y))}`:'',
    foot:x=>enabled('wallet')?btn('dwEntry:'+x.id,'記一筆','wide','plus'):btn('close','完成','wide')
 });
 ACTS.dwEntry=id=>{
   const a=account(id);if(a&&enabled('accounts'))D.edit('wallet','',{account:id,cur:a.cur})
 };
 ACTS.dwByAccount=id=>{
    if(!enabled('wallet')||!account(id))return;
    Object.assign(D.state('wallet'),{month:'all',q:'',book:'',filter:'',currency:'',account:id,limit:32});UI.go('days','wallet')
 };
 const walletSummary=x=>words([x.d,x.time,x.book,x.category]);
 const accountOpts=x=>[['','不連結'],...all('accounts').filter(y=>enabled('accounts')||y.id===x.account).map(y=>[y.id,enabled('accounts')?y.n+' · '+y.cur:'已連結的帳戶'])];
 D.define('wallet',{title:'收支',name:'項目',example:'例　午餐',date:'記帳日期',time:true,photo:true,
    initial:()=>{const s=D.state('wallet');return {time:nowHM(),cur:s.currency||'TWD',book:s.book||'日常'}},
    first:x=>h`${price(x)}${group(select('flow','收支',mode,x.flow),select('category','分類',categories,x.category))}
        ${group(K.label('帳本',h`<input name="book" class="in" list="dwBooks" maxlength="30" value="${x.book}" autocomplete="off" required>
           <datalist id="dwBooks">${books().map(n=>h`<option value="${n}"></option>`)}</datalist>`,'可輸入新帳本'),select('account','帳戶',accountOpts(x),x.account))}`,
    body:BluuReceipt.editor,
    bind(f,o,x){
       const els=f.elements,change=()=>{
          const id=els.account.value;if(id&&account(id))els.cur.value=account(id).cur
       };
       els.account.addEventListener('change',change);els.d.max=today();BluuReceipt.bind(f)
    },
    read:(v,f,x)=>{
       assert(v.d<=today(),'請使用實際記帳日期');
       assert(!v.account||account(v.account)&&account(v.account).cur===v.cur,'幣別與帳戶不符');
       const origin=x.origin||'',on=origin?x.on||v.d:'';
       if(x.orderRef||get(x.id)&&orderRows(x).length>1){
          const source=get(origin);
          assert(v.flow!=='收入','請先解除購物連結');
          assert(!origin||x.flow===v.flow,'請先解除購物連結');
          if(!get(x.id)&&origin)assert(source&&orderKey(source)===x.orderRef,'來源已變更');
          const rows=links().byOrder.get(orderKey(x))||[];
          assert(v.flow!=='支出'||!rows.some(y=>y.kind==='wallet'&&y.flow==='支出'&&y.id!==x.id),'這筆購物已有支出')
       }
       if(origin&&get(origin)?.kind==='subscription')assert(v.flow==='支出','訂閱請使用支出');
       assert(!origin||(get(origin)||get(x.id))&&!exists(origin,on,x.id),'來源已變更或已有紀錄');
       return {...readPrice(v),...BluuReceipt.read(v,f,x),book:text(ensure(v.book,'請填帳本名稱'),30),category:v.category,flow:v.flow,account:v.account,origin,on,orderRef:x.orderRef||''}
    },
    valid:x=>validOrder(x)&&BluuReceipt.valid(x)&&strings(x,['account','book','origin','on'])&&!!text(x.book)&&mode.includes(x.flow)&&categories.includes(x.category)&&(!x.account||T.validId(x.account))&&(!x.origin||T.validId(x.origin)&&T.date(x.on))&&correct(x),
    caption:x=>words([x.flow,moneyOf(x),x.category]),
    saved:x=>Object.assign(D.state('wallet'),{month:x.d.slice(0,7),filter:'',q:'',currency:'',limit:32,book:D.state('wallet').book?x.book:'',account:''}),
    details:x=>[['帳本',x.book],['帳戶',x.account&&enabled('accounts')?account(x.account)?.n:''],['分類',x.category]],
    content:BluuReceipt.summary,actions:linkActions
 });
 const filtered=(s,rows=all('wallet'))=>{
   const term=BluuFind.terms(s.q||'');
   return rows.filter(x=>(!s.currency||s.currency===x.cur)&&(!s.book||s.book===x.book)&&(!s.account||s.account===x.account)&&
       (s.month==='all'||x.d.startsWith(s.month||asOf()))&&(!s.filter||x.flow===s.filter)&&(!term.length||
          BluuFind.match({title:x.n,detail:words([walletSummary(x),x.note,x.flow,x.cur,x.cost/factor(x.cur),x.slipLines?.join(' ')])},term)))
 };
 function aggregate(rows=filtered({})){
   const map=new Map();
   for(const x of rows){
     if(!map.has(x.cur))map.set(x.cur,{cur:x.cur,income:0,expenses:0,refunds:0,net:0,groups:new Map()});
     const a=map.get(x.cur);
     if(x.flow==='支出')a.expenses+=x.cost;
     else if(x.flow==='退款')a.refunds+=x.cost;
     else a.income+=x.cost;
     a.net+=signed(x);
     if(x.flow==='支出')a.groups.set(x.category,(a.groups.get(x.category)||0)+x.cost)
   }
   return [...map.values()].sort((a,b)=>currencies.indexOf(a.cur)-currencies.indexOf(b.cur))
 }
 const paints=['#5e94cf','#edac72','#8c82cd','#66ad9d','#d68595','#749eb1','#bf973c','#68b5dc','#6d91b3','#b582a5','#5c9d79','#ae8468','#7797bd'];
 const symbols=['chores','bento','duffle','study','shopping','free','box','travel','basket','pet','money','satchel','bill'];
 const picture=c=>'dy_'+symbols[Math.max(0,categories.indexOf(c))];
 const paint=c=>paints[Math.max(0,categories.indexOf(c))];
 function breakdown(a){
    if(!a.expenses||!a.groups.size)return null;
    const parts=[...a.groups].sort((a,b)=>b[1]-a[1]);
    let offset=0;
    const chart=h`<svg viewBox="0 0 80 80" aria-hidden="true" class="vwDonut">
      ${parts.map(([k,n])=>{
        const share=100*n/a.expenses;
        const piece=h`<circle cx="40" cy="40" r="33" pathLength="100" transform="rotate(-90 40 40)" stroke="${paint(k)}" stroke-width="10" fill="none"
              stroke-dasharray="${share} ${100-share}" stroke-dashoffset="${-offset}"/>`;
        offset+=share;return piece
      })}
    </svg>`;
    return {chart,parts}
 }
 const summary=totals=>h`<section class="dwBudget" aria-label="期間收支">
     ${totals.map(a=>{
       const b=breakdown(a);
       return h`<div class="dwSummary">
       <div class="vwTotal"><small>支出 · ${a.cur}</small><strong>${fmt(a.expenses,a.cur)}</strong>
        ${b?h`<button class="vwPie" data-a="dwParts:${a.cur}" aria-label="查看 ${a.cur} 支出分類">${b.chart}${ic('vCaret')}</button>`:img('dy_money')}</div>
       <div><small>收入</small><b>${fmt(a.income,a.cur)}</b></div>
       ${a.refunds?h`<div><small>退款</small><b>${fmt(a.refunds,a.cur)}</b></div>`:''}
       <div><small>結餘</small><b>${fmt(a.net,a.cur)}</b></div>
       ${b?h`<details id="vwParts-${a.cur}"><summary>支出分類</summary>
         ${b.parts.map(([k,n])=>h`<div class="dwBar"><span>${k}</span><i><em style="width:${n/a.expenses*100}%;background:${paint(k)}"></em></i><b>${fmt(n,a.cur)}</b></div>`)}
       </details>`:''}
     </div>`})}
   </section>`;
 ACTS.dwParts=cur=>{
   if(!currencies.includes(cur))return;
   const node=$('#vwParts-'+cur);
   if(node)node.open=!node.open
 };
 ACTS.dwUnit=cur=>{
    if(cur&&!currencies.includes(cur))return;
    Object.assign(D.state('wallet'),{currency:cur,limit:32});UI.render()
 };
 const shortcuts=['餐飲','交通','購物','日用'];
 ACTS.dwQuick=category=>{
    if(!enabled('wallet')||!shortcuts.includes(category))return;
    const id=D.state('wallet').account,acc=enabled('accounts')&&id&&account(id);
    D.edit('wallet','',{category,...acc?{account:id,cur:acc.cur}:{}})
 };
 const quickWallet=()=>h`<div class="vwExpense" role="group" aria-label="快速記帳">${shortcuts.map(k=>h`<button data-a="dwQuick:${k}">${img(picture(k))}${k}</button>`)}</div>`;
 function details(rows){
    return h`<div class="dyStack vwWalletRows">${rows.map((x,i)=>h`
      ${rows[i-1]?.d===x.d?'':h`<h3>${x.d===today()?'今天 · ':''}${x.d.slice(0,4)===today().slice(0,4)?mdOf(x.d):x.d} 星期${wdOf(x.d)}</h3>`}
      ${item(x,'',words([x.time,x.category,x.flow==='退款'?'退款':'',x.book]),x.photo?'':h`<i aria-hidden="true">${img(picture(x.category))}</i>`,
         h`<strong class="dwPrice" data-dir="${x.flow}">${sign(x)<0?'−':'+'}${moneyOf(x)}</strong>`)}
    `)}</div>`
 }
 // A quick screen shield, never an account lock. In privacy mode,
 // showing the ledger lasts only for this foreground visit.
 let screenMask=false,showVisit=null;
 const concealed=()=>screenMask||BluuSpace.privateView()&&showVisit!==UI.visit;
 const resetCover=()=>{
    if(showVisit==null)return;
    showVisit=null;
    if(UI.tab==='days'&&UI.sub==='wallet'&&BluuSpace.privateView())UI.render()
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)resetCover()});
 addEventListener('bluu:covered',resetCover);addEventListener('pagehide',resetCover);
 DB.subs.push(k=>{if(k==='pref/hideSummary'||k==='sync')showVisit=null});
 ACTS.dwCurtain=()=>{
    const hide=!concealed();
    screenMask=hide;showVisit=!hide&&BluuSpace.privateView()?UI.visit:null;
    if(hide)D.state('wallet').refresh=null;
    UI.render()
 };
 function walletView(){
   const k='wallet',s=D.state(k),m=s.month||asOf(),book=books(),a=account(s.account);
   if(!a||!enabled('accounts'))s.account='';
   if(!book.includes(s.book))s.book='';
   const hidden=concealed(),eye=icoBtn('dwCurtain',hidden?'vHide':'vOpen',hidden?'顯示帳本':'暫時隱藏帳本');
   if(hidden)return shell(k,'MONEY',h`<section class="vwCover">${img('dy_money')}
       <h2>帳本內容已隱藏</h2>${btn('dwCurtain','顯示帳本','sm s','vOpen')}</section>`,{tools:eye});
   const totals=aggregate(filtered({...s,q:'',filter:'',currency:''})),any=all(k).length;
   if(!totals.some(a=>a.cur===s.currency))s.currency='';
   const total=s.currency?totals.filter(a=>a.cur===s.currency):totals;
   return shell(k,'MONEY',h`<div class="dySplit dwSplit"><section>
    <div class="dwMonths">
      ${icoBtn('dwMonth:-1','left','上個月')}
      <button data-a="dwJump">${m==='all'?'所有月份':m.slice(0,4)+' 年 '+(+m.slice(5))+' 月'}${ic('vCaret')}</button>
      ${icoBtn('dwMonth:1','right','下個月')}
      ${btn('dwMonth:0','本月','s sm')}
    </div>
    ${any?h`<div class="dwBook">${select('book','帳本',[['','全部帳本'],...book],s.book,'dwBook')}
       ${s.account?btn('dwUnlinkFilter',a.n+' ×','sm s'):''}</div>`:''}
    ${totals.length>1?h`<div class="vwMoneyTabs" role="group" aria-label="依原幣篩選">
       ${['',...totals.map(a=>a.cur)].map(n=>chip('dwUnit:'+n,n||'全部幣別',s.currency===n))}
    </div>`:''}
    ${total.length?summary(total):h`<section class="dyHero">${A.art(app(k))}<div><small>${any?'尚無符合的收支':'按幣別各自統計'}</small><strong>${any?'這段時間是空的':'我的第一筆帳'}</strong>${btn('dyNew:wallet','記一筆','sm','plus')}</div></section>`}
    ${quickWallet()}
    ${total.length?h`<div class="vwMoneyActions">${btn('dwCSV','匯出明細','s sm','download')}${A.allowed('chizu')?BluuChizu.action('personal'):''}</div>`:''}
    </section><section>
      ${any?h`${D.filter(k,[['','全部'],...mode],true,'搜尋這個期間的明細')}
      ${D.list(k,()=>{
           const r=filtered(s).sort(D.recent);
           return D.limited(k,r,list=>list.length?h`${(s.q||s.filter)?h`<p class="vwMatches" role="status">符合 ${r.length} 筆</p>`:''}${details(list)}`:quiet('沒有符合的收支'))
      })}`:''}
      <div class="dyStack">${!BluuSpace.privateView()&&(A.allowed('travel')||A.allowed('ledger'))?jump('dwOverview:'+(m==='all'?asOf():m),'wallet','跨帳本支出','依原幣核對各項明細'):''}${side('shopping','pantryBag','購物清單')}
        ${side('ledger','wallet','伙食帳本','只在廚房計算','go:kitchen:ledger')}
        ${side('travel','suitcase','旅行帳本','每趟旅行分開保存','go:travel')}</div>
    </section></div>`,{tools:eye,add:any?'dyNew:wallet':false})
 }
 D.page('wallet',walletView,()=>{
    BluuView.turn($('.dwMonths'),n=>ACTS.dwMonth(n));
    const tab=$('.vwMoneyTabs [aria-pressed=true]');
    if(tab)tab.parentNode.scrollLeft=Math.max(0,tab.offsetLeft-tab.parentNode.clientWidth/2+tab.clientWidth/2)
 });
 ACTS.dwUnlinkFilter=()=>{D.state('wallet').account='';UI.render()};
 ACTS.dwBook=v=>{Object.assign(D.state('wallet'),{book:v,limit:32});UI.render()};
 ACTS.dwMonth=n=>{
    const s=D.state('wallet'),from=(s.month&&s.month!=='all'?s.month:asOf())+'-01';
    const date=+n?J.monthStep(from,+n):today();if(!T.date(date))return;
    Object.assign(s,{month:date.slice(0,7),limit:32});UI.render()
 };
 ACTS.dwJump=()=>{
   const s=D.state('wallet'),m=s.month||asOf();
   form('查看月份',()=>h`${input('month','月份',m==='all'?asOf():m,'month',{min:'1000-01',max:'2999-12'})}
     ${check('all','查看所有月份',m==='all')}`,v=>{
       assert(v.all||T.date(v.month+'-01'),'請選擇月份');
       Object.assign(s,{month:v.all?'all':v.month,limit:32});K.update()
     },{button:'查看',protected:true})
 };
 ACTS.dwCSV=()=>{
    const s=D.state('wallet'),rows=filtered(s).sort(D.dateSort);
    if(concealed()||!enabled('wallet')||!rows.length)return toast('沒有可匯出的收支');
    ask2('匯出 '+rows.length+' 筆明細？','含篩選內的備註，檔案未加密','匯出',()=>{
      if(!enabled('wallet')||rows.some(x=>get(x.id)!==x))return toast('資料已更新，請重新匯出');
      K.saveCSV('BLUU-帳本-'+today(),[['日期','時間','帳本','項目','收支','分類','金額','幣別','帳戶','備註'],...rows.map(x=>[x.d,x.time,x.book,x.n,x.flow,x.category,x.cost/factor(x.cur),x.cur,enabled('accounts')?account(x.account)?.n:'',x.note])])
    })
 };
 const simple=(k,en,options={})=>D.page(k,()=>{
   const s=D.state(k),rows=all(k),spec=D.types.get(k);
   return shell(k,en,h`${options.top?.(rows,s)||''}${rows.length?D.filter(k,options.filter||[],true):''}
     ${D.list(k,()=>{
        const rows=D.choose(k,{q:s.q,filter:x=>!options.match||options.match(x,s.filter),order:options.sort||D.dateSort});
        const emptyTitle=s.q||s.filter?'找不到相符紀錄':'還沒有'+D.title(k);
        return D.limited(k,rows,list=>list.length?h`<div class="dyStack">${list.map(x=>options.card?options.card(x):item(x))}</div>`:
          D.empty(k,emptyTitle,options.ph||spec.example,'dyNew:'+k))
     })}${options.end?.(rows)||''}`,{add:rows.length?'dyNew:'+k:false})
 });
 simple('accounts','WALLET',{ph:'手動記餘額，不連結銀行',card:x=>item(x,'',x.type,'',h`<strong class="dwPrice">${money(balance(x),x.cur)}</strong>`)});
 function copyForm(x,k,draft,opts={}){
   if(!x||!enabled(x.kind)||!enabled(k))return;
   D.edit(k,'',draft,{notice:'核對後儲存，原紀錄保留',...opts})
 }
 const linkDraft=(x,d=today())=>({origin:x.id,on:d,d:today(),n:x.n,cost:x.cost,cur:x.cur,category:'日用'});
 ACTS.dwLog=(id,d)=>{
   const x=get(id);if(!x||!enabled(x.kind)||!enabled('wallet'))return;
   if(!['shopping','gift','returns','parcels','subscription'].includes(x.kind))return;
   const on=x.kind==='subscription'&&T.date(d)?d:x.d,old=paid(x,on);
   if(old)return D.view(old.id);
   if(x.kind==='returns'&&x.status!=='已退款'||x.kind==='parcels'&&x.status!=='已收到'||x.kind==='shopping'&&!done(x))return;
   const refund=x.kind==='returns',original=refund?purchase(x):null;
   const seed=original&&original.cur===x.cur?{category:original.category,book:original.book,
      account:enabled('accounts')&&account(original.account)?original.account:''}:{};
   copyForm(x,'wallet',{...linkDraft(x,on),...seed,orderRef:linked(x)?orderKey(x):'',flow:refund?'退款':'支出'},
      {notice:refund?'確認退款金額與收款帳戶':'只記已發生的收支',button:'確認記帳',show:true})
 };
 const recordBtn=(x,d=x.d)=>enabled('wallet')?jump('dwLog:'+x.id+':'+d,'wallet',paid(x,d)?'查看已記帳項目':x.kind==='returns'?'記下退款':'記一筆支出','手動確認'):'';
 const covered=(x,d)=>!!exists(x.id,d);
 function dueOn(x,day=today()){
   const active=D.when(x,day);if(active&&covered(x,active)&&x.repeat!=='once')return D.when(x,T.shift(active,1));
   return active
 }
 D.define('subscription',{title:'訂閱',date:'首次續費日',name:'名稱',example:'例　影音服務',repeat:true,reminders:true,agenda:true,complete:covered,
   initial:()=>({repeat:'month',remind:true}),
   first:x=>h`${price(x,'每次費用')}${input('url','管理連結',x.url,'url',{ph:'https://',maxlength:900})}`,
   read:v=>({...readPrice(v),url:confirmLink(v)}),valid:x=>correct(x),
   caption:x=>words([moneyOf(x),D.recurrence[x.repeat],dueOn(x)?'下次 '+dueOn(x):'已到期']),
   details:x=>[['每次費用',moneyOf(x)]],
   actions:(x,d)=>h`${recordBtn(x,D.occurs(x,d)?d:D.when(x)||x.d)}${quiet('只提醒，不代為續訂或扣款')}`
 });
 simple('subscription','SUBSCRIPTIONS',{ph:'依續費日期開啟提醒',sort:(a,b)=>(dueOn(a)||'z').localeCompare(dueOn(b)||'z')});

 // Largest-remainder apportionment. Stable ties use the entered order,
 // not a random participant. Only non-payers may be marked settled.
 function apportion(cost,weights){
    const sum=weights.reduce((a,b)=>a+b,0);
    assert(Number.isSafeInteger(cost)&&cost>0&&cost<=10**10&&sum>0&&weights.length<=60&&weights.every(w=>Number.isInteger(w)&&w>=1&&w<=10000),'請檢查分帳比例');
    const result=weights.map(w=>Math.floor(cost*w/sum));
    const extra=cost-result.reduce((a,b)=>a+b,0);
    const order=weights.map((w,i)=>[cost*w%sum,i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]);
    for(let i=0;i<extra;i++)result[order[i][1]]++;
    return result
 }
 const partsFor=x=>apportion(x.cost,x.weights.map(Number));
 const unsettled=x=>partsFor(x).filter((n,i)=>n&&x.names[i]!==x.by&&!x.settled.includes(x.names[i])).length;
 function shareData(v,x){
    const rows=v.names.trim().split(/\r?\n/).filter(a=>a.trim());
    assert(rows.length>=2&&rows.length<=60,'請輸入 2 到 60 位成員');
    const names=[],weights=[];
    for(const line of rows){
       const [a,w='1',...rest]=line.split(/[:：=]/);
       const n=text(a,41);
       assert(n&&n.length<=40&&!names.includes(n)&&!rest.length,'請檢查重複或過長的姓名');
       assert(/^\d+$/.test(w.trim())&&+w>=1&&+w<=10000,'比例請填入整數 1 到 10000');
       names.push(n);weights.push(String(+w))
    }
    const by=text(v.by)||names[0],p=readPrice(v);
    assert(names.includes(by),'請把代墊人加入成員');
    if(x.settled?.length&&(p.cost!==x.cost||p.cur!==x.cur||by!==x.by||JSON.stringify([names,weights])!==JSON.stringify([x.names,x.weights])))D.fail('先取消結清，再調整分配');
    return {names,weights,by,settled:x.settled||[],...p}
 }
 D.define('shares',{title:'分帳',name:'項目',example:'例　午餐',photo:true,
   first:x=>h`${price(x,'總金額')}
     ${area('names','成員與比例',x.names?.map((n,i)=>n+(x.weights?.[i]!=='1'?'：'+x.weights[i]:'')).join('\n'),'我\n小雲\n小海：2',2900,4,true)}
     ${quiet('每行一人。省略比例就均分')}
     ${input('by','代墊人',x.by,'text',{ph:'預設第一位成員'})}
     <div class="dwTrial" aria-live="polite"></div>`,
   bind(f,o,x){
     const trial=f.querySelector('.dwTrial');
     const show=()=>{
       try{
          const v=shareData(Object.fromEntries(new FormData(f)),x),amounts=partsFor(v);
          trial.innerHTML=val(D.fields(v.names.map((n,i)=>[n,money(amounts[i],v.cur)])))
       }catch{trial.replaceChildren()}
     };
     show();f.addEventListener('input',show)
   },
   read:(v,f,x)=>shareData(v,x),
   valid:x=>correct(x)&&Array.isArray(x.names)&&Array.isArray(x.weights)&&Array.isArray(x.settled)&&x.names.length>=2&&x.names.length<=60&&new Set(x.names).size===x.names.length&&x.names.length===x.weights.length&&x.names.includes(x.by)&&x.weights.every(y=>/^\d{1,5}$/.test(y)&&+y>0&&+y<=10000)&&x.settled.every(y=>y!==x.by&&x.names.includes(y)),
   caption:x=>words([moneyOf(x),x.names.length+' 人',unsettled(x)?unsettled(x)+' 人待結清':'已結清']),
   details:x=>[['代墊人',x.by],['總額',moneyOf(x)]],
   content:x=>h`<div class="dwPeople">${partsFor(x).map((n,i)=>{
       const name=x.names[i],paid=x.settled.includes(name);
       return h`<div><span><b>${name}</b><small>${money(n,x.cur)}</small></span>
         ${name===x.by?'代墊人':n===0?'無須付款':btn('dwSettle:'+x.id+':'+i,paid?'取消結清':'確認結清',paid?'s sm':'sm','check')}</div>`
    })}</div>${quiet('只更新紀錄，不轉帳')}`
 });
 ACTS.dwSettle=(id,i)=>{
    const x=ref(get(id),'shares'),n=x?.names?.[i];if(!n||x.by===n||!enabled('shares'))return;
    const was=x.settled.includes(n),label=was?'取消結清':'已結清';
    ask2(was?'取消結清？':'已經結清？',words([n,money(partsFor(x)[i],x.cur)]),'確認',()=>D.mark(x,'settle',label,{note:n},{settled:was?x.settled.filter(y=>y!==n):[...x.settled,n]}))
 };
 ACTS.dwSplit=id=>{
    const x=ref(get(id),'wallet');
    if(x&&x.flow==='支出')copyForm(x,'shares',{n:x.n,d:x.d,cur:x.cur,cost:x.cost})
 };
 simple('shares','SPLIT BILL',{ph:'均分或自訂比例',filter:[['','全部'],['open','待結清'],['closed','已結清']],match:(x,s)=>!s||!!unsettled(x)===(s==='open'),sort:D.recent});
 const units={'件':['件',1],'包':['包',1],'盒':['盒',1],'瓶':['瓶',1],'g':['100 g',.01],'kg':['100 g',10],'mL':['100 mL',.01],'L':['100 mL',10]};
 const qtyOf=x=>x.qty+' '+x.unit;
 const readQty=v=>({unit:v.unit,qty:K.amount(v.qty,1e6,.001)});
 const validQty=x=>Object.hasOwn(units,x.unit)&&Number.isFinite(x.qty)&&x.qty>=.001&&x.qty<=1e6;
 const qtyFields=x=>group(num('qty','規格數量',x.qty??1,{min:.001,step:.001,max:1e6,req:true}),select('unit','單位',Object.keys(units),x.unit));
 const priceBase=x=>units[x.unit][0],unitPrice=x=>x.cost/factor(x.cur)/(x.qty*units[x.unit][1]);
 const unitText=x=>x.cur+' '+unitPrice(x).toLocaleString('zh-TW',{maximumFractionDigits:5})+' / '+priceBase(x);
 D.define('prices',{title:'報價',name:'比較商品',example:'例　洗衣精',date:'記錄日期',photo:true,
    first:x=>h`${input('store','店家或品牌',x.store,'text',{req:true})}${price(x,'整份售價')}${qtyFields(x)}`,
    body:x=>input('url','商品連結',x.url,'url',{ph:'https://',maxlength:900}),
    read:v=>({...readPrice(v),...readQty(v),store:text(ensure(v.store)),url:confirmLink(v)}),
    valid:x=>correct(x)&&validQty(x)&&typeof x.store==='string',
    caption:x=>words([x.store,unitText(x)]),details:x=>[['總價',moneyOf(x)],['規格',qtyOf(x)],['換算單價',unitText(x)]],
    actions:x=>h`${side('shopping','pantryBag','加入購物清單','','dwCopy:'+x.id+':shopping')}
       ${btn('dwCopy:'+x.id+':prices','再比一家','s wide','compare')}`
 });
 const priceGroup=x=>H.clean(x.n)+'|'+x.cur+'|'+priceBase(x);
 simple('prices','COMPARE',{ph:'同名商品依幣別和單位換算',
    sort:(a,b)=>priceGroup(a).localeCompare(priceGroup(b))||unitPrice(a)-unitPrice(b),
    card:x=>item(x,'',words([x.store,qtyOf(x)]),'',h`<strong class="dwPrice">${unitText(x)}</strong>`),
    top:rows=>rows.length?quiet('同名同幣別，依可比單位排序','compare'):''});
 const shopGroup=['採買','願望','回購'];
 D.define('shopping',{title:'購物項目',name:'品名',example:'例　洗髮精',date:'預計購買',time:true,reminders:true,agenda:(x,d)=>x.category!=='願望'&&x.d===d,tick:true,completedLabel:'已購買',photo:true,
    first:x=>h`${group(select('category','清單',shopGroup,x.category),input('place','店家',x.place))}
       ${qtyFields(x)}${price(x,'預估總價',{optional:true})}`,
    body:x=>input('url','商品連結',x.url,'url',{ph:'https://',maxlength:900}),
    read:(v,f,x)=>({orderRef:x.orderRef||'',...readPrice(v,true),...readQty(v),place:text(v.place),category:v.category,url:confirmLink(v)}),
    valid:x=>validOrder(x)&&correct(x,true)&&validQty(x)&&shopGroup.includes(x.category)&&typeof x.place==='string',
    caption:x=>words([x.category,qtyOf(x),x.place,moneyOf(x),done(x)?'已買':'']),
    details:x=>[['店家',x.place],['預估價格',moneyOf(x)]],
    actions:x=>h`${orderButtons(x)}${side('prices','compare','比較商品','','dwCopy:'+x.id+':prices')}
       ${done(x)?h`${recordBtn(x)}${side('parcels','hmBox','建立包裹','','dwCopy:'+x.id+':parcels')}
          ${jump('dwCopy:'+x.id+':shopping','pantryBag','再買一次')}
          ${side('returns','swap','退換貨追蹤','','dwCopy:'+x.id+':returns')}`:''}`,
    foot:x=>J.tick(x,today(),'確認已購買')
 });
 simple('shopping','SHOPPING',{ph:'待買、想買和回購的放一起',filter:[['','待買'],...shopGroup,['bought','已購買']],
   match:(x,s)=>s==='bought'?done(x):!done(x)&&(!s?x.category!=='願望':x.category===s),
   card:x=>item(x,today(),'',J.mark(x,today())),end:()=>h`<div class="dyStack">
     ${side('supplies','hmRack','家庭用品補貨','查看原本的庫存清單','go:storage:shopping')}
     ${side('shop','pantryBag','廚房採買','依餐單整理食材','go:kitchen:shop')}</div>`});

 const stages={parcels:['已下單','運送中','待取件','已收到','已取消'],returns:['待申請','已送出','退回中','退款中','換貨完成','已退款','已取消']};
 const complete=x=>stages[x.kind].slice(x.kind==='returns'?-3:-2).includes(x.status);
 const statusActions=x=>h`<section class="dwSteps"><h3>更新進度</h3><div class="chips dwStatus">
    ${stages[x.kind].map((n,i)=>chip('dwStatus:'+x.id+':'+i,n,x.status===n))}
    </div>${history(x,'stage').length?h`<ol>${history(x,'stage').slice(0,5).map(y=>h`<li><span>${y.label}</span><time>${dayName(y.d)} ${y.time}</time></li>`)}</ol>`:''}</section>`;
 ACTS.dwStatus=(id,i)=>{
    const x=get(id),status=stages[x?.kind]?.[i];if(!status||x.status===status||!enabled(x.kind))return;
    D.mark(x,'stage',status,{},{status})
 };
 for(const k of ['parcels','returns']){
    const parcel=k==='parcels';
    D.define(k,{title:parcel?'包裹':'退換貨',name:'品名',example:'例　筆記本',photo:true,
      date:parcel?'預計送達或取件期限':'退換貨期限',time:true,reminders:true,agenda:true,complete,
      first:x=>h`${group(input('store','店家',x.store),input('carrier','物流公司',x.carrier))}
        ${input('code','訂單或物流單號',x.code,'text',{ph:'選填，請勿填取件密碼'})}
        ${input('place',parcel?'取件地點':'退回地點',x.place)}
        ${x.created&&get(x.id)?quiet('目前狀態 · '+x.status):select('status','目前狀態',stages[k],x.status)}
        ${price(x,parcel?'實付金額':'退款金額',{optional:true})}`,
      body:x=>h`${input('url','查件連結',x.url,'url',{ph:'物流公司官方網址',maxlength:900})}
         ${input('who','負責人',x.who)}`,
      read:(v,f,x)=>({orderRef:x.orderRef||'',...readPrice(v,true),store:text(v.store),place:text(v.place),carrier:text(v.carrier),code:text(v.code,120),
         status:get(x.id)?x.status:v.status,url:confirmLink(v),who:text(v.who)}),
      valid:x=>validOrder(x)&&correct(x,true)&&stages[k].includes(x.status)&&strings(x,['store','place','carrier','code','who']),
      caption:x=>words([x.status,dayName(x.d),x.store,x.place]),
      details:x=>[['店家',x.store],['物流',x.carrier],['單號',x.code],['負責人',x.who],['地點',x.place],['金額',moneyOf(x)]],
      content:statusActions,
      actions:x=>h`${orderButtons(x)}${quiet('依手動更新顯示狀態')}
        ${parcel?BluuHousehold.handoff(x):''}
        ${(parcel?x.status==='已收到':x.status==='已退款')?recordBtn(x):''}
        ${parcel&&x.status==='已收到'?h`${side('returns','swap','退換貨追蹤','','dwCopy:'+x.id+':returns')}
          ${!BluuSpace.privateView()?row(...['appliances','outfits'].filter(enabled).map(k=>btn('dwReceive:'+x.id+':'+k,k==='outfits'?'加入衣櫃':'登記保固','s sm',app(k).icon))):''}`:''}`
    });
    D.page(k,()=>{
       const s=D.state(k),list=all(k),base=today(),soon=T.shift(base,2),status=parcel?'待取件':'退款中',waiting=list.filter(x=>!complete(x)),sensitive=BluuSpace.privateView();
       const hot=x=>x.d<=soon&&!complete(x),urgent=waiting.filter(hot),statusCount=waiting.filter(x=>x.status===status).length;
       const query=()=>s.filter==='all'?()=>true:s.filter==='done'?complete:s.filter==='soon'?x=>x.d>=base&&hot(x):s.filter==='past'?x=>x.d<base&&!complete(x):s.filter?x=>x.status===s.filter:x=>!complete(x);
       const order=(a,b)=>Number(complete(a))-Number(complete(b))||
          (complete(a)?b.updated-a.updated:D.dateSort(a,b));
       const name=parcel?'包裹':'退換貨',icon=parcel?'dy_delivery':'dy_box';
       const cap=parcel?'送達與取件':'退換與退款';
       const chipFor=(id,title,count)=>chip('dyFilter:'+k+':'+id,title+(count&&!sensitive?' '+count:''),s.filter===id);
       const header=h`<div class="dwPosting">
         <div class="dyHero">${img(icon)}<div><small>${cap}</small>
           <strong>${waiting.length&&!sensitive?waiting.length+' 件進行中':sensitive?'追蹤進度':!list.length?'開始追蹤':'都處理好了'}</strong>
           ${btn('dyNew:'+k,'新增'+name,'sm','plus')}
         </div></div>
         <div class="dwPostingNav">
          ${parcel&&A.allowed('dayLens')?btn('dyLens:parcel','讀取標籤','s sm','camera'):''}
          ${enabled(parcel?'returns':'parcels')?btn('go:days:'+(parcel?'returns':'parcels'),parcel?'退換貨':'包裹','s sm',parcel?'swap':'hmBox'):''}
          ${!parcel&&enabled('shopping')?btn('go:days:shopping','購物清單','s sm','pantryBag'):''}
         </div>
         ${quiet(list.length?'進度依手動登記顯示':parcel?'填單號與日期，保留取件提醒':'記下期限和退款進度','info')}
       </div>`;
       const card=x=>{
          const phase=stages[k].indexOf(x.status),shelved=complete(x);
          const date=x.d<base&&!shelved?'已過登記日':dayName(x.d);
          return h`<button class="dwTracking" data-a="dyView:${x.id}">
             ${D.art(x)}<span><b>${x.n}</b>
             <small>${words([date,x.time,x.place||x.store||x.carrier])}</small>
             <i aria-hidden="true">${stages[k].slice(0,parcel?4:5).map((n,i)=>h`<em class="${i<=phase&&x.status!=='已取消'?'passed':''}"></em>`)}</i>
             </span><strong class="${hot(x)?'near':shelved?'closed':''}">${x.status}</strong>${ic('right')}</button>`
       };
       const items=list.length?h`<section class="dwParcelList">
           ${D.filter(k,[],true,'找單號、品名或取件地點')}
           <div class="chips dyFilter">${chipFor('','進行中')}${chipFor(status,status,statusCount)}${chipFor('soon','兩天內',urgent.filter(x=>x.d>=base).length)}${chipFor('past','已過日期',urgent.filter(x=>x.d<base).length)}${chipFor('done','已結束')}${chipFor('all','全部')}</div>
           ${D.list(k,()=>{
                const rows=D.choose(k,{q:s.q,filter:query(),order});
                return D.limited(k,rows,l=>l.length?h`<div>${l.map(card)}</div>`:h`<p class="agNone" role="status">${s.q||s.filter?'沒有相符的項目':'目前沒有進行中的'+name}</p>`)
           })}
         </section>`:'';
       return shell(k,parcel?'DELIVERY':'RETURNS',h`<div class="dySplit dwPostal">${header}${items}</div>`,{add:false})
    })
 }
 D.define('coupon',{title:'票券',name:'名稱',example:'例　麵包店折扣',date:'到期日期',photo:true,reminders:true,agenda:true,tick:true,completedLabel:'已使用',
    first:x=>h`${group(select('category','類別',['折扣券','會員點數','兌換券','其他'],x.category),input('store','店家',x.store))}
        ${input('offer','優惠內容或點數',x.offer)}${input('condition','使用條件',x.condition)}`,
    read:v=>({category:text(v.category),store:text(v.store),offer:text(v.offer),condition:text(v.condition)}),
    valid:x=>strings(x,['category','store','offer','condition']),
    caption:x=>words([x.store,x.offer,done(x)?'已使用':H.dueLabel(x.d)]),
    details:x=>[['類別',x.category],['店家',x.store],['內容',x.offer],['使用條件',x.condition]],
    foot:x=>J.tick(x,today(),'已使用')
 });
 simple('coupon','COUPONS',{ph:'優惠內容與會員點數',filter:[['','可用'],['past','已到期'],['done','已使用']],match:(x,f)=>f==='done'?done(x):!done(x)&&(f==='past'?x.d<today():x.d>=today())});
 D.define('gift',{title:'禮物',date:'送禮日期',name:'禮物名稱',photo:true,reminders:true,agenda:true,tick:true,completedLabel:'已送出',
    first:x=>h`${group(input('who','送給誰',x.who,'text',{req:true}),input('reason','場合',x.reason))}${price(x,'禮物預算',{optional:true})}`,
    body:x=>input('url','連結',x.url,'url',{ph:'https://',maxlength:900}),
    read:v=>({...readPrice(v,true),who:text(ensure(v.who)),reason:text(v.reason),url:confirmLink(v)}),
    valid:x=>validOrder(x)&&correct(x,true)&&strings(x,['who','reason']),
    caption:x=>words([x.who,dayName(x.d),x.reason,done(x)?'已送出':'']),
    details:x=>[['對象',x.who],['場合',x.reason],['預算',moneyOf(x)]],
    actions:x=>h`${orderButtons(x)}${side('shopping','pantryBag','加入採買','','dwCopy:'+x.id+':shopping')}${recordBtn(x)}`,
    foot:x=>J.tick(x,today(),'已送出')
 });
 simple('gift','GIFTS',{ph:'記住想送的小禮物',filter:[['','待送'],['done','已送']],match:(x,s)=>done(x)===(s==='done')});
 ACTS.dwCopy=(id,k)=>{
    const x=get(id);if(!x||!['shopping','prices','parcels','returns'].includes(k))return;
    const gift=x.kind==='gift',draft={n:x.n,cur:x.cur,cost:x.cost,qty:x.qty||1,unit:x.unit||'件'};
    if(k==='prices')draft.store=x.kind==='shopping'?x.place:'';
    if(k==='shopping'){draft.place=x.store||x.place||'';draft.category=gift||x.kind==='prices'?'採買':'回購';draft.url=x.url||''}
    if(k==='returns'||k==='parcels')Object.assign(draft,{store:x.store||(x.kind==='shopping'?x.place:'')||'',carrier:x.carrier||'',code:x.code||''});
    if(linked(x)&&(k==='returns'||k==='parcels'||gift&&k==='shopping'))draft.orderRef=orderKey(x);
    copyForm(x,k,draft,{show:true,notice:k==='returns'?'請核對店家提供的期限':'可修改後再儲存'})
 };
 return {currencies,mode,categories,minor,digits,factor,money,fmt,moneyOf,books,balance,filtered,aggregate,apportion,unsettled,unitPrice,priceGroup,stages,complete,dueOn,exists,correct,nav,signed,paid,orderRows,purchase,orderKey}
})();

/* A local, read-only view, not another ledger. Projected orders, transfers,
   exchange, medical files and other travellers' payments are not expenses. */
const BluuSpend=window.BluuSpend=(()=>{
 const A=BluuApps,D=BluuDay,M=BluuMoney,T=BluuTravel,K=BluuKit,S=BluuSpace;
 const {quiet,form,input,group,row,check}=K;
 const books={wallet:['生活','wallet'],ledger:['伙食','pot'],travel:['旅行','suitcase']};
 const allowed=()=>D.enabled('wallet')&&!S.privateView();
 const permitted=()=>Object.keys(books).filter(k=>A.allowed(k));
 const period=(span=today().slice(0,7))=>{
   if(T.date(span))return [span,span];
   if(!T.date(span+'-01'))span=today().slice(0,7);
   return [span+'-01',D.onMonth('2000-01-31',span)]
 };
 const fmt=(n,cur)=>cur+' '+(n/100).toLocaleString('zh-TW',{maximumFractionDigits:2});
 function read(from,to,selection=permitted()){
   const list=[],same=new Map(),keys=new Set(permitted().filter(k=>selection.includes(k)));
   if(!allowed()||!T.date(from)||!T.date(to)||to<from)return {list,unknown:0};
   let unknown=0;
   const add=(k,x,raw,cur,refund,title,where,target,source='',optional=false)=>{
     if(x.d<from||x.d>to||!T.date(x.d))return;
     const cents=Math.round(Number(raw)*100);
     if(!T.validId(x.id)||!M.currencies.includes(cur)||!(cents>0)||!Number.isSafeInteger(cents)||Math.abs(cents-raw*100)>.0001){unknown++;return}
     const key=k+'/'+source+'/'+x.id,hash=[x.d,cur,cents,Number(refund)].join('/');
     const r={k,key,hash,cents,cur,refund,d:x.d,t:x.time||x.t||'',n:D.text(title)||books[k][0]+'支出',where:D.text(where),target,optional};
     if(!same.has(hash))same.set(hash,k);
     if(same.get(hash)!==k)same.set(hash,null);
     list.push(r)
   };
   if(keys.has('wallet'))for(const x of D.all('wallet')){
      if(x.flow==='收入')continue;
      add('wallet',x,x.cost/M.factor(x.cur),x.cur,x.flow==='退款',x.n,x.book,'dyView:'+x.id)
   }
   if(keys.has('ledger'))for(const x of DB.all('ledger')){
      if(DB.isDemo('ledger',x.id))continue;
      add('ledger',x,x.a,'TWD',false,x.n||x.c,D.words([x.c,x.who?'付款人 '+x.who:'']),'lde:'+x.id,'',!!x.who)
   }
   if(keys.has('travel'))for(const p of T.list()){
      if(!T.validId(p.id)||DB.isDemo('journey',p.id))continue;
      for(const x of p.ledger||[]){
         if(!['expense','refund'].includes(x.mode)||x.by&&x.by!==p.members?.[0]?.id)continue;
         add('travel',x,x.raw,x.currency,x.mode==='refund',x.n,D.words([p.name,x.split?'分帳代墊':'']),BluuJournal.url('ledger',p),p.id)
      }
   }
   for(const x of list)x.warn=same.get(x.hash)===null;
   return {list:list.sort((a,b)=>b.d.localeCompare(a.d)||b.t.localeCompare(a.t)),unknown}
 }
 const sum=(list,omit=new Set())=>{
    const totals=new Map();
    for(const r of list)if(!omit.has(r.key)){
       if(!totals.has(r.cur))totals.set(r.cur,{cur:r.cur,paid:0,refund:0,groups:new Map()});
       const a=totals.get(r.cur);
       if(r.refund)a.refund+=r.cents;else a.paid+=r.cents;
       if(!Number.isSafeInteger(a.refund)||!Number.isSafeInteger(a.paid))return null;
       a.groups.set(r.k,(a.groups.get(r.k)||0)+(r.refund?-r.cents:r.cents))
    }
    return [...totals.values()]
 };
 const rows=o=>{
   const stamp=[DB.version('lifeEntry'),DB.version('ledger'),DB.version('journey'),permitted().join(':'),S.privateView(),o.from,o.to,o.books.join('.')].join('|');
   if(stamp!==o.stamp){o.data=read(o.from,o.to,o.books);o.stamp=stamp;for(const r of o.data.list)if(r.optional&&!o.checked.has(r.key))o.skip.add(r.key)}
   return o.data
 };
 function show(o){
    if(!allowed())return quiet('生活摘要已隱藏');
    const {list,unknown}=rows(o),b=sum(list,o.skip),possible=list.filter(v=>v.warn);
    const shown=o.just?possible:list;
    return h`<section class="dsSpend">
     <button class="dwSpan" data-a="spDates">${ic('cal')}${o.from===o.to?o.from:o.from+' – '+o.to}${ic('down')}</button>
     <div class="chips">${permitted().map(k=>chip('spBook:'+k,books[k][0],o.books.includes(k)))}</div>
     ${!b?quiet('金額過大，請縮小日期範圍'):b.map(a=>h`<div class="spTotal">
       <span>扣除退款後</span><strong>${fmt(a.paid-a.refund,a.cur)}</strong>
       <small>支出 ${fmt(a.paid,a.cur)} · 退款 ${fmt(a.refund,a.cur)}</small>
       <div>${Array.from(a.groups,([key,n])=>h`<span>${books[key][0]} <b>${fmt(n,a.cur)}</b></span>`)}</div>
     </div>`)}
     ${!list.length?quiet('這段時間還沒有支出'):''}
     ${b&&!b.length&&list.length?quiet('這次沒有選取項目'):''}
     ${o.books.includes('travel')&&D.enabled('travel')?quiet('旅行僅計本人付款，含代墊'):''}
     ${list.some(x=>x.optional)?quiet('已填付款人的伙食請手動勾選'):''}
     ${unknown?quiet(unknown+' 筆請回原帳本核對'):''}
     ${possible.length?h`<button class="spCheck" data-a="spMatch" aria-pressed="${!!o.just}">${ic('search')}${o.just?'顯示全部':'同日同額 '+possible.length+' 筆，請核對'}${ic('right')}</button>`:''}
     ${list.length?quiet('取消勾選只會移出本次合計'):''}
     ${shown.slice(0,o.limit).map((x,i)=>h`<div class="spOne" data-on="${String(!o.skip.has(x.key))}">
        <button class="dyTick" data-a="spSkip:${i}" aria-label="${x.n} 計入合計" aria-pressed="${!o.skip.has(x.key)}">${o.skip.has(x.key)?'':ic('check')}</button>
        <button data-a="spDetail:${i}"><span>${x.n}<small>${D.words([x.d,books[x.k][0],x.where,x.warn?'同額':''])}</small></span><b>${x.refund?'退 ':''}${fmt(x.cents,x.cur)}</b></button></div>`)}
     ${shown.length>o.limit?btn('spMore','再看 30 筆','wide sm s','down'):''}
    </section>`
 }
 const panel=()=>Sheet.top()?.spend?Sheet.top():null;
 const refresh=(o,scroll=false)=>{
    const y=scroll?$('#modal .body')?.scrollTop:0;
    Sheet.refresh();
    if(scroll&&$('#modal .body'))$('#modal .body').scrollTop=y||0
 };
 const lookup=(o,i)=>{
   if(!allowed()||!o)return;
   const old=o.stamp,{list}=rows(o);
   if(o.stamp!==old){refresh(o);toast('帳目已更新，請重新核對');return}
   return (o.just?list.filter(x=>x.warn):list)[+i]
 };
 ACTS.dwOverview=(span,book)=>{
   if(!allowed())return toast('生活摘要已隱藏');
   const [from,to]=period(typeof span==='string'?span:undefined);
   const o={title:'跨帳本支出',spend:true,protected:true,limit:30,skip:new Set(),checked:new Set(),from,to,
     books:permitted().includes(book)?[book]:permitted(),body:()=>show(o),
     foot:()=>h`${btn('close','完成','wide s','check')}${allowed()?btn('spSave','匯出勾選','wide','download'):''}`};
   Sheet.open(o)
 };
 ACTS.spDates=()=>{
    const o=panel();if(!o)return;
    form('查看期間',()=>h`${group(input('from','起始',o.from,'date',{req:true}),input('to','結束',o.to,'date',{req:true}))}`,v=>{
       D.assert(T.date(v.from)&&T.date(v.to)&&v.to>=v.from,'請核對起訖日期');
       Object.assign(o,{from:v.from,to:v.to,just:false,limit:30});Sheet.close();Sheet.refresh()
    },{protected:true,button:'套用期間'})
 };
 ACTS.spBook=k=>{
    const o=panel();if(!o||!permitted().includes(k))return;
    const a=o.books.includes(k)?o.books.filter(x=>x!==k):[...o.books,k];
    if(!a.length)return toast('至少選一個帳本');
    Object.assign(o,{books:a,just:false,limit:30});refresh(o)
 };
 ACTS.spSkip=i=>{
    const o=panel(),r=lookup(o,i);if(!r)return;
    if(o.skip.has(r.key)){o.skip.delete(r.key);o.checked.add(r.key)}else {o.skip.add(r.key);o.checked.delete(r.key)}refresh(o,true)
 };
 ACTS.spDetail=i=>{
    const o=panel(),r=lookup(o,i);if(!r||!A.allowed(r.k))return;
    const [a,...args]=r.target.split(':');ACTS[a]?.(...args)
 };
 ACTS.spMore=()=>{const o=panel();if(o){o.limit+=30;refresh(o,true)}};
 ACTS.spMatch=()=>{const o=panel();if(o){o.just=!o.just;o.limit=30;refresh(o)}};
 ACTS.spSave=()=>{
    const o=panel();if(!allowed()||!o)return;
    const chosen=rows(o).list.filter(y=>!o.skip.has(y.key));
    if(!chosen.length)return toast('請選取明細');
    ask2('匯出勾選的 '+chosen.length+' 筆明細？','包含日期、來源、名稱和金額','儲存 CSV',()=>{
      if(!allowed()||!chosen.every(x=>A.allowed(x.k)))return toast('請重新核對');
      const now=new Set(rows(o).list);
      if(!chosen.every(x=>now.has(x)))return toast('帳目已更新，請重新核對');
      K.saveCSV('BLUU-'+o.from+'-spending',[['日期','來源','分類或帳本','項目','類型','幣別','金額'],...chosen.map(x=>[x.d,books[x.k][0],x.where,x.n,x.refund?'退款':'支出',x.cur,x.cents/100])])
    })
 };
 return {period,read,sum}
})();
