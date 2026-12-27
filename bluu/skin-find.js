'use strict';
(()=>{
 const B=BluuSkin,D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;
 const {state,view,route,action,record,get,products,kindOf,designOf,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide}=B;
 const cite={public:'Open Beauty Facts 貢獻者',odbl:'ODbL 1.0',dbcl:'https://opendatacommons.org/licenses/dbcl/1-0/',eu:'© European Union, 2025'};
 const caption=product=>h`<footer class="skCite">
   ${product?h`${link(L.obf,'Open Beauty Facts')} · ${link(L.licence,cite.odbl)}`:link(L.eu,cite.eu+' · OJ L 2025/1175')}<button data-a="skSources">來源與版本</button>
 </footer>`;
 ACTS.skSources=()=>Sheet.open({title:'查詢資料與授權',body:()=>h`
   <article class="skRead"><h3>化妝品標示名稱</h3>
    <p>${cite.eu}</p><p>OJ L 2025/1175</p><p>${L.I.date} 更新</p><p>收錄 ${fmt(L.I.count)} 個編號</p><p>以 EUR-Lex 為準</p>
    ${link(L.eu,'查看決定全文與附表')} ${link(L.cosing,'歐盟委員會 · CosIng')}
    <p>中文筆記 ${L.terms.length} 項</p><p>收錄不代表核准或適用</p>
    ${btn('skData:inci','下載名稱資料','sm s','download')}
   </article>
   <article class="skRead"><h3>產品與成分標示</h3>
    <p>${link(L.obf,'Open Beauty Facts')} contributors · ${link(L.licence,cite.odbl)} · ${link(cite.dbcl,'Contents DbCL 1.0')}</p>
    <p>${L.P.date} 資料快照</p><p>產品 ${fmt(L.P.count)} 筆</p><p>其中 ${fmt(L.P.ingredients)} 筆附成分</p>
    <p>社群資料可能有版本差異，請核對實品</p>
    ${link(L.P.source,'原始資料集')}
    ${btn('skData:obf','下載開放產品資料','sm s','download')}
   </article>`});
 ACTS.skData=async k=>{
    if(window.BluuPacks)try{await window.BluuPacks.load(k==='obf'?'beauty':'inci')}catch{toast('請連線後再試。');return}
    if(!document.hidden)attempt(()=>L.exportData(k==='obf'))
 };
 const footNo=x=>(x.ids||[x.i+1]).map(n=>'#'+n).join(' / ');
 const pill=t=>h`<button class="skTerm" data-a="skTerm:${t.i}">${t.zh||t.name}${ic('right')}</button>`;
 const pills=arr=>h`<div class="skPills">${arr.map(pill)}</div>`;
 const term=t=>h`<button class="skLex" data-a="skTerm:${t.i}"><span><small>${footNo(t)}</small><b>${t.name}</b>
    ${t.zh?h`<em>${text(t.zh,t.use)}</em>`:''}</span>${ic('right')}</button>`;
 const pack=(p,isDetail=false)=>h`<button class="skPack"${isDetail===true?attr('disabled'):attr('data-a','skCandidate:'+p.i)}>${img('hm_'+designOf(p.kind))}
     <span><small>${p.brand}</small><b>${p.n}</b><em>${text(p.spec,p.kind,p.inci?'附標示':'')}</em></span>${ic('right')}</button>`;
 const official=t=>h`<article class="skRead"><small>EU 2025/1175 · ${footNo(t)}</small>
    <h2>${t.name}</h2>
    ${t.zh?h`<p>${text(t.zh,...t.alias)}</p>${tag(t.use)}<p>${L.editor[t.use]}</p>`:
      quiet('尚無中文用途，可查 CosIng')}
    ${quiet('各配方用途不同，收錄不表示核准使用','info')}
    ${link(L.cosing,'CosIng 查詢說明')}
    ${caption(false)}</article>`;
 ACTS.skTerm=i=>{
    const t=L.read(i);if(!t)return;
    const found=products(true).filter(p=>p.inci&&L.parse(p.inci).some(y=>y.t?.name===t.name));
    Sheet.open({title:'成分小筆記',protected:true,body:()=>h`${official(t)}
       ${found.length?h`${head2('我的產品裡有提到')}${found.map(x=>B.display(x))}`:''}`,
       foot:()=>btn('skSearchIngredient:'+i,'找有這段標示的產品','wide','search')})
 };
 ACTS.skSearchIngredient=i=>{
    const t=L.read(i);if(!t)return;
    Object.assign(state,{ingredient:t.name,kind:'',term:'',has:true,show:0});action('find')
 };
 const labelled=(label)=>{
   const rows=L.parse(label),n=rows.filter(y=>y.t).length;
   return h`<div class="skLabel">
    ${quiet('對上 '+n+' 段名稱，另有 '+(rows.length-n)+' 段待核對，括號或語言可能影響辨識','info')}
    ${rows.map(r=>r.t?h`<button data-a="skTerm:${r.t.i}"><span>${r.raw}<small>${r.t.zh?text(r.t.zh,r.t.use):footNo(r.t)}</small></span>${ic('right')}</button>`:
        h`<div><span>${r.raw}<small>尚未對上名稱</small></span></div>`)}
    ${rows.length>=420?quiet('先預覽 420 段，其餘可分開查詢'):''}
    ${caption(false)}</div>`
 };
 const showLabel=async label=>{
    if(!values(label))return toast('請先輸入包裝成分。');
    const source=Sheet.top(),tab=UI.tab,epoch=Vault.epoch;
    if(window.BluuPacks&&!BluuPacks.ready('inci')){
      try{await BluuPacks.load('inci')}catch{return toast('成分表未載入，請連線重試')}
      if(source!==Sheet.top()||tab!==UI.tab||epoch!==Vault.epoch)return
    }
    Sheet.open({title:'逐項看成分',protected:true,body:()=>labelled(label)})
 };
 ACTS.skLabel=id=>showLabel(get(id)?.inci);
 ACTS.skParseForm=()=>showLabel($('#modal form')?.elements.inci?.value);
 const entryText=(content='',callback=showLabel)=>form('核對包裝成分',()=>h`
    ${area('inci','成分原文',content,'例　Aqua, Glycerin',10000,8,true)}
    ${row(btn('skPaste','從相片或檔案讀取','s sm','scan'))}
    ${quiet('貼上包裝原文，用逗號、分號或換行分隔')}`,v=>callback(v.inci),{button:'逐項核對',protected:true,icon:'book'});
 ACTS.skPaste=()=>{
    const target=$('#modal form')?.elements.inci;
    if(!target)return;
    BluuReader.pickText(s=>{
       if(!target.isConnected)return;
       const apply=()=>{if(!target.isConnected)return;target.value=s;target.focus()};
       if(target.value.trim())ask2('換成核對過的內容？','替換草稿成分，尚未儲存產品','取代',apply);else apply()
    },{limit:10000,title:'辨識包裝成分',button:'帶入草稿'})
 };
 ACTS.skEnter=()=>entryText();
 const pager=(kind,index,count,size,top=false)=>{
   const n=Math.ceil(count/size);
   if(n<2)return '';
   return h`<div class="hmPager skPager">
     <button data-a="skStep:${kind}:-1" aria-label="上一頁"${attr('disabled',index===0)}>${ic('left')}</button>
     ${top?h`<label><input type="number" aria-label="頁碼" data-c="skPage:${kind}" value="${index+1}" min="1" max="${n}"> / ${n}</label>`:h`<span>第 ${index+1} 頁 · 共 ${n} 頁</span>`}
     <button data-a="skStep:${kind}:1" aria-label="下一頁"${attr('disabled',index>=n-1)}>${ic('right')}</button></div>`
 };
 function result(kind){
    const product=kind==='find',size=innerWidth<660?(product?8:12):innerWidth<1080?(product?12:18):(product?18:24),k=product?'show':'detail';
    const libs=product?(state.ingredient?['inci','beauty']:['beauty']):['inci'];
    if(window.BluuPacks&&libs.some(id=>!BluuPacks.ready(id))){
       const active=()=>UI.tab==='skin'&&UI.sub===kind&&$('#skResult .skLoading');
       Promise.all(libs.map(BluuPacks.load)).then(()=>{
          if(active())refresh(kind)
       },()=>{
          const n=active();if(n)n.innerHTML=val(h`${quiet('名錄未載入，請連線後重試')}${btn('skTryPack','重新載入','s sm','undo')}`)
       });
       return h`<div class="skLoading" role="status">${quiet('正在開啟名錄…','search')}</div>`
    }
    const rows=product?L.search(state.term,state.kind,state.has,state.ingredient):L.lookup(state.inc,state.use);
    const index=state[k]=clamp(state[k]||0,0,Math.max(0,Math.ceil(rows.length/size)-1)),sample=rows.slice(index*size,(index+1)*size);
    return h`<div class="skCount"><small aria-live="polite">${fmt(rows.length)} ${product?'筆產品':'個名稱'}</small>${pager(kind,index,rows.length,size,true)}</div>
       ${sample.length?h`<section class="skGrid">${sample.map(product?pack:term)}</section>${pager(kind,index,rows.length,size)}`:
        empty('search',product?'查不到相符的產品':'目前沒有這個名稱',product?'請換品牌原文、條碼或手動登記':'請對照包裝原文、換一個關鍵字或切換用途。',product?'skProduct':'skClear:inci',product?'自己登記':'清除搜尋')}`
 }
 let timer;
 function refresh(kind,delay=0,scroll=false){
    clearTimeout(timer);
    const el=$('#skResult');
    if(!el||UI.tab!=='skin'||UI.sub!==kind)return;
    const run=()=>{
       if(!el.isConnected)return;
       el.innerHTML=val(result(kind));
       if(scroll)el.scrollIntoView({block:'start',behavior:'instant'})
    };
    if(delay)timer=setTimeout(run,delay);else run()
 }
 ACTS.skTryPack=()=>refresh(UI.sub==='inci'?'inci':'find');
 ACTS.skSearch=(v,k)=>{
    if(!['inc','use','kind','term','has','ingredient'].includes(k))return;
    const a=['inc','use'].includes(k);
    state[k]=v;state[a?'detail':'show']=0;
    refresh(a?'inci':'find',['kind','use','has'].includes(k)?0:125)
 };
 const setPage=(k,n)=>{
    if(k!=='find'&&k!=='inci')return;
    const key=k==='find'?'show':'detail';state[key]=Number.isInteger(+n)?+n:0;refresh(k,0,true)
 };
 ACTS.skStep=(k,d)=>setPage(k,(state[k==='find'?'show':'detail']||0)+(+d||0));
 ACTS.skPage=(v,k)=>setPage(k,+v-1);
 ACTS.skClear=k=>{
    Object.assign(state,k==='inci'?{inc:'',use:'',detail:0}:{term:'',kind:'',has:false,ingredient:'',show:0});
    UI.render()
 };
 view.inci=()=>h`<section class="skFind">
    <div class="skIntro"><h2>讀懂瓶上的字</h2><p>查中英文名稱，或貼上成分表</p>
      ${row(btn('skEnter','逐項看成分','sm','book'),btn('skRead','讀標示','s sm','scan'),btn('skClear:inci','重設','g sm','undo'))}</div>
    <div class="skBar">${input('inc','成分或附表編號',state.inc,'search',{ph:'甘油、Glycerin、Aqua…',input:'skSearch:inc',maxlength:190})}
       ${select('use','編輯筆記',[['','所有名稱'],...Object.keys(L.editor)],state.use,'skSearch:use')}</div>
    ${caption(false)}<div id="skResult">${result('inci')}</div></section>`;
 view.find=()=>h`<section class="skFind">
    <div class="skIntro"><h2>手邊的瓶瓶罐罐</h2><p>查條碼、品名或品牌，請核對包裝</p>
      ${row(btn('skScan','掃條碼','sm','scan'),btn('skRead','讀標示','s sm','paper'),btn('skProduct','自行登記','s sm','plus'))}</div>
    <div class="skBar">
      ${input('term','品名、品牌或條碼',state.term,'search',{ph:'例如　CeraVe',input:'skSearch:term',maxlength:140})}
      ${select('kind','包裝分類',[['','全部類別'],...L.P.kinds],state.kind,'skSearch:kind')}
      ${input('ingredient','成分原文包含',state.ingredient,'search',{ph:'例如　甘油',input:'skSearch:ingredient',maxlength:520})}
      <div>${check('has','附成分文字',state.has,'1','skSearch:has')}${btn('skClear:find','重設','g sm','undo')}</div>
    </div>
    <p class="hmCaption">文字搜尋無法排除過敏原，請核對包裝</p>
    ${caption(true)}<div id="skResult">${result('find')}</div></section>`;
 const data=i=>L.catalog()[+i];
 const seed=x=>({n:x.n,brand:x.brand,spec:x.spec,barcode:x.barcode,kind:x.kind,inci:x.inci,design:designOf(x.kind),src:'obf'});
 ACTS.skCandidate=i=>{
    const x=data(i);if(!x)return;
    Sheet.open({title:'核對產品資料',body:()=>h`
      <article class="skRead">${pack(x,true)}
       <dl>${line('商品條碼',x.barcode)}${line('資料更新',x.modified)}${line('包裝規格',x.spec)}${line('類別推測',x.kind)}</dl>
       ${x.inci?h`<p class="skPara">${x.inci}</p>${btn('skCheckLabel:'+i,'逐項看成分','sm s','book')}`:quiet('缺少成分原文，入櫃時可補上','paper')}
       ${quiet('請核對品牌、版本與條碼，入櫃前可改')}
       ${caption(true)}
       ${link(L.obf+'/product/'+x.barcode,'查看原始資料')}
      </article>`,foot:()=>h`${btn('skPutWish:'+i,'願望清單','s','heart')}${btn('skTake:'+i,'核對入櫃','wide','hmRack')}`})
 };
 ACTS.skCheckLabel=i=>showLabel(data(i)?.inci);
 ACTS.skPutWish=i=>{if(data(i))B.wish(seed(data(i)))};
 ACTS.skTake=i=>{if(data(i))B.productForm(null,seed(data(i)))};
 const waiting=(body,lookup)=>{
    const o={title:'比對產品',protected:true,body:()=>h`${quiet(body,'search')}`};
    Sheet.open(o);
    setTimeout(async()=>{
       if(Sheet.top()!==o||document.hidden)return;
       try{
          if(window.BluuPacks)await window.BluuPacks.load('beauty');
          if(Sheet.top()!==o||document.hidden)return;
          const fn=lookup();Sheet.close();fn()}catch{if(Sheet.top()===o)Sheet.close();toast('暫時無法比對，請重新輸入。')}
    },66)
 };
 const matchesFor=(s,candidates,stock=[],code='')=>{
    const o={title:'核對可能的產品',protected:true,body:()=>h`
      ${code?quiet('掃描結果　'+code,'scan'):''}
      ${stock.length?h`${head2('已有的用品')}${stock.map(x=>B.isBeauty(x)?B.display(x):entry('stock',x))}`:''}
      ${head2('社群資料庫')}
      ${candidates.length?h`${quiet('請核對實品，結果只作草稿')}${candidates.map(pack)}${caption(true)}`:
        quiet('查無產品，可換關鍵字或手動新增')}
      ${!code?h`${btn('skReadLabel','改用成分查詢','sm s','list')}${details('核對的文字',h`<p class="skPara">${s}</p>`)}`:''}`,
      foot:()=>btn('skManual','自行登記','wide','plus'),
      manual:()=>B.productForm(null,code?{barcode:code}:{n:values(s.split(/[\r\n]/)[0],110)}),
      label:()=>entryText(s)};
    Sheet.open(o)
 };
 ACTS.skManual=()=>Sheet.top()?.manual?.();ACTS.skReadLabel=()=>Sheet.top()?.label?.();
 function scanned(s){
    waiting('在用品櫃和公開目錄找這個條碼…',()=>{
       const stock=H.resolve(s).filter(y=>y.k==='stock').map(y=>y.x),match=L.find(s);
       return ()=>matchesFor(s,match?[match]:[],stock,s)
    })
 }
 ACTS.skScan=()=>BluuCodes.scan(scanned,{barcode:true,label:'掃描用品條碼',test:s=>/^[a-zA-Z0-9 ._-]{2,70}$/.test(s)||H.resolve(s).some(y=>y.k==='stock')});
 ACTS.skRead=()=>BluuReader.pickText(s=>waiting('正在本機比對品名和品牌…',()=>{
    const list=L.scoreProducts(s);return ()=>matchesFor(s,list)
 }),{title:'辨識產品包裝',limit:10000,button:'比對產品'});
 B.sources={caption,term,pills,showLabel,matchesFor,scanned}
})();
