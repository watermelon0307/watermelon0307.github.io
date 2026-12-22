import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {compare,historyScope} from '../../yw-cloud-merge.mjs';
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

const folder=(d,id,title,parent='')=>d.add(id,title,'',parent,'folder');
const sub='session_123456',empty='empty_123456',other='other_123456',nested='nested_0123456';
test('keep folders is opt-in, previews Unicode name collisions, creates only the shared selected branch and one empty leaf',t=>{
  const a=fixture(t),b=fixture(t);
  folder(a,dir,'Home');
  folder(a,'other_folder0','home (r6)');
  a.add(id,'週三','本機',dir);
  folder(b,dir,'ＨＯＭＥ');
  folder(b,sub,'練習 <b> & "音"',dir);
  folder(b,empty,'空白',sub);
  folder(b,'private_dir01','未勾選',dir);
  b.add(id,'週三','他端',sub);
  b.add(other,'週四','另一份',sub);
  b.add(nested,'週五','不取回','private_dir01');
  b.task(td,'讀書','進度');
  const m=check(a,b);
  assert.equal(m.entries.length,4);
  assert.equal(m.tree.entries.length,5);
  const chosen=m.tree.entries.filter(r=>r.remote.id!==nested);
  const changed=chosen.find(r=>r.remote.id===id);
  assert.deepEqual(changed.branch.map(d=>d.title),['ＨＯＭＥ (r6-1)','練習 <b> & "音"']);
  assert.equal(changed.title,'週三');
  assert.equal(changed.local.text,'本機');
  assert(changed.conflict);
  assert.equal(chosen.find(r=>r.remote.id===empty).branch.length,3);
  const target=changed.branch[1].id,top=changed.branch[0].id;
  changed.branch[0].title='變造';
  changed.branch[1].id=dir;
  changed.remote.text='取代本機';
  const result=m.apply(chosen.map(r=>r.stamp),true);
  assert.deepEqual(result,{files:2,folders:3,tasks:1});
  assert.deepEqual(a.events,[result]);
  assert.equal(a.db.get('SELECT title FROM os_documents WHERE id=?',top).title,'ＨＯＭＥ (r6-1)');
  assert.equal(a.db.get('SELECT parent FROM os_documents WHERE id=?',target).parent,top);
  assert.deepEqual(a.db.all('SELECT title FROM os_documents WHERE parent=? ORDER BY title',target).map(r=>r.title).sort(),['週三','週四','空白'].sort());
  assert.equal(a.db.get('SELECT body FROM os_documents WHERE id=?',id).body,'本機');
  assert.equal(a.db.get('SELECT parent FROM os_documents WHERE body=?','他端').parent,target);
  assert.equal(a.db.get('SELECT 1 FROM os_documents WHERE title=?','未勾選'),undefined);
  assert.throws(()=>m.apply([changed.stamp],false),/SAVE_STALE/);
  const retry=check(a,b,9);
  assert.deepEqual(retry.entries.map(r=>r.remote.id),[nested]);
  assert.deepEqual(retry.tree.entries.map(r=>r.remote.id),[nested]);
  assert.equal(retry.tree.entries[0].branch[0].title,'ＨＯＭＥ (r9)');
  assert.equal(a.db.get('SELECT count(*) n FROM os_merge_receipts').n,7);
  assert.equal(a.db.get("SELECT count(*) n FROM os_merge_receipts WHERE category='tree'").n,3);
  assert(!JSON.stringify(a.db.all('SELECT * FROM os_merge_receipts')).includes('練習'));
});
test('same root content may belong to a separate directory, with no extra copies on retry across modes',t=>{
  const a=fixture(t),b=fixture(t);
  a.add(id,'山','遙望');
  folder(b,dir,'筆記');
  b.add(other,'山','遙望',dir);
  b.add(nested,'水','流動',dir);
  const m=check(a,b);
  assert.deepEqual(m.entries.map(r=>r.title),['水']);
  assert.equal(m.tree.entries.length,2);
  const duplicate=m.tree.entries.find(r=>r.title==='山');
  assert.throws(()=>m.apply([duplicate.stamp],false),/SAVE_STALE/);
  m.apply(stamps(m));
  assert.equal(a.db.get('SELECT parent FROM os_documents WHERE id=?',nested).parent,'');
  const x=check(a,b);
  assert.deepEqual(x.tree.entries.map(r=>r.title),['山']);
  x.apply([duplicate.stamp],true);
  assert.equal(a.db.get('SELECT count(*) n FROM os_documents').n,4);
  const y=check(a,b,12);
  assert.equal(y.entries.length,0);
  assert.equal(y.tree,null);
});
test('new children of locally removed folders, cycles, invalid IDs, private-only folders and tombstones are not offered',t=>{
  const a=fixture(t),b=fixture(t);
  for(const v of [a,b])folder(v,dir,'隱藏的父層');
  a.docs.write({op:'trash',id:dir,rev:1});
  folder(b,sub,'隱藏子層',dir);
  b.add(id,'資料','私人',sub);
  folder(b,empty,'私人目錄');
  b.add('table_top_20','劇本','秘密',empty,'table');
  folder(b,'folder_trashed','隱藏空夾');
  b.add('file_trashed01','棄用','私人','folder_trashed');
  b.docs.write({op:'trash',id:'file_trashed01',rev:1});
  folder(b,'folder_loop1','迴圈');
  b.add('within_loop1','失聯','私人','folder_loop1');
  b.db.run("UPDATE os_documents SET parent=id WHERE id='folder_loop1'");
  folder(b,'invalid_name0','私人根');
  b.add('file_invalid0','檔案','私人','invalid_name0');
  b.db.run("UPDATE os_documents SET id='bad' WHERE id='invalid_name0'");
  b.db.run("UPDATE os_documents SET parent='bad' WHERE id='file_invalid0'");
  const m=check(a,b);
  assert.equal(m.entries.length,0);
  assert.equal(m.tree,null);
  assert(!/私人|隱藏|秘密|迴圈/.test(JSON.stringify(m)));
});
test('an empty folder alone is durable and respects a receipt after trash and purge',t=>{
  const a=fixture(t),b=fixture(t);
  folder(b,empty,'待整理');
  const m=check(a,b);
  assert.deepEqual(m.entries,[]);
  assert.throws(()=>m.apply(stamps(m.tree)),/SAVE_STALE/);
  assert.deepEqual(m.apply(stamps(m.tree),true),{folders:1,files:0,tasks:0});
  const row=m.tree.entries[0];
  assert.notEqual(row.id,empty);
  a.docs.write({op:'trash',id:row.id,rev:1});
  a.docs.write({op:'purge',id:row.id,confirm:row.title,rev:2});
  assert.equal(check(a,b,7).tree,null);
});
test('a new target collision, changed visibility, or a failure inside the nested transaction rolls back every write',t=>{
  const a=fixture(t),b=fixture(t);
  folder(b,dir,'筆記');
  folder(b,sub,'寫生',dir);
  b.add(id,'石橋','素描',sub);
  const stale=check(a,b);
  folder(a,dir,'筆記');
  assert.throws(()=>stale.apply(stamps(stale.tree),true),/SAVE_STALE/);
  const moved=check(a,b);
  a.docs.write({op:'trash',id:dir,rev:1});
  assert.throws(()=>moved.apply(stamps(moved.tree),true),/SAVE_STALE/);
  a.docs.write({op:'restore',id:dir,rev:2});
  const run=check(a,b);
  const send=a.h.file;
  a.h.file=r=>{send(r);if(r.kind==='text')throw Error('out_of_space');};
  assert.throws(()=>run.apply(stamps(run.tree),true),/out_of_space/);
  assert.equal(a.db.get('SELECT count(*) n FROM os_documents').n,1);
  assert.equal(a.db.get("SELECT 1 FROM sqlite_schema WHERE name='os_merge_receipts'"),undefined);
  assert.deepEqual(a.events,[]);
});
test('folder depth and quota are checked on actual rows, shared ancestors count once',t=>{
  const a=fixture(t),b=fixture(t);
  let parent='';
  for(let i=1;i<=12;i++){
    folder(b,'folder_test_'+i,'第'+i+'層',parent);
    parent='folder_test_'+i;
  }
  for(let i=0;i<39;i++)b.add('nested_file_'+i,'檔案'+i,'內容',parent);
  const m=check(a,b);
  assert.throws(()=>m.apply(stamps(m.tree),true),/SAVE_MERGE_LIMIT/);
  assert.deepEqual(m.apply(stamps(m.tree).slice(1),true),{folders:12,files:38,tasks:0});
  assert.equal(a.db.get('SELECT count(*) n FROM os_documents').n,50);
  assert.equal(a.docs.listing({parent:m.tree.entries[1].branch.at(-1).id}).total,38);
  assert.equal(check(a,b).tree.entries.length,1);
});

