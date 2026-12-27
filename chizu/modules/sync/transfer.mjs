// 兩份清單共用合併邏輯，但各有裝置紀錄、版本向量及附件目錄。
// 排除錢包的時候，不把「未授權」當成「這台已經刪掉」。
import {store} from '../../core/store.mjs';
import {db} from '../../core/db.mjs';
import {blobs,blobIdsIn} from '../../core/blobs.mjs';
import {nowISO} from '../../core/time.mjs';
import {titleOf} from '../../core/registry.mjs';
import {moneyId,moneyRecord} from '../ledger/scope.mjs';
import {reconcile,entries} from './reconcile.mjs';
import {SyncError} from './remotes.mjs';
import {chooseWallet,finishChoice} from './wallet-choice.mjs';
import {packJSON,openJSON,lock,unlock,isLocked} from './pack.mjs';

const records=()=>[...store.everything(),...store.everything({trash:true})];
const scopeOf=(id,o)=>moneyId(id)||moneyRecord(o);
const financial=(id,st)=>moneyId(id)||moneyRecord(store.peek(id))||st.base?.[id]?.some(x=>moneyRecord(x.o));
export function mixedDevice(st){
  return !st?.split&&Object.keys(st?.meta||{}).some(id=>financial(id,st));
}
function previous(st,wallet){
  const meta=structuredClone(st.meta||{}),base={...st.base};
  if(!wallet&&!st.split){
    for(const id of new Set([...Object.keys(meta),...Object.keys(base)])){
      if(financial(id,st)){delete meta[id];delete base[id];}
    }
  }
  return {meta,base,tags:st.split?{...st.tags}:{}};
}

function cleanItems(rows,wallet,conf){
  if(!Array.isArray(rows))throw new SyncError('同步清單內容有誤。');
  const out=[];
  for(const row of rows){
    const {id,o,gone}=row;
    if(typeof id!=='string'||!id||(!gone&&o?.id!==id)||Object.hasOwn(Object.prototype,id))throw new SyncError('同步紀錄編號有誤。');
    if(!wallet&&(scopeOf(id,o)||moneyRecord(store.peek(id))))continue;
    if(wallet&&(!moneyId(id)||!gone&&!moneyRecord(o)))throw new SyncError('請確認錢包同步檔的紀錄類型。');
    out.push(row);
  }
  if(!wallet)return out;
  const cleaned=wallet.syncRows(out.filter(x=>!x.gone).map(x=>x.o),conf);
  let i=0;
  return out.map(row=>row.gone?row:{...row,o:cleaned[i++]});
}

function current(wallet,prefs){
  const original=new Map();
  for(const o of records())if(!!moneyRecord(o)===!!wallet)original.set(o.id,o);
  if(!wallet)original.set('@prefs',prefs());
  const conf=wallet?.walletPrefs();
  const rows=wallet?new Map(wallet.syncRows([...original.values()],conf).map(o=>[o.id,o])):original;
  return {original,rows,conf};
}

async function each(list,fn){
  let i=0;
  await Promise.all(Array.from({length:Math.min(3,list.length)},async()=>{
    while(i<list.length)await fn(list[i++]);
  }));
}

