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
async function open(platform,external,{shell=false,account=false,nameCard=false,motion=false}={}) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'zh-TW',
    reducedMotion:motion?'no-preference':'reduce',serviceWorkers:'block'});
  const p=await ctx.newPage();
  const trace={otp:[],verified:[],token:[],prefetch:[],redirect:null,link:null,allowLink:false};
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(11000);
  if(nameCard)await p.addInitScript(()=>{
    if(location.pathname==='/intro/index.html'&&!localStorage.getItem('yowen_supabase_auth_v1'))
      localStorage.setItem('warmth.profile',JSON.stringify({name:'上一位使用者',preset:'butterfly'}));
  });
  await p.addInitScript(({base,platform,motion})=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base,supabasePublishableKey:'fixture-only',provider:'supabase',googleOAuthEnabled:true,appleOAuthEnabled:true};
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:2,intro:'short',quality:'low',reduce:!motion,theme:'abyss',sound:false}));
    for(const k of ['warmth.intro.v2','warmth.intro.v3','warmth.intro.seen'])localStorage.setItem(k,'1');
    if(platform==='web')return;
    // A new account has no saves or other linked services. Resolve those
    // background reads in the desktop itself. A WebView reload would
    // otherwise abort outstanding Playwright requests to unrelated APIs.
    // Supabase Auth always goes through the bundled SDK and HTTP below.
    if(location.pathname==='/' || location.pathname==='/index.html'){
      const fetch=window.fetch.bind(window);
      window.fetch=async(input,init)=>{
        const u=new URL(input?.url||input,location.href);
        if(u.origin===base){
          if(/^\/rest\/v1\/rpc\/warmth_(save_list|save_history_list|idn_list)$/.test(u.pathname))
            return Response.json([]);
          if(u.pathname.startsWith('/functions/v1/'))return Response.json({}, {status:404});
        }
        return fetch(input,init);
      };
    }
    const events=new Map();
    const addListener=async(name,fn)=>{events.set(name,fn);return {remove:async()=>events.delete(name)}};
    window.mock={events,opened:'',closed:0};
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>platform,Plugins:{
      App:{addListener,getLaunchUrl:async()=>({url:sessionStorage.getItem('mock-launch')})},
      Browser:{addListener,open:async({url})=>{mock.opened=url},close:async()=>{mock.closed++}}
    }};
  },{base,platform,motion});
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin!==base)return r.abort();
    if(req.resourceType()==='fetch' && p.url().startsWith(base+'/intro/') &&
        ['/','/warmth-os.css','/warmth-os.js','/os/Abyss.html'].includes(u.pathname)){
      trace.prefetch.push(u.pathname);
    }
    // Capacitor resolves the root after the intro to the packaged desktop.
    if(u.pathname==='/')return r.continue({url:base+'/index.html'});
    if(u.pathname==='/auth/v1/settings'){
      assert.equal(req.headers().authorization,undefined);
      return r.fulfill({json:{external}});
    }
    if(u.pathname==='/auth/v1/otp'){trace.otp.push(req.postDataJSON().email);return r.fulfill({json:{}});}
    if(u.pathname==='/auth/v1/verify'){
      const {type,email,token}=req.postDataJSON();
      trace.verified.push([type,email,token]);
      if(token==='000000')return r.fulfill({status:403,headers:{'x-supabase-api-version':'2024-01-01'},
        json:{code:'otp_expired',error_code:'otp_expired',msg:'Token has expired or is invalid'}});
      if(trace.holdVerification)await trace.holdVerification;
      if(nameCard)return r.fulfill({json:{...session,user:{...user,user_metadata:{},created_at:new Date().toISOString()}}});
      return r.fulfill({json:session});
    }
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
    if(u.pathname==='/auth/v1/user'){
      if(nameCard){
        if(req.method()==='PUT'){
          (trace.nickWrites ||= []).push(req.postDataJSON().data.nick);
          if(trace.holdName)await trace.holdName;
          if(trace.rejectName)return r.fulfill({status:503,json:{msg:'temporarily unavailable'}});
          trace.updatedNick=req.postDataJSON().data.nick;
        }
        return r.fulfill({json:{...user,user_metadata:{nick:trace.updatedNick||''}}});
      }
      const linked=account&&trace.token.some(([code,pkce])=>code==='google-link'&&pkce);
      return r.fulfill({json:linked?{...user,identities:[{provider:'google'}]}:user});
    }
    return r.continue();
  });
  if(account){
    // Linking is initiated from the signed-in account page. The intro
    // would redirect the WebView as soon as it detected a valid session.
    const home=base+'/test-session';
    await ctx.route(home,r=>r.fulfill({contentType:'text/html',body:
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0">'}));
    await p.goto(home);
    await p.addScriptTag({url:base+'/yowen-supabase.js'});
    await p.evaluate(s=>{
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({...s,expires_at:Date.now()/1000+3600}));
      const provider=YowenSupabaseAuth.create(YOWEN_AUTH_CONFIG);
      window.YowenID={provider:()=>provider,mode:'supabase',status:()=>({signedIn:true})};
      const frame=document.createElement('iframe');
      frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0';
      frame.src='/os/Account.dc.html';
      document.body.append(frame);
    },session);
    return {ctx,p,trace,home,settings:p.frameLocator('iframe').first()};
  }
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
  if(motion){
    await p.waitForFunction(()=>['gate','auth'].includes(document.querySelector('#app')?.dataset.state));
    if(await p.locator('#app').getAttribute('data-state')==='gate')
      await p.locator('#gateDirect').tap({timeout:25000});
  }
  await p.locator('#app[data-state="auth"] #emailInput').waitFor();
  await p.waitForFunction(()=>!!window.WARMTH_INTRO?.provider && !!window.__warmthAuthUI);
  await p.evaluate(()=>WARMTH_INTRO.provider.socialLogins());
  const social=p.locator('[data-provider=google]');
  const agree=async()=>{await p.locator('#agreeRow .box').click(); assert.ok(await p.locator('#agree').isChecked());};
  return {ctx,p,trace,social,agree};
}
// A successful token exchange alone doesn't prove the local database was
// unlocked under the right account or that the next launch will find it.
async function checkSession({p,trace}){
  async function home(){
    await p.waitForURL(u=>u.origin===base && ['/', '/index.html'].includes(u.pathname),
      {waitUntil:'load',timeout:30000});
    await p.waitForFunction(()=>window.WarmthOS?.homeReady && window.YowenID?.status().signedIn &&
      window.__yuwenLocal?.ok,null,{timeout:60000});
    assert.ok(await p.evaluate(async token=>await YowenID.accessToken()===token,session.access_token));
    const ids=await p.evaluate(()=>[window.YWIdn?.account,YowenID.session()?.id,
      JSON.parse(localStorage.getItem('yowen_supabase_auth_v1'))?.user?.id,
      JSON.parse(localStorage.getItem('yowen_session'))?.id]);
    assert.deepEqual(ids,Array(4).fill(user.id));
  }
  await home();
  assert.deepEqual(trace.prefetch,[],'native login should not prefetch the desktop from the bundle');
  const paths=[];
  const navigation=r=>{
    if(r.isNavigationRequest() && r.frame()===p.mainFrame())paths.push(new URL(r.url()).pathname);
  };
  p.on('request',navigation);
  try{
    await p.goto(base+launch,{waitUntil:'commit'});
    await home();
    assert.deepEqual(paths,[launch,'/index.html']);
  }finally{p.off('request',navigation)}
}
async function capture(p,name){
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.png',scale:'css'});
}
async function loginFields(p){
  const email=p.locator('#emailInput'), suffix=p.locator('#gmailSuffix');
  const eye=p.locator('[data-eye=pwInput]'), pass=p.locator('#pwInput');
  const hit=async locator=>{
    await locator.tap({trial:true});
    const r=await locator.boundingBox();
    assert.ok(r && r.height>=44 && r.width>=44,String(locator));
  };
  await p.setViewportSize({width:320,height:568});
  await hit(suffix);
  await suffix.tap();
  assert.equal(await email.inputValue(),'');
  assert.ok(await email.evaluate(el=>document.activeElement===el));
  await email.fill('alex');
  const suggestion=p.locator('#emailSuggest .sg').filter({hasText:'@gmail.com'});
  await hit(suggestion);
  await capture(p,'email-suggestions');
  await suggestion.tap();
  assert.equal(await email.inputValue(),'alex@gmail.com');
  assert.equal(await suffix.isVisible(),false);
  assert.equal(await p.locator('#emailSuggest .sg').count(),0);
  await p.locator('#authMethod [data-am=pass]').tap();
  await p.locator('#pane-pass.on').waitFor();
  assert.equal(await p.locator('#pwEmail').inputValue(),'alex@gmail.com');
  await hit(eye);
  await pass.fill('local-test-only');
  await eye.tap();
  assert.equal(await pass.getAttribute('type'),'text');
  await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  assert.equal(await pass.getAttribute('type'),'password');
  await eye.tap();
  assert.equal(await pass.getAttribute('type'),'text');
  await p.setViewportSize({width:568,height:320});
  await hit(p.locator('#forgotLink'));
  await p.locator('#forgotLink').tap();
  await p.locator('#pane-forgot.on').waitFor();
  assert.equal(await pass.getAttribute('type'),'password');
  assert.equal(await eye.getAttribute('aria-pressed'),'false');
  assert.equal(await p.locator('#fgEmail').inputValue(),'alex@gmail.com');
  const back=p.locator('#pane-forgot [data-back-pass]');
  await hit(back);
  await back.tap();
  await p.locator('#pane-pass.on').waitFor();
  await pass.fill('');
  await p.locator('#authMethod [data-am=code]').tap();
  await p.locator('#pane-email.on').waitFor();
  await p.setViewportSize({width:390,height:844});
  await email.fill('');
  assert.equal(await suffix.isVisible(),true);
  assert.equal(await p.locator('#agree').isChecked(),false);
  console.log('✓ Gmail suggestions, password visibility and recovery controls on a small phone in both orientations');
}
async function directEntry(){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
    locale:'zh-TW',reducedMotion:'no-preference',serviceWorkers:'block'});
  try{
    const p=await ctx.newPage();
    const music=[];
    p.on('request',r=>{if(new URL(r.url()).pathname.endsWith('.mp3'))music.push(r.url())});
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
      await p.waitForFunction(h=>innerHeight===h && ['#gateSound','#gateQuiet','#gateDirect','#gate [data-l=zh-Hans]','#gate [data-l=zh-Hant]'].every(selector=>{
        const el=document.querySelector(selector);
        if(!el)return false;
        const r=el.getBoundingClientRect();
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
    assert.deepEqual(music,[],'Skipping the intro should not read a soundtrack');
    console.log('✓ Cold start offers the normal, quiet and direct paths on 5 sizes. Direct entry still requires login.');
  }finally{await ctx.close()}
}
// Observe the real media element. A missing soundtrack must not block login.
// Check the play call as well as the requests, since the codec is optional
// on some headless WebKit runners and byte ranges vary between browsers.
async function openingAudio(){
  for(const quiet of [true,false]){
    const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,
      locale:'zh-TW',reducedMotion:'no-preference',serviceWorkers:'block'});
    try{
      const p=await ctx.newPage(), music=[];
      p.setDefaultTimeout(25000);
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>{
        const url=new URL(r.request().url());
        if(url.origin!==base)return r.abort();
        if(url.pathname.endsWith('.mp3')){
          music.push(url.pathname);
          return r.fulfill({status:404,body:''});
        }
        return r.continue();
      });
      await p.addInitScript(()=>{
        window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{}};
        window.playedTracks=[];
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function(){
          if(this instanceof HTMLAudioElement && this.src)window.playedTracks.push(new URL(this.src).pathname);
          return play.call(this);
        };
      });
      await p.goto(base+launch,{waitUntil:'commit'});
      await p.locator('#app[data-state="gate"] #gateSound:not(.wait)').waitFor();
      assert.deepEqual(music,[]);
      if(quiet){
        await p.locator('#gateQuiet').tap();
        await p.locator('#app[data-state="intro"]').waitFor();
        assert.equal(await p.locator('#soundBtn').getAttribute('aria-pressed'),'false');
        assert.deepEqual(await p.evaluate(()=>window.playedTracks),[]);
        assert.deepEqual(music,[]);
        await p.locator('#soundBtn').tap();
      }else{
        await p.locator('#gateSound').tap();
      }
      await p.waitForFunction(()=>window.playedTracks?.length);
      const tracks=await p.evaluate(()=>window.playedTracks);
      assert.equal(tracks.length,1);
      assert.match(tracks[0],/^\/os\/abyss-(?:music|vapor|christmas|valentine|gothic)\.mp3$/);
      assert.equal(await p.locator('#soundBtn').getAttribute('aria-pressed'),'true');
      await p.locator('#skipBtn').tap();
      await p.locator('#app[data-state="auth"] #emailInput').waitFor();
      assert.equal(await p.locator('#agree').isChecked(),false);
      assert(music.every(url=>url===tracks[0]));
    }finally{await ctx.close()}
  }
  console.log('✓ 靜音與跳過開場不讀取配樂，開啟聲音才播放，音檔失效仍可登入');
}
async function sharedDevice(){
  for(const {motion,stale,skip} of [{motion:true},{motion:false,stale:true},{motion:false,skip:true}]){
    const {p,agree,ctx,trace}=await open('ios',{email:true},{nameCard:true,motion});
    try {
      assert.equal(await p.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),!motion);
      assert.equal(await p.locator('#pane-code').evaluate(el=>getComputedStyle(el).filter),'none');
      await p.locator('#emailInput').fill(user.email);
      await agree();
      await p.locator('#sendCode').tap();
      await p.locator('#pane-code.on').waitFor();
      await p.locator('#otpInput').fill('123456');
      const name=p.locator('#app[data-state="login"] #nameInput');
      await name.waitFor();
      assert.equal(await p.locator('#authCard').evaluate(el=>getComputedStyle(el).filter),'none');
      assert.equal(await name.inputValue(),'');
      assert.equal(await p.locator('#presets [aria-checked=true]').getAttribute('data-id'),'moon');
      await name.fill('新使用者');
      await p.locator('#presets [data-id=lily]').tap();
      if(stale){
        const denied=await p.evaluate(async()=>{
          try {await WARMTH_INTRO.provider.updateProfile({nick:'舊表單',ownerId:'other-user'})}
          catch(e){return e.kind}
          return '';
        });
        assert.equal(denied,'session');
        // A sign-out in another tab can precede the storage event.
        const blocked=await p.evaluate(()=>{
          localStorage.removeItem('yowen_supabase_auth_v1');
          const event=new Event('submit',{bubbles:true,cancelable:true});
          document.querySelector('#loginCard').dispatchEvent(event);
          return event.defaultPrevented && document.querySelector('#app').dataset.state==='login';
        });
        assert.ok(blocked);
        await p.locator('#app[data-state="auth"] #emailInput').waitFor();
        assert.equal(trace.updatedNick,undefined);
        assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.profile')).name),'上一位使用者');
      }else{
        const finish=p.locator('#toApi'),later=p.locator('#nameLater');
        const layout=await p.locator('#loginCard').evaluate(card=>{
          const app=card.closest('#app');
          const targets=[...card.querySelectorAll('.yw-lang button,.preset,#avatarBtn,#toApi')];
          return [app.scrollLeft,app.scrollTop,targets.length,
            targets.every(el=>el.offsetWidth>=44&&el.offsetHeight>=44)];
        });
        assert.deepEqual(layout,[0,0,10,true]);
        let release;
        trace.holdName=new Promise(resolve=>{release=resolve});
        trace.rejectName=true;
        try{
          const write=p.waitForRequest(r=>r.method()==='PUT'&&new URL(r.url()).pathname==='/auth/v1/user');
          await finish.tap();
          assert.equal((await write).postDataJSON().data.nick,'新使用者');
          assert.equal(await p.locator('#app').getAttribute('data-state'),'login');
          assert.equal(await finish.isDisabled(),true);
          assert.equal(await name.isEditable(),false);
          await name.evaluate(el=>el.form.requestSubmit());
          assert.deepEqual(trace.nickWrites,['新使用者']);
          // Exercise network failure and the escape path during a long request separately.
          if(!skip)release();
          await later.waitFor({timeout:18000});
          assert.equal(await name.inputValue(),'新使用者');
          assert.equal(await finish.isDisabled(),!!skip);
          assert.equal(await p.locator('#presets [aria-checked=true]').getAttribute('data-id'),'lily');
          await p.setViewportSize(skip?{width:568,height:320}:{width:320,height:568});
          await p.waitForFunction(()=>{
            const card=document.getElementById('loginCard'),r=card.getBoundingClientRect();
            return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
              card.scrollWidth<=card.clientWidth+1&&card.scrollHeight<=card.clientHeight+2;
          });
          assert.ok((await later.boundingBox()).height>=44);
          if(!skip)trace.rejectName=false;
          await (skip?later:finish).tap();
        }finally{release()}
        await p.waitForURL(u=>u.origin===base&&['/','/index.html'].includes(u.pathname),{timeout:30000});
        await p.waitForFunction(id=>window.YWIdn?.account===id&&window.WarmthOS?.homeReady,user.id,{timeout:45000});
        const profile=await p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.profile')));
        assert.equal(profile.name,'新使用者');
        assert.equal(profile.preset,'lily');
        assert.deepEqual(trace.nickWrites,skip?[profile.name]:[profile.name,profile.name]);
        assert.equal(trace.updatedNick,skip?undefined:profile.name);
        if(!skip)assert.equal(await p.evaluate(()=>YowenID.session().nick),profile.name);
      }
    } finally {await ctx.close()}
  }
  console.log('✓ 共用手機不預填上一位使用者的暱稱和頭像，登入過期不寫入');
  console.log('✓ 等待暱稱儲存、不重複送出，失敗後保留名字和頭像，能重試或先進入');
}
async function run(){
  await sharedDevice();
  await launchRoutes();
  await directEntry();
  await openingAudio();
  const fallback=await open('ios',{email:true,google:true,apple:false});
  const {p}=fallback;
  assert.equal(await fallback.social.isVisible(),false);
  await loginFields(p);
  await p.locator('#emailInput').fill('alex');
  await p.locator('#gmailSuffix').click();
  assert.equal(await p.locator('#emailInput').inputValue(),'alex@gmail.com');
  assert.deepEqual(fallback.trace.otp,[]);
  await fallback.agree();
  await p.locator('#sendCode').click();
  await p.locator('#pane-code.on').waitFor();
  assert.deepEqual(fallback.trace.otp,[user.email]);
  const otp=p.locator('#otpInput');
  await otp.fill('000000');
  await p.locator('#otp.bad').waitFor();
  assert.ok((await p.locator('#codeError').textContent()).trim());
  assert.equal(await otp.getAttribute('aria-invalid'),'true');
  assert.equal(await otp.inputValue(),'');
  assert.equal(await otp.isEditable(),true);
  assert.equal(await p.locator('#changeEmail').isEnabled(),true);
  assert.equal(await p.evaluate(()=>localStorage.getItem('yowen_supabase_auth_v1')),null);

  // A quick correction can arrive before the original error animation ends.
  // The pending request must keep its own six digits even after a second submit.
  let finish;
  fallback.trace.holdVerification=new Promise(resolve=>{finish=resolve;});
  try{
    await otp.fill('123456');
    await p.locator('#otp[aria-busy=true]').waitFor();
    await otp.blur();
    await p.locator('#pane-code').evaluate(form=>form.requestSubmit());
    assert.equal(await otp.isEditable(),false);
    assert.equal(await p.locator('#changeEmail').isDisabled(),true);
    assert.equal(await p.locator('#verifyBtn').isDisabled(),true);
    assert.equal(await otp.getAttribute('aria-invalid'),null);
    assert.equal(await p.locator('#codeError').textContent(),'');
    // Hold the local response past the old 560 ms clear timer.
    await new Promise(resolve=>setTimeout(resolve,680));
    assert.equal(await otp.inputValue(),'123456');
    const feedback=await p.locator('#otp .otp-cells').evaluate(el=>({
      text:el.textContent,
      stable:[...el.children].every(cell=>{
        const style=getComputedStyle(cell);
        return style.animationName==='none' && style.filter==='none' && style.transitionDuration==='0s';
      })
    }));
    assert.deepEqual(feedback,{text:'123456',stable:true});
  }finally{finish();}
  await checkSession(fallback);
  assert.deepEqual(fallback.trace.verified,[['email',user.email,'000000'],['email',user.email,'123456']]);
  await fallback.ctx.close();
  console.log('✓ Gmail completion, consent, OTP retry, single submission, account storage and signed-in relaunch');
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
  await checkSession(a);
  await a.ctx.close();
  console.log('✓ iOS Google PKCE, cancellation, duplicate callback, listener cleanup and signed-in relaunch');
  const apple=await open('ios',{email:true,apple:true,google:false},{shell:true});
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
  await checkSession(apple);
  await apple.ctx.close();
  console.log('✓ iOS Apple sign-in, denial, private error redaction, retry and signed-in relaunch');
  const link=await open('ios',{email:true,google:true,apple:true},{account:true});
  const google=link.settings.locator('[data-a=google]');
  await google.tap();
  await link.settings.locator('#actoast').filter({hasText:'連結 Google 還沒開放'}).waitFor();
  assert.equal(await link.p.evaluate(()=>YowenID.provider().storedSession()?.user?.id),user.id);
  assert.equal(link.trace.link?.authenticated,true);
  assert.equal(link.trace.link.url.searchParams.get('redirect_to'),deepLink);
  assert.ok(link.trace.link.url.searchParams.get('code_challenge'));
  assert.equal(await link.p.evaluate(()=>mock.opened),'');
  link.trace.allowLink=true;
  await google.tap();
  await link.p.waitForFunction(()=>mock.opened);
  assert.equal(new URL(await link.p.evaluate(()=>mock.opened)).origin,'https://accounts.google.com');
  await link.p.evaluate(url=>mock.events.get('appUrlOpen')({url:url+'?code=google-link'}),deepLink);
  await google.filter({hasText:'已連結'}).waitFor();
  assert.equal(await link.p.evaluate(()=>YowenID.provider().storedSession()?.user?.id),user.id);
  assert.deepEqual(await link.p.evaluate(()=>[mock.closed,mock.events.size]),[1,0]);
  assert.deepEqual(link.trace.token,[['google-link',true]]);
  await google.tap();
  assert.equal(await link.p.evaluate(()=>mock.events.size),0);
  const peer=await link.ctx.newPage();
  await peer.goto(link.home);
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
    // Check the actual hit targets before Playwright can scroll the form.
    // The card header used to cover the language selector on smaller screens.
    await web.p.waitForFunction(()=>[
      '#openGuestForum','#authCard [data-l=zh-Hans]','#authCard [data-l=zh-Hant]','#emailInput','#gmailSuffix',
      '#sendCode','#socialLogin [data-provider=google]','#socialLogin [data-provider=apple]','#agreeRow'
    ].every(selector=>{
      const el=document.querySelector(selector);
      if(!el)return false;
      const r=el.getBoundingClientRect();
      return r.height>=44 && r.width>=44 && r.top>=0 && r.bottom<=innerHeight &&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }));
    await capture(web.p,'auth-'+width);
    const overlap=await web.p.evaluate(()=>{
      const root=document.documentElement,prev=root.getAttribute('data-theme');
      const bounds=sel=>document.querySelector(sel).getBoundingClientRect();
      const form=document.querySelector('#authCard');
      try {
        for(const theme of ['vapor','valentine','christmas','gothic','abyss']){
          root.dataset.theme=theme;
          const forum=bounds('#openGuestForum'),lang=bounds('#authCard [data-l=zh-Hant]');
          if(form.scrollWidth>form.clientWidth+1 || forum.right>lang.left+1 ||
              Math.max(forum.bottom,lang.bottom)>bounds('#authMethod').top+1) return theme;
        }
        return '';
      } finally {
        if(prev===null) root.removeAttribute('data-theme');
        else root.setAttribute('data-theme',prev);
      }
    });
    assert.equal(overlap,'','no overlapping login controls at '+width);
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
