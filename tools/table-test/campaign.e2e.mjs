// Isolated local Supabase only. No simulated RPCs, auth tokens or Realtime events.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const {webkit,chromium}=createRequire(import.meta.url)('playwright');
const base='http://127.0.0.1:27555';
const url=process.env.LOCAL_SUPABASE_URL;
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
const apikey=process.env.LOCAL_ANON_KEY;
assert.ok(apikey,'Run with a disposable local stack');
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
  return {session,rpc,me:await rpc('hello',{p_nick:nick})};
}
async function open(a,width) {
  const isSafari=process.env.TABLE_WEBKIT==='1'&&width===390;
  const browser=isSafari ? await webkit.launch({}) : await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--allow-loopback-in-peer-connection','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--proxy-server=http://127.0.0.1:2','--proxy-bypass-list=127.0.0.1','--disable-background-networking']});
  console.log(isSafari?'WebKit':'Chromium',browser.version(),width);
  running.push(browser);
  browser.on("disconnected",()=>console.log('mobile browser disconnected',width));
  const ctx=await browser.newContext({isMobile:width<700,hasTouch:true,viewport:{width,height:844},serviceWorkers:'block',locale:'zh-TW'});
  const p=await ctx.newPage();a.errors=0;p.on('pageerror',()=>a.errors++);
  p.on('close',()=>console.log('mobile page closed',width));
  p.on('crash',()=>console.log('mobile page crashed',width));
  p.setDefaultTimeout(24000);
  // Welcome and official notices can arrive after either client is already in Messages.
  const notice=p.locator('#ywn footer [data-n="close"]');
  const welcome=p.locator('.wos-beta .wos-beta-skip');
  await p.addLocatorHandler(notice,()=>notice.tap());
  await p.addLocatorHandler(welcome,()=>welcome.tap());
  a.p=p; a.ctx=ctx; a.pulses=0; a.joins=0;
  p.on('pageerror',e=>{console.error('page error',e.message.slice(0,110));for(const line of String(e.stack||'').split('\n').slice(0,5))console.log('stack',line.replace(/[?].+/,'...').slice(0,120));});
  p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
    if (String(payload).includes('"phx_reply"') && String(payload).includes('warmth-friends') && String(payload).includes('postgres_changes')) a.joins++;
    if (String(payload).includes('"postgres_changes"') && String(payload).includes('"record"') && String(payload).includes('warmth_friend_pulse')) a.pulses++;
  }));
  await ctx.route('**/*',route=>{
    const path=route.request().url();
    return path.startsWith(base+'/') || path.startsWith(url+'/') ? route.continue() : route.abort();
  });
  await p.addInitScript(({url,apikey,session,turnKey})=>{
    if (!location.origin.startsWith('http://127.0.0.1:')) return;
    if(Object.getOwnPropertyDescriptor(window,'YOWEN_AUTH_CONFIG')?.get && window.disconnectFriends) return;
    // Force a real socket close during the disconnect test.
    const sockets=new Set();
    window.WebSocket=class extends WebSocket {
      constructor(...args) { super(...args); sockets.add(this); this.addEventListener('close',()=>sockets.delete(this)); }
    };
    window.disconnectFriends=()=>{for(const ws of sockets) ws.close();};
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{configurable:true,get(){return {provider:'supabase',supabaseUrl:url,supabasePublishableKey:apikey,friendIceServers:turnKey ? [{urls:'turn:127.0.0.1:53778?transport=tcp',credential:turnKey,username:'test'}] : []}},set(){}});
    if (window===window.top) {
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(session));
      localStorage.setItem('warmth.create.auto','off');localStorage.setItem('warmth.beta.welcome.v1','1');localStorage.setItem('warmth.guide.offer.v1','1');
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
    for(const name of ['阿澈','阿鈴']) {
      const result=await post('characters',{name,data:{age:24,persona:'細心的書店店員，說話簡潔。',relation:'不能轉到公眾場合',speech:{callUser:'不能轉到公眾場合'}}});
      if(!result.character) return result.error;
      ids.push(result.character.id);
    }
    const group=await post('conversations',{title:'海岸寫生',members:ids});
    return group.error || true;
  });
  assert.equal(created,true);
  await p.evaluate(()=>WarmthOS.nav('TrpgClub.html',{}));
  const hall=p.frameLocator('iframe[src*="TrpgClub.html"]').first();
  const target=hall.locator('[data-q="online"]').first();
  await target.waitFor({state:'visible'});
  await sleep(650); // wait for the OS opening transition before hit testing
  await target.click();
  const app=a.app=p.frameLocator('iframe[src*="Table.html"]').first();
  a.el=selector=>app.locator(selector);
  a.act=(name,id)=>a.el('[data-act="'+name+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  a.tap=async(name,id)=>{
    await ready(a);
    await a.act(name,id).tap();
    await ready(a);
  };
  a.submit=async()=>{
    await a.el('dialog[open] [type="submit"]').tap();
    await ready(a);
  };
  await a.tap('connect');
  await a.act('new').waitFor();
}
async function ready(a) {
  await a.app.locator('#table[aria-busy="false"]').waitFor({state:'attached'});
}
async function shot(a,name) {
  const layout=await a.el('#table').evaluate(el=>[el.scrollWidth,el.clientWidth,el.getBoundingClientRect().height]);
  assert.ok(layout[0]<=layout[1]+1,'no horizontal overflow '+name+' '+layout);
  if (process.env.FRIEND_SHOTS) await a.p.screenshot({path:join(process.env.FRIEND_SHOTS,name+'.png')});
}
async function eventually(check,label,ms=15000) {
  const start=Date.now();
  while(Date.now()-start<ms){if(await check())return;await sleep(140);}
  throw Error('Timeout: '+label);
}
async function pawn(a,name,ai=false) {
  await a.tap('card');
  await a.el('[name="name"]').fill(name);
  if(ai) await a.el('[name="kind"]').selectOption('ai');
  await a.submit();
  await a.el('.pawn').filter({hasText:name}).first().waitFor();
}
async function consent(a) {
  await a.tap('consent');
  if (await a.act('yes').isVisible()) await a.tap('yes');
}
async function voice(a) {
  const frame=a.tableFrame=a.p.frames().find(f=>f.url().includes('/Table.html'));
  assert.ok(frame);
  await frame.evaluate(()=>{
    window.tablePeers=[];
    window.RTCPeerConnection=class extends RTCPeerConnection {
      constructor(...args) { super(...args);window.tablePeers.push(this); }
    };
  });
  await a.tap('voice');
  await a.tap('enterVoice');
  await a.el('#sheetBody [data-act="mute"]').waitFor();
}
async function stats(a) {
  return a.tableFrame.evaluate(async()=>{
    const pc=window.tablePeers.find(p=>p.connectionState==='connected');
    if(!pc) return false;
    const info=[...(await pc.getStats()).values()];
    return info.some(x=>x.type==='inbound-rtp'&&x.kind==='audio'&&x.packetsReceived>5)&&
      info.some(x=>x.type==='outbound-rtp'&&x.kind==='audio'&&x.packetsSent>5);
  });
}
const all=[];
try {
  const [a,b]=await Promise.all(['司南','小滿'].map(account));
  all.push(a,b);
  await b.rpc('request',{p_code:a.me.code});
  const from=(await a.rpc('requests')).incoming[0];
  await a.rpc('respond',{p_id:from.id,p_accept:true});
  await Promise.all([open(a,1024),open(b,390)]);
  console.log('Connected both authenticated clients from the original hall');
  await shot(b,'lobby');
  await a.tap('new');
  await a.el('[name="title"]').fill('霧中的島');
  await a.submit();
  await a.act('invite').waitFor();
  const game=(await a.rpc('table_lobby')).games[0].game;
  const state=()=>a.rpc('table_state',{p_game:game});
  await a.tap('invite');
  await a.tap('inviteFriend');
  await b.act('join').waitFor();
  await b.tap('join');
  await b.tap('yes');
  await b.act('card').waitFor();
  await a.el('.panel').filter({hasText:/v3\b/}).first().waitFor();
  await a.el('li').filter({hasText:'小滿',hasNotText:'等待回覆'}).first().waitFor();
  assert.equal(await b.act('tab','director').count(),0);
  await b.rpc('table_director',{p_game:game},/LINK_TABLE_ACCESS/);
  await pawn(a,'銀杉');
  await b.el('.pawn').filter({hasText:'銀杉'}).waitFor();
  await pawn(b,'青瓷');
  await pawn(b,'薄荷',true);
  await a.el('.pawn').filter({hasText:'薄荷'}).waitFor();
  await consent(a);
  await b.el('.panel').filter({hasText:/v7\b/}).first().waitFor();
  await consent(b);
  await a.el('.panel').filter({hasText:'全員已授權'}).first().waitFor();
  await shot(b,'party');
  await a.tap('start');
  await b.el('.gridmap').waitFor();
  await a.el('.gridmap').waitFor();
  await shot(b,'table');
  await shot(a,'wide');
  assert.equal(await a.el('.cell').count(),96);
  console.log('Invitation, membership, three cards, two consents and real turn');
  await a.tap('tab','director');
  await a.tap('secrets');
  await a.act('reveal').first().tap();
  await a.tap('yes');
  await b.tap('tab','clues');
  await b.act('choose').waitFor();
  await b.el('.pins').tap({position:{x:103,y:90}});
  await ready(b);
  const board=(await state()).board;
  assert.equal(board.p0.length,2);
  await b.tap('tab','table');
  await a.tap('tab','table');
  await a.el('.event[data-rev="11"]').waitFor();
  await a.el('.cell.reachable').first().tap();
  await a.tap('move');
  await a.el('.event[data-rev="12"]').waitFor();
  assert.equal((await state()).board.moved,true);
  // Deliver the real RPC once and drop just its HTTP acknowledgement.
  // A retry must confirm the first die result, not roll again or spend a turn.
  const changes='**/rest/v1/rpc/warmth_link_table_change';
  let dropped;
  await a.p.route(changes,async route=>{
    const response=await route.fetch();
    if (!response.ok()) return route.fulfill({response});
    dropped=await response.json();
    await route.abort('failed');
  },{times:1});
  await a.tap('check');
  await a.tap('roll','heart');
  await a.el('.event[data-rev="13"]').waitFor();
  const rolled=await state();
  assert.equal(rolled.rev,13);
  assert.equal(dropped.rev,rolled.rev);
  await a.el('#status [data-act=retry]').tap();
  await ready(a);
  assert.deepEqual((await state()).history.at(-1),rolled.history.at(-1));
  console.log('Lost roll acknowledgement recovered without an extra roll');
  await b.act('act').waitFor();
  await b.tap('act');
  await b.el('textarea').fill('我想調查窗邊。');
  await b.submit();
  await a.el('.event').filter({hasText:'我想調查窗邊。'}).first().waitFor();
  await b.tap('pass');
  await b.act('perform').waitFor();
  assert.equal((await state()).turn,3);
  console.log('Public clue, pin, VTT move, server check, PC action, AI turn');
  await b.tap('note');
  await b.el('textarea').fill('這份筆記不公開');
  await b.submit();
  assert.equal((await state()).notebook.body,'');
  await b.tap('note');
  await b.el('textarea').fill('新增一段');
  await b.rpc('table_notebook',{p_game:game,p_known:1,p_text:'另一台裝置'});
  await b.submit();
  await b.act('compare').waitFor();
  assert.equal(await b.el('textarea').inputValue(),'新增一段');
  await b.tap('compare');
  await b.submit();
  assert.equal((await b.rpc('table_state',{p_game:game})).notebook.body,'新增一段');
  console.log('Notebook CAS retained both versions');
  if(process.env.TABLE_WEBKIT!=='1') {
    await voice(a);await voice(b);
    await eventually(async()=>await stats(a)&&await stats(b),'bidirectional live audio',24000);
    await b.el('#sheetBody [data-act="mute"]').tap();
    assert.equal(await b.tableFrame.evaluate(()=>window.tablePeers[0].getSenders()[0].track.enabled),false);
    await b.el('#sheetBody [data-act="leaveVoice"]').tap();
    await b.tap('close');
    await a.el('#sheetBody [data-act="leaveVoice"]').tap();
    await a.tap('close');
    console.log('WebRTC sent and received audio RTP on both peers, mute and leave');
  }
  await b.p.evaluate(()=>window.disconnectFriends());
  await a.tap('tab','director');
  await a.tap('checkpoint');
  await a.el('[name="text"]').fill('第一個夜晚');
  await a.submit();
  await b.tap('tab','log');
  await b.el('button').filter({hasText:'第一個夜晚'}).first().waitFor();
  await b.act('save').first().tap();
  await b.act('exportSave').waitFor();
  await b.tap('archive');
  await b.submit();
  await b.act('files').waitFor();
  const archive=await b.p.evaluate(async()=>{
    const item=(await (await fetch('/api/core/files')).json()).items[0];
    return (await fetch('/api/core/files/'+item.id)).json();
  });
  assert.equal(archive.kind,'table');
  assert.match(archive.body,/第一個夜晚/);
  assert.doesNotMatch(archive.body,/這份筆記|新增一段|另一台裝置|窗邊|青瓷|PRIVATE_SECRET/);
  await b.tap('close');
  assert.ok(a.pulses>0&&b.pulses>0&&a.joins>0&&b.joins>0);
  console.log('Reconnect, latest checkpoint',a.pulses,b.pulses);
  await a.tap('tab','party');
  await a.tap('kick');
  await a.tap('yes');
  await b.act('new').waitFor();
  assert.equal(await b.el('.pawn,.gridmap,.event').count(),0);
  assert.equal((await state()).consent,false);
  for(const u of [a,b])assert.equal(u.errors,0);
  console.log('Revocation purged former member UI and reset model grants');
} catch(err) {
  for(const a of all)if(a.app){
    try {
      if (a.tableFrame) console.log('ICE states',await a.tableFrame.evaluate(()=>window.tablePeers.map(p=>[p.connectionState,p.iceConnectionState,p.iceGatheringState,p.signalingState,p.localDescription?.type,(p.localDescription?.sdp.match(/a=candidate:/g)||[]).length,p.remoteDescription?.type,(p.remoteDescription?.sdp.match(/a=candidate:/g)||[]).length])));
      console.log('Frames',a.p.frames().map(f=>f.url().split('?')[0].split('/').pop()).filter(Boolean).slice(-8));
      if (process.env.FRIEND_SHOTS) await a.p.screenshot({path:join(process.env.FRIEND_SHOTS,'failure-'+all.indexOf(a)+'.png')});
      console.log('Last page',await a.el('#table').evaluate(el=>[el.textContent.slice(-350),el.querySelector('#notice')?.textContent,el.querySelector('#sheetMsg')?.textContent],undefined,{timeout:900}));
      await shot(a,'failed-'+all.indexOf(a));
    } catch {}
  }
  throw err;
} finally {
  await Promise.allSettled(running.map(b=>b.close()));
}
