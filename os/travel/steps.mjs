// 行跡：按一次定位一次，只存這台裝置；自動併成一趟趟，也能自己拆開併回；要給 TA 看多少由使用者選
import {W,Y,S,sp as zh,h,set,$,ic,face,char,openSheet,closeSheet,ask,toast,dayText,hm,pad,pic,shrink,save} from './cx.mjs';
import {nearest,coordText} from './geo.mjs';
import {vignette} from './map.mjs';
import {styleNow} from './trips.mjs';

const el=$('#tv-steps');
let locating=0,open='',changed=()=>{};
export const onSteps=fn=>{changed=fn;};

// ---- 行跡的照片：自己的小資料庫，只在這台裝置 ----
let dbp;
const db=()=>dbp||=new Promise((ok,no)=>{const r=indexedDB.open('warmth-travel',1);r.onupgradeneeded=()=>r.result.createObjectStore('p');r.onsuccess=()=>ok(r.result);r.onerror=()=>{dbp=null;no(r.error);};});
const tx=async(mode,fn)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('p',mode),q=fn(t.objectStore('p'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error);});};
export const photoGet=id=>tx('readonly',s=>s.get(id)),photoPut=(id,b)=>tx('readwrite',s=>s.put(b,id)),photoDel=id=>tx('readwrite',s=>s.delete(id)),photoClear=()=>tx('readwrite',s=>s.clear());

const title=t=>t.cities.length?t.cities.join('、'):'沒有標城市的地方';
const span=t=>dayText(t.from)+(new Date(t.from).toDateString()===new Date(t.to).toDateString()?'':' 到 '+dayText(t.to));
export function render() {
  const steps=Y.list(),trips=Y.trips(steps).reverse(),lv=Y.levels();
  set(el,h`<div class="tv-col"><section class="wk-card tv-now"><h2 class="tv-h2">你走過的地方</h2>
      <p class="tv-p">按一次才定位一次，不會在背景追蹤。位置只存在這台裝置，不上傳，也不進雲端存檔。</p>
      <button class="wk-btn tv-wide" data-a="locate" ${locating?'disabled':''}>${ic('pin')}${locating?'正在定位…':'記下現在的位置'}</button>
      <p class="tv-err" id="tv-lerr" role="alert" hidden></p></section>
    ${trips.length?h`<div class="tv-trips">${trips.map((t,i)=>card(t,open?open===t.id:i===0))}</div>`:h`<p class="tv-none">還沒有行跡。到了想記住的地方，按上面那顆按鈕。</p>`}</div>
    <div class="tv-col"><section class="wk-card tv-share"><h2 class="tv-h2">讓 TA 知道</h2>
      <p class="tv-p">打開後，聊天時 TA 會知道你最近三筆行跡（兩週內），只有文字，沒有座標。街區和門牌是你自己填的字，沒填就停在城市。</p>
      ${S.chars===null?h`<p class="tv-small">讀取角色…</p>`:!S.chars.length?h`<p class="tv-small">${S.charErr||'還沒有角色。'}</p>`:h`<ul class="tv-who">${S.chars.map(c=>{const v=Y.shareOf(c.id);return h`<li><button data-a="share" data-id="${c.id}">${face(c.id,38)}<b>${c.name}</b><span class="${v?'on':''}">${v?'到'+Y.LVN[v]:'不給'}</span></button></li>`;})}</ul>`}
      ${lv.area||lv.door||!steps.length?'':h`<p class="tv-small">最近的行跡都還沒填街區和門牌，現在只能給到城市。點行跡可以補。</p>`}</section>
    <section class="wk-card tv-data"><h2 class="tv-h2">這份資料</h2><p class="tv-p">${steps.length?steps.length+' 筆，都在這台裝置上。換裝置或清除瀏覽器資料前，記得先匯出。':'現在是空的。'}</p>
      <div class="tv-two"><button class="wk-btn-ghost" data-a="export" ${steps.length?'':'disabled'}>${ic('down')}匯出</button><button class="wk-btn-ghost tv-danger" data-a="wipe" ${steps.length?'':'disabled'}>${ic('trash')}全部刪除</button></div>
      <button class="tv-link" data-a="import">匯入以前匯出的檔案</button></section></div>`);
  el.querySelectorAll('canvas[data-route]').forEach(route);
  el.querySelectorAll('img[data-sp]').forEach(i=>photoGet(i.dataset.sp).then(b=>{if (b) {i.src=URL.createObjectURL(b);i.onload=()=>URL.revokeObjectURL(i.src);} else i.remove();}).catch(()=>i.remove()));
}
const card=(t,on)=>h`<article class="wk-card tv-trip${on?' on':''}"><button class="tv-thead" data-a="tog" data-id="${t.id}" aria-expanded="${on}"><span><strong>${title(t)}</strong><em>${span(t)} · ${t.steps.length} 筆</em></span>${ic('back')}</button>
  ${on?h`<canvas data-route="${t.id}" width="900" height="420" role="img" aria-label="${title(t)}的路線，只有海岸線，沒有街道"></canvas>
  <ol>${t.steps.map((s,i)=>h`<li><button data-a="step" data-id="${s.id}"><time>${new Date(s.at).toDateString()===new Date(t.steps[Math.max(0,i-1)].at).toDateString()&&i?'':h`<i>${dayText(s.at)}</i>`}${hm(s.at)}</time><span><b>${[s.city,s.area].filter(Boolean).join('・')||'沒有標地名'}</b>${s.door?h`<em>${s.door}</em>`:''}${s.note?h`<p>${s.note}</p>`:''}</span>${s.photo?h`<img data-sp="${s.photo}" alt="這裡的照片">`:''}</button></li>`)}</ol>`:''}</article>`;
