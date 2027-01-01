// Reload the real IDB profile. Inspect boundary calls, not the contents of
// the user's backup. The only data here belongs to a disposable local origin.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from '../check/angel-fixture.mjs';

const app=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
function probe(){
  const stats=window.openWrites={copies:0,bytes:0,writes:0};
  const snapshot=FIA.prototype.exportSnapshot, write=FIA.prototype.writeSnapshot;
  FIA.prototype.exportSnapshot=function(){
    const bytes=snapshot.call(this);
    if(this.key==='sqlite:/data/yuwen.db'){
      ++stats.copies;
      stats.bytes+=bytes.byteLength;
    }
    return bytes;
  };
  FIA.prototype.writeSnapshot=function(...args){
    if(this.key==='sqlite:/data/yuwen.db') ++stats.writes;
    return write.apply(this,args);
  };
}

await withAngel(async (page,base)=>{
  const open=async()=>{
    // Re-enter through the same signed-in local account as the fixture.
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok,null,{timeout:45000});
    return page.evaluate(async()=>{
      const db=YWVecMemApp.db;
      // First view on an existing profile also installs the optional schema.
      const view=await fetch('/api/couple');
      if(!view.ok) throw Error('local list unavailable');
      await __yuwenLocal.flush();
      return {
        ...openWrites,
        size:db.raw.confirmedBytes?.length,
        row:db.get("SELECT content FROM messages WHERE id='original'")?.content,
        memory:db.get("SELECT content FROM memories WHERE id='kept'")?.content,
        job:db.get("SELECT status FROM jobs WHERE id='restart'")?.status,
        silent:!!db.get("SELECT 1 FROM sqlite_master WHERE name='idx_role_silent' AND type='index'"),
        wake:!!db.get("SELECT 1 FROM sqlite_master WHERE name='idx_role_wake' AND type='index'"),
        index:!!db.get("SELECT 1 FROM sqlite_master WHERE name='idx_inventory_pair' AND type='index'"),
        extra:!!db.get("SELECT 1 FROM sqlite_master WHERE name='idx_couple_let_char' AND type='index'")
      };
    });
  };
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    // A running simulation can legitimately write. Test an idle account.
    db.setSetting('yw:initMode','none');
    db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES('original','test-room','user','初稿',1)");
    db.run("INSERT INTO memories(id,character_id,content,source_message_id,created_at) VALUES('kept','test-role','保留記憶','original',1)");
    db.raw.exec("CREATE TABLE test_payload(b BLOB); INSERT INTO test_payload VALUES(zeroblob(2097152));");
    await __yuwenLocal.flush();
  });
  await open(); // finish one-time startup jobs, including their real writes
  const still=await open();
  console.log('idle profile',still);
  assert(still.size>2097152 && still.index && still.extra && still.wake && still.silent);
  assert.equal(still.row,'初稿');
  assert.equal(still.memory,'保留記憶');
  assert.equal(still.copies,0,'unmodified profile exported');
  assert.equal(still.writes,0,'unmodified profile written');
  const edited=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    db.run("UPDATE messages SET content='新訊息' WHERE id='original'");
    await __yuwenLocal.flush();
    await __yuwenLocal.flush();
    return {...openWrites};
  });
  assert.equal(edited.copies,1);
  assert.equal(edited.writes,1);
  const saved=await open();
  assert.equal(saved.row,'新訊息');
  assert.equal(saved.memory,'保留記憶');
  assert.equal(saved.copies,0);

  // DDL alone does not increment total_changes. Check both the main
  // migration and a separate module registering tables after startup.
  for(const index of ['idx_inventory_pair','idx_couple_let_char','idx_role_wake','idx_role_silent']){
    await page.evaluate(async index=>{
      YWVecMemApp.db.raw.exec('DROP INDEX '+index);
      await __yuwenLocal.flush();
    },index);
    const migrated=await open();
    assert(migrated.index && migrated.extra && migrated.wake && migrated.silent && migrated.writes>0,index);
    assert.equal(migrated.row,'新訊息');
    assert.equal(migrated.memory,'保留記憶');
    assert.equal((await open()).copies,0,'repaired index was not persisted');
  }
  await page.evaluate(async()=>{
    YWVecMemApp.db.run("INSERT INTO jobs(id,type,run_at,status,created_at) VALUES('restart','fixture',?,'running',?)",Date.now()+86400000,Date.now());
    await __yuwenLocal.flush();
  });
  const recovered=await open();
  assert.equal(recovered.job,'pending');
  assert(recovered.writes>0);
  const last=await open();
  assert.equal(last.job,'pending');
  assert.equal(last.copies,0);
  assert.equal(last.row,'新訊息');
  assert.equal(last.memory,'保留記憶');
  console.log('✓ actual edits, main and optional index repair, interrupted job and memory survived reopen');
},undefined,page=>page.route('**/index.app.js*',route=>route.fulfill({
  contentType:'text/javascript',body:app+'\n;('+probe.toString()+')();'
})));
