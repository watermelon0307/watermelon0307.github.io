// Exercise the bundled Supabase client and the real login page. Only the
// network and Capacitor are fixtures. No external accounts or messages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from './browser-fixture.mjs';
const {browser,base,srv}=await localBrowser({width:390,height:844},['--enable-unsafe-swiftshader'],{mobileTouch:true,
  serve(req,res,path) {
    if(path!=='auth/v1/authorize')return false;
    const target=new URL(req.url,base).searchParams.get('redirect_to');
    if(target!==base+'/intro/index.html?next=%2F')res.writeHead(400).end();
    else res.writeHead(302,{location:target+'&code=web-test'}).end();
    return true;
  }
});
const cfg=process.env.CHECK_PACKAGED_IOS==='1'?'ios/App/App/capacitor.config.json':'capacitor.config.json';
const launch=JSON.parse(readFileSync(new URL('../../native/'+cfg,import.meta.url),'utf8')).server.appStartPath;
assert.equal(launch,'/native/launch.html');
const deepLink='io.github.watermelon0307.warmth://auth/callback';
const errors=[];
const user={id:'00000000-0000-4000-8000-000000000077',email:'alex@gmail.com',user_metadata:{nick:'冬日旅人'}};
const jwt=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const session={user,expires_in:3600,token_type:'bearer',refresh_token:'fixture',
  access_token:[jwt({alg:'HS256',typ:'JWT'}),jwt({sub:user.id,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600}),'bG9jYWw'].join('.')};