async function route(c) {
  const t=Y.trips().find(x=>x.id===c.dataset.route);if (!t) return;
  const la=t.steps.map(s=>s.lat),ln=t.steps.map(s=>s.lng),mid=a=>(Math.max(...a)+Math.min(...a))/2,lat=mid(la),lng=mid(ln);
  const sp=Math.max(2.6,(Math.max(...ln)-Math.min(...ln))*1.7,(Math.max(...la)-Math.min(...la))*4),g=c.getContext('2d'),W0=900,H0=420;
  let s;try {s=await vignette(g,W0,H0,{lat,lng,span:sp,styleId:styleNow(),night:document.documentElement.classList.contains('wk-night')});} catch {c.remove();return;}
  const R=Math.PI/180,k=W0/(sp*R),my=v=>-Math.log(Math.tan(Math.PI/4+v*R/2)),P=t.steps.map(p=>[W0/2+(p.lng-lng)*R*k,H0/2+(my(p.lat)-my(lat))*k]);
  g.strokeStyle=s.dot;g.lineWidth=4;g.setLineDash([3,10]);g.lineCap='round';g.beginPath();P.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.stroke();g.setLineDash([]);
  P.forEach((p,i)=>{const e=i===P.length-1;g.fillStyle='#fff';g.beginPath();g.arc(...p,e?15:10,0,7);g.fill();g.fillStyle=s.dot;g.beginPath();g.arc(...p,e?10:6,0,7);g.fill();});
}

