// 舊版備份可能缺少選填欄位。檢查會影響帳面數字的資料，再套用可保留的欄位。
// 不向目前的帳戶查詢，因為所需的帳戶與原始交易也可能在同一批備份中。
import {validRecord as validSnapshot} from './snapshot-model.mjs';
import {periodRecord} from './period-model.mjs';
import {validLife} from './item-life.mjs';
import {validHistory} from './price-history.mjs';
import {pinOf} from './place-data.mjs';
import {validFX,validDraw,planKinds} from './plan-currency.mjs';
import {presetFields} from './preset-model.mjs';
import {validDate} from './checks.mjs';
import {currencyIndex} from './currencies.mjs';
import {validPosting} from './posting.mjs';
import {safeFields} from './bank-model.mjs';
import {ACC,walletRecord} from './account-fields.mjs';

import { KINDS,CONF } from './scope.mjs';
export { KINDS,CONF };

const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const text=v=>typeof v==='string';
const code=v=>text(v)&&(currencyIndex.has(v)||/^pt:[^\x00-\x1f]{1,80}$/.test(v));
const stamp=v=>text(v)&&Number.isFinite(Date.parse(v));
const positive=n=>Number.isFinite(n)&&n>0;
const objects=a=>Array.isArray(a)&&a.every(record);
const words=a=>Array.isArray(a)&&a.every(text);

function checkRow(row,i){
  function require(ok,message){
    if(!ok)throw Error(`備份第 ${i+1} 筆的${message}有誤，尚未寫入。`);
  }
  const {kind,type,amount,currency}=row;
  require([row.title,row.note].every(x=>x==null||text(x)),'文字欄位');
  require([row.createdAt,row.updatedAt].every(x=>x==null||stamp(x)),'時間');
  require(row.tags==null||words(row.tags),'標籤');
  require(row.links==null||Array.isArray(row.links),'連結');
  require(currency==null||code(currency),'幣別');
  if(planKinds.includes(kind)){
    require([currency,row.amountUnit,row.reserveUnit,row.goalUnit].every(c=>c==null||currencyIndex.has(c)),'規劃幣別');
    if(kind==='fund'){
      require(positive(row.goal)&&(row.logs==null||objects(row.logs)&&row.logs.every(x=>
        Number.isFinite(x.n)&&validDraw(x)&&(x.currency==null||currencyIndex.has(x.currency)))),'存錢紀錄');
    }else{
      require(positive(amount)&&(!row.reserve||positive(row.reserve)),'預算');
      require(row.extra==null||record(row.extra)&&Object.values(row.extra).every(x=>
        positive(x?.amount)&&(x.currency==null||currencyIndex.has(x.currency))),'追加預算');
    }
  }
  if(['expense','sub','moneydraft'].includes(kind)){
    require(['in','out','move'].includes(type),'交易類型');
    require(positive(amount)&&amount<=1e12,'金額');
    require(row.rate==null||positive(row.rate),'匯率');
    require(row.posting==null||kind==='expense'&&validPosting(row),'帳戶入帳金額');
    require(row.rateTo==null||code(row.rateTo),'換算幣別');
    require(row.targetCur==null||code(row.targetCur),'轉入幣別');
    require(row.targetAmount==null||positive(row.targetAmount),'轉入金額');
    require(row.targetDate==null||validDate(row.targetDate),'轉入日期');
    require([row.account,row.to,row.targetReference,row.targetInvoice,row.bookId,row.refundOf,row.shop,row.category].every(x=>x==null||text(x)),'交易欄位');
    require(row.items==null||objects(row.items),'品項');
    if(kind==='sub'){
      require([row.start,row.next,row.last,row.end].every(x=>!x||validDate(x)),'收支日期');
      require(['day','week','month','year'].includes(row.every?.unit)&&
        (row.every.n==null||Number.isInteger(row.every.n)&&row.every.n>0),'週期');
    }else require(validDate(row.date),'交易日期');
  }else if(kind==='assetshot'){
    require(validSnapshot(row),'資產快照');
  }else if(kind==='account'){
    require(row.periods==null||objects(row.periods)&&row.periods.every(periodRecord),'期間對帳');
    require(type==null||ACC.some(a=>a.id===type),'帳戶類型');
    require(row.start==null||Number.isFinite(row.start),'初始餘額');
    require([row.close,row.due].every(n=>!n||Number.isInteger(n)&&n>=1&&n<=31),'帳單週期');
  }else if(kind==='moneyday'&&row.stories!=null){
    require(objects(row.stories)&&row.stories.every(s=>{
      if(!text(s.id)||!['place','text','mood'].every(k=>s[k]==null||text(s[k]))||s.photos!=null&&!words(s.photos))return false;
      if(s.pin==null)return true;
      const pin=pinOf(s.pin);
      return pin&&pin.lat===s.pin.lat&&pin.lng===s.pin.lng&&Object.keys(s.pin).length===2;
    }),'消費心得及位置');
  }else if(kind==='lbook'){
    require(objects(row.members)&&row.members.every(m=>text(m.id)&&text(m.name)),'成員名單');
  }
  if(kind==='possession')require(validLife(row),'開封與用完日期');
  if(kind==='possession'&&row.quotes!=null)require(validHistory(row.quotes),'報價紀錄');
  if(['moneyday','moneyorder','possession'].includes(kind))require(row.photos==null||words(row.photos),'照片清單');
}

