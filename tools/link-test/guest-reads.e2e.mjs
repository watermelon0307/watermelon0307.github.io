// Exercise the actual local reply endpoint. All cloud and model responses
// are synthetic. Each step reports only counts and whether text escaped.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(origin=>{
    if(top!==window||location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>window.replyConfig||{},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off',yowen_session:JSON.stringify({id:'guest-fixture',login:'guest',nick:'測試'})
    }))localStorage.setItem(k,v);
  },new URL(base).origin);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.WarmthOS?.homeReady,null,{timeout:50000});
  const cases=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,now=Date.now();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    const nativeFetch=window.fetch;
    window.replyConfig={supabaseUrl:location.origin+'/fixture'};
    // Keep the real model selector and storage. Replace only provider I/O.
    const llm=app.llm, id='reader';
    llm.forceMock=false;
    window.YowenID={...window.YowenID,mode:'supabase',session:()=>({id:'fixture'}),accessToken:async()=>'synthetic'};
    window.YWOfficial={...window.YWOfficial,locked:()=>false};
    db.setSetting('providers',[]);
    const provider=llm.save({kind:'openai',name:'local',apiKey:'fixture-key-unused',
      baseUrl:'https://no-external-access.invalid/v1',model:'base'});
    llm.setDefault(provider.id);
    const speech='short', persona='一起整理書單',name='讀者';
    const portrait='data:image/png;base64,'+'A'.repeat(380000);
    const story='私人紀錄'.repeat(16000);
    const card={persona,speech:{length:speech,notes:'私人註解'},personality:{humor:85},
      model:{providerId:provider.id,model:'seat-model'},background:story,voiceSamples:[story],
      proactiveOff:true,age:18};
    db.run("INSERT INTO characters(id,name,kind,avatar,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?,?)",
      id,name,portrait,JSON.stringify(card),now,now);
    const measured={};
    const get=db.get;
    let cost,step;
    db.get=function(sql,...args){
      const result=get.call(this,sql,...args);
      if(cost&&args[0]===id&&/\bFROM\s+characters\b/i.test(sql)){
        cost.reads++;
        if(result?.avatar===portrait)cost.portraits++;
        if(result?.data?.includes(story))cost.private++;
        for(const v of Object.values(result||{}))if(typeof v==='string')cost.chars+=v.length;
      }
      return result;
    };
    function update(patch){
      // No change to the timestamp. A revision must not rely on Date.now.
      db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({...card,...patch}),id);
    }
    window.fetch=async(url,init)=>{
      if(url!==window.replyConfig.supabaseUrl+'/rest/v1/rpc/warmth_link_ai')return nativeFetch(url,init);
      cost.cloud++;
      if(step==='duringRead')update({rel:{restrict:{group:false}}});
      if(step==='duringProfile')update({persona:'其他人設'});
      return Response.json({enabled:true,consent:true,epoch:'current',
        lines:[{id:14,who:'小夏',text:'借新書嗎？',bot:false,me:false}],book:'本群共用設定'});
    };
    llm.create=(_config,model)=>({name:'local-capture',model,stream:async request=>{
      cost.models++;
      const text=JSON.stringify([request.system,request.messages]);
      cost.correct=model==='seat-model'&&text.includes(persona)&&text.includes('本群共用設定')
        &&text.includes('借新書')&&text.includes('惜字如金')&&text.includes('接梗');
      cost.disclosed=text.includes('私人紀錄')||text.includes('私人註解')||text.includes(portrait);
      if(step==='duringTone')update({speech:{length:'long'}});
      if(step==='duringModel')update({model:{...card.model,model:'other'}});
      if(step==='duringBlock')update({blocked:{at:now}});
      return '需要的話，我可以整理書單。';
    }});
    llm.reset();
    const request=async path=>{
      const r=await nativeFetch('/api/link/'+path,{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({characterId:id,roomId:'books',messageId:14,epoch:'current',origin:14})});
      if(!r.ok)throw Error(path+' '+r.status);
      return r.json();
    };
    try{
      for(step of ['reply','duringRead','duringProfile','duringTone','duringModel','duringBlock','card','resume']){
        update({});
        cost={reads:0,portraits:0,private:0,chars:0,cloud:0,models:0};
        const begin=performance.now(),out=await request(step==='card'?'card':'reply');
        cost.ms=Math.round(performance.now()-begin);
        cost.answered=!!out.text;
        cost.card=out.persona===persona&&out.ready===true;
        measured[step]=cost;
        cost=null;
      }
    }finally{db.get=get;window.fetch=nativeFetch}
    const saved=db.get('SELECT data,avatar FROM characters WHERE id=?',id);
    measured.preserved=JSON.parse(saved.data).background===story&&saved.avatar===portrait;
    return measured;
  });
  console.log('Guest data reads',JSON.stringify(cases.reply));
  assert.deepEqual(errors,[]);
  assert.ok(cases.preserved);
  for(const [step,cost] of Object.entries(cases)){
    if(step==='preserved')continue;
    const expected=Number(!['duringRead','duringProfile','card'].includes(step));
    assert.equal(cost.models,expected,step+' provider requests');
    assert.equal(cost.cloud,Number(step!=='card'),step+' scope');
    if(expected)assert.ok(cost.correct&&!cost.disclosed,step+' persona and audience');
    assert.equal(cost.answered,['reply','resume'].includes(step),step+' delivery');
    assert.equal(cost.card,step==='card',step+' card');
  }
  for(const [step,cost] of Object.entries(cases)){
    if(step==='preserved')continue;
    assert.equal(cost.portraits,0,step+' portraits');
    assert.equal(cost.private,0,step+' private details');
    assert.ok(cost.reads>0&&cost.reads<=6,step+' required permission boundaries');
    assert.ok(cost.chars<20000,step+' role data');
  }
  console.log('✓ 群聊只取當輪需要的角色資料，改人設、改語氣、切換模型與撤權後不送出舊回覆。');
}finally{await browser.close();srv.close();}
