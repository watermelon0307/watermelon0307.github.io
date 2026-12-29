'use strict';
Object.assign(IC,{
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 7 0 0 1 16 0"/>',
 pulse:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
 tune:'<path d="M4 7h5m4 0h7M4 17h9m4 0h3"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
 expand:'<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
 drop:'<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/>',
 pill:'<path d="M4 12a5.65 5.65 0 1 0 8 8l8-8a5.65 5.65 0 1 0-8-8Zm4-4 8 8"/>',
 bell:'<path d="M4 17h16l-2-4V9a6 6 0 1 0-12 0v4Zm6 3q2 2 4 0"/>',
 drag:'<path d="M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1" stroke-width="3"/>'
});
const head2=(name,act,more)=>h`<header class="rowHead"><h2>${name}</h2>${act?h`<button class="more" data-a="${act}">${more}${ic('right')}</button>`:''}</header>`;
const title2=(en,name,tools,art)=>h`<div class="rowHead heading"><div>${art?BluuDesk.badge(art):''}<small class="over">BLUU ${en}</small><h1>${name}</h1></div>${tools}</div>`;
const jump=(act,icon,name,note='')=>h`<button class="jump" data-a="${act}"><i>${ic(icon)}</i><span>${name}${note?h`<small>${note}</small>`:''}</span>${ic('right')}</button>`;
const lifeParts={walk:'今日散步',food:'健康廚房',table:'今日餐桌',health:'今日健康',remind:'生活提醒',travel:'旅行手帳'};
const Life={
 reduced:()=>DB.pref('reduce',false)||!!window.BluuBudget?.still||!!window.BluuSpace?.get('still')||matchMedia('(prefers-reduced-motion: reduce)').matches,
 photo:(r,hero=false)=>!r.own && foodPhotos.includes(r.id)?h`<img loading="${hero?'eager':'lazy'}" class="realFood" alt="${r.n}・料理示意" src="${bluuAsset('img/food/'+r.id+'.jpg')}">`:null,
 init(){
  this.motion();
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>this.motion());
  const oldTap=ACTS.mute;
  ACTS.mute=()=>{oldTap();this.scene();if(Sheet.st.length)Sheet.refresh()};
  addEventListener('click',e=>{
    const a=e.target.closest('button')?.dataset.a||'';
    if(a.startsWith('favr:')) requestAnimationFrame(()=>$(`[data-a="${a}"] svg`)?.classList.add('spring'));
  });
  addEventListener('visibilitychange',()=>{if(document.hidden)this.endSlide();else this.refreshDate()});
  addEventListener('bluu:covered',()=>this.endSlide());
  addEventListener('pagehide',()=>this.endSlide());
  this.day=today();setInterval(()=>this.refreshDate(),60000);
  Health.init();Night.init();
 },
 refreshDate(){if(this.day!==today()&&!Sheet.st.length&&!Player.on&&!Cook.on&&!Edit.on){this.day=today();UI.soft()}},
 endSlide(){
   this.stopPull?.();
   window.BluuView?.cancelLift();
   const slide=this.slide;
   if(!slide)return;
   this.slide=null;
   slide.cancel()
 },
 motion(){
   const reduced=this.reduced();
   if(reduced)this.endSlide();
   document.documentElement.classList.toggle('largeText',DB.pref('largeText',false));
   document.body.classList.toggle('reduce',reduced);
   Brain.reduce=reduced;
   Brain.calm=reduced||isRest()||!!window.BluuModes?.prefersCalm()
 },
 change(){ this.endSlide();window.BluuToys?.stopToss?.();document.body.classList.remove('vwZen');if(this.tray&&Stage.ok)W.zmT=this.oldZoom||1;window.BluuRooms?.leave();if(UI.tab!=='kitchen'||!['fridge','shelf'].includes(UI.sub))Fz.clear(); window.BluuGarden?.leave();window.BluuDrinks?.leave();window.BluuTide?.leave();window.BluuObservations?.leave();if(window.BluuCooking?.returnFrame && (UI.tab!=='kitchen'||!['food','theater','compare'].includes(UI.sub)))BluuCooking.returnFrame=null; window.BluuTouch?.clear();window.BluuShowcase?.leave();Album.leave();if(typeof Night!=='undefined')Night.leave(); this.tray=false; this.moving=true; },
 layout(stable=false){
   const b=document.body;
   if(b.dataset.sub!==UI.sub)b.dataset.sub=UI.sub;
   BluuSpace.apply();
   if(UI.tab==='home')this.bindRefresh();
   b.classList.toggle('compact',BluuSpace.get('mini')||BluuApps.hidden(2));
   b.classList.toggle('roomStill',UI.tab==='home'&&(DB.pref('stillWorld',false)||BluuBudget.poster()));
   if(UI.tab==='home'||UI.tab==='house'){
     const t=window.BluuRhythm?.lighting()||DB.pref('tod','auto'),now=new Date();
     const d=now.getHours()+now.getMinutes()/60;
     b.classList.toggle('roomDark',UI.tab==='home'&&BluuSpace.mode()==='night'||t==='night'||t==='auto'&&(d<6||d>=18.8))
   }
   b.classList.toggle('noScene',UI.tab==='ask'&&!!Ask.compact||!['home','house','ask','sleep'].includes(UI.tab)&&!Album.wantsStage()&&!window.BluuShowcase?.page());
   if(this.moving){
     this.moving=false;
     const page=$('#page');page.classList.remove('arrive');
     // Web Animations aren't covered by CSS animation:none. Do not replay a
     // transition for a retained tree or carry it into the next route.
     if(!stable&&UI.tab!=='home'&&UI.tab!=='house'&&!b.classList.contains('low')&&
        !this.reduced()&&!document.hidden&&!window.BluuShell?.covered&&page.animate){
       // Transforming the desktop makes it the containing block for its
       // fixed paper and photos. They would jump to viewport size at 210 ms.
       const frames=UI.tab==='apps'||BluuView.carrying()?[{opacity:.45},{opacity:1}]:
         [{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}];
       const slide=this.slide=page.animate(frames,{duration:210,easing:'ease-out'});
       if(slide)slide.onfinish=slide.oncancel=()=>{if(this.slide===slide)this.slide=null}
     }
   }
   this.scene();
   window.BluuShowcase?.mount();
   if(UI.tab==='collection'){if(Album.wantsStage()&&Stage.ok)Album.mount();Album.align()}
   if(!stable&&['health','routine'].includes(UI.tab))CareViews.mount();
   if(!stable)window.BluuKit?.fitSections();
   if(window.BluuJournal)BluuJournal.align();
   window.BluuApps?.mount();window.BluuDesk?.mount();if(!stable)window.BluuDay?.mount();
   if(UI.tab==='home'){
     const band=$('.dyRhythm')?.dataset.band||'';
     if(b.dataset.moment!==band)b.dataset.moment=band;
     this.drag();this.split()
   }
   if(!stable&&UI.tab==='kitchen'&&(UI.sub==='recipes'||UI.sub==='market'))BluuCatalog.revealChips();
   if(UI.tab==='kitchen'&&UI.sub==='fridge')Fz.align();
   if(UI.tab==='sleep')Night.display();
   if(window.BluuCooking?.timer?.items.length)BluuCooking.timer.arm();
   if(UI.tab==='house')Stage.label();
   Stage.schedule();window.BluuLife?.mount?.()
 },
 scene(){
   window.BluuPal?.backdrop();
   if(UI.tab!=='house'||UI.sub||!Stage.ok)document.body.classList.remove('vwZen');
   if(document.body.classList.contains('noScene')){
     const hud=$('#hud'),scene=$('#sceneUI');
     if(hud.firstChild)hud.replaceChildren();
     if(scene.firstChild)scene.replaceChildren();
     return
   }
   if(window.BluuShowcase?.page()){BluuShowcase.overlay();return}
   if(UI.tab==='collection'){$('#hud').innerHTML='';$('#sceneUI').innerHTML=val(Album.wantsStage()?Album.cameraBar():'');return}
   const home=UI.tab==='home',house=UI.tab==='house';
   const logo=$('#stage .brand b'),name=home?'布嚕的生活小屋':'bluu.';
   if(logo&&logo.textContent!==name)logo.textContent=name;
   const scene=$('#sceneUI');
   if(!home||!scene.firstElementChild?.classList.contains('roomMini')||scene.childElementCount!==(window.BluuApps?.allowed('mem')&&!BluuSpace.privateView()?3:2))
     BluuView.controls(scene,val(home?BluuSpace.scene():house?houseControls():UI.tab==='sleep'?NightWorld.controls():''));
   const hud=$('#hud');
   // On a home summary refresh keep the focused sound button in place.
   if(home&&hud.childElementCount===2&&hud.firstElementChild.dataset.a===(BluuBudget.poster()&&!DB.pref('stillWorld',false)?'budgetLive':'callb')&&
     hud.lastElementChild.getAttribute('aria-label')===(Snd.on?'關閉音效':'開啟音效')&&!hud.querySelector('[data-a=hphoto]'))return;
   BluuView.controls(hud,val(h`${house?icoBtn('housePanel:3','tune','時間與天氣'):home&&BluuBudget.poster()&&!DB.pref('stillWorld',false)?h`<button data-a="budgetLive" type="button" aria-label="省流量中，開啟 3D">開啟 3D</button>`:icoBtn('callb','paw','叫布嚕')}${icoBtn('mute',Snd.on?'voice':'mute',Snd.on?'關閉音效':'開啟音效')}${house?h`${icoBtn('hphoto','camera','拍照')}${icoBtn('go:collection','album','布嚕收藏冊')}`:''}`));
 },
 entrance(){
   Album.restore();if(!Player.on&&!Cook.on){
     if(window.BluuShowcase?.page()){BluuShowcase.overlay();BluuShowcase.mount();return}
     if(UI.tab==='collection'&&Album.wantsStage()){Album.mount();return}
   }
   const A=W.A;Object.assign(A.root,{x:0,z:.67,yaw:0});W.snap=1;
   if(Player.on){Brain.mode='x';if(Player.walk){Brain.goZone('park',{p:5});Player.reframe()}else Player.show();return}if(Cook.on){Brain.mode='x';Brain.cook('ck_take');return}
   if(UI.tab==='sleep'){Night.display();return}
   if(UI.tab==='home'&&window.BluuModes?.current()?.zone&&BluuModes.returnZone()!==W.zone){Brain.goZone(BluuModes.returnZone(),{p:3});return}
   if(!this.reduced())Brain.start(3,'小爪揮揮',function*(){yield* A.to('sit',1.3);yield* A.run('sig_wave');W.shot(SHOT.life)}());
 },
 fallback(){this.noGL=true;window.BluuToys?.stopToss?.();document.body.classList.add('flat');if(UI.tab==='house')Stage.label();if(UI.tab==='house'&&UI.sub==='touch')UI.render();else this.scene()},
 hit(x){
   if(UI.tab==='sleep'){if(x.type==='bluu')Night.touch();return true}
   if(x.type!=='furn')return false;
   if(UI.tab==='house')Album.furniture(x.id);
   const dest=roomDest(x.id);
   if(!dest)return false;
   if(dest.startsWith('house')&&UI.tab!=='house')UI.go('house');
   const [a,...args]=dest.split(':');ACTS[a](...args);return true;
 },
 prefs(){return BluuSpace.prefs()},
 edit(id,op,target){
   let list=this.prefs(),i=list.findIndex(v=>v.id===id),v=list[i];
   if(op==='off'||op==='wide')v[op]=!v[op];
   else{const j=target?list.findIndex(v=>v.id===target):clamp(i+Number(op),0,list.length-1);list.splice(i,1);list.splice(j,0,v)}
   BluuSpace.set('board',Object.fromEntries(list.map((v,i)=>[v.id,{...v,i}])));UI.render();
 },
 drag(){
   if(!this.editing)return;
   for(const grip of $$('.grip')){
    grip.onpointerdown=e=>{
      const el=grip.closest('article');grip.setPointerCapture(e.pointerId);
      let target;el.classList.add('held');
      grip.onpointermove=p=>{target?.classList.remove('overTile');target=document.elementFromPoint(p.clientX,p.clientY)?.closest('[data-tile]');if(target!==el)target?.classList.add('overTile')};
      grip.onpointerup=grip.onpointercancel=p=>{el.classList.remove('held');target?.classList.remove('overTile');grip.onpointermove=null;if(p.type==='pointerup'&&target&&target!==el)this.edit(el.dataset.tile,'move',target.dataset.tile)};
    };
   }
 }
};
ACTS.board=()=>{Life.editing=!Life.editing;UI.render()};
ACTS.tile=(id,op)=>Life.edit(id,op);
ACTS.resetBoard=()=>{BluuSpace.set('board',{});BluuSpace.set('sceneFraction',57);UI.render()};
ACTS.mini=()=>{BluuSpace.set('mini',!BluuSpace.get('mini'));UI.render()};
function dashboard(front=false,tiles=Life.prefs()){
 // Avoid reading today's meals and steps if neither tile is on the board.
 const showing=id=>!Life.editing&&tiles.some(x=>!x.off&&x.id===id&&BluuSpace.showTile(x));
 const tb=showing('table')&&tableOf(today()),steps=showing('walk')&&DB.get('steps',today());
 const content={
 ...window.BluuApps?.cards,
 walk:()=>h`<button class="feature walk" data-a="steps"><b>今日散步</b><strong>${steps?steps.n.toLocaleString()+' 步':'記下步數'}</strong>${img('s_walk')}</button><button class="fLink" data-a="trWalk">去散步 ${ic('right')}</button>`,
 food:()=>h`<button class="feature feast" data-a="go:kitchen"><b>健康廚房</b><strong>今天吃什麼？</strong>${img('d_oyakodon')}</button><button class="fLink" data-a="go:kitchen:recipes">探索食譜 ${ic('right')}</button>`,
 table:()=>h`${head2('今日餐桌','go:kitchen:plan','查看餐單')}<div class="table2">${TBL.map(([k,n])=>h`<button data-a="meal:${k}"><i>${tb['p'+k]?pimg(tb['p'+k]):tb[k]?img(mealImg(tb[k].split('、')[0])):ic('plus')}</i><b>${k==='t'?'點心':n}</b>${tb[k]?h`<small>${tb[k]}</small>`:''}</button>`)}</div>`,
 health:()=>h`${head2('今日健康','go:health','健康中心')}${Health.summary()}`,
 remind:()=>{const so=soonItems(),plan=Health.due();return h`${head2('生活提醒','reminders','管理')}${plan.slice(0,2).map(r=>jump('reminders','bell',r.time+' · '+BluuNotices.title(r)))}${so.slice(0,2).map(f=>jump('fitem:'+f.id,'pot',f.n+' · '+(lefts(f.exp)<0?'已過標示日期':lefts(f.exp)===0?'今天到期':'剩 '+lefts(f.exp)+' 天')))}${Pharmacy.alertRow()}${window.BluuHomeUI?.alertRow()||''}${!so.length&&!plan.length&&!Pharmacy.alertRow()&&!window.BluuHomeUI?.alertRow()?jump('reminders','bell','今天沒有待辦提醒'):''}`}
 };
 return h`<aside class="dashboard${front?' leDash':''}"><div class="divider" role="separator" tabindex="0" aria-orientation="vertical" aria-label="調整小屋與今日資訊寬度" aria-valuemin="42" aria-valuemax="66" aria-valuenow="57"></div><div class="rowHead boardTitle" ${Life.editing?'':new Raw('hidden')}><h2>排列首頁</h2><button class="customize" data-a="board">${ic(Life.editing?'check':'tune')}${Life.editing?'完成':'自訂'}</button></div>${!Life.editing&&!BluuSpace.privateView()&&window.BluuModes?.home()||''}${front?BluuRhythm.extras():''}<div class="tiles2">${tiles.filter(v=>!front||v.id!=='rhythm').filter(v=>Life.editing||!v.off&&BluuSpace.showTile(v)).map(({id,wide,off})=>h`<article data-tile="${id}" class="${wide?'wideTile':''} ${Life.editing?'sorting':''}">${Life.editing?h`<div class="editRow"><button class="grip" aria-label="拖曳排序">${ic('drag')}</button><b>${lifeParts[id]}</b>${icoBtn('tile:'+id+':-1','up','前移')}${icoBtn('tile:'+id+':1','down','後移')}<button data-a="tile:${id}:wide">${wide?'縮小':'放大'}</button><button data-a="tile:${id}:off">${off?'顯示':'隱藏'}</button></div>`:content[id]()}</article>`)}${Life.editing?btn('resetBoard','恢復預設排列','s'):''}</div></aside>`
}
PAGES.home=()=>{
 const tiles=Life.prefs();
 const active=tiles.filter(v=>!v.off&&BluuSpace.showTile(v));
 const front=BluuSpace.simpleDay()&&!Life.editing&&active.length===2&&active[0].id==='rhythm'&&active[1].id==='quick'&&active.every(v=>v.wide);
 return h`${BluuSpace.greeting(front)}${front?BluuRhythm.lead():''}
 <div class="homeActions">${BluuApps.allowed('ask')?askBox(''):''}${DB.useDemo?h`<button class="more" data-a="settings">示範模式 · 前往設定</button>`:''}</div>${dashboard(front,tiles)}`;
};

