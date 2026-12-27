import { store } from '../../core/store.mjs';
import { isOn } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { visible } from '../living/util.mjs';
import { shut } from '../ledger/lock.mjs';
import * as P from '../ledger/possessions.mjs';
import { rackInfo,stockChange,shipping,outfitInfo,quoted,txt } from './model.mjs';

export const available=()=>isOn('ledger')&&!shut();
export const goods=ctx=>available()?P.items().filter(x=>visible(x,ctx)):[];
export const owned=ctx=>goods(ctx).filter(x=>P.statusOf(x)==='owned');
export const wardrobe=ctx=>owned(ctx).filter(x=>x.rack?.group==='服飾');
export const path=x=>'#/ledger/items?id='+x.id;
export function outfits(ctx){
  if(!available())return [];
  const ids=new Set(goods(ctx).map(x=>x.id));
  return store.all('outfit',{archived:false}).filter(x=>visible(x,ctx)&&x.items.every(id=>ids.has(id)))
    .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||b.updatedAt.localeCompare(a.updatedAt));
}
function fresh(item,ctx){
  const x=goods(ctx).find(x=>x.id===item.id);
  if(!x||x.version!==item.version)throw Error('資料已變更或暫時鎖定，請重新開啟。');
  return x;
}
function patch(x,fields,label,ctx){
  fresh(x,ctx);
  store.update(x.id,fields,{label});
  return store.peek(x.id);
}
function stockNote(x,stock,note){
  if(x.rack?.stock===stock)return x.stockLog||[];
  return [...(x.stockLog||[]),{from:x.rack?.stock??null,to:stock,date:today(),note:txt(note,120)}];
}
export function arrange(x,v,ctx){
  const rack=rackInfo(v);
  return patch(x,{rack,stockLog:stockNote(x,rack.stock,'盤點')},'更新收納資料',ctx);
}
export function adjust(x,diff,note,ctx){
  if(P.statusOf(x)!=='owned')throw Error('這項物品已不在使用中。');
  const stock=stockChange(x.rack?.stock,diff);
  return patch(x,{rack:{...x.rack,stock},stockLog:stockNote(x,stock,note)},'調整庫存',ctx);
}
export function ship(x,v){
  return patch(x,{shipment:v?shipping(v,x.shipment,today()):null},'更新包裹');
}
export function recordPrice(x,v){
  P.saveQuotes(x,[quoted(v,x,today())]);
  return store.peek(x.id);
}
export function dropPrice(x,q){
  P.removeQuote(x,x.quotes.indexOf(q));
  return store.peek(x.id);
}
export function saveOutfit(old,v,ctx){
  const data=outfitInfo(v,wardrobe(ctx));
  if(!old)return store.create('outfit',{...data,worn:[]},{label:'收藏穿搭'});
  if(!outfits(ctx).some(x=>x.id===old.id&&x.version===old.version))throw Error('穿搭已變更，請重新開啟。');
  store.update(old.id,data,{label:'修改穿搭'});return store.peek(old.id);
}
export function wearOutfit(x,ctx){
  const d=today(),all=wardrobe(ctx);
  if(!outfits(ctx).some(o=>o.id===x.id&&o.version===x.version))throw Error('穿搭已變更。');
  if(x.worn.includes(d))throw Error('今天已記過這套穿搭。');
  const selected=x.items.map(id=>all.find(a=>a.id===id));
  if(selected.some(a=>!a||a.rack.wash!=='可穿'||a.date>d))throw Error('請確認衣物仍在衣櫃而且都可穿。');
  store.tx('記下今日穿搭',()=>{
    selected.forEach(item=>P.logUse(item.id,d,'穿搭 · '+x.title));
    store.update(x.id,{worn:[...x.worn,d]});
  });
}
