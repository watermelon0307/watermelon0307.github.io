// 世界分頁：現實地圖與平行漫遊的 3D 城市放在一起選；每座城市的存檔也在這裡管。
// 3D 城市本體是 os/Wander.html（資料在 wander-data.js，很大，這裡只放清單；兩邊有沒有對上由 travel.test.mjs 檢查）。
import {W,S,h,set,$,ic,ask,openSheet,closeSheet,toast,dayText,hm,sp,save as download} from './cx.mjs';
import * as store from './store.mjs';

const row=(land,s)=>s.trim().split('\n').map(l=>{const [id,zh,en,lat,lng,tag]=l.split('|');return {id,zh,en,lat:+lat,lng:+lng,tag,land,iso:land==='中國'?'CN':'JP'};});
export const CITIES=[...row('中國',`shanghai|上海|Shanghai|31.23|121.47|外灘・陸家嘴
beijing|北京|Beijing|39.9|116.4|中軸線・胡同
guangzhou|廣州|Guangzhou|23.13|113.26|騎樓・珠江
shenzhen|深圳|Shenzhen|22.54|114.06|高樓・海濱
hangzhou|杭州|Hangzhou|30.27|120.15|西湖・茶山
suzhou|蘇州|Suzhou|31.3|120.62|水巷・園林
nanjing|南京|Nanjing|32.06|118.8|城門・秦淮河
xian|西安|Xi'an|34.26|108.94|城牆・鐘鼓樓
chengdu|成都|Chengdu|30.66|104.07|茶館・竹林
qingdao|青島|Qingdao|36.07|120.38|紅瓦・海岸
harbin|哈爾濱|Harbin|45.8|126.53|冰雪・老教堂
chongqing|重慶|Chongqing|29.56|106.55|山城・江岸`),...row('日本',`tokyo|東京|Tokyo|35.68|139.76|雷門・十字路口
kyoto|京都|Kyoto|35.01|135.77|町家・鴨川
osaka|大阪|Osaka|34.69|135.5|道頓堀・城
nara|奈良|Nara|34.69|135.83|鹿・大佛殿
yokohama|橫濱|Yokohama|35.44|139.64|港邊・摩天輪
kamakura|鎌倉|Kamakura|35.32|139.55|大佛・海邊電車
kobe|神戶|Kobe|34.69|135.19|港塔・坡道
nagoya|名古屋|Nagoya|35.18|136.91|城・商店街
sapporo|札幌|Sapporo|43.06|141.35|雪地・大通公園
fukuoka|福岡|Fukuoka|33.59|130.4|屋台・運河
sendai|仙台|Sendai|38.27|140.87|櫸樹・城跡
naha|那霸|Naha|26.21|127.68|王城・石牆`)];
const CUR='warmth.wander.city';
export const keyOf=id=>id==='shanghai'?'warmth.wander.v1':'warmth.wander.v1.'+id;
export const cityAt=p=>p?CITIES.find(c=>Math.abs(c.lat-p.lat)<.4&&Math.abs(c.lng-p.lng)<.4&&(c.zh===p.zh||c.en===p.en))||null:null;
const cover=c=>'travel/cities/'+c.id+'.webp';