const scenes=['daily','yoga','dance','strength','chair','pilates','cardio','balance','neck','wrist','full','bed','outdoor','access','recover','custom'];
function sceneArt(cat,im){
 const i=Math.max(0,scenes.indexOf(cat));
 return h`<div class="sceneArt" style="--cx:${i%4};--cy:${Math.floor(i/4)}"><i></i>${im?img(im):''}</div>`;
}
const classGroups={全部:scenes,舒展:['daily','neck','wrist','full','chair'],瑜伽:['yoga','pilates'],健身:['strength','balance','cardio','outdoor'],舞蹈:['dance'],放鬆:['recover','bed','access']};
ACTS.customAI=()=>{
 Object.assign(F1,{energy:DB.pref('energy',2),place:DB.pref('place','臥室'),res:null});
 Sheet.open({title:'今天想怎麼動？',body:()=>h`<p class="note">用本機條件配對課程，不傳送身體感受。</p>
 <h3 class="prompt">今天的身體感受</h3><div class="faces">${ENERGY.map(([name,pic,n],i)=>h`<button data-a="choose:energy:${n}" class="face" aria-pressed="${String(n===F1.energy)}">${img('e_'+pic)}${['有精神','普通','有點累','想休息'][i]}</button>`)}</div>
 <h3 class="prompt">活動類型</h3><div class="chips">${TYPES.map(([k,n])=>chip('choose:type:'+k,n,k===F1.type))}</div>
 <h3 class="prompt">可用時間</h3><div class="chips">${[5,10,15,0].map(n=>chip('choose:min:'+n,n?n+' 分':'不限',n===F1.min))}</div>
 <label class="fld"><span>所在環境</span><select class="in" data-c="fpl">${PLACES.map(k=>h`<option ${k===F1.place?new Raw('selected'):''}>${k}</option>`)}</select></label>`,foot:()=>btn('reco','讓布嚕推薦','wide','spark')})
};
ACTS.fpl=v=>F1.place=v;
ACTS.choose=(key,v)=>{F1[key]=key==='type'?(F1.type===v?'':v):Number(v);Sheet.refresh()};
ACTS.reco=()=>{
 DB.setPref('energy',F1.energy);DB.setPref('place',F1.place);
 const list=recoCourse(F1).map(x=>x.c).filter(c=>(!F1.min||c.min<=F1.min)&&(!F1.type||c.type===F1.type)&&(!c.place||c.place.includes(F1.place))&&c.lv<=F1.energy&&!courseGear(c).some(g=>['g_band','g_roller','g_dumbbell'].includes(g)&&!DB.pref('gear',[]).includes(g))).slice(0,3);
 Sheet.open({title:'布嚕的推薦',body:()=>h`<div class="list">${list.length?list.map(c=>courseRow(c)):h`<p>沒有相符課程，可休息或調整條件</p>${btn('go:sleep','去休息','s')}`}</div>`,foot:()=>btn('close','調整條件','s wide')});
};
const kitchenTiles=[
 ['go:kitchen:fridge','冰箱','dy_fridge'],['go:kitchen:recipes','食譜','dy_recipe'],
 ['go:kitchen:shop','採買','dy_basket'],['go:kitchen:plan','餐單','dy_bento'],
 ['go:kitchen:diary','手帳','dy_platebook'],['utensils','廚具','dy_pan'],
 ['ingredients','食材','dy_veg'],['go:kitchen:ledger','帳本','dy_bill']
];
// Keep the choices stable on unrelated redraws and recheck preferences
// before rotating. The deck holds recipe references only for this session.
const inspiration=(()=>{
 let stamp='',last=null,deck=[],at=0;
 return (turn=false,count=2)=>{
  const mask=BluuSpace.privateView(),index=mask?null:fridgeIndex();
  const key=JSON.stringify([today(),new Date().getHours(),DB.version('cooked'),DB.version('mine'),DB.pref('allergy',[]),DB.pref('favr',[])]);
  if(index!==last||key!==stamp){
    const recipes=RCP.filter(r=>foodPhotos.includes(r.id)&&!avoid(r).length);
    const favored=index?.available.size?recoRecipe({n:10,fridge:true,calm:true}):['oyakodon','mushpasta'].map(id=>recipes.find(x=>x.id===id));
    const byId=new Map();
    for(const r of favored.concat(recipes)){
      if(!r||mask&&r.own||avoid(r).length)continue;
      if(!byId.has(r.id))byId.set(r.id,r)
    }
    deck=Array.from(byId.values());last=index;stamp=key;at=0
  }
  if(turn&&deck.length>count)at=(at+count)%deck.length;
  return deck.slice(at).concat(deck.slice(0,at)).slice(0,count)
 }
})();
const kitchenPicks=()=>{
 const picks=inspiration(false,4);
 return h`<div class="foodGrid">${picks.map((r,i)=>h`<article>
    <button data-a="recipe:${r.id}">${rImg(r,i<(innerWidth>=880?4:2))}<b>${r.n}</b><small>${r.cu||'私房菜'} · ${r.min} 分鐘</small></button>
    <button class="vwAddDish" data-a="r2p:${r.id}" aria-label="${r.n}加入餐單">${ic('plus')}</button>
   </article>`)}</div>${!picks.length?h`<div class="vwNoDish">${img('dy_recipe')}<span>沒有符合條件的料理</span>${btn('diet','查看飲食需求','s sm','tune')}</div>`:''}`
};
ACTS.vwDishes=()=>{
 const list=$('.vwDishes');if(!list)return;
 inspiration(true,matchMedia('(min-width:880px)').matches?4:2);
 list.innerHTML=val(kitchenPicks());fillPhotos()
};
ACTS.vwMealPlan=()=>{Pn.w=monday();Pn.day=today();Pn.view='day';UI.go('kitchen','plan')};
const kitchenPlan=()=>{
 const d=today(),p=DB.get('plan',d)||{};
 return h`<section class="vwMenu">${head2('今日餐單','vwMealPlan','看整天')}
  <div>${SLOT.map(([k,n])=>h`<button data-a="ps:${d}:${k}" class="${p[k]?'filled':''}">
     <small>${n}</small>
     ${p[k]?h`<b>${p[k]}</b>`:ic('plus')}
   </button>`)}</div>
 </section>`
};
PAGES.kitchen=()=>{
 const mask=BluuSpace.privateView(),soon=mask?[]:soonItems();
 return h`<div class="kHub">${title2('KITCHEN','智慧廚房',h`<div class="row"><button class="ico kClockBtn" data-a="ctClock" aria-label="料理計時">${ic('timer')}<span id="kClockHint" data-ctclock ${Cook.tm.length?'':new Raw('hidden')}>${BluuCooking.timer.summary()}</span></button>${icoBtn('kArea','vApps','廚房工具')}</div>`,'kitchen')}
 ${mask?'':BluuResume.link('cook')}
 <div class="vwGalley">
   <section class="kitchenHero">
    <div class="vwChef" aria-hidden="true">${img('dy_wing')}${img('s_cook')}${img('dy_counter')}</div>
    <div><h2>今天吃什麼？</h2><p>用手邊食材做道菜</p><div class="row">${btn('dice','隨機選餐','s sm','dice')}${btn('go:kitchen:chef','AI 小廚師','sm','vSpark')}</div></div>
   </section>
   <section class="vwFiles">
     <div class="kTiles">${kitchenTiles.map(([act,n,im])=>h`<button data-a="${act}">${img(im)}${n}</button>`)}</div>
     ${mask?'':BluuKitchen.notice()}
     ${soon.length?h`<div class="kNotice">${jump('fzDue','bell','冰箱提醒',soon[0].n+(soon.length>1?' 等 '+soon.length+' 項':''))}${btn('kPreview','找食譜','sm s')}</div>`:''}
   </section>
   <section class="vwIdeas">
     <header><h2>今日靈感</h2>${inspiration(false,5).length>2?icoBtn('vwDishes','vLoop','換一組料理'):''}
       <button class="more" data-a="kPreview">用冰箱找食譜${ic('right')}</button>
     </header>
     <div class="vwDishes" aria-live="polite">${kitchenPicks()}</div>
   </section>
   ${mask?'':kitchenPlan()}
   ${BluuKitchen.workshops()}
 </div></div>`
};
ACTS.dice=()=>{const next=recoRecipe({n:1,not:K.pick?[K.pick.id]:[]})[0]||recoRecipe({n:1})[0];if(!next)return toast('沒有符合飲食偏好的食譜');K.pick=next;ACTS.recipe(next.id)};
ACTS.diet=()=>Sheet.open({title:'需要避開的過敏原',body:()=>h`<p class="note">請另核對原料、包裝與交叉接觸風險</p><div class="chips">${ALLERGENS.map(a=>chip('allerg:'+a,a,DB.pref('allergy',[]).includes(a)))}</div>`});
ACTS.allerg=a=>{ACTS.alg(a);Sheet.refresh()};
ACTS.utensils=()=>{Ch.tools=DB.pref('tools',Ch.tools);Sheet.open({title:'我的廚具',body:()=>h`<div class="chips">${TOOLS.map(t=>chip('toolset:'+t,t,Ch.tools.includes(t)))}</div>`})};
ACTS.toolset=t=>{ACTS.chl(t);Sheet.refresh()};
ACTS.recipePantry=()=>Sheet.open({title:'食材圖鑑',body:()=>h`<input type="search" class="in" data-i="findFood" placeholder="搜尋食材" aria-label="搜尋食材"><div id="foods" class="kTiles">${foodIndex('')}</div>`});
function foodIndex(q){return [...new Set(RCP.flatMap(r=>r.ing.map(i=>i.n)))].filter(n=>n.includes(q)&&!n.includes('酒')).sort((a,b)=>a.localeCompare(b,'zh-TW')).map(n=>h`<button data-a="foodLookup:${n}">${img('f_'+fkey(n))}${n}</button>`)}
ACTS.findFood=q=>$('#foods').innerHTML=val(foodIndex(q));
ACTS.foodLookup=n=>{let list=RCP.filter(r=>r.ing.some(i=>i.n===n)&&!avoid(r).length);Sheet.open({title:n,body:()=>h`<p>${foodOf(n).c} · ${fridgeIndex().available.has(ingredientKey(n))?'冰箱有同類食材':'庫存未登記'}</p><div class="grid2">${list.map(recCard)}</div>`})};

