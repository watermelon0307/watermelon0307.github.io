// 只記用量和回應狀態，不留對話、圖片、檔名、模型金鑰或供應商原文。
// 預扣與結算必須分開：沒有最終收據時，不宣稱已退款，也不重送請求。
import { settings } from '../core/settings.mjs';
import { dayKey } from './limits.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';

export const jobs={chat:'對話',write:'撰寫',vision:'看圖',extract:'整理',code:'應用生成',research:'研究',voice:'語音',embed:'向量搜尋'};
const key='ai.calls';
export const amount=n=>n!==null&&n!==undefined&&String(n).trim()!==''&&Number.isSafeInteger(Number(n))&&Number(n)>=0?Number(n):null;
export const statusText={complete:'已完成',failed:'未完成',refunded:'已退回',reused:'重送未重扣',pending:'待核對',cancelled:'已停止',denied:'未受理'};
export function officialError(payload,status){
  const info=payload?.warmth?.err||payload?.error?.warmth?.err;
  const bill=info?.billing;
  if(bill==='refunded'||info?.refunded===true)return 'refunded';
  if(bill==='pending'||payload?.error?.code==='billing_unknown')return 'pending';
  if(bill==='reused')return 'reused';
  if([400,401,402,403,404,413,429].includes(status))return 'denied';
  return 'pending';
}
export const walletTasks={scan:'照片辨識',report:'財務報告',magazine:'年度消費雜誌'};
export function record({provider,purpose,owner,at,ms,status,cost,hold,usage,local=false,walletTask}){
  const official=provider.type==='warmth',actual=amount(cost),held=amount(hold);
  const row={
    id:shortId(10),at:at||nowISO(),ms:Math.max(0,Math.round(ms||0)),day:dayKey(),
    owner:owner||'',official,local,provider:provider.id,use:Object.hasOwn(jobs,purpose)?purpose:'chat',
    ...(Object.hasOwn(walletTasks,walletTask)&&{walletTask}),
    status:Object.hasOwn(statusText,status)?status:'failed',in:amount(usage?.in),out:amount(usage?.out),
    paid:official&&status==='complete'?actual:null,hold:official&&status==='pending'?held:null
  };
  settings.set(key,(l=[])=>[row,...l].slice(0,250));
  return row;
}
export const receipts=owner=>settings.get(key,[]).filter(r=>r.owner===(owner||''));
export function forget(owner){settings.set(key,(all=[])=>all.filter(x=>x.owner!==(owner||'')));}
export function estimate(rows,id,use='chat',requests=1){
  const n=Math.max(1,Math.min(60,Math.floor(+requests||1)));
  const samples=rows.filter(r=>r.provider===id&&r.status==='complete'&&r.use===use).slice(0,20);
  const rates=samples.filter(r=>r.paid!=null).map(r=>r.paid);
  const counts=samples.filter(r=>r.in!=null&&r.out!=null).map(r=>r.in+r.out);
  const project=list=>list.length?Math.ceil(n*list.reduce((s,x)=>s+x,0)/list.length):null;
  return {n,coins:project(rates),max:rates.length?Math.max(...rates)*n:null,tokens:project(counts),charges:rates.length,measures:counts.length};
}
export function snapshot(data){
  const balance=amount(data?.coins);
  if(balance==null||!Array.isArray(data?.tx))throw Error('官方錢包資料不完整。');
  const rows=[];
  for(const t of data.tx.slice(0,200)){
    const value=Number(t?.amount);
    if(!t||t.amount==null||!Number.isSafeInteger(value)||!Number.isFinite(Date.parse(t.created_at)))continue;
    rows.push({at:t.created_at,amount:value,kind:String(t.kind||'').slice(0,42),note:String(t.note||'').slice(0,120)});
  }
  return {balance,rows,at:nowISO()};
}
export const pending=rows=>rows.filter(r=>r.status==='pending');