// ---- 存檔 ----
/** 一份存檔的摘要；不是平行漫遊的存檔就回 null */
export function peek(raw) {
  try {
    const o=JSON.parse(raw);
    if (o?.v!==1||!o.S||!Number.isFinite(o.S.t)||!Array.isArray(o.S.chars)||!o.S.chars.length) return null;
    return {day:Math.max(1,Math.floor(o.S.t/1440)+1),at:Number(o.at)||0,names:o.S.chars.map(c=>String(c?.name||'旅人').slice(0,20))};
  } catch {return null;}
}
const current=id=>{const raw=localStorage.getItem(keyOf(id));return raw?peek(raw):null;};
const people=n=>n.slice(0,2).join('、')+(n.length>2?' 等 '+n.length+' 人':'');
const when=t=>t?dayText(t)+' '+hm(t):'';
// 另存的份數放 IndexedDB（一份可能有幾百 KB，不佔 localStorage）
const MAX=6;
let db;
const open=()=>db||=new Promise((ok,no)=>{const q=indexedDB.open('warmth-wander-copies',1);q.onupgradeneeded=()=>q.result.createObjectStore('copies',{keyPath:'id'}).createIndex('city','city');q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();db=null;};ok(q.result);};q.onerror=()=>{db=null;no(q.error);};});
async function tx(mode,fn) {
  const d=await open();
  return new Promise((ok,no)=>{const t=d.transaction('copies',mode),r=fn(t.objectStore('copies'));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error||Error('沒有存進去。'));});
}
const copies=async id=>(await tx('readonly',s=>s.index('city').getAll(id))).sort((a,b)=>b.saved-a.saved);
async function addCopy(city,data) {
  const p=peek(data);if (!p) throw Error('這不是平行漫遊的存檔。');
  if ((await copies(city)).length>=MAX) throw Error('一座城市最多另存 '+MAX+' 份，先刪一份。');
  await tx('readwrite',s=>s.put({id:'w'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),city,saved:Date.now(),...p,data}));
}
/** 換掉目前這一趟。開著的平行漫遊會從 storage 事件知道，停止存檔、下次看到時重新載入（os/wander.js） */
function put(city,data) {
  try {data==null?localStorage.removeItem(keyOf(city)):localStorage.setItem(keyOf(city),data);}
  catch {throw Error('這台裝置的空間不夠，沒有換過去。');}
}
export function enter(id) {
  try {localStorage.setItem(CUR,id);} catch {return toast('這台裝置存不了設定，換不了城市。');}
  closeSheet();W.go('Wander.html');
}