function poseList(txt=''){
  const q=txt.trim().toLowerCase(),fav=DB.pref('favoritePose',[]);
  const choices=Object.values(CLIPS).filter(c=>c.cat&&(q?[c.n,c.id,c.code||'',c.cat].join(' ').toLowerCase().includes(q):Hs.cat==='收藏'?fav.includes(c.id):c.cat===Hs.cat));
  if(!choices.length)return h`<p class="poseEmpty">${q?'沒有符合的動作，試試「歪頭」或「散步」。':'點動作旁的愛心，就可以收藏。'}</p>`;
  return h`<div class="poseList">${choices.sort((a,b)=>(a.code||'~').localeCompare(b.code||'~')).map(c=>h`<div class="poseOption"><button data-a="hp:${c.id}"><small>${c.code||c.cat}</small>${c.n}</button>
    <button data-a="likePose:${c.id}" aria-label="收藏${c.n}" aria-pressed="${String(fav.includes(c.id))}">${ic('heart')}</button></div>`)}</div>`
}
ACTS.findPose=q=>{$('#poseChoices').innerHTML=val(poseList(q));$('#poseCats').hidden=!!q.trim()};
ACTS.likePose=(id,b)=>{
  const fav=DB.pref('favoritePose',[]),liked=fav.includes(id);
  DB.setPref('favoritePose',liked?fav.filter(x=>x!==id):[id,...fav]);
  b.setAttribute('aria-pressed',String(!liked));if(!liked){b.querySelector('svg').classList.add('spring')}
  if(liked&&Hs.cat==='收藏')ACTS.findPose($('.poseSearch').value);
};
ACTS.stopPose=()=>{window.BluuTouch?.clear();if(Stage.ok&&UI.tab==='house'){Brain.cancelAction();Hs.e1=Hs.e2='';$('#bubble').classList.remove('on')}};
function toyPanel(i){
  const z = window.W && W.ok ? W.scene === 'park' ? 'park' : W.zone : 'living', L = LIB(), n = Object.values(L).reduce((a, x) => a + x.length, 0), wt = DB.pref('weather', 'clear'), td = DB.pref('tod', 'auto'), wr = DB.pref('wear', {});
return [
()=>sec('表情', h`<div class="card"><div class="cats">${Object.entries(EMO).map(([k, e]) => h`<button class="face" data-a="he:${k}" aria-pressed="${Hs.e1 === k || Hs.e2 === k ? 'true' : 'false'}">${img('e_'+(e.im||k))}<b>${e.n}</b></button>`)}</div>${Hs.e1 && Hs.e2 ? h`<label class="fld"><span>${EMO[Hs.e1].n} ${100 - Hs.mix}%　${EMO[Hs.e2].n} ${Hs.mix}%</span><input type="range" min="0" max="100" value="${Hs.mix}" data-i="hmix"></label>` : h`<p class="note" style="margin-top:12px">選兩種就能混在一起，例如睏睏加困惑。</p>`}${Hs.e1 ? h`<button class="btn s sm" data-a="hclr" style="margin-top:6px">恢復平常</button>` : ''}</div>`),
()=>h`<p class="note">共 ${n} 種動作。點選預覽不會新增健康紀錄。</p>
  <input type="search" class="in poseSearch" placeholder="搜尋所有動作或編號" aria-label="搜尋所有動作或編號" autocomplete="off" data-i="findPose">
  <div class="chips x" id="poseCats">${chip('hc:收藏','收藏',Hs.cat==='收藏')}${['招牌',...Object.keys(L).filter(c=>c!=='招牌')].map(c=>chip('hc:'+c,c+' '+L[c].length,Hs.cat===c))}</div>
  <div id="poseChoices">${poseList()}</div>`,
()=>sec('衣櫃', h`<div class="card">${[['hat', '頭上'], ['face', '臉上'], ['neck', '脖子'], ['back', '背後']].map(([k, t]) => h`<p class="lab" style="margin-top:12px">${t}</p><div class="chips">${WEAR[k].map(w => chip(`hw:${k}:${w[0]}`, w[1], (wr[k] || '') === w[0]))}</div>`)}</div>`),
()=>sec('時間與天氣', h`<div class="card"><p class="lab">時間</p><div class="chips">${[['auto', '跟著現在', 'timer'], ['day', '白天', 'sun'], ['dusk', '黃昏', 'dusk'], ['night', '夜晚', 'moon']].map(t => h`<button class="chip" data-a="ht:${t[0]}" aria-pressed="${td === t[0] ? 'true' : 'false'}">${ic(t[2])}${t[1]}</button>`)}</div><p class="lab" style="margin-top:16px">天氣</p><div class="chips">${[['clear', '晴天', 'sun'], ['rain', '下雨', 'rain'], ['snow', '下雪', 'snow']].map(t => h`<button class="chip" data-a="hy:${t[0]}" aria-pressed="${wt === t[0] ? 'true' : 'false'}">${ic(t[2])}${t[1]}</button>`)}</div></div>`),
()=>sec('看看裡面', h`<div class="card" style="padding:6px 16px">${sw('hb', window.W && W.bones, '骨骼檢視', window.BONES_N ? `${BONES_N} 根骨骼、${KEYS_N} 組表情變形、${(W.tri || 0).toLocaleString('en-US')} 個三角面` : '')}<label class="fld" style="margin:6px 0 4px"><span>果凍感</span><input type="range" min="0" max="200" value="${Math.round(DB.pref('soft', 1) * 100)}" data-i="hsoft"></label>${sw('hlow', DB.pref('low', false), '省電模式', '降低解析度和更新率')}${sw('hmus', DB.pref('bgm', false), '背景音樂', '小屋的輕音樂')}</div>`),
][i]()
}