test('a trashed copy excludes new cloud children in both modes until restored, even for a different cloud revision',t=>{
  const a=fixture(t),b=fixture(t);
  folder(b,dir,'原資料夾');
  folder(b,sub,'待整理',dir);
  b.add(id,'手稿','第一章',sub);
  const first=check(a,b);
  first.apply(stamps(first.tree),true);
  const parent=first.tree.entries[0].branch[0].id;
  assert.notEqual(parent,dir);
  assert(!JSON.stringify(a.db.all('SELECT * FROM os_merge_receipts')).includes(dir));
  b.add(other,'未整理','不公開',sub);
  folder(b,empty,'空白',sub);
  const next=check(a,b,7);
  assert.deepEqual(next.entries.map(r=>r.title),['未整理']);
  assert.equal(next.tree.entries.length,2);
  a.docs.write({op:'trash',id:parent,rev:1});
  assert.throws(()=>next.apply(stamps(next.tree),true),/SAVE_STALE/);
  const hidden=check(a,b,8);
  assert.equal(hidden.entries.length,0);
  assert.equal(hidden.tree,null);
  assert(!/未整理|不公開|空白/.test(JSON.stringify(hidden)));
  a.docs.write({op:'restore',id:parent,rev:2});
  const reopened=check(a,b,9);
  assert.equal(reopened.tree.entries.length,2);
  assert.deepEqual(reopened.apply(stamps(reopened.tree),true),{files:1,tasks:0,folders:3});
});
test('a different selection from the same version after a purge uses a fresh folder and preserves old receipts',t=>{
  const a=fixture(t),b=fixture(t);
  folder(b,dir,'文章');
  b.add(id,'一','甲',dir);
  b.add(other,'二','乙',dir);
  const first=check(a,b);
  const file=first.tree.entries[0];
  const before=file.branch[0].id;
  first.apply([file.stamp],true);
  for(const [id,title] of [[file.id,file.title],[before,'文章']]){
    a.docs.write({op:'trash',id,rev:1});
    a.docs.write({op:'purge',id,rev:2,confirm:title});
  }
  const second=check(a,b);
  assert.equal(second.tree.entries.length,1);
  assert.notEqual(second.tree.entries[0].branch[0].id,before);
  assert.deepEqual(second.apply(stamps(second.tree),true),{files:1,tasks:0,folders:1});
  assert.equal(check(a,b).tree,null);
});

