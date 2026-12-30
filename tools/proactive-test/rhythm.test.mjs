// Check the actual shipped time-window queries against the original full scan.
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const app=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function section(start,end) {
  const a=app.indexOf(start),b=app.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a,start);
  return app.slice(a,b);
}
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE messages(id INTEGER PRIMARY KEY,sender TEXT,created_at INTEGER,kind TEXT,content TEXT,meta TEXT,deleted_at INTEGER);
  ${section('CREATE INDEX IF NOT EXISTS idx_messages_rhythm','CREATE INDEX IF NOT EXISTS idx_messages_operation')}`);
const add=db.prepare("INSERT INTO messages(sender,created_at,kind,content,meta,deleted_at) VALUES(?,?,'text',?,?,?)");
const ctx={Date,ot:db=>db.prefs,LpA:x=>x==='goodnight'};
vm.runInNewContext([
  section('ix = 300;\nfunction sZ','function rZ('),
  section('const WeA = 36e5, ib =','function eSA('),
  section('function L1(e)','// 主動私訊的安靜時段'),
  'this.samples=ywRhythmSamples;this.sql=ywRhythmSql;this.ranges=ywRhythmRanges;'
].join('\n'),ctx);
const day=86400000,minute=60000;
let queries=0;
const wrapper={
  prefs:{autoRhythm:true,sleepStart:'23:00',sleepEnd:'08:00'},
  all:(q,...a)=>{queries++;return db.prepare(q).all(...a);}
};
const nowTest=new Date('2026-12-15T12:00:00Z');
const plan=db.prepare('EXPLAIN QUERY PLAN '+ctx.sql).all(JSON.stringify(ctx.ranges(nowTest))).map(x=>x.detail);
assert.equal(plan.filter(line=>line.includes('SEARCH messages') && line.includes('idx_messages_rhythm')).length,3,plan.join('\n'));
assert.ok(plan.every(line=>!line.includes('SCAN messages')&&!line.includes('TEMP B-TREE')),plan.join('\n'));
const reference=db.prepare(`SELECT created_at FROM messages WHERE sender='user' AND deleted_at IS NULL
    AND json_valid(meta) AND json_extract(meta,'$.imported') IS NULL AND json_extract(meta,'$.noMem') IS NULL
    AND NOT coalesce(json_extract(meta,'$.recalled'),0) AND NOT coalesce(json_extract(meta,'$.rejected'),0)
    AND created_at>? AND created_at<=?`);
let seed=43811;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const prior=process.env.TZ;
const zones={
  'Asia/Taipei':['2026-12-17','2024-03-06'],
  'America/New_York':['2026-03-14','2026-11-08'],
  'Europe/Berlin':['2026-04-03','2026-10-30'],
  'Australia/Lord_Howe':['2026-04-11','2026-10-11'],
  'America/Santiago':['2026-09-11','2026-04-12'],
  'Pacific/Apia':['2012-01-04'],
  'Asia/Kathmandu':['2027-01-04']
};
let n=0,maxRows=0;
try {
  for(const [zone,anchors] of Object.entries(zones)) {
    process.env.TZ=zone;
    for(const anchor of anchors) {
      const base=new Date(anchor+'T12:34:56.789').getTime();
      for(const count of [0,1,7,30,77,200,2000]) {
        const now=new Date(base+Math.floor((rand()-.5)*86400000));
        const t=now.getTime(),low=t-14*day;
        db.exec('DELETE FROM messages; BEGIN');
        function row(at){add.run('user',at,'x','{}',null);}
        row(low);row(low+1);row(t);row(t+1);
        for(let k=0;k<count;k++)row(low+Math.floor(rand()*14*day));
        for(const at of [t-day,t-2*day,t-3*day]) {row(at);row(at);}
        if (count===2000) {
          for(let i=0;i<14;i++){
            const d=new Date(t-i*day);
            d.setHours(5,0,0,0);
            for(const delta of [-1,0,1])row(d.getTime()+delta);
          }
        }
        db.exec('COMMIT');
        const all=reference.all(low,t).map(r=>r.created_at), samples=ctx.samples(wrapper,now);
        assert.deepEqual(ctx.EyA(samples,now),ctx.EyA(all,now),zone+' '+anchor+' '+count);
        assert.ok(samples.length<=38);
        maxRows=Math.max(samples.length,maxRows);
        n++;
      }
    }
  }
} finally { if (prior===undefined) delete process.env.TZ; else process.env.TZ=prior; }
console.log('✓',n,'full-scan matches across',Object.keys(zones).length,'time zones, maximum sample count',maxRows);
db.exec('DELETE FROM messages');
const e={now:()=>nowTest,db:wrapper,data:{tuning:{proactive:{goodnight:{maxSilenceHours:12,afterHour:23,untilHour:6}}}}};
const t=nowTest.getTime();
for (const n of [1,2,3,4]){
  for (const meta of [{imported:true},{recalled:true},{rejected:true},{noMem:1}]){
    for(const hour of [1,2])add.run('user',t-(n-1)*day-hour*60*minute,'goodnight',JSON.stringify(meta),null);
  }
  add.run('user',t-(n-1)*day-2,'goodnight','{}',t);
  add.run('one',t-(n-1)*day-1,'goodnight','{}',null);
  add.run('user',t-(n-1)*day-1,'goodnight','{',null);
}
assert.equal(ctx.samples(wrapper,nowTest).length,0);
assert.equal(ctx.zE(e).source,'manual');
assert.equal(ctx.L1(e),null);
for (const n of [1,2,3,4])for(const h of [0,9])add.run('user',t-(n-1)*day-h*60*minute,'goodnight','{}',null);
assert.equal(ctx.zE(e).source,'learned');
assert.equal(ctx.L1(e),t);
queries=0;
wrapper.prefs.autoRhythm=false;
assert.equal(ctx.zE(e).source,'manual');
assert.equal(queries,0);
console.log('✓ three index seeks per span, equal timestamps count twice, no private, imported, removed or invalid messages, manual mode performs no message lookup');
// Exercise the cache in a single boot pass. Actual preferences, message
// edits and the edges of the rolling window must still be visible.
db.exec('DELETE FROM messages');
let gaps=0,at=t;
const session={};
wrapper.prefs.autoRhythm=true;
wrapper.raw={messageRevision:1};
wrapper.get=(sql,...params)=>{
  gaps++;
  const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all(...params);
  assert.ok(plan.some(row=>row.detail.includes('idx_messages_rhythm')));
  return db.prepare(sql).get(...params);
};
const read=(expected,clock=at)=>{
  const now=new Date(clock), e={now:()=>now,db:wrapper};
  const cached=ctx.zE(e,session);
  const count=queries;
  assert.deepEqual(cached,ctx.zE(e));
  queries=count;
  assert.equal(queries,expected);
  return cached;
};
const addAt=when=>add.run('user',when,'test','{}',null);
addAt(t-14*day+50);
addAt(t+75);
queries=0;
read(1);read(1,t+49);
read(2,t+50);
read(3,t+75);
read(4,t+21); // clock moved backwards
for(const n of [1,2,3,4])for(const h of [0,7])addAt(t-n*day-h*60*minute);
wrapper.raw.messageRevision++;
assert.equal(read(5).source,'learned');
wrapper.prefs.autoRhythm=false;
assert.equal(read(5).source,'manual');
wrapper.prefs.sleepStart='23:55';
assert.equal(read(5).start,'23:55');
wrapper.prefs.autoRhythm=true;
db.exec("UPDATE messages SET meta=json_object('noMem',1)");
wrapper.raw.messageRevision++;
assert.equal(read(6).source,'manual');
read(6,t+59999);read(7,t+60000);
wrapper.raw={messageRevision:wrapper.raw.messageRevision};
read(8,t+60001);
wrapper.raw.inTx=true;
read(9,t+60002);
assert.equal(gaps,8);
console.log('✓ recovery reuses only current hours and invalidates on account, message, time or privacy changes');
db.close();