PAGES.house=()=>h`<h1 class="sr">布嚕的小屋</h1>`;
// Furniture and directory use the same routing table. A scene animation
// remains available via the tray even when an object opens a tool on tap.
const roomLinks={
  bed:['雲朵床','睡眠中心','moon','go:sleep','bed'],
  dress:['衣櫃','衣帽間','shirt','go:collection:closet','bed'],
  mirror:['梳妝台','肌膚照護','sun','go:skin','bed'],
  wash:['浴室','個人清潔','drop','go:routine:wash','bed'],
  fridge:['冰箱','食材庫存','stack','go:kitchen:fridge','kitchen'],
  table:['餐桌','今日餐單','cal','pNow','kitchen'],
  island:['料理台','食譜','pot','go:kitchen:recipes','kitchen'],
  stove:['爐台','料理教室','play','go:kitchen:class','kitchen'],
  medicine:['藥櫃','用藥管理','pill','go:health:med','study'],
  desk:['書桌','收藏與進度','book','rmDesk','study'],
  diary:['日記本','生活手帳','edit','go:journal','study'],
  computer:['小電腦','布嚕 AI','spark','go:ask','study'],
  shelf:['收藏櫃','圖鑑與紀念品','album','go:collection','study'],
  files:['文件櫃','就醫檔案','paper','go:health:visit','study'],
  calendar:['小日曆','月汐','cal','go:health:period','study'],
  record:['唱片機','自然呼吸','rest','relax','study'],
  case:['旅行箱','旅行手帳','suitcase','go:travel','study'],
  camera:['小相機','拍照與旅行相冊','camera','rmCamera','living'],
  cooler:['飲水機','飲水紀錄','drop','log2:water','gym'],
  mat:['瑜伽墊','活動課程','move','go:move','gym'],
  rack:['器材架','運動器材','layers','go:move:gear','gym']
};
const roomDest=id=>Object.hasOwn(roomLinks,id)?roomLinks[id][3]:({toys:'housePanel:1',pantry:'go:kitchen:fridge'})[id];
ACTS.rmCamera=()=>Sheet.open({title:'小相機',body:()=>h`
  ${Stage.ok&&UI.tab==='house'?jump('rmPhoto','camera','拍下現在的布嚕'):''}
  ${jump('go:collection:memory','album','小屋相簿')}
  ${jump('trCardBook','stampMail','旅行相冊與明信片')}
  ${jump('trLaunchCam','camera','旅行佈景')}`});
