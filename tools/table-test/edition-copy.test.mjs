import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {prepare,manuscripts,edition,installCopy,removeCopy,unchanged,sha,readShelf,shelfKey,reserve} from '../../os/modules/library.mjs';
const MO=createRequire(import.meta.url)('../../os/trpg-modules.js');
const series=randomUUID();
const draft=(n=0)=>({...MO.clean(MO.LIST[n],'custom').mod,id:'local-'+n,title:'小徑 '+n,author:'白紙',license:'創作分享',truth:'NEVER PUBLIC'});
async function file(position=0) {
  const doc=prepare(draft(position),MO);
  const raw=JSON.stringify(doc,null,1);
  const source={id:String(101+position),author:'aaaaaaaaabcd',rights:'original',revision:1+position,series,sha:await sha(raw)};
  const item={...source,bytes:Buffer.byteLength(raw),license:doc.license,credit:doc.author};
  return {item,response:{raw,source}};
}
function storageAt(data) {
  const values=new Map([[shelfKey,JSON.stringify(data)]]);
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const locks={request:async(k,job)=>{assert.ok(k===shelfKey||k.startsWith('warmth.local.table-submission.'));return job();}};
  return {storage,values,locks,MO};
}
const alive=()=>true;
test('licensed local copies preserve the old book, validate all 3 original shapes, retain multiple revisions and remove only the intended version',async()=>{
  const custom=draft();
  const ctx=storageAt([custom]);
  const rows=()=>readShelf(ctx.storage).rows;
  for (const pos of [0,1,2]) {
    const {item,response}=await file(pos);
    const first=await installCopy(item,response,alive,ctx);
    assert.ok(first.changed);
    const [row]=rows();
    assert.equal(edition(row).id,item.id);
    assert.equal(row.id,'edition-'+item.id);
    assert.equal(await unchanged(row),true);
    assert.equal(MO.clean(row,row.source).mod.truth,'NEVER PUBLIC');
    assert.equal((await installCopy(item,response,alive,ctx)).changed,false);
    assert.equal(rows().length,pos+2);
    assert.deepEqual(manuscripts(ctx.storage),[custom]);
    assert.throws(()=>prepare(row,MO),/NOT_DRAFT/);
  }
  const all=rows();
  await removeCopy(all[1],alive,ctx);
  assert.deepEqual(rows(),[all[0],all[2],custom]);
  await assert.rejects(removeCopy(all[1],alive,ctx),/LOCAL_CHANGED/);
  assert.throws(()=>removeCopy(custom,alive,ctx),/LOCAL_CHANGED/);
  assert.throws(()=>prepare({...custom,license:''},MO),/CREDIT/);
  assert.throws(()=>prepare(MO.LIST[1],MO),/NOT_DRAFT/);
});
test('unexpected fields, substituted receipts or credit, altered bytes and post-install edits cannot be silently accepted',async()=>{
  const ctx=storageAt([]);
  const {item,response}=await file();
  const put=(a,b)=>installCopy(a,b,alive,ctx);
  for(const i of [{credit:'not me'},{revision:2},{id:49},{series:randomUUID()},{license:'new'},{rights:'licensed'},{bytes:4}]){
    await assert.rejects(put({...item,...i},response),/EDITION_CHANGED/);
  }
  await assert.rejects(put(item,{...response,raw:response.raw.replace('PUBLIC','NEWEST')}),/EDITION_CHANGED/);
  const raw=JSON.stringify({...JSON.parse(response.raw),attachment:'extra'});
  const digest=await sha(raw);
  await assert.rejects(put({...item,sha:digest,bytes:Buffer.byteLength(raw)},{raw,source:{...response.source,sha:digest}}),/EDITION_CHANGED/);
  assert.deepEqual(readShelf(ctx.storage).rows,[]);
  await put(item,response);
  const [snapshot]=readShelf(ctx.storage).rows;
  const changed={...snapshot,title:'local edit'};
  ctx.storage.setItem(shelfKey,JSON.stringify([changed]));
  assert.equal(await unchanged(changed),false);
  await assert.rejects(put(item,response),/LOCAL_CHANGED/);
  await assert.rejects(removeCopy(snapshot,alive,ctx),/LOCAL_CHANGED/);
  assert.deepEqual(readShelf(ctx.storage).rows,[changed]);
});
test('damaged shelves, quota failures and retired accounts never replace originals',async()=>{
  const {item,response}=await file();
  const ctx=storageAt([draft()]);
  const data=ctx.storage.getItem(shelfKey);
  const put=guard=>installCopy(item,response,guard,ctx);
  let calls=0;
  await assert.rejects(put(()=>{if(++calls===2)throw Error('AUTH');}),/AUTH/);
  assert.equal(ctx.storage.getItem(shelfKey),data);
  for(const bad of ['{','[]x','null','{}']){
    ctx.storage.setItem(shelfKey,bad);
    await assert.rejects(put(alive),/LOST/);
    assert.equal(ctx.storage.getItem(shelfKey),bad);
  }
  ctx.storage.setItem(shelfKey,data);
  ctx.storage.setItem=()=>{throw Error('quota');};
  await assert.rejects(put(alive),/LOST/);
  assert.equal(ctx.storage.getItem(shelfKey),data);
});
test('signature retries bind account, predecessor, summary and manuscript with no private copies',async()=>{
  const {storage,values,locks}=storageAt([]);
  const submission={story:draft(),previous:'10',summary:'OUR SYNOPSIS'};
  const get=(id='reader',value=submission)=>reserve(id,value,alive,storage,locks);
  const token=await get();
  assert.equal(await get('reader',{summary:submission.summary,previous:'10',story:draft()}),token);
  assert.notEqual(await get('other'),token);
  for(const edit of [{previous:'11'},{summary:'new title'},{story:draft(1)}])assert.notEqual(await get('reader',{...submission,...edit}),token);
  assert.doesNotMatch(JSON.stringify([...values]),/reader|NEVER PUBLIC|OUR SYNOPSIS|local-0/);
});
