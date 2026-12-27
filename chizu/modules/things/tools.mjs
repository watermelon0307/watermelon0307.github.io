import { today,addDays } from '../../core/time.mjs';
import {acceptsPersonal} from '../ledger/ai-access.mjs';
import { ready } from '../ledger/lock.mjs';
import { result } from '../living/util.mjs';
import { fmt,base,veiled } from '../ledger/data.mjs';
import { putItem,stateLabel,statusOf,unitOf,usageOf,normalize } from '../ledger/possessions.mjs';
import { goods,wardrobe,outfits,available,adjust,arrange,wearOutfit,path } from './data.mjs';
import { openPackage,txt,low,stockChange,ranked } from './model.mjs';

const has=(v,q)=>normalize(v).includes(normalize(q));
const value=(x,v)=>v==null?'':fmt(v,x.currency);
const price=x=>({id:x.id,title:x.title,date:x.date,shop:x.shop,price:value(x,x.price),qty:x.qty,unit:x.unit,each:value(x,unitOf(x))});
const matching=(x,a)=>[x.title,x.rack?.spot,x.rack?.group,x.shop,x.rack?.garment,x.rack?.hue,...(x.tags||[])].some(v=>has(v,a.query));
const show=x=>[x.title,x.price,x.date,x.shop].filter(Boolean).join(' · ');
async function allowed(ctx){
  await ready;
  if(ctx?.source&&ctx.source!=='user'&&(!acceptsPersonal()||veiled()))throw Error('個人收支與資產尚未開放給工具。');
  if(!available())throw Error('請先開啟並解鎖起司錢包。');
}
const get=(list,id)=>{
  const o=list.find(x=>x.id===id);
  if(!o)throw Error('這筆紀錄已移除或無法存取。');
  return o;
};
function prepare(name,a,ctx){
  if(name==='add_wish'){
    const title=txt(a.title);
    if(!title||a.price!=null&&!(a.price>=0&&Number.isFinite(a.price)))throw Error('請確認物品名稱和預計金額。');
    const v={title,qty:1,unit:'件',price:a.price??null,currency:base(),shop:txt(a.shop),note:txt(a.note,500),state:'wish',revisit:addDays(today(),7)};
    return {title,sub:[value(v,v.price),v.shop,v.note].filter(Boolean).join(' · '),apply:()=>putItem(v)};
  }
  if(name==='log_outfit'){
    const x=get(outfits(ctx),a.id);
    return {title:x.title,sub:'記入 '+x.items.length+' 件衣物的使用日誌',apply:()=>wearOutfit(x,ctx),outfit:true};
  }
  const x=get(name==='set_laundry'?wardrobe(ctx):goods(ctx),a.id);
  if(name==='adjust_inventory'){
    const n=stockChange(x.rack?.stock,a.change);
    return {title:x.title,sub:x.rack.stock+' → '+n+' '+x.unit,apply:()=>adjust(x,a.change,a.note,ctx)};
  }
  const field=name==='set_laundry'?'wash':'spot',next=txt(a[field]);
  if(!next)throw Error('請填寫新的狀態或位置。');
  return {title:x.title,sub:next,apply:()=>arrange(x,{...x.rack,[field]:next},ctx)};
}
export async function preview(name,a,ctx){
  await allowed(ctx);
  const {title,sub}=prepare(name,a,ctx);
  return {text:'確認更新',items:[{title,sub,icon:'package'}]};
}
export async function run(name,a={},ctx={}){
  await allowed(ctx);
  const rows=goods(ctx).filter(x=>matching(x,a)),home='#/things';
  if(name==='find_belongings'){
    return result(rows.filter(x=>!a.group||x.rack?.group===a.group).map(x=>({id:x.id,title:x.title,spot:x.rack?.spot,group:x.rack?.group,state:stateLabel(statusOf(x)),date:x.date})),home,
      x=>[x.title,x.spot,x.state].filter(Boolean).join(' · '));
  }
  if(name==='wardrobe_list'){
    const l=wardrobe(ctx).filter(x=>matching(x,a)&&(!a.season||[a.season,'四季'].includes(x.rack.season))&&(!a.ready||x.rack.wash==='可穿'));
    return result(l.map(x=>({id:x.id,title:x.title,garment:x.rack.garment,season:x.rack.season,hue:x.rack.hue,wash:x.rack.wash})),
      '#/wardrobe',x=>[x.title,x.hue,x.season,x.wash].filter(Boolean).join(' · '));
  }
  if(name==='outfit_list'){
    const byId=new Map(goods(ctx).map(x=>[x.id,x.title]));
    return result(outfits(ctx).filter(x=>has(x.title,a.query)).map(x=>({id:x.id,title:x.title,date:x.date,items:x.items.map(id=>byId.get(id))})),
      '#/wardrobe?tab=outfits',x=>x.title+' · '+x.items.join('、'));
  }
  if(name==='item_price_history')return result(rows.filter(x=>x.state!=='wish').map(price),home,show);
  if(name==='item_use_history'){
    const x=get(rows,a.id),mean=value(x,usageOf(x));
    return {message:x.title+' · 使用 '+x.uses.length+' 次'+(mean?' · 每次約 '+mean:''),data:{dates:x.uses.map(r=>r.date).slice(-100),mean},open:path(x)};
  }
  if(name==='wish_list')return result(rows.filter(x=>x.state==='wish').map(x=>({...price(x),lowest:veiled()?null:value(x,ranked(x)[0]?.each)})),'#/things?tab=wishes',show);
  const held=rows.filter(x=>statusOf(x)==='owned');
  if(name==='stock_levels')return result(held.filter(x=>x.rack?.stock!=null&&(!a.lowOnly||low(x))).map(x=>({id:x.id,title:x.title,stock:x.rack.stock,min:x.rack.min,unit:x.unit,low:low(x)})),
    home,x=>x.title+' · 剩 '+x.stock+' '+(x.unit||'')+(x.low?' · 待補貨':''));
  if(name==='warranty_dates')return result(held.filter(x=>x.warranty||x.returnBy).map(x=>({id:x.id,title:x.title,warranty:x.warranty,returnBy:x.returnBy})),home,
    x=>[x.title,x.warranty&&'保固到 '+x.warranty,x.returnBy&&'退貨到 '+x.returnBy].filter(Boolean).join(' · '));
  if(name==='parcel_status')return result(held.filter(x=>x.shipment&&(!a.active||openPackage(x))).map(x=>({id:x.id,title:x.title,state:x.shipment.state,eta:x.shipment.eta})),
    '#/things?tab=parcels',x=>[x.title,x.state,x.eta].filter(Boolean).join(' · '));
  const {apply,outfit,title}=prepare(name,a,ctx),saved=apply();
  return {message:'已更新「'+title+'」',ids:[saved?.id||a.id],open:outfit?'#/wardrobe?tab=outfits':path(saved)};
}
