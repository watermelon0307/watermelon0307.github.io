// Real local profile, SQL storage, shell and bootstrap. Hold just the
// relative order of the shell acknowledgement, bootstrap and remote read.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
const before='const data=await oA.get(ywDesktopBoot()?';
const request='const c=request(B,C,E);';
assert.equal(source.split(before).length,2);
assert.equal(source.split(request).length,2);
const patch=source.replace('const rev = ywProfileRevision, version=ywLocalProfileVersion;',
  code=>"if(trial.mode==='local-first')await trial.saved;"+code).replace(before,()=>`
    trial.loads++;
    if(trial.mode==='saved-first')await trial.saved;
    `+before).replace(request,()=>`
      const acknowledge=E==='PUT' && B.split('?')[0]==='/api/user' &&
        C?.body==='{"onboarded":true}';
      if(acknowledge)trial.confirming=true;
      const delayed=['saved-last','local-first'].includes(trial.mode)?trial.resume:['during','edited'].includes(trial.mode)?trial.started:null;
      const c=acknowledge && delayed?delayed.then(()=>request(B,C,E)):request(B,C,E);
      if(acknowledge)c.then(async result=>{
        trial.reply=Object.keys(await result.clone().json()).sort();
      });
    `)+ '\nwindow.trial.api=_A;\n';
const {browser,context,page,srv,base}=await localBrowser({width:375,height:812},[],{mobileTouch:true,
  async serve(req,res,path,type){
    if(path!=='index.app.js')return;
    res.writeHead(200,{'Content-Type':type}).end(patch);
    return true;
  }});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    const mode=new URL(location.href).searchParams.get('order');
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v]of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_order_'+mode,login:'order_'+mode,nick:'測試'})
    }))localStorage.setItem(k,v);
    const trial=window.trial={mode,loads:0,reads:0,updates:0};
    trial.started=new Promise(ok=>{trial.reading=ok;});
    trial.resume=new Promise(ok=>{trial.go=ok;});
    trial.saved=new Promise(ok=>window.addEventListener('wos:profile-saved',()=>{
      trial.done=true;
      ok();
    },{once:true}));
    window.YWProfile={
      async pull(){
        trial.reads++;
        trial.reading();
        if(mode==='saved-last')return null;
        if(mode==='during'||mode==='edited')await trial.resume;
        return {name:'原裝置',onboarded:true};
      },
      push(){trial.updates++;}
    };
  });
  const results={};
  for(const mode of ['saved-last','saved-first','during','edited','local-first']){
    await page.goto(base+'/index.html?from=intro&order='+mode,{waitUntil:'domcontentloaded'});
    const wait=fn=>page.waitForFunction(fn,null,{timeout:42000});
    if(mode==='saved-last')await wait(()=>trial.api?.get().boot?.user && !trial.api.get().boot.user.onboarded);
    if(mode==='during'||mode==='edited')await wait(()=>trial.done && trial.reads===1);
    if(mode==='local-first')await wait(()=>trial.confirming);
    if(mode==='edited'||mode==='local-first')assert.equal(await page.evaluate(async()=>{
      const r=await fetch('/api/user',{method:'PUT',body:JSON.stringify({name:'本機編輯'})});
      return r.status;
    }),200);
    await page.evaluate(()=>trial.go());
    await wait(()=>trial.done && trial.reply && trial.api?.get().boot?.user?.onboarded && WarmthOS?.homeReady && WarmthOS.visible);
    results[mode]=await page.evaluate(async()=>{
      const local=YWVecMemApp.db.getSetting('user',{}),visible=trial.api.get().boot.user;
      const app=YWVecMemApp;
      const projected=trial.api.get().boot.ownedDressup;
      const wanted=Object.values(app.data.dressup).flatMap(a=>Array.isArray(a)?a.filter(o=>o.starter).map(o=>o.id):[]);
      const read=()=>app.db.all("SELECT id FROM collection WHERE kind='dressup' ORDER BY created_at").map(row=>row.id);
      const before=read(),get=app.db.get;
      let lookups=0;
      app.db.get=function(sql,...params){
        if(sql.includes("FROM collection WHERE kind = 'dressup' AND id"))lookups++;
        return get.call(this,sql,...params);
      };
      let after;
      try{
        const res=await fetch('/api/bootstrap?view=desktop&catalogs=defer');
        after=(await res.json()).ownedDressup;
      }finally{app.db.get=get;}
      return {lookups,items:wanted.filter(id=>before.includes(id) && projected.includes(id)).length,
        total:wanted.length,noExtra:JSON.stringify(before)===JSON.stringify(after) && before.length===new Set(before).size,
        reads:trial.reads,loads:trial.loads,updates:trial.updates,reply:trial.reply.length,
        saved:!!local.onboarded,match:visible.name===local.name,source:local.name==='原裝置'?'restored':
        local.name==='本機編輯'?'edited':'initial'};
    });
    console.log(mode,results[mode]);
  }
  for(const [mode,r]of Object.entries(results)){
    assert.equal(r.source,mode==='saved-last'?'initial':['edited','local-first'].includes(mode)?'edited':'restored',mode);
    assert.ok(r.match && r.saved,mode);
    assert.equal(r.updates,0,mode);
    assert.equal(r.reads,mode==='local-first'?0:1,mode);
    assert.equal(r.loads,mode==='edited'?2:1,mode);
    assert.equal(r.reply,1,mode);
    assert.ok(r.total>0);
    assert.equal(r.items,r.total,mode);
    assert.ok(r.noExtra,mode);
    assert.equal(r.lookups,0,mode);
  }
  assert.deepEqual(errors,[]);
  console.log('✓ One desktop bootstrap across both orders, remote prefill retained, edit wins during restore');
}finally{await context.close();await browser.close();srv.close();}