async function attachments({rows,who,wallet,r,path,say,key,guard}){
  const objects=[...rows.values()];
  const used=wallet?wallet.walletFiles(objects):blobIdsIn(objects);
  // 同一張卡面或收據即使也被一般資料引用，也不藉由一般同步傳送。
  if(!wallet)for(const id of blobIdsIn(records().filter(moneyRecord)))used.delete(id);
  const info=new Map();
  for(const d of who)for(const b of d.blobs||[])if(!info.get(b.id)?.private)info.set(b.id,b);
  const mine=new Map((await blobs.all()).map(b=>[b.id,b]));
  guard();
  const files=used.size?await r.list(path+'files'):new Map();
  const up=[...used].filter(id=>mine.has(id)&&!files.has(id));
  const down=[...used].filter(id=>!mine.has(id)&&files.has(id));
  let n=0;
  await each(up,async id=>{
    guard();say(`上傳檔案 ${++n}／${up.length}`);
    const b=new Uint8Array(await mine.get(id).blob.arrayBuffer()),bytes=key?await lock(b,key):b;
    guard();await r.put(path+'files/'+id,bytes);
  });
  n=0;
  await each(down,async id=>{
    guard();say(`下載檔案 ${++n}／${down.length}`);
    const raw=await r.get(path+'files/'+id);
    if(!raw)return;
    const b=key?await unlock(raw,key):raw,m=info.get(id)||{};
    guard();
    await db.write('blobs',[{id,blob:new Blob([b],{type:m.mime}),name:m.name||'檔案',mime:m.mime||'application/octet-stream',size:b.length,
      at:m.at||nowISO(),...((wallet||m.private)&&{private:true})}]);
  });
  const keep=[...used].map(id=>mine.get(id)).filter(Boolean).map(({id,name,mime,size,at,private:restricted})=>({
    id,name:wallet?'錢包附件':name,mime,size,at,...((wallet||restricted)&&{private:true})
  }));
  if(down.length)dispatchEvent(new CustomEvent('chizu:blobs'));
  return {keep,files:up.length+down.length};
}


// 同意只對眼前這批永久刪除有效。錯誤訊息與設定檔都不帶上帳目識別碼。
const reviews=new WeakMap();
function confirmRemoval({local,original,alive,meta,out,wallet,scope,sure,answer}){
  const sent=alive.filter(id=>!local.has(id)&&(!wallet||meta[id]?.gone));
  const taken=out.gone.filter(id=>local.has(id));
  const major=(count,total)=>count>20&&count>total/2;
  if(!wallet&&!major(sent.length,alive.length)&&!major(taken.length,local.size))return;
  const count=sent.length+taken.length;
  if(!count)return;
  const plan=JSON.stringify([!!wallet,...[sent,taken].map(ids=>ids.sort().map(id=>[
    id,original.get(id)?.version,original.get(id)?.updatedAt,Object.entries(meta[id].vv).sort(([a],[b])=>a.localeCompare(b))
  ]))]);
  const review=reviews.get(sure);
  if(review){
    reviews.delete(sure);
    if(review.scope===scope&&review.plan===plan&&Date.now()<=review.end)return;
  }
  const proof={};
  reviews.set(proof,{scope,plan,end:Date.now()+300000});
  const text=[
    sent.length&&(wallet?`這台已永久刪除 ${sent.length} 筆錢包紀錄。其他裝置也會收到刪除記號。`:
      `這台少了 ${sent.length} 樣東西。繼續的話，其他裝置上的也會一起刪掉。`),
    taken.length&&(wallet?`其他裝置永久刪除了 ${taken.length} 筆錢包紀錄。確認後這台也會刪除。`:
      `其他裝置刪掉了 ${taken.length} 樣，這台也會跟著刪。`)
  ].filter(Boolean).join(' ');
  throw new SyncError(text,{many:count,money:!!wallet,proof,answer});
}

