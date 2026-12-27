// 範本只需要知道有多少項要核對，不把名稱、餘額、地址或原始資料列放進工作流。
import {store} from '../../core/store.mjs';
import {canLeave,isOn} from '../../core/registry.mjs';
import {isTaskOpen} from '../../core/agenda.mjs';
import {today} from '../../core/time.mjs';
import {defineNode} from '../registry.mjs';
import {reviews,reviewOf,countMatches} from '../reviews.mjs';

const personal={source:'ai',local:true};
export async function walletReady(){
  if(!isOn('ledger'))throw Error('請先開啟起司錢包。');
  const {ready}=await import('../../modules/ledger/lock.mjs');
  const M=await import('../../modules/ledger/data.mjs');
  const rules=await import('../../modules/ledger/report-kit.mjs');
  await ready;
  if(M.veiled())throw Error('起司錢包已上鎖或金額已隱藏。');
  return {M,...rules};
}
export async function checkRows(r){
  if(!r||!isOn(r.area))throw Error('請確認檢查項目與所需應用已開啟。');
  if(r.report){
    const {analyze}=await import('../../modules/ledger/analytics.mjs');
    await walletReady();
    return analyze(r.report.id,{period:r.period},true,{requireComplete:true}).lines;
  }
  if(r.area==='garden'){
    const {status}=await import('../../modules/garden/data.mjs');
    return status(today(),personal);
  }
  if(r.area==='travel'){
    const [{trips},{gaps}]=await Promise.all([import('../../modules/travel/data.mjs'),import('../../modules/travel/model.mjs')]);
    return trips(personal).map(x=>({...x,clash:gaps(x.stops).size>0}));
  }
  if(r.area==='things'||r.area==='wardrobe'){
    const [{owned,wardrobe},{low}]=await Promise.all([import('../../modules/things/data.mjs'),import('../../modules/things/model.mjs')]);
    const {allowed}=await walletReady();
    return (r.area==='things'?owned:wardrobe)(personal).filter(x=>allowed(x,true)).map(x=>({...x,low:low(x)}));
  }
  if(r.area==='tasks')return store.all('task',{archived:false}).filter(x=>isTaskOpen(x)&&canLeave(x));
  throw Error('找不到檢查條件。');
}
const label=p=>reviewOf(p.rule)?.title||'請選擇項目';
defineNode({
  type:'review.count',name:'檢查待確認項目',icon:'list-checks',group:'data',
  desc:'在裝置核對條件，只傳回符合筆數。切換檢查項目後需要重新授權。',keywords:'起司錢包 花園 旅程 待辦 衣物 物品',
  fields:[{id:'rule',type:'select',label:'檢查條件',required:true,options:reviews.map(r=>({v:r.id,label:r.title}))}],
  outputs:[{id:'count',type:'number',name:'符合筆數',sample:1}],
  perm:p=>'review.count:'+(reviewOf(p.rule)?.id||'invalid'),
  summary:label,
  run:async({params:p})=>{
    const r=reviewOf(p.rule);
    const rows=await checkRows(r);
    return {count:countMatches(r,rows,today())};
  }
});
