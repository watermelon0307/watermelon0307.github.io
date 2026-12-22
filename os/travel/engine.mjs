// 一趟旅行怎麼往前走：排行程 → 寫遊記 →（要的話）拍照。每一步都先存檔，斷了可以接著來。
import {W,S,person,albumReady,toast} from './cx.mjs';
import * as store from './store.mjs';
import * as ai from './ai.mjs';

const listeners=new Set();
export const onTrip=fn=>{listeners.add(fn);};
const tell=id=>listeners.forEach(f=>f(id));
export const busy=id=>S.busy.get(id)||'';
// 還在寫或還在拍的時候離開這一頁，請外殼先別收掉這個畫面；不然已經送出去的 AI 用量會白花
if (typeof window!=='undefined') window.__wosKeep=()=>S.busy.size>0||S.shot.size>0;
const mark=(id,what)=>{what?S.busy.set(id,what):S.busy.delete(id);tell(id);};

/** 這位 TA 現在會用哪個 AI。不叫模型、不計費 */
export async function route(cid) {
  try {const r=(await W.api('/api/ai/design?characterId='+encodeURIComponent(cid)))?.route;return r||{mode:'demo'};}
  catch (e) {throw ai.explain(e);}
}
const demo=()=>Object.assign(Error('還沒有設定 AI，TA 沒辦法出發。到「AI 設定」接上模型就可以。'),{why:'demo',again:false,settings:true});
async function call(cid,q) {
  let r;
  try {r=await W.api('/api/ai/design',{body:{characterId:cid,system:q.system,prompt:q.prompt,maxTokens:q.maxTokens,long:true,timeoutMs:120000}});}
  catch (e) {throw ai.explain(e);}
  if (!r?.route||r.route.mode==='demo') throw demo();   // 示範模式的內建句子不當成遊記
  return {text:r.text,model:[r.route.provider,r.route.model].filter(Boolean).join('・')};
}

export function create({who,city,year,together,wish,photos}) {
  const t={id:store.uid(),cid:who.id,name:who.name,mode:together?'together':'alone',status:'going',at:Date.now(),mt:Date.now(),year:year??null,
    city:city?{zh:city.zh,en:city.en,iso:city.iso,lat:city.lat,lng:city.lng}:{zh:'',en:'',iso:'',lat:null,lng:null},want:city?{zh:city.zh,en:city.en,iso:city.iso,lat:city.lat,lng:city.lng}:null,
    wish:ai.cut(wish,120),photos:!!photos,stops:[],card:'',end:''};
  store.add(t);
  return t;
}
/** 往前走一步。和 TA 一起去的時候，一次走一站，說不說話由使用者決定 */
export async function advance(id) {
  if (busy(id)) return;
  let t=store.trip(id);
  if (!t||t.status==='done') return;
  mark(id,t.stops.length?'write':'plan');
  try {
    store.patch(id,x=>{delete x.err;delete x.errSet;});
    const r0=await route(t.cid);
    if (r0.mode==='demo') throw demo();
    const who=await person(t.cid);
    if (who.data?.blocked) throw Object.assign(Error('你已經把 TA 拉黑了，解除拉黑後才能一起旅行。'),{why:'blocked',again:false});
    if (!t.stops.length) {
      const been=store.trips().filter(x=>x.cid===t.cid&&x.city.zh&&x.id!==id&&!x.copied).map(x=>x.city.zh);
      const r=await call(t.cid,ai.planAsk({who,together:t.mode==='together',userName:S.user.name,year:t.year,city:t.want,wish:t.wish,been:[...new Set(been)]}));
      const p=ai.readPlan(r.text,{list:S.places,city:t.want,year:t.year});
      t=store.patch(id,x=>{Object.assign(x,{city:p.city,order:p.order,stops:p.stops,model:r.model});if (x.year!=null) {x.sure=p.sure;x.unsure=p.unsure;x.old=p.old;}});
      if (!t) return;
      mark(id,'write');
    }
    if (t.mode==='alone') {
      const r=await call(t.cid,ai.storyAsk({who,trip:t})),p=ai.readStory(r.text,t);
      t=store.patch(id,x=>{x.stops.forEach((s,i)=>{s.text=p.stops[i];});x.card=p.card;x.end=p.end;x.status='done';x.doneAt=Date.now();});
      if (t?.photos) {mark(id,'');shoot(id);}
    } else {
      const i=t.stops.findIndex(s=>!s.text);
      if (i>=0) {
        const last=i===t.stops.length-1,r=await call(t.cid,ai.stepAsk({who,trip:t,index:i,userName:S.user.name})),p=ai.readStep(r.text,last);
        t=store.patch(id,x=>{x.stops[i].text=p.text;if (last) x.card=p.card;});
      }
    }
  } catch (e) {
    const err=e?.why?e:ai.explain(e);
    try {store.patch(id,x=>{x.err=err.message;if (err.settings) x.errSet=true;});} catch {toast(err.message);}
  } finally {mark(id,'');}
}
/** 使用者在這一站說的話。說完才往下走 */
export function say(id,text) {
  store.patch(id,x=>{const i=x.stops.findLastIndex(s=>s.text);if (i>=0) x.stops[i].mine=ai.cut(text,200);});
}
export function finish(id) {store.patch(id,x=>{x.status='done';x.doneAt=Date.now();});tell(id);if (store.trip(id)?.photos) shoot(id);}