ACTS.rmPhoto=()=>{Sheet.closeAll();ACTS.hphoto()};
ACTS.rmDesk=()=>Sheet.open({title:'書桌',body:()=>h`
   ${jump('lifeResume','play','繼續上次')}
   ${jump('go:journal:keep','heart','稍後收藏')}
   ${jump('lifeList:task','list','生活任務')}
   ${jump('log2:journal','edit','新增學習筆記')}
   ${jump('go:health:journal','book','私人筆記')}`});
ACTS.roomTools=()=>{
 const z=W.scene==='park'?'living':W.zone;
 const sorted=ROOMS.filter(([id])=>id!=='park').sort(([a],[b])=>Number(b===z)-Number(a===z));
 Sheet.open({title:'家具與工具',body:()=>h`<div class="roomIndex">
    ${jump('lrMap','apps','所有房間','生活小屋地圖')}
    ${sorted.map(([room,name])=>h`<section>${head2(name)}${Object.values(roomLinks).filter(a=>a[4]===room).map(([n,to,icon,cmd])=>jump(cmd,icon,n,to))}</section>`)}
    ${window.BluuRooms?.index()}
    </div>`})
};


function houseControls(){
 const room=W.scene==='park'?'park':W.zone;
 window.BluuRooms?.leave();
 if(document.body.classList.contains('vwZen'))return BluuView.restore();
 if(window.BluuRooms?.extra(room)&&Stage.ok)return BluuRooms.controls(room);
 return BluuView.room(room)
}
ACTS.tray=()=>{
 if(!Stage.ok&&!Life.tray)return ACTS.roomTools();
 Life.tray=!Life.tray;
 if(Stage.ok){
  if(Life.tray){Life.oldZoom=W.zmT;W.zmT=Math.max(W.zmT||1,window.BluuRooms?.extra(W.zone)?1.05:innerWidth>innerHeight?1.55:1.38)}
  else W.zmT=Life.oldZoom||1
 }
 Life.scene()
};
ACTS.housePanel=i=>Sheet.open({title:['混合表情','動作圖鑑','換裝','小屋設定','模型設定'][i],body:()=>h`${+i===2?jump('go:collection:closet','shirt','3D 衣帽間','服裝、配色和自由搭配'):+i===1?h`${BluuApps.allowed('game')?jump('playbox','paw','布嚕玩具箱','接球、翻牌、拼圖和猜題'):''}${jump('books:move','album','動作收藏冊','自由旋轉、慢速及連續演出')}`:''}${toyPanel(i)}${+i===3?h`${Stage.ok?jump('vwReframe','expand','重置視角','回到布嚕正面'):''}${jump('housePanel:4','bone','模型與聲音')}`:''}${+i===1?jump('hcall','voice','叫布嚕過來'):''}`});
for(const k of ['he','hclr','hc','hb','hmus','hlow','ht','hy','hw','hp','hcall','hphoto','callb','hs','hz','hsoft']){
 const old=ACTS[k];ACTS[k]=(...p)=>{
   if(!Stage.ok&&k==='hz')return ACTS.roomTools();
   if(!Stage.ok&&!['hlow','hmus','hc','ht','hy','hw'].includes(k))return toast(Life.noGL?'需要支援 WebGL 2 的裝置':'布嚕準備中');
   if(!Stage.ok&&k==='hlow'){DB.setPref('low',!DB.pref('low',false));Sheet.refresh();return}
   if(!Stage.ok&&k==='hw'){DB.setPref('wear',{...DB.pref('wear',{}),[p[0]]:p[1]});Sheet.refresh();return}
   if(['hp','hcall'].includes(k))Sheet.closeAll();
   if(['hz','hp','hcall','hs'].includes(k)&&Life.tray)ACTS.tray();
   old(...p);
   if(k!=='hsoft'&&Sheet.st.length)Sheet.refresh();
   if(k==='hc')requestAnimationFrame(()=>$('#poseCats [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'}))
 }
}
ACTS.relax=()=>{UI.go('sleep');ACTS.relaxStart()};
PAGES.me=()=>{
 window.BluuAppearance?.prime();
 const S=BluuSpace,A=BluuApps,mode=S.profiles[S.mode()][0],privateView=S.privateView();
 const turn=(id,icon,label,on)=>h`<button class="vwMeToggle" data-a="vwControl:${id}" aria-pressed="${!!on}" aria-label="${label}">
     ${ic(icon)}<b>${label}</b><i aria-hidden="true"></i></button>`;
 const review=[['diary','go:health:timeline','hf_book','健康日誌'],['weekly','go:report','s_report','生活週報'],[null,'go:health:stats','hf_pulse','健康報告'],['rest','go:sleep','hf_skybed','睡眠放鬆']]
     .filter(([key])=>!key||A.allowed(key));
 return h`<div class="myBluu">
    ${title2('PROFILE','我的',h`<div class="spaceBtns">${icoBtn('vwGuide','vHelp','使用指南')}${icoBtn('settings','tune','設定')}</div>`)}
    <div class="vwMeGrid">
     <section class="vwMeMain">
      <div class="profile">
       <div class="vwIdentity">
        <button class="vwNick" data-a="nickname" aria-label="修改暱稱"><h2>${privateView?'布嚕的好朋友':DB.pref('nickname','布嚕的好朋友')}</h2>${ic('edit')}</button>
        <p>${ic(DB.cloud?'cloud':'vDevice')}${DB.cloud?'已連接私人空間':'資料存於本機'}</p>
        <button class="vwCurrentMode" data-a="space">${mode}模式${ic('vCaret')}</button>
       </div>
       <div class="vwDog" aria-hidden="true">${img(privateView?'s_sit':'s_wave')}</div>
      </div>
      <div class="vwSwitches" role="group" aria-label="常用設定">
       ${turn('dark','moon','深色模式',S.get('background')==='deep')}
       ${turn('eco','vPower','低耗電',DB.pref('low',false))}
       ${turn('private','lock','隱私模式',privateView)}
      </div>
      ${window.BluuChizu?.homeRow()||''}
      ${head2('紀錄與回顧','go:health','健康中心')}
      <div class="myQuick" style="--v-cols:${review.length}">${review.map(([,a,im,n])=>h`<button data-a="${a}">${img(im)}${n}</button>`)}</div>
      <div class="twins">${jump('go:apps','apps','全部應用')}${A.allowed('travel')?jump('go:travel','suitcase','旅行手帳'):''}</div>
     </section>
     <section class="vwMeLinks">
       ${head2('偏好與資料')}
       ${jump('apSettings','tune','自訂首頁')}
       ${A.allowed('pal')?jump('palEdit','paw','我的布嚕'):''}
       ${A.allowed('remind')?jump('reminders','bell','提醒與通知'):''}
       ${jump('vwSettings:1','vSound','音效與語音')}
       ${jump('go:safe','safePin','個人資料保險庫')}
       ${jump('vwSettings:3','vDevice','資料與備份')}
       ${jump('about','info','關於布嚕')}
     </section>
    </div>
  </div>`
};
ACTS.vwSettings=i=>{ACTS.settings();ACTS.settingsTab(i)};
ACTS.vwControl=k=>{
 if(UI.tab!=='me'||Sheet.top())return;
 const s=BluuSpace;
 if(k==='dark'){
   const was=s.get('background');
   if(was!=='deep')s.set('dayTint',was);
   ACTS.spaceTint(was==='deep'?(s.get('dayTint')||'sky'):'deep')
 }else if(k==='eco'){ACTS.hlow();UI.render()}
 else if(k==='private')ACTS.spaceGlobal('hideSummary');
 else return;
 $('.vwSwitches [data-a="vwControl:'+k+'"]')?.focus({preventScroll:true})
};
ACTS.nickname=()=>Sheet.open({title:'怎麼稱呼你？',body:()=>h`<form data-s="saveName"><input name="name" class="in" maxlength="24" required value="${DB.pref('nickname','')}" aria-label="暱稱"><div class="btns"><button class="btn">儲存</button></div></form>`});
ACTS.saveName=({name})=>{DB.setPref('nickname',name.trim()||'布嚕的好朋友');Sheet.close()};
ACTS.settings=()=>{
 const o={title:'設定',section:0,body:()=>{
  const tab=o.section;
  return h`<div class="briefSettings">
    <div class="briefTabs" role="group" aria-label="設定分類">
    ${['一般','影音','隱私','資料'].map((name,j)=>h`<button data-a="settingsTab:${j}" aria-pressed="${j===tab}">${name}</button>`)}
    </div>
    ${tab===0?h`
      ${jump('nickname','user','暱稱',DB.pref('nickname','尚未設定'))}
      ${jump('space','apps','首頁模式','卡片、導覽與配色')}
      ${jump('spaceModules','layers','模組管理')}
      ${jump('modules','layers','健康工具顯示')}
      ${jump('reminders','bell','提醒與通知')}
      ${sw('spaceGlobal:contrast3',DB.pref('contrast3',false),'高對比')}
      ${sw('lifeTrack',DB.pref('space_continue',true),'記住課程與料理進度')}
      ${sw('pref2:largeText',DB.pref('largeText',false),'大字體')}
      ${sw('pref2:reduce',DB.pref('reduce',false),'減少動態效果')}
      ${sw('hlow',DB.pref('low',false),'低耗電模式',BluuBudget.small?'已套用餘溫效能設定':'降低 3D 畫質與更新率')}
    `:tab===1?h`
      ${sw('mute',Snd.on,'音效')}
      ${sw('hmus',Stage.bgm,'小屋音樂')}
      ${sw('pref2:quiet',DB.pref('quiet',false),'關閉朗讀')}
      ${jump('nightSettings','moon','晚安語音與鬧鐘')}
    `:tab===2?h`
      ${sw('spaceGlobal:hideSummary',BluuSpace.privateView(),'隱私模式','隱藏摘要、最近工具與通知')}
      ${jump('go:safe','safePin','個人資料保險庫','加密文件、照片與備忘')}
      ${jump('locks','lock','健康工具密碼','各本日誌可分開上鎖')}
      <p class="note">未上鎖的資料在本機以明文保存</p>
      ${BluuApps.hidden(7)?'':jump('helpTools','spark','布嚕 AI','每次傳送前核對文字')}
      ${window.claude?.use?sw('cloudConsent',DB.pref('cloudOptIn',false),'私人空間同步','同步部分紀錄和照片，不含旅行與保險庫'):''}
    `:h`
      ${jump('volPanel','hmBox','儲存管理','生活資料與離線素材')}
      ${jump('dvStart','lock','跨裝置資料','核對與 WebDAV 備份')}
      ${jump('deviceData','list','匯入裝置紀錄','Apple XML、CSV')}
      ${jump('sealedBackup','lock','加密備份','可包含照片和附件')}
      ${jump('backup','paper','匯出 JSON','不含附件，已鎖資料仍加密')}
      ${jump('restore','list','還原本機備份')}
      ${DB.useDemo?jump('clrdemo','trash','清空示範資料'):jump('demoOn','eye','顯示示範資料','範例會和現有紀錄一起顯示')}
      ${jump('credits','photo','料理照片來源')}
      <div class="riskLine">${jump('eraseLocal','trash','清除本機資料')}</div>
    `}
   </div>`
 }};
 Sheet.open(o)
};
ACTS.settingsTab=n=>{
 const o=Sheet.top();if(!o||!Number.isInteger(o.section)||!/^[0-3]$/.test(n))return;
 o.section=+n;Sheet.refresh();
 $('#modal .briefTabs [aria-pressed="true"]')?.focus({preventScroll:true});
};
ACTS.pref2=k=>{DB.setPref(k,!DB.pref(k,false));Life.motion();if(k==='quiet')Voice.stop();Sheet.refresh()};
ACTS.editHome=()=>{Life.editing=true;UI.go('home')};
ACTS.demoOn=()=>{DB.useDemo=true;DB.setPref('demo',true);Sheet.refresh()};
ACTS.cloudConsent=()=>ask2('變更私人同步',DB.pref('cloudOptIn',false)?'停止同步，既有雲端副本仍會保留':'合併雲端與本機資料，包含健康紀錄','確認並重新載入',()=>{DB.setPref('cloudOptIn',!DB.pref('cloudOptIn',false));ACTS.reload()});
ACTS.credits=()=>Sheet.open({title:'料理示意照',body:()=>h`<p>照片僅供示意，配料與份量可能不同</p><p>Wikimedia Commons</p>${photoCredit.map(([id,by,lic,u,src])=>h`<p class="prompt"><a rel="noopener" href="${src}" target="_blank">${getRecipe(id).n}</a> · ${by} · <a rel="noopener" href="${u}" target="_blank">${lic}</a></p>`)}`});

