// 手動新增、舊版備份和新版備份用相同的卡面欄位。不把匯入物件整份展開到帳戶上。
import {bankFields,checkedLabel,safeFields} from './bank-model.mjs';
import {pinOf} from './place-data.mjs';
import {periodRecord} from './period-model.mjs';
import {frame,finishes} from './card-frame.mjs';

export const ACC = [{ id: 'cash', name: '現金', icon: 'banknote' }, { id: 'bank', name: '銀行', icon: 'landmark' }, { id: 'card', name: '信用卡', icon: 'credit-card' }, { id: 'epay', name: '電子支付', icon: 'qr-code' }, { id: 'save', name: '儲蓄', icon: 'piggy-bank' }, { id: 'fx', name: '外幣', icon: 'globe' }, { id: 'due', name: '借貸', icon: 'hand-coins' }, { id:'transit', name:'交通卡', icon:'train' }, { id:'giftcard', name:'禮品卡', icon:'gift' }, { id:'custom', name:'自訂', icon:'wallet' }, { id: 'point', name: '點數', icon: 'coins' }];

const blobId=s=>typeof s==='string'&&/^blob_[0-9A-Z]{26}$/.test(s);
const day=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)?s:null;
const listOf=(keys,o,valid)=>Object.fromEntries(keys.filter(k=>valid(o[k])).map(k=>[k,o[k]]));
const texts=(keys,o)=>listOf(keys,o,v=>typeof v==='string');
const flags=(keys,o)=>listOf(keys,o,v=>typeof v==='boolean');
const numbers=(keys,o)=>listOf(keys,o,Number.isFinite);
export function cardLook(look){
  if(!look||typeof look!=='object')return null;
  const out={};
  if(finishes.includes(look.finish))out.finish=look.finish;
  if(blobId(look.img)){
    out.img=look.img;
    // 部分舊照片只有取景，沒有長寬比。先保留經過限制的欄位，尺寸等照片載入再補。
    if(Number.isFinite(look.ratio)&&look.ratio>0)out.ratio=Math.min(16384,look.ratio);
    if(out.ratio||[look.x,look.y,look.zoom].some(Number.isFinite)||[1,2,3].includes(look.turn)||look.mirror===true||look.framed===true)
      Object.assign(out,frame(look));
    return out;
  }
  if(Number.isInteger(look.art)&&look.art>=-1&&look.art<8)out.art=look.art;
  if(['cheese','caramel','matcha','sea','taro','strawberry','cocoa','gray'].includes(look.tint))out.tint=look.tint;
  if(['dot','stripe'].includes(look.pat))out.pat=look.pat;
  return out;
}
export function accountLoan(loan){
  return loan?{direction:loan.direction==='lend'?'lend':'borrow',date:day(loan.date),due:day(loan.due),note:checkedLabel(loan.note)}:null;
}
export function accountRecord(o){
  const type=typeof o.type==='string'&&/^[a-z]{1,16}$/.test(o.type)?o.type:'cash';
  const obj={kind:'account',id:o.id,type,title:checkedLabel(o.title).slice(0,48),
    ...texts(['createdAt','updatedAt'],o),...flags(['archived','pinned','locked','hide','closed'],o),
    ...numbers(['start','order','close','due','limit'],o),
    bank:bankFields(type,o.bank),group:o.group?checkedLabel(o.group).slice(0,24):null,
    look:cardLook(o.look),loan:type==='due'?accountLoan(o.loan):null,
    expires:day(o.expires),visibility:'private'};
  if(o.currency)obj.currency=checkedLabel(o.currency);
  if(typeof o.cardGroup==='string'&&/^account_[0-9A-Z]{26}$/.test(o.cardGroup))obj.cardGroup=o.cardGroup;
  if(Array.isArray(o.periods))obj.periods=o.periods.map(periodRecord).filter(Boolean);
  if(Array.isArray(o.checks))obj.checks=o.checks.filter(r=>day(r?.at)&&Number.isFinite(r.real)).slice(-36).map(r=>({at:r.at,real:r.real,diff:Number.isFinite(r.diff)?r.diff:0}));
  return obj;
}
export function walletRecord(o){
  if(o?.kind==='account')return accountRecord(o);
  const stories=o?.kind==='moneyday'&&o.stories;
  o=safeFields(o,{backup:true});
  // 一般 pin 欄位一律清除。只讓消費心得帶回已核對的概略格點，不複製其餘屬性。
  if(Array.isArray(stories))o.stories=o.stories.map((item,i)=>{
    const pin=pinOf(stories[i]?.pin);
    if(pin)item.pin=pin;
    if(Array.isArray(item.photos))item.photos=item.photos.filter(blobId);
    return item;
  });
  if(o?.kind==='lbook'&&o.jacket){
    const {paper,shape,look}=o.jacket;
    return {...o,jacket:{paper,shape,look:cardLook(look)}};
  }
  if(o?.kind==='expense'||o?.kind==='moneydraft'){
    if(o.receipt&&!blobId(o.receipt))return {...o,receipt:null};
  }else if(['moneyday','possession','moneyorder'].includes(o?.kind)&&Array.isArray(o.photos)){
    return {...o,photos:o.photos.filter(blobId)};
  }
  return o;
}
