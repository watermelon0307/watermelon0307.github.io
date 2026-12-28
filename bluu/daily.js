'use strict';
/* BLUU everyday care. Schedules are local, user-edited checklists. Time
   passing, opening a scene and finishing a timer never create a journal. */
(()=>{
 const D=window.BluuDaily={},C=BluuCare,K=BluuKit,H=BluuHome,T=BluuTravel,U=BluuHomeUI;
 const {row,tag,quiet,empty,form}=K;
 const {text,fmt}=H;
 const pg={},state={part:'',q:'',month:'',slot:'',reveal:16,archived:false,mode:'adult',arch:'upper',selected:'',filter:'',position:'',zoom:1};
 const sections=[['','今日','sun'],['oral','口腔','spark'],['eyes','用眼','eye'],['wash','洗浴','drop'],['linen','居家','hmBox'],['plan','清單','check'],['calendar','日曆','cal']];
 const tools={oral:'口腔照護',eyes:'用眼紀錄',wash:'洗浴與頭皮',linen:'居家清潔',life:'我的習慣'};
 const stock={oral:['口腔'],eyes:['眼睛'],wash:['洗浴','頭髮','生理用品','護膚'],linen:['清潔','居家紙品'],life:[]};
 const rows=[
   ['brush','oral','刷牙','brush','早晚與其他時段'],['floss','oral','牙線','floss','日常清潔'],['change','oral','牙刷更換','paste','更換日期與用品'],['sore','oral','牙齒不適','hf_tooth','牙位與感受'],['braces','oral','矯正','hf_board','回診與醫囑'],['dental','oral','洗牙','hf_mirror','門診與後續日期'],['clinic','oral','牙科病歷','hf_file','醫師說明和附件'],
   ['screen','eyes','螢幕時間','tablet','裝置和使用時間'],['look','eyes','用眼休息','hf_look','休息計時'],['tired','eyes','疲勞','hm_glasses','當時情境'],['dry','eyes','乾澀','hf_report','時間與感受'],['lens','eyes','隱形眼鏡','hf_lens','依原廠期限記錄'],['glasses','eyes','眼鏡保養','glasses','清潔、更換或維修'],['test','eyes','驗光','hf_tubes','保存原單數值'],['vision','eyes','視力檢查','hf_report','檢查日與附件'],['oph','eyes','眼科回診','hf_clinic','院所與後續日期'],
   ['bath','wash','洗澡','hf_bath','時間和使用用品'],['hair','wash','洗髮','wash','洗髮精或護髮品'],['scalp','wash','頭皮日誌','comb','乾癢與感受'],['body','wash','身體照護','lotion','感受與照護步驟'],['hand','wash','洗手','soap','用品與情境'],['personal','wash','個人清潔','cotton','自訂備註'],
   ['towel','linen','毛巾清洗','towel','清洗與晾曬'],['newTowel','linen','毛巾替換','refill','替換日期'],['sheet','linen','床單清洗','hf_laundry','清潔與換洗'],['pillow','linen','枕套清洗','pillow','清潔與換洗'],['blanket','linen','被套清洗','sponge','自訂清潔時間'],['air','linen','通風','plant','房間和時間'],['care','linen','用品清潔','spray','物品與清潔方式'],
   ['am','life','晨間','clock','自訂清單'],['pm','life','睡前','bear','自訂清單'],['break','life','久坐休息','hf_bud','自由活動'],['outside','life','戶外','sneaker','戶外活動時間'],['focus','life','專注','book','學習或工作時間'],['clean','life','清潔','soap','自訂清潔項目'],['custom','life','自訂','pen','自己命名']
 ];
 const data=Object.fromEntries(rows.map(([id,page,n,pic,note])=>[id,{id,page,n,pic,note,k:['oral','eyes'].includes(page)?page:'habit'}]));
 const items=Object.values(data);
 const kinds=['oral','eyes','habit'];
 const route=k=>'go:routine'+(k?':'+k:'');
 const when=x=>text(x.d,x.t);
 const available=k=>!Health.hidden(k)&&!Vault.locked(k);
 const edited=x=>data[x.dailyTool]||items.find(z=>z.n===x.tag&&z.k===x.kind);
 const day=(d,k)=>d?Health.records(k,d):Health.records(k);
 const record=(page='',d='')=>{
    const k=page==='oral'||page==='eyes'?page:page?'habit':'';
    const a=(k?[k]:kinds).filter(available).flatMap(t=>day(d,t));
    return a.filter(x=>!page||!edited(x)&&['life','eyes','oral'].includes(page)||edited(x)?.page===page).sort((a,b)=>(b.d+b.t).localeCompare(a.d+a.t))
 };
 const products=page=>H.all('stock').filter(x=>!x.closed&&(!page||!stock[page]?.length||stock[page].includes(x.cat)));
 const validPlan=(id,x)=>!!x&&id===x.id&&Object.hasOwn(data,x.tool)&&T.validId(x.id)&&T.date(x.start)&&(!x.end||T.date(x.end)&&x.end>=x.start)&&
   typeof x.n==='string'&&!!x.n.trim()&&x.n.length<=72&&['one','daily','days','interval'].includes(x.mode)&&
   Array.isArray(x.week)&&x.week.every(n=>Number.isInteger(n)&&n>=0&&n<=6)&&Array.isArray(x.rest)&&x.rest.every(d=>T.date(d))&&
   (!x.alert||typeof x.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))&&
   (x.mode!=='interval'||Number.isInteger(x.every)&&x.every>=1&&x.every<=3650)&&
   ['晨間','白天','夜晚','睡前','其他'].includes(x.slot)&&(!x.stock||T.validId(x.stock))&&Number.isFinite(x.order);
 const plans=()=>DB.all('dailyPlan').filter(x=>validPlan(x.id,x)).sort((a,b)=>+a.order- +b.order||a.id.localeCompare(b.id));
 const find=id=>plans().find(x=>x.id===id);
 const due=(x,d=today(),includeRest=false)=>{
    if(!x||x.paused||x.archived||d<x.start||x.end&&d>x.end||!includeRest&&x.rest.includes(d))return false;
    if(x.mode==='one')return d===x.start;
    if(x.mode==='days')return x.week.includes(new Date(d+'T12:00:00').getDay());
    if(x.mode==='interval')return T.diff(x.start,d)%x.every===0;
    return true
 };
 const clock=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
 const art=x=>{
    const pic=typeof x==='string'?x:x?.pic||'pen';
    return img(/^(hf_|hm_|dy_|s_|e_)/.test(pic)?pic:'hm_'+pic)
 };
 const done=(msg,tab='')=>{
    Sheet.closeAll(true);
    if(tab!==''&&UI.tab==='routine'&&UI.sub!==tab)UI.go('routine',tab);else UI.render();
    if(msg)toast(msg)
 };
 const open=x=>'log2:'+x.kind+':'+x.id;
 const header=(n,eng,act)=>h`<header class="dcTop">${icoBtn('go:health','left','健康中心')}<div><small>${eng}</small><h1>${n}</h1></div>
    ${UI.sub?'':BluuView.curtain()}${icoBtn(route('calendar'),'cal','照護日曆')}${act||icoBtn('dcNew','plus','新增照護紀錄')}</header>`;
 const card=(act,pic,n,detail,cls='')=>h`<button class="dcCard ${cls}" data-a="${act}">${art(pic)}<span><b>${n}</b><small>${detail}</small></span>${ic('right')}</button>`;
 const grid=a=>h`<div class="dcGrid">${a.map(x=>card('dcRecord:'+x.id,x,x.n,x.note))}</div>`;
 const history=(a,title='最近紀錄',max=4)=>h`${head2(title,route('calendar'),'全部紀錄')}${a.length?h`<section class="dcList">${a.slice(0,max).map(x=>card(open(x),edited(x),text(x.tag,x.value&&x.value!==x.tag?x.value:''),text(when(x),x.where,x.product,x.span)))}</section>`:
      quiet('還沒有紀錄，點上方項目新增','paper')}`;
 const supplies=k=>{
   const entries=products(k);
   return h`${head2('搭配的用品','go:storage:stock','生活用品櫃')}
      ${entries.length?h`<div class="dcList">${entries.slice(0,4).map(x=>U.entry('stock',x))}</div>`:
      card('dcBuy:'+k,k==='oral'?'paste':k==='eyes'?'contacts':k==='wash'?'pump':'detergent','登記一件用品','開封、效期和替換日期')}
      ${entries.length?row(btn('dcBuy:'+k,'登記新用品','s sm','plus'),btn('go:storage:shopping','回購清單','s sm','hmBox')):''}`
 };
 ACTS.dcBuy=k=>{
    ACTS.hmNew('stock');
    const cat=$('#modal select[name=cat]');
    if(cat&&stock[k]?.length)cat.value=stock[k][0]
 };
 ACTS.dcPage=k=>UI.go('routine',sections.some(x=>x[0]===k)?k:'');
 const choices=q=>{
    const list=items.filter(x=>!Health.hidden(x.k)&&H.matches(q,x.n,x.note,tools[x.page]));
    return list.length?h`<div class="dcPage">${Object.entries(tools).map(([k,n])=>{
       const a=list.filter(x=>x.page===k);
       return a.length?h`<h3>${n}</h3>${grid(a)}`:''
    })}</div>`:quiet(q?'沒有符合的紀錄類別':'請在設定開啟照護工具','search')
 };
 ACTS.dcNew=()=>{
    const o={title:'記下日常照護',dcTool:true,protected:true,q:'',body:()=>h`
      <form class="apFind dcFind" data-s="dcFirst">
        ${ic('search')}<input type="search" placeholder="搜尋刷牙、洗髮、床單⋯" value="${o.q}" data-i="dcFind" maxlength="36" enterkeyhint="search" aria-label="搜尋照護項目">
      </form><div id="dcSearchResults">${choices(o.q)}</div>`};
    Sheet.open(o)
 };
 ACTS.dcFind=v=>{
    const o=Sheet.top(),b=$('#dcSearchResults');if(!b||!o?.dcTool)return;
    o.q=v;b.innerHTML=val(choices(v));$('#modal .body').scrollTop=0
 };
 ACTS.dcFirst=()=>{
    const a=$$('#dcSearchResults .dcCard');
    if(a.length===1)a[0].click();else a[0]?.focus()
 };
 for(const [k,n]of sections)PAGES[k?'routine-'+k:'routine']=()=>{
   C.keepSelected('.dcPage .hmTabs');
   const kind=k==='eyes'||k==='oral'?k:k==='wash'||k==='linen'?'habit':'';
   const locked=kind&&Vault.locked(kind);
   const title=k?tools[k]||'照護'+n:'日常照護';
   const tool=kind&&!locked?icoBtn('dcLock:'+kind,'lock','日誌隱私'):null;
   return h`<section class="dcPage">
      ${header(title,'DAILY CARE',tool)}
      ${k?U.tabs(sections,k,'dcPage'):''}
      ${locked?h`<div class="dcLocked">${img('hf_shield')}<h2>${JOURNALS[kind][0]}已上鎖</h2>${C.gate(kind)}</div>`:
        kind&&Health.hidden(kind)?jump('modules','tune','這個工具已隱藏','在健康工具中調整顯示'):pg[k]()}
    </section>`
 };
 ACTS.dcLock=k=>{if(kinds.includes(k))Sheet.open({title:'日誌與隱私',protected:true,body:()=>h`${C.gate(k)}${quiet('密碼只保護日誌與附件，提醒請用別名')}`})};
 Object.assign(D,{validPlan,state,data,items,rows,kinds,sections,pg,tools,stock,products,available,edited,record,plans,find,due,art,done,grid,card,history,header,when,route,supplies,open,clock})
})();
