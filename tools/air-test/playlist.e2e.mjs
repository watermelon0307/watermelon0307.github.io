// Three loopback profiles and a disposable real radio session. Only the
// reviewed original score IDs may cross from the host file into a group.
import assert from 'node:assert/strict';
import {account,running} from '../link-test/isolated.mjs';
import {inspect,peers,open,friend} from './desk-web.mjs';
const has=(u,q,t)=>u.q(q).filter({hasText:t}).first().waitFor({timeout:18000});
const file=(u,body)=>u.p.evaluate(async op=>{
  const r=await fetch('/api/core/files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(op)});
  if(!r.ok)throw Error('write '+r.status);
  return r.json();
},body);
const read=(u,name)=>u.p.evaluate(async n=>{
  const root='/api/core/files';
  const listing=await (await fetch(root+'?q=.fm.json')).json();
  const rows=listing.items.filter(f=>f.title===n);
  if(rows.length!==1)return rows.length;
  return (await fetch(root+'/'+rows[0].id)).json();
},name);
const choose=(h,i)=>h.q('input[name="part.'+i+'"]').locator('..').tap();
async function run(){
  const h=await account('主持'),g=await account('黃昏'),w=await account('星星');
  for(const u of [g,w])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'星期四電台',p_ids:[g.me.id,w.me.id]});
  const title='來自海上的歌';
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=()=>g.rpc('air_state',{p_show:id});
  await open(h,390);await open(g,process.env.TABLE_WEBKIT==='1'?390:320);await open(w,920);
  for(const u of peers)await u.q('.slot').filter({hasText:title}).tap();
  await h.tap('open');await h.tap('yes');
  for(const u of peers)await u.b('queue').waitFor();
  assert.equal((await state()).mix.playlist,1);
  const calls=[],requests=[];
  for(const u of peers)u.p.on('request',r=>{
    if(r.url().includes('/rest/v1/rpc/'))requests.push(r.postData()||'');
  });
  await h.ctx.route('**/rpc/warmth_link_air_playlist',async route=>{
    calls.push(route.request().postDataJSON());
    if(calls.length===1){
      const result=await route.fetch();assert(result.ok());await route.abort();return;
    }
    return route.continue();
  });
  const titleKey='PRIVATE 原稿名稱',name='PRIVATE 未發布.fm.json';
  const doc={type:'warmth.fm.program',version:1,title:titleKey,parts:[
    {text:'PRIVATE 片頭',score:'pool'},
    {text:'PRIVATE 純字幕',score:''},
    {text:'PRIVATE 未播出的第二首',score:'orbit'},
    {text:'',score:'sunrise'},
    {text:'PRIVATE 尾聲',score:'pool'}
  ]};
  let row=await file(h,{id:crypto.randomUUID(),op:'create',kind:'text',title:name,text:JSON.stringify(doc)});
  const begin=async()=>{
    await h.tap('scripts');await has(h,'#body',name);await h.tap('scriptRead','0');
    await h.tap('pickPlaylist');
    assert.equal(await h.q('input[type=checkbox]').count(),4);
    assert.equal(await h.q('input[name="part.1"]').count(),0);
    assert(!/片頭|字幕完結|第二首/.test(await h.q('#body').innerText()));
  };
  await begin();
  await h.submit();await has(h,'#feedback','至少一首');
  await choose(h,0);await choose(h,4);
  await h.tap('sample','pool');
  await h.q('[data-state=playing]').first().waitFor();
  await has(h,'output','2 / 8');await inspect(h,'playlist-pick');
  await h.submit();
  assert.equal(await h.q('#body [data-state=playing]').count(),0);
  await h.tap('pickPlaylist');
  assert.equal(await h.q('input:checked').count(),2);
  await choose(h,3);await h.submit();
  await has(h,'#body','第一班晨車');
  assert(!/PRIVATE|近地軌道/.test(await h.q('#body').innerText()));
  row=await file(h,{op:'edit',id:row.id,rev:row.rev,text:JSON.stringify({...doc,title:'PRIVATE 改名'})});
  await h.tap('queuePlaylist');await has(h,'#feedback','來源已變動');await h.tap('close');
  assert.equal(calls.length,0);
  assert.deepEqual((await state()).mix.queue,[]);
  await begin();for(const i of [4,0,3])await choose(h,i);
  await h.submit();
  await inspect(h,'playlist-review');
  await h.tap('queuePlaylist');
  await h.b('retry').waitFor();
  await has(g,'.mix .next','潮池倒影');
  await h.tap('retry');
  assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);
  assert.deepEqual(Object.keys(calls[0]).sort(),['p_body','p_edition','p_index','p_me','p_nonce','p_scope','p_show']);
  const tracks=['pool','sunrise','pool'];
  assert.deepEqual(calls[0].p_body,{tracks});
  const after=await state();
  assert.deepEqual(after.mix.queue,tracks);
  assert.equal(after.mix.run,null);
  assert.deepEqual(after.feed.map(e=>e.kind),['open']);
  for(const u of [g,w]){
    await u.tap('queue');
    assert.equal(await u.q('#body .score').count(),3);
    assert(!/PRIVATE|近地軌道/.test(await u.q('#air').innerText()));
    assert.equal(await u.b('pickPlaylist').count(),0);
    assert.equal(await u.b('intro').count(),0);
    await inspect(u,'playlist-'+(u===g?'mobile':'wide'));
  }
  console.log('Selection order and repeats, file edit, lost receipt and manual retry. No other material sent.');
  await w.tap('keepPlaylist');
  await w.q('input[name=title]').fill('已經過期');
  await g.tap('keepPlaylist');
  const field=g.q('input[name=title]');
  const label='潮間帶的早晨';
  await field.fill('a/b');await g.submit();await has(g,'#feedback','其他名稱');
  await field.fill(label);assert(await g.q('#feedback').isHidden());await inspect(g,'playlist-save');
  await g.submit();await has(g,'#notice','已保存在虛擬檔案');
  const saved=await read(g,label+'.fm.json');
  assert.equal(saved.rev,1);
  assert.deepEqual(JSON.parse(saved.body),{type:'warmth.fm.program',version:1,title:label,
    parts:tracks.map(score=>({text:'',score}))});
  assert.equal(await read(h,label+'.fm.json'),0);
  await h.tap('queue');await h.tap('songDrop','2');
  await has(w,'.mix [data-act=queue]','2');
  await w.submit();await w.q('#feedback').waitFor();
  assert.equal(await read(w,'已經過期.fm.json'),0);await w.tap('close');
  await g.tap('queue');await g.tap('keepPlaylist');
  await field.fill(label);await g.submit();await has(g,'#feedback','無法另存');
  const same=await read(g,label+'.fm.json');
  assert.equal(same.rev,1);assert.equal(same.body,saved.body);
  await field.fill('新曲單');await g.submit();await has(g,'#notice','已保存在虛擬檔案');
  assert.equal(JSON.parse((await read(g,'新曲單.fm.json')).body).parts.length,2);
  if(await h.q('dialog[open]').count())await h.tap('close');
  await h.tap('queue');await h.tap('advanceSong');
  await has(g,'.mix strong','潮池倒影');
  await g.tap('queue');await g.tap('keepPlaylist');
  assert.equal(await g.q('#body .score').count(),2);
  await field.fill('播放中另存');await g.submit();
  await has(g,'#notice','已保存在虛擬檔案');
  assert.deepEqual(JSON.parse((await read(g,'播放中另存.fm.json')).body).parts.map(e=>e.score),tracks.slice(0,2));
  assert(!requests.join('').includes('PRIVATE'));
  assert(!requests.join('').includes(label));
  assert(!requests.join('').includes(row.id));
  await h.tap('end');await h.tap('yes');
  await g.b('replay').waitFor();
  assert.equal((await read(g,label+'.fm.json')).body,saved.body);
  assert(peers.every(u=>!u.errors));
  console.log('Owner-local portable file, stale live list rejected, no overwrite, private track snapshot after show.');
}
try{await run();}
catch(e){
  for(const u of peers)console.log('View',await u.q?.('#air').innerText({timeout:1300}).then(x=>x.slice(-420)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
