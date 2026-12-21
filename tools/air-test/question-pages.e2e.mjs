// Only isolated local accounts participate. No messages leave the test server.
import assert from 'node:assert/strict';
import {running,account} from '../link-test/isolated.mjs';
import {peers,open,friend,inspect} from './desk-web.mjs';

async function run(){
  const width=Number(process.env.AIR_WIDTH||320);
  const h=await account('潮聲'),a=await account('採集者');
  await friend(h,a);
  const {room}=await h.rpc('group_create',{p_name:'潮汐採集',p_ids:[a.me.id]});
  const title='週末採訪';
  const show=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:title,p_mode:'radio'});
  const ask=(kind,text)=>a.rpc('air_action',{p_show:show.id,p_nonce:crypto.randomUUID(),p_act:kind,p_body:{text}});
  const state=()=>h.rpc('air_state',{p_show:show.id});
  await h.rpc('air_action',{p_show:show.id,p_nonce:crypto.randomUUID(),p_edition:(await state()).edition,
    p_act:'open',p_body:{}});
  const keys=[];
  for(let n=0;n<14;n++)keys.push((await ask('question',n===6?'風'.repeat(210):'題號 '+n+' 想請問今天的天氣')).rev);
  await open(h,width);
  await h.q('.slot').filter({hasText:title}).tap();
  const rows=h.q('[data-qid]');
  const ids=()=>rows.evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.qid)));
  const url='**/rpc/warmth_link_air_questions';
  const reads=[];
  let fail=true;
  await h.ctx.route(url,async route=>{
    reads.push(route.request().postDataJSON());
    if(fail){fail=false;await route.abort();}
    else await route.continue();
  });
  await h.tap('questions');await h.b('qReload').waitFor();
  assert.equal(await rows.count(),0);
  await h.tap('qReload');
  await h.b('qPage','next').waitFor();
  assert.deepEqual(await ids(),keys.slice(2).reverse());
  await inspect(h,'box-pages-'+width);
  await h.tap('qPage','next');
  await h.b('qPage','prev').waitFor();
  assert.equal(reads.at(-1).p_before,keys[2]);
  assert.deepEqual(await ids(),[keys[1],keys[0]]);
  await h.tap('qPage','prev');
  await h.b('qPage','next').waitFor();
  assert.equal(reads.at(-1).p_before,null);
  const top=await h.q('dialog').evaluate(el=>(el.scrollTop=230,el.scrollTop));
  assert(top>0);
  const n=reads.length;
  const chat=await ask('chat','直播聽得到');
  await h.b('inspect',chat.rev).waitFor();
  assert.equal(reads.length,n);
  assert.deepEqual(await ids(),keys.slice(2).reverse());
  assert.equal(await h.q('dialog').evaluate(el=>el.scrollTop),top);
  const more=await ask('question','新問題');
  await rows.first().waitFor({state:'detached'});
  await h.tap('qReload');
  await h.b('qAnswer',more.rev).waitFor();
  await h.tap('qAnswer',more.rev);
  const draft='這是尚未公開的文字';
  await h.q('[name=reply]').fill(draft);
  await h.rpc('air_action',{p_show:show.id,p_nonce:crypto.randomUUID(),p_act:'pin',
    p_body:{seq:keys[3]},p_edition:(await state()).edition});
  await h.b('qReload').waitFor();
  assert.equal(await h.q('[name=reply]').count(),0);
  await h.tap('qReload');await h.q('[name=reply]').waitFor();
  assert.equal(reads.at(-1).p_focus,more.rev);
  assert.equal(await h.q('[name=reply]').inputValue(),draft);
  assert(!JSON.stringify(reads).includes(draft));
  await h.p.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
  await h.q('dialog[open]').waitFor({state:'detached'});
  await h.q('.entry').first().waitFor({state:'detached'});
  const saved=await h.p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
  assert(!saved.includes(draft));
  assert(!(await state()).feed.some(e=>e.text===draft));
  assert(!h.errors);
  console.log('Read failure, two pages, live scrolling, no extra reads, forced review and logout',width);
}
try{await run();}
catch(e){
  for(const u of peers)console.log('Last view',await u.q?.('#air').innerText({timeout:1400}).then(x=>x.slice(-380)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
