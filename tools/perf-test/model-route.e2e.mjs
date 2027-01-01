// One synchronous provider selection with real local SQLite and the app's
// configuration box. No model invocation or external connection.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  const baseline=process.env.ROUTE_BASELINE==='1';
  const result=await page.evaluate(async beforeChange=>{
    const {db,llm}=YWVecMemApp;
    const check=(ok,name)=>{if(!ok)throw Error('route mismatch: '+name)};
    // Queue unrelated desktop API calls until the measurement has finished.
    // The test invokes the unmodified app router, including its storage hooks.
    const requestLocal=window.fetch;
    let resume;
    const gate=new Promise(done=>{resume=done});
    window.fetch=function(path,...args){
      if(typeof path==='string' && path.startsWith('/api/'))return gate.then(()=>requestLocal.call(window,path,...args));
      return requestLocal.call(window,path,...args);
    };
    const original={get:db.get,configs:llm.configs,decrypt:llm.box.decrypt,official:window.YWOfficial,forceMock:llm.forceMock};
    try{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      llm.forceMock=false;
      db.setSetting('providers',[]);
      const providers=['one','two','three'].map(tag=>llm.save({
        kind:'openai',apiKey:'local-fixture-'+tag,model:'model-'+tag,name:tag,baseUrl:'https://'+tag+'.invalid/v1'
      }));
      const [one,two,three]=providers;
      llm.setDefault(one.id);
      let locked=false;
      window.YWOfficial={...window.YWOfficial,locked:()=>locked,v1:one.baseUrl};
      const roles=Array.from({length:5},(_,i)=>{
        const id='route_'+i,data={familyLock:i===1,model:{providerId:two.id,model:'personal-'+i},
          bio:'這是本機測試的角色卡。'.repeat(480)};
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,1,1)",id,'角色'+i,JSON.stringify(data));
        return id;
      });
      const select=i=>llm.get({characterId:roles[i]});
      const good=(p,i)=>check(p.ywSrc?.providerId===two.id && p.model==='personal-'+i &&
        (p.ywKin||'')===(i===1?'角色1':''),'role '+i);
      for(let k=0;k<10;k++)good(select(k%5),k%5);
      let reads=0,snapshots=0,decryptions=0;
      db.get=function(sql,...a){
        // Count complete and projected reads of a single character alike.
        if(/\bFROM\s+characters(?:\s+r)?\s+WHERE\s+(?:r\.)?id\s*=\s*\?/i.test(sql))reads++;
        return original.get.call(this,sql,...a);
      };
      llm.configs=function(){snapshots++;return original.configs.call(this)};
      llm.box.decrypt=function(...a){decryptions++;return original.decrypt.apply(this,a)};
      const ms=[];
      for(let k=0;k<100;k++){
        const i=k%5,t=performance.now(),p=select(i);
        ms.push(+(performance.now()-t).toFixed(2));
        good(p,i);
      }
      const sample={calls:ms.length,reads,snapshots,decryptions,ms};
      const checks=[];
      function verify(ok,label){check(ok,label);checks.push(label)}
      const secrets=providers.map(p=>p.apiKey);
      const requests=[];
      const request=async(key,path,method='GET',payload)=>{
        const count=snapshots,start=performance.now();
        const r=await requestLocal.call(window,'/api/'+path,{method,...(payload?{headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})});
        const text=await r.text();
        requests.push({key,configs:snapshots-count,ms:+(performance.now()-start).toFixed(2)});
        check(r.ok&&!secrets.some(s=>text.includes(s)),key+' redaction');
        return JSON.parse(text);
      };
      const list=await request('list','providers');
      verify(list.providers.length===3 && list.providers.every(p=>p.apiKey.includes('…')) &&
        list.defaultId===one.id && list.active.model===one.model && typeof list.groupIndependent==='boolean','masked list');
      const boot=await request('bootstrap','bootstrap');
      verify(boot.llm.model===one.model&&boot.providersConfigured&&!boot.providers&&boot.tts?.openai===false&&typeof boot.tts.fish==='boolean','startup');
      const health=await request('diagnostics','diagnostics');
      verify(health.active.model===one.model&&health.defaultId===one.id&&health.providers.length===3,'diagnostics');
      const fourth={kind:'openai',model:'model-four',apiKey:'local-fixture-four',name:'four',
        baseUrl:'https://four.invalid/v1',makeDefault:true};
      secrets.push(fourth.apiKey);
      const add=await request('save','providers','POST',fourth);
      verify(add.id&&add.defaultId===add.id&&add.active.model===fourth.model&&add.providers.length===4,'saved and selected');
      const back=await request('switch','providers/'+one.id+'/default','POST');
      verify(back.defaultId===one.id&&back.active.model===one.model&&!('groupIndependent'in back),'changed default');
      const drop=await request('remove','providers/'+add.id,'DELETE');
      verify(drop.defaultId===one.id&&drop.providers.length===3&&!('active'in drop),'deleted and refreshed');
      for(const [provider,text] of [['browser','預設朗讀'],['openai',' ']]){
        const count=snapshots;
        const r=await requestLocal.call(window,'/api/tts',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({voice:{provider},text})});
        verify(r.status===204&&snapshots-count===(beforeChange?1:0),'no synthesis '+provider);
      }
      const lab=llm.ywGet0({characterId:roles[1],labProviderId:three.id});
      verify(lab.ywSrc?.providerId===three.id&&lab.model===three.model&&llm.defaultId()===one.id,'lab isolation');
      locked=true;
      const restricted=select(1);
      verify(restricted.ywSrc?.providerId===one.id&&restricted.model===one.model&&restricted.ywKin==='角色1','official and family');
      verify(llm.get({characterId:roles[1],labProviderId:two.id}).name==='mock','restricted lab');
      window.YWOfficial.v1='https://unconfigured.invalid/v1';
      const missing=select(1);
      verify(beforeChange?missing.ywSrc?.providerId===two.id:
        !missing.ywSrc&&missing.name==='mock'&&missing.ywKin==='角色1',
        beforeChange?'observed external selection without official':'no external selection without official');
      window.YWOfficial.locked=()=>{throw Error('status unavailable')};
      const unavailable=llm.ywGet0({characterId:roles[1]});
      verify(beforeChange?unavailable.ywSrc?.providerId===two.id:
        !unavailable.ywSrc&&unavailable.name==='mock',
        beforeChange?'observed external selection on policy error':'no external selection on policy error');
      window.YWOfficial.locked=()=>locked;
      window.YWOfficial.v1=one.baseUrl;
      locked=false;
      const edit=data=>db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify(data),roles[1]);
      edit({sandbox:true,familyLock:true});
      const before=snapshots,sb=select(1);
      verify(sb.name==='sandbox'&&sb.ywKin==='角色1'&&snapshots===before,'tutorial before credentials');
      llm.forceMock=true;
      verify(select(1).name==='mock'&&select(1).ywKin==='角色1'&&llm.ywGet0({characterId:roles[1]}).name==='mock'&&snapshots===before,'offline before credentials');
      llm.forceMock=false;
      edit({model:{providerId:three.id}});
      const edited=select(1);
      verify(!edited.ywKin&&edited.ywSrc?.providerId===three.id&&edited.model===three.model,'edit character and unlock');
      const old=llm.ywGet0({characterId:roles[1]});
      if(!beforeChange){
        const active=()=>llm.ywGet0({characterId:roles[1]});
        verify(active()===old,'stable client for unchanged settings');
        // Restoring or syncing the provider table need not pass through
        // the service editor. Do not rely solely on save() calling reset().
        const replace=patch=>db.setSetting('providers',db.getSetting('providers',[]).map(
          row=>row.id===three.id?{...row,...patch}:row));
        replace({apiKey:llm.box.encrypt('another-fixture-three')});
        const rotated=active();
        verify(rotated!==old && rotated===active(),'restored credentials with same suffix');
        replace({extra:{temperature:0,chat_template_kwargs:{enable_thinking:false}}});
        const quiet=active();
        verify(quiet!==rotated && quiet===active(),'sampling options');
        replace({extra:{temperature:0,chat_template_kwargs:{enable_thinking:true}}});
        const detailed=active();
        verify(detailed!==quiet && detailed===active(),'template options');
        // Distinct field boundaries must not depend on a delimiter.
        const packed=llm.build(three,'name|part');
        verify(llm.build({...three,baseUrl:three.baseUrl+'|name'},'part')!==packed,'field separation');
        verify(!llm.cache,'no enumerable provider cache');
        llm.reset();
        const first=llm.build(three,'first'), keep=llm.build(three,'keep');
        for(let i=0;i<96;i++){
          llm.build(three,'model-'+i);
          verify(llm.build(three,'keep')===keep,'recent binding');
        }
        verify(llm.build(three,'first')!==first,'unused binding evicted');
        llm.reset();
        verify(llm.build(three,'keep')!==keep,'explicit invalidation');
      }
      llm.save({...three,apiKey:'rotated-fixture-three'});
      verify(llm.ywGet0({characterId:roles[1]})!==old,'key replacement with same suffix');
      llm.remove(three.id);
      verify(select(1).ywSrc?.providerId===one.id,'removed provider');
      llm.setDefault(two.id);
      verify(llm.get().ywSrc?.providerId===two.id&&select(1).ywSrc?.providerId===two.id&&
        llm.get({characterId:'route_missing'}).ywSrc?.providerId===two.id,'updated default and missing role');
      llm.remove(two.id);llm.remove(one.id);
      verify(llm.get().name==='mock','empty list');
      return {sample,checks,requests};
    }finally{
      db.get=original.get;llm.configs=original.configs;llm.box.decrypt=original.decrypt;
      window.YWOfficial=original.official;llm.forceMock=original.forceMock;
      window.fetch=requestLocal;resume();
    }
  },baseline);
  const {calls,reads,snapshots,decryptions,ms}=result.sample;
  assert.deepEqual(errors,[]);
  assert.deepEqual([reads,snapshots,decryptions],(baseline?[3,4,12]:[1,1,3]).map(n=>n*calls));
  console.log('status reads',result.requests.map(r=>r.configs));
  assert.deepEqual(result.requests.map(r=>r.configs),baseline?[8,5,5,5,5,2]:[1,1,1,1,1,1]);
  const sorted=[...ms].sort((a,b)=>a-b),at=p=>sorted[Math.ceil(p*ms.length)-1];
  const timing={p50:at(.5),p95:at(.95),p99:at(.99),totalMs:+ms.reduce((a,b)=>a+b,0).toFixed(2)};
  const report={engine:browser.version(),baseline,...result,timing,errors};
  console.log({calls,reads,snapshots,decryptions,timing,checks:result.checks.length});
  if(process.env.ROUTE_OUT)writeFileSync(process.env.ROUTE_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
