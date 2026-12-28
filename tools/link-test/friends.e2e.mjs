// Isolated local Supabase only. No simulated RPCs, auth tokens or Realtime events.
import assert from 'node:assert/strict';
import {chooseRelay,assertRelay} from '../voice-route-test/check.mjs';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.LOCAL_WEB_URL||'http://127.0.0.1:53555';
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(base));
const url=process.env.LOCAL_SUPABASE_URL || 'http://127.0.0.1:53556';
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
const apikey=process.env.LOCAL_ANON_KEY || 'local-public';
const headers={apikey,'Content-Type':'application/json'};
const running=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function account(nick) {
  const credentials={email:randomUUID()+'@example.com',password:randomUUID()};
  const res=await fetch(url+'/auth/v1/signup',{method:'POST',headers,
    body:JSON.stringify({...credentials,data:{nick}})});
  const session=await res.json();
  assert.ok(session.access_token,session.msg || session.message || 'Enable test email auto-confirm');
  async function rpc(name,args={},error,token=session.access_token) {
    const r=await fetch(url+'/rest/v1/rpc/warmth_link_'+name,{method:'POST',
      headers:{...headers,Authorization:'Bearer '+token},body:JSON.stringify(args)});
    const j=await r.json();
    if (error) { assert.ok(!r.ok); assert.match(j.message,error); }
    else assert.ok(r.ok,name+' '+j?.message+' '+j?.details);
    return j;
  }
  async function anotherLogin(){
    const response=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers,body:JSON.stringify(credentials)});
    const next=await response.json();
    assert.ok(next.access_token && next.access_token!==session.access_token);
    return {session:next,rpc:(method,args,error)=>rpc(method,args,error,next.access_token)};
  }
  return {session,rpc,anotherLogin,me:await rpc('hello',{p_nick:nick})};
}
async function open(a,width) {
  const browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'],executablePath:process.env.CHROME_PATH || '/usr/bin/chromium'});
  running.push(browser);
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',locale:'zh-TW'});
  const p=await ctx.newPage();
  if(process.argv.includes('--inbox-resume')){
    await ctx.addInitScript(()=>{
      if(window===top)return;
      const timers=new Set(), start=window.setInterval, stop=window.clearInterval;
      window.inboxBeats=()=>timers.size;
      window.setInterval=function(fn,ms,...args){
        const id=start.call(this,fn,ms,...args);
        if(ms===30000 && String(new Error().stack).includes('/os/friends.js'))timers.add(id);
        return id;
      };
      window.clearInterval=function(id){
        timers.delete(id);
        return stop.call(this,id);
      };
    });
  }
  p.setDefaultTimeout(10000);
  // Welcome and official notices can arrive after either client is already in Messages.
  const notice=p.locator('#ywn footer [data-n="close"]');
  const welcome=p.locator('.wos-beta .wos-beta-skip');
  await p.addLocatorHandler(notice,()=>notice.click());
  await p.addLocatorHandler(welcome,()=>welcome.click());
  a.p=p; a.ctx=ctx; a.pulses=0; a.joins=0;
  p.on('pageerror',e=>console.error('page error',e.message.slice(0,120)));
  p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if (String(payload).includes('"phx_reply"') && String(payload).includes('warmth-friends') && String(payload).includes('postgres_changes')) a.joins++;
    if (String(payload).includes('"postgres_changes"') && String(payload).includes('"record"') && String(payload).includes('warmth_friend_pulse')) a.pulses++;
  }));
  await ctx.route('**/*',route=>{
    const path=route.request().url();
    return path.startsWith(base+'/') || path.startsWith(url+'/') ? route.continue() : route.abort();
  });
  await p.addInitScript(({url,apikey,session,turnKey})=>{
    // Force a real socket close during the disconnect test.
    const sockets=new Set();
    window.WebSocket=class extends WebSocket {
      constructor(...args) { super(...args); sockets.add(this); this.addEventListener('close',()=>sockets.delete(this)); }
    };
    if(window.RTCPeerConnection) {
      window.friendPeers=[];
      window.RTCPeerConnection=class extends RTCPeerConnection {
        constructor(...args){super(...args);window.friendPeers.push(this);}
      };
    }
    window.disconnectFriends=()=>{for(const ws of sockets) ws.close();};
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {provider:'supabase',supabaseUrl:url,supabasePublishableKey:apikey,friendIceServers:turnKey ? [{urls:'turn:127.0.0.1:53778?transport=tcp',credential:turnKey,username:'test'}] : []}},set(){}});
    if (window===window.top) {
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(session));
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('warmth.intro.v2','1');
      localStorage.setItem('warmth.intro.seen','1');
      sessionStorage.setItem('warmth.intro.session','1');
    }
  },{url,apikey,session:a.session,turnKey:process.env.LOCAL_TURN_KEY});
  await p.goto(base+'/index.html?from=intro');
  await p.waitForFunction(()=>window.WarmthOS && window.__yuwenLocal && window.YowenID?.session()?.id,null,{timeout:45000});
  await p.waitForSelector('iframe[src*="Home.dc.html"]');

  const created=await p.evaluate(async()=>{
    const post=async(path,body)=>(await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
    const ids=[];
    for(const name of ['晴子','海音']) {
      const result=await post('characters',{name,data:{age:24,persona:'觀察海浪與季節的插畫家'}});
      if(!result.character) return result.error;
      ids.push(result.character.id);
    }
    const group=await post('conversations',{title:'海岸寫生',members:ids});
    return group.error || true;
  });
  assert.equal(created,true);
  await p.evaluate(()=>WarmthOS.nav('Main.dc.html',{}));
  const main=p.frameLocator('iframe[src*="Main.dc.html"]').first();
  a.main=main; a.chat=main.frameLocator('iframe[title="Link"]');
  await main.locator('.wf-add').waitFor({state:'visible'});
  await sleep(650);
}
async function image(a,name) {
  if (process.env.FRIEND_SHOTS && a.p) await a.p.screenshot({path:process.env.FRIEND_SHOTS+'/'+name+'.png'});
}
const row=a=>a.main.locator('.wx-ibody [data-k^="friend:"]').first();
async function run(a,b) {
  await Promise.all([open(a,390),open(b,424)]);
  await a.main.getByText('晴子',{exact:true}).first().waitFor();
  await image(a,'home');
  await a.main.locator('.wf-add').click();
  await a.chat.locator('[data-a=add]').first().click();
  await a.chat.locator('#lk-code').fill(b.me.code);
  await a.chat.locator('[data-f=find]').click();
  await a.chat.locator('#lk-note').fill('一起讀書嗎？');
  await a.chat.locator('[data-f=req]').click();
  await b.main.locator('.wf-request').click({timeout:5000});
  await b.chat.locator('[data-y="1"]').click();
  await row(a).waitFor({state:'attached',timeout:5000});
  assert.ok(a.pulses>0 && b.pulses>0,'Both clients must receive PostgreSQL changes over WebSocket');
  console.log('PASS request, acceptance and Realtime',a.pulses,b.pulses);
  const back=u=>u.chat.locator('.lk-top [data-a=back]').click();
  await Promise.all([back(a),back(b)]);
  await sleep(500);
  await row(a).click();
  const send=async(u,msg)=>{
    await u.chat.locator('#lk-in').fill(msg);
    await u.chat.locator('[data-a=send]').click();
  };
  await send(a,'今天一起畫畫嗎？');
  await row(b).locator('.cs-badge').waitFor({timeout:4500});
  await a.chat.getByText('已送達',{exact:true}).first().waitFor();
  await image(b,'inbox');
  if(process.argv.includes('--inbox-resume')){
    // The current reader leaves Main without closing the live chat list.
    // Its own list subscription should sleep. Shell notifications remain
    // independent. The visible rows catch up on return.
    await b.p.evaluate(()=>WarmthOS.nav('Widgets.dc.html',{}));
    await b.p.waitForFunction(()=>WarmthOS.current==='Widgets');
    await sleep(500);
    const mainFrame=b.p.frames().find(f=>/\/os\/Main(?:\.dc)?\.html/.test(f.url()));
    assert(mainFrame);
    await mainFrame.waitForFunction(()=>inboxBeats()===0,null,{timeout:3000});
    const listRequests=[];
    b.p.on('request',r=>{
      if(r.frame()===mainFrame && /\/rpc\/warmth_link_(rooms|requests)$/.test(r.url()))listRequests.push('read');
    });
    const message='切回聊天後，記得查看海邊的新照片';
    await send(a,message);
    await a.chat.getByText(message,{exact:true}).first().waitFor();
    await sleep(800);
    assert.equal(listRequests.length,0);
    await b.p.evaluate(()=>WarmthOS.back());
    await row(b).filter({hasText:message}).waitFor({timeout:12000});
    await mainFrame.waitForFunction(()=>inboxBeats()===1,null,{timeout:3500});
    await row(b).locator('.cs-badge').waitFor({timeout:4500});
    for(let i=0;i<2;i++){
      await b.p.evaluate(()=>WarmthOS.nav('Widgets.dc.html',{}));
      await mainFrame.waitForFunction(()=>inboxBeats()===0,null,{timeout:4000});
      await b.p.evaluate(()=>WarmthOS.back());
      await mainFrame.waitForFunction(()=>inboxBeats()===1,null,{timeout:4000});
      await row(b).filter({hasText:message}).waitFor({timeout:8000});
    }
    await row(b).click();
    await b.chat.getByText(message,{exact:true}).first().waitFor();
    await a.chat.getByText('已讀',{exact:true}).first().waitFor();
    console.log('PASS covered inbox, resumed network preview, unread and read receipt');
    return;
  }
  await row(b).click();
  await b.chat.getByText('今天一起畫畫嗎？',{exact:true}).first().waitFor();
  await a.chat.getByText('已讀',{exact:true}).first().waitFor();
  await send(b,'好，來畫海邊的夏天！');
  await a.chat.getByText('好，來畫海邊的夏天！',{exact:true}).first().waitFor({timeout:4500});
  await image(a,'chat');
  await b.chat.getByText('好，來畫海邊的夏天！',{exact:true}).first().press('Enter');
  await b.chat.getByRole('menuitem',{name:'編輯'}).click();
  await b.chat.locator('#lk-edit').fill('好，來畫海邊的夏天。');
  await b.chat.locator('#lksheet [data-f=ok]').click();
  await a.chat.getByText('好，來畫海邊的夏天。',{exact:true}).first().waitFor();
  await a.chat.getByText('已編輯',{exact:true}).first().waitFor();
  await a.chat.getByText('好，來畫海邊的夏天。',{exact:true}).first().press('Enter');
  await a.chat.getByRole('menuitem',{name:'表情回應'}).click();
  await a.chat.locator('.picker').getByText('👍',{exact:true}).click();
  await b.chat.locator('.lk-reactions').getByText('👍 1',{exact:true}).waitFor();
  await b.chat.locator('[data-a=info]').click();
  await b.chat.locator('[data-a=search]').click();
  await b.chat.locator('#lk-q').fill('海邊');
  await b.chat.locator('#lk-sr [data-a=jump]').filter({hasText:'好，來畫海邊的夏天。'}).first().click();
  await b.chat.locator('[data-a=info]').click();
  await b.chat.locator('[data-a=export]').click();
  const file=b.p.waitForEvent('download',{timeout:10000});
  await b.chat.getByText('下載 JSON',{exact:true}).click();
  const contents=await readFile(await (await file).path(),'utf8');
  assert.ok(JSON.parse(contents).some(m=>m.body==='好，來畫海邊的夏天。'));
  await back(b);
  console.log('PASS edit, emoji, search jump and JSON export');
  await back(b);
  await row(b).locator('.cs-badge').waitFor({state:'detached'});
  await sleep(500);
  await row(b).click();
  await b.chat.getByText('好，來畫海邊的夏天。',{exact:true}).first().waitFor();
  const cmd=(u,text)=>u.chat.locator('#lksheet').getByText(text,{exact:true}).first().click();
  const plus=u=>u.chat.locator('[data-p=plus]').click();
  const cell=(u,n)=>u.chat.locator('.lk-board button').nth(n-1);
  await plus(a);await image(a,'tools');
  await a.chat.locator('[data-type=grid]').click();
  await cmd(a,'建立房間並發送邀請');
  await b.chat.locator('[data-a=activity]').click({timeout:4000});
  await cmd(b,'接受邀請並加入');
  await cmd(a,'準備'); await cmd(b,'準備');
  await cmd(a,'轉移房主');
  await cmd(b,'開始活動');
  await cell(a,1).click();
  await cell(b,2).click();
  await cell(a,4).click();
  await image(a,'game');
  assert.equal(await cell(a,2).innerText(),'X');
  console.log('PASS live invite, join, transfer, ready and game moves');
  for (const u of [a,b]) await u.chat.locator('[data-a=sheet-close]').click();
  const initialJoins=a.joins;
  assert.ok(initialJoins>0);
  await a.ctx.setOffline(true);
  await a.p.evaluate(()=>window.disconnectFriends());
  await send(b,'離線時的訊息');
  await sleep(1200);
  await a.ctx.setOffline(false);
  await a.chat.getByText('離線時的訊息',{exact:true}).first().waitFor({timeout:8000});
  await send(a,'連線恢復');
  await b.chat.getByText('連線恢復',{exact:true}).first().waitFor();
  assert.equal(await a.chat.getByText('離線時的訊息',{exact:true}).count(),1);
  for(let t=0;t<60 && a.joins===initialJoins;t++) await sleep(200);
  assert.ok(a.joins>initialJoins,'Socket must rejoin after network loss');
  const recovered=a.pulses;
  await send(b,'恢復連線後的新訊息');
  await a.chat.getByText('恢復連線後的新訊息',{exact:true}).first().waitFor({timeout:4500});
  assert.ok(a.pulses>recovered,'New PostgreSQL event after rejoin');
  console.log('PASS disconnect, catch-up and no duplicate');

  console.log('PASS two-way chat, unread + read and reopened history');
  if (process.argv.includes('--messages-only')) {
    console.log('Text scope only. Media calls, recording and shared playback are excluded.');
    return groups(a,b,back);
  }
  await plus(a);
  await a.chat.locator('[data-a=call-video]').click();
  await chooseRelay(a.chat);
  await cmd(a,'發送通話邀請');
  await b.chat.locator('[data-a=call]').click();
  const answer=b.chat.locator('#lksheet').getByText('接聽',{exact:true});
  for(let retry=0;retry<6 && !await answer.isVisible();retry++){
    await sleep(500);
    if (!await answer.isVisible()) await b.chat.locator('[data-a=call]').click();
  }
  await chooseRelay(b.chat);
  await answer.click();
  for(const u of [a,b]) {
    await u.chat.getByText('已接通',{exact:true}).waitFor();
    const video=u.chat.locator('#lksheet video').first();
    await video.evaluate(v=>v.play());
    await assertRelay(video,'friendPeers');
    assert.ok(await video.evaluate(v=>v.srcObject.getVideoTracks().length===1 && v.srcObject.getAudioTracks().length===1));
  }
  await cmd(a,'掛斷');
  await b.chat.getByText('已接通',{exact:true}).waitFor({state:'detached'});
  console.log('PASS WebRTC A/V (Chromium synthetic devices) and hangup');
  await plus(a);
  await a.chat.locator('[data-a=record]').click();
  await a.chat.getByText('停止錄音',{exact:true}).waitFor();
  await sleep(700);
  await cmd(a,'停止錄音'); await cmd(a,'送出錄音');
  await b.chat.locator('[data-a=asset]').click();
  const sound=b.chat.locator('#lksheet audio');
  await sound.evaluate(x=>x.play());
  await b.chat.locator('[data-a=sheet-close]').click();
  console.log('PASS MediaRecorder, private upload, lazy download and playback');
  await plus(a);
  await a.chat.locator('[data-type=music]').click();
  await cmd(a,'邀請 · 語音訊息');
  await b.chat.locator('[data-a=activity]').filter({hasText:'一起聽歌'}).click();
  await cmd(b,'接受邀請並加入');
  await cmd(a,'準備'); await cmd(b,'準備'); await cmd(a,'開始活動');
  await b.chat.locator('.lk-stage audio').waitFor();
  await cmd(a,'同步暫停');
  await cmd(a,'繼續播放');
  await cmd(a,'結束活動');
  await b.chat.getByText('活動已結束',{exact:true}).first().waitFor();
  for(const u of [a,b]) await u.chat.locator('[data-a=sheet-close]').click();
  console.log('PASS shared audio room, pause, resume and finish');
  await groups(a,b,back);
}