export async function locate() {
  if (locating) return;
  const n=locating=Date.now();render();
  try {
    const p=await Y.locate();
    if (locating!==n) return;
    locating=0;
    const near=nearest(S.places,p,80);
    const s=Y.put({id:'s'+p.at.toString(36)+Math.random().toString(36).slice(2,6),...p,city:near?.place.zh||'',iso:near?.place.iso||''});
    render();changed();edit(s.id,true);
  } catch (e) {
    locating=0;render();
    const m=/quota/i.test(e?.name+e?.message)?'這台裝置的空間不夠，沒有存進去。':e.message,x=$('#tv-lerr');if (x) {x.textContent=m;x.hidden=false;}
  }
}
let E=null;
const find=id=>Y.list().find(s=>s.id===id);
export function edit(id,fresh=false) {
  const s=find(id);if (!s) return;
  const l=Y.list(),t=Y.trips(l).find(x=>x.steps.some(y=>y.id===id)),first=t.steps[0].id===id,at=l.findIndex(x=>x.id===id);
  E={id,photo:s.photo||'',blob:null,iso:s.iso||'',gone:false};
  openSheet(h`<form data-form="step"><h2 class="tv-h2">${fresh?'記下來了':'這一筆行跡'}</h2>
    <p class="tv-small">${dayText(s.at)} ${hm(s.at)}　${coordText(s.lat,s.lng)}${s.acc?'　誤差約 '+(s.acc<1000?s.acc+' 公尺':Math.round(s.acc/1000)+' 公里'):''}</p>
    <label class="tv-f"><span>城市</span><input class="wk-input" name="city" maxlength="30" value="${s.city}" placeholder="附近沒有座標表裡的城市，可以自己填"></label>
    ${fresh&&s.city?h`<p class="tv-small">城市是用座標找最近的一座，不對可以改。</p>`:''}
    <label class="tv-f"><span>街區</span><input class="wk-input" name="area" maxlength="40" value="${s.area}" placeholder="自己填，例如：河邊那條街"></label>
    <label class="tv-f"><span>門牌或店名</span><input class="wk-input" name="door" maxlength="60" value="${s.door}" placeholder="自己填，不會自動查"></label>
    <label class="tv-f"><span>寫一句</span><input class="wk-input" name="note" maxlength="200" value="${s.note}" placeholder="只有你看得到"></label>
    <div class="tv-sp"><button type="button" class="wk-btn-ghost" data-a="s-photo">${ic('img')}${s.photo?'換照片':'加照片'}</button><img id="tv-spi" alt="這一筆的照片" hidden>${s.photo?h`<button type="button" class="tv-link" data-a="s-nophoto">拿掉</button>`:''}</div>
    <button class="wk-btn tv-wide" type="submit">存好</button>
    <div class="tv-acts end">${!fresh&&at>0?first?h`<button type="button" class="tv-link" data-a="s-join">${ic('join')}併進前一趟</button>`:h`<button type="button" class="tv-link" data-a="s-cut">${ic('cut')}從這裡拆成新的一趟</button>`:''}
      <button type="button" class="tv-link" data-a="s-send">${ic('send')}傳給 TA</button><button type="button" class="tv-link bad" data-a="s-del">${ic('trash')}刪掉這筆</button></div></form>`,{label:'行跡',close:()=>{E=null;}});
  if (s.photo) photoGet(s.photo).then(b=>preview(b)).catch(()=>{});
}
const preview=b=>{const i=$('#tv-spi');if (!i||!b) return;i.src=URL.createObjectURL(b);i.hidden=false;};
export async function submitStep(form) {
  if (!find(E?.id)) return closeSheet();
  if (await keepStep(form)) {closeSheet();render();changed();}
}
/** 把表單裡打的字存進這一筆。拆開、併回、傳給 TA 之前也先存，剛打的字才不會不見 */
async function keepStep(form,more={}) {
  const s=find(E?.id);if (!s||!form) return null;
  const f=new FormData(form),v=k=>String(f.get(k)||'');
  try {
    let photo=E.gone?'':s.photo;
    if (E.blob) {photo='i'+Date.now().toString(36);await photoPut(photo,E.blob);}
    const city=v('city');
    const now=Y.put({...s,city,iso:city===s.city?s.iso:'',area:v('area'),door:v('door'),note:v('note'),photo:photo||undefined,...more});
    if (s.photo&&s.photo!==photo) photoDel(s.photo).catch(()=>{});
    return now;
  } catch {toast('空間不夠，沒有存進去。');return null;}
}
function pickPhoto() {
  const f=document.createElement('input');f.type='file';f.accept='image/*';
  f.onchange=async()=>{const x=f.files?.[0];if (!x||!E) return;const u=URL.createObjectURL(x),i=await pic(u);URL.revokeObjectURL(u);if (!i) return toast('這張圖打不開。');E.blob=await shrink(i,1280).blob();E.gone=false;preview(E.blob);};
  f.click();
}

