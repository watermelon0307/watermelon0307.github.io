// Isolated local Supabase stack only. AI mode uses a real local GGUF model.
// No microphone, camera, outside endpoints, remote user profiles or credentials.
import {openPeer,running,account} from '../link-test/isolated.mjs';
import {usage} from '../festival-test/meter.mjs';
import {withLocalEdge} from '../casebook-test/loopback.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const peers=[];
async function open(a,width){
  peers.push(a);
  const p=await openPeer(a,width);
  await p.evaluate(()=>WarmthOS.nav('Air.html',{}));
  const frame=p.frameLocator('iframe[src*="Air.html"]').last();
  const q=a.q=k=>frame.locator(k);
  const ready=a.ready=()=>q('#air[aria-busy=false]').waitFor();
  const button=a.b=(name,id)=>q('[data-act="'+name+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  a.tap=async(name,id)=>{await ready();await button(name,id).tap();await ready();};
  a.submit=async()=>{await q('dialog[open] [type=submit]').tap();await ready();};
  await q('#room').waitFor();
}
async function friend(host,a) {
  await a.rpc('request',{p_code:host.me.code});
  const from=(await host.rpc('requests')).incoming[0];
  await host.rpc('respond',{p_id:from.id,p_accept:true});
}

async function inspect(a,stage){
  const result=await a.q('#air').evaluate(el=>{
    const items=el.querySelectorAll('#paper,.duet,dialog[open],.member,#comment,.tools,.row,.entry,button');
    return Array.from(items).filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2)
      .map(n=>[n.className,n.clientWidth,n.scrollWidth]);
  });
  if(process.env.QUILL_SHOTS)await a.p.screenshot({path:join(process.env.QUILL_SHOTS,stage+'.png'),scale:'css'});
  assert.deepEqual(result,[]);
}
async function note(a,text){
  const form=a.q('#comment');
  await form.locator('select').selectOption('note');
  await form.locator('textarea').fill(text);
  await form.locator('button').tap();await a.ready();
}
async function prepare(actor){
  const list=await actor.p.evaluate(async()=>{
    const add=async(path,body)=>{
      const r=await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      if(!r.ok)throw Error(path+' '+r.status);
      return r.json();
    };
    const ids=[];
    for(const name of ['溪光','PRIVATE_OTHER']){
      const card=await add('characters',{name,data:{age:25,persona:'主持天文節目。專注觀察，說一句簡短的繁體中文。',relation:'PRIVATE_RELATION'}});
      ids.push(card.character.id);
    }
    // A local group created for these same characters must neither spend
    // a request nor contribute private context to the co-host's script.
    await add('conversations',{title:'PRIVATE_LOCAL',members:ids});
    return ids;
  });
  assert.equal(list.length,2);
}
async function draft(a){
  await a.tap('cast');
  const select=a.q('dialog [name=actor]');
  const i=await select.locator('option').filter({hasText:'溪光'}).getAttribute('value');
  await select.selectOption(i);
  await a.q('dialog [name=method]').selectOption('draft');
  await a.submit();
  await a.q('[name=theme]').fill('用一句話介紹今晚的月亮');
  assert.equal(await a.q('[name=style]').inputValue(),'');
  await a.tap('excerpt');await a.submit();
  const preview=await a.q('#body pre').textContent();
  assert.match(preview,/今晚的月亮/);assert.match(preview,/天文/);
  assert.doesNotMatch(preview,/PRIVATE|小麥|遠方|山林同好會|第一班車|鹿野/);
  return preview;
}
async function run(ai){
  const host=await account('小麥'),author=await account('遠方'),guest=await account('鹿野');
  await friend(host,author);await friend(host,guest);
  const {room}=await host.rpc('group_create',{p_name:'山林同好會',p_ids:[author.me.id,guest.me.id]});
  const title='松林廣播';
  const {id}=await host.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const state=a=>a.rpc('air_state',{p_show:id});
  await open(host,920);await open(author,390);await open(guest,320);
  for(const a of peers)await a.q('.slot').filter({hasText:title}).tap();
  await host.tap('open');await host.tap('yes');
  for(const a of peers)await a.q('#comment').waitFor();
  await host.tap('desk');await inspect(host,'partners');
  await host.tap('desk-offer',author.me.id);
  assert.match(await host.q('#body').textContent(),/遠方/);
  assert(!(await state(author)).duet.seat);
  await host.tap('yes');
  await author.b('desk-accept').waitFor();
  await inspect(author,'accept');
  assert.equal(await author.b('cast').count(),0);
  assert.equal(await guest.b('desk-accept').count(),0);
  assert.equal(await guest.q('.duet').count(),0);
  assert(!(await state(guest)).duet.seat);
  await author.tap('desk-accept');await author.tap('yes');
  await author.b('cast').waitFor();await guest.q('.duet').waitFor();
  assert(!(await state(author)).host);
  for(const op of ['end','roster','desk','play','stop'])assert.equal(await author.b(op).count(),0);
  assert.equal(await guest.b('cast').count(),0);
  assert.equal(await guest.b('desk-close').count(),0);
  await inspect(guest,'listener');
  await inspect(author,'writer');
  console.log('Three private accounts. Consent, filtered invitation and membership verified.');
  let lost=0;
  const ids=[];
  await author.ctx.route('**/rpc/warmth_link_air_duet',async route=>{
    const body=route.request().postDataJSON();
    if(body.p_op==='note'){
      ids.push(body.p_nonce);
      if(!lost++){
        const response=await route.fetch();
        assert(response.ok());await route.abort();return;
      }
    }
    await route.continue();
  });
  const line='第一班車要進站了。';
  await note(author,line);
  await author.b('retry').waitFor();
  await guest.q('#feed').getByText(line).waitFor();
  await author.tap('retry');
  assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);
  const feed=(await state(host)).feed.filter(e=>e.text===line);
  assert.equal(feed.length,1);assert(feed[0].cohost&&feed[0].author===author.me.id);
  assert.equal(await author.q('#comment textarea').inputValue(),'');
  console.log('Lost response recovered exactly once.');
  let edited;
  if(ai){
    const bills=async expected=>{
      const rows=await Promise.all([host,author,guest].map(auth=>usage({auth})));
      for(const i of [0,2])assert.deepEqual(rows[i],{used:0,cost:0,bills:0});
      assert.equal(rows[1].cost,rows[1].used);
      assert.equal(rows[1].bills,expected);
      console.log('Local meter, completed requests',expected,JSON.stringify(rows));
    };
    await prepare(author);
    const preview=await draft(author);
    assert.equal(ai.requests.length,0);
    assert.match(await author.q('#body').textContent(),/語氣偏好/);
    await bills(0);
    const at=performance.now();
    await author.b('generate').tap();
    await author.q('#air[aria-busy=false]').waitFor({timeout:55000});
    const lineField=author.q('dialog [name=line]');
    assert.equal(ai.requests.length,1);assert.equal(ai.answers.length,1);
    const {messages}=ai.requests[0];
    assert.deepEqual(messages.map(x=>x.role),['system','system','system','user']);
    const [directions,brief]=preview.split('\n\n');
    const system=messages.slice(0,-1).map(x=>x.content).join('\n');
    assert.ok(system.includes(directions));
    assert.match(system,/原則/);
    assert.match(system,/風格偏好/);
    assert.equal(messages.at(-1).content,brief);
    assert.deepEqual(Object.keys(JSON.parse(brief)).sort(),['presenter','style','theme']);
    assert.doesNotMatch(JSON.stringify(ai.requests),/PRIVATE|小麥|遠方|山林同好會|第一班車|鹿野/);
    await bills(1);
    assert.equal((await lineField.inputValue()).trim(),ai.answers[0].trim());
    assert.equal((await state(host)).feed.filter(x=>x.kind==='cast').length,0);
    console.log('Real local model returned a private draft in',Math.round(performance.now()-at),'ms,',ai.answers[0].length,'characters');
    edited='今夜的月亮，就像窗邊的小船。';
    await lineField.fill(edited);await author.submit();
    await guest.q('#feed').getByText(edited).waitFor();
    const row=(await state(guest)).feed.at(-1);
    assert.equal(ai.requests.length,1);
    await bills(1);
    assert.equal(row.artist,'溪光');assert.equal(row.author,author.me.id);assert(row.cohost);
    await draft(author);
    let unblock;
    const pending=new Promise(resolve=>{unblock=resolve;});
    let reached;
    const waiting=new Promise(resolve=>{reached=resolve;});
    ai.hold(async()=>{reached();await pending;});
    let timer;
    try{
      await author.b('generate').tap();
      await Promise.race([waiting,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error('Second request did not reach the local model')),53000);
      })]);
      await host.tap('desk-close');await host.tap('yes');
      await author.q('dialog[open]').waitFor({state:'hidden'});
    }finally{clearTimeout(timer);unblock();}
    await author.ready();
    assert.equal((await state(guest)).feed.filter(e=>e.kind==='cast').length,1);
    console.log('Revocation during generation discarded the in-flight draft.');
  }else{
    await author.tap('desk-close');await author.tap('yes');
  }
  await author.b('cast').waitFor({state:'hidden'});
  await author.q('#comment select [value=note]').waitFor({state:'detached'});
  await guest.q('.duet').waitFor({state:'hidden'});
  await host.tap('desk');
  assert.equal(await host.b('desk-offer',author.me.id).count(),0);
  await host.tap('desk-offer',guest.me.id);await host.tap('yes');
  await guest.tap('desk-close');await guest.tap('yes');
  await host.q('.duet').waitFor({state:'hidden'});
  await note(host,'下一班車再會。');
  await author.q('#feed').getByText('下一班車再會。').waitFor();
  await host.tap('end');await host.tap('yes');
  await guest.b('replay').waitFor();
  assert.match(await guest.q('#feed').textContent(),/文字共同主持/);
  await guest.tap('save');await guest.submit();
  const archive=await guest.p.evaluate(async title=>{
    const api=async path=>(await fetch('/api/core/files'+path)).json();
    const doc=(await api('')).items.find(f=>f.title.includes(title));
    return (await api('/'+doc.id)).body;
  },title);
  assert.match(archive,/下一班車再會/);
  assert.doesNotMatch(archive,/第一班車|窗邊的小船|溪光|遠方|PRIVATE/);
  assert(peers.every(a=>!a.errors));
  console.log('Declining, ending, historical badges and owner-only export passed.');
}
try{
  if(process.env.KNOWLEDGE_MODEL_FILE){
    assert.equal(process.env.LOCAL_GENERATION,'1');
    await withLocalEdge(run);
  }else await run();
}catch(error){
  for(const a of peers)console.log('Last view',await a.q?.('#air').innerText({timeout:1100}).then(x=>x.slice(-390)).catch(()=>'-'));
  throw error;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
