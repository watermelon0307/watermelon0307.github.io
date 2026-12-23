// 平行漫遊的手帳「收進遊記」：把那一天的文字與照片複製成旅行頁的遊記，平行漫遊重新開始也不會消失。
// 只複製文字與照片，不叫模型，也不寫進角色的記憶。
import {read,change} from './store.mjs';
const ISO={中國:'CN',日本:'JP'};
const cut=(s,n)=>Array.from(String(s??'').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g,'').trim()).slice(0,n).join('');
const timeOf=h=>h<9?'清晨':h<12?'上午':h<17?'午後':h<19?'傍晚':'夜裡';
const ymd=t=>{const d=new Date(t);return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0');};
export const tripId=(city,at,cid)=>'tw-'+city+'-'+ymd(at)+'-'+cid;
/** 這一天全部人都收過了嗎 */
export function kept(city,at,cids) {try {const have=new Set(read().trips.map(t=>t.id));return cids.length>0&&cids.every(c=>have.has(tripId(city,at,c)));} catch {return false;}}
/** 一位旅人的一天 → 一篇遊記。events：[{h,place,text,photo?}]，照時間排 */
export function build({city,at,who,diary,events,now=Date.now()}) {
  const e=events.filter(x=>x.place&&x.text),pics=e.filter(x=>x.photo),pick=(pics.length?pics:e).slice(0,5);
  const stops=pick.map(x=>({place:cut(x.place,40),time:timeOf(x.h),plan:'',view:'',text:cut(x.text,400),...(x.photo?{shot:x.photo}:{})}));
  if (!stops.length) stops.push({place:city.name,time:'午後',plan:'',view:'',text:cut(diary,600)});
  return {id:tripId(city.id,at,who.id),cid:who.id,name:cut(who.name,30),mode:'alone',status:'done',at,doneAt:at,mt:now,year:null,copied:true,photos:false,want:null,wish:'',
    city:{zh:city.name,en:city.en,iso:ISO[city.country]||'',lat:city.lat,lng:city.lng},order:'',stops,card:'',end:pick.length?cut(diary,600):''};
}
function album() {
  const ready=window.WarmthAlbum?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='album-store.js';s.onload=ok;s.onerror=()=>no(Error('相簿沒有載入'));document.head.append(s);});
  return ready.then(async()=>{await window.WarmthAlbum.all();return window.WarmthAlbum;});
}
// Serialize the read, asynchronous album writes and final update across
// same-origin windows. Older web views still serialize calls in this realm.
let tail=Promise.resolve();
export async function keep(city,at,people,allowed=()=>true) {
  const run=()=>save(city,at,people,allowed);
  if(globalThis.navigator?.locks?.request) return navigator.locks.request('warmth.travel.keep.v1',run);
  const work=tail.then(run);
  tail=work.catch(()=>{});
  return work;
}
async function photoKey(trip,index,u){
  if(!globalThis.crypto?.subtle)return '';
  const bytes=new TextEncoder().encode(JSON.stringify([trip,index,u]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return 'tw_'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
async function save(city,at,people,allowed) {
  const check=()=>{if(allowed()!==true)throw Error('profile_changed');};
  check();
  const have=new Set(read(true).trips.map(t=>t.id)),list=people.map(p=>build({city,at,...p})).filter(t=>!have.has(t.id));
  if (!list.length) return {added:0,missed:0};
  const wanted=new Set(),links=new Map();
  let a=null;
  for (const t of list) for (const [index,s] of t.stops.entries()) {
    const u=s.shot;
    delete s.shot;
    if (!u) continue;
    wanted.add(s);
    check();
    try {
      if(typeof u!=='string'||!/^data:image\/(?:jpeg|png|webp);base64,/i.test(u))continue;
      a||=await album();
      check();
      const id=await photoKey(t.id,index,u);
      check();
      // An insert can lose a race to another tab or to a previous attempt
      // whose text didn't fit. Never overwrite that row. The final database
      // read decides whether the matching photo is still safe to attach.
      if(id)links.set(s,id);
      if(id&&a.byId(id))continue;
      const b=await (await fetch(u)).blob();
      check();
      const p=await a.add(b,{id,at,kind:['travel'],src:'travel',chars:[{id:t.cid,name:t.name}],
        place:t.city.zh,name:t.city.zh+'・'+s.place,note:'平行漫遊裡的 3D 畫面'},undefined,allowed);
      if(!id&&p?.id)links.set(s,p.id);
    } catch {check();}
  }
  check();
  if(links.size){
    try{
      const visible=await a.travelLinks([...links.values()]);
      check();
      for(const [s,id] of links)if(visible.has(id))s.photo={id,w3d:true};
    }catch{check();} // An unreadable album must not publish a cached reference.
  }
  check();
  return change(s=>{
    const now=new Set(s.trips.map(t=>t.id));
    let added=0,missed=0;
    for(const t of list)if(!now.has(t.id)){
      s.trips.push(t);
      now.add(t.id);
      added++;
      for(const stop of t.stops)if(wanted.has(stop)&&!stop.photo)missed++;
    }
    return {added,missed};
  });
}
