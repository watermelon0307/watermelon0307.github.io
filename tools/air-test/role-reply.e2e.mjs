// Disposable profiles, loopback Postgres/Edge. No external recipients or
// services. The generation path uses a real local instruct model if enabled.
import assert from 'node:assert/strict';
import {running,account} from '../link-test/isolated.mjs';
import {usage} from '../festival-test/meter.mjs';
import {withLocalEdge} from '../casebook-test/loopback.mjs';
import {peers,open,friend,inspect} from './desk-web.mjs';

const width=Number(process.env.AIR_WIDTH||390);
const bills=async auth=>(await usage({auth})).bills;
const visible=(u,q,hasText)=>u.q(q).filter({hasText}).first().waitFor({timeout:22000});
const notes='第一班船靠岸時，可以在石階旁聽早起的鳥叫。';
const original='等到潮水退下，就能看見潮池裡的倒影。';
const revision='沿著石階走吧。第一聲鳥鳴會落在船繩旁。';
const secret=/PRIVATE|主持藏名|聽眾藏名|沉默社員|潮汐測試社|風聲短箋|寄居蟹|潮池裡的倒影|最初的草稿/;

async function seed(h,archive){
  await h.p.evaluate(async({archive,original})=>{
    const api=async(path,body)=>{
      const r=await fetch('/api/'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
      if(!r.ok)throw Error(path+' '+r.status);
      return r.json();
    };
    await api('characters',{name:'嵐',data:{age:25,persona:'一位觀察海星與潮汐的自然筆記作家。語氣俐落。習慣用海洋意象，說繁體中文。',relation:'PRIVATE relation'}});
    if(!archive)return;
    const db=YWVecMemApp.db;
    const host=db.get('SELECT id FROM characters WHERE name=?','嵐').id;
    db.setSetting('social:roster',{off:[],npc:[]});
    await api('an/tick',{sync:true,syncOnly:true});
    const {id}=await api('an/rooms',{kind:'radio',title:'私人海岸台',host});
    // An older, already saved local episode. It is checked through the real
    // station API on selection, on publication and on a lost receipt retry.
    const segs=[{text:original,who:host,gen:'ai'}];
    db.run("INSERT INTO an_shows(id,room,host,title,segs,basis,gen,created_at) VALUES(?,?,?,?,?,?,'ai',?)",
      'sh_mail',id,host,'潮汐筆記',JSON.stringify(segs),'{}',Date.now());
  },{archive,original});
}
async function main(ai){
  const h=await account('主持藏名'),a=await account('聽眾藏名'),b=await account('沉默社員');
  for(const x of [a,b])await friend(h,x);
  const {room}=await h.rpc('group_create',{p_name:'潮汐測試社',p_ids:[a.me.id,b.me.id]});
  const {id}=await h.rpc('air_create',{p_room:room,p_nonce:crypto.randomUUID(),p_title:'風聲短箋',p_mode:'radio'});
  const state=()=>a.rpc('air_state',{p_show:id});
  const send=(who,kind,body)=>who.rpc('air_action',{p_show:id,p_nonce:crypto.randomUUID(),p_act:kind,p_body:body});
  const ask=async text=>{
    const {rev}=await send(a,'question',{text});
    await h.b('inspect',rev).waitFor();return rev;
  };
  const begin=async(seq,mode)=>{
    await h.tap('questions');await h.tap('qRole',seq);
    await visible(h,'#caption','角色回信');
    await visible(h,'#body','寄居蟹');
    const menu=h.q('#body [name=actor]');
    await menu.selectOption(await menu.locator('option').filter({hasText:' · 嵐'}).getAttribute('value'));
    await h.q('[name=method]').selectOption(mode);await h.submit();
    if(mode==='station'){
      await h.q('dialog button[data-act=station]').filter({hasText:'私人海岸台'}).first().tap();
      await h.q('dialog button[data-act=excerptChoice]').filter({hasText:original}).tap();
      assert.equal(await line.inputValue(),original);return;
    }
    assert.equal(await h.q('[name=theme]').inputValue(),'');
    assert.equal(await h.q('[name=style]').inputValue(),'');
    await h.tap('excerpt');await h.q('[name=theme]').fill(notes);
    await inspect(h,'letter-brief-'+width);
    await h.submit();
    await h.b('generate').waitFor();
    assert.doesNotMatch(await h.q('#body').innerText(),secret);
    assert((await h.q('[data-brief]').innerText()).includes(notes));
    await h.q('#body details summary').tap();
    const copy=await h.q('pre').innerText();
    await h.q('#body details summary').tap();
    const [system,prompt]=copy.split('\n\n');
    const input=JSON.parse(prompt);
    assert.deepEqual(Object.keys(input).sort(),['notes','presenter','style']);
    assert.match(input.style,/海星/);assert.equal(input.presenter,'嵐');assert.equal(input.notes,notes);
    assert.doesNotMatch(copy,secret);
    await inspect(h,'letter-check-'+width);
    return {system,prompt};
  };
  await open(h,width);await open(a,width===320?390:320);
  for(const x of peers)await x.q('.slot').filter({hasText:'風聲短箋'}).tap();
  await h.tap('open');await h.tap('yes');
  for(const x of peers)await x.q('#comment').waitFor();
  await seed(h,!ai);
  await h.q('#comment textarea').fill('最初的草稿');
  const seq=await ask('寄居蟹什麼時候會醒來？我想聽船回港的聲音。');
  const line=h.q('[data-form=qLetter] [name=line]');
  await a.b('inspect',seq).waitFor();await a.tap('questions');await a.q('[data-qid]').first().waitFor();
  assert.equal(await a.b('qRole').count(),0);await a.tap('close');
  const model=await begin(seq,'draft');
  assert.equal(await bills(h),0);
  const before=await state();
  if(ai){
    assert.equal(ai.requests.length,0);
    await h.b('generate').tap();
    await h.q('#air[aria-busy=false]').waitFor({timeout:56000});
    assert.equal(ai.requests.length,1);assert.equal(ai.answers.length,1);
    const {messages}=ai.requests[0];
    assert(messages.some(m=>m.content.includes(model.system)));
    assert.equal(messages.at(-1).content,model.prompt);
    assert.doesNotMatch(JSON.stringify(ai.requests),secret);
    assert.equal((await line.inputValue()).trim(),ai.answers[0].trim());
    assert.equal(await bills(h),1);
    await inspect(h,'letter-draft-'+width);
    console.log('Isolated local model answer',ai.answers[0]);
  }else{
    await h.tap('close');
    await begin(seq,'station');
  }
  assert.deepEqual((await state()).feed,before.feed);
  await line.fill('未定稿');await h.submit();
  await h.tap('qEdit');
  assert.equal(await line.inputValue(),'未定稿');
  await line.fill(revision);
  const chat=await send(b,'chat',{text:'PRIVATE guest message'});
  await h.b('inspect',chat.rev).waitFor();
  assert.equal(await line.inputValue(),revision);
  await h.submit();await h.b('qSend').waitFor();
  const signed='〔AI · 嵐〕 '+revision;
  assert.equal(await h.q('[data-to-send]').textContent(),signed);
  assert(!(await state()).feed.some(row=>row.text===signed));
  await inspect(h,'letter-confirm-'+width);
  const posts=[];
  await h.ctx.route('**/rpc/warmth_link_air_answer',async route=>{
    posts.push(route.request().postDataJSON());
    if(posts.length===1){
      const r=await route.fetch();
      assert(r.ok());
      await route.abort();
    }else await route.continue();
  });
  await h.tap('qSend');await h.b('retry').waitFor();
  await h.tap('retry');
  assert.equal(posts.length,2);
  assert.deepEqual(posts[0],posts[1]);
  assert.equal(posts[0].p_question,seq);
  assert.equal(posts[0].p_text,signed);
  assert.doesNotMatch(JSON.stringify(posts),secret);
  assert.equal(await h.q('#comment textarea').inputValue(),'最初的草稿');
  const visibleReplies=(await state()).feed.filter(row=>row.kind==='note');
  assert.equal(visibleReplies.length,1);
  assert.equal(visibleReplies[0].author,h.me.id);
  const answer=visibleReplies[0].seq;
  await a.b('inspect',answer).waitFor();
  await a.tap('questions');await a.tap('qPage','mine');
  await visible(a,'[data-reply]',signed);
  await inspect(a,'letter-read-'+width);
  await a.tap('close');
  assert.equal(await bills(h),ai?1:0);assert.equal(await bills(a),0);
  const more=await ask('再請教一件事，寄居蟹的殼是從哪裡來的？');
  if(ai){
    assert.equal(ai.requests.length,1);
    await begin(more,'draft');
    let reached,release,timer;
    const pending=new Promise(r=>{reached=r;});
    const gate=new Promise(r=>{release=r;});
    ai.hold(async()=>{reached();await gate;});
    try{
      await h.b('generate').tap();
      await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('No local request')),52000);})]);
      await send(a,'erase',{seq:more});
      await h.q('dialog[open]').waitFor({state:'hidden'});
    }finally{clearTimeout(timer);release();}
    await h.ready();
    assert.equal(ai.requests.length,2);
  }else{
    await begin(more,'station');await h.submit();await h.b('qSend').waitFor();
    await h.p.evaluate(()=>YWVecMemApp.db.run('DELETE FROM an_shows WHERE id=?','sh_mail'));
    await h.tap('qSend');
    assert.equal(posts.length,2);
    await send(a,'erase',{seq:more});
    await h.q('dialog[open]').waitFor({state:'hidden'});
  }
  assert.equal(posts.length,2);
  assert.equal((await state()).feed.filter(row=>row.kind==='note').length,1);
  await h.tap('end');await h.tap('yes');await h.b('replay').waitFor();
  await h.tap('questions');await h.q('[data-reply]').waitFor();
  assert.equal(await h.b('qRole').count(),0);
  await h.tap('qJump',answer);await visible(h,'#currentLine',signed);
  assert(peers.every(u=>!u.errors));
  console.log('Private notes and actor, signed answer, lost receipt, stale source, withdrawal and paired replay',width);
}
try{
  if(process.env.LOCAL_GENERATION==='1'){
    assert(process.env.KNOWLEDGE_MODEL_FILE);
    await withLocalEdge(main);
  }else await main();
}catch(e){
  for(const u of peers)console.log('Fixture',await u.q?.('#air').innerText({timeout:1200}).then(x=>x.slice(-420)).catch(()=>'-'));
  throw e;
}finally{await Promise.allSettled(running.map(b=>b.close()));}
