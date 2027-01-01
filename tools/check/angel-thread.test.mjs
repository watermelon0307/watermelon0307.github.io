import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import Angel from '../../yw-angel.js';

test('ANGEL comment index is reversible, keeps old rows and covers the visible count',t=>{
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  raw.exec("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL)");
  const plans=[];
  const db={
    raw, get:(q,...a)=>raw.prepare(q).get(...a), run:(q,...a)=>raw.prepare(q).run(...a),
    all(q,...a){
      if(q.includes('FROM an_comments c WHERE'))plans.push([q,raw.prepare('EXPLAIN QUERY PLAN '+q).all(...a).map(r=>r.detail).join(' ')]);
      return raw.prepare(q).all(...a);
    },
    getSetting(k,fallback){const r=db.get('SELECT value FROM settings WHERE key=?',k);return r?JSON.parse(r.value):fallback;},
    setSetting(k,v){db.run('INSERT OR REPLACE INTO settings VALUES(?,?)',k,JSON.stringify(v));}
  };
  const index=()=>db.get("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_an_comments_active'");
  const count=()=>db.get('SELECT count(*) AS n FROM an_comments').n;
  Angel.migrate(db);
  const D={db,now:()=>5000};
  db.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,created_at) VALUES('p','me','post','天氣','user','private',100)");
  db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES('hidden','block',100)");
  db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<24000)
    INSERT INTO an_comments(id,post,author,text,deleted,gen,created_at)
    SELECT 'c'||i,'p',CASE WHEN i%3=0 THEN 'hidden' ELSE 'actor'||(i%53) END,'舊資料'||i,i%7=0,'ai',200 FROM seq`);
  assert.equal(count(),24000);
  assert.deepEqual(Angel.rollbackStep(db,'comment_counts').dropped,[]);
  assert.equal(index(),undefined);
  assert.equal(count(),24000);
  assert.ok(db.get("SELECT name FROM sqlite_master WHERE name='idx_an_comments_post'"));
  Angel.migrate(db);
  Angel.migrate(db);
  assert.ok(index());
  // A portable restore can keep settings and tables without the index.
  // Don't rely on the presence of the migration receipt alone.
  const receipt=db.getSetting('an:mig:comment_counts');
  raw.exec('DROP INDEX idx_an_comments_active');
  assert.equal(index(),undefined);
  Angel.migrate({...db});
  assert.ok(index(),'rebuild absent index on restored handle');
  assert.deepEqual(db.getSetting('an:mig:comment_counts'),receipt);
  assert.equal(count(),24000);
  const read=options=>Angel.post(D,'p',options);
  const first=read({thread:'recent'});
  assert.equal(first.thread.length,30);
  assert.equal(first.comments,24000-8000-3428+1142);
  const before=first.thread.map(c=>c.id);
  db.run("INSERT INTO an_comments(id,post,author,text,gen,created_at) VALUES('pushed','p','me','新留言','user',200)");
  const older=read({thread:'older',cursor:first.threadPage.older});
  assert.equal(older.thread.length,30);
  assert.ok(!older.thread.some(c=>before.includes(c.id)));
  assert.deepEqual(read({thread:'newer',cursor:older.threadPage.newer}).thread.map(c=>c.id),before);
  const active=plans.filter(([q])=>q.includes('COUNT(*)'));
  assert.ok(active.length && active.every(([,plan])=>plan.includes('idx_an_comments_active')));
  const pages=plans.filter(([q])=>q.startsWith('SELECT c.*'));
  assert.ok(pages.length>=3 && pages.every(([,plan])=>plan.includes('idx_an_comments_post') && !plan.includes('TEMP B-TREE')));
  assert.ok(pages.some(([,plan])=>plan.includes('rowid<?')));
  assert.ok(pages.some(([,plan])=>plan.includes('rowid>?')));
  assert.equal(count(),24001);
  assert.equal(db.get("SELECT text FROM an_comments WHERE id='c1'").text,'舊資料1');
});
