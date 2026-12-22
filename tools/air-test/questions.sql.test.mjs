import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {uuid} from './db.mjs';
import {exercise} from './crew-db.mjs';

const sql=key=>readFileSync(new URL('../../supabase/migrations/'+key+'.sql',import.meta.url),'utf8');
const upgrade=sql('20270222_warmth_air_questions');
await exercise(async({pg,query,login,host,group:[a,b,c],room,id,page,control,act,create,open})=>{
  await pg.query(sql('20270220_warmth_air_shifts'));
  await pg.query(sql('20270221_warmth_air_agenda'));
  const old=await act(a,'question',{text:'下次能介紹潮池嗎？'});
  const chat=await act(b,'chat',{text:'大家好'});
  const before=await page(host);
  await pg.query(upgrade);
  await pg.query(upgrade);
  const after=await page(host);
  assert.equal(after.inbox,1);
  assert.notEqual(after.cursor,before.cursor);
  assert.deepEqual(after.feed,before.feed);
  for(const sig of [
    'public.warmth_link_air_questions(uuid,uuid,text,text,bigint,bigint)',
    'public.warmth_link_air_answer(uuid,uuid,uuid,bigint,bigint,text)'
  ]){
    const [access]=await query(`select has_function_privilege('anon',$1,'execute') anon,
      has_function_privilege('service_role',$1,'execute') service,
      has_function_privilege('authenticated',$1,'execute') member`,[sig]);
    assert.deepEqual(access,{anon:false,service:false,member:true});
  }
  await assert.rejects(a.c.query('select * from warmth_air_private.answers'),/permission denied/);
  const viewer=await login('stranger');
  const tablet=await login('host');
  const read=async(u,filter='all',before=null,focus=null,cursor,me=u.pid)=>
    u.call('air_questions',id,me,cursor??(await page(u)).cursor,filter,before,focus);
  const submit=async(u,n,text,edition,token=uuid(),me=u.pid)=>
    u.call('air_answer',id,token,me,edition??(await page(u)).edition,n,text);
  const focus=(u,seq)=>read(u,'all',null,seq);
  assert.equal((await read(b)).items[0].question.text,'下次能介紹潮池嗎？');
  assert.equal((await read(a,'mine')).items[0].question.mine,true);
  assert.deepEqual((await read(b,'mine')).items,[]);
  assert.deepEqual((await read(host,'answered')).items,[]);
  for(const [key,n,k] of [[null,null,null],['later',null,null],['mine',null,2],['all',0,null],['all',5,4],['all',null,-1]])
    await assert.rejects(read(host,key,n,k),/LINK_AIR_INPUT/);
  await assert.rejects(read(viewer,'all',null,null,after.cursor),/LINK_AIR_ACCESS/);
  await assert.rejects(read(b,'all',null,null,after.cursor,host.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(read(b,'all',null,null,after.cursor),/LINK_AIR_STALE/);
  await assert.rejects(submit(viewer,old.rev,'x',after.edition),/LINK_AIR_ACCESS/);
  await assert.rejects(submit(host,old.rev,'x',after.edition,uuid(),a.pid),/LINK_AIR_ACCESS/);
  await assert.rejects(submit(b,old.rev,'x'),/LINK_AIR_HOST/);
  await assert.rejects(submit(host,chat.rev,'x'),/LINK_AIR_ENTRY/);
  for(const s of [null,'   ','\u202e','木'.repeat(641)])
    await assert.rejects(submit(host,old.rev,s),/LINK_AIR_INPUT/);
  await open(c);
  await assert.rejects(submit(c,old.rev,'x'),/LINK_AIR_HOST/);
  await assert.rejects(submit(host,old.rev,'x',after.edition),/LINK_AIR_STALE/);
  const second=await act(b,'question',{text:'第二個問題'});
  const epoch=(await page(host)).edition,token=uuid();
  const text='  週末來聊，\n從寄居蟹開始。  ';
  const same=[host,tablet].map(u=>submit(u,old.rev,text,epoch,token));
  const receipts=await Promise.all(same);
  assert.equal(receipts[0].rev,receipts[1].rev);
  assert.equal(receipts.filter(r=>r.duplicate).length,1);
  await assert.rejects(submit(host,old.rev,'另一版',epoch,token),/LINK_AIR_REUSE/);
  await assert.rejects(submit(host,second.rev,text,epoch,token),/LINK_AIR_REUSE/);
  await assert.rejects(submit(host,old.rev,text),/LINK_AIR_ENTRY/);
  const [pair]=(await read(b,'answered')).items;
  assert.equal(pair.question.author,a.pid);
  assert.equal(pair.question.seq,old.rev);
  assert.equal(pair.answer.seq,receipts[0].rev);
  assert.equal(pair.answer.text,'週末來聊， 從寄居蟹開始。');
  assert(!JSON.stringify(pair.answer).includes(a.pid));
  assert.equal(pair.answer.kind,'note');
  assert.equal(pair.answer.author,host.pid);
  assert.equal((await page(host)).feed.filter(e=>e.kind==='note').length,1);
  assert.deepEqual((await focus(b,old.rev)).items,[pair]);
  assert.equal((await read(b,'open')).items[0].question.seq,second.rev);
  assert.equal((await read(a,'mine')).items[0].answer.text,pair.answer.text);
  const at=(await page(host)).edition;
  const race=await Promise.allSettled([submit(host,second.rev,'星期二',at),submit(tablet,second.rev,'星期三',at)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.match(race.find(r=>r.status==='rejected').reason.message,/LINK_AIR_STALE|LINK_AIR_ENTRY/);
  assert.equal((await read(host,'open')).items.length,0);
  console.log('Legacy questions, host-only atomic replies, linked entries, stale edits and duplicate receipts.');

  const prior=await page(b);
  await b.call('block',a.pid);
  await assert.rejects(read(b,'all',null,null,prior.cursor),/LINK_AIR_STALE/);
  assert.deepEqual((await focus(b,old.rev)).items,[]);
  assert.equal((await read(b)).items.length,1);
  await b.call('unblock',a.pid);
  assert.equal((await read(b)).items.length,2);
  await act(host,'erase',{seq:pair.answer.seq});
  assert.equal((await focus(a,old.rev)).items[0].answer,null);
  assert.equal((await read(a,'open')).items.length,1);
  const newer=await submit(host,old.rev,'重新回答');
  await act(a,'erase',{seq:old.rev});
  assert.equal((await focus(host,old.rev)).items.length,0);
  assert((await page(a)).feed.some(e=>e.seq===newer.rev&&e.text==='重新回答'));
  assert(!(await page(host)).feed.some(e=>e.seq===old.rev));
  await assert.rejects(submit(host,old.rev,'no'),/LINK_AIR_ENTRY/);
  const [links]=await query('select count(*)::int as n from warmth_air_private.answers where show_id=$1',[id]);
  assert.equal(links.n,1);
  const extra=[];
  for(let i=0;i<14;i++)extra.push((await act(a,'question',{text:'新提問 '+i})).rev);
  extra.reverse();
  const first=await read(a,'mine');
  assert(first.more);assert.equal(first.items.length,12);
  await act(c,'question',{text:'插入新提問'});
  const last=await read(a,'mine',first.items.at(-1).question.seq);
  assert(!last.more);
  assert.deepEqual([...first.items,...last.items].map(row=>row.question.seq),extra);
  const toAnswer=extra.at(-1);
  await a.call('leave',room);
  await assert.rejects(read(a,'mine',null,null,first.cursor),/LINK_AIR_ACCESS/);
  await assert.rejects(submit(host,toAnswer,'no'),/LINK_AIR_ENTRY/);
  assert.equal((await read(host,'open')).items.length,1);
  await control('end');
  assert.equal((await read(c,'answered')).items.length,1);
  await assert.rejects(submit(host,toAnswer,'no'),/LINK_AIR_PHASE/);
  const next=await create(host,'新一集');
  const paused=await page(host,next.id);
  assert(!paused.inbox);
  await assert.rejects(host.call('air_questions',next.id,host.pid,paused.cursor),/LINK_AIR_PHASE/);
  console.log('Both withdrawal directions, hidden content, stable pagination, departure and read-only playback.');
});
