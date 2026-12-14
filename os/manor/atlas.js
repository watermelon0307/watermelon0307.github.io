// Fixed camera. Each floor is rendered from the same GLBs as Space by
// tools/blender/space/panels.py. Coordinates are percentages of that cutaway.
import * as store from '../space-store.js';
import {createSky} from './sky.js';
import {portrait,portraitURL,portraitSpots} from './portraits.js';
import {shortcut,editor,updateLinks} from './shortcuts.js';

const houses = [
  {id:'ocean', dir:'ocean', name:'深海夢遊', en:'Ocean Dream', intro:'深藍夢境',
    titles:['海底觀景閣樓','深海夢遊','珊瑚花園','沉船寶物收藏室'],
    attic:[[23,49,'望遠鏡'],[50,26,'相片牆'],[83,58,'窗邊臥榻']],
    main:[[17,53,'書桌'],[43,48,'貝殼沙發'],[79,51,'水族箱']], size:[615,707,693,740]},
  {id:'vapor',dir:'vapor', name:'蒸氣夢境', en:'Vapor Dream', intro:'蒸汽夢境',
    titles:['玻璃穹頂閣樓','蒸氣夢境','霓虹雲上花園','懸浮雕塑收藏室'],
    attic:[[27,37,'書櫃'],[49,35,'霓虹相框'],[82,55,'懶人椅']],
    main:[[17,51,'書桌'],[43,48,'雲朵沙發'],[77,57,'流體雕塑']],size:[633,719,692,740]},
  {id:'christmas',dir:'christmas', name:'聖誕雪屋', en:'Christmas Chalet', intro:'冬日奇蹟之樹',
    titles:['星空閣樓','聖誕雪屋','雪地庭院','禮物倉庫'],
    attic:[[22,53,'望遠鏡'],[46,31,'心願牆'],[81,48,'窗邊臥榻']],
    main:[[18,66,'畫架'],[43,54,'紅絨沙發'],[74,59,'聖誕樹']],size:[594,838,651,740]},
  {id:'valentine',dir:'chocolate', name:'巧克力信屋', en:'Chocolate Letters',intro:'巧克力情書',
    titles:['信件閣樓','巧克力信屋','糖果花園露台','可可收藏室'],
    attic:[[24,39,'書櫃'],[48,31,'情書牆'],[83,56,'奶油臥榻']],
    main:[[18,57,'畫架'],[43,46,'可可沙發'],[75,55,'巧克力噴泉']],size:[594,707,646,740]},
  {id:'gothic',dir:'rose', name:'薔薇夜宴', en:'Rose Nocturne',intro:'薔薇夜宴',
    titles:['月光閣樓','薔薇夜宴','月下薔薇園','古董收藏室'],
    attic:[[23,62,'八音盒'],[49,31,'月光相框'],[83,53,'天鵝絨臥榻']],
    main:[[18,58,'畫架'],[43,47,'絲絨沙發'],[68,55,'玻璃薔薇']],size:[594,707,588,740]}
];
const floors=['attic','main','garden','cellar'];
const labels=['閣樓','主屋','花園','地下收藏室'];
const weathers={clear:'晴朗',rain:'細雨',snow:'飄雪',fog:'薄霧',storm:'大雨'};
const icons={
  clear:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  fair:'<path d="M5 11a4.5 4.5 0 1 1 8-4M8 1v1M3 3l1 1M1 8h1M14 2l-1 1M6 20a4 4 0 1 1 .6-8 6 6 0 0 1 11.3 1 3.5 3.5 0 1 1 0 7Z"/>',
  night:'<path d="M20.8 14.6A9.1 9.1 0 0 1 9.4 3.2a9.1 9.1 0 1 0 11.4 11.4Z"/>',
  rain:'<path d="M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11.4 1A3.6 3.6 0 1 1 18 14M9 14l-2 4m7-4-3 7m7-4-2 4"/>',
  storm:'<path d="M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11.4 1A3.6 3.6 0 1 1 18 14m-4-4-6 6h5l-2 6 6-7h-5z"/>',
  snow:'<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M17 19l-1-4 4-1M4 14l4 1-1 4M20 10l-4-1 1-4"/>',
  fog:'<path d="M4 5h16M2 10h11m4 0h5M4 15h16M6 20h12"/>',
  follow:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/>'
};
const svg=i=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[i]+'</svg>';
const $=sel=>document.querySelector(sel);
const root=$('#atlas'),stage=$('#stage'),board=$('#board'),panel=$('#panel');
const sky=createSky($('#sky'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const quiet=()=>reduced.matches||document.documentElement.classList.contains('wk-lite');
const byId=id=>houses.find(h=>h.id===id);
let requested=byId(new URLSearchParams(location.search).get('room'));
const cycle=(i,n)=>(i+n)%n;
const art=(h,level,dark)=>'manor/houses/'+h.dir+'-'+floors[level]+(dark?'-night':'')+'.webp';

function introHouse(){
  let theme=window.WOS?.host?.dreamTheme;
  if(!theme)try{theme=JSON.parse(localStorage.getItem('warmth.intro.settings'))?.theme;}catch{}
  if(theme==='auto'){
    const now=new Date(),m=now.getMonth()+1,d=now.getDate();
    theme=(m===11&&d>=25)||m===12||(m===1&&d<=6)?'christmas':
      m===2&&d<=15?'valentine':m===10&&d>=18?'gothic':'abyss';
  }
  return byId(theme==='amethyst'?'vapor':theme)||houses[0];
}
function darkNow(){
  const {time}=store.get(),hour=new Date().getHours();
  return time==='night'||(time==='auto'&&(hour<6||hour>=18));
}
function save(patch){
  store.set(patch);
  store.save(true);
}
let house=requested||byId(store.get().atlasRoom)||introHouse();
const SALON=-2, HOUSE=-1;
let floor=SALON,night=darkNow(),panelKind='',drag=null,blocked=false;
const weatherNow=()=>Object.hasOwn(weathers,store.get().weather)?store.get().weather:'clear';
let weather=weatherNow();
let visible=true,viewer,loading;
async function showInterior(node,step){
  if(!node){viewer?.detach();return;}
  const stage=$('#render-state');
  stage.textContent='載入 3D…';
  try{
    loading??=import('./rooms-3d.js').then(m=>m.roomStage());
    viewer=await loading;
    if(!node.isConnected||node.closest('[inert]'))return;
    viewer.pause(!visible);
    await viewer.mount(node,house.id,night,quiet(),step);
    if(node.isConnected&&!node.closest('[inert]')){
      stage.textContent=node.querySelector('.room-view:not([hidden])')?'即時 3D':'平面預覽 · 3D 暫不可用';
    }
  }catch(error){
    // The original art and real links stay usable without WebGL.
    if(error.name!=='AbortError'&&node.isConnected&&!node.closest('[inert]')){
      stage.textContent='平面預覽 · 無法載入 3D';
      console.warn('無法啟動立體場景',error);
    }
  }
}

// Profile keys keep a user's mappings separate by house and by floor.
function sceneKey(h=house){
  return h.id+'/'+(floors[floor]||'salon');
}
function choicesFor(h=house){
  return store.get().atlasLinks?.[sceneKey(h)];
}
function spotsForScene(){
  if(floor<0)return portraitSpots(house);
  const rooms=[
    house.attic,
    house.main,
    [[16,43,'寵物屋'],[43,50,'庭院鐘'],[72,27,'長椅']],
    [[22,36,'木梯'],[44,64,'寶箱'],[75,35,'收藏櫃']]
  ];
  const sources=[
    [house.id==='gothic'?'Music.dc':'Read',house.id==='valentine'?'Letters.dc':'Album','Dream'],
    [house.main[0][2]==='畫架'?'Paint':'Diary.dc','Main.dc','Music.dc'],
    ['Pet','Clock.dc','Mood.dc'],
    ['Memory','Letters.dc','Favorites']
  ];
  return rooms[floor].map(([x,y,object],i)=>({x,y,object,source:sources[floor][i]}));
}
function persistLinks(mapping){
  const profiles={...store.get().atlasLinks};
  if(Object.keys(mapping).length)profiles[sceneKey()]=mapping;
  else delete profiles[sceneKey()];
  save({atlasLinks:profiles});
  updateLinks(board.lastElementChild,mapping);
}
function showLabels(show){
  root.classList.toggle('bare',!show);
  $('#labels').setAttribute('aria-pressed',show);
}
function stairs(){
  let treads='',rails='';
  for(let i=0;i<36;i++){
    const y=i*4, x=26+Math.sin(i*.42)*20;
    treads+='<path d="M26 '+y+'H'+x.toFixed(1)+'"/>';
    rails+=(i?'L':'M')+x.toFixed(1)+','+(y-9)+' ';
  }
  return '<svg class="stairs" viewBox="0 0 52 149" aria-hidden="true"><path d="M0 0h26v143H0"/>'+treads+
    '<path d="'+rails+'"/></svg><svg class="ladder" viewBox="0 0 24 100" aria-hidden="true"><path d="M2 0v100M22 0v100M2 8h20M2 20h20M2 32h20M2 44h20M2 56h20M2 68h20M2 80h20M2 92h20"/></svg>';
}
const stairArt=stairs();
function overview(){
  return '<div class="stack">'+stairArt+labels.map((title,i)=>
    '<button class="storey" data-floor="'+i+'" aria-label="進入'+title+'，'+house.titles[i]+'">'+
    '<img draggable="false" src="'+art(house,i,night)+'" alt="">'+
    '<span class="tag"><b>'+title+'</b><small>'+house.titles[i]+'</small></span></button>').join('')+'</div>';
}
function room(){
  const choices=choicesFor();
  const spots=spotsForScene().map(spot=>({...spot,...shortcut(spot.source,choices)}));
  return '<div class="focus"><h2>'+house.titles[floor]+'</h2><div class="mini" style="--ratio:'+(1000/house.size[floor])+'">'+
    '<img draggable="false" src="'+art(house,floor,night)+'" alt="'+labels[floor]+'">'+
    spots.map(({x,y,object,href,name,source},i)=>'<a class="spot" data-source="'+source+'" data-object="'+object+'" href="'+href+'" style="top:'+y+'%;left:'+x+'%" aria-label="'+object+'，開啟'+name+'"><i>'+(i+1)+'</i></a>').join('')+
    '</div><nav class="actions" aria-label="家具功能">'+spots.map(({href,object,name,source},i)=>
      '<a data-source="'+source+'" data-object="'+object+'" href="'+href+'"><i>'+(i+1)+'</i><small>'+object+'</small><b>'+name+'</b></a>').join('')+'</nav></div>';
}
function animate(el,frames,duration){
  if(!quiet()&&el.animate)return el.animate(frames,{duration,easing:'cubic-bezier(.2,.76,.16,1)'});
}
function changeBoard(direction){
  const old=board.lastElementChild;
  const next=document.createElement('div');
  next.className='frame';
  next.innerHTML=floor===SALON?portrait(house,choicesFor()):floor===HOUSE?overview():room();
  const slide=direction&&next.querySelector('.salon')&&old?.querySelector('.salon');
  if(old){
    old.inert=true;
    old.setAttribute('aria-hidden','true');
    const start=old.style.transform||'none';
    const end=slide?-direction*100:-direction*35;
    const anim=animate(old,[{opacity:1,transform:start},{opacity:slide?1:0,transform:'translateX('+end+'%)'}],slide?460:270);
    if(anim)anim.onfinish=()=>old.remove();else old.remove();
  }
  board.append(next);
  showInterior(next.querySelector('.portrait,.stack,.mini'),direction);
  if(slide){
    const offset=old.style.transform||'translateX(0px)';
    animate(next,[{transform:offset+' translateX('+direction*100+'%)'},{transform:'translateX(0px)'}],460);
  }else animate(next,[{opacity:0,transform:'translateX('+direction*25+'%)'},{opacity:1,transform:'none'}],380);
}
board.addEventListener('webglcontextlost',()=>{
  $('#render-state').textContent='平面預覽 · 3D 已中斷';
},true);
board.addEventListener('webglcontextrestored',()=>{
  requestAnimationFrame(()=>{
    if(board.querySelector('.frame:not([inert]) .room-view:not([hidden])')){
      $('#render-state').textContent='即時 3D';
    }
  });
},true);
function paint(direction=0){
  const relight=floor===SALON&&root.dataset.room===house.id&&board.lastElementChild?.querySelector('.portrait .room-view');
  root.dataset.room=house.id;
  root.dataset.night=night;
  root.dataset.weather=weather;
  root.classList.toggle('immersive',floor===SALON);
  $('#name').textContent=house.name;
  $('#edition').textContent=house.en.toUpperCase();
  $('#clock').innerHTML=svg(night?'night':'clear')+(night?'夜間':'日間');
  $('#clock').setAttribute('aria-label',night?'切換日間模式':'切換夜間模式');
  $('#weather').innerHTML=svg(weather==='clear'?'fair':weather);
  $('#weather').setAttribute('aria-label','調整天氣，目前'+weathers[weather]);
  $('#positions').innerHTML=floor<0?
    houses.map((h,i)=>'<button aria-label="'+h.name+'" data-theme-index="'+i+'" aria-current="'+(h===house)+'"></button>').join(''):
    labels.map((s,i)=>'<button class="level" data-floor="'+i+'" aria-current="'+(i===floor)+'">'+s+'</button>').join('');
  $('#line').textContent=floor===SALON?'左右滑動換房間 · 點家具開啟功能':floor===HOUSE?'整棟剖面 · 點樓層進入，左右滑動換主題':'左右滑動換樓層 · 點家具開啟功能';
  for(const el of stage.querySelectorAll('.arrow')){
    el.setAttribute('aria-label',(el.dataset.step==='1'?'下一':'上一')+(floor<0?'張地圖':'層'));
  }
  if(relight)viewer.light(night);else changeBoard(direction);
  if(!relight&&floor===SALON&&!navigator.connection?.saveData){
    for(const delta of [-1,1]){
      const neighbor=new Image();
      neighbor.fetchPriority='low';
      neighbor.src=portraitURL(houses[cycle(houses.indexOf(house)+delta,houses.length)]);
    }
  }
  sky.set(house.id,night,weather,quiet());
}
function move(step){
  if(floor<0)choose(houses[cycle(houses.indexOf(house)+step,houses.length)],step);
  else {floor=cycle(floor+step,floors.length);paint(step);}
}
function choose(h,dir=0,follow=false){
  // A deep link sets the initial room. Retire it once the user chooses a
  // different source so refreshing won't undo their choice.
  if(requested){
    const url=new URL(location.href);
    url.searchParams.delete('room');
    history.replaceState(history.state,'',url);
    requested=null;
  }
  house=h;save({atlasRoom:follow?'':h.id});
  paint(dir);
}
function closeOrBack(){
  if(panel.open)panel.close();
  else if(floor!==SALON){floor=floor===HOUSE?SALON:HOUSE;paint();}
  else window.WOS.back();
}

function segments(key,items,mode=''){
  return '<div class="segments '+mode+'">'+Object.entries(items).map(([id,label])=>
    '<button data-pref="'+key+'" data-value="'+id+'" aria-pressed="'+(store.get()[key]===id)+'">'+
      (key==='weather'?svg(id):'')+label+'</button>').join('')+'</div>';
}
function options(kind){
  panelKind=kind;
  $('#panel-title').textContent={themes:'地圖主題',weather:'天氣與時間',more:'地圖設定',shortcuts:'家具捷徑'}[kind];
  const s=store.get(),following=!s.atlasRoom&&!requested;
  let html='';
  if(kind==='themes'){
    html='<button class="option" data-follow aria-pressed="'+following+'">'+svg('follow')+
      '<span><b>跟隨開場主題</b><small>目前對應 '+introHouse().name+'</small></span></button>'+
      houses.map((h,i)=>'<button class="option" data-theme-index="'+i+'" aria-pressed="'+(h===house&&!following)+'">'+
        '<img src="'+portraitURL(h)+'" alt=""><span><b>'+h.name+'</b><small>'+h.intro+' · '+h.en+'</small></span></button>').join('');
  }else if(kind==='shortcuts'){
    const scope=floor<0?'全景房間':labels[floor];
    html='<p class="map-scope">'+house.name+' · '+scope+'</p><p>選擇點按每件家具時要開啟的功能。變更會自動儲存。</p>'+
      editor(spotsForScene(),choicesFor())+
      '<div class="map-buttons"><button id="defaults">還原此景預設</button><button data-panel="more">完成</button></div>';
  }else if(kind==='weather'){
    html='<p>天氣</p>'+segments('weather',weathers,'weather')+'<p>時間</p>'+segments('time',{auto:'隨本地時間',day:'日間',night:'夜間'})+
      '<p>時間與天氣也會套用到裝修模式。</p>';
  }else{
    html='<p>'+(floor!==SALON?'樓層剖面':board.querySelector('.room-view:not([hidden])')?'即時 3D 房間':'靜態場景')+' · 左右滑動切換</p><p>開場動畫結束後前往</p>'+segments('start',{phone:'主畫面',atlas:'主題地圖',room:'自由裝修'})+
      '<button class="option" data-panel="shortcuts">'+svg('follow')+'<span><b>家具捷徑</b><small>自訂'+(floor<0?'全景房間':labels[floor])+'的功能入口</small></span></button>'+
      '<button data-follow class="option" aria-pressed="'+following+'"><span><b>跟隨開場主題</b><small>滑到其他地圖時會記住新的選擇</small></span></button>'+
      '<a class="option" href="Manor.html"><span><b>餘溫宅邸 ↗</b><small>探索其他可走動的房間</small></span></a>'+
      '<a class="option" href="Space.html?room='+house.id+'"><span><b>自由裝修 ↗</b><small>旋轉視角、擺放家具</small></span></a>';
  }
  $('#choices').innerHTML=html;
  if(!panel.open)panel.showModal();
  if(kind==='shortcuts')panel.scrollTop=0;
}

panel.addEventListener('change',e=>{
  const select=e.target.closest('select[data-source]');
  if(!select)return;
  const {source}=select.dataset;
  const next={...choicesFor()};
  const {app}=shortcut(source,{[source]:select.value});
  if(app===source)delete next[source];else next[source]=app;
  persistLinks(next);
});

root.addEventListener('click',e=>{
  const el=e.target.closest('button,a');
  if(!el){
    if(e.target.matches('.room-view')){
      viewer?.pick(e.clientX,e.clientY)?.click();
      return;
    }
    if(e.target===panel){
      const r=panel.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
    }
    return;
  }
  const d=el.dataset;
  if(el.matches('a')){if(panel.open)panel.close();return;}
  if(d.panel)options(d.panel);
  else if(el.id==='defaults'){persistLinks({});options('shortcuts');}
  else if(el.id==='close')panel.close();
  else if(el.id==='leave')closeOrBack();
  else if(el.id==='clock'){
    night=!night;save({time:night?'night':'day'});paint();
  }else if(el.id==='labels'){
    const show=root.classList.contains('bare');
    showLabels(show);save({atlasLabels:show});
  }else if('step' in d)move(Number(d.step));
  else if('themeIndex' in d){
    if(panel.open)panel.close();
    choose(houses[Number(d.themeIndex)],Math.sign(Number(d.themeIndex)-houses.indexOf(house)));
  }else if('follow' in d){
    panel.close();choose(introHouse(),0,true);
  }else if(d.pref){
    save({[d.pref]:d.value});
    if(d.pref==='time'){night=darkNow();paint();}
    if(d.pref==='weather'){
      weather=d.value;root.dataset.weather=weather;sky.set(house.id,night,weather,quiet());
      $('#weather').innerHTML=svg(weather==='clear'?'fair':weather);
      $('#weather').setAttribute('aria-label','調整天氣，目前'+weathers[weather]);
    }
    options(panelKind);
    panel.querySelector('[data-pref="'+d.pref+'"][data-value="'+d.value+'"]').focus({preventScroll:true});
  }
});

stage.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  board.querySelector('.peek')?.remove();
  board.getAnimations().forEach(a=>a.cancel());
  blocked=false;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
});
stage.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!blocked&&Math.hypot(dx,dy)>7){
    blocked=true;
    stage.setPointerCapture(e.pointerId);
  }
  if(!blocked||quiet())return;
  if(!drag.axis)drag.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';
  if(drag.axis!=='x')return;
  viewer?.slide(dx/stage.clientWidth);
  if(floor===SALON){
    const step=dx<0?1:-1;
    if(drag.step!==step){
      drag.step=step;
      if(!drag.peek){
        drag.peek=document.createElement('div');
        drag.peek.className='frame peek';
        drag.peek.inert=true;
        board.prepend(drag.peek);
      }
      drag.peek.style.transform='translateX('+step*100+'%)';
      const neighbor=houses[cycle(houses.indexOf(house)+step,houses.length)];
      drag.peek.innerHTML=portrait(neighbor,choicesFor(neighbor));
    }
  }
  board.style.transform='translateX('+(floor===SALON?dx:Math.max(-120,Math.min(120,dx*.56)))+'px)';
});
function finishDrag(e){
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  viewer?.slide(0);
  const {axis,peek}=drag;
  drag=null;
  const from=board.style.transform;
  board.style.transform='';
  if(Math.hypot(dx,dy)>7)blocked=true;
  if(axis!=='y'&&e.type==='pointerup'&&Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)){
    peek?.remove();
    board.lastElementChild.style.transform=from;
    move(dx<0?1:-1);
  }else if(from){
    const anim=animate(board,[{transform:from},{transform:'none'}],210);
    if(anim)anim.onfinish=()=>peek?.remove();else peek?.remove();
  }
}
stage.addEventListener('pointerup',finishDrag);
stage.addEventListener('pointercancel',finishDrag);
// Touch releases the child's implicit capture when the stage takes over.
stage.addEventListener('lostpointercapture',e=>{if(e.target===stage)finishDrag(e);});
stage.addEventListener('click',e=>{
  if(blocked&&e.detail!==0){e.stopPropagation();e.preventDefault();}
},true);
stage.addEventListener('dragstart',e=>e.preventDefault());
window.addEventListener('keydown',e=>{
  if(panel.open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}
  if(e.key==='Escape'&&floor!==SALON)closeOrBack();
});
const oldBack=window.WOS.handleBack;
window.WOS.handleBack=()=>{if(panel.open||floor!==SALON){closeOrBack();return true;}return oldBack();};
function resume(){
  visible=true;
  const settings=store.get();
  const current=requested||byId(settings.atlasRoom)||introHouse();
  if(current!==house||night!==darkNow()||weatherNow()!==weather){
    house=current;night=darkNow();weather=weatherNow();paint();
  }
  showLabels(settings.atlasLabels!==false);
  updateLinks(board.lastElementChild,choicesFor());
  sky.pause(false);viewer?.pause(false);
}
function suspend(){visible=false;sky.pause(true);viewer?.pause(true);}
document.addEventListener('wos:hidden',suspend);
document.addEventListener('wos:shown',resume);
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
window.addEventListener('pagehide',e=>{suspend();if(!e.persisted)viewer?.dispose();});
window.addEventListener('pageshow',resume);
reduced.addEventListener('change',()=>{sky.set(house.id,night,weather,quiet());viewer?.reduce(quiet());});
setInterval(()=>{if(visible&&night!==darkNow()){night=darkNow();paint();}},60000);
showLabels(store.get().atlasLabels!==false);
paint();
