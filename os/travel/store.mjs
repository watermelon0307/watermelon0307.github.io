// 旅行的存檔：warmth.travel.v1（文字，跟著雲端存檔走）。照片本體在相簿，這裡只記編號。
const KEY='warmth.travel.v1';
const box=()=>globalThis.localStorage;
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
// A preview may open in an empty state. Before any write, reject unreadable
// storage or partial records instead of replacing them with a filtered copy.
export function read(strict=false) {
  let v=null;
  const invalid=()=>Object.assign(Error('無法讀取原本的遊記，沒有覆寫。'),{why:'unreadable',again:false});
  try {
    const raw=box().getItem(KEY);
    if(raw!=null){
      v=JSON.parse(raw);
      if(strict&&!plain(v))throw invalid();
    }
  } catch {if(strict)throw invalid();v=null;}
  if (v&&v.v>1) throw Object.assign(Error('newer'),{why:'newer'});   // 比這一版新的存檔：不讀也不寫
  const trips=(Array.isArray(v?.trips)?v.trips:[]).filter(t=>plain(t)&&t.id&&plain(t.city)&&Array.isArray(t.stops));
  if(strict&&v&&(!Array.isArray(v.trips)||v.trips.length!==trips.length||('set' in v&&!plain(v.set))))throw invalid();
  return {...(strict?v:{}),v:1,trips,set:plain(v?.set)?v.set:{}};
}
export const uid=()=>'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
/** 每次都先讀最新的再寫：開兩個分頁也不會蓋掉對方的 */
export function change(fn) {
  const s=read(true),r=fn(s);
  try {box().setItem(KEY,JSON.stringify(s));}
  catch {throw Object.assign(Error('這台裝置的空間不夠，沒有存進去。先清掉一些不要的內容再試。'),{why:'space',again:false});}
  return r;
}
export const trips=()=>read().trips.sort((a,b)=>b.at-a.at);
export const trip=id=>read().trips.find(t=>t.id===id)||null;
export const add=t=>change(s=>{s.trips.push(t);return t;});
export const patch=(id,fn)=>change(s=>{const t=s.trips.find(x=>x.id===id);if (t) {fn(t);t.mt=Date.now();}return t||null;});
export const drop=id=>change(s=>{s.trips=s.trips.filter(t=>t.id!==id);});
export const setting=k=>read().set[k];
export const set=(k,v)=>change(s=>{s.set[k]=v;});
export {KEY};