// ---- 分頁 ----
let filter='';
export function render() {
  const el=$('#tv-worlds'),live=new Map(CITIES.map(c=>[c.id,current(c.id)])),last=CITIES.filter(c=>live.get(c.id)).sort((a,b)=>live.get(b.id).at-live.get(a.id).at)[0];
  const trips=store.trips().filter(t=>t.status==='done'),n=new Set(trips.map(t=>t.city.zh)).size,l=last&&live.get(last.id);
  if (filter==='saved'&&!last) filter='';
  const list=CITIES.filter(c=>!filter||(filter==='saved'?live.get(c.id):c.land===filter));
  const chip=(k,t)=>h`<button data-a="w-filter" data-id="${k}" class="${filter===k?'on':''}" aria-pressed="${filter===k}">${t}</button>`;
  set(el,h`${last?h`<button class="tv-wlast" data-a="w-enter" data-id="${last.id}"><img src="${cover(last)}" alt="" width="640" height="480" decoding="async"><span><em>第 ${l.day} 天 · ${people(l.names)}</em><b>${last.zh}</b><i>接著走</i></span></button>`:''}
    <button class="wk-card tv-wearth" data-a="w-earth"><span class="tv-wglobe" aria-hidden="true">${ic('globe')}</span><span><b>地球</b><em>${n?'去過 '+n+' 座城市，'+trips.length+' 篇遊記':'挑一座城市，讓 TA 去旅行'}</em></span>${ic('back')}</button>
    <header class="tv-whead"><h2>3D 城市</h2><button class="tv-link" data-a="w-import">匯入存檔</button></header>
    <div class="tv-chips" role="group" aria-label="篩選">${chip('','全部')}${last?chip('saved','走過的'):''}${chip('中國','中國')}${chip('日本','日本')}</div>
    <div class="tv-wgrid">${list.map(c=>{const p=live.get(c.id);return h`<button class="tv-wcity" data-a="w-city" data-id="${c.id}"><img src="${cover(c)}" alt="" loading="lazy" width="640" height="480" decoding="async"><b>${c.zh}</b><em>${p?h`<i>第 ${p.day} 天</i>${people(p.names)}`:c.tag}</em></button>`;})}</div>`);
}
export async function citySheet(id,again=false) {
  const c=CITIES.find(x=>x.id===id);if (!c) return;
  const p=current(id);let list=[],bad='';
  try {list=await copies(id);} catch {bad='另存的存檔現在讀不到。';}
  openSheet(h`<img class="tv-wcover" src="${cover(c)}" alt="${c.zh}的 3D 城市" width="640" height="480">
    <p class="tv-meta">${c.land} · ${c.en}</p><h2 class="tv-h2">${c.zh}</h2><p class="tv-p">${p?h`第 ${p.day} 天，${people(p.names)}。${p.at?'上次 '+when(p.at):''}`:c.tag.replace('・','、')}</p>
    <button class="wk-btn tv-wide tv-wgo" data-a="w-enter" data-id="${id}">${p?'接著走':'出發'}</button>
    <div class="tv-line"><button class="tv-link" data-a="w-map" data-id="${id}">${ic('pin')}在地圖上看</button>${p?h`<button class="tv-link bad" data-a="w-reset" data-id="${id}">${ic('again')}重新開始</button>`:''}</div>
    <h3 class="tv-h3">世界存檔</h3>
    ${bad?h`<p class="tv-err">${bad}</p>`:''}
    <ul class="tv-wsaves">${p?h`<li><span><b>現在這一趟</b><em>第 ${p.day} 天 · ${people(p.names)}</em></span><button class="tv-link" data-a="w-copy" data-id="${id}">另存</button><button class="tv-link" data-a="w-export" data-id="${id}">匯出</button></li>`:''}
      ${list.map(x=>h`<li><span><b>第 ${x.day} 天</b><em>${people(x.names)} · ${when(x.saved)} 存</em></span><button class="tv-link" data-a="w-load" data-id="${id}" data-copy="${x.id}">接回</button><button class="tv-link bad" data-a="w-drop" data-id="${id}" data-copy="${x.id}" aria-label="刪除第 ${x.day} 天的存檔">${ic('trash')}</button></li>`)}</ul>
    ${!p&&!list.length&&!bad?h`<p class="tv-small">出發後就能另存。</p>`:h`<p class="tv-small">另存的只在這台裝置；換裝置請用匯出。</p>`}`,{label:c.zh});
  if (again) $('#tv-sheet .tv-wsaves')?.scrollIntoView({block:'nearest'});
}
export async function action(a,b,{map,show}) {
  const id=b.dataset.id,c=CITIES.find(x=>x.id===id),copy=b.dataset.copy;
  if (a==='w-filter') {filter=id;return render();}
  if (a==='w-earth') return show('map');
  if (a==='w-city') return citySheet(id);
  if (a==='w-enter') return enter(id);
  if (a==='w-map') {closeSheet();return map(c);}
  if (a==='w-import') return importFile();
  const raw=localStorage.getItem(keyOf(id));
  if (a==='w-copy') {await addCopy(id,raw);await citySheet(id,true);return toast('另存好了');}
  if (a==='w-export') {const p=peek(raw);return download(new Blob([JSON.stringify({schema:'warmth.wander',v:1,city:id,save:JSON.parse(raw)})],{type:'application/json'}),'平行漫遊-'+c.zh+'-第'+p.day+'天.json');}
  if (a==='w-reset') {
    if (!await ask({title:sp(c.zh).trim()+'重新開始？',body:'現在這一趟的時間線、照片與手帳會清掉。想留著就先另存。',yes:'重新開始'})) return citySheet(id);
    put(id,null);render();return citySheet(id);
  }
  const x=(await copies(id)).find(y=>y.id===copy);if (!x) return citySheet(id);
  if (a==='w-drop') {
    if (await ask({title:'刪除第 '+x.day+' 天的存檔？',body:'刪掉就找不回來。',yes:'刪除'})) await tx('readwrite',s=>s.delete(copy));
    return citySheet(id,true);
  }
  if (a==='w-load') {
    if (raw&&raw!==x.data&&!await ask({title:'接回第 '+x.day+' 天？',body:'會換掉現在這一趟。想留著就先另存。',yes:'接回',danger:false})) return citySheet(id,true);
    put(id,x.data);render();await citySheet(id);return toast('接回第 '+x.day+' 天了');
  }
}
function importFile() {
  const f=document.createElement('input');f.type='file';f.accept='.json,application/json';
  f.onchange=async()=>{
    const file=f.files?.[0];if (!file) return;
    try {
      if (file.size>6e6) throw Error('這個檔案太大了。');
      let o=null;try {o=JSON.parse(await file.text());} catch {/* 下面一起說 */}
      const c=o?.schema==='warmth.wander'&&CITIES.find(x=>x.id===o.city);
      if (!c) throw Error('這不是平行漫遊的存檔。');
      await addCopy(c.id,JSON.stringify(o.save));await citySheet(c.id,true);toast('放進'+c.zh+'的存檔了');
    } catch (e) {toast(/[一-鿿]/.test(e?.message||'')?e.message:'沒有匯入，等一下再試。');}
  };
  f.click();
}
addEventListener('storage',e=>{if (S.tab==='worlds'&&(e.key===null||e.key?.startsWith('warmth.wander.v1'))) render();});
