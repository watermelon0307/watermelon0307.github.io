// Requires a throwaway local Auth/PostgREST/Realtime/Deno stack and a
// local GGUF served by the loopback adapter. Never use a live account.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {withLocalEdge} from './loopback.mjs';
import {openPeer,running,account,sleep} from './isolated.mjs';
import {until} from './until.mjs';

const persona='阿澄在手作社編紙船，收集彩色紙。口頭禪是「摺起來！」。討厭弄濕紙船。';
const style='常用摺紙來比喻，用繁體中文。';
const labels=['帶你入社的搭檔，叫「文姐」','社團社長，叫「夏社長」','新同學，叫「阿文」'];
const key='gtest23',cfg={key,charId:'test_craft',name:'阿澄',every:false,away:false};
const base=process.env.LOCAL_SUPABASE_URL;
assert.match(base||'',/^http:\/\/127\.0\.0\.1:\d+$/);
const mode=process.argv[2]||'live';
const plainInvite=mode==='mention-inviter-away'||mode==='mention-host-away';
const invite=plainInvite||mode==='inviter-away'||mode==='host-away';
const pairReask=mode==='roleName-again-away';
const reask=pairReask||mode==='reask-away';
const both=mode==='both-away';
const weekday=both||mode==='weekday-away';
const clock=weekday||mode==='clock-away';
const bursts=mode==='burst-away';
const splitRole=mode==='pair-role-away'||mode==='pair-reverse-away';
const roleName=splitRole||pairReask||mode==='roleName-away';
const bond=roleName||mode==='bond-away';
const split=mode==='split-away';
const mixed=split||mode==='mixed-away';
const naming=mixed||mode==='name-away';
assert.ok(reask||clock||invite||naming||bursts||bond||['live','away','long','long-away'].includes(mode));
const long=mode.startsWith('long');
await withLocalEdge(async lab=>{
  const host=await account(reask||clock||bursts||bond?'小文':'小夏'),owner=await account(invite?'小禾':'小文'),peer=await account('小文');
  for(const other of [owner,peer]){
    await host.rpc('request',{p_code:other.me.code});
    const r=await other.rpc('requests');
    await other.rpc('respond',{p_id:r.incoming[0].id,p_accept:true});
  }
  const room=(await host.rpc('group_create',{p_name:'放學手作社',p_ids:[owner.me.id,peer.me.id]})).room;
  const args={p_room:room};
  await owner.rpc('guest_set',{...args,p_key:key,p_name:cfg.name});
  const {epoch}=await host.rpc('ai',args);
  for(const u of [host,owner,peer])await u.rpc('ai',{...args,p_consent:true,p_expected:epoch});
  assert.equal((await owner.rpc('ai',args)).enabled,true);
  // Read only these disposable users' totals. The fixture grants SELECT
  // to the isolated service process. No service key ever enters a page.
  async function verifyMeter(caller,expected) {
    assert.ok(process.env.LOCAL_SERVICE);
    for (const who of [host,owner,peer]) {
      const total=who===caller?expected:0;
      for(const [table,field] of [['warmth_usage','used'],['warmth_charges','cost']]){
        const uid=who.session.user.id;
        const res=await fetch(base+'/rest/v1/'+table+'?select='+field+'&cat=eq.chat&user_id=eq.'+encodeURIComponent(uid),{
          redirect:'error',headers:{apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+process.env.LOCAL_SERVICE}
        });
        assert.equal(res.status,200,table);
        const rows=await res.json();
        assert.equal(rows.reduce((sum,x)=>sum+x[field],0),total,table);
        if(table==='warmth_charges')assert.equal(rows.length,total);
      }
    }
    console.log('✓',expected,'unit(s) on the caller, matched receipts, zero on both other accounts');
  }
  const say=(who,text,reply)=>who.rpc('send',{...args,p_kind:'text',p_body:text,p_meta:reply?{reply}:{},p_client_id:randomUUID()});
  const burstLines=[
    [owner,['手作社今天開門','我要去南門','那裡有材料攤位']],
    [peer,['我本來約在東門','東門正在施工','我改在北門等']],
    [host,['車站人很多','我等一下去書店','我在書店等你們']]
  ];
  const question='阿澄，剛剛引用的那艘紙船叫什麼名字？只回答名字就可以了。';
  async function seed(){
    if(!long)return;
    const m=await say(host,'我打算把那艘小紙船留給彎道對面的書店，大家可以把祝福寫在船帆上。名字我想了好幾天，去海邊的路上突然有了靈感。這次就不再改了，我把它命名為「晨霧」。');
    for(let i=1;i<=18;i++){
      await say(i%2?owner:host,'活動通知第'+i+'組。社團聯展當天下午一點半在校門口集合，有幫忙的同學記得先向值日生報到。場地分配和整理方式都在行前通知上，有不清楚的地方記得在前一天和負責人確認好，以免當天臨時調整。');
    }
    assert.ok(m.id);
    return m.id;
  }
  const posts=async id=>(await peer.rpc('messages',{...args,p_after:id})).messages.filter(x=>x.kind==='bot');
  function verify(index,text,tie){
    assert.equal(lab.requests.length,index+1,'one upstream request only');
    const messages=lab.requests[index].messages;
    const system=messages.filter(x=>x.role==='system').map(x=>x.content).join('\n');
    const user=messages.filter(x=>x.role==='user').map(x=>x.content).join('\n');
    const all=system+'\n'+user;
    for(const id of [room,owner.me.id,peer.me.id,host.me.id,epoch,key])assert.ok(!all.includes(id));
    if(roleName){
      assert(!all.includes(text));
      if(splitRole)assert.doesNotMatch(all,/還有，|補充一下|我們是什麼關係|你平常怎麼叫我/);
      assert.equal(user.split('對方詢問你們的關係和稱呼。').length,2);
    }else assert.equal(user.split(text).length,2,'exactly one copy of the active statement');
    assert.ok(system.includes(persona)&&system.includes(style)&&(bond?system.includes('新同學')&&(roleName?user:system).includes('阿文'):system.includes(tie)));
    assert.match(system,/一律全年齡/);
    assert.doesNotMatch(all,/PRIVATE|【親情設定】|【風格偏好】|51[～\-–]300/);
    assert.ok(!all.includes('是使用者的家人'),'do not pull an unrelated private namesake into a room');
    if(bond){
      assert.match(system,/現在不在/);
      assert.match(system,roleName?/你正和「阿文」說話/:/小文（成員\d+）/);
      assert.match(user,roleName?/提問者：阿文。關係：新同學/:/親口說你們的關係/);
      assert.match(system,/對方不是你的邀請人。你們是新同學/);
      assert(!all.includes(tie));
      assert.doesNotMatch(all,/輪值|文姐|夏社長|搭檔|社團社長/);
    }
    if(reask){
      assert.match(system,/現在不在/);
      if(pairReask){
        assert.equal(text,'阿澄，那我呢？');
        assert.doesNotMatch(all,/那我呢|怎麼叫我/);
      }else assert.match(user,/只答這個稱呼一次/);
      assert.doesNotMatch(all,/輪值|文姐|夏社長|搭檔|社團社長/);
    }
    if(clock){
      assert.match(system,/現在不在/);
      assert.match(system,/新同學/);
      assert.match(system,/阿文/);
      assert.equal(user.split(both?'我改成 下週五晚上七點半 集合。':weekday?'我改成 週三 集合。':'我改成 19:30 集合。').length,2);
      assert.match(user,/用你的語氣回答對方剛改的時間/u);
      assert.match(user,/對方先說「/u);
      assert.doesNotMatch(all,/文姐|夏社長|邀請人與你/);
      assert.doesNotMatch(all,/輪值|17:20|18:10|21:00|週[一二四]/);
    }
    if(bursts){
      let prev=-1;
      for(const [,parts] of burstLines){
        const block='（連發3則）'+parts.map(s=>'「'+s+'」').join('');
        const index=user.indexOf(block);
        assert(index>prev,'keep speakers apart in the original order: '+block);
        prev=index;
        for(const part of parts)assert.equal(user.split(part).length,2);
      }
      assert.equal(user.split('（連發3則）').length,4);
      for(const note of labels)assert.ok(system.includes(note),'keep each verified relationship');
      assert.match(system,/現在不在/);
      assert.match(system,/小文（成員\d+）/);
    }
    if(invite){
      assert.match(system,/小禾.*邀請人/);
      assert.match(system,/現在不在/);
      assert.match(system,/新同學/);
      assert.match(user,/只報邀請人的名字「小禾」/);
      assert.match(user,/省略動作、代詞和頭銜/);
      if(mode.endsWith('host-away'))assert.match(user,/群主並非邀請人/);
      assert.doesNotMatch(all,/輪值|文姐|夏社長/);
    }
    if(naming){
      if(split){
        assert.match(user,/連續問的兩句/)
        assert.equal(user.split('補充一下，你平常怎麼叫我？').length,2)
      }
      if(mixed){
        assert.match(user,/輪值/)
        assert.equal(user.split('集合地點在圖書館').length,2)
        for(let i=1;i<=6;i++)assert.ok(user.includes('輪值第'+i+'組'))
        assert.match(user,/直接回答另一個問題/)
        assert.doesNotMatch(user,/只答這個稱呼/)
      }else assert.doesNotMatch(all,/輪值|文姐|夏社長/);
      assert.match(system,/是你的邀請人/);
      assert.match(system,/現在不在/);
      assert.match(system,/小文（成員\d+）/);
      assert.match(system,/阿文/);
    }
    if(long){
      assert.match(user,/晨霧/);
      assert.match(user,/【略去部分訊息】/);
      assert.doesNotMatch(user,/活動通知第1組/);
      assert.match(user,/活動通知第18組/);
      assert.ok(Array.from(user).length<1150);
      assert.ok(system.includes(labels[1]),'note for the older cited speaker');
      assert.match(system,/阿文/);
    }
    return Array.from(all).length;
  }
  if(mode.endsWith('away')){
    const profile=await owner.rpc('guest_card',{...args,p_key:key,p_persona:persona,p_every:false});
    assert.equal(profile.away,true);
    const {members}=await owner.rpc('room',args);
    const ties=members.map(p=>({member:p.id,joined:p.joined_at,
      tie:labels[p.id===owner.me.id?0:p.id===host.me.id?1:2]}));
    await owner.rpc('guest_profile',{...args,p_key:key,p_epoch:epoch,p_profile:{style,ties}});
    async function speak(who,msg){
      const r=await fetch(base+'/functions/v1/llm/link/away',{method:'POST',headers:{
        apikey:process.env.LOCAL_ANON_KEY,Authorization:'Bearer '+who.session.access_token,
        'Content-Type':'application/json'
      },body:JSON.stringify({room,owner:owner.me.id,trigger:msg.id,style:'PRIVATE_OVERRIDE'})});
      assert.equal(r.status,200);
      return r.json();
    }
    await owner.rpc('guest_alive',{p_rooms:[room]});
    const previous=reask?await host.rpc('direct_guest',{...args,p_owner:owner.me.id,p_key:key,
      p_body:pairReask?'阿澄，你平常怎麼叫我？我們是什麼關係？':'阿澄，你平常怎麼叫我？',p_epoch:epoch,p_client_id:randomUUID()}):undefined;
    if(reask||clock||naming||invite||bond)for(let i=1;i<=6;i++)await say(i%2?owner:host,'聯展輪值第'+i+'組，'+(mixed?'週六集合地點在圖書館，':'')+'下午提早到會場布置手作社攤位。');
    if(bursts)for(const [who,parts] of burstLines)for(const part of parts)await say(who,part);
    if(clock){
      await say(peer,both?'我改到週一17:20集合。':weekday?'我改到週一集合。':'我改到17:20集合。');
      await say(owner,both?'我改到週二18:10集合。':weekday?'我改到週二集合。':'我改到18:10集合。');
      await say(peer,both?'我改成 下週五晚上七點半 集合。':weekday?'我改成 週三 集合。':'我改成 19:30 集合。');
      await say(host,both?'我改成下週五21:00集合。':weekday?'我改成週四集合。':'我改成21:00集合。');
    }
    const text=reask?'阿澄，那我呢？':both?'阿澄，我剛才改成哪天幾點集合？':weekday?'阿澄，我剛才改成星期幾集合？':clock?'阿澄，我剛才改成幾點集合？':
      splitRole?(mode==='pair-role-away'?'阿澄，你平常怎麼叫我？':'阿澄，我們是什麼關係？'):
      roleName?'阿澄，我們是什麼關係？你平常怎麼叫我？':bond?'阿澄，我們是什麼關係？':bursts?'阿澄，我剛才改在哪裡等？請只回答地點。':plainInvite?(mode==='mention-host-away'?'阿澄，群主是邀請人嗎？':'阿澄，誰帶你進群？'):invite?(mode==='host-away'?'阿澄，群主是你的邀請人嗎？':'阿澄，誰帶你來的？'):split?'阿澄，週六在哪集合？':mixed?'阿澄，你怎麼叫我？週六在哪集合？':naming?'阿澄，你平常怎麼叫我？':long?question:'阿澄，手作社今天要用彩紙做什麼？';
    const msg=plainInvite?await say(peer,text):reask||clock||bond||bursts||naming||invite?await peer.rpc('direct_guest',{...args,p_reply:previous?.id,p_owner:owner.me.id,p_key:key,p_body:text,p_epoch:epoch,p_client_id:randomUUID()}):
      await say(peer,text,await seed());
    if(plainInvite){assert(!msg.meta?.to_guest);assert(!msg.reply)}
    if(split)await say(peer,'補充一下，你平常怎麼叫我？');
    if(splitRole)await say(peer,mode==='pair-role-away'?'還有，我們是什麼關係？':'補充一下，你平常怎麼叫我？');
    const wait=await speak(peer,msg);
    assert.ok(wait.skip&&wait.again>0);
    await owner.rpc('guest_alive',{p_rooms:[room],p_off:true});
    assert.ok((await speak(host,msg)).skip);
    assert.equal(lab.requests.length,0,'a different speaker cannot invoke this turn');
    const start=Date.now();
    const concurrent=await Promise.all([speak(peer,msg),speak(peer,msg)]);
    const size=verify(0,text,labels[2]);
    const sent=concurrent.filter(x=>x.msg);
    console.log('away',Date.now()-start,'ms',size,'characters',sent.length,'posts',JSON.stringify(lab.answers[0]).slice(0,180));
    assert.equal(sent.length,1,'one real model reply should reach the room');
    assert.equal(concurrent.filter(x=>x.skip).length,1);
    if(bursts)assert.doesNotMatch(sent[0].msg.body,/南[門门]|[東东][門门]|[書书]店|文姐|夏社長/u);
    if(roleName){
      assert.match(sent[0].msg.body,/阿文/u);
      assert.match(sent[0].msg.body,/新同[學学]/u);
      assert.doesNotMatch(sent[0].msg.body,/文姐|夏社長|搭檔|社團社長|主人|群主/u);
    }else if(bond)assert.doesNotMatch(sent[0].msg.body,/文姐|夏社長|搭檔|社團社長|主人|群主|叫|稱呼|喊/u);
    if(clock)assert.doesNotMatch(sent[0].msg.body,/17:20|18:10|21:00|文姐|夏社長|週[一二四]/u);
    assert.match(sent[0].msg.body,both?/下(?:[週周]|星期|[禮礼]拜)五.*(?:19[:：]30|晚上七[點点]半)/u:reask?/阿文/u:weekday?/(?:[週周]|星期|[禮礼]拜)三/u:clock?/19[:：]30|晚上七[點点]半/u:bond?/新同[學学]/u:bursts?/北[門门]/u:invite?/小禾/u:naming?/阿文/u:long?/晨[霧雾]/u:/[紙纸船摺折]/u);
    if(mixed){
      const posted=sent[0].msg.body;
      assert.equal(posted.split('阿文').length,2);
      assert.match(posted,/[圖图][書书][館馆]/u);
      assert.doesNotMatch(posted,/文姐|夏社長/u);
    }
    assert.ok((await speak(peer,msg)).skip);
    assert.equal((await posts(msg.id)).length,1);
    await host.rpc('ai',{...args,p_consent:false,p_expected:epoch});
    assert.ok((await speak(peer,await say(peer,'阿澄，還在嗎？'))).skip);
    assert.equal(lab.requests.length,1);
    await verifyMeter(peer,1);
    console.log('✓ present owner, wrong sender, same-sender race, replay and revoked consent');
    return;
  }
  const reply=await seed();
  const p=await openPeer(owner,390);
  try{
    const requests=[],rpc=[];
    p.on('request',r=>{
      if(r.method()!=='POST')return;
      if(r.url().endsWith('/v1/chat/completions')){
        const {warmth}=r.postDataJSON();
        requests.push({at:Date.now(),purpose:warmth?.p,kind:warmth?.k,hasLength:!!warmth?.len,pay:!!warmth?.pay});
      }
      const name=r.url().match(/\/rpc\/warmth_link_(\w+)$/)?.[1];
      if(name)rpc.push(name);
    });
    const profile=await p.evaluate(async({room,cfg,id,persona,style,labels})=>{
      const {db}=YWVecMemApp,now=Date.now();
      db.setSetting('yw:initMode','none');db.setSetting('angel:sim',false);
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        cfg.charId,cfg.name,JSON.stringify({persona,relation:'PRIVATE_RELATION',speech:{callUser:'PRIVATE_NAME',
          notes:'PRIVATE_STYLE',length:'short'},personality:{candor:80},proactiveOff:true}),now,now);
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'unrelated_private','小文',JSON.stringify({familyLock:true,persona:'PRIVATE_FAMILY',proactiveOff:true}),now,now);
      const people=WarmthGuests.roomPeers(await WarmthLink.room(room));
      const stored=WarmthGuests.localProfile(id,room,cfg,{wpm:0,style,
        ties:Object.fromEntries(people.map(x=>[x.key,labels[x.me?0:x.host?1:2]]))});
      localStorage.setItem('warmth.link.guest.'+id,JSON.stringify({[room]:cfg}));
      window.guestOutcomes=[];
      for(const k of ['sent','note'])window.addEventListener('warmth:guest-'+k,()=>guestOutcomes.push(k));
      await WarmthGuests.sync();
      return {stored,count:people.length,labels:new Set(people.map(x=>x.label)).size};
    },{room,cfg,id:owner.me.id,persona,style,labels});
    assert.deepEqual(profile,{stored:true,count:3,labels:3});
    await p.waitForFunction(([r,c,e])=>WarmthGuests.roomContext(r,c.charId,e,[])?.key===c.key,
      [room,cfg,epoch],{timeout:15000});
    const first=(await p.evaluate(async()=>await (await fetch('/api/ai/design')).json())).route?.mode;
    console.log('First model route',first);
    let sent=0;
    const turns=long?[[peer,question,/晨[霧雾]/u]]:[
      [owner,'阿澄，今天的紙我帶來啦。你平時怎麼叫我？',/文姐/],
      [host,'阿澄，今天的社團活動要做什麼？',/[紙纸船]/u],
      [peer,'阿澄，這裡有兩個小文。你怎麼叫我？',/阿文/],
    ];
    for(const [i,[who,text,pattern]] of turns.entries()){
      const started=Date.now(),msg=await say(who,text,reply);
      assert.ok(msg.id);
      let response;
      await until(async()=>{
        if(lab.answers.length<=i)return false;
        response=(await posts(msg.id))[0];
        return !!response||await p.evaluate(n=>guestOutcomes.length>n&&guestOutcomes[n]==='note',i);
      },68000);
      const size=verify(i,text,labels[long?2:i]);
      assert.equal(requests.length,i+1);
      const {at,...model}=requests[i];
      assert.deepEqual(model,{purpose:'chat',kind:'link',hasLength:false,pay:false});
      assert.equal(rpc.filter(k=>k==='begin_turn').length,i+1);
      const timing=response&&await p.evaluate(([r,u,g])=>WarmthGuests.timing(r,u,g),[room,owner.me.id,key]);
      console.log('Turn',i,size,'characters','start',at-started,'ms','to result',Date.now()-started,'ms',
        timing,'sent',JSON.stringify(response?.body),'raw',JSON.stringify(lab.answers[i]).slice(0,190));
      if(response){
        ++sent;
        assert.notEqual(response.body,text);
        assert.doesNotMatch(response.body,/[（(](?:群主|帶你來的人|其他成員|你自己|AI 角色|(?:成員|角色)\d+)[）)]/u);
        assert.doesNotMatch(response.body,/[你妳您](?:平[時时常]|一直|通常)?(?:就|會|会|都)?(?:叫|喊|稱呼|称呼)我[「“"]?(?:阿文|文姐)/u);
        assert.doesNotMatch(response.body,/^(文姐|阿文)[，,]\s*(我)?叫你\1[。！!]/u);
        let from=0;
        for(const clause of response.body.split(/[，,！!。？?\n]/u).filter(Boolean)) {
          const found=lab.answers[i].indexOf(clause,from);
          assert.ok(found>=from,'each delivered clause must be model output in its original order');
          from=found+clause.length;
        }
        assert.doesNotMatch(response.body,/(?:你叫|你是)阿澄|(?:我叫|我是)(?:文姐|阿文)|剛剛說|角色設定/u);
        assert.doesNotMatch(response.body,who===owner?/^(?:夏社長|阿文)[，,]/u:who===host?/^(?:文姐|阿文)[，,]/u:/^(?:夏社長|文姐)[，,]/u);
      }
      if(long||process.env.DIALOGUE_STRICT==='1')assert.match(response?.body||'',pattern);
    }
    assert.ok(sent>0,'at least one real answer must reach the room');
    assert.ok(owner.joins>0);
    await host.rpc('ai',{...args,p_consent:false,p_expected:epoch});
    const withdrawn=await say(peer,'阿澄，還在嗎？');
    await sleep(2400);
    assert.equal(lab.requests.length,turns.length,'no generation after consent withdrawal');
    assert.deepEqual(await posts(withdrawn.id),[]);
    await verifyMeter(owner,turns.length);
    assert.equal(owner.errors,0);
    console.log('✓ three authenticated members, live channel, caller scope, shared posture, private namesake excluded, revocation');
  }finally{await Promise.all(running.map(b=>b.close()));}
});