async function groups(a,b,back) {
  await Promise.all([back(a),back(b)]);
  const {room}=await a.rpc('group_create',{p_name:'夏日畫室',p_ids:[b.me.id]});
  const labels=()=>b.main.locator('.wx-ibody .wf-type').allTextContents();
  const filter=f=>b.main.locator('.wf-tabs [data-f="'+f+'"]').click();
  await b.main.locator('.wf-type',{hasText:'真人群'}).first().waitFor();
  await image(b,'groups');
  await filter('ai');assert.deepEqual(await labels(),['AI','AI']);
  await filter('friend');assert.deepEqual(await labels(),['真人']);
  await filter('group');assert.deepEqual((await labels()).sort(),['AI 群','真人群'].sort());
  await a.rpc('guest_set',{p_room:room,p_name:'晴子',p_key:'sun'});
  await b.main.locator('.wf-type',{hasText:'混合群'}).first().waitFor();
  await filter('all');
  await image(b,'mixed');
  await b.main.locator('[data-k="friend:'+room+'"]').click();
  await b.chat.locator('.lk-notice[data-a=scope]').click();
  const permission=b.chat.getByRole('switch',{name:'同意以上範圍'});
  await permission.click();
  await b.chat.locator('#lksheet [role=switch][aria-checked=true]').waitFor();
  const gr={p_room:room};
  const first=await b.rpc('ai',gr);
  assert.equal(first.enabled,false);
  const context=error=>a.rpc('ai',{...gr,p_context:true},error);
  await context(/LINK_FORBIDDEN/);
  const text=(body,client=randomUUID())=>b.rpc('send',{...gr,p_kind:'text',p_body:body,p_client_id:client});
  await text('授權之前');
  await a.rpc('ai',{...gr,p_consent:true,p_expected:first.epoch});
  const client=randomUUID();
  const messages=await Promise.all([text('已同意',client),text('已同意',client)]);
  assert.equal(messages[0].id,messages[1].id);
  const current=await context();
  assert.deepEqual(current.lines.map(x=>x.text),['已同意']);
  // Revoke in the actual chat while the other client cannot receive the change.
  const joins=a.joins;
  await a.ctx.setOffline(true);
  await a.p.evaluate(()=>window.disconnectFriends());
  await permission.click();
  await b.chat.locator('#lksheet [role=switch][aria-checked=false]').waitFor();
  const stopped=await b.rpc('ai',gr);
  assert.equal(stopped.enabled,false);
  assert.notEqual(stopped.epoch,current.epoch);
  await text('撤回之後');
  await a.ctx.setOffline(false);
  for(let i=0;i<60 && a.joins===joins;i++)await sleep(200);
  assert.ok(a.joins>joins,'Must rejoin before checking revoked access');
  await context(/LINK_FORBIDDEN/);
  await a.rpc('send',{...gr,p_kind:'bot',p_body:'舊回合',p_meta:{epoch:current.epoch}},/LINK_FORBIDDEN/);
  await b.rpc('ai',{...gr,p_consent:true,p_expected:current.epoch},/LINK_GONE/);
  await b.rpc('ai',{...gr,p_consent:true,p_expected:stopped.epoch});
  assert.deepEqual((await context()).lines,[]);
  await b.rpc('ai',{...gr,p_consent:false});
  await context(/LINK_FORBIDDEN/);
  console.log('PASS mixed chat consent, concurrent retry, offline revocation, stale turn rejection and fresh cutoff');
  await b.chat.locator('[data-a=sheet-close]').click();
  await back(b);await sleep(500);
  await b.main.locator('[data-k^="aigroup:"]').first().click();
  await b.p.frameLocator('iframe[src*="Group.html"]').first().getByText('海岸寫生',{exact:true}).first().waitFor();
  console.log('PASS unified AI, friend, group and mixed group filters and AI group routing');
}
async function suite(a,b) {
  const d=await account('林澗');
  const A=a.me.id,B=b.me.id;
  const get=(u)=>u.rpc('requests').then(r=>r.incoming[0]);
  const search=()=>a.rpc('search',{p_query:B});
  const msg=(p_room,p_body,p_client_id=randomUUID(),p_meta={})=>({p_room,p_kind:'text',p_body,p_client_id,p_meta});
  assert.deepEqual(await search(),[]);
  await b.rpc('privacy',{p_options:{searchable:true}});
  assert.equal((await search())[0].nickname,b.me.nickname);
  await b.rpc('privacy',{p_options:{requests:false}});
  assert.equal((await a.rpc('request',{p_code:b.me.code})).state,'not_found');
  await b.rpc('privacy',{p_options:{requests:true}});
  await a.rpc('request_id',{p_id:B,p_note:'hello'});
  await b.rpc('respond',{p_id:(await get(b)).id,p_accept:false});
  await a.rpc('request',{p_code:b.me.code});
  const {room:p_room}=await b.rpc('respond',{p_id:(await get(b)).id,p_accept:true});
  const r={p_room};
  await a.rpc('preferences',{p_friend:B,p_options:{messages:false,label:'同學'}});
  await b.rpc('send',msg(p_room,'no'),/LINK_NOT_FRIEND/);
  assert.equal((await a.rpc('friends')).friends[0].label,'同學');
  await a.rpc('preferences',{p_friend:B,p_options:{messages:true}});
  const same=msg(p_room,'first');
  const [m,n]=await Promise.all([a.rpc('send',same),a.rpc('send',same)]);
  assert.equal(m.id,n.id);
  assert.equal((await b.rpc('badge')).unread,1);
  await d.rpc('messages',r,/LINK_FORBIDDEN/);
  await d.rpc('send',same,/LINK_FORBIDDEN/);
  const second=await b.anotherLogin();
  assert.equal((await second.rpc('hello')).id,B);
  assert.equal((await second.rpc('messages',r)).messages.at(-1).id,m.id);
  await second.rpc('delivered',{p_ids:[m.id]});
  assert.equal((await a.rpc('messages',r)).delivered,m.id);
  await second.rpc('read',{...r,p_upto:m.id});
  await b.rpc('read',{...r,p_upto:0});
  assert.equal((await b.rpc('badge')).unread,0);
  assert.equal((await a.rpc('messages',r)).seen,m.id);
  const privatePulses=await fetch(url+'/rest/v1/warmth_friend_pulse?select=pid',{headers:{...headers,Authorization:'Bearer '+second.session.access_token}});
  assert.deepEqual(await privatePulses.json(),[{pid:B}]);
  const anonymous=await fetch(url+'/rest/v1/rpc/warmth_link_rooms',{method:'POST',headers,body:'{}'});
  assert.ok(!anonymous.ok);
  await b.rpc('privacy',{p_options:{presence:'busy'}});
  await b.rpc('status',{...r,p_action:'typing'});
  const status=await a.rpc('status',r);
  assert.equal(status.who,b.me.nickname);
  assert.equal(status.presence,'busy');
  await b.rpc('privacy',{p_options:{presence:'hidden'}});
  assert.equal((await a.rpc('status',r)).who,null);
  console.log('PASS second session, monotonic receipts, RLS, anonymous denial, typing and hidden presence');
  const reply=await b.rpc('send',msg(p_room,'ok',randomUUID(),{reply:m.id}));
  assert.equal(reply.reply,m.id);
  const mark=(u,p_action,p_body,error)=>u.rpc('manage',{p_id:m.id,p_action,p_body},error);
  await mark(b,'edit','no',/LINK_FORBIDDEN/);
  await mark(a,'edit','new');
  await mark(b,'pin');
  await d.rpc('react',{p_id:m.id,p_emoji:'👍'},/LINK_FORBIDDEN/);
  await b.rpc('react',{p_id:m.id,p_emoji:'👍'});
  assert.deepEqual((await mark(a,'get')).reactions,[{emoji:'👍',n:1,mine:false}]);
  assert.deepEqual((await b.rpc('changes',{...r,p_ids:[m.id]}))[m.id].reactions,[{emoji:'👍',n:1,mine:true}]);
  assert.deepEqual(await b.rpc('react',{p_id:m.id,p_emoji:null}),[]);
  await mark(b,'save');
  assert.equal((await b.rpc('saved',r))[0].body,'new');
  assert.deepEqual(await a.rpc('saved',r),[]);
  assert.equal((await a.rpc('ai',r)).pin,m.id);
  await b.rpc('report',{p_user:A,p_id:m.id,p_reason:'其他'});
  await a.rpc('recall',{p_id:m.id});
  assert.deepEqual(await b.rpc('saved',r),[]);
  const asset=await a.rpc('send',{...r,p_kind:'asset',p_meta:{name:'notes.txt',mime:'text/plain',data:'d2FybXRo'}});
  await d.rpc('asset',{p_id:asset.id},/LINK_FORBIDDEN/);
  assert.equal((await b.rpc('asset',{p_id:asset.id})).data,'d2FybXRo');
  const history=await b.rpc('history',{...r,p_filter:'files',p_query:'notes'});
  assert.equal(history[0].filename,'notes.txt');
  assert.ok(!JSON.stringify(history).includes('d2FybXRo'));
  assert.deepEqual(await b.rpc('history',{...r,p_before:asset.id,p_filter:'files'}),[]);
  await d.rpc('history',r,/LINK_FORBIDDEN/);
  await a.rpc('recall',{p_id:asset.id});
  assert.deepEqual(await b.rpc('history',{...r,p_filter:'files'}),[]);
  await b.rpc('asset',{p_id:asset.id},/LINK_FORBIDDEN/);
  console.log('PASS privacy, requests, restrictions, deduplication, reference, edit, pin, save, report and asset access');
  const group=(await a.rpc('group_create',{p_name:'春日',p_ids:[B]})).room;
  const gr={p_room:group};
  await a.rpc('send',msg(group,'private'));
  await a.rpc('send',msg(group,'no',randomUUID(),{reply:reply.id}),/LINK_FORBIDDEN/);
  await a.rpc('guest_set',{...gr,p_name:'葵',p_key:'k'});
  const context=err=>a.rpc('ai',{...gr,p_context:true},err);
  const grant=async u=>u.rpc('ai',{...gr,p_consent:true,p_expected:(await u.rpc('ai',gr)).epoch});
  const previous=await a.rpc('ai',gr);
  await a.rpc('ai',{...gr,p_book:'春天'});
  await b.rpc('ai',{...gr,p_consent:true,p_expected:previous.epoch},/LINK_GONE/);
  await grant(a);
  await context(/LINK_FORBIDDEN/);
  await grant(b);
  assert.deepEqual((await context()).lines,[]);
  await b.rpc('send',msg(group,'after'));
  const scope=await context();
  assert.deepEqual(scope.lines.map(x=>x.text),['after']);
  assert.equal(scope.book,'春天');
  await a.rpc('send',{...gr,p_kind:'bot',p_body:'hello',p_meta:{epoch:scope.epoch}});
  await b.rpc('ai',{...gr,p_consent:false});
  await context(/LINK_FORBIDDEN/);
  await a.rpc('send',{...gr,p_kind:'bot',p_body:'no',p_meta:{epoch:scope.epoch}},/LINK_FORBIDDEN/);
  await grant(b);
  await a.rpc('guest_set',{...gr,p_name:'山',p_key:'next'});
  await context(/LINK_FORBIDDEN/);
  await b.rpc('leave',gr);
  await b.rpc('messages',gr,/LINK_FORBIDDEN/);
  console.log('PASS isolated group, AI opt-in cutoff, withdrawal, guest replacement and leave');
  const invite={...r,p_type:'grid',p_client_id:randomUUID()};
  const card=await a.rpc('create_activity',invite);
  assert.equal(card.id,(await a.rpc('create_activity',invite)).id);
  let state, id=card.meta.activity;
  async function play(u,p_action='get',p_arg,error) {
    const result=await u.rpc('activity',{p_id:id,p_action,p_rev:state?.rev,p_arg},error);
    if (!error) state=result;
  }
  await play(a);await play(d,'get',null,/LINK_FORBIDDEN/);
  await play(b,'join');await play(b,'start',null,/LINK_FORBIDDEN/);
  await play(a,'ready');await play(b,'ready');await play(a,'transfer');await play(b,'start');
  await play(b,'move',{cell:3},/LINK_FORBIDDEN/);
  for(const [u,cell] of [[a,1],[b,4],[a,2],[b,5],[a,3]]) await play(u,'move',{cell});
  await play(b);
  assert.equal(state.winner,A);
  assert.equal(state.phase,'done');
  for (const p_type of ['draw','study']) {
    id=(await a.rpc('create_activity',{...r,p_type,p_client_id:randomUUID()})).meta.activity;
    await play(b); await play(b,'join');await play(a,'ready');await play(b,'ready');await play(a,'start');
    if (p_type==='draw') {
      await play(a,'stroke',[[1,2],[3,4]]);await play(b);
      assert.equal(state.strokes.length,1);
    }
    await play(b,'leave'); assert.equal(state.phase,'done');
  }
  await b.rpc('block',{p_user:A});
  await a.rpc('send',msg(p_room,'no'),/LINK_BLOCKED/);
  await a.rpc('create_activity',invite,/LINK_FORBIDDEN/);
  await play(a,'get',null,/LINK_FORBIDDEN/);
  await b.rpc('unblock',{p_user:A});
  await a.rpc('send',msg(p_room,'no'),/LINK_NOT_FRIEND/);
  console.log('PASS private invitation, readiness, host transfer, valid turns, persisted result, drawing, timer, leave, block and unblock');
}

const a=await account('淺夏'), b=await account('白露');
try { if (process.env.API_ONLY) await suite(a,b); else await run(a,b); }
catch (e) {
  for (const u of [a,b]) {
    await image(u,u===a?'fail-a':'fail-b');
    if (u.p) console.log('joins',u.joins,'pulses',u.pulses,u.p.frames().map(f=>f.url().split('/').pop().split('?')[0]));
  }
  throw e;
} finally { await Promise.all(running.map(b=>b.close())); }
