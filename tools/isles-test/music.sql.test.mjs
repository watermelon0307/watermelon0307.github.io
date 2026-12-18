import test from 'node:test';
import assert from 'node:assert/strict';
import {island,uuid} from './db.mjs';

test('same-group score projection requires both grants and omits all voice and chat',()=>island(async t=>{
  const {room,host:a,group:[b,c],id,enter,leave}=t;
  const {room:other}=await a.call('group_create','另一個群組',[b.pid,c.pid]);
  const sid=uuid();
  const check=(u=b,show=null,s=sid)=>u.call('isles_music',id,s,show);
  await assert.rejects(check(),/LINK_ISLES_ACCESS/);
  await enter(b,sid);
  assert.deepEqual((await check()).shows,[]);
  async function program(channel,title){
    const {id:show}=await a.call('air_create',channel,uuid(),title,'radio',null);
    const control=async(act,body={})=>a.call('air_action',show,uuid(),act,body,(await a.call('air_state',show)).edition);
    await control('open');
    return {show,control};
  }
  const outside=await program(other,'Private');
  await outside.control('play',{track:'paper'});
  const {show,control}=await program(room,'燈塔');
  await control('note',{text:'PRIVATE_TEXT'});
  assert.deepEqual((await check(b,outside.show)).shows,[]);
  assert.deepEqual((await check()).shows,[{id:show,title:'燈塔'}]);
  await control('play',{track:'signal'});
  const {shows}=await check();
  assert.equal(shows.length,1);
  assert.deepEqual(Object.keys(shows[0]).sort(),['cue','id','seq','title','track']);
  assert.equal(shows[0].track,'signal');
  assert.equal(shows[0].cue,(await b.call('air_state',show)).music.cue);
  await assert.rejects(check(c,show,sid),/LINK_ISLES_ACCESS/);
  await control('stop');assert.deepEqual((await check()).shows,[{id:show,title:'燈塔'}]);
  await control('end');assert.deepEqual((await check()).shows,[]);
  await leave(b,sid);
  await assert.rejects(check(),/LINK_ISLES_ACCESS/);
}));
