'use strict';
(()=>{
 const B=BluuSkin,D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;
 const {state,view,route,action,record,get,products,kindOf,designOf,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide}=B;
 // A batch lives in the shared household stock table. Private observations
 // and photos are joined from the unlocked journal and never copied here.
 const shareable=x=>B.isBeauty(x)?{beauty:true,kind:kindOf(x),inci:values(x.inci,10000),src:x.src||'',origin:x.origin||'',maker:x.maker||'',url:x.url||''}:{};
 function productForm(old,seed={},from){
    const data=old||seed||{},kind=kindOf(data),x={q:1,unit:'瓶',low:0,notice:7,...data,kind};
    const first=old?.purchases?.find(y=>y.base);
    form(old?'編輯產品':from?'採買入櫃':'新增到梳妝台',()=>h`
      ${!old&&x.src==='obf'?quiet('資料由 Open Beauty Facts 貢獻者提供。請對照實品確認名稱、配方和條碼。','info'):''}
      ${input('n','產品名稱',x.n,'text',{ph:'例如　保濕乳液',req:true,input:'hmStyle',maxlength:220})}
      ${select('kind','產品類別',B.productKinds,kind,'skShape')}
      ${U.picker(x,D.beauty)}
      ${U.brandFields(x)}
      ${check('favorite','加入喜愛產品',!!x.favorite)}
      ${U.qtyFields(x)}
      ${details('成分與製造資訊',h`
        ${area('inci','包裝成分原文',x.inci,'可貼上完整的 Ingredients 或 INCI 清單',10000,5)}
        ${row(btn('skPaste','讀取包裝文字','sm s','scan'),btn('skParseForm','先看成分','sm s','book'))}
        ${group(input('origin','製造地',x.origin),input('maker','製造商',x.maker))}
        ${input('url','產品或設備說明書網址',x.url,'url',{maxlength:1200,ph:'https://'})}
        ${check('amend','保留資料來源註記',!!x.src)}
      `,!!x.inci||kind==='設備')}
      ${details('開封、替換與保存期限',U.expFields(x),!!(x.open||x.exp||x.next||x.pao))}
      ${details('品牌與購買紀錄',h`${U.costFields(first||x)}
        ${old&&x.purchases?.length>1?quiet('編輯的是這一批的第一次購買。後續補充的金額會另外保留。'):''}`,!!from)}
      ${details('存放位置、條碼與照片',h`${input('place','存放位置',x.place)}${U.selectItem(x)}${U.codeField(x)}
         ${K.filePick(old?.ph,'ph','產品外觀')}`,!!from||!!x.barcode)}
      ${area('note','產品筆記',x.note,'包裝、設備用法或回購筆記')}
      ${quiet('產品資料會與生活用品櫃共用。私人感受與肌膚照片請放在肌膚日誌。','safePin')}
      ${from?quiet('確認儲存後，這筆願望才會改為已購買。'):''}`,async(v,f,o)=>{
      const q=K.amount(v.q),url=K.validLink(v.url);
      if(v.url&&!url)throw Error('說明書請使用有效的 HTTPS 網址。');
      const extra=U.brandOp(v);
      const pack={...old,n:K.ensure(v.n),...U.chosen(v,designOf(v.kind)),cat:x.cat&&x.cat!=='其他'?x.cat:'護膚',beauty:true,kind:v.kind,brand:values(v.brand),spec:values(v.spec),again:!!v.again,favorite:!!v.favorite,
          ...U.costs(v,old),q,unit:v.unit,low:K.amount(v.low),...U.expiry(v),place:values(v.place),item:U.safeId(v.item),barcode:values(v.barcode),
          origin:values(v.origin),maker:values(v.maker),url,src:v.amend?x.src||'':'',inci:values(v.inci,10000),note:v.note,
          closed:q===0?old?.closed||false:false,finished:q?'':old?.finished||'',ph:await K.upload(f,o,old?.ph)};
      if(from){
         if(from.done||H.get('shop',from.id)!==from)throw Error('這筆採買已變更，請重新選擇。');
         if(!q)throw Error('入櫃數量需要大於零。');
         extra.push(['shop',from.id,{...from,done:true,when:today(),updated:Date.now()}])
      }
      const out=U.save('stock',event(pack,old?'更新產品':from?'採買入櫃':'登記產品',U.toQty(pack)),old,o,extra);
      focus(out.id);done('已放到梳妝台','shelf')
    },{protected:true,button:from?'確認購買並入櫃':old?'儲存變更':'儲存產品',icon:'hmRack',after:()=>ACTS.hmExpHint()})
 }
 ACTS.skShape=(v)=>{
    const f=$('#modal form');if(!f||f.elements.design.value)return;
    f.querySelector('.hmPickerTop img').src=imgSrc('hm_'+D.guess(f.elements.n.value,designOf(v)))
 };
 ACTS.skProduct=id=>{
    if(typeof id==='string'&&id&&!get(id))return toast('請重新選擇產品。');
    productForm(typeof id==='string'?get(id):null)
 };
 function repeat(x){
    const {n,unit,spec,low,brand,design,color,barcode,again,place,cat,cur,notice,pao,favorite}=x;
    productForm(null,{...shareable(x),n,unit,spec,low,brand,design,color,barcode,again,place,cat,cur,notice,pao,q:1,bought:today(),favorite})
 }
 const linked=x=>isRelated(x)?jump('skInfo:'+x.id,'cosmetic','梳妝台','成分資料、使用日誌與回購'):jump('skAdopt:'+x.id,'cosmetic','也放上梳妝台','兩邊共用這一批用品的數量及效期');
 const isRelated=x=>B.isBeauty(x);
 ACTS.skAdopt=id=>{
   const x=record(id);if(!x)return;
   ask2('加入梳妝台？','同一批用品也會留在生活用品櫃，數量和效期同步更新。','加入',()=>attempt(()=>{
      const item=put('stock',event({...x,beauty:true,kind:kindOf(x)},'加入梳妝台','共用庫存'),x);
      focus(item.id);done('已加入梳妝台','shelf')
   }))
 };
 ACTS.skLike=id=>attempt(()=>{
   const x=get(id);if(!x)return;
   put('stock',{...x,favorite:!x.favorite},x);UI.render();Sheet.refresh();toast(x.favorite?'已移除喜愛':'加入喜愛產品')
 });
 const logs=id=>Vault.locked('skin')?[]:allRows().filter(x=>x.uses?.some?.(u=>u.id===id));
 ACTS.skInfo=id=>{
   const item=get(id);if(!item)return;
   Sheet.open({title:'我的產品',protected:true,body:()=>{
     const x=get(id);if(!x)return quiet('這筆產品已移除。');
     const due=H.expires(x),list=logs(id);
     return h`${U.detailTop('stock',x,text(x.brand,kindOf(x),U.toQty(x)))}
       ${row(btn('skLike:'+id,x.favorite?'已喜愛':'喜愛',x.favorite?'sm':'sm s','heart'),btn('skVersus:'+id,'比較','s sm','compare'),btn('skSpot:'+id,'櫃上位置','sm s','hmRack'))}
       ${x.closed?quiet(text(x.finished,'這一批已用完。')):due?quiet('最近期限 '+due+' · '+H.dueLabel(due),'cal'):''}
       ${!x.closed&&x.q<=x.low?quiet('剩餘 '+U.toQty(x)+'，已達你的補貨提醒數量。','info'):''}
       ${U.addons.stock(x)}
       <dl>${line('規格',x.spec)}${line('存放位置',x.place)}${line('包裝編號',x.barcode)}
        ${line('製造地',x.origin)}${line('製造商',x.maker)}${line('回購',x.again?'考慮回購':'未設定')}
        ${U.expiryView(x)}${line('產品筆記',x.note)}</dl>
       ${x.url?link(x.url,'開啟產品說明'):''}${pics('stock',x)}
       ${x.inci?details('包裝成分',h`<p class="skPara">${x.inci}</p>${btn('skLabel:'+x.id,'逐項看成分','s sm','book')}`):''}
       ${x.src==='obf'?B.sources.caption(true):''}
       ${head2('使用歷史','skAdd:'+id,'新增')}
       ${Vault.locked('skin')?C.gate('skin'):list.length?Health.list(list.slice(0,4)):quiet('可在肌膚日誌選取這一批產品。使用紀錄與庫存用量分別確認。')}
       ${list.length>4?btn('skLog:'+id,'完整使用紀錄（'+list.length+'）','s sm','list'):''}
       ${U.purchased(x)}${history(x)}
       ${row(btn('hmStockRepeat:'+x.id,'登記新批次','sm s','copy'),x.closed?'':btn('hmStockEmpty:'+x.id,'這批已用完','s sm','check'))}
       ${U.tagActions('stock',x)}${trash('stock',x)}`
   },foot:()=>h`${btn('skProduct:'+id,'編輯','s','edit')}${btn('skAdd:'+id,'使用紀錄','wide','book')}`})
 };
 ACTS.skLog=id=>guard(()=>Sheet.open({title:'使用紀錄',protected:true,body:()=>h`${quiet(get(id)?.n||'歷史紀錄','cosmetic')}${Health.list(logs(id))}`}));
 function wish(p={}){
   const item={q:1,unit:'瓶',n:p.n||'',kind:p.kind||'其他保養',brand:p.brand||'',spec:p.spec||''};
   form('加入願望清單',()=>h`
      ${input('n','產品名稱',item.n,'text',{req:true,maxlength:220})}
      ${group(input('brand','品牌',item.brand),input('spec','規格',item.spec))}
      ${select('kind','類別',B.productKinds,item.kind)}
      ${U.qtyFields(item,false)}
      ${area('note','挑選筆記','','想試的原因、款式或顏色')}
      ${p.src==='obf'?B.sources.caption(true):''}
      ${quiet('願望會與生活用品採買清單共用。實際購買後再確認入櫃。') }`,v=>{
        const draft={n:K.ensure(v.n),brand:values(v.brand),spec:values(v.spec),unit:v.unit,q:K.amount(v.q,1e9,.001),kind:v.kind,cat:'護膚',beauty:true,design:D.guess(v.n,designOf(v.kind)),barcode:p.barcode||'',inci:p.inci||'',src:p.src||'',note:v.note,done:false};
        if(H.all('shop').some(x=>B.isBeauty(x)&&!x.done&&clean(x.n)===clean(draft.n)&&clean(x.brand)===clean(draft.brand)&&clean(x.spec)===clean(draft.spec)))throw Error('願望清單裡已經有這件產品。');
        put('shop',draft);Sheet.closeAll(true);UI.render();ACTS.skWish()
      },{protected:true,button:'加入清單',icon:'heart'})
 }
 ACTS.skWish=()=>Sheet.open({title:'願望與回購',protected:true,body:()=>{
    const list=H.all('shop').filter(x=>B.isBeauty(x)&&!x.done),again=products(true).filter(v=>v.again);
    return h`${list.length?h`<div class="hmStack">${list.map(x=>entry('shop',x,{desc:text(x.brand,x.spec,U.toQty(x))}))}</div>`:empty('heart','還沒有想買的用品','把喜歡的產品先記下來。','skWant','新增願望')}
       ${row(btn('hmBrands','品牌收藏','s sm','star'),btn('go:storage:shopping','所有採買','s sm','pantryBag'),btn(route('find'),'找產品','s sm','search'))}
       ${again.length?h`${head2('考慮回購','hmAddNeed','整理補充清單')}${again.map(x=>B.display(x))}`:''}`
 },foot:()=>btn('skWant','新增願望','wide','plus')});
 ACTS.skWant=()=>wish();
 const termsOf=x=>new Map(L.parse(x.inci).filter(y=>y.t).map(y=>[y.t.name,y.t]));
 const idLabel=x=>text(x.n,x.brand,x.spec,x.open||x.bought||'',x.closed?'空瓶':'');
 const versus=items=>{
    const terms=items.map(termsOf),both=[...terms[0].values()].filter(t=>terms.every(a=>a.has(t.name)));
    const oneOf=i=>[...terms[i].values()].filter(t=>!both.includes(t));
    return h`<div class="skVersus" style="--skN:${items.length}">${items.map((x,i)=>h`
      <section>${tiny(x)}<h3>${x.n}</h3><p>${text(x.brand,x.spec,kindOf(x))}</p>
        <dl>${line('餘量',U.toQty(x))}${line('初次購買',x.cost==null?'未填':U.money(x.cost,x.cur))}
         ${line('最早期限',H.expires(x)||'未填')}${line('成分',x.inci?'辨識 '+terms[i].size+' 項':'未填')}</dl>
        ${btn('skInfo:'+x.id,'產品詳情','s sm','right')}</section>`)}</div>
        ${head2('共同標示的成分 · '+both.length)}
        ${both.length?B.sources.pills(both):quiet('沒有找到完全相同的名稱，或部分產品尚未填寫成分。')}
        ${items.map((x,i)=>oneOf(i).length?details(text(x.n,'其他已辨識成分'),B.sources.pills(oneOf(i))):'')}
        ${quiet('各產品保留實付幣別與包裝規格。只列名稱相符的成分，未列出的成分仍可能存在。請對照原包裝。')}`
 };
 ACTS.skVersus=id=>{
    const list=products(true);if(list.length<2)return toast('至少要登記兩件產品才能比較。');
    form('選擇比較產品',()=>h`${quiet('選取兩或三件。','compare')}${list.map(x=>check('pick',idLabel(x),x.id===id,x.id))}`,(v,f)=>{
       const ids=C.ticks(f,'pick'),items=ids.map(get).filter(Boolean);
       if(items.length<2||items.length>3)throw Error('請選擇兩件或三件產品。');
       Sheet.open({title:'產品比較',protected:true,body:()=>versus(items)})
    },{protected:true,button:'比較產品',icon:'compare'})
 };
 Object.assign(B,{productForm,repeat,linked,shareable,wish,logs,idLabel})
})();
