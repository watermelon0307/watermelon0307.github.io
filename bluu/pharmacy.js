'use strict';
// 藥品資料、庫存盤點、提醒與實際服用為四件獨立的事。
const Pharmacy={
 // A delivered notification may update "shown" without changing the plan.
 samePlan(a,b){
   return a===b||!!a&&!!b&&['id','kind','name','drug','date','time','created'].every(k=>a[k]===b[k])&&String(a.week||[])===String(b.week||[])
 },
 list:()=>DB.all('drug').sort((a,b)=>(a.exp||'9999').localeCompare(b.exp||'9999')||a.name.localeCompare(b.name,'zh-Hant')),
 notices(item){
   const days=lefts(item.exp),notes=[];
   if(days!==null&&days<=item.notice)notes.push(days<0?'已過標示效期':days===0?'今天到期':'距標示效期 '+days+' 天');
   if(item.stock!==''&&item.low!==''&&+item.stock<=+item.low)notes.push('庫存到達提醒值');
   return notes
 },
 alerts(){return this.list().filter(x=>this.notices(x).length)},
 alertRow(){
   const n=this.alerts().length;
   return n&&!Health.hidden('med')?jump('go:health:pharmacy','pill',n+' 項庫存或效期提醒','開啟藥品庫核對'):''
 },
 groups(){
   const groups=new Map();
   for(const r of Health.due().filter(r=>r.kind==='med')){
     if(!groups.has(r.time))groups.set(r.time,[]);
     groups.get(r.time).push(r)
   }
   return [...groups].map(([time,items])=>h`<div class="doseGroup">
     ${items.length>1?h`<div class="rowHead"><b>${time}</b>${btn('medBatch:'+time.replace(':',''),'同時段核對','s sm')}</div>`:''}
     ${items.map(r=>jump('doneReminder:'+r.id,'pill',(items.length===1?r.time+' · ':'')+r.name,'打開確認'))}
   </div>`)
 },
 state(){
    if(this.ui?.visit!==UI.visit)this.ui={visit:UI.visit,masked:BluuSpace.privateView(),reveal:false,tab:0,q:'',tag:'',limit:24};
    const s=this.ui,hidden=BluuSpace.privateView();
    if(s.masked!==hidden){s.masked=hidden;s.reveal=false;s.q=''}
    return s
 },
 heading(shelf=false){
    const prev=shelf?'go:health:med':'go:health';
    return h`<header class="vwToolHeading">
      ${icoBtn(prev,'left',shelf?'回到用藥':'回到健康中心','vwBack')}
      ${title2(shelf?'MEDICINE':'CARE',shelf?'我的藥品庫':'用藥',h`<div class="spaceBtns">
         ${BluuSpace.privateView()?icoBtn('pmPeek','eye',this.state().reveal?'隱藏內容':'顯示內容'):''}
         ${shelf?icoBtn('medItem','plus','新增藥品','vwWrite'):icoBtn('remindNew:med','bell','新增用藥安排')}
      </div>`)}
    </header>`
 },
 shield(shelf=false){
    const s=this.state();
    if(!s.masked||s.reveal)return '';
    return h`<section class="pmPage">${this.heading(shelf)}<div class="pmHide">${ic('lock')}<h2>已隱藏用藥資料</h2>${btn('pmPeek','暫時顯示','sm','eye')}</div></section>`
 },
 page(){
   const locked=this.shield();if(locked)return locked;
   const s=this.state(),d=today(),all=Health.records('med'),rows=Health.records('med',d);
   const plans=DB.all('remind').filter(r=>r.kind==='med'),assigned=plans.filter(x=>Health.scheduled(x,d));
   const scheduled=new Set(assigned.map(x=>x.id));
   const checked=new Set(rows.filter(x=>scheduled.has(x.ref)&&['已服用','未服用'].includes(x.tag)).map(x=>x.ref));
   const pending=assigned.length-checked.size,drugs=this.list(),needs=drugs.filter(x=>this.notices(x).length).length;
   const button=(act,id,n,detail)=>h`<button data-a="${act}">${img(id)}<span>${n}<small>${detail}</small></span>${ic('right')}</button>`;
   const jumpPlan=btn('remindNew:med',plans.length?'新增安排':'建立用藥安排','sm','plus');
   return h`<section class="pmPage">${this.heading()}
    <div class="dySplit">
      <aside><div class="pmBanner">
       <div><small>${d.slice(5).replace('-',' / ')} · 今日用藥</small>
       <h2>${pending?pending+' 項待核對':assigned.length?'今天已核對完畢':'今天無安排'}</h2>
       ${assigned.length?h`<p>已核對 ${checked.size} / ${assigned.length} 項</p>`:''}${jumpPlan}</div>
       ${img('hf_bottle')}
      </div>
      <div class="pmTools">
       ${button('go:health:pharmacy','hf_kit','藥品庫',needs?needs+' 項需核對':drugs.length?drugs.length+' 筆登記':'庫存與效期')}
       ${button('statKind:med','dy_folders','用藥報告','選取日期')}
      </div></aside>
      <div class="pmRecords">
       <div class="segments" role="group" aria-label="用藥工具" style="--sel:${s.tab};--count:3">
         ${['今天','七日藥板','紀錄'].map((n,i)=>h`<button data-a="pmPage:${i}" aria-pressed="${s.tab===i}">${n}</button>`)}
       </div>
       ${s.tab===0?h`${head2('今日安排','reminders','管理排程')}
         ${pending?this.groups():h`<p class="pmEmpty">${ic('cal')}${assigned.length?'可在下方查看核對結果':plans.length?'今天沒有排定的提醒':'依藥袋或醫囑設定提醒'}</p>`}
         ${btn('log2:med','新增用藥紀錄','wide','plus')}
         ${rows.length?h`${head2('今天的紀錄','pmPage:2','全部紀錄')}${Health.list(rows.slice(0,6))}`:''}
       `:s.tab===1?h`${head2('每週紀錄','reminders','管理排程')}${CareViews.box(all)}`:h`
         ${head2('用藥紀錄','careCal:med','日曆與補登')}
         ${btn('log2:med','新增紀錄','wide','plus')}
         ${all.length?this.search('搜尋藥名或紀錄'):''}
         <div id="pmMatches">${this.results()}</div>
       `}
       <p class="note pmNote">${ic('info')}請依醫囑用藥，服用後才確認</p>
      </div>
    </div>
   </section>`
 },
 search(label){
    return h`<label class="apFind">${ic('search')}<input type="search" aria-label="${label}" autocomplete="off" placeholder="${label}" data-i="pmFind" value="${this.state().q}"></label>`
 },
 results(){
    const s=this.state(),shelf=UI.sub==='pharmacy',terms=BluuFind.terms(s.q);
    const more=n=>n>s.limit?btn('pmMore','更多 · '+(n-s.limit),'s sm wide','down'):'';
    if(!shelf){
       const rows=Health.records('med').filter(x=>!terms.length||BluuFind.match({title:x.value,detail:[x.d,x.t,x.tag,x.note,x.reaction,x.place].join(' ')},terms));
       return h`${rows.length?Health.list(rows.slice(0,s.limit)):h`<p class="agNone">${s.q?'沒有相符紀錄':'還沒有用藥紀錄'}</p>`}${more(rows.length)}`
    }
    const links=new Map();
    for(const r of DB.all('remind'))if(r.kind==='med'&&r.drug)links.set(r.drug,(links.get(r.drug)||0)+1);
    const list=this.list().filter(x=>!s.tag||(s.tag==='alerts'?this.notices(x).length:s.tag==='open'?x.open:links.has(x.id)))
      .filter(x=>!terms.length||BluuFind.match({title:x.name,detail:[x.place,x.permit,x.barcode,x.form,x.exp,x.pkg].join(' ')},terms));
    return h`<div class="pmGrid">${list.slice(0,s.limit).map(r=>this.drugRow(r,links.get(r.id)||0))}</div>
      ${list.length?more(list.length):h`<p class="agNone">找不到相符藥品</p>`}`
 },
 drugRow(r,linked){
    const notes=this.notices(r);
    return h`<article class="drugRow">
     <button data-a="medItem:${r.id}" class="drugLabel"><b>${r.name}</b>${ic('edit')}</button>
     <p>${r.stock!==''?'現有 '+r.stock+' '+r.unit:'未填庫存'}${r.exp?'　效期 '+r.exp:''}</p>
     ${r.permit||r.form||r.pkg?h`<p class="note">${[r.permit,r.form,r.pkg].filter(Boolean).join(' · ')}</p>`:''}
     ${r.open?h`<p class="note">開封 ${r.open}</p>`:''}
     ${r.place?h`<p class="note">${r.place}</p>`:''}
     ${notes.length?h`<strong>${notes.join(' · ')}</strong>`:''}
     <div class="chips">${chip('medCount:'+r.id,'盤點庫存')}${chip('remindNew:med::'+r.id,'新增提醒')}
     ${linked?chip('medSchedules:'+r.id,linked+' 個安排'):''}</div>
    </article>`
 },
 validate(v){
   return typeof v?.name==='string'&&v.name.trim()&&typeof v.unit==='string'&&typeof v.exp==='string'&&(!v.exp||/^\d{4}-\d\d-\d\d$/.test(v.exp))&&[v.stock,v.low,v.notice].every(n=>n===''||Number.isFinite(Number(n))&&+n>=0)
 },
 set(id,state){
   const old=DB.get('drug',id),entries=[['drug/'+id,{...state,id}]];
   if(state.stock!==''&&(state.stock!==old?.stock||state.unit!==old?.unit)){
     const key=uid('count');
     entries.push(['inventory/'+key,{id:key,drug:id,d:today(),t:nowHM(),stock:state.stock,unit:state.unit}])
   }
   if(!Vault.commit(entries))return toast('無法儲存，請檢查可用空間');
   Sheet.closeAll();UI.render();savedMark()
 }
};
PAGES['health-pharmacy']=()=>{
 const hidden=Pharmacy.shield(true);if(hidden)return hidden;
 const list=Pharmacy.list(),alerts=list.filter(x=>Pharmacy.notices(x).length),s=Pharmacy.state();
 return h`<section class="pmPage pmCabinet">${Pharmacy.heading(true)}
    <div class="pmBanner">
     <div><small>庫存與效期</small><h2>${list.length?list.length+' 項登記':'登記手上的藥品'}</h2>
     <p>${alerts.length?alerts.length+' 項需核對':'請按藥袋標示填寫'}</p>
     ${btn('medItem','登記藥品','sm','plus')}</div>${img('hf_kit')}
    </div>
    ${window.BluuHealthIndex?.shelf?.()||''}
    ${list.length?h`${Pharmacy.search('找藥名、存放處或條碼')}
       <div class="chips">${[['','全部'],['alerts','需核對'],['open','已開封'],['linked','有排程']].map(([tag,label])=>chip('pmTag:'+tag,label,s.tag===tag))}</div>
       <div id="pmMatches">${Pharmacy.results()}</div>`:''}
    <p class="note pmNote">${ic('info')}服藥紀錄不會扣除庫存</p>
    ${jump('reminders','bell','生活提醒與排程')}</section>`
};
ACTS.pmPage=i=>{
   if(!['0','1','2'].includes(i))return;
   Object.assign(Pharmacy.state(),{tab:+i,limit:24,q:''});UI.render()
};
ACTS.pmTag=tag=>{
   if(!['','alerts','open','linked'].includes(tag))return;
   Object.assign(Pharmacy.state(),{tag,limit:24});UI.render()
};
ACTS.pmFind=v=>{
   const root=$('#pmMatches');if(!root)return;
   Object.assign(Pharmacy.state(),{q:v,limit:24});root.innerHTML=val(Pharmacy.results())
};
ACTS.pmMore=()=>{
   const root=$('#pmMatches');if(!root)return;
   const first=root.querySelectorAll('article,.timeline2 button').length;
   Pharmacy.state().limit+=24;root.innerHTML=val(Pharmacy.results());
   root.querySelectorAll('.drugLabel,.timeline2 button')[first]?.focus({preventScroll:true})
};
ACTS.pmPeek=()=>{
   const s=Pharmacy.state();s.reveal=!s.reveal;s.q='';s.tab=0;UI.render()
};
function maskPharmacy(){
 if(!Pharmacy.ui?.reveal&&!BluuSpace.privateView())return;
 Pharmacy.ui=null;
 CareViews.blisters=[];CareViews.medId='';CareViews.medWeek='';
 if(BluuSpace.privateView()&&UI.tab==='health'&&['med','pharmacy'].includes(UI.sub))UI.render()
}
addEventListener('bluu:covered',maskPharmacy);
addEventListener('pagehide',()=>{Pharmacy.ui=null});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&Pharmacy.ui?.reveal)maskPharmacy()
});
ACTS.medSchedules=id=>{
 const r=DB.get('drug',id);if(!r)return;
 Sheet.open({title:r.name,body:()=>h`${DB.all('remind').filter(x=>x.drug===id).map(x=>jump('remindNew:med:'+x.id,'edit',x.time+' · '+x.name,x.date||(x.week?.length?'每週'+x.week.map(i=>WD[i]).join('、'):'每天')))}`,foot:()=>btn('remindNew:med::'+id,'新增提醒','wide','plus')})
};
ACTS.medItem=(id,initial={})=>{
 if(typeof id!=='string')id='';
 const item=DB.get('drug',id)||(!id&&initial?.constructor===Object?initial:{}),linked=!!id&&DB.all('remind').some(r=>r.drug===id);
 if(id&&!item.id)return toast('這筆藥品已移除。');
 let draft,sc=0;
 Sheet.open({original:id?item:null,protected:true,capture(){draft=$('#drugForm');sc=$('#modal .body')?.scrollTop||0},
    after(){if(draft){$('#drugForm')?.replaceWith(draft);draft=null;const el=$('#modal .body');if(el)el.scrollTop=sc}},
    title:id?'核對藥品':'登記藥品',body:()=>h`<form id="drugForm" data-s="medPut:${id}">
  ${field2('name','藥袋上的完整名稱',item.name||'','text','required maxlength="80"'+(linked?' readonly':''))}
  ${linked?h`<p class="note">此名稱已有排程，如需換藥請另外登記。</p>`:''}
  <div class="g2">${field2('stock','盤點數量',item.stock??'','number','min="0" step="any"') }
  <label class="fld"><span>計數單位</span><select class="in" name="unit">${opts(['顆','包','片','瓶','袋','盒','支','罐','mL','其他'],item.unit||'顆')}</select></label></div>
  ${field2('low','低庫存提醒值（選填）',item.low??'','number','min="0" step="any"')}
  <div class="g2">${field2('exp','標示效期',item.exp||'','date')}
  <label class="fld"><span>效期提醒</span><select name="notice" class="in">${[0,3,7,14,30,60].map(n=>h`<option value="${n}" ${n===Number(item.notice??7)?new Raw('selected'):''}>${n?'提前 '+n+' 天':'當天'}</option>`)}</select></label></div>
  ${window.BluuHealthIndex?.drugFields?.(item,linked)||''}
  ${field2('place','保存位置',item.place||'','text','maxlength="96"')}
  ${field2('barcode','包裝條碼（選填）',item.barcode||'','text','maxlength="80" autocomplete="off"')}
  ${window.BluuHealthIndex?h`<button type="button" class="chip barcodeLabel" data-a="hfScanDrug">${ic('scan')}掃描條碼</button>`:window.BarcodeDetector?h`<label class="chip barcodeLabel">${ic('photo')} 讀取條碼照片<input type="file" accept="image/*" capture="environment" class="sr" data-c="readCode:drugForm"></label><p class="note">本機只讀取號碼，請自行核對包裝。</p>`:''}
  <label class="fld"><span>藥袋說明或醫囑備註</span><textarea class="in" name="note" maxlength="2000">${item.note||''}</textarea></label>
  <p class="note">藥品庫與提醒未加密，請核對包裝</p></form>`,foot:()=>h`${id?btn('medRemove:'+id,'刪除','s'):''}${btn('sub:drugForm','確認儲存','','check')}`})
};
ACTS.readCode=async(files,target)=>{
 const f=document.getElementById(target);if(!files?.[0]||!f)return;
 let bm;
 try{
   bm=await createImageBitmap(files[0]);
   const codes=await new BarcodeDetector().detect(bm);
   const found=codes.map(x=>x.rawValue).find(x=>/^\d{6,24}$/.test(x));
   if(!f.isConnected)return;
   if(!found)return toast('沒有找到商品條碼，請手動輸入');
   f.elements.barcode.value=found;toast('已讀到號碼，請與包裝核對')
 }catch{toast('無法辨識條碼，請手動輸入')}
 finally{bm?.close()}
};
ACTS.medPut=(v,id)=>{
 v.name=v.name.trim();
 if(id&&(!DB.get('drug',id)||DB.get('drug',id)!==Sheet.top()?.original))return toast('藥品資料已變更，請重新開啟');
 if(v.open&&(!BluuTravel.date(v.open)||v.open>today()))return toast('請核對實際開封日期。');
 if(!Pharmacy.validate(v))return toast('請核對藥品名稱、數量與效期');
 if(id&&DB.all('remind').some(r=>r.drug===id)&&['name','permit','form','pkg'].some(k=>{const before=DB.get('drug',id)?.[k];return before&&v[k]!==before}))return toast('此名稱已有排程，請另行登記');
 Pharmacy.set(id||uid('drug'),v)
};
ACTS.medRemove=id=>{
 const src=DB.get('drug',id);
 if(!src||src!==Sheet.top()?.original)return toast('藥品資料已變更，請重新開啟');
 const plans=DB.all('remind').filter(r=>r.drug===id);
 if(plans.length){ACTS.medSchedules(id);toast('尚有連結的提醒，請先移除這些安排');return}
 ask2('移除藥品和盤點紀錄？','過去的服藥紀錄會保留。','移除',()=>{
  if(src!==DB.get('drug',id)||DB.all('remind').some(r=>r.drug===id))return toast('請先核對目前的安排');
  const events=DB.all('inventory').filter(r=>r.drug===id).map(r=>['inventory/'+r.id,null]);
  if(!Vault.commit([['drug/'+id,null],...events]))return toast('無法移除，請檢查可用空間');
  Sheet.closeAll();UI.render()
 })
};
ACTS.medCount=id=>{
 const r=DB.get('drug',id);if(!r)return;
 Sheet.open({title:r.name,original:r,body:()=>h`<form id="stockForm" data-s="medRestock:${id}">
 ${field2('stock','目前實際存量（'+r.unit+'）',r.stock,'number','required min="0" step="any"')}
 <p class="note">只更新庫存，不會建立服藥紀錄。</p></form>
 ${head2('盤點紀錄')}${DB.all('inventory').filter(x=>x.drug===id).sort((a,b)=>DB.m['inventory/'+b.id].t-DB.m['inventory/'+a.id].t).map(x=>h`<div class="rowHead"><span>${x.d}　${x.t}</span><b>${x.stock} ${x.unit}</b></div>`)}`,foot:()=>btn('sub:stockForm','更新庫存','wide')})
};
ACTS.medRestock=(v,id)=>{
 const r=DB.get('drug',id);if(!r||!v.stock.trim()||!Number.isFinite(+v.stock)||+v.stock<0)return;
 if(Sheet.top()?.original!==r)return toast('庫存已有變更，請重新開啟');
 Pharmacy.set(id,{...r,stock:v.stock})
};
ACTS.medBatch=slot=>{
 const time=slot.slice(0,2)+':'+slot.slice(2),d=today();
 const rows=Health.due(d).filter(r=>r.time===time&&r.kind==='med');
 if(!rows.length)return toast('沒有待核對的安排');
 const selected=new Set(),ctx={rows,d,time};
 Sheet.open({title:time+' · 一起核對',batch:ctx,body:()=>h`<form id="batchForm" data-s="medBatchReview">
 <p>僅勾選今天已經實際服用的項目。</p>
 ${rows.map(r=>h`<label class="pickDose"><input type="checkbox" name="${r.id}" ${selected.has(r.id)?new Raw('checked'):''}><span>${r.name}</span></label>`)}
 ${field2('actual','實際服用時間',ctx.actual||nowHM(),'time','required')}
 <p class="note">只勾同時服用的藥，其餘保留提醒</p>
 </form>`,capture:()=>{
  const form=$('#batchForm');if(!form)return;
  ctx.actual=form.elements.actual.value;selected.clear();for(const r of rows)if(form.elements.namedItem(r.id)?.checked)selected.add(r.id)
 },foot:()=>btn('sub:batchForm','下一步，核對名稱','wide')})
};
ACTS.medBatchReview=v=>{
 const ctx=Sheet.top()?.batch;if(!ctx)return;
 const {d,rows,time}=ctx,items=rows.filter(r=>v[r.id]==='on');
 if(!items.length)return toast('請勾選已實際服用的項目');
 if(d!==today()||!BluuTravel.time(v.actual)||v.actual>nowHM())return toast('請確認日期與實際服用時間');
 ask2('確認已實際服用這 '+items.length+' 項？',d+' '+v.actual+'　'+items.map(r=>r.name).join('、'),'我已服用',()=>{
   if(Sheet.top()?.batch!==ctx)return;
   const due=Health.due(d);
   if(d!==today()||v.actual>nowHM()||!items.every(r=>due.some(c=>Pharmacy.samePlan(c,r)&&c.time===time&&c.kind==='med')))return toast('提醒狀態有變，請關閉後重新核對');
   const changes=items.map((r,i)=>{
     const id=uid('j')+i;
     return ['care/'+id,{id,kind:'med',tag:'已服用',value:r.name,d,t:v.actual,ref:r.id,minutes:0,note:''}]
   });
   if(!Vault.commit(changes))return toast('無法儲存，沒有建立任何紀錄');
   Sheet.closeAll();UI.render();savedMark()
 },'返回核對')
};
