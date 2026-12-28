'use strict';
// One date strip for the planner and the household menu. A draft never
// updates a meal, shopping list or health record before the chosen action.
(()=>{
 const wk=()=>Pn.w||monday();
 const weekOf=start=>Array.from({length:7},(_,i)=>addDay(start,i));
 const dayFor=start=>Pn.day&&monday(Pn.day)===start?Pn.day:start===monday()?today():start;
 const dated=(start,end)=>mdOf(start)+' – '+mdOf(end);
 const filled=p=>SLOT.filter(([k])=>p?.[k]).length;
 const daySlots=(d,p={},compact=false)=>h`<section class="day ${d===today()?'t':''}" aria-label="${d}">
   ${compact?h`<h3><button data-a="pDay:${d}">週${wdOf(d)} <span class="num">${mdOf(d)}${d===today()?'・今天':''}</span></button></h3>`:''}
   ${SLOT.map(([k,n])=>h`<button class="slot" data-a="ps:${d}:${k}" data-slot="${d}:${k}">
     <i>${n}</i>${p[k]?img(mealImg(p[k].split('、')[0]),'','grab'):''}
     ${p[k]?h`<b>${p[k]}</b>${ic('right')}`:h`<span class="mpAdd">${ic('plus')}新增</span>`}
   </button>`)}
 </section>`;
 PAGES['kitchen-plan']=()=>{
  const start=wk(),days=weekOf(start),d=dayFor(start),all=Pn.view==='week',now=today();
  const rows=days.map(k=>DB.get('plan',k)||{}),demo=days.some(date=>DB.isDemo('plan',date));
  UI.after=bindDrag;
  return h`<div class="mp">
    <div class="mpTop">${back('bk:kitchen','小廚房')}
     <button class="mpView" data-a="pView" aria-pressed="${all}">${ic(all?'list':'cal')}${all?'看單日':'看整週'}</button>
    </div>
    <div class="mpHeading"><h1>${all?'一週餐單':'每日餐單'}</h1>
      ${start!==monday()||d!==now?h`<button data-a="pToday">回今天</button>`:''}
    </div>
    <div class="mpStrip">
     <div class="mpArrows">${icoBtn('pw:-7','left','上一週')}<b class="num">${start.slice(0,4)} · ${dated(start,days[6])}</b>${icoBtn('pw:7','right','下一週')}</div>
     <nav class="mpDates" aria-label="挑選日期">${days.map((date,i)=>h`<button data-a="pDay:${date}" aria-pressed="${d===date&&!all}" aria-label="${date}，已排 ${filled(rows[i])} 餐" class="${date===now?'mpNow':''}">
       <span>${date===now?'今':wdOf(date)}</span><b class="num">${Number(date.slice(-2))}</b>
       <i aria-hidden="true">${SLOT.map(([key])=>h`<em class="${rows[i][key]?'mpFull':''}"></em>`)}</i>
     </button>`)}</nav>
    </div>
    ${demo?h`<p class="mpTip">示範餐單</p>`:''}
    ${BluuKitchen.notice(start)}
    <div class="mpOptions">${btn('pgen','排整週','sm','spark')}${btn('p2shop2','整理採買','s sm','pantryBag')}</div>
    ${all?h`<p class="mpTip">拖曳圖片可對調餐次</p>`:''}
    <div class="days ${all?'mpWeek':'mpDay'}">${all?days.map((date,i)=>daySlots(date,rows[i],true)):daySlots(d,DB.get('plan',d)||{})}</div>
    <div class="mpUtilities">${btn('pimp','貼上餐單','s sm','paper')}${btn('pcopy','複製本週','s sm','copy')}${window.BluuTable?.board()||''}</div>
    ${window.BluuChizu?.hosted?h`<div class="czMini">${BluuChizu.action('menu')}<button class="czTiny" data-a="czReceive">從芝芝挑菜${ic('right')}</button></div>`:''}
  </div>`
 };
 function refresh(a){
  UI.render();
  if(a)document.querySelector('.mp [data-a="'+a+'"]')?.focus({preventScroll:true});
 }
 ACTS.pw=n=>{
  const start=wk();
  Pn.day=addDay(dayFor(start),+n);Pn.w=addDay(start,+n);
  refresh('pw:'+n)
 };
 ACTS.pDay=d=>{Pn.day=d;Pn.view='day';refresh('pDay:'+d)};
 ACTS.pToday=()=>{Pn.w=Pn.day=null;Pn.view='day';refresh('pDay:'+today())};
 ACTS.pView=()=>{Pn.view=Pn.view==='week'?'day':'week';refresh('pView')};
 ACTS.pNow=()=>{Pn.w=Pn.day=null;Pn.view='day';UI.go('kitchen','plan')};
 ACTS.pSuggest=()=>{ACTS.pNow();ACTS.pgen()};
 const fromDB=d=>DB.isDemo('plan',d)?null:DB.get('plan',d);
 const same=(records)=>Object.keys(records).every(d=>fromDB(d)===records[d]);
 const blockMessage='餐單有更新，請重新預覽';
 function apply(o,replace){
  if(wk()!==o.start||!same(o.before)||DB.outdated())return toast(blockMessage);
  if(!o.manual&&o.allergens!==JSON.stringify(DB.pref('allergy',[])))return toast('偏好已更新，請重新預覽');
  const changes=edits(o,replace);
  if(!changes.length)return toast('沒有需要更新的餐次');
  let previous={},saved={};
  for(const {d,patch} of changes){
   previous[d]=o.before[d];
   saved[d]={...previous[d],...patch,id:d};
   for(const k of Object.keys(patch))if(previous[d]?.[k]!==patch[k])delete saved[d]['portion_'+k]
  }
  if(!DB.commit(Object.entries(saved).map(([d,v])=>['plan/'+d,v]),{title:o.empty?'清空餐單':'安排本週餐單'}))return toast('未能儲存，請確認空間');
  if(!o.manual&&!o.empty)DB.setPref('mode',o.mode);
  Sheet.close();if(o.manual)Sheet.close();
  Pn.w=o.start;Pn.day=changes[0].d;Pn.view='day';
  UI.render();
  toast(o.empty?'已清空本週':'餐單已更新',['復原',()=>{
    if(!same(saved)||DB.outdated())return toast('餐單有更新，已保留變更');
    if(!DB.commit(Object.entries(previous).map(([d,v])=>['plan/'+d,v||null])))return toast('請確認儲存空間');
    UI.render()
  }]);
  if(!o.empty&&window.Stage)Stage.react('h_report','餐單排好了')
 }
 function edits(o,replace){
   const out=[];
   for(const d of o.days){
    const prior=o.before[d]||{},patch={};
    for(const [k]of SLOT){
     const next=o.draft[d]?.[k];
     if(!o.empty&&!next||!replace&&prior[k]||(prior[k]||'')===next)continue;
     patch[k]=next
    }
    if(Object.keys(patch).length)out.push({d,patch})
   }
   return out
 }
 function build(o,mode){
   o.mode=mode;o.empty=mode==='自訂餐單';o.replace=false;
   o.draft=buildPlan(mode,o.start);o.allergens=JSON.stringify(DB.pref('allergy',[]))
 }
 const countUpdates=changes=>changes.reduce((n,r)=>n+Object.keys(r.patch).length,0);
 function preview(o){
   const filledOnly=edits(o,false),all=edits(o,true),overwrite=all.length&&countUpdates(all)>countUpdates(filledOnly);
   const changes=o.replace||o.empty?all:filledOnly;
   return h`<div class="mpDraft">
    <b class="num">${dated(o.start,o.days[6])}</b>
    ${o.manual?'':h`<label class="fld"><span>規劃方式</span><select class="in" data-c="pMode">
      ${MODES.map(([v])=>h`<option value="${v}" ${v===o.mode?new Raw('selected'):''}>${v==='自訂餐單'?'清空本週':v}</option>`)}
     </select></label>${o.empty?'':h`<p class="mpTip">${MODES.find(([m])=>m===o.mode)?.[1]}</p>`}`}
    ${o.empty?h`<p>${all.length?'清空本週已安排的餐次？':'這週還沒安排餐點'}</p>`:h`
     ${overwrite?h`<div class="mpReplace">${chip('pReplace:0','只補空白',!o.replace)}${chip('pReplace:1','可替換原餐點',o.replace)}</div>`:''}
     ${o.replace&&overwrite?h`<p class="mpTip">確認後才會替換</p>`:''}
     ${!changes.length?h`<p>${overwrite?'這些餐次都排好了':'沒有要更新的餐次'}</p>`:h`
       <div class="mpSub"><b>預覽 · ${countUpdates(changes)} 餐</b>${o.manual?'':btn('pMore','換一組','s sm','spark')}</div>
       <p class="mpTip">餐前請再核對過敏原</p>
       ${changes.map(({d,patch},i)=>h`<details ${i===0?new Raw('open'):''}>
        <summary>週${wdOf(d)}　${mdOf(d)}<span>${Object.keys(patch).length} 餐</span></summary>
        ${SLOT.filter(([k])=>k in patch).map(([k,n])=>h`<div><span>${n}</span><b>${o.before[d]?.[k]?h`<del>${o.before[d][k]}</del>`:''}${patch[k]}</b></div>`)}
       </details>`)}
     `}
    `}
   </div>`
 }
 function show(draft,manual=false){
   const start=wk(),days=weekOf(start),before=Object.fromEntries(days.map(d=>[d,fromDB(d)]));
   const o={start,days,before,draft,manual,replace:false,empty:false,title:manual?'確認匯入':'安排一週',
     body:()=>preview(o),
     foot:()=>h`${btn('close','取消','s')}<button class="btn ${o.empty?'warn':''}" data-a="pApply" ${edits(o,o.empty||o.replace).length?'':new Raw('disabled')}>${o.empty?'清空本週':o.replace?'確認替換':'確認加入'}</button>`
   };
   if(!manual){const mode=DB.pref('mode','日常均衡');build(o,MODES.some(([k])=>k===mode)&&mode!=='自訂餐單'?mode:'日常均衡')}
   Sheet.open(o)
 }
 ACTS.pgen=()=>show(null);
 ACTS.pMode=m=>{if(!MODES.some(([k])=>k===m))return;build(Sheet.top(),m);Sheet.refresh();document.querySelector('[data-c="pMode"]')?.focus({preventScroll:true})};
 ACTS.pMore=()=>{const o=Sheet.top(),was=o.replace;build(o,o.mode);o.replace=was;Sheet.refresh()};
 ACTS.pReplace=v=>{Sheet.top().replace=v==='1';Sheet.refresh()};
 ACTS.pApply=()=>{
  const o=Sheet.top();if(!o.draft)return;
  if(o.empty||o.replace)ask2(o.empty?'清空本週？':'替換已排餐點？',o.empty?'將移除本週全部餐次':'將更新預覽中劃掉的餐次',o.empty?'清空':'替換',()=>apply(o,true));
  else apply(o,false)
 };
 ACTS.pPastePreview=draft=>show(draft,true);
})();
