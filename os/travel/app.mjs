// 旅行（os/Travel.html）：世界、地圖、遊記、行跡四個分頁的外框與操作
import {W,Y,S,sp,h,set,$,root,ic,face,char,nameOf,loadChars,openSheet,closeSheet,sheetOpen,toast,night,reduced,lite,dayText} from './cx.mjs';
import * as store from './store.mjs';
import * as engine from './engine.mjs';
import * as trips from './trips.mjs';
import * as steps from './steps.mjs';
import * as worlds from './worlds.mjs';
import {places,search,nearest,region,coordText} from './geo.mjs';
import {STYLES,style} from './styles.mjs';
import {MapStage} from './map.mjs';

const dock=$('#tv-dock'),rail=$('#tv-rail'),stage=$('#tv-stage');
let map=null,leaving='',mapErr='';
const wide=()=>root.clientWidth>=900;
const find=t=>search(S.places,t,40);

// ---- 地圖 ----
function renderRail() {
  set(rail,h`<button class="wk-round" data-a="search" aria-label="搜尋城市">${ic('search')}</button><button class="wk-round" data-a="style" aria-label="地圖樣式">${ic('brush')}</button>
    <button class="wk-round" data-a="in" aria-label="放大">${ic('plus')}</button><button class="wk-round" data-a="out" aria-label="縮小">${ic('minus')}</button>
    ${map?.isFlat&&map.hasGlobe?h`<button class="wk-round" data-a="globe" aria-label="回到地球儀">${ic('globe')}</button>`:''}`);
  fit();
}
const at=(a,b)=>a.zh===b.zh||Math.abs(a.lat-b.lat)<.06&&Math.abs(a.lng-b.lng)<.06;
function pins() {
  if (!map) return;
  const by=[];
  for (const t of store.trips()) {
    if (t.city.lat==null) continue;
    const p=by.find(x=>at(x,t.city));
    if (p) p.n++;else by.push({...t.city,n:1,mark:t.status==='done'?'':'…'});
  }
  const s=Y.list().slice(-400),seen=new Set(),dots=[];
  for (const x of s.reverse()) {const k=x.lat.toFixed(2)+','+x.lng.toFixed(2);if (!seen.has(k)) {seen.add(k);dots.push({lat:x.lat,lng:x.lng,kind:'step',zh:x.city,color:'#3f8f84'});}}
  map.pins=dots.concat(by);map.dirty();
}
export function renderDock() {
  const c=S.city,all=store.trips();
  root.classList.toggle('has-city',!!c);
  if (c) {
    const here=all.filter(t=>t.city.lat!=null&&at(t.city,c)),walked=Y.list().filter(s=>Math.abs(s.lat-c.lat)<.5&&Math.abs(s.lng-c.lng)<.5&&s.city===c.zh).length;
    set(dock,h`<div class="wk-card tv-dock"><button class="tv-x" data-a="unpick" aria-label="關掉">${ic('x')}</button>
      <p class="tv-meta">${[region(c.iso),c.en].filter(Boolean).join(' · ')}</p><h2>${c.zh||'這裡'}</h2><p class="tv-small">${coordText(c.lat,c.lng)}${walked?'　你在這裡記過 '+walked+' 筆':''}</p>
      ${here.length?h`<div class="tv-here">${here.slice(0,8).map(t=>h`<button data-a="open" data-id="${t.id}">${face(t.cid,30,t.name)}<span>${nameOf(t)}<em>${t.year!=null?trips.whenText(t):dayText(t.at)}</em></span></button>`)}</div>`:''}
      <button class="wk-btn tv-wide" data-a="depart">去${c.zh||'這裡'}旅行</button>${worlds.cityAt(c)?h`<button class="wk-btn-ghost tv-wide tv-w3d" data-a="w-city" data-id="${worlds.cityAt(c).id}">走進 3D 城市</button>`:''}</div>`);
  } else {
    const done=all.filter(t=>t.status==='done'),cities=new Set(done.map(t=>t.city.zh)).size,going=all.find(t=>t.status!=='done'),last=done[0];
    set(dock,h`<div class="wk-card tv-dock">${mapErr?h`<p class="tv-err">${mapErr} <button class="tv-link" data-a="reload">再載一次</button></p>`:''}
      ${leaving?h`<p class="tv-meta">${leaving}</p>`:''}
      ${going?h`<button class="tv-go" data-a="open" data-id="${going.id}">${face(going.cid,44,going.name)}<span><b>${nameOf(going)}${going.city.zh?'在'+going.city.zh:''}</b><em>${engine.busy(going.id)==='plan'?'正在排行程…':engine.busy(going.id)==='write'?'正在寫遊記…':going.err?'停在半路，點進來接著走':going.mode==='together'&&going.stops.some(s=>s.text)?'在等你說話':'還沒寫完，點進來接著走'}</em></span>${ic('back')}</button>`
      :last?h`<p class="tv-meta">一起收集了 ${cities} 座城市</p><button class="tv-go" data-a="open" data-id="${last.id}">${face(last.cid,44,last.name)}<span><b>${nameOf(last)}的${last.city.zh}</b><em>${last.card||last.stops[0]?.text||''}</em></span>${ic('back')}</button>`
      :h`<h2>想讓 TA 去哪裡？</h2><p class="tv-p">撥一撥${map&&!map.hasGlobe?'地圖':'地球儀'}挑座城市，或讓 TA 自己決定。回來會寫遊記，還有一張紀念卡。</p>`}
      <button class="wk-btn tv-wide" data-a="depart">讓 TA 去旅行</button></div>`);
  }
  fit();
}
function fit() {   // 底下的卡片蓋住多少，地球就往上讓多少
  if (!map) return;
  const b=stage.getBoundingClientRect(),d=dock.getBoundingClientRect(),t=$('.tv-tabs').getBoundingClientRect(),pad=wide()?[24,24,24,24]:[Math.max(0,t.bottom-b.top),8,Math.max(20,b.bottom-d.top+4),8];
  const r=rail.getBoundingClientRect(),block=r.width?[r.left-b.left-4,r.top-b.top-4,r.right-b.left+30,r.bottom-b.top+4]:null;
  if (String(map.pad)!==String(pad)||String(map.block)!==String(block)) {map.pad=pad;map.block=block;map.dirty();}
}
function pick(p,fly=true) {
  S.city=p?{zh:p.zh,en:p.en||'',iso:p.iso||'',lat:p.lat,lng:p.lng}:null;
  if (map) {map.pick=S.city;}
  renderDock();
  if (p&&fly&&map) map.fly(p.lat,p.lng,Math.max(map.z,map.hasGlobe?1.5:4));else map?.dirty();
}
function tapped(o) {
  if (o.pin) {
    if (o.pin.kind==='step') {const n=nearest(S.places,o.pin,80);return n?pick(n.place,false):show('steps');}
    return pick(o.pin,false);
  }
  if (o.place) return pick(o.place,false);
  if (!o.at) return S.city?pick(null):null;
  const n=nearest(S.places,o.at,Math.min(400,o.reach));
  if (n) pick(n.place,false);else if (S.city) pick(null);
}
async function startMap() {
  mapErr='';
  try {
    S.places=await places();
    if (!map) {map=new MapStage(stage,{places:S.places,onTap:tapped,onMode:f=>{stage.setAttribute('aria-label',(f?'平面地圖。':'地球儀。')+'用手指撥動，或用方向鍵移動、加減鍵放大縮小');renderRail();},reduced,lite});stage.map=map;}
    map.styleId=trips.styleNow();map.night=night();map.s=style(map.styleId,map.night);
    const t=store.trips().find(x=>x.city.lat!=null);
    fit();if (!map.hasGlobe) map.z=Math.max(map.zmin(),1.2);
    if (t) {map.lat=t.city.lat*.7+6;map.lng=t.city.lng;}
    pins();await map.load();
    if (!reduced()&&map.hasGlobe) {const l=map.lng;map.lng=l-46;map.fly(map.lat,l,map.z,1500);}
    stage.classList.add('on');
  } catch (e) {console.warn('[travel] map',e);mapErr='地圖沒有載到。';}
  renderRail();renderDock();
}
function styleSheet() {
  const now=trips.styleNow();
  const s=openSheet(h`<h2 class="tv-h2">地圖樣式</h2><div class="tv-styles" role="radiogroup" aria-label="地圖樣式">${STYLES.map(x=>{const c=style(x.id,night());return h`<button type="button" role="radio" aria-checked="${x.id===now}" data-st="${x.id}"><i style="--a:${c.sea};--b:${c.land};--c:${c.edge==='#00000000'?c.land:c.edge};--d:${c.dot}" class="st-${x.id}"></i><span>${x.name}</span></button>`;})}</div>
    <p class="tv-small">海岸線取自公有領域的 Natural Earth，只有海岸線、大湖和城市位置，沒有街道，也不畫國界。</p>`,{label:'地圖樣式'});
  $('.tv-styles',s).onclick=e=>{const b=e.target.closest('[data-st]');if (!b) return;store.set('style',b.dataset.st);s.querySelectorAll('[data-st]').forEach(x=>x.setAttribute('aria-checked',x===b));map?.setStyle(b.dataset.st,night());};
}
function searchSheet() {
  const s=openSheet(h`<h2 class="tv-h2">找一座城市</h2><input class="wk-input tv-wide" type="search" id="tv-q" autocomplete="off" placeholder="中文或英文都可以" aria-label="城市名"><div class="tv-list" id="tv-ql"></div>`,{label:'找城市',wide:true});
  const i=$('#tv-q',s),l=$('#tv-ql',s),r=()=>set(l,h`${trips.cityRows(find(i.value),'city')}`);
  i.oninput=r;r();i.focus();
}
function moreSheet() {
  const auto=store.setting('auto')||{};
  openSheet(h`<h2 class="tv-h2">TA 自己挑日子出發</h2><p class="tv-p">打開這一頁時，如果離上次夠久，TA 會自己出門，回來寫好遊記。最快兩天後第一次出發，之後每位至少隔七天。每趟用兩次 AI；沒打開這一頁就不會發生。</p>
    ${S.chars?.length?h`<ul class="tv-who">${S.chars.map(c=>h`<li><div>${face(c.id,38)}<b>${c.name}</b><button class="wk-switch" role="switch" aria-checked="${!!auto[c.id]}" aria-label="${c.name}自己出發" data-a="auto" data-id="${c.id}"></button></div></li>`)}</ul>`:h`<p class="tv-small">${S.charErr||'還沒有角色。'}</p>`}
    <h2 class="tv-h2 gap">這一頁怎麼存</h2><p class="tv-p">遊記的文字跟著你的雲端存檔走。照片放在相簿的旅行相冊。行跡只在這台裝置。</p>`,{label:'更多'});
}