test('selected cloud task conflicts keep the restricted note prefix on the new ID',t=>{
  const a=fixture(t),b=fixture(t),source='td_note_'+'f'.repeat(48);
  a.task(source,'書店','本機留下');
  b.task(source,'書店','另一份內容');
  const m=check(a,b);
  assert.equal(m.entries.length,1);
  assert.ok(m.entries[0].conflict);
  m.apply(stamps(m));
  const row=a.db.get('SELECT id FROM todos WHERE note=?','另一份內容');
  assert.match(row.id,/^td_note_merge_/);
  assert.equal(a.db.get('SELECT note FROM todos WHERE id=?',source).note,'本機留下');
});

test('A conflict copy of a private appointment keeps duration and never overwrites the local task',t=>{
  for(const suffix of ['f'.repeat(48),'merge_'+'a'.repeat(40),'copy_'+'2'.repeat(32)]){
    const a=fixture(t),b=fixture(t),source='td_note_meet_90_'+suffix,due=Date.UTC(2027,0,31,20);
    a.task(source,'手作社','本機備註',due);
    b.task(source,'手作社','另一台裝置的備註',due);
    const m=check(a,b);
    assert.equal(m.entries.length,1);
    assert.ok(m.entries[0].conflict);
    m.apply(stamps(m));
    const row=a.db.get('SELECT id,due_at FROM todos WHERE note=?','另一台裝置的備註');
    assert.match(row.id,/^td_note_meet_90_merge_[a-f0-9]{40}$/);
    assert.equal(row.due_at,due);
    assert.equal(a.db.get('SELECT note FROM todos WHERE id=?',source).note,'本機備註');
  }
});

