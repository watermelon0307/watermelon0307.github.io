// Only for disposable loopback Auth, PostgreSQL, Realtime and PostgREST.
// Real checked post with no model. The separate direct.e2e test uses
// a live local model to exercise the same view on an away reply.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {account,openPeer,running} from './isolated.mjs';

assert.match(process.env.LOCAL_SUPABASE_URL||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const width=Number(process.env.DIRECT_WIDTH||390);
const mode=process.env.PRACTICE_MODE||'paceEdit',dir=process.env.PRACTICE_SHOTS;
const language=mode==='paceRevoke'?'en':'zh-Hant';
assert(['paceEdit','paceRecall','paceRevoke','paceReply','paceOther','paceHidden'].includes(mode));
const name='阿澄',key='seat',label=language==='en'?'Time for this reply':'這次回覆用時';
async function run(){
  const writer=await account('小禾'),owner=await account('小文'),peer=await account('小文');
  for(const who of [owner,peer]){
    await writer.rpc('request',{p_code:who.me.code});
    const {incoming}=await who.rpc('requests');
    await who.rpc('respond',{p_id:incoming[0].id,p_accept:true});
  }
  const {room}=await writer.rpc('group_create',{p_name:'社團小書房',p_ids:[owner.me.id,peer.me.id]});
  const group={p_room:room},seat={...group,p_key:key};
  for(const who of [owner,peer])await who.rpc('guest_set',{...seat,p_name:name});
  const {epoch}=await writer.rpc('ai',group);
  for(const who of [writer,owner,peer])await who.rpc('ai',{...group,p_consent:true,p_expected:epoch});
  const q=await writer.rpc('direct_guest',{...seat,p_owner:owner.me.id,p_epoch:epoch,
    p_body:'大家一起做什麼？',p_client_id:randomUUID()});
  const turn={...seat,p_epoch:epoch,p_origin:q.id,p_trigger:q.id};
  const claim=await owner.rpc('begin_turn',turn);
  assert(claim.claimed);
  const answer=await owner.rpc('send_checked',{...turn,p_seen:q.id,p_stamp:claim.stamp,
    p_body:'我想一起摺紙船⛵',p_client_id:randomUUID()});
  assert.equal(answer.meta.answered,q.id);
  const ms=Date.parse(answer.at)-Date.parse(q.at);
  const count=Array.from(answer.body.trim()).length;
  assert(ms>0&&count>0);
  const rate=Math.round(count*120000/ms)/10;
  const me=mode==='paceOther'?peer:writer;
  const p=await openPeer(me,width,{exactViewport:true});
  const requests=[],errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  p.on('request',r=>{
    if(r.method()==='POST' && /(?:\/link\/(?:away|reply)|\/rpc\/warmth_link_(?:send|send_checked|manage|begin_turn|direct_guest|direct_checks))$/.test(r.url()))
      requests.push(new URL(r.url()).pathname.split('/').at(-1));
  });
  const frame=p.frameLocator('iframe[src*="Link.html"]').last(),find=s=>frame.locator(s);
  const row=m=>find('.lk-msg[data-id="'+m.id+'"] [data-menu]').first();
  const menu=frame.getByRole('menuitem',{name:label,exact:true});
  const sheet=find('#lksheet.on'),details=sheet.locator('[data-question-pace]');
  const input=find('#lk-in');
  const shot=async(name,node)=>{
    await node.waitFor();
    // Both native tap menus and the parent sheet can still be sliding.
    await node.evaluate(async item=>{
      const entry=item.closest('#lksheet,[role=menu]')||item;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      await Promise.all(entry.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming().iterations))
        .map(a=>a.finished.catch(()=>{})));
      await item.ownerDocument.fonts.ready;
    });
    const b=await node.boundingBox();
    assert(b&&b.x>=-1&&b.x+b.width<=width+1&&b.y>=-1&&b.y+b.height<=845,JSON.stringify(b));
    if(!dir)return;
    await mkdir(dir,{recursive:true});
    await p.screenshot({animations:'disabled',path:join(dir,'reply-'+mode+'-'+width+'-'+name+'.png')});
  };
  await p.evaluate(lang=>{
    localStorage.setItem('warmth.lang',lang);
    WarmthOS.nav('Link.html',{});
  },language);
  await find('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
  await find('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor();
  await row(answer).waitFor();
  await input.fill('先保留這段原稿');
  async function open(m){
    await row(m).press('Enter');
    await menu.waitFor();
    await shot('menu',menu);
    await menu.tap();
    await details.waitFor();
    assert.equal(await sheet.locator('h2').innerText(),label);
    const shown=await details.innerText();
    assert(shown.includes(rate+' WPM'),shown);
    assert(shown.includes(ms<1000?String(ms):(ms/1000).toFixed(2)),shown);
    assert.doesNotMatch(shown,/阿澄|小禾|小文|紙船|seat|正在輸入|官方|代答/);
    assert.equal(await details.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    await shot('details',details);
  }
  async function absent(m){
    await row(m).press('Enter');
    await frame.getByRole('menuitem',{name:'引用',exact:true}).waitFor();
    assert.equal(await menu.count(),0);
    await p.keyboard.press('Escape');
  }
  if(mode==='paceOther'){
    await absent(answer);
    await absent(q);
  }else{
    await open(q);
    await sheet.locator('button[data-a=sheet-close]').tap();
    await details.waitFor({state:'hidden'});
    await open(answer);
    if(mode==='paceRecall')await writer.rpc('recall',{p_id:q.id});
    if(mode==='paceReply')await owner.rpc('recall',{p_id:answer.id});
    if(mode==='paceEdit')await writer.rpc('manage',{p_id:q.id,p_action:'edit',p_body:'改成線上活動。'});
    if(mode==='paceRevoke')await peer.rpc('ai',{...group,p_consent:false,p_expected:epoch});
    if(mode==='paceHidden')await details.evaluate(el=>el.ownerDocument.dispatchEvent(new Event('wos:covered')));
    await details.waitFor({state:'hidden'});
    assert.equal(await find('[data-question-pace]').count(),0);
    if(mode!=='paceHidden')await absent(mode==='paceReply'?q:answer);
  }
  assert.equal(await input.inputValue(),'先保留這段原稿');
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
  assert.equal((await writer.rpc('messages',group)).messages.filter(x=>x.kind==='bot'&&!x.recalled).length,
    mode==='paceReply'?0:1);
  console.log('✓ Author-only measured reply, two identical seats, draft unchanged, no RPC or model triggered',mode,width);
}
try{await run();}finally{await Promise.all(running.map(b=>b.close()));}
