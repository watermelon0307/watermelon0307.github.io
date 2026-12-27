// 手帳選的是大概的區域。只存 0.05 度格點，不保留點選時的精確值和裝置資訊。
export function pinOf(value){
  if(!value||!Number.isFinite(value.lat)||!Number.isFinite(value.lng)||
    Math.abs(value.lat)>85||Math.abs(value.lng)>180)return null;
  const round=n=>Math.round(n*20)/20||0;
  const lat=round(value.lat),lng=round(value.lng);
  return {lat,lng:lng===180?-180:lng};
}
export const pinKey=p=>p.lat+','+p.lng;
export const normalPlace=s=>String(s||'').normalize('NFKC').replaceAll('臺','台').trim().toLowerCase();

// 日曆可以分別替「我的收支」和某本帳寫心得。同一筆交易只算一次，優先採用目前範圍的標記。
export function placeRows(entries,pages,bookId=null){
  const source=new Map();
  for(const page of pages){
    if(page.deletedAt||page.secret||page.locked||bookId&&page.bookId!==bookId||!Array.isArray(page.stories))continue;
    const scope=page.bookId||null;
    for(const story of page.stories){
      if(!story?.id)continue;
      const key=story.id+'|'+page.date+'|'+(scope||'');
      if(!source.has(key))source.set(key,{scope,pin:pinOf(story.pin),place:typeof story.place==='string'?story.place.trim():''});
    }
  }
  const rows=[];
  for(const e of entries){
    if(!e||e.type!=='out'||e.adjust||e.secret||e.locked||e.deletedAt||e.archived||bookId&&e.bookId!==bookId)continue;
    const key=e.id+'|'+e.date+'|',primary=source.get(key+(bookId||''));
    const other=!bookId&&e.bookId&&source.get(key+e.bookId);
    const match=primary?.pin||!other?.pin?primary||other:other;
    rows.push({e,date:e.date,scope:match?.scope||bookId||null,pin:match?.pin||null,place:match?.place||''});
  }
  return rows;
}

// 以區域分組，同一格內可有多家店。缺匯率的列保留原幣，不能當成零元支出。
export function placeTotals(rows,value){
  const grouped=new Map();
  let amount=0,miss=0,count=0;
  for(const row of rows){
    if(!row.pin)continue;
    const id=pinKey(row.pin);
    if(!grouped.has(id))grouped.set(id,{id,...row.pin,names:new Set(),rows:[],amount:0,miss:0});
    const point=grouped.get(id),n=value(row.e);
    count++;point.rows.push(row);
    if(row.place)point.names.add(row.place);
    if(Number.isFinite(n)){amount+=n;point.amount+=n;}
    else {miss++;point.miss++;}
  }
  const points=[...grouped.values()].map(p=>({...p,title:[...p.names][0]||'手動標記'}))
    .sort((a,b)=>b.amount-a.amount||b.rows.length-a.rows.length);
  return {points,amount,miss,count};
}