function checkConf(input={}){
  const fail=()=>{throw Error('備份的帳本設定有誤，尚未寫入。');};
  if(!record(input))fail();
  const conf={};
  for(const key of CONF){
    const v=input[key];
    if(v==null)continue;
    switch(key){
      case 'ledger.compact':if(typeof v!=='boolean')fail();break;
      case 'ledger.planFX':if(!validFX(v))fail();break;
      case 'ledger.currency':if(!currencyIndex.has(v))fail();break;
      case 'ledger.first':if(!Number.isInteger(v)||v<1||v>28)fail();break;
      case 'ledger.rates':if(!record(v)||!Object.values(v).every(r=>positive(r?.r)||r?.r===null&&r.at===null))fail();break;
      case 'ledger.cats':if(!record(v)||!['out','in'].every(k=>v[k]==null||objects(v[k])&&v[k].every(c=>text(c.id)&&text(c.name))))fail();break;
      case 'ledger.views':case 'ledger.paths':if(!objects(v))fail();break;
      case 'ledger.pins':if(!words(v))fail();break;
      case 'ledger.widgetModes':case 'ledger.toolkit':if(!record(v))fail();break;
      case 'ledger.appearance':case 'ledger.customShape':case 'ledger.customPaper':if(!text(v))fail();break;
    }
    conf[key]=safeFields(v,{backup:true});
  }
  return conf;
}

export function checkedBackup(j){
  if(!Array.isArray(j?.items)||j.files!=null&&!Array.isArray(j.files))throw Error('這不是收支的備份檔');
  const ids=new Set(),conf=checkConf(j.conf);
  if(conf['ledger.planFX']&&conf['ledger.planFX'].unit!==(conf['ledger.currency']||'TWD'))
    throw Error('規劃匯率與主要幣別不同，請核對備份。');
  const items=j.items.map((row,i)=>{
    if(!KINDS.includes(row?.kind)||!text(row.id)||!row.id.startsWith(row.kind+'_')||
      !/^[A-Za-z0-9_:-]{3,180}$/.test(row.id)||ids.has(row.id)||row.deletedAt)
      throw Error('備份含有重複或無法辨識的項目，尚未寫入。');
    ids.add(row.id);
    checkRow(row,i);
    if(row.kind==='moneytemplate'){
      const {id,kind,createdAt,updatedAt,archived}=row;
      return {id,kind,...(createdAt&&{createdAt}),...(updatedAt&&{updatedAt}),archived:!!archived,...presetFields(row)};
    }
    if(planKinds.includes(row.kind)&&!row.currency)
      return walletRecord({...row,currency:conf['ledger.planFX']?.origin||conf['ledger.currency']||'TWD'});
    // 早期帳單無獨立幣別，應沿用匯出那台的計價方式，不能直接套用新裝置的主幣。
    if(!row.currency&&['account','expense','sub','moneydraft','moneyorder','possession'].includes(row.kind))
      return walletRecord({...row,currency:conf['ledger.currency']||'TWD'});
    return walletRecord(row);
  });
  return {...j,items,conf,files:j.files?.map(f=>({id:f?.id,mime:f?.mime,body:f?.body}))};
}
