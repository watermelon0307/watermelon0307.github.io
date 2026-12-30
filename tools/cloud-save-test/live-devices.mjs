// Disposable, loopback-only GoTrue, PostgREST, PostgreSQL and Storage.
// No generated JWT, cloud mock, localStorage version receipt or production path.
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const api=process.env.LOCAL_SUPABASE_URL,web=process.env.LOCAL_WEB_URL;
for(const base of [api,web])assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
const anon=process.env.LOCAL_ANON_KEY;
assert(anon);
const cfg={provider:'supabase',supabaseUrl:api,supabaseAnonKey:anon};
export async function createAccount(){
  const post=async(path,body)=>{
    const r=await fetch(api+'/auth/v1/'+path,{method:'POST',redirect:'error',
      headers:{'content-type':'application/json',apikey:anon},body:JSON.stringify(body)});
    if(!r.ok)throw Error('local sign in failed '+r.status);
    const s=await r.json();
    assert(s.access_token&&s.user?.id);
    return s;
  };
  const credentials={email:randomUUID()+'@example.com',password:randomUUID()};
  const first=await post('signup',{...credentials,data:{nick:'昕'}});
  return {id:first.user.id,first,signIn:()=>post('token?grant_type=password',credentials)};
}
export async function withDevices(fn) {
  const workers=[],errors=[];
  async function open(session,{width=1180,phone=false,lang='zh-Hant',name='桌上型電腦',intercept}={}){
    const browser=phone ? await webkit.launch() : await chromium.launch({executablePath:process.env.CHROME_PATH});
    workers.push(browser);
    const ctx=await browser.newContext({viewport:{width,height:phone?790:876},serviceWorkers:'block',hasTouch:phone,
      locale:'zh-TW',isMobile:phone,reducedMotion:'reduce'});
    const page=await ctx.newPage();
    page.setDefaultTimeout(15000);
    const requests=[],d={page,ctx,requests,front:web,api,name,intercept};
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin===web) {
        if(u.pathname==='/yowen-auth-config.js')return route.fulfill({contentType:'text/javascript',
          body:'window.YOWEN_AUTH_CONFIG='+JSON.stringify(cfg)});
        return route.continue();
      }
      if(u.origin!==api || !/^\/(rest|auth|storage)\/v1\//.test(u.pathname))return route.abort();
      const path=u.pathname;
      requests.push({method:req.method(),path});
      if(d.offline)return route.abort('failed');
      if(d.intercept&&await d.intercept(route,path))return;
      return route.continue();
    });
    page.on('pageerror',err=>{
      // Never print a request URL, header or token.
      const frames=String(err.stack||'').match(/[\w.-]+\.m?js:\d+:\d+/g)?.slice(0,8)||[];
      const endpoint=String(err.message||err.name).match(/\/(?:auth|rest|storage)\/v1\/[\w/-]{1,39}/)?.[0]||'';
      console.log('unexpected browser error',phone,!!d.offline,frames.join(' '),endpoint.split('/').slice(0,5).join('/'));
      errors.push(String(err.name).slice(0,22));
    });
    await page.addInitScript(({session,name,lang,id})=>{
      if(window!==top||localStorage.getItem('warmth.local.fixture'))return;
      localStorage.setItem('warmth.local.fixture','1');
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify(session));
      for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.guide.offer.v1','warmth.beta.welcome.v1','warmth.bottle.home1'])
        localStorage.setItem(k,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      // A first-run notice marks itself read and can legitimately create
      // a new pending revision during the initial upload. Open it explicitly
      // in flush-receipt rather than racing unrelated restore assertions.
      sessionStorage.setItem('warmth.notice.shown','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('warmth.ost','{"on":false}');
      localStorage.setItem('warmth.lang',lang);
      localStorage.setItem('warmth.cloud.asked',session.user.id);
      localStorage.setItem('warmth.cloud.dev',JSON.stringify({id,name}));
    },{session,name,lang,id:randomUUID()});
    d.status=()=>page.evaluate(()=>YWCloud.status());
    d.click=a=>page.locator('#ywcl [data-a="'+a+'"]').click();
    d.ready=async()=>{
      await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp?.db&&window.YWCloud?.signedIn()&&
        window.YowenID?.session()?.id&&window.WarmthOS?.homeReady,null,{timeout:46000});
      const ok=await page.evaluate(async uid=>YWIdn.account===uid && YWIdn.isCurrent() &&
        YowenID.session().id===uid && !!await YowenID.accessToken(),session.user.id);
      assert(ok,'owner check');
    };
    d.shot=async label=>{
      if(process.env.MERGE_SHOTS)await page.screenshot({path:join(process.env.MERGE_SHOTS,label+'-'+width+'.png')});
    };
    await page.goto(web+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    try{await d.ready();}
    catch(err){
      console.log('local readiness',await page.evaluate(()=>[!!window.__yuwenLocal?.ok,!!window.YWVecMemApp?.db,
        !!window.YWCloud?.signedIn(),window.YowenID?.status(),!!window.WarmthOS?.homeReady]));
      throw err;
    }
    console.log('authenticated',phone?'WebKit':'Chromium',browser.version(),width);
    return d;
  }
  try{await fn(open);assert.deepEqual(errors,[]);}
  finally{await Promise.all(workers.map(b=>b.close()));}
}
