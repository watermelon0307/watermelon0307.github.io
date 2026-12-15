// Node >=22.13. Exercises feed selection and hydration, separate from DOM costs.
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const angel=require('../../yw-angel.js');
const raw=new DatabaseSync(':memory:');
let count=0, returned=0;
const db={raw,
  getSetting:()=>1, setSetting(){throw new Error('unexpected migration')},
  all(sql,...args){ count++;const rows=raw.prepare(sql).all(...args);returned+=rows.length;return rows;},
  get(sql,...args){ count++;const row=raw.prepare(sql).get(...args);if(row)returned++;return row;}
};
angel.migrate(db);
const d={db,now:()=>10001};
const user=raw.prepare("INSERT INTO an_accounts(id,kind,name,handle,created_at,updated_at) VALUES(?,'char',?,?,0,0)");
const post=raw.prepare("INSERT INTO an_posts(id,author,kind,text,ref,gen,created_at) VALUES(?,?,'quote',?,?,'ai',?)");
raw.exec('BEGIN');
for(let i=0;i<2000;i++) user.run('c'+i,'角色'+i,'handle'+i);
for(let i=1;i<=10000;i++) post.run('p'+i,'c'+(i%2000),'河畔的花園 '+i,'p'+Math.max(1,i-42),i);
raw.exec('COMMIT');
const query=()=>angel.feed(d,{limit:20});
for(let i=0;i<8;i++)query();
const times=[];
let queries,rows;
for(let i=0;i<100;i++) {
  count=returned=0;
  const t=performance.now();
  const r=query();
  times.push(performance.now()-t);
  queries=count;rows=returned;
  assert.equal(r.posts.length,20);
  for(const [j,p] of r.posts.entries()) {
    assert.equal(p.id,'p'+(10000-j));
    assert.equal(p.quote.text,'河畔的花園 '+(9958-j));
    assert.equal(p.author.id,'c'+((10000-j)%2000));
  }
}
times.sort((a,b)=>a-b);
const q=n=>+times[n-1].toFixed(3);
console.log(JSON.stringify({node:process.version,sqlite:process.versions.sqlite,users:2000,posts:10000,
  perPage:20,warmup:8,runs:times.length,queries,rows,ms:{p50:q(50),p95:q(95),p99:q(99),max:q(100)}},null,2));
raw.close();