/** 請 TA 拍幾張（沒指定就前三站）。用使用者自己設定的生圖服務，拍不成就照實說 */
export async function shoot(id,only) {
  const t=store.trip(id);
  if (!t||S.shot.get(id)) return;
  const todo=(only!=null?[only]:t.stops.map((_,i)=>i).slice(0,3)).filter(i=>t.stops[i]&&!t.stops[i].photo);
  if (!todo.length) return;
  S.shot.set(id,todo);tell(id);
  try {
    const album=await albumReady();
    store.patch(id,x=>{delete x.photoErr;});
    for (const i of todo) {
      S.shot.set(id,todo.slice(todo.indexOf(i)));tell(id);
      const r=await W.api('/api/characters/'+encodeURIComponent(t.cid)+'/photos/take',{body:{desc:ai.shotDesc(t,t.stops[i])}});
      const res=await W.host.fetch(r.url);
      if (!res.ok) throw Error('照片拍好了，但沒有拿到檔案。到「相簿」看看 TA 的照片。');
      const p=await album.add(await res.blob(),{at:r.createdAt||Date.now(),kind:['travel'],ai:true,src:'travel',origin:'chat:'+r.url,chars:[{id:t.cid,name:t.name}],place:t.city.zh,name:t.city.zh+'・'+t.stops[i].place,note:(t.year!=null?'想像中的'+ai.yearText(t.year)+'：':'')+t.stops[i].place});
      if (p?.id) store.patch(id,x=>{if (x.stops[i]) x.stops[i].photo={id:p.id,ai:true};});
    }
  } catch (e) {
    const m=String(e?.data?.error||e?.message||''),why=/[一-鿿]/.test(m)?m.slice(0,140):'這張沒有拍成，等一下再試。';
    if (only!=null) toast(why);   // 自己按的那一張，說明在頁面下方可能看不到
    try {store.patch(id,x=>{x.photoErr=why;});} catch {}
  } finally {S.shot.delete(id);tell(id);}
}

// ---- TA 自己挑日子出發：打開旅行頁時才看，一次最多一位，離上次至少七天 ----
const WEEK=7*864e5;
export function dueToLeave(now=Date.now()) {
  const auto=store.setting('auto')||{},all=store.trips();
  if (all.some(t=>t.status!=='done')) return null;
  return (S.chars||[]).filter(c=>auto[c.id]&&!c.blocked).map(c=>({c,last:Math.max(0,+auto[c.id]||0,...all.filter(t=>t.cid===c.id&&!t.copied).map(t=>t.at))})).filter(x=>now-x.last>=WEEK).sort((a,b)=>a.last-b.last)[0]?.c||null;
}

// ---- 讓 TA 記得 ----
export async function remember(id) {
  const t=store.trip(id);
  const r=await W.api('/api/characters/'+encodeURIComponent(t.cid)+'/memories',{body:{source:'chat',kind:'event',importance:3,title:(t.mode==='together'?'一起去':'去')+t.city.zh+'旅行',content:ai.memoryText(t,S.user.name),keys:[t.city.zh,'旅行']}});
  if (!r?.id||r.retracted) return r?.result==='off'?'off':'refused';
  store.patch(id,x=>{x.mem={id:r.id,held:r.result==='held'};});
  return r.result==='held'?'held':'ok';
}
export async function unremember(id) {
  const t=store.trip(id);
  if (!t?.mem) return;
  try {await W.api('/api/memories/'+encodeURIComponent(t.mem.id),{method:'DELETE'});}
  catch (e) {if (e.status!==404) throw e;}
  store.patch(id,x=>{delete x.mem;});
}