const photoCredit=[["oyakodon", "Ocdp", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Oyakodon_003.jpg"], ["teriyaki", "Zheng Zhou", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Chicken_Teriyaki_%28with_rice_and_slaw%29_at_Toshi%E2%80%99s_Teriyaki_Grill%2C_Seattle%2C_Washington.jpg"], ["jcurry", "Ocdp", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Beef_curry_rice_003.jpg"], ["onigiri", "脇山航", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:%E5%B0%8F%E6%96%99%E7%90%86%E3%83%90%E3%83%AB%E3%81%95%E3%81%8F%E3%82%89_%E7%89%B9%E8%A3%BD%E3%81%8A%E3%81%AB%E3%81%8E%E3%82%8A.jpg"], ["miso", "Ocdp", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Miso_Soup_001.jpg"], ["chawan", "Brücke-Osteuropa", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Chawan-mushi.JPG"], ["hotpot", "Kapichu", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0/", "https://commons.wikimedia.org/wiki/File:Cookingsukiyaki.jpg"], ["salmondon", "Andy Li", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:%E9%9B%99%E8%89%B2%E4%B8%89%E6%96%87%E9%AD%9A%E4%B8%BC.jpg"], ["tomatoegg", "LANENWM Meso Amermbalin", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:GD_%E5%BB%A3%E6%9D%B1_Guangdong_%E6%B2%B3%E6%BA%90%E5%B8%82_HeYuan_%E8%B6%8A%E7%8E%8B%E5%A4%A7%E9%81%93_YueWang_Avenue_Double_Tree_by_Hilton_Hotel_Open_Cafe_n_Restaurant_%E6%97%A9%E9%A4%90_breakfast_food_buffet_scrambled_egg_with_tomato_April_2026_N13P.jpg"], ["beefnoodle", "MDRX", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Lanzhou_La_Mian.jpg"], ["lurou", "Jzest", "CC BY-SA 2.5", "https://creativecommons.org/licenses/by-sa/2.5", "https://commons.wikimedia.org/wiki/File:Lurou_fan%28Taiwanese_cuisine%29.jpg"], ["danbing", "Joy", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Dan_Bing_%28Taiwanese_egg_crepe%29.jpg"], ["mushchick", "David", "Public domain", "https://commons.wikimedia.org/wiki/File:Southern_Chinese_style_chicken_soup_with_mushrooms_and_corn.jpg", "https://commons.wikimedia.org/wiki/File:Southern_Chinese_style_chicken_soup_with_mushrooms_and_corn.jpg"], ["bibimbap", "Sous Chef", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Dolsot-bibimbap.jpg"], ["sundubu", "행복한 초록개구리", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0", "https://commons.wikimedia.org/wiki/File:Sundubu-jjigae.jpg"], ["pajeon", "by Tales of an LA Addict (Abby) at Flickr", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Korean_pancake-Pajeon-05.jpg"], ["gimbap", "changupn", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Gimbap_%28pixabay%29.jpg"], ["mushpasta", "Samizambak", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Kremal%C4%B1_Mantarl%C4%B1_Tavuklu_Makarna.jpg"], ["ragu", "Ivan Vighetto", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0/", "https://commons.wikimedia.org/wiki/File:Tagliatelle_al_rag%C3%B9_%28image_modified%29.jpg"], ["pizza", "Bex Walton from London, England", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Neapolitan_pizza_at_Trappica_%2848701940197%29.jpg"], ["minestrone", "Daniel Ziegener", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Minestrone_soup_%285%29.jpg"], ["basilchick", "Iudexvivorum", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Basil_fried_crispy_pork_with_rice_-_Chiang_Mai_-_2017-07-11_%28002%29.jpg"], ["greencurry", "Takeaway", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Thai_green_chicken_curry_and_roti.jpg"], ["tomyum", "Takeaway", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Tom_yam_kung_maenam.jpg"], ["padthai", "Takeaway", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Phat_Thai_kung_Chang_Khien_street_stall.jpg"], ["mapo", "Sharon Chen from Austin, United States", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Vegan_Mapo_Tofu_%2830795840725%29.jpg"], ["steamfish", "Apeach316", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Homemade_steamed_fish_in_dinner.jpg"], ["dumplings", "Yeepunchmen", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:%E5%8F%B0%E7%81%A3%E5%8D%97%E6%8A%95%E8%8D%89%E5%B1%AF%E6%B0%B4%E9%A4%83Nantou%2C_Taiwan_Caotun_dumplings.jpg"], ["congee", "Daiju Azuma", "CC BY-SA 2.5", "https://creativecommons.org/licenses/by-sa/2.5", "https://commons.wikimedia.org/wiki/File:Chinese_rice_congee.jpg"], ["chowmein", "Peachyeung316", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Homemade_Chow_mein_with_shrimps_and_meat_with_a_choy_and_Choung.jpg"], ["springroll", "pelican from Tokyo, Japan", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Homemade_spring_rolls_%287010969349%29.jpg"], ["pho", "SerraKnightz", "CC BY 4.0", "https://creativecommons.org/licenses/by/4.0", "https://commons.wikimedia.org/wiki/File:Bowl_of_Meatball_pho.jpg"], ["banhmi", "stu_spivack", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Banh_mi_and_cuon.jpg"], ["butterchicken", "Yuvraj Singh 97", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Butter_Chicken_%26_Butter_Naan_-_Home_-_Chandigarh_-_India_-_0006.jpg"], ["chana", "Simon Law (sfllaw) from Montréal , QC , Canada", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Chana_masala.jpg"], ["dal", "Bharat Mirchandani from Mumbai, India", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Dal_Tadka_01_%2836779549481%29.jpg"], ["frenchtoast", "Jonathunder", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:FrenchToast.JPG"], ["onionsoup", "Ludovic Péron", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Soupe_%C3%A0_l%27oignon.jpg"], ["ratatouille", "Jack145945", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Ratatouille_home_cooked.jpg"], ["stewcream", "Ocdp", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Cream_Stew_001.jpg"], ["tacos", "Larry Miller", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:001_Tacos_de_carnitas%2C_carne_asada_y_al_pastor.jpg"], ["quesadilla", "nsaum75 ¡שיחת! ‎", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Empanada_flor_de_Calabaza.jpg"], ["burritobowl", "乾隆帝", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Burrito_Bowl.jpg"], ["greek", "User:Jpatokal", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Greece_Food_Horiatiki.JPG"], ["salmon", "Gatorfan252525", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Grilled_salmon_garnished_with_lemon_and_parsley.jpg"], ["shakshuka", "Calliopejen1", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Shakshuka_by_Calliopejen1.jpg"], ["hummus", "Beyrouthhh at English Wikipedia", "CC BY 3.0", "https://creativecommons.org/licenses/by/3.0", "https://commons.wikimedia.org/wiki/File:Lebanese_style_hummus.jpg"], ["nasigoreng", "shankar s. from Dubai, united arab emirates", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Nasi_Goreng_Kampung_%2811967588375%29.jpg"], ["satay", "Gunawan Kartapranata", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Sate_Udang.JPG"], ["gadogado", "Piknikdong", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Gado_gado_jakarta.jpg"], ["eggsandwich", "jill, jellidonut... whatever from Raleigh, NC, USA", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Egg_salad_sandwich.jpg"], ["pancakes", "Mae Mu", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/deed.en", "https://commons.wikimedia.org/wiki/File:Foodiesfeed.com_pouring-honey-on-pancakes-with-walnuts.jpg"], ["oats", "Personal Creations", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Yogurt_parfait_with_granola_and_blueberries_in_shot_glasses_with_silverware_spoons_%2817098581522%29.jpg"], ["pudding", "Popo le Chien", "CC BY-SA 3.0", "https://creativecommons.org/licenses/by-sa/3.0", "https://commons.wikimedia.org/wiki/File:Cremecaramel.jpg"], ["strawcake", "Rahul Nadgauda", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Fresh_Cream_With_Strawberries.JPG"], ["mugcake", "Mimschka", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:Tassenkuchen_.jpg"], ["pumpkinsoup", "Wald1siedel", "CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0", "https://commons.wikimedia.org/wiki/File:K%C3%BCrbissuppe_mit_Kern%C3%B6l.JPG"], ["airveg", "Peter O'Connor aka anemoneprojectors", "CC BY-SA 2.0", "https://creativecommons.org/licenses/by-sa/2.0", "https://commons.wikimedia.org/wiki/File:Roasted_veg_%288338370131%29.jpg"], ["braisedchick", "Evan Joshua Swigart (TheCulinaryGeek)", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", "https://commons.wikimedia.org/wiki/File:Chicken_cacciatore_%28cropped%29.jpg"]];
const foodPhotos=photoCredit.map(f=>f[0]);

// 讓桌機調整兩欄寬度。儲存百分比，切換裝置時仍由 CSS 保護最小欄寬。
Life.split=function(){
 const grip=$('.divider'),layout=$('#layout');if(!grip)return;
 let fraction=Number(BluuSpace.get('sceneFraction'))||57;
 const change=(v,persist)=>{
  fraction=Math.round(clamp(v,42,66));
  const columns=fraction/(100-fraction)+'fr';
  if(layout.style.getPropertyValue('--main-column')!==columns)layout.style.setProperty('--main-column',columns);
  grip.setAttribute('aria-valuenow',fraction);grip.setAttribute('aria-valuetext','小屋占 '+fraction+'%');
  if(persist)BluuSpace.set('sceneFraction',fraction);
 };
 change(fraction,false);
 grip.onpointerdown=e=>{
  if(e.button!==0)return;
  grip.setPointerCapture(e.pointerId);
  const start=e.clientX,current=fraction,space=$('.dashboard').offsetWidth+$('#stage').offsetWidth;
  const update=m=>change(current+(m.clientX-start)*100/space,false);
  grip.onpointermove=update;
  grip.onpointerup=grip.onpointercancel=p=>{
   grip.onpointermove=null;change(p.type==='pointercancel'?current:fraction,true);Stage.size()
  }
 };
 grip.ondblclick=()=>change(57,true);
 grip.onkeydown=e=>{
  const options={ArrowLeft:fraction-2,ArrowRight:fraction+2,Home:42,End:66,Enter:57};
  if(!Object.hasOwn(options,e.key))return;
  e.preventDefault();change(options[e.key],true)
 }
};
// Keep the only non-passive scroll listener inside the home heading.
// Other pages, the 3D stage and ordinary list scrolling never wait for it.
const refreshHosts=new WeakSet();
Life.bindRefresh=function(){
 const host=$('#page .greeting');
 if(!host||refreshHosts.has(host))return;
 refreshHosts.add(host);
 let finger=null;
 const pet=$('.refreshPet');
 const allowed=()=>host.isConnected&&UI.tab==='home'&&!document.hidden&&!window.BluuShell?.covered&&
    !Sheet.st.length&&!Player.on&&!Cook.on&&!Edit.on&&window.scrollY<=1;
 const stop=()=>{
   if(!finger)return;
   finger=null;pet.classList.remove('visible');pet.style.removeProperty('--peek');
   window.removeEventListener('touchstart',extra,true);
   if(Life.stopPull===stop)Life.stopPull=null
 };
 const extra=e=>{if(e.touches.length!==1)stop()};
 host.addEventListener('touchstart',e=>{
    Life.stopPull?.();
    if(e.touches.length!==1||e.target.closest('button,a,input,[data-a]')||!allowed())return;
    const t=e.touches[0];
    finger={id:t.identifier,x:t.clientX,y:t.clientY,amount:0,visit:UI.visit,quiet:Life.reduced()||document.body.classList.contains('low')};
    Life.stopPull=stop;
    pet.classList.remove('done');
    window.addEventListener('touchstart',extra,{capture:true,passive:true})
 },{passive:true});
 host.addEventListener('touchmove',e=>{
    if(!finger)return;
    const t=e.touches[0];
    if(e.touches.length!==1||!e.cancelable||t.identifier!==finger.id||
        !allowed()||UI.visit!==finger.visit)return stop();
    const dy=t.clientY-finger.y,dx=Math.abs(t.clientX-finger.x);
    if(dy<0||dx>Math.max(9,dy*.84))return stop();
    if(dy<=0)return;
    e.preventDefault();
    finger.amount=Math.min(1,dy/92);
    if(!finger.quiet){
       pet.classList.add('visible');
       pet.style.setProperty('--peek',finger.amount)
    }
 },{passive:false});
 host.addEventListener('touchcancel',stop,{passive:true});
 host.addEventListener('touchend',e=>{
    if(!finger)return;
    const f=finger;
    stop();
    if(f.amount<1||e.touches.length||e.changedTouches[0]?.identifier!==f.id||
        f.visit!==UI.visit||!allowed())return;
    Life.day=today();Health.tick();UI.render();
    if(Stage.ok)Stage.env(1);
    if(f.quiet||Life.reduced())return toast('已更新今天的生活');
    clearTimeout(Life.peekEnd);
    pet.classList.add('done');
    Life.peekEnd=setTimeout(()=>pet.classList.remove('done'),600)
 },{passive:true})
};
