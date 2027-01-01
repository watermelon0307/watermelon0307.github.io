// Real local SQLite & IndexedDB, including the first boot of a legacy
// profile and its next clean open. No production keys, network or model.
import assert from 'node:assert/strict';
import {prepareAngel,withAngel} from '../check/angel-fixture.mjs';

const total=Number(process.env.EVIDENCE_ROWS||12000);
assert.ok(Number.isSafeInteger(total)&&total>=100&&total<=100000);
await withAngel(async (page,base)=>{
  const snapshot=()=>page.evaluate(()=>{
    const {db}=YWVecMemApp;
    return {
      summary:db.get("SELECT count(*) n,sum(length(meta)) bytes, sum(rowid) ids FROM messages WHERE conversation_id='shelf'"),
      samples:db.all("SELECT rowid,id,kind,meta,content,created_at,deleted_at FROM messages WHERE conversation_id='shelf' AND id NOT GLOB 'quiet_*' ORDER BY rowid")
    };
  });
  const inspect=()=>page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const indexes=db.all("SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_messages_recall','idx_messages_evidence')");
    const reply=await fetch('/api/characters/reader/recalls');
    if(!reply.ok || !/no-store/.test(reply.headers.get('cache-control')))throw Error('private history response');
    const {list}=await reply.json();
    return {indexes:indexes.map(i=>i.name),ids:list.map(t=>t.id),calls:sim.calls,
      integrity:db.get('PRAGMA quick_check').quick_check};
  });
  const reopen=async()=>{
    // Return through the same application entry. The intro strips its flag.
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.YWAngel && window.WarmthOS?.homeReady,null,{timeout:45000});
    await prepareAngel(page);
  };
  await page.evaluate(async total=>{
    const {db}=YWVecMemApp;
    angelAdd('reader',{proactiveOff:true});
    db.tx(()=>{
      db.run('DROP INDEX IF EXISTS idx_messages_evidence');
      db.run("CREATE INDEX IF NOT EXISTS idx_messages_recall ON messages(conversation_id,created_at) WHERE kind='thinking' AND deleted_at IS NULL");
      db.run("INSERT INTO conversations(id,type,title,members,created_at) VALUES('shelf','direct','閱讀','[\"reader\"]',1)");
      const card=(id,meta,at)=>db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'shelf','reader','thinking','記錄',?,?)",id,meta,at);
      card('old',JSON.stringify({mems:['遠方的湖']}),1);
      card('blank','{}',2);
      card('bad','{',3);
      card('not_array','{"mems":"不應顯示"}',4);
      card('null','{"mems":null}',5);
      card('gone','{"mems":["舊筆記"]}',6);
      db.run("UPDATE messages SET deleted_at=9 WHERE id='gone'");
      db.run(`WITH RECURSIVE n(k) AS (VALUES(1) UNION ALL SELECT k+1 FROM n WHERE k<?)
        INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
        SELECT 'quiet_'||k,'shelf','reader','thinking','想法',json_object('mems',json_array(),'n',k),k+8 FROM n`,total);
    });
    await __yuwenLocal.flush();
  },total);
  const initial=await snapshot();
  assert.equal(initial.summary.n,total+6);
  const original={indexes:['idx_messages_recall'],ids:['old'],calls:0,integrity:'ok'};
  assert.deepEqual(await inspect(),original);
  await reopen();
  const migrated={...original,indexes:['idx_messages_evidence']};
  assert.deepEqual(await inspect(),migrated);
  assert.deepEqual(await snapshot(),initial);
  await page.evaluate(()=>__yuwenLocal.flush());
  await reopen();
  assert.deepEqual(await inspect(),migrated);
  assert.deepEqual(await snapshot(),initial);
  const write=async (id,meta)=>{
    await page.evaluate(([id,meta])=>{YWVecMemApp.db.run('UPDATE messages SET meta=? WHERE id=?',meta,id);},[id,meta]);
  };
  await write('blank','{"mems":["加入"]}');
  assert.deepEqual((await inspect()).ids,['blank','old']);
  await write('blank','{"mems":[]}');
  assert.deepEqual((await inspect()).ids,['old']);
  await write('bad','{"mems":["修正"]}');
  assert.deepEqual((await inspect()).ids,['bad','old']);
  await page.evaluate(()=>{YWVecMemApp.db.run("UPDATE messages SET deleted_at=9 WHERE id='bad'");});
  assert.deepEqual(await inspect(),migrated);
  console.log('✓ Recall index migration, invalid metadata, persisted rows, selection and revocation',total);
});
