'use strict';
(()=>{
 const D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCodes,T=BluuTravel;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {text,get,all,matches,path,location,kids,stamp,fmt,event,put,checkDate,values}=H;
 const {scope,entry,result,save,attempt,openers,editors,addons,history,trash,pics,line,details,detailTop,editFoot,selectItem,renderers,view}=U;
 const coins=['TWD','CNY','JPY','USD','KRW','EUR','HKD','GBP','SGD','THB'];
 const packUnits=['個','包','瓶','盒','支','片','捲','雙','組','條','罐','袋','件','顆','mL','g'];
 const nfmt=(value)=>Number((+value).toFixed(3));
 const money=(n,c)=>text(c,fmt(+n));
 const toQty=x=>fmt(x.q)+' '+x.unit;
 const noSeed={q:1,low:0,notice:7,cur:'TWD',unit:'個',cat:'其他'};
 const known=(x)=>all('brand').find(y=>H.clean(y.n)===H.clean(x));
 const storeName=x=>x.shopName?text(x.shopName,x.brand):x.brand;
 const costFields=(x={})=>h`${group(num('cost','實付總額',x.cost??'',{step:.001}),select('cur','幣別',coins,x.cur||'TWD'))}
     ${group(input('bought','購買日期',x.bought||'','date',{max:today()}),input('shopName','購買地點',x.shopName))}`;
 function costs(v,x){
    const cost=v.cost!==''?K.amount(v.cost):null,bought=checkDate(v.bought),cur=coins.includes(v.cur)?v.cur:'TWD';
    const purchases=x?.purchases?.slice()||[];
    const o={cost,bought,cur,shopName:values(v.shopName)};
    if((cost!=null||bought)&&!x)purchases.push({...o,q:+v.q,unit:v.unit,base:true});
    if(x){
       const idx=purchases.findIndex(r=>r.base);
       if(cost!=null||bought){
         const b={...o,q:purchases[idx]?.q??+v.q,unit:purchases[idx]?.unit||v.unit,base:true};
         if(idx<0)purchases.unshift(b);else purchases[idx]=b
       }else if(idx>=0)purchases.splice(idx,1)
    }
    return {...o,purchases}
 }
 function expFields(x={}){
   return h`${group(input('open','開封或啟用',x.open,'date',{max:today(),change:'hmExpHint'}),input('exp','包裝標示效期',x.exp,'date',{change:'hmExpHint'}))}
     ${group(num('pao','開封後月數',x.pao||'',{step:1,min:1,max:1200,ph:'依包裝標示',input:'hmExpHint'}),input('next','下次替換日',x.next,'date',{change:'hmExpHint'}))}
     <p class="hmCaption" id="hmExpHint"></p>
     ${num('notice','提前提醒天數',x.notice??7,{min:0,max:3660,step:1,req:true})}
     <div class="bkRow">${btn('hmReadPack','辨識標示效期','sm s','scan')}</div>`
 }
 const expiry=x=>{
    const data={exp:checkDate(x.exp),open:checkDate(x.open),next:checkDate(x.next),pao:x.pao?K.amount(x.pao,1200,1):null,notice:K.amount(x.notice??7,3660)};
    if(data.open>today())throw Error('開封日期不能晚於今天。');
    if(data.next&&data.open&&data.next<data.open)throw Error('替換日早於開封日期，請確認。');
    return data
 };
 ACTS.hmExpHint=()=>{
    const f=$('#modal form'),p=$('#hmExpHint');
    if(!f||!p)return;
    const data=Object.fromEntries(new FormData(f)),date=H.expires(data),pao=H.addMonths(data.open,data.pao);
    p.textContent=text(pao?'依開封月數換算至 '+pao:'',date?'最早提醒依據 '+date:'有標示再填，未填的欄位不推估。')
 };
 ACTS.hmReadPack=()=>{
    const t=$('#modal form')?.elements.exp;
    if(!t)return;
    BluuReader.pickText(s=>U.chooseDate(U.draftExp(s),a=>{
       if(!t.isConnected)return;
       if(a.due){t.value=a.due;ACTS.hmExpHint();t.focus()}else toast('找不到完整日期，請依標示輸入。')
    }),{title:'辨識包裝標示日期',button:'查看日期'})
 };
 const expiryView=x=>h`${line('開封日期',x.open)}${line('標示效期',x.exp)}${line('開封後',x.pao?text(x.pao+' 個月',H.addMonths(x.open,x.pao)):'')}
  ${line('下次替換',x.next)}${line('提前提醒',H.expires(x)?x.notice+' 天':'')}`;
 const brandFields=(x={},type='stock')=>h`${group(U.formRow('brand','品牌',x.brand,K.uniq([...all('brand').map(y=>y.n),...all('stock').map(y=>y.brand)])),
    input('spec','規格',x.spec,'text',{ph:'例如　大包裝'}))}
    ${check('like','將品牌加進收藏',!!known(x.brand||''))}
    ${check('again','用完考慮回購',!!x.again)}`;
 const brandOp=v=>{
    const n=values(v.brand);if(!v.like||!n||known(n))return [];
    const id=uid('h');return [['brand',id,{id,n,updated:Date.now(),created:Date.now()}]]
 };
 const brands=()=>h`<div class="hmStack">${all('brand').map(x=>h`<div class="hmInBox">
   <button class="hmEntry" data-a="hmBrandSearch:${x.id}">${ic('star')}<span>${x.n}</span></button>${icoBtn('hmDelete:brand:'+x.id,'trash','移除品牌收藏')}</div>`)}</div>`;
 ACTS.hmBrandSearch=id=>{
    const n=get('brand',id)?.n;if(!n)return;
    const st=scope('stock');Object.assign(st,{filter:'',focus:'',category:'',q:n,page:0});
    UI.go('storage','stock')
 };
 ACTS.hmBrands=()=>Sheet.open({title:'收藏的品牌',body:()=>h`${all('brand').length?brands():quiet('在用品或保養品的編輯畫面，可以把品牌加進收藏。','star')}${btn('hmBrandAdd','加入品牌','sm s','plus')}`});
 ACTS.hmBrandAdd=()=>K.form('加入品牌',()=>input('n','品牌名稱','','text',{req:true}),v=>{
    const n=K.ensure(v.n);if(known(n))throw Error('品牌已在收藏裡。');put('brand',{n});result('已收藏品牌')
 });
 const qtyFields=(v={},low=true)=>h`${group(num('q',low?'剩餘量':'數量',v.q??1,{step:.001,min:low?0:.001,req:true}),select('unit','單位',packUnits,v.unit||'個'))}
      ${low?num('low','少於或等於此數量時提醒',v.low??0,{step:.001,req:true}):''}`;
 function stockList(st){
   const list=all('stock').filter(x=>matches(st.q,x.n,x.brand,x.spec,x.cat,x.barcode,x.place,x.note,x.shopName)
     &&(!st.category||x.cat===st.category)&&(st.filter==='done'?x.closed:!x.closed&&(
     !st.filter||st.filter==='open'&&x.open||st.filter==='need'&&+x.q<=x.low||st.filter==='due'&&H.days(H.expires(x))<=x.notice||st.filter==='buy'&&x.again)));
   return U.visible('stock',list,st)
 }
 renderers.stock={
   summary:stockList,
   body(st){
     const p=stockList(st),stock=all('stock'),cats=K.uniq(stock.map(x=>x.cat)),q=all('shop').filter(x=>!x.done).length;
     return h`${U.tabs([['','全部'],['need','補充'],['due','效期'],['open','已開封'],['buy','回購'],['done','已用完']],st.filter,'hmFilter')}
     <div class="hmActions">${cats.length?h`<div class="hmRooms"><select data-c="hmStockCat" aria-label="用品分類">${K.opts([['','所有分類'],...cats],st.category)}</select></div>`:''}
     ${btn('go:storage:shopping','採買 '+q,'sm s','pantryBag')}
     ${btn('hmBrands','品牌','sm s','star')}</div>
     ${head2('用品 · '+p.total,'hmCosts','購買紀錄')}
     ${U.block(p,'stock',stock.length?U.filterEmpty():empty('hmRack','這一櫃留給日常用品','牙刷、面紙、洗髮精都可以分批登記。點選空格就能新增。','hmNew:stock','新增用品'))}
     ${row(btn('hmAddNeed','整理補充清單','s sm','pantryBag'),btn('hmShelfDate','查看效期','s sm','hmDue'))}`
   }
 };
 ACTS.hmStockCat=category=>U.change({category});
 ACTS.hmShelfDate=()=>U.change({filter:'due',q:'',category:''});
 const stocks=()=>all('stock').filter(x=>!x.closed);
 function purchased(x){
   const arr=x.purchases||[];
   return arr.length?details('購買紀錄 · '+arr.length,h`${arr.slice().reverse().map(a=>line(a.bought||'未填日期',text(toQty(a),a.cost!=null?money(a.cost,a.cur):'',a.shopName)))}`):''
 }
 editors.stock=(old,k,id,initial={})=>{
   const from=k==='shop'&&get('shop',id),rel=k==='item'&&get('item',id);
   const seed=old||from||rel||initial;
   if(window.BluuSkin?.isBeauty?.(seed))return BluuSkin.productForm(old,seed,from||null);
   const x={...noSeed,...seed,design:seed.design||'',ph:old?.ph};
   const first=old?.purchases?.find(y=>y.base);
   K.form(old?'修改用品':from?'採買入櫃':'新增用品',()=>h`
     ${input('n','用品名稱',x.n||'','text',{ph:'例如　牙刷',req:true,input:'hmStyle'})}
     ${select('cat','用品類別',H.stockCats,x.cat)}
     ${qtyFields(x)}
     ${U.picker(x,D.refill)}
     ${details('開封、替換與保存期限',expFields(x),!!(x.open||x.exp||x.next||x.pao))}
     ${details('品牌與購買紀錄',h`${brandFields(x)}${costFields(first||x)}
      ${old&&x.purchases?.length>1?quiet('此處只編輯初次購買的金額與日期。其餘紀錄分開保留。'):''}`,!!from)}
     ${details('位置、照片與包裝條碼',h`${input('place','存放位置',x.place)}${selectItem(x)}
       ${U.codeField(x)}${K.filePick(old?.ph,'ph','用品照片')}`)}
     ${area('note','備註',x.note)}
     ${from?quiet('儲存後才會將這筆採買標為已購買。'):''}`,async(v,f,o)=>{
       const q=K.amount(v.q),data={...old,n:K.ensure(v.n),...U.chosen(v,'bottle'),cat:v.cat,brand:values(v.brand),spec:values(v.spec),again:!!v.again,
          ...costs(v,old),q,unit:v.unit,low:K.amount(v.low),...expiry(v),place:values(v.place),item:U.safeId(v.item),barcode:values(v.barcode),
          note:v.note,closed:q===0?old?.closed||false:false,ph:await K.upload(f,o,old?.ph)};
       const extra=brandOp(v);
       if(from){
         if(from.done||get('shop',from.id)!==from)throw Error('採買紀錄已變更，請重新選擇。');
         if(!q)throw Error('入櫃數量需要大於零。');
         extra.push(['shop',from.id,{...from,done:true,when:today(),updated:Date.now()}])
       }
       const out=save('stock',event(data,old?'更新用品':from?'採買入櫃':'登記用品',toQty(data)),old,o,extra);
       if(!old)scope('stock').category='';
       result('用品已儲存',from?'all':'close',{k:'stock',id:out.id,new:!old})
   },{button:from?'確認購買並入櫃':'儲存用品',protected:true,icon:'hmRack',after:()=>ACTS.hmExpHint()})
 };
 const stockActs=x=>row(
   x.closed?'':btn('hmAdjust:'+x.id+':use','用量','sm s','minus'),
   x.open||x.closed?'':btn('hmUncap:'+x.id,'開封','sm s','hmBox'),
   btn('hmAdjust:'+x.id+':buy','補充','sm s','plus'),
   btn('hmNew:shop:stock:'+x.id,'加入採買','sm s','pantryBag')
 );
 addons.stock=stockActs;
 openers.stock=y=>Sheet.open({title:'生活用品',protected:true,body:()=>{
    const x=get('stock',y.id);if(!x)return '';
    const item=get('item',x.item),due=H.expires(x);
    return h`${detailTop('stock',x,text(x.brand,x.cat,toQty(x)))}
     ${x.closed?quiet('這一批已用完。可另外登記下一批。'):''}
     ${stockActs(x)}
     ${window.BluuSkin?.linked?.(x)||''}
     ${x.q<=x.low&&!x.closed?quiet('剩餘 '+toQty(x)+'，達到自訂補充提醒。','info'):''}
     ${due?quiet('最近期限 '+due+' · '+H.dueLabel(due),'cal'):''}
     <dl>${line('規格',x.spec)}${line('放在',x.place)}${line('條碼',x.barcode)}${line('回購',x.again?'考慮回購':'未設定')}${expiryView(x)}${line('備註',x.note)}</dl>
     ${item?entry('item',item):''}${pics('stock',x)}
     ${U.tagActions('stock',x)}${purchased(x)}${history(x)}
     ${row(btn('hmStockRepeat:'+x.id,'登記新批次','s sm','copy'),x.closed?'':btn('hmStockEmpty:'+x.id,'這批已用完','s sm','check'))}
     ${trash('stock',x)}`
 },foot:()=>editFoot('stock',y)});
 ACTS.hmStockRepeat=id=>{
   const x=get('stock',id);if(!x)return;
   if(window.BluuSkin?.isBeauty?.(x))return BluuSkin.repeat(x);
   const {n,unit,spec,low,brand,design,color,barcode,again,place,cat,cur,notice,pao}=x;
   editors.stock(null,'','',{n,unit,spec,low,brand,design,color,barcode,again,place,cat,cur,notice,pao,q:1,bought:today()})
 };
 ACTS.hmStockEmpty=id=>{
   const x=get('stock',id);if(!x)return;
   ask2('記為已用完？','剩下的 '+toQty(x)+' 將改為零，這一批會保留在「已用完」裡。','已用完',()=>attempt(()=>{
     put('stock',event({...x,q:0,closed:true,finished:today()},'已用完',toQty(x)+' → 0'),x);
     result('已記下用完日期','none');Sheet.refresh()
   }))
 };
 ACTS.hmUncap=id=>{
   const x=get('stock',id);if(!x)return;
   K.form('開封紀錄',()=>h`${quiet(x.n+' · '+toQty(x),'hmRack')}
     ${expFields({...x,open:today()})}`,v=>{
      const data=expiry(v);if(!data.open)throw Error('請填寫實際開封日。');
      put('stock',event({...x,...data},'已開封',data.open),x);result('已記下開封日')
   },{after:()=>ACTS.hmExpHint(),protected:true})
 };
 ACTS.hmAdjust=(id,type)=>{
   const x=get('stock',id);if(!x)return;
   const add=type==='buy';
   if(!add&&!x.q)return toast('目前的數量已經是零。');
   K.form(add?'補充同一批用品':'記下用量',()=>h`${quiet(x.n+' · 目前 '+toQty(x),'hmRack')}
      ${num('q',(add?'新增數量':'本次使用')+'（'+x.unit+'）',Math.min(1,x.q||1),{step:.001,min:.001,max:add?1e9:x.q,req:true})}
      ${add?h`${costFields({bought:today(),cur:x.cur})}${quiet('沿用這批的效期與開封日。期限不同時，請登記新批次。') }`:''}
      ${input('why','備註')}`,v=>{
         const delta=K.amount(v.q,add?1e9:x.q,.001),q=nfmt(x.q+(add?delta:-delta));
         const purchases=[...x.purchases||[]];
         if(add)purchases.push({cost:v.cost!==''?K.amount(v.cost):null,cur:v.cur,bought:checkDate(v.bought),shopName:values(v.shopName),q:delta,unit:x.unit});
         const next={...x,q,purchases,closed:q===0,finished:q?'':today()};
         put('stock',event(next,add?'補充用品':'使用用品',text(toQty(x)+' → '+toQty(next),v.why)),x);result('剩餘 '+toQty(next))
   },{button:add?'確認補充':'確認用量',protected:true,extra:()=>add?btn('hmStockRepeat:'+id,'新批次','s'):''})
 };
 ACTS.hmCosts=mode=>{
    const beauty=mode==='skin'&&window.BluuSkin;
    const items=all('stock').filter(x=>!beauty||BluuSkin.isBeauty(x)).flatMap(x=>(x.purchases||[]).map(r=>({...r,id:x.id,n:x.n,brand:x.brand,design:x.design}))).sort((a,b)=>String(b.bought).localeCompare(a.bought));
    const totals={};
    for(const x of items)if(x.cost!=null&&coins.includes(x.cur))totals[x.cur]=(totals[x.cur]||0)+x.cost;
    Sheet.open({title:beauty?'護理用品帳本':'用品購買紀錄',protected:true,body:()=>h`
     ${items.length?h`${row(...Object.entries(totals).map(([c,a])=>tag(money(a,c),'wallet')))}
      ${items.map(x=>entry('stock',x,{pill:x.cost==null?'未填':money(x.cost,x.cur),desc:text(x.bought||'未記日期',x.brand,toQty(x),x.shopName)}))}`:
       empty('wallet','還沒有記帳','可在「品牌與購買紀錄」填入日期或總額。')}`,
      foot:()=>items.length?btn('hmCostFile','匯出 CSV','wide','download'):'',download:()=>K.saveCSV(beauty?'BLUU-護理用品帳本':'BLUU-用品帳本',[['日期','用品','品牌','數量','單位','原幣總額','幣別','購買地點'],...items.map(x=>[x.bought,x.n,x.brand,x.q,x.unit,x.cost,x.cur,x.shopName])])})
 };
 ACTS.hmCostFile=()=>Sheet.top()?.download?.();
 const inShop=x=>all('shop').some(v=>!v.done&&(v.source===x.id||H.clean(x.n)===H.clean(v.n)&&H.clean(x.spec)===H.clean(v.spec)&&H.clean(x.brand)===H.clean(v.brand)));
 const toShop=x=>({...window.BluuSkin?.shareable?.(x),id:uid('h'),source:x.id,n:x.n,spec:x.spec,brand:x.brand,design:x.design,color:x.color,unit:x.unit,cat:x.cat,barcode:x.barcode,low:x.low,q:1,done:false,created:Date.now(),updated:Date.now()});
 ACTS.hmAddNeed=()=>{
    const items=all('stock').filter(x=>(!x.closed&&+x.q<=x.low||x.again&&x.closed)&&!inShop(x));
    if(!items.length)return toast('暫時沒有待加入的補充項目。');
    K.form('補充與回購',()=>h`${items.map(x=>check('choice',text(x.n,x.brand,x.spec,'剩 '+toQty(x)),true,x.id))}`,(v,f)=>{
       const ids=new FormData(f).getAll('choice'),rows=items.filter(x=>ids.includes(x.id)&&!inShop(x)).map(toShop);
       if(!rows.length)throw Error('請勾選想買的用品。');
       H.commit(rows.map(x=>['shop',x.id,x]));result('已新增 '+rows.length+' 項採買')
    },{protected:true,button:'加入採買'})
 };
 editors.shop=(old,k,id)=>{
    const x=k==='stock'?get('stock',id):null,base=old||(x?toShop(x):{unit:'個',q:1});
    K.form(old?'編輯用品採買':'加入採買',()=>h`
      ${x&&inShop(x)?quiet('已經有相符的用品，儲存會新增一項。'):''}
      ${input('n','用品名稱',base.n,'text',{input:'hmStyle',req:true})}
      ${group(input('brand','品牌',base.brand),input('spec','規格',base.spec))}
      ${qtyFields(base,false)}${area('note','備註',base.note)}
    `,v=>{
       const out=put('shop',{...base,n:K.ensure(v.n),brand:values(v.brand),spec:values(v.spec),unit:v.unit,q:K.amount(v.q,1e9,.001),note:v.note,design:base.design||D.guess(v.n,'bottle')},old);
       result('採買清單已更新')
    },{protected:true})
 };
 openers.shop=x=>Sheet.open({title:'用品採買',body:()=>h`${detailTop('shop',x,text(x.brand,x.spec,toQty(x)))}
    ${line('備註',x.note)}${line('購買',x.when||'尚未購買')}
    ${!x.done?btn('hmNew:stock:shop:'+x.id,'購買並放入用品櫃','wide','hmRack'):''}
    ${trash('shop',x)}`,foot:()=>editFoot('shop',x),protected:true});
 renderers.shop={body(st){
   const list=all('shop').filter(x=>matches(st.q,x.n,x.brand,x.spec)&&x.done===(st.filter==='done'));
   return h`${U.tabs([['','待買'],['done','已購買']],st.filter,'hmFilter')}
      ${list.length?h`<div class="hmStack">${list.map(x=>entry('shop',x,{desc:text(x.brand,x.spec,toQty(x))}))}</div>`:
        empty('pantryBag',st.filter==='done'?'還沒有購買紀錄':'清單目前是空的','把需要補充的用品加入採買，買回來再確認入櫃。','hmNew:shop','新增用品')}
      ${row(btn('hmAddNeed','查看待補充','s sm','hmRack'),btn('hmBrands','品牌收藏','s sm','star'))}`
 }};
 Object.assign(U,{coins,packUnits,nfmt,money,toQty,known,costFields,costs,expFields,expiry,expiryView,brandFields,brandOp,qtyFields,purchased})
})();
