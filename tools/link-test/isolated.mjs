// Isolated local Supabase only. No simulated RPCs, auth tokens or Realtime events.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
const {webkit,chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.LOCAL_WEB_URL||'http://127.0.0.1:27555';
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const url=process.env.LOCAL_SUPABASE_URL;
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
const apikey=process.env.LOCAL_ANON_KEY;
assert.ok(apikey,'Run with a disposable local stack');
const headers={apikey,'Content-Type':'application/json'};
const running=[];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function account(nick,{allowSecondSession=false}={}) {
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
  const me=await rpc('hello',{p_nick:nick});
  if(!allowSecondSession)return {session,rpc,me};
  async function signInAgain(){
    const response=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',headers,
      redirect:'error',body:JSON.stringify(credentials)});
    assert.ok(response.ok,'Second loopback login failed');
    const other=await response.json();
    assert.ok(other.access_token&&other.access_token!==session.access_token);
    assert.equal(other.user.id,session.user.id);
    return {session:other,me};
  }
  return {session,rpc,me,signInAgain};
}
async function openPeer(a,width,{opaqueFrame=false,offlineShell=false,exactViewport=false}={}) {
  const isSafari=process.env.TABLE_WEBKIT==='1'&&(width===390||exactViewport);
  if(offlineShell)assert(opaqueFrame&&!isSafari,'Use a loopback-only Chromium for service worker scenarios');
  const browser=isSafari ? await webkit.launch({}) : await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--allow-loopback-in-peer-connection','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--proxy-server=http://127.0.0.1:2','--proxy-bypass-list=127.0.0.1','--disable-background-networking']});
  console.log(isSafari?'WebKit':'Chromium',browser.version(),width);
  running.push(browser);
  browser.on("disconnected",()=>console.log('mobile browser disconnected',width));
  const ctx=await browser.newContext({isMobile:width<700,hasTouch:true,viewport:{width,height:844},serviceWorkers:opaqueFrame?'allow':'block',locale:'zh-TW'});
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
    // The Playwright blocker reads navigator.serviceWorker in opaque child
    // frames. Deny script delivery here instead, before any worker can run.
    if(opaqueFrame&&!offlineShell&&path.startsWith(base+'/')&&new URL(path).pathname==='/sw.js')
      return route.fulfill({status:404,body:''});
    // WebKit can route same-origin Blob URLs through the request filter.
    // Permit only this local page's memory-backed objects, never external hosts.
    return path.startsWith(base+'/') || path.startsWith(url+'/') || path.startsWith('blob:'+base+'/')
      ? route.continue() : route.abort();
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
      // 已經回答過「要不要開雲端備份」。沒有這行，邀請卡會在幾秒後蓋住輸入框，後面全部點不到。
      localStorage.setItem('warmth.cloud.asked',session.user.id);
      localStorage.setItem('warmth.create.auto','off');localStorage.setItem('warmth.beta.welcome.v1','1');localStorage.setItem('warmth.guide.offer.v1','1');
      localStorage.setItem('warmth.intro.v2','1');
      localStorage.setItem('warmth.intro.seen','1');
      sessionStorage.setItem('warmth.intro.session','1');
    }
  },{url,apikey,session:a.session,turnKey:process.env.LOCAL_TURN_KEY});
  await p.goto(base+'/index.html?from=intro');
  await p.waitForFunction(()=>window.WarmthOS && window.__yuwenLocal && window.YowenID?.session()?.id,null,{timeout:45000});
  await p.waitForSelector('iframe[src*="Home.dc.html"]');
  return p;
}
export {openPeer,running,sleep,account};