// ---- 給 TA 看多少 ----
function shareSheet(cid) {
  const c=char(cid),cur=Y.shareOf(cid),lv=Y.levels();
  const show=v=>{const l=v?Y.lines(v):[];return !v?h`<p class="tv-small">${zh(c.name)}不會知道你去過哪裡。</p>`:l.length?h`<p class="tv-small">${zh(c.name)}聊天時會看到：</p><ul class="tv-prev">${l.map(x=>h`<li>${x.text}</li>`)}</ul>`:h`<p class="tv-small">兩週內沒有行跡，現在沒有東西可以給。之後記下的會照這個設定給。</p>`;};
  const hint={city:'只說到城市',area:'城市加上你填的街區',door:'連你填的門牌或店名也說'};
  const s=openSheet(h`<h2 class="tv-h2">要讓${zh(c.name)}知道多細？</h2><div class="tv-lv" role="radiogroup" aria-label="精細度">
    ${[['','不給',''],...Y.LV.map(k=>[k,Y.LVN[k],hint[k]])].map(([k,n,d])=>h`<button type="button" role="radio" aria-checked="${k===cur}" data-lv="${k}" ${k&&k!=='city'&&!lv[k]&&k!==cur?'disabled':''}><b>${n}</b>${d?h`<span>${k!=='city'&&!lv[k]?'最近的行跡沒填這一項':d}</span>`:h`<span>預設</span>`}</button>`)}</div>
    <div id="tv-prev" class="tv-well">${show(cur)}</div><p class="tv-small">改了馬上算數。${W.live?'':'要從餘溫主畫面打開才會用到。'}</p>`,{label:'給'+zh(c.name)+'看多少',close:render});
  $('.tv-lv',s).onclick=e=>{const b=e.target.closest('[data-lv]');if (!b||b.disabled) return;try {Y.share(cid,b.dataset.lv);} catch {return toast('空間不夠，沒有改成功。現在還是照原本的設定給。');}s.querySelectorAll('[data-lv]').forEach(x=>x.setAttribute('aria-checked',x===b));set($('#tv-prev'),show(b.dataset.lv));};
}
// ---- 傳進聊天 ----
export async function sendPlace(cid,place,note='') {
  const list=await W.api('/api/conversations'),cv=(Array.isArray(list)?list:[]).find(x=>x.type==='direct'&&x.members?.[0]===cid);
  if (!cv) throw Error('還沒有和'+zh(char(cid)?.name||'TA')+'的聊天室。先去打聲招呼。');
  return W.api('/api/conversations/'+encodeURIComponent(cv.id)+'/action',{body:{type:'location',place,note}});
}
function sendSheet(s) {
  if (!S.chars?.length) return toast(S.charErr||'還沒有角色。');
  let lv='city',cid=S.chars[0].id;
  if (!s.city&&!s.area&&!s.door) return toast('這一筆還沒有地名，先填一個再傳。');
  const has={city:!!s.city,area:!!s.area,door:!!s.door};if (!has.city) lv=has.area?'area':'door';
  const body=()=>h`<h2 class="tv-h2">把這個位置傳給 TA</h2><div class="tv-people" role="radiogroup" aria-label="傳給誰">${S.chars.map(c=>h`<button type="button" role="radio" aria-checked="${c.id===cid}" data-c="${c.id}">${face(c.id,54)}<span>${c.name}</span></button>`)}</div>
    <div class="tv-opts" role="radiogroup" aria-label="精細度">${Y.LV.map(k=>h`<button type="button" role="radio" aria-checked="${k===lv}" data-lv="${k}" ${has[k]?'':'disabled'}>${Y.LVN[k]}</button>`)}</div>
    <div class="tv-well tv-place">${ic('pin')}<b>${Y.label(s,lv)}</b></div><p class="tv-small">只傳這行字，沒有座標。TA 會回你，用一次 AI。</p><p class="tv-err" role="alert" hidden></p><button class="wk-btn tv-wide" data-go>傳給${zh(char(cid).name)}</button>`;
  const sh=openSheet(body(),{label:'傳送位置'}),box=$('.tv-sheet-in',sh);
  box.onclick=async e=>{
    const b=e.target.closest('button');if (!b) return;
    if (b.dataset.c) cid=b.dataset.c;else if (b.dataset.lv) lv=b.dataset.lv;
    else if ('go' in b.dataset) {b.disabled=true;try {await sendPlace(cid,Y.label(s,lv));closeSheet();toast('傳給'+zh(char(cid).name)+'了');} catch (x) {b.disabled=false;const p=$('.tv-err',box);p.textContent=x?.data?.error||x.message;p.hidden=false;}return;} else return;
    const x=$('.tv-people',box).scrollLeft;set(box,body());$('.tv-people',box).scrollLeft=x;
  };
}

