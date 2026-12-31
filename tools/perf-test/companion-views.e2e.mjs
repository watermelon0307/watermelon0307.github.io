// Real shell, real local SQLite. Isolated invented roles and messages. No provider, permissions or production data.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const errors=[];
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const count=Number(process.env.ROSTER_SIZE)||500;
try{
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1','warmth.studio.hint.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_views',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  await page.evaluate(n=>{
    const {db,now}=YWVecMemApp,at=now().getTime()-n*100-1000;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      for(let i=0;i<n;i++){
        const id='tester'+i, name='讀書會'+String(i).padStart(3,'0');
        const data=JSON.stringify({occupation:'插畫師',persona:'雲層上的書店'+i,relation:'社團夥伴',
          speech:{notes:'平穩',catchphrases:['走吧']},background:'霧'.repeat(160),proactiveOff:true});
        db.run("INSERT INTO characters(id,name,kind,avatar,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?,?)",
          id,name,'data:image/png;base64,'+'A'.repeat(320),data,at+i,at+i);
        db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at,last_read_at) VALUES(?,'direct',?,?,?,?,?)",
          'r'+i,JSON.stringify([id]),JSON.stringify({wall:'private-wall'.repeat(85)}),at+i*100,at+i*100+9,at+i*100+9);
        for(const j of i===n-1?[1,2,3,4,5]:[1])db.run(
          "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,'text',?,'{}',?)",
          't'+i+'_'+j,'r'+i,j%2?id:'user','書籤'+i+'_'+j,at+i*100+j);
      }
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('passer','路人','npc','{}',?,?)",at,at);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES('branch','direct','[\"tester0\"]','{\"branchOf\":\"r0\"}',?,?)",at,at+n*100+7);
    });
    const raw=window.fetch;
    window.reads=[];
    window.model=[];
    window.fetch=async function(path,options){
      if(typeof path!=='string')return raw.apply(this,arguments);
      if(/^\/api\/ai\//.test(path)){
        model.push({path,body:options?.body});
        return new Response('{"error":"本機測試停止"}',{status:503});
      }
      if(!/^\/api\/(?:characters|conversations)(?:[\/?]|$)/.test(path))return raw.apply(this,arguments);
      const row={path,ms:performance.now()};
      reads.push(row);
      const resp=await raw.apply(this,arguments);
      const data=await resp.clone().text();
      row.bytes=new TextEncoder().encode(data).length;
      row.ms=Math.round((performance.now()-row.ms)*100)/100;
      row.private=/private-wall|data:image|雲層上的書店|書籤/.test(data);
      row.code=resp.status;
      return resp;
    };
  },count);
  const home=async()=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'));
  };
  const launch=async (name,hash='')=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(u=>{reads.length=0;WarmthOS.nav(u)},name+'.dc.html'+hash);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    const f=page.frames().find(f=>f.url().includes('/'+name+'.dc.html'));
    await f.waitForFunction(({name,n})=>{
      const inst=window.WOS?.instance?.();
      if(!inst)return false;
      if(name==='Mood')return /^讀書會/.test(inst.state.ta?.name);
      const obj=inst[{Clock:'WHO',Photos:'WHO',Notes:'TAS',Closet:'CHARS',Messages:'CT',Studio:'CHARS'}[name]];
      return obj && Object.hasOwn(obj,'ctester'+(n-1));
    },{name,n:count}).catch(async e=>{
      console.log(name,await page.evaluate(()=>reads),errors,await f.evaluate(()=>[!!window.WOS?.instance?.(),location.pathname,document.body.innerText.slice(0,80)]));
      throw e;
    });
    return f;
  };
  for(const name of (process.env.ROSTER_VIEWS||'Studio Messages Notes Clock Mood Closet').split(' ')){
    const f=await launch(name,name==='Studio'?'#bubble':'');
    await f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
    const detail=await f.evaluate(name=>{
      const el=WOS.instance();
      const r={nodes:document.querySelectorAll('*').length};
      if(name==='Studio')Object.assign(r,{who:Object.keys(el.CHARS)[0],sample:el.CHARS[Object.keys(el.CHARS)[0]].m,chips:el.renderVals().bindChips.length,pane:el.state.pane});
      return r;
    },name);
    const rows=await page.evaluate(()=>reads.filter(r=>r.path!=='/api/characters?view=labels'));
    const view={Studio:'studio',Messages:'sms-list',Mood:'mood-contact'}[name]||'contacts';
    const roles=rows.filter(r=>!r.path.endsWith('/state'));
    assert.deepEqual(roles.map(r=>r.path),['/api/characters?view='+view]);
    assert.equal(roles[0].private,false);
    assert.equal(roles[0].code,200);
    assert.ok(roles[0].bytes<=100*count);
    if(name==='Studio'){
      assert.equal(detail.who,'ctester'+(count-1));
      assert.ok(detail.chips<=13);
      assert.doesNotMatch(JSON.stringify(detail.sample),/書籤/);
    }
    if(name==='Mood'){
      await f.waitForFunction(()=>WOS.instance().state.ta.st!=='loading');
      assert.equal(await f.evaluate(()=>WOS.instance().state.ta.id),'tester0');
      await f.evaluate(last=>{
        localStorage.setItem('warmth.home.duo.cfg',JSON.stringify({cid:'tester'+last}));
        WOS.instance().loadTa();
      },count-1);
      await f.waitForFunction(id=>WOS.instance().state.ta.id===id && WOS.instance().state.ta.st!=='loading','tester'+(count-1));
    }
    console.log(JSON.stringify({name,rows,total:rows.reduce((a,x)=>a+(x.bytes||0),0),...detail}));
    await home();
  }
  assert.deepEqual(await page.evaluate(()=>model),[]);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  await new Promise(resolve=>{srv.close(resolve);srv.closeAllConnections?.()});
}
