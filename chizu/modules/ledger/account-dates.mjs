// 一張轉帳只存一筆。全帳本跟著轉出日，單一帳戶依該端實際入帳日查詢。
export function accountDay(entry,id){
  return id&&entry.type==='move'&&entry.to===id&&entry.targetDate||entry.date;
}
export const byAccountDay=id=>(a,b)=>accountDay(b,id).localeCompare(accountDay(a,id))||
  (b.time||'').localeCompare(a.time||'')||(b.createdAt||'').localeCompare(a.createdAt||'');

// store.all 在同一種類有異動時才換陣列。索引只記兩端，讀取權限和匯率仍要逐次核對。
const cache=new WeakMap();
export function atAccount(entries,id){
  let index=cache.get(entries);
  if(!index){
    index=new Map();
    const put=(key,e)=>{
      if(!key)return;
      if(!index.has(key))index.set(key,[]);
      index.get(key).push(e);
    };
    for(const e of entries){
      put(e.account,e);
      if(e.to!==e.account)put(e.to,e);
    }
    cache.set(entries,index);
  }
  return index.get(id)||[];
}
