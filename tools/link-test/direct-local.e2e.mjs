// Two real loopback sign-ins, both foreground with matching nicknames,
// matching guest names, matching invite keys and "reply to every message".
// The only inference target is the local disposable test adapter.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {verifyPair,pairPhoto} from './paired-view.mjs';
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
  let {epoch}=await a.rpc('ai',{p_room:room});
  if(process.env.LINK_BOOK==='1'){
    const book=await a.rpc('book_save',{p_room:room,p_expected:epoch,p_book:'週六在美術室。',p_topics:[
      {keys:['今天的線','平常'],body:'集合前記得先洗手。'},
      {keys:['園藝社','花盆'],body:'向日葵每週澆水。'}
    ]});
    assert(book.changed&&!book.enabled);
    epoch=book.epoch;
  }
  for(const u of [a,b])await u.rpc('ai',{p_room:room,p_consent:true,p_expected:epoch});
  const calls=[],away=[],peers=new Map();
  try{
    for(const u of [a,b]){
      const p=await openPeer(u,Number(process.env.DIRECT_WIDTH||390),{exactViewport:true});
      peers.set(u,p);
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
    if(process.env.LINK_PARALLEL==='1'){
      // Delay delivery of the first real model response at the browser
      // boundary. Keep both the model and the database deadlines intact.
      // No fabricated answers, RPC results or authentication.
      let resume,firstWaiting=false;
      const held=new Promise(resolve=>{resume=resolve;});
      const start=Date.now();
      await peers.get(a).route(base+'/functions/v1/llm/v1/chat/completions',async route=>{
        if(route.request().method()!=='POST')return route.continue();
        const actual=await route.fetch({timeout:73000,maxRedirects:0});
        assert.equal(actual.status(),200);
        console.log('A generated',Date.now()-start,'ms');
        firstWaiting=true;
        await held;
        await route.fulfill({response:actual});
      });
      const checked=[];
      for(const u of [a,b])peers.get(u).on('response',r=>{
        if(r.request().method()==='POST'&&r.url().endsWith('/rpc/warmth_link_send_checked')){
          console.log('Checked',u===a?'A':'B',r.status(),Date.now()-start,'ms');
          checked.push(u===a?'A':'B');
        }
      });
      const ask=(u,p_body)=>b.rpc('direct_guest',{p_room:room,p_owner:u.me.id,p_key:key,p_body,p_epoch:epoch,p_client_id:randomUUID()});
      try{
        const first=await ask(a,'阿澄，美術組的紙船摺好了。你平常怎麼叫我？');
        await until(()=>firstWaiting,76000);
        assert.equal(lab.requests.length,1);
        assert.equal((await read(first.id)).length,0);
        const second=await ask(b,'阿澄，編織組的圍巾織好了。你平時怎麼叫我？');
        await until(async()=>(await read(first.id)).length>0,76000);
        assert.equal(lab.requests.length,2);
        const other=await read(first.id);
        assert.equal(other.length,1);
        assert.equal(other[0].sender,b.me.id);
        assert.equal(other[0].meta.answered,second.id);
        assert.match(other[0].body,/文姐/);
        resume();
        await until(async()=>(await read(first.id)).length>=2,16000);
        await sleep(1400);
        const posts=await read(first.id);
        assert.equal(posts.length,2);
        assert.equal(posts[1].sender,a.me.id);
        assert.equal(posts[1].meta.answered,first.id);
        assert.match(posts[1].body,/阿文/);
        for(const [i,topic,wrong] of [[0,'美術組','編織組'],[1,'編織組','美術組']]){
          const prompt=JSON.stringify(lab.requests[i].messages);
          assert.ok(prompt.includes(topic));
          for(const omit of ['PRIVATE_',wrong,room,epoch,a.me.id,b.me.id,key])assert(!prompt.includes(omit),omit===wrong?'wrong conversation':'private field');
        }
        assert.ok(JSON.stringify(lab.requests[1].messages).includes('略過其他角色的點名問答'));
        assert.deepEqual(checked,['B','A']);
        assert.deepEqual(calls.map(u=>u===a?'A':'B'),['A','B']);
        console.log('✓ B finished before A, 2 real checked posts preserved, correct owner/peer',posts.map(x=>x.body),Date.now()-start,'ms');
        // Open the same conversation after delivery. Loading it cannot
        // start a new generation or copy messages from another room.
        const p=peers.get(b);
        await p.evaluate(()=>WarmthOS.nav('Link.html',{}));
        const chat=p.frameLocator('iframe[src*="Link.html"]').last();
        await chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
        await chat.locator('button[data-a=scope]').filter({hasText:'AI 已授權'}).waitFor();
        await chat.locator('.lk-msg.bot').nth(1).waitFor();
        await pairPhoto(p,chat,'twins');
        await verifyPair(chat,first,posts[1],'tap');
        await verifyPair(chat,second,posts[0],'key');
        await b.rpc('recall',{p_id:first.id});
        await chat.locator('.lk-msg[data-id="'+first.id+'"]').waitFor({state:'detached'});
        await until(async()=>await chat.locator('button.lk-directed').count()===1,8000);
        assert.equal(await chat.locator('button.lk-directed[data-id="'+posts[1].id+'"]').count(),0);
        assert.equal(await chat.locator('button.lk-directed[data-id="'+posts[0].id+'"]').count(),1);
        assert.equal(await chat.locator('.lk-msg[data-id="'+posts[1].id+'"] .lk-quote').innerText(),'回覆這次點名');
        assert(!(await chat.locator('#lkroot').innerText()).includes('紙船摺好了'));
        console.log('✓ Recalling one question removes only that local pair');
      }finally{resume();}
    }else for(const [i,[target,body,address,topic,wrong]] of [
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
      if(process.env.LINK_BOOK==='1'){
        assert(prompt.includes('週六在美術室。'));
        assert(prompt.includes('集合前記得先洗手。'));
        assert(!prompt.includes('向日葵'));
        console.log('✓ 使用群世界書的共同內容與命中話題，排除未命中段落');
      }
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
