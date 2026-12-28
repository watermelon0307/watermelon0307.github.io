// Only invoked by the visible, user-confirmed local exchange. No network.
import { at, dateOf, localTz } from '../../core/time.mjs';
import { zonedToISO, isoToZoned, isTz, toISO } from '../../cal/tz.mjs';
import { db, isTemporary } from '../../core/db.mjs';
import { store, flush, ready, saveState } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { defineCoreKinds } from '../../core/kinds.mjs';
import { ready as walletReady } from '../../modules/ledger/lock.mjs';
import { base, CURRENCIES, rateFor, round, veiled } from '../../modules/ledger/data.mjs';

const ref = /^[0-9a-f]{64}$/;
const destination = { task:'tasks', dish:'eat', event:'calendar', expense:'ledger' };
const plain = s => typeof s === 'string' && s.trim() && s.length <= 120 && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s);
const date = s => typeof s === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(s) && dateOf(at(s)) === s;
const enabled = kind => Object.hasOwn(destination,kind) && !settings.get('modules.off',[]).includes(destination[kind]);
const meals = ['早餐','午餐','點心','晚餐','宵夜'];
const categories = ['food','trip','health','daily','other'];
const safe = cond => { if (!cond) throw Error('格式不符，請返回布嚕檢查。'); };
let boot;
export async function init() {
  await ready;
  if(isTemporary())throw Error('這個瀏覽器未開啟本機儲存');
  if(!boot) { defineCoreKinds(); boot=true; }
}
export function normalize(value) {
  safe(value && typeof value === 'object' && typeof value.key === 'string' && ref.test(value.key));
  const {kind,key,title}=value;
  safe(plain(title) && Object.hasOwn(destination, kind));
  if(!enabled(kind))throw Error('這個工具已關閉，請到芝芝開啟');
  const data={title:title.trim(),source:'bluu',props:{bluuRef:key}};
  let details='',warning='';
  if(kind==='dish') {
    safe(!value.meal||meals.includes(value.meal));
    Object.assign(data,{meals:value.meal?[value.meal]:[],way:null,price:null,rate:null,note:'',off:false,eaten:[]});
    details='吃什麼'+(value.meal?' · '+value.meal:'');
  }
  if(kind==='task') {
    safe(!value.date||date(value.date));
    data.due=value.date||null;details='待辦'+(value.date?' · '+value.date:'');
  }
  if(kind==='event') {
    const {time,minutes,zone}=value;
    safe(date(value.date)&&typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time));
    safe(Number.isInteger(minutes)&&minutes>0&&minutes<=1440);
    safe(typeof zone==='string'&&/^[a-zA-Z0-9_+./-]{1,72}$/.test(zone)&&isTz(zone));
    const startAt=zonedToISO(value.date,time,zone),atSource=isoToZoned(startAt,zone);
    safe(startAt && atSource?.date===value.date && atSource.time===time);
    const endAt=toISO(Date.parse(startAt)+minutes*60000,zone);
    safe(endAt && Date.parse(endAt)>Date.parse(startAt));
    Object.assign(data,{startAt,endAt,timezone:zone,allDay:false,reminders:[]});
    const display=settings.get('cal.tz')||localTz();
    const local=isoToZoned(startAt,display);
    details=value.date+' · '+time+' · '+zone+' · '+minutes+' 分鐘';
    warning=(zone===display?'':'芝芝日曆 '+local.date+' '+local.time+' · '+display+' · ')+'不預約或設提醒';
  }
  if(kind==='expense') {
    if(veiled())throw Error('請先在芝芝確認起司錢包鎖定與金額顯示');
    const {currency,amount,category}=value;
    safe(date(value.date)&&categories.includes(category)&&CURRENCIES.some(c=>c.id===currency));
    safe(Number.isFinite(amount)&&amount>0&&amount<1e11&&round(amount,currency)===amount);
    const rate=currency===base()?null:rateFor(currency);
    if(rate!=null)safe(Number.isFinite(rate)&&rate>0);
    Object.assign(data,{type:'out',category,amount,currency,date:value.date,account:null,time:null,note:'',rate,rateTo:rate?base():null});
    const cat={food:'餐飲',trip:'旅行',health:'醫療',daily:'日用',other:'其他'}[category];
    details=value.date+' · '+cat+' · '+currency+' '+amount.toLocaleString('zh-TW',{maximumFractionDigits:2});
    if(currency!==base())warning=rate?'套用芝芝匯率 1 '+currency+' = '+rate+' '+base():'暫無匯率，保留原幣，不計入換算總額';
  }
  return {kind,key,data,details,warning};
}
function review(values,all) {
  safe(Array.isArray(values)&&values.length>0&&values.length<=100);
  const keys=new Set(all.map(o=>o.props?.bluuRef).filter(Boolean));
  const dishes=new Set(all.filter(o=>o.kind==='dish'&&!o.deletedAt).map(o=>o.title));
  const rows=values.map(x=>{
    const r=normalize(x);
    safe(r.kind===values[0].kind);
    r.exists=keys.has(r.key)||(r.kind==='dish'&&dishes.has(r.data.title));
    if(r.kind==='dish')dishes.add(r.data.title);
    keys.add(r.key);
    return r;
  });
  return rows;
}
export async function prepare(values) {
  await init();
  if(values?.[0]?.kind==='expense')await walletReady;
  return review(values,await db.all('objects'));
}
export async function accept(values,proposals,current) {
  if(!globalThis.navigator?.locks?.request)throw Error('此環境無法防止重複，請換瀏覽器');
  return navigator.locks.request('chizu:bluu-exchange',async()=>{
    const fresh=await prepare(values);
    safe(fresh.length===proposals.length&&fresh.every((r,i)=>JSON.stringify(r.data)===JSON.stringify(proposals[i].data)));
    const selected=fresh.filter((r,i)=>!r.exists&&!proposals[i].exists);
    if(!current())throw Error('身分或來源已改變，請重新選擇。');
    if(!selected.length)return 0;
    store.tx('從布嚕加入',()=>{
      for(const r of selected)store.create(r.kind,r.data);
    });
    await flush();
    if(saveState.peek()!=='saved'||isTemporary())throw Error('還沒確認寫入完成，請到芝芝核對。');
    return selected.length;
  });
}
export async function dishes() {
  await init();
  if(!enabled('dish'))throw Error('請先在芝芝開啟「吃什麼」。');
  return [...new Set((await db.all('objects')).filter(d=>d.kind==='dish'&&!d.deletedAt&&!d.archived&&!d.off&&!d.secret&&!d.locked&&plain(d.title)).map(d=>d.title))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
}

// Source IDs stay inside the picker frame. Re-read after selection in case
// another window has archived, removed, or renamed the animal.
export async function pets(selection) {
  await init();
  const { SPECIES } = await import('../../pixel/kinds.mjs');
  const rows=selection?[await db.get('objects',selection.id)]:await db.all('objects');
  if(settings.get('modules.off',[]).includes('pets'))throw Error('請先在芝芝開啟 Mofutopia。');
  const candidates=rows.filter(d=>d?.kind==='pet' && d.id && !d.deletedAt && !d.archived && !d.off &&
    !d.hidden && !d.private && !d.secret && !d.locked && !d.passed && !d.shared && plain(d.title))
    .map(d=>({id:d.id,name:d.title.trim(),species:Object.hasOwn(SPECIES,d.species)?SPECIES[d.species].name:'其他'}));
  if(selection){
    const row=candidates[0];
    if(!row || row.name!==selection.name || row.species!==selection.species)throw Error('無法帶回，請重新選擇寵物');
    return {name:row.name,species:row.species};
  }
  return candidates.sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));
}