const recover=(a,b,latest,rev=17)=>compare(a.h,b.db,rev,historyScope(latest.db));

test('an old save can add reviewed copies only, with the original deadline disabled by default',t=>{
  const a=fixture(t),b=fixture(t),latest=fixture(t);
  const due=1999100000000,done=1896100000000;
  for(const [d,name] of [[a,'local'],[b,'old'],[latest,'new']]){
    d.add(dir,'社刊','','','folder');
    d.add(id,name+'.txt',name+' | 文稿',dir);
    d.task(td,'校稿',name+' | 備註',due,done);
    d.task('td_note_meet_30_hidden','不公開',name+' | 私人會議',due);
    d.task('td_note_private','私人',name+' | 備忘錄');
    d.task('td_role_12345','角色',name+' | 角色任務',null,null,'someone');
  }
  const m=recover(a,b,latest);
  assert.ok(m.current());
  assert.equal(m.tree,null);
  assert.deepEqual(m.entries.map(r=>r.remote.title),['old.txt','校稿']);
  assert.deepEqual(m.entries[0].remote.path,['社刊']);
  assert.equal(m.entries[0].local.title,'local.txt');
  assert.equal(m.entries[0].remote.text,'old | 文稿');
  assert.equal(m.entries[1].remote.due,due);
  assert.ok(m.entries.every(r=>r.title.endsWith('(r17)')&&r.id!==r.remote.id));
  assert.doesNotMatch(JSON.stringify(m),/new \||不公開|私人|角色任務|備忘錄/);
  assert.throws(()=>m.apply(stamps(m),true),/SAVE_STALE/);
  assert.deepEqual(m.apply(stamps(m)),{files:1,tasks:1});
  assert.equal(a.db.get('SELECT body FROM os_documents WHERE id=?',id).body,'local | 文稿');
  assert.equal(a.db.get('SELECT body FROM os_documents WHERE title=? AND parent=?',m.entries[0].title,'').body,'old | 文稿');
  const copy=a.db.get('SELECT * FROM todos WHERE id=?',m.entries[1].id);
  assert.equal(copy.due_at,null);
  assert.equal(copy.done_at,done);
  assert.equal(copy.note,'old | 備註');
  assert.match(copy.id,/^td_note_restore_[a-f0-9]{40}$/);
  assert.equal(a.db.get('SELECT note FROM todos WHERE id=?',td).note,'local | 備註');
  assert.deepEqual(a.events,[{files:1,tasks:1}]);
  assert.equal(m.current(),false);
  assert.throws(()=>m.apply(stamps(m)),/SAVE_STALE/);
  assert.deepEqual(recover(a,b,latest,18).entries,[]);
});

