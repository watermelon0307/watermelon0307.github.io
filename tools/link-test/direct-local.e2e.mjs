// Two real loopback sign-ins, both foreground with matching nicknames,
// matching guest names, matching invite keys and "reply to every message".
// The only inference target is the local disposable test adapter.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withLocalEdge} from '../casebook-test/loopback.mjs';
import {openPeer,running,account,sleep} from './isolated.mjs';
import {until} from '../casebook-test/web.mjs';

const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(process.env.LOCAL_GENERATION,'1');
const key='twins-88',name='阿澄';

await withLocalEdge(async lab=>{
  const a=await account('小文'),b=await account('小文');
  await a.rpc('request',{p_code:b.me.code});
  const list=await b.rpc('requests');
  await b.rpc('respond',{p_id:list.incoming[0].id,p_accept:true});
  const {room}=await a.rpc('group_create',{p_name:'兩個手作社',p_ids:[b.me.id]});
  for(const u of [a,b])await u.rpc('guest_set',{p_room:room,p_name:name,p_key:key});
  const {epoch}=await a.rpc('ai',{p_room:room});
  for(const u of [a,b])await u.rpc('ai',{p_room:room,p_consent:true,p_expected:epoch});
  const calls=[],away=[];
  try{
    for(const u of [a,b]){
      const p=await openPeer(u,390);
      p.on('request',r=>{
        if (r.method()!=='POST')return;
        if (r.url().endsWith('/link/away'))away.push(u);
        if (r.url().endsWith('/rpc/warmth_link_begin_turn'))calls.push(u);
      });
      const cfg={charId:'test_craft',key,name,every:true,away:false};
      const persona=u===a?'手作社的美術組，喜歡摺紙船。說話很短。':'手作社的編織組，常常織圍巾。說話很短。';
      await p.evaluate(async({cfg,room,id,persona})=>{
        const {db}=YWVecMemApp,now=Date.now();
        db.setSetting('yw:initMode','none');db.setSetting('angel:sim',false);
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          cfg.charId,cfg.name,JSON.stringify({persona,relation:'PRIVATE_RELATION',speech:{length:'short',notes:'PRIVATE_TONE'},proactiveOff:true}),now,now);
        const cast=WarmthGuests.roomPeers(await WarmthLink.room(room));
        const ties=Object.fromEntries(cast.filter(x=>!x.bot).map(x=>[x.key,x.me?'帶你入社的搭檔，叫「文姐」':'新同學，叫「阿文」']));
        if(!WarmthGuests.localProfile(id,room,cfg,{wpm:0,style:'用繁體中文。',ties}))throw Error('failed to save');
        localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}));
        await WarmthGuests.sync();
      },{room,id:u.me.id,cfg,persona});
      await p.waitForFunction(([r,c,e])=>WarmthGuests.roomContext(r,c.charId,e,[])?.key===c.key,
        [room,cfg,epoch],{timeout:18000});
    }
    const read=async id=>(await b.rpc('messages',{p_room:room,p_after:id})).messages.filter(m=>m.kind==='bot');
    for(const [i,[target,body,address,topic,wrong]] of [
      [a,'阿澄，這裡有兩個小文。你平常怎麼叫我？','阿文','美術組','編織組'],
      [b,'阿澄，今天的線我帶來啦。你平時怎麼叫我？','文姐','編織組','美術組']
    ].entries()){
      const start=Date.now();
      const m=await b.rpc('direct_guest',{p_room:room,p_owner:target.me.id,p_key:key,p_body:body,p_epoch:epoch,p_client_id:randomUUID()});
      let posts;
      await until(async()=>{
        posts=await read(m.id);
        return posts.length||lab.answers.length>i;
      },67000);
      await sleep(1800);
      posts=await read(m.id);
      console.log('Target',i,'elapsed',Date.now()-start,'claims',calls.length,'answers',lab.answers.length,
        'raw',JSON.stringify(lab.answers[i]).slice(0,152),'sent',JSON.stringify(posts.map(m=>m.body)));
      assert.equal(calls.length,i+1);
      assert(calls[i]===target);
      assert.equal(away.length,0);
      assert.equal(lab.requests.length,i+1);
      assert.equal(posts.length,1);
      assert.equal(posts[0].sender,target.me.id);
      assert.equal(posts[0].meta.answered,m.id);
      assert(posts[0].body.includes(address));
      const prompt=JSON.stringify(lab.requests[i].messages);
      assert(prompt.includes(topic)&&prompt.includes(address));
      for(const omit of ['PRIVATE_',wrong,room,epoch,a.me.id,b.me.id,key])assert(!prompt.includes(omit));
    }
    await sleep(5500);
    assert.equal(calls.length,2);
    assert.equal(lab.requests.length,2);
    assert.equal(away.length,0);
    for(const u of [a,b]){
      assert.equal(u.errors,0);
      assert(u.joins>0);
      const local=process.env.LOCAL_SERVICE;
      assert(local);
      const r=await fetch(base+'/rest/v1/warmth_charges?select=cost&cat=eq.chat&user_id=eq.'+u.session.user.id,
        {redirect:'error',headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+local}});
      assert.equal(r.status,200);
      assert.deepEqual((await r.json()).map(x=>x.cost),[1]);
    }
    console.log('✓ Two foreground accounts with identical display names and keys, one model and one receipt per selected member');
  }finally{
    await Promise.all(running.map(x=>x.close()));
  }
});