async function exportAll() {
  const steps=Y.list(),photos={};
  for (const s of steps) if (s.photo) {const b=await photoGet(s.photo).catch(()=>null);if (b) photos[s.photo]=await new Promise(ok=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>ok('');r.readAsDataURL(b);});}
  const d=new Date();
  save(new Blob([JSON.stringify({app:'warmth-travel-steps',v:1,at:d.toISOString(),steps,photos},null,1)],{type:'application/json'}),'餘溫行跡-'+d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'.json');
  toast('匯出好了。檔案裡有完整座標，別隨便傳給別人。');
}
function importAll() {
  const f=document.createElement('input');f.type='file';f.accept='.json,application/json';
  f.onchange=async()=>{
    const x=f.files?.[0];if (!x) return;
    try {
      const j=JSON.parse(await x.text());
      if (j?.app!=='warmth-travel-steps'||j.v!==1||!Array.isArray(j.steps)) return toast('這不是餘溫匯出的行跡檔。');
      const have=Y.list(),ids=new Set(have.map(s=>s.id)),add=j.steps.map(Y.norm).filter(s=>s&&!ids.has(s.id)).slice(0,20000);
      for (const s of add) if (s.photo) {
        const u=j.photos?.[s.photo];
        if (/^data:image\/(jpeg|png|webp);base64,/.test(u||'')) await photoPut(s.photo,await(await fetch(u)).blob());else delete s.photo;
      }
      Y.save(have.concat(add).sort((a,b)=>a.at-b.at));render();changed();
      toast(add.length?'匯入 '+add.length+' 筆，重複的跳過了':'這些都已經有了');
    } catch (e) {toast(/quota/i.test(e?.name+e?.message)?'空間不夠，沒有匯入。原本的行跡沒有動。':'檔案讀不了，原本的行跡沒有動。');}
  };
  f.click();
}
export async function action(a,b) {
  if (a==='locate') return locate();
  if (a==='tog') {const cur=el.querySelector('.tv-trip.on .tv-thead')?.dataset.id;open=cur===b.dataset.id?'-':b.dataset.id;render();$('[data-a="tog"][data-id="'+CSS.escape(b.dataset.id)+'"]',el)?.focus({preventScroll:true});return;}
  if (a==='step') return edit(b.dataset.id);
  if (a==='share') return shareSheet(b.dataset.id);
  if (a==='export') return exportAll();
  if (a==='import') return importAll();
  if (a==='wipe') {
    if (await ask({title:'刪除全部行跡？',body:'這台裝置上的位置、備註和照片會全部刪掉，也會停止給任何 TA 看。沒辦法復原。已經傳進聊天的位置訊息還在聊天裡。',yes:'全部刪除'})) {Y.clear();await photoClear().catch(()=>{});render();changed();toast('都刪掉了');}
    return;
  }
  if (!E) return;
  const s=find(E.id);if (!s) return;
  if (a==='s-photo') return pickPhoto();
  if (a==='s-nophoto') {E.gone=true;E.blob=null;$('#tv-spi').hidden=true;b.hidden=true;return;}
  const form=b.closest('form');
  if (a==='s-cut'||a==='s-join') {if (await keepStep(form,{cut:a==='s-cut'})) {closeSheet();open='';render();changed();}return;}
  if (a==='s-send') {const now=await keepStep(form);if (now) {render();changed();sendSheet(now);}return;}
  if (a==='s-del') {if (await ask({title:'刪掉這一筆？',body:'位置、備註和照片都會刪掉。',yes:'刪掉'})) {if (s.photo) photoDel(s.photo).catch(()=>{});Y.remove(s.id);render();changed();}}
}