export async function transfer({r,key,me,before,st,guard,say,sure,scope:approvalScope,answer,wallet,prefs,applyPrefs}){
  const path=wallet?'wallet/':'';
  if(wallet&&!key)throw new SyncError('錢包只可同步至加密空間。');
  const {meta,base,tags}=previous(st,wallet);
  const remotes=[],who=[];
  guard();say(wallet?'讀取錢包同步清單':'看其他裝置');
  const list=await r.list(path+'devices');
  for(const [n,f] of list){
    const id=n.replace(/\.gz$/,'');
    if(id===me.id||id===before||n===id||!/^[a-z0-9_-]{1,80}$/i.test(id))continue;
    if(f.tag&&tags[id]?.tag===f.tag){who.push(tags[id]);continue;}
    guard();
    const raw=await r.get(path+'devices/'+n);
    if(!raw)continue;
    if(wallet&&!isLocked(raw))throw new SyncError('錢包同步檔缺少加密保護。');
    const d=await openJSON(raw,key);
    guard();
    if(wallet&&d.scope!=='wallet')throw new SyncError('這不是錢包同步清單。');
    const items=cleanItems(d.items,wallet,d.conf);
    remotes.push({...d,items});
    const blocked=wallet?new Set():blobIdsIn(d.items.filter(x=>scopeOf(x.id,x.o)));
    const files=(d.blobs||[]).filter(b=>!blocked.has(b.id));
    tags[id]={id,name:d.name,at:d.at,tag:f.tag,blobs:files};
    who.push(tags[id]);
  }
  for(const id in tags)if(!list.has(id+'.gz'))delete tags[id];
  say('合併');await store.flush();guard();
  const {original,rows:local}=current(wallet,prefs);
  const alive=Object.keys(meta).filter(id=>!meta[id].gone);
  const out=reconcile({local,meta,base,remotes,me:me.id,chooseWhole:wallet?chooseWallet(approvalScope,answer):null});
  confirmRemoval({local,original,alive,meta,out,wallet,scope:approvalScope,sure,answer});
  finishChoice(answer);
  const late=new Set();
  for(const id of [...out.put.map(o=>o.id),...out.gone]){
    if(id[0]!=='@'&&(store.peek(id)||null)!==(original.get(id)||null))late.add(id);
  }
  for(const id of late){
    if(st.meta[id])meta[id]=structuredClone(st.meta[id]);else delete meta[id];
    if(st.base[id])base[id]=st.base[id];else delete base[id];
  }
  const put=out.put.filter(o=>!late.has(o.id)),gone=out.gone.filter(id=>!late.has(id)),clash=[];
  for(const c of out.conflicts)if(!late.has(c.id)){
    guard();
    await db.addVersion({obj:c.id,at:nowISO(),reason:'兩台都改了，沒採用的那一份',label:'',version:0,data:c.lost});
    if(!c.resolved)clash.push({id:c.id,title:wallet?'錢包紀錄':titleOf(c.lost),at:nowISO()});
  }
  guard();
  if(wallet&&[...put.map(o=>o.id),...gone,...out.conflicts.map(o=>o.id)].some(id=>(store.peek(id)||null)!==(original.get(id)||null)))
    throw new SyncError('錢包紀錄已更新，請重新同步。');
  const pf=put.find(o=>o.id==='@prefs'),objs=put.filter(o=>o.id[0]!=='@');
  if(wallet){
    // 合併後再驗一次相依欄位，避免用到不相容的金額或幣別。
    wallet.syncRows(objs,wallet.walletPrefs());
    if(objs.length)wallet.startWallet(remotes);
  }
  if(objs.length)store.importRaw(objs,{overwrite:true});
  if(gone.length)await store.destroy(gone);
  if(pf&&!wallet)applyPrefs(pf);
  await store.flush();guard();
  const {rows:all,conf}=current(wallet,prefs);
  for(const o of objs)if(meta[o.id]&&!all.has(o.id))delete meta[o.id];
  const {files,keep}=await attachments({rows:all,who,wallet,r,path,key,say,guard});
  const fp=`${me.name}|${all.size}|${Object.keys(meta).length}|${keep.length}|${keep.filter(b=>b.private).length}|${JSON.stringify(conf)||''}`;
  const sent=out.changed||late.size>0||st.fp!==fp||!list.has(me.id+'.gz');
  if(sent){
    say('存上去');
    const items=entries(all,meta),scope=wallet?'wallet':'main';
    const bytes=await packJSON({format:1,id:me.id,name:me.name,at:nowISO(),scope,conf,items,blobs:keep},key);
    guard();await r.put(path+'devices/'+me.id+'.gz',bytes);
  }
  guard();
  return {got:objs.length+gone.length,sent,files,clash,devices:who.map(({id,name,at})=>({id,name,at})),
    state:{split:true,meta,base,tags:late.size?st.tags:tags,fp:late.size?'':fp}};
}
