'use strict';
(()=>{
 const B=BluuSkin,D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;
 const {state,view,route,action,record,get,products,kindOf,designOf,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide}=B;
 const cite={public:'Open Beauty Facts 貢獻者',odbl:'ODbL 1.0',dbcl:'https://opendatacommons.org/licenses/dbcl/1-0/',eu:'© European Union, 2025'};
 const caption=product=>h`<footer class="skCite">
   ${product?h`${link(L.obf,cite.public)} · ${link(L.licence,cite.odbl)}`:link(L.eu,cite.eu+' · OJ L 2025/1175')}<button data-a="skSources">來源與版本</button>
 </footer>`;
 ACTS.skSources=()=>Sheet.open({title:'查詢資料與授權',body:()=>h`
   <article class="skRead"><h3>化妝品標示名稱</h3>
    <p>${cite.eu} · OJ L 2025/1175 · ${L.I.date}。收錄附件的 ${fmt(L.I.count)} 個編號，整理空格、合併同名搜尋結果並保留原編號。正式內容以 EUR-Lex 為準。</p>
    ${link(L.eu,'查看決定全文與附表')} ${link(L.cosing,'歐盟委員會 · CosIng')}
    <p>${L.terms.length} 項中文別名與用途是布嚕編輯的查閱筆記。收錄不等於獲准使用，亦無法判斷濃度、配方安全性或適用對象。</p>
    ${btn('skData:inci','下載名稱資料','sm s','download')}
   </article>
   <article class="skRead"><h3>產品與成分標示</h3>
    <p>${link(L.obf,'Open Beauty Facts')} contributors · ${link(L.licence,cite.odbl)} · ${link(cite.dbcl,'Contents DbCL 1.0')}</p>
    <p>${L.P.date} 資料快照。從公開資料依商品名稱、品牌和條碼格式等篩選 ${fmt(L.P.count)} 筆，其中 ${fmt(L.P.ingredients)} 筆附成分原文。產品類別由文字規則推測，插圖只代表包裝類型。</p>
    <p>資料由社群編寫，可能有缺漏、誤植或地區與版本差異。以手邊的包裝為準。獨立的產品資料庫依原授權開放，不含個人紀錄。</p>
    ${link(L.P.source,'原始資料集')}
    ${btn('skData:obf','下載開放產品資料','sm s','download')}
   </article>`});
 ACTS.skData=async k=>{
    if(k==='obf'&&window.BluuPacks)try{await window.BluuPacks.load('beauty')}catch{toast('請連線後再試。');return}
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
      quiet('這項名稱已收錄，尚未編寫中文用途。可在 CosIng 查詢完整原名。')}
    ${quiet('配方中的實際用途會隨產品而異。收錄名稱不等於核准使用。','info')}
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
    ${quiet('對上 '+n+' 段名稱，另有 '+(rows.length-n)+' 段請核對。括號、複合原料或不同語言可能影響結果。','info')}
    ${rows.map(r=>r.t?h`<button data-a="skTerm:${r.t.i}"><span>${r.raw}<small>${r.t.zh?text(r.t.zh,r.t.use):footNo(r.t)}</small></span>${ic('right')}</button>`:
        h`<div><span>${r.raw}<small>尚未對上名稱</small></span></div>`)}
    ${rows.length>=420?quiet('一次預覽前 420 段，可把剩餘的內容分開查詢。'):''}
    ${caption(false)}</div>`
 };
 const showLabel=label=>{
    if(!values(label))return toast('請先輸入包裝成分。');
    Sheet.open({title:'逐項看成分',protected:true,body:()=>labelled(label)})
 };
 ACTS.skLabel=id=>showLabel(get(id)?.inci);
 ACTS.skParseForm=()=>showLabel($('#modal form')?.elements.inci?.value);
 const entryText=(content='',callback=showLabel)=>form('核對包裝成分',()=>h`
    ${area('inci','成分原文',content,'例　Aqua, Glycerin, Sodium Hyaluronate',10000,8,true)}
    ${row(btn('skPaste','從相片或檔案讀取','s sm','scan'))}
    ${quiet('按包裝原文輸入，以逗號、分號或換行分開。對照只在這台裝置進行。')}`,v=>callback(v.inci),{button:'逐項核對',protected:true,icon:'book'});
 ACTS.skPaste=()=>{
    const target=$('#modal form')?.elements.inci;
    if(!target)return;
    BluuReader.pickText(s=>{
       if(!target.isConnected)return;
       const apply=()=>{if(!target.isConnected)return;target.value=s;target.focus()};
       if(target.value.trim())ask2('換成核對過的內容？','取代這份草稿目前的成分原文。產品還不會儲存。','取代',apply);else apply()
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
    const product=kind==='find',size=product?24:48,k=product?'show':'detail';
    if(product&&window.BluuPacks&&!window.BluuPacks.ready('beauty')){
       window.BluuPacks.load('beauty').then(()=>{
          if($('#skResult .skLoading'))refresh('find')
       },()=>{
          const n=$('#skResult .skLoading');if(n)n.innerHTML=val(h`${quiet('產品名錄未載入，請連線後重試。')}${btn('skTryPack','重新載入','s sm','undo')}`)
       });
       return h`<div class="skLoading" role="status">${quiet('正在開啟產品名錄…','search')}</div>`
    }
    const rows=product?L.search(state.term,state.kind,state.has,state.ingredient):L.lookup(state.inc,state.use);
    const index=state[k]=clamp(state[k]||0,0,Math.max(0,Math.ceil(rows.length/size)-1)),sample=rows.slice(index*size,(index+1)*size);
    return h`<div class="skCount"><small aria-live="polite">${fmt(rows.length)} ${product?'筆產品':'個名稱'}</small>${pager(kind,index,rows.length,size,true)}</div>
       ${sample.length?h`<section class="skGrid">${sample.map(product?pack:term)}</section>${pager(kind,index,rows.length,size)}`:
        empty('search',product?'查不到相符的產品':'目前沒有這個名稱',product?'試用原文品牌、其他拼法或條碼。也可以自己登記一件。':'請對照包裝原文、換一個關鍵字或切換用途。',product?'skProduct':'skClear:inci',product?'自己登記':'清除搜尋')}`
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
 ACTS.skTryPack=()=>refresh('find');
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
    <div class="skIntro"><h2>讀懂瓶上的字</h2><p>查英文標示、常見中文別名，或貼上整份成分表。</p>
      ${row(btn('skEnter','逐項看成分','sm','book'),btn('skRead','讀標示','s sm','scan'),btn('skClear:inci','重設','g sm','undo'))}</div>
    <div class="skBar">${input('inc','成分或附表編號',state.inc,'search',{ph:'甘油、Glycerin、Aqua…',input:'skSearch:inc',maxlength:190})}
       ${select('use','編輯筆記',[['','所有名稱'],...Object.keys(L.editor)],state.use,'skSearch:use')}</div>
    ${caption(false)}<div id="skResult">${result('inci')}</div></section>`;
 view.find=()=>h`<section class="skFind">
    <div class="skIntro"><h2>手邊的瓶瓶罐罐</h2><p>用條碼、原文品名或品牌找產品。類別和社群資料可能有誤，請核對手邊包裝。</p>
      ${row(btn('skScan','掃條碼','sm','scan'),btn('skRead','讀標示','s sm','paper'),btn('skProduct','自行登記','s sm','plus'))}</div>
    <div class="skBar">
      ${input('term','品名、品牌或條碼',state.term,'search',{ph:'例如　CeraVe',input:'skSearch:term',maxlength:140})}
      ${select('kind','包裝分類',[['','全部類別'],...L.P.kinds],state.kind,'skSearch:kind')}
      ${input('ingredient','成分原文包含',state.ingredient,'search',{ph:'例如　甘油',input:'skSearch:ingredient',maxlength:520})}
      <div>${check('has','附成分文字',state.has,'1','skSearch:has')}${btn('skClear:find','重設','g sm','undo')}</div>
    </div>
    <p class="hmCaption">成分按文字片段搜尋。看不見某項標示時，請直接核對包裝，無法用這份清單排除過敏原。</p>
    ${caption(true)}<div id="skResult">${result('find')}</div></section>`;
 const data=i=>L.catalog()[+i];
 const seed=x=>({n:x.n,brand:x.brand,spec:x.spec,barcode:x.barcode,kind:x.kind,inci:x.inci,design:designOf(x.kind),src:'obf'});
 ACTS.skCandidate=i=>{
    const x=data(i);if(!x)return;
    Sheet.open({title:'核對產品資料',body:()=>h`
      <article class="skRead">${pack(x,true)}
       <dl>${line('商品條碼',x.barcode)}${line('資料更新',x.modified)}${line('包裝規格',x.spec)}${line('類別推測',x.kind)}</dl>
       ${x.inci?h`<p class="skPara">${x.inci}</p>${btn('skCheckLabel:'+i,'逐項看成分','sm s','book')}`:quiet('資料集沒有附上成分文字，入櫃時可自行補上。','paper')}
       ${quiet('請對照實品的品牌、版本與條碼。入櫃前可以修改。')}
       ${caption(true)}
       ${link(L.obf+'/product/'+x.barcode,'在 Open Beauty Facts 核對')}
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
      ${candidates.length?h`${quiet('請核對品牌、名稱、包裝與成分。相符結果只作為新增草稿。')}${candidates.map(pack)}${caption(true)}`:
        quiet('查不到相符的產品。可手動登記，或換一個關鍵字找找。')}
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