// ---- 分頁 ----
function show(tab) {
  S.tab=tab;root.dataset.tab=tab;
  for (const b of root.querySelectorAll('[role=tab]')) {const on=b.dataset.tab===tab;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;}
  $('#tv-worlds').hidden=tab!=='worlds';$('#tv-log').hidden=tab!=='log';$('#tv-steps').hidden=tab!=='steps';
  if (tab==='worlds') worlds.render();
  if (tab==='log') trips.renderLog();
  if (tab==='steps') steps.render();
  if (tab==='map') {renderDock();map?.resize();}
}
function refresh(id) {
  if (S.open===id) trips.renderPage();
  if (S.tab==='log'&&!S.open) trips.renderLog();
  if (S.tab==='map'||wide()) renderDock();
  pins();
  const t=store.trip(id);
  if (t?.city.lat!=null&&engine.busy(id)==='write'&&map&&!S.open) map.fly(t.city.lat,t.city.lng,map.hasGlobe?1.7:4,1400);
}
engine.onTrip(refresh);
steps.onSteps(()=>{pins();if (S.city) renderDock();});

const TRIP=new Set(['close','go','shoot','mine','card','savecard','cardshare','cardalbum','diary','walk','mem','del']);
const STEP=new Set(['locate','tog','step','share','export','import','wipe','s-photo','s-nophoto','s-cut','s-join','s-send','s-del']);
root.addEventListener('click',async e=>{
  const tab=e.target.closest('[role=tab]');if (tab) return show(tab.dataset.tab);
  const b=e.target.closest('[data-a]');if (!b||b.disabled) return;
  const a=b.dataset.a;
  try {
    if (TRIP.has(a)) {if (await trips.pageAction(a,b)==='closed') {show(S.tab);pins();}return;}
    if (STEP.has(a)) return await steps.action(a,b);
    if (a.startsWith('w-')) return await worlds.action(a,b,{show,map:c=>{show('map');pick(c);}});
    if (a.startsWith('d-')) return void await trips.departAction(a,b,find);
    if (a==='back') return W.back();
    if (a==='more') return moreSheet();
    if (a==='open') return trips.openTrip(b.dataset.id);
    if (a==='who') {S.who=b.dataset.id;return trips.renderLog();}
    if (a==='depart') return await trips.openDepart(S.tab==='map'?S.city:null);
    if (a==='ai') {closeSheet();return W.go('AI.html');}
    if (a==='search') return searchSheet();
    if (a==='style') return styleSheet();
    if (a==='in') return map?.glide(1.7);
    if (a==='out') return map?.glide(1/1.7);
    if (a==='globe') return map?.home();
    if (a==='unpick') return pick(null);
    if (a==='reload') return startMap();
    if (a==='city') {closeSheet();return pick(S.places[+b.dataset.id]);}
    if (a==='auto') {const on=b.getAttribute('aria-checked')!=='true';store.change(s=>{s.set.auto={...s.set.auto};if (on) s.set.auto[b.dataset.id]=Date.now()-5*864e5;else delete s.set.auto[b.dataset.id];});b.setAttribute('aria-checked',on);}
  } catch (x) {console.warn('[travel]',x);toast(x?.why==='newer'?'存檔是比較新的版本寫的。更新餘溫以後再試。':/[一-鿿]/.test(x?.message||'')?x.message:'沒有成功，等一下再試。');}
});
root.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target.dataset.form;
  if (f==='depart') {const t=trips.submitDepart();if (t) trips.openTrip(t.id);}
  if (f==='step') steps.submitStep(e.target);
  if (f==='say') {const id=S.open,t=store.trip(id),v=$('#tv-say').value,last=t.stops.every(s=>s.text);engine.say(id,v);$('#tv-say').value='';if (last) engine.finish(id);else engine.advance(id);if (S.open===id) trips.renderPage();}
});
$('[role=tablist]').addEventListener('keydown',e=>{
  const l=[...root.querySelectorAll('[role=tab]')],i=l.indexOf(document.activeElement),n={ArrowRight:1,ArrowLeft:-1}[e.key];
  if (i<0||!n) return;const t=l[(i+n+l.length)%l.length];show(t.dataset.tab);t.focus();e.preventDefault();
});
document.addEventListener('keydown',e=>{if (e.key==='Escape'&&S.open&&!sheetOpen()) {trips.closeTrip();show(S.tab);}});
new ResizeObserver(fit).observe(dock);
// 換配色時地圖跟著換
new MutationObserver(()=>{if (map&&map.night!==night()) map.setStyle(trips.styleNow(),night());}).observe(document.documentElement,{attributes:true,attributeFilter:['class','data-wos-tone']});
addEventListener('storage',e=>{
  if (e.key===store.KEY) {pins();S.open?trips.renderPage():show(S.tab);}
  if (e.key===Y.KEY&&S.tab==='steps'&&!sheetOpen()) steps.render();
});

function start() {
  try {store.read();} catch {set($('#tv-main'),h`<header class="tv-top"><button class="wk-round" data-a="back" aria-label="返回">${ic('back')}</button><h1>旅行</h1><i></i></header><div class="tv-empty"><h2 class="tv-h2">先更新餘溫</h2><p class="tv-p">這份旅行存檔是比較新的版本寫的。為了不弄壞它，這裡先不打開。</p></div>`);return;}
  show(S.tab);renderRail();renderDock();
  startMap();
  loadChars().then(()=>{
    show(S.tab);if (S.open) trips.renderPage();
    const c=engine.dueToLeave();
    if (!c||!W.live) return;
    engine.route(c.id).then(r=>{
      if (r.mode==='demo'||engine.dueToLeave()?.id!==c.id) return;
      const t=engine.create({who:c,city:null,year:null,together:false,wish:'',photos:false});
      leaving=sp(c.name).trimStart()+'自己收好行李出門了';engine.advance(t.id);
    }).catch(()=>{});
  });
}
start();
W.onVisibility?.(on=>{if (on&&S.tab==='worlds') worlds.render();if (on&&S.tab==='map') map?.dirty();if (on&&S.open) trips.renderPage();});
