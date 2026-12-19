import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {compare} from '../../yw-cloud-merge.mjs';
import '../../yw-files.js';
function fixture(t){
  const c=new DatabaseSync(':memory:');
  t.after(()=>c.close());
  c.exec('CREATE TABLE todos(id TEXT PRIMARY KEY,title TEXT NOT NULL,note TEXT,due_at INTEGER,done_at INTEGER,created_by TEXT,created_at INTEGER)');
  let serial=0;
  const db={
    all:(q,...p)=>c.prepare(q).all(...p),get:(q,...p)=>c.prepare(q).get(...p),run:(q,...p)=>c.prepare(q).run(...p),
    tx(fn) {
      const name='s'+(++serial);
      c.exec('SAVEPOINT '+name);
      try {const result=fn();c.exec('RELEASE '+name);return result;}
      catch(e){c.exec('ROLLBACK TO '+name+'; RELEASE '+name);throw e;}
    }
  };
  const events=[],h={db,now:()=>1896000000000,current:()=>true,
    changed:v=>events.push(v),
    hash:s=>createHash('sha256').update(s).digest('hex')};
  // The real host buffers file notices until the outer commit.
  const docs=YWFiles.open({db,now:h.now,current:()=>h.current()});
  h.file=v=>docs.write(v);
  function add(id,title,text,parent='',kind='text'){
    docs.write({op:'create',kind,id,title,text,parent});
  }
  function task(id,title,note='',due=null,done=null,owner='user'){
    db.run('INSERT INTO todos VALUES(?,?,?,?,?,?,?)',id,title,note,due,done,owner,h.now()-1000);
  }
  return {db,h,events,add,task,docs};
}
const check=(local,remote,rev=6)=>compare(local.h,remote.db,rev);
const stamps=it=>it.entries.map(r=>r.stamp);
const id='essay_123456',td='td_entry0001',dir='leaflet_5678910';
test('same row is skipped, independent rows survive a real savepoint commit, replay once',t=>{
  const a=fixture(t),b=fixture(t);
  a.add(id,'雲朵','原文');
  b.add(id,'雲朵','原文');
  b.add(dir,'雲','', '', 'folder');
  b.add('article_98322','花園','雲上的花園',dir);
  b.task(td,'植栽','澆水',8999123101234,1677000000000);
  const m=check(a,b);
  assert.equal(m.same,1);
  assert.equal(m.entries.length,2);
  assert.deepEqual(m.entries[0].remote.path,['雲']);
  const keys=stamps(m);
  const entry=m.entries[0];
  entry.remote.text='forged';
  entry.title='forged';
  entry.remote.path[0]='changed';
  entry.id=id;
  assert.deepEqual(m.apply(keys),{files:1,tasks:1});
  assert.deepEqual(a.events,[{files:1,tasks:1}]);
  assert.equal(a.db.get("SELECT body FROM os_documents WHERE title='花園' AND parent=''").body,'雲上的花園');
  assert.equal(a.db.get('SELECT done_at FROM todos WHERE id=?',td).done_at,1677000000000);
  assert.throws(()=>m.apply(keys),/SAVE_STALE/);
  assert.deepEqual(check(a,b,7).entries,[]);
  a.db.run('DELETE FROM todos');
  assert.deepEqual(check(a,b,8).entries,[]);
  assert.equal(a.db.all('SELECT * FROM os_merge_receipts').length,2);
  assert(!JSON.stringify(a.db.all('SELECT * FROM os_merge_receipts')).includes('花園'));
});
test('same id and Unicode name collisions keep every local edit, even a later one',t=>{
  const a=fixture(t),b=fixture(t);
  a.add(id,'My song','手機');
  a.add('file_other_xx','MY SONG (r6)','更早的備份');
  a.task(td,'帶上雨傘','三點');
  b.add(id,'ＭＹ song','雲端');
  b.task(td,'帶上雨傘','兩點');
  const m=check(a,b);
  assert(m.entries.every(x=>x.conflict));
  assert.equal(m.entries[0].title,'ＭＹ song (r6-1)');
  assert.equal(m.entries[1].title,'帶上雨傘 (r6)');
  assert.equal(m.entries[0].local.text,'手機');
  m.apply(stamps(m));
  assert.equal(a.db.get('SELECT note FROM todos WHERE id=?',td).note,'三點');
  assert.equal(a.db.get('SELECT count(*) AS n FROM todos').n,2);
  assert.equal(a.db.get('SELECT body FROM os_documents WHERE id=?',id).body,'手機');
  assert.equal(a.db.get('SELECT count(*) AS n FROM os_documents').n,3);
  a.db.run("UPDATE os_documents SET body='本機後續' WHERE title=? ",m.entries[0].title);
  assert.equal(check(a,b,16).entries.length,0);
});
test('hidden folders, discarded local rows, non-user tasks, non-text documents and invalid paths are excluded',t=>{
  const a=fixture(t),b=fixture(t);
  for(const d of [a,b]){
    d.add(dir,'本機目錄','','','folder');
    d.add(id,'文字','private',dir);
  }
  a.docs.write({op:'trash',id:dir,rev:1});
  b.add('folder_hidden','封存','','','folder');
  b.add('essay_overhere','另一份','private','folder_hidden');
  b.docs.write({op:'trash',id:'folder_hidden',rev:1});
  b.add('table_puzzle','劇本','private','','table');
  b.task(td,'private',null,null,null,'ch_1249');
  b.task('td_1234','\u202eprivate');
  b.db.run("UPDATE os_documents SET parent=id WHERE id='folder_hidden'");
  const m=check(a,b);
  assert.equal(m.entries.length,0);
  assert(!JSON.stringify(m).includes('private'));
  assert.equal(m.skipped,2);
});
test('any late conflict, replaced writer or foreign selection aborts the transaction',t=>{
  const a=fixture(t),b=fixture(t);
  b.add(id,'文件','資料');
  const m=check(a,b);
  assert.throws(()=>m.apply(['unknown']),/SAVE_STALE/);
  assert.throws(()=>m.apply([...stamps(m),...stamps(m)]),/SAVE_MERGE_LIMIT/);
  a.h.current=()=>false;
  assert.throws(()=>m.apply(stamps(m)),/SAVE_STALE/);
  a.h.current=()=>true;
  a.add('article_other','文件','late change');
  assert.throws(()=>m.apply(stamps(m)),/SAVE_STALE/);
  assert.equal(a.db.get('SELECT count(*) AS n FROM os_documents').n,1);
  assert.equal(a.db.get('SELECT body FROM os_documents').body,'late change');
});
test('a mid-batch file capacity error rolls back tasks, files, receipts and notifications',t=>{
  const a=fixture(t),b=fixture(t);
  a.task(td,'打掃','整理');
  b.task(td,'打掃','整理一下');
  b.add(id,'甲','甲');
  b.add(dir,'乙','乙');
  const write=a.h.file;
  let n=0;
  a.h.file=row=>{write(row);if(++n===2)throw Error('out_of_space');};
  const m=check(a,b);
  assert.equal(m.entries[0].kind,'task');
  assert.throws(()=>m.apply(stamps(m)),/out_of_space/);
  assert.equal(n,2);
  assert.deepEqual(a.events,[]);
  assert.equal(a.db.get('SELECT count(*) AS n FROM todos').n,1);
  assert.equal(a.db.get('SELECT count(*) AS n FROM os_documents').n,0);
  assert.equal(a.db.get("SELECT 1 FROM sqlite_schema WHERE name='os_merge_receipts'"),undefined);
  const retry=check(a,b);
  assert.deepEqual(retry.apply(stamps(retry)),{files:2,tasks:1});
});
test('a user can commit one row and come back without dropping the remainder',t=>{
  const a=fixture(t),b=fixture(t);
  for(let n=0;n<53;n++)b.task('td_note'+n,'項目'+n);
  const m=check(a,b);
  assert.throws(()=>m.apply(stamps(m)),/SAVE_MERGE_LIMIT/);
  assert.throws(()=>m.apply([]),/SAVE_MERGE_LIMIT/);
  m.apply([m.entries[44].stamp]);
  assert.equal(check(a,b).entries.length,52);
  assert.equal(a.db.get('SELECT title FROM todos').title,m.entries[44].title);
});
test('oversized data and computed tables fail closed',t=>{
  const a=fixture(t),b=fixture(t);
  b.db.run('DROP TABLE todos');
  b.db.run("CREATE VIEW todos AS SELECT 'oops' AS title");
  assert.throws(()=>check(a,b),/SAVE_CORRUPT/);
  b.db.run('DROP VIEW todos');
  b.add(id,'資料','123');
  b.db.run("UPDATE os_documents SET body=zeroblob(25165825)");
  assert.throws(()=>check(a,b),/SAVE_MERGE_LIMIT/);
  b.db.run("UPDATE os_documents SET body='123'");
  b.db.run("ALTER TABLE os_documents ADD COLUMN forged AS (id)");
  assert.throws(()=>check(a,b),/SAVE_CORRUPT/);
});