test('explicit selection can carry a task deadline, while forged rows and stale reviews cannot write',t=>{
  const a=fixture(t),b=fixture(t),latest=fixture(t);
  const due=1935200000000;
  for(const [d,name] of [[a,'local'],[b,'old'],[latest,'new']])d.task(td,name,'內容',due);
  const m=recover(a,b,latest);
  m.entries[0].remote.title='forged';
  assert.throws(()=>m.apply(['forged'],false,true),/SAVE_STALE/);
  assert.throws(()=>m.apply(stamps(m),false,'true'),/SAVE_STALE/);
  a.db.run('UPDATE todos SET created_at=created_at+1');
  assert.equal(m.current(),false);
  assert.throws(()=>m.apply(stamps(m)),/SAVE_STALE/);
  assert.equal(recover(a,b,latest).entries.length,0);
  a.db.run('UPDATE todos SET created_at=created_at-1');
  const fresh=recover(a,b,latest);
  assert.equal(fresh.apply(stamps(fresh),false,true).tasks,1);
  const restored=a.db.get('SELECT * FROM todos WHERE id=?',fresh.entries[0].id);
  assert.equal(restored.due_at,due);
  assert.equal(restored.title,'old (r17)');
  assert.equal(restored.created_by,'user');
});

test('removed, orphaned and replaced archive entries never match by name or ID alone',t=>{
  for(const side of [0,1,2]){
    const a=fixture(t),b=fixture(t),latest=fixture(t);
    for(const [d,name] of [[a,'local'],[b,'old'],[latest,'new']]){
      d.add(dir,'圖書館','','','folder');
      d.add(id,'讀書筆記',name,dir);
      d.task(td,'同名',name);
    }
    const changed=[a,b,latest][side];
    changed.db.run('UPDATE os_documents SET removed=1 WHERE id=?',dir);
    changed.db.run('UPDATE todos SET created_by=?','role');
    assert.deepEqual(recover(a,b,latest).entries,[]);
    changed.db.run('UPDATE os_documents SET removed=NULL,parent=? WHERE id=?',dir,dir);
    changed.db.run("UPDATE todos SET created_by='user',created_at=created_at+1");
    assert.deepEqual(recover(a,b,latest).entries,[]);
    changed.db.run("UPDATE os_documents SET parent='' WHERE id=?",dir);
    changed.db.run('DELETE FROM os_documents WHERE id=?',id);
    changed.add('different_doc1','讀書筆記','new name',dir);
    changed.db.run('DELETE FROM todos');
    changed.task('td_other_0001','同名','private');
    assert.deepEqual(recover(a,b,latest).entries,[]);
  }
});

test('history gates use bounded metadata, reject an unknown schema and fail closed on late local changes',t=>{
  const a=fixture(t),b=fixture(t),latest=fixture(t);
  for(const [d,name] of [[a,'local'],[b,'old'],[latest,'new']]){
    d.add(id,'文稿',name);
    d.task(td,'任務',name);
  }
  const reads=[],view=historyScope({all:q=>{reads.push(q);return latest.db.all(q);}});
  assert.ok(view.files.has(id)&&view.tasks.has(td));
  assert.ok(reads.filter(q=>/FROM (?:os_documents|todos)/.test(q)).every(q=>!/\b(?:body|note)\b/i.test(q)));
  const m=recover(a,b,latest);
  a.db.run("UPDATE os_documents SET body='late edit'");
  assert.equal(m.current(),false);
  assert.throws(()=>m.apply(stamps(m)),/SAVE_STALE/);
  assert.equal(a.events.length,0);
  latest.db.run('ALTER TABLE todos ADD COLUMN private INTEGER DEFAULT 1');
  assert.throws(()=>recover(a,b,latest),/SAVE_OLD/);
  b.db.run('ALTER TABLE os_documents ADD COLUMN locked INTEGER DEFAULT 1');
  assert.throws(()=>compare(a.h,b.db,17,view),/SAVE_OLD/);
});
