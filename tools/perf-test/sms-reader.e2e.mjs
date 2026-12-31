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
  const baseline=process.env.ROSTER_BASELINE==='1';
  const f=await launch('Messages');
  const last=count-1, id='ctester'+last;
  const rows=await page.evaluate(()=>reads.filter(r=>r.path!=='/api/characters?view=labels'));
  if(!baseline) {
    assert.deepEqual(rows.map(r=>r.path),['/api/characters?view=sms-list']);
    assert.equal(rows[0].private,false);
  }
  await f.evaluate(key=>{
    const s=window.sms=WOS.instance();
    window.key=key;
    s.setState(z=>({data:{...z.data,cfg:{...z.data.cfg,typing:true,receipts:true,npc:0}}}));
    window.sendOne=async duplicate=>{
      const m=s.addMsg(key,{from:'me',text:'新活動',st:'delivered'});
      await new Promise(resolve=>s.setState({},resolve));
      const ask=s.replyTo(key,m.id);
      if(duplicate)s.replyTo(key,m.id);
      await ask;
      return m.id;
    };
  },id);
  assert.equal(await f.evaluate(()=>sms.CT[key][5]),'插畫師');
  const mid=await f.evaluate(()=>sendOne(true));
  await page.waitForFunction(()=>model.length>0);
  const got=await page.evaluate(()=>({n:model.length,prompt:JSON.parse(model[0].body).system,
    profile:reads.filter(r=>r.path.endsWith('?view=sms-persona')).length}));
  assert.ok(got.prompt.includes('雲層上的書店'+last) && got.prompt.includes('走吧') && got.prompt.includes('社團夥伴'));
  assert.doesNotMatch(got.prompt,/private-wall|data:image|書籤/);
  // Pass the original 900 ms receipt deadline after a fast local error.
  await f.evaluate(()=>new Promise(r=>setTimeout(r,1050)));
  if(!baseline) {
    await f.evaluate(m=>sms.replyTo(key,m),mid);
    assert.equal(await page.evaluate(()=>model.length),1,'late delivery after an ambiguous result');
    assert.equal(await page.evaluate(()=>reads.filter(r=>r.path.endsWith('?view=sms-persona')).length),1);
  }
  const status=await f.evaluate(m=>({typing:sms.state.typing,st:sms.state.data.convs[key].msgs.find(a=>a.id===m)?.st}),mid);
  console.log({requestCount:got.n,profileRequests:got.profile,bytes:rows[0].bytes,...status});
  if(!baseline){
    assert.equal(got.n,1);
    assert.equal(got.profile,1);
    assert.equal(status.typing,'');
    // The provider already saw a request. Neither a frame reload nor a second
    // delivery receipt may retry it, even on an ambiguous 503.
    const delayed=await f.evaluate(({id,mid})=>{
      const saved=JSON.parse(localStorage.getItem('warmth.msg'));
      return saved.convs[id]?.msgs.find(m=>m.id===mid)?.aiRequested;
    },{id,mid});
    assert.equal(delayed,true);
    await Promise.all([f.waitForNavigation({waitUntil:'domcontentloaded'}),f.evaluate(()=>location.reload())]);
    await f.waitForFunction(id=>window.WOS?.instance()?.CT?.[id] && !WOS.instance()._rosterPending,id);
    await f.evaluate(async({id,mid})=>{
      const s=window.sms=WOS.instance();
      window.key=id;
      if(!s.state.data.convs[id].msgs.some(m=>m.id===mid && m.aiRequested))throw Error('missing request record');
      await s.replyTo(id,mid);
      window.sendOne=async()=>{
        const m=s.addMsg(id,{from:'me',text:'稍後集合',st:'delivered'});
        await new Promise(resolve=>s.setState({},resolve));
        await s.replyTo(id,m.id);
      };
    },{id,mid});
    assert.equal(await page.evaluate(()=>model.length),1,'replay after frame reload');
    assert.equal(await page.evaluate(()=>reads.filter(r=>r.path.endsWith('?view=sms-persona')).length),1);

    await f.evaluate(()=>{
      const api=WOS.api;
      WOS.api=async(path,opts)=>{
        const data=await api(path,opts);
        if(!path.endsWith('?view=sms-persona'))return data;
        await new Promise(r=>{window.resumeProfile=r});
        return data;
      };
      window.sending=sendOne(false);
    });
    await f.waitForFunction(()=>typeof window.resumeProfile==='function' && sms.state.typing===key);
    await f.evaluate(async()=>{
      await new Promise(resolve=>sms.setState(s=>({data:{...s.data,convs:{...s.data.convs,[key]:{...s.data.convs[key],block:true}}}}),resolve));
      resumeProfile();
      await sending;
    });
    assert.equal(await page.evaluate(()=>model.length),1,'a newly blocked contact must not submit the delayed prompt');
    assert.equal(await f.evaluate(()=>sms.state.typing),'');
    await f.evaluate(()=>{
      const rows=sms.state.data.convs[key].msgs.length;
      if(rows!==2)throw new Error('a failed provider must not append a fictional response');
    });
    console.log('PASS one selected persona on demand, no duplicate, no stale typing timer, blocked during a read');
  }
  await page.evaluate(()=>{model.length=0});
  await home();
  assert.deepEqual(await page.evaluate(()=>model),[]);
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  await new Promise(resolve=>{srv.close(resolve);srv.closeAllConnections?.()});
}
