// Three independent identities. Only the presenter sees their local files.
// A real PostgREST write loses its first response, then is retried once.
import assert from 'node:assert/strict';
import {account,running} from '../link-test/isolated.mjs';
import {inspect,peers,open,friend} from './desk-web.mjs';
const has=(a,where,text)=>a.q(where).filter({hasText:text}).first().waitFor({timeout:18000});
const file=(a,op)=>a.p.evaluate(async body=>{
  const r=await fetch('/api/core/files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw Error('Could not write test file '+r.status);
  return r.json();
},op);
async function run(){
  const h=await account('主持'),g=await account('聽眾'),c=await account('聽眾');
  for(const u of [g,c])await friend(h,u);
  const {room}=await h.rpc('group_create',{p_name:'海邊電台',p_ids:[g.me.id,c.me.id]});
  const title='午間故事';
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=()=>g.rpc('air_state',{p_show:id});
  await open(h,390);await open(g,320);await open(c,940);
  for(const u of peers)await u.q('.slot').filter({hasText:title}).tap();
  await h.tap('open');await h.tap('yes');
  for(const u of peers)await u.b('queue').waitFor();
  await h.b('scripts').waitFor();
  for(const u of [g,c])assert.equal(await u.b('scripts').count(),0);
  const calls=[],payloads=[];
  h.p.on('request',r=>{
    if(r.url().includes('/rest/v1/rpc/'))payloads.push(r.postData()||'');
  });
  await h.ctx.route('**/rpc/warmth_link_air_script',async route=>{
    calls.push(route.request().postDataJSON());
    if(calls.length===5){await route.abort();return;}
    if(calls.length===1){
      const response=await route.fetch();assert(response.ok());await route.abort();return;
    }
    await route.continue();
  });
  const doc={type:'warmth.fm.program',version:1,title:'不分享的標題',parts:[
    {text:'寄出一封信。\n<b>出發</b>',score:'rain'},
    {text:'不分享的第二段',score:'paper'},
    {text:'',score:'kite'},
    {text:'字幕完結。',score:''}
  ]};
  const name='私人底稿.fm.json';
  await h.tap('scripts');
  await has(h,'#body','這一頁沒有節目稿');
  await h.tap('close');
  let row=await file(h,{id:crypto.randomUUID(),op:'create',kind:'text',title:name,text:JSON.stringify(doc)});
  assert.equal(row.rev,1);
  const pick=async index=>{
    await h.tap('scripts');
    await has(h,'#body',name);
    await h.tap('scriptRead','0');
    await has(h,'#body',doc.title);
    await h.tap('scriptPart',index);
    await h.q('[data-script-preview]').waitFor();
  };
  const privateDraft='還沒要發出的群聊草稿';
  await h.q('#comment textarea').fill(privateDraft);
  await pick(0);
  assert.equal(await h.q('#body b').count(),0);
  assert(!(await h.q('#body').innerText()).includes(doc.title));
  await inspect(h,'script-confirm');
  await h.tap('scriptBack');await inspect(h,'script-list');
  await h.tap('close');
  assert.equal(calls.length,0);
  await pick(1);
  row=await file(h,{op:'edit',id:row.id,rev:row.rev,text:JSON.stringify({...doc,title:'已改名的底稿'})});
  doc.title='已改名的底稿';
  await h.tap('scriptSend');
  await has(h,'#feedback','來源已變動');await h.tap('close');
  await pick(0);
  row=await file(h,{op:'trash',id:row.id,rev:row.rev});
  await h.tap('scriptSend');
  await has(h,'#feedback','來源已變動');await h.tap('close');
  row=await file(h,{op:'restore',id:row.id,rev:row.rev});
  assert.equal(calls.length,0);
  for(const u of [g,c])assert(!(await u.q('#air').innerText()).includes('寄出一封信'));
  await pick(0);await h.tap('scriptSend');await h.b('retry').waitFor();
  await has(g,'.entry','寄出一封信。 <b>出發</b>');
  await h.tap('retry');
  assert.equal(calls.length,2);
  assert.deepEqual(calls[0],calls[1]);
  assert.deepEqual(Object.keys(calls[0]).sort(),['p_edition','p_index','p_me','p_nonce','p_scope','p_show','p_text','p_track']);
  assert.equal(calls[0].p_text,'寄出一封信。 <b>出發</b>');
  assert.equal(calls[0].p_track,'rain');
  for(const u of [g,c]){
    await has(u,'.mix strong','雨巷散步');
    assert.equal(await u.q('.entry').filter({hasText:'寄出一封信'}).count(),1);
    await inspect(u,u===g?'script-small':'script-wide');
  }
  assert.equal(await h.q('#comment textarea').inputValue(),privateDraft);
  await pick(0);await has(h,'#body','再確認會重播');await h.tap('close');
  await pick(2);await h.tap('scriptSend');await has(g,'.mix strong','風箏越過山');
  await pick(3);await h.tap('scriptSend');await has(c,'.entry','字幕完結。');
  assert.equal(calls.length,4);
  // A missing reply must never authorise re-reading a changed file on
  // retry. The original RPC was interrupted before it reached the server.
  await pick(0);await h.tap('scriptSend');await h.b('retry').waitFor();
  row=await file(h,{op:'rename',id:row.id,rev:row.rev,title:'更名後.fm.json'});
  await h.tap('retry');await has(h,'#notice','來源已變動');
  assert.equal(calls.length,5);
  await h.tap('forget');await h.tap('yes');
  assert.equal(await h.q('#comment textarea').inputValue(),privateDraft);
  for(const v of payloads){
    for(const secret of [doc.title,'不分享',privateDraft,name,row.id])assert(!v.includes(secret));
  }
  assert.equal((await state()).mix.run.tracks[0],'kite');
  await h.tap('end');await h.tap('yes');
  await g.b('replay').waitFor();
  const end=await state();
  assert.equal(end.feed.filter(e=>e.kind==='note').length,2);
  assert(!JSON.stringify(end).includes('不分享'));
  assert.equal(await h.b('scripts').count(),0);
  assert(peers.every(u=>!u.errors));
  console.log('Local file to a live group. Cancel, edit, trash, retry, literal caption, audio, private fields and retained draft verified.');
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Local view',await u.q('#air').innerText({timeout:1000}).then(x=>x.slice(-280)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
