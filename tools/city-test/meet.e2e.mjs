// Run against local GoTrue, Realtime, PostgREST and the actual city SQL.
// Lose one response only after PostgreSQL commits. No synthetic successes.
import assert from 'node:assert/strict';
import {tour,until} from './company-fixture.mjs';
import {pins} from '../../os/city/grid.mjs';

const self=d=>d.players.find(p=>p.id===d.me);
const sheet=(u,op)=>u.cmd(op,undefined,'#city-sheet ');
const open=async u=>{
  await u.dock('crew');
  await u.panel('stations');
  await u.get('#city-sheet [data-stamp="5"]').waitFor();
  assert.equal(await u.get('#city-sheet [data-stamp]').count(),6);
};
const issue=async(u,area)=>{
  await u.panel('offer',area);
  await sheet(u,'withdraw').waitFor();
  const s=await u.state();
  assert.equal(self(s).meet.area,area);
  return self(s).meet.turn;
};
const score=(u,n)=>until(async()=>new RegExp(n+'/6').test(await u.info()),'stamp count '+n);
const copies=u=>u.p.evaluate(()=>{
  const db=YWVecMemApp.db;
  return db.get("SELECT 1 FROM sqlite_schema WHERE name='os_documents'")?
    db.all("SELECT id,title,body FROM os_documents WHERE kind='text' AND title LIKE '六站會合%' AND removed IS NULL"):[];
});
const posted=(u,op)=>u.logs.filter(x=>x.op==='meet'&&x.args.p_op===op);
await tour(async(a,b)=>{
  await open(a);
  await open(b);
  await b.shot('station-empty');
  assert.equal(await sheet(b,'file-stamps').count(),0);
  const previous=await issue(a,0);
  await sheet(b,'check-sign').waitFor();
  await b.panel('check-sign',previous);
  await b.shot('station-review');
  assert.equal(posted(b,'meet').length,0);
  await a.panel('withdraw',previous);
  await until(async()=>/邀請已失效/.test(await b.info()),'stale sign');
  assert.equal(await sheet(b,'meet').count(),0);
  assert.equal((await b.state()).meet.stamps,0);
  await b.panel('back');
  await a.panel('ride',2);
  await a.at(pins[16].at);
  await open(a);
  const turn=await issue(a,2);
  assert.notEqual(turn,previous);
  await b.cmd('ride',2,'#city-sheet [data-sign-until] ').waitFor();
  assert.equal(await sheet(b,'ride').count(),1);
  await b.shot('station-route');
  await b.panel('ride',2);
  await b.at(pins[16].at);
  assert.equal(posted(b,'meet').length,0);
  assert.equal((await b.state()).meet.stamps,0);
  await b.tap('stations',null,'#city-status ');
  await b.panel('check-sign',turn);
  await b.shot('station-accept');
  let result;
  await b.ctx.route('**/rest/v1/rpc/warmth_link_coast_meet',async route=>{
    const response=await route.fetch();
    if(!response.ok())return route.fulfill({response});
    result=await response.json();
    await route.abort('failed');
  },{times:1});
  await b.panel('meet',turn);
  await score(b,1);await score(a,1);
  const [mine,theirs]=await Promise.all([b.state(),a.state()]);
  assert.equal(result.meet.stamps,4);
  assert.equal(result.nonce,mine.nonce);
  assert.equal(mine.meet.stamps,4);
  assert.equal(theirs.meet.stamps,4);
  assert(!self(theirs).meet);
  assert.equal(posted(b,'meet').length,1,'lost receipt must not retry the action');
  assert.equal(posted(b,'meet')[0].args.p_data.turn,turn);
  await b.shot('station-recovered');
  assert.deepEqual(await copies(b),[]);
  await b.panel('file-stamps');
  const preview=await b.get('#city-sheet .ti-log').textContent();
  assert.match(preview,/學園站/);
  assert.doesNotMatch(preview,/輕舟|岸邊|黃昏小隊|中央站|DO_NOT_SEND|[a-f0-9]{8}-/);
  await b.shot('station-file');
  await b.panel('back');
  assert.deepEqual(await copies(b),[]);
  await b.panel('file-stamps');
  await b.root.evaluate(()=>WOS.api('/api/core/files'));
  // A rejected local transaction must preserve the exact preview.
  await b.p.evaluate(()=>YWVecMemApp.db.raw.db.exec(
    "CREATE TRIGGER stop_card BEFORE INSERT ON os_documents BEGIN SELECT RAISE(ABORT,'disk full'); END"));
  await b.panel('save-stamps');
  await b.get('#city-feedback[data-bad=true]').waitFor();
  assert.deepEqual(await copies(b),[]);
  assert.equal(await b.get('#city-sheet .ti-log').textContent(),preview);
  await b.p.evaluate(()=>YWVecMemApp.db.raw.db.exec('DROP TRIGGER stop_card'));
  await b.panel('save-stamps');
  await b.get('#city-feedback[data-bad=false]').waitFor();
  const saved=await copies(b);
  assert.equal(saved.length,1);
  assert.equal(saved[0].body,preview);
  const row=await b.root.evaluate((_,id)=>WOS.api('/api/core/files/'+id),saved[0].id);
  assert.equal(row.body,preview);
  assert.deepEqual(await copies(a),[]);
  await b.panel('close');
  await b.dock('crew');
  await b.panel('leave');
  await a.count(1);
  assert.equal(await b.get('[data-stamp]').count(),0);
  assert.equal(posted(a,'offer').length,2);
  assert.equal(posted(a,'withdraw').length,1);
  assert.equal((await a.state()).meet.stamps,4);
  assert.equal(await a.input.inputValue(),'DO_NOT_SEND_MY_DRAFT');
  await b.p.reload();
  await b.p.waitForFunction(()=>window.WarmthOS&&window.__yuwenLocal&&window.YowenID?.session()?.id,null,{timeout:45000});
  assert.deepEqual(await copies(b),saved);
  console.log('Personal card only after consent, rollback, retry, reload and no file in the other account.');
  console.log('Two accounts met once after a train ride. Stale invitation rejected, lost receipt verified, chat draft untouched.');
});