// No desktop preloading for a signed-out user. Neither the incoming URL
// nor a legacy/invalid storage value may send the WebView off this origin.
async function launchRoutes() {
  for(const [stored,home] of [[null,false],['{',false],['blocked',false],
    ['{"user":{}}',false],[JSON.stringify(session),true],[JSON.stringify({currentSession:session}),true]]) {
    const ctx=await browser.newContext({serviceWorkers:'block'});
    const p=await ctx.newPage(), paths=[];
    try{
      p.setDefaultTimeout(8000);
      await p.addInitScript(({launch,stored})=>{
        if(location.pathname!==launch)return;
        if(stored==='blocked')Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}});
        else if(stored)localStorage.setItem('yowen_supabase_auth_v1',stored);
      },{launch,stored});
      await p.route('**/*',r=>{
        const u=new URL(r.request().url());
        paths.push(u.origin===base?u.pathname:'offsite');
        if(u.origin!==base)return r.abort();
        if(u.pathname===launch)return r.continue();
        return r.fulfill({contentType:'text/html',body:'<!doctype html><p>fixture</p>'});
      });
      const dest=home?'/index.html':'/intro/index.html?next=%2F';
      await p.goto(base+launch+'?next=https://example.invalid/#other',{waitUntil:'commit'});
      await p.waitForURL(base+dest);
      assert.deepEqual(paths.filter(x=>x!=='/favicon.ico'),[launch,dest.split('?')[0]]);
      assert.equal(await p.evaluate(()=>localStorage.getItem('yowen_supabase_auth_v1')),stored==='blocked'?null:stored);
    }finally{await ctx.close()}
  }
  console.log('✓ Native startup handles signed-out, saved and legacy sessions, blocked storage and invalid local records');
}
async function open(platform,external,shell=false) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-TW',
    reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await ctx.newPage();
  const trace={otp:[],token:[],redirect:null,link:null,allowLink:false};
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(11000);
  await p.addInitScript(({base,platform})=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base,supabasePublishableKey:'fixture-only',provider:'supabase',googleOAuthEnabled:true,appleOAuthEnabled:true};
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:2,intro:'short',quality:'low',reduce:true,theme:'abyss',sound:false}));
    for(const k of ['warmth.intro.v2','warmth.intro.v3','warmth.intro.seen'])localStorage.setItem(k,'1');
    if(platform==='web')return;
    const events=new Map();
    const addListener=async(name,fn)=>{events.set(name,fn);return {remove:async()=>events.delete(name)}};
    window.mock={events,opened:'',closed:0};
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>platform,Plugins:{
      App:{addListener,getLaunchUrl:async()=>({url:sessionStorage.getItem('mock-launch')})},
      Browser:{addListener,open:async({url})=>{mock.opened=url},close:async()=>{mock.closed++}}
    }};
  },{base,platform});
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin!==base)return r.abort();
    if(u.pathname==='/auth/v1/settings'){
      assert.equal(req.headers().authorization,undefined);
      return r.fulfill({json:{external}});
    }
    if(u.pathname==='/auth/v1/otp'){trace.otp.push(req.postDataJSON().email);return r.fulfill({json:{}});}
    if(u.pathname==='/auth/v1/user/identities/authorize'){
      trace.link={url:u,authenticated:req.headers().authorization==='Bearer '+session.access_token};
      if(!trace.allowLink)return r.fulfill({status:422,headers:{'x-supabase-api-version':'2024-01-01'},
        json:{code:'manual_linking_disabled',error_code:'manual_linking_disabled',msg:'Linking is disabled'}});
      return r.fulfill({json:{url:'https://accounts.google.com/o/oauth2/v2/auth?fixture=link'}});
    }
    if(u.pathname==='/auth/v1/authorize'){
      trace.redirect=u;
      return r.continue();
    }
    if(u.pathname==='/auth/v1/token'){
      const b=req.postDataJSON();
      trace.token.push([b.auth_code,!!b.code_verifier]);
      return r.fulfill({json:session});
    }
    if(u.pathname==='/auth/v1/user')return r.fulfill({json:user});
    return r.continue();
  });
  // Exercise both the native launch document and a direct shell reload.
  // A directory URL would route back to the shell under Capacitor.
  const gate=base+'/intro/index.html?next=%2F';
  if(platform==='web')await p.goto(gate,{waitUntil:'domcontentloaded'});
  else {
    const main=[];
    p.on('request',r=>{if(['/index.html','/index.app.js'].includes(new URL(r.url()).pathname))main.push(r.url());});
    await p.goto(base+(shell?'/index.html':launch),{waitUntil:'commit'});
    await p.waitForURL(gate,{waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(new URL(p.url()).searchParams.get('next'),'/');
    if(!shell)assert.equal(main.length,0,'signed-out startup should not fetch the desktop');
  }
  await p.locator('#app[data-state="auth"] #emailInput').waitFor();
  await p.waitForFunction(()=>!!window.WARMTH_INTRO?.provider && !!window.__warmthAuthUI);
  await p.evaluate(()=>WARMTH_INTRO.provider.socialLogins());
  const social=p.locator('[data-provider=google]');
  const agree=async()=>{await p.locator('#agreeRow .box').click(); assert.ok(await p.locator('#agree').isChecked());};
  return {ctx,p,trace,social,agree};
}
async function capture(p,name){
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.png',scale:'css'});
}
async function directEntry(){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    locale:'zh-TW',reducedMotion:'no-preference',serviceWorkers:'block'});
  try{
    const p=await ctx.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(25000);
    await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await p.addInitScript(()=>{
      window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{}};
    });
    await p.goto(base+launch,{waitUntil:'commit'});
    await p.waitForURL(base+'/intro/index.html?next=%2F');
    await p.waitForFunction(()=>document.querySelector('#app[data-state="gate"] #gateSound:not(.wait)'));
    const key='warmth.intro.settings';
    const prefs=()=>p.evaluate(k=>{
      const {intro,sound,reduce}=JSON.parse(localStorage.getItem(k));
      return [intro,sound,reduce];
    },key);
    const before=await prefs();
    for(const [width,height] of [[320,568],[568,320],[844,390],[820,1024],[390,844]]){
      await p.setViewportSize({width,height});
      await p.waitForFunction(h=>innerHeight===h && ['gateSound','gateQuiet','gateDirect'].every(id=>{
        const el=document.getElementById(id),r=el.getBoundingClientRect();
        return r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&
          el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),height);
      if(width===390||width===568)await capture(p,'start-'+width);
    }
    await p.locator('#gateDirect').tap();
    await p.locator('#app[data-state="auth"] #emailInput').waitFor();
    assert.deepEqual(await prefs(),before);
    assert.equal(await p.evaluate(()=>localStorage.getItem('yowen_supabase_auth_v1')),null);
    assert.equal(await p.locator('#agree').isChecked(),false);
    await p.locator('#emailInput').tap();
    await p.waitForFunction(()=>document.activeElement===document.getElementById('emailInput'));
    console.log('✓ Cold start offers the normal, quiet and direct paths on 5 sizes. Direct entry still requires login.');
  }finally{await ctx.close()}
}
async function run(){
  await launchRoutes();
  await directEntry();
  const fallback=await open('ios',{email:true,google:true,apple:false});
  const {p}=fallback;
  assert.equal(await fallback.social.isVisible(),false);
  await p.locator('#emailInput').fill('alex');
  await p.locator('#gmailSuffix').click();
  assert.equal(await p.locator('#emailInput').inputValue(),'alex@gmail.com');
  assert.deepEqual(fallback.trace.otp,[]);
  await fallback.agree();
  await p.locator('#sendCode').click();
  await p.locator('#pane-code.on').waitFor();
  assert.deepEqual(fallback.trace.otp,[user.email]);
  await fallback.ctx.close();
  console.log('✓ Gmail completion + consent + email code when iOS providers are unavailable');
  const a=await open('ios',{email:true,google:true,apple:true});
  await a.social.click();
  assert.match(await a.p.locator('#socialError').textContent(),/同意/);
  assert.equal(await a.p.evaluate(()=>mock.opened),'');
  await a.agree();
  await a.social.click();
  await a.p.waitForFunction(()=>mock.opened);
  const u=new URL(await a.p.evaluate(()=>mock.opened));
  assert.equal(u.searchParams.get('redirect_to'),deepLink);
  assert.equal(u.searchParams.get('provider'),'google');
  assert.ok(u.searchParams.get('code_challenge'));
  await a.p.evaluate(()=>mock.events.get('browserFinished')());
  await a.p.waitForFunction(()=>mock.events.size===0 && mock.closed===1);
  assert.equal(await a.p.evaluate(()=>localStorage.getItem('yowen_oauth_return_v1')),null);
  assert.equal(a.trace.token.length,0);
  await a.p.evaluate(()=>{mock.opened=''});
  await a.social.click();
  await a.p.waitForFunction(()=>mock.opened);
  await a.p.evaluate(url=>{
    const deliver=mock.events.get('appUrlOpen');
    deliver({url:'https://example.invalid/auth/callback?code=wrong'});
    deliver({url:url+'/other?code=wrong'});
    deliver({url:url+'?code=ios-test'});
    deliver({url:url+'?code=duplicate'});
  },deepLink);
  await a.p.waitForFunction(()=>mock.events.size===0 && mock.closed===2);
  assert.deepEqual(a.trace.token,[['ios-test',true]]);
  assert.equal(await a.p.evaluate(()=>WARMTH_INTRO.provider.storedSession()?.user?.id),user.id);
  await a.ctx.close();
  console.log('✓ iOS PKCE, callbacks, cancellation, duplicate event and listener cleanup');
  const apple=await open('ios',{email:true,apple:true,google:false},true);
  await apple.agree();
  const signInWithApple=apple.p.locator('[data-provider=apple]');
  assert.ok(!await apple.social.isVisible());
  await signInWithApple.click();
  await apple.p.waitForFunction(()=>mock.opened);
  const appleURL=new URL(await apple.p.evaluate(()=>mock.opened));
  assert.equal(appleURL.searchParams.get('provider'),'apple');
  assert.equal(appleURL.searchParams.get('redirect_to'),deepLink);
  assert.ok(appleURL.searchParams.get('code_challenge'));
  await apple.p.evaluate(url=>mock.events.get('appUrlOpen')({url:url+'?error=access_denied&error_description=private-fixture'}),deepLink);
  await apple.p.waitForFunction(()=>!mock.events.size&&mock.closed===1);
  assert.deepEqual(apple.trace.token,[]);
  assert.match(await apple.p.locator('#socialError').textContent(),/取消/);
  assert.ok(!await apple.p.locator('body').evaluate(el=>el.innerText.includes('private-fixture')));
  await apple.p.evaluate(()=>{mock.opened=''});
  await signInWithApple.click();
  await apple.p.waitForFunction(()=>mock.opened);
  await apple.p.evaluate(url=>mock.events.get('appUrlOpen')({url:url+'?code=apple-test'}),deepLink);
  await apple.p.waitForFunction(()=>!mock.events.size&&mock.closed===2);
  assert.deepEqual(apple.trace.token,[['apple-test',true]]);
  await apple.ctx.close();
  console.log('✓ iOS Apple sign-in, denial, private error redaction and retry');
  const link=await open('ios',{email:true,google:true,apple:true});
  await link.p.evaluate(s=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({...s,expires_at:Date.now()/1000+3600})),session);
  const failure=await link.p.evaluate(()=>WARMTH_INTRO.provider.linkGoogle().catch(e=>e.kind));
  assert.equal(failure,'off');
  assert.equal(link.trace.link?.authenticated,true);
  assert.equal(link.trace.link.url.searchParams.get('redirect_to'),deepLink);
  assert.ok(link.trace.link.url.searchParams.get('code_challenge'));
  assert.equal(await link.p.evaluate(()=>mock.opened),'');
  link.trace.allowLink=true;
  await link.p.evaluate(()=>{mock.linking=WARMTH_INTRO.provider.linkGoogle().then(x=>x.account.id,e=>e.kind)});
  await link.p.waitForFunction(()=>mock.opened);
  assert.equal(new URL(await link.p.evaluate(()=>mock.opened)).origin,'https://accounts.google.com');
  // This fixture invokes the account API directly on the signed-out gate.
  // Its cross-tab SIGNED_IN listener can legitimately navigate immediately.
  // Check both IDs in the same callback, then verify persistence independently.
  const verified=await link.p.evaluate(async url=>{
    mock.events.get('appUrlOpen')({url:url+'?code=google-link'});
    const id=await mock.linking;
    return [id,WARMTH_INTRO.provider.storedSession()?.user?.id];
  },deepLink);
  assert.deepEqual(verified,[user.id,user.id]);
  assert.deepEqual(link.trace.token,[['google-link',true]]);
  const peer=await link.ctx.newPage();
  const check=base+'/test-session';
  await peer.route(check,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Session</title>'}));
  await peer.goto(check);
  assert.equal(await peer.evaluate(()=>JSON.parse(localStorage.getItem('yowen_supabase_auth_v1'))?.user?.id),user.id);
  await link.ctx.close();
  console.log('✓ Existing account links Google without changing the user ID. Disabled linking preserves the account.');
  const b=await open('android',{email:true,google:true});
  await b.agree();
  await b.social.click();
  await b.p.waitForFunction(()=>mock.opened);
  await b.p.evaluate(url=>sessionStorage.setItem('mock-launch',url+'?code=cold'),deepLink);
  await b.p.goto(base+launch,{waitUntil:'commit'});
  await b.p.waitForURL(base+'/intro/index.html?next=%2F',{waitUntil:'domcontentloaded'});
  await b.p.waitForFunction(()=>!!localStorage.getItem('yowen_supabase_auth_v1') && !localStorage.getItem('yowen_oauth_return_v1'));
  assert.deepEqual(b.trace.token,[['cold',true]]);
  await b.ctx.close();
  console.log('✓ Android cold start restores pending authentication');
  const web=await open('web',{email:true,google:true,apple:true});
  for(const [width,height] of [[320,568],[568,320],[820,1024],[1280,768],[390,844]]){
    await web.p.setViewportSize({width,height});
    await web.p.locator('#authCard').evaluate(el=>{el.scrollTop=0;return new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))});
    assert.ok(await web.p.locator('#authCard').evaluate(el=>el.scrollWidth<=el.clientWidth+2),'no horizontal scroll at '+width);
    await capture(web.p,'auth-'+width);
    await web.social.scrollIntoViewIfNeeded();
    await web.social.click({trial:true});
    await web.p.locator('#agreeRow .box').click({trial:true});
  }
  await web.agree();
  await web.social.click();
  await web.p.waitForFunction(()=>!!localStorage.getItem('yowen_supabase_auth_v1'));
  assert.equal(web.trace.redirect.searchParams.get('provider'),'google');
  assert.equal(web.trace.redirect.searchParams.get('redirect_to'),base+'/intro/index.html?next=%2F');
  assert.deepEqual(web.trace.token,[['web-test',true]]);
  await web.ctx.close();
  assert.deepEqual(errors,[]);
  console.log('✓ Web Google redirect, consent, same account, 5 touch viewport sizes');
}
try{await run()}catch(e){
  for(const page of browser.contexts().flatMap(c=>c.pages()))if(page.url().startsWith(base)){
    await capture(page,'auth-failure').catch(()=>{});
    console.log(await page.evaluate(()=>[document.querySelector('#app')?.dataset.state,document.querySelector('#socialError')?.textContent,
      document.querySelector('#emailError')?.textContent,!!window.__warmthAuthUI,!!window.mock?.opened]).catch(()=>[]));
  }
  console.log('Page errors',errors);throw e;
}finally{await browser.close();srv.close()}
