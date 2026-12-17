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
    const data={};
    const original=localStorage.getItem('yowen_session');
    for(const step of ['normal','disabled','noConsent','epoch','removed','duringToken','duringScope','serverDenied',
      'modelAbort','paused','session','blocked','persona','cloudSwitch','lateError','muteGroup','rejoin','logout','originGone','originAfter','ownElsewhere','limit','after']){
      const id='reader_'+step,character={persona:'一起整理書單',proactiveOff:true};
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        id,'讀者',JSON.stringify(character),now,now);
      const ctrl=new AbortController();
      let session='fixture',reads=0,models=0,forwarded=false,stopped=false,leak=false;
      window.YowenID={...window.YowenID,mode:'supabase',session:()=>({id:session}),
        accessToken:async()=>{
          if(step==='duringToken')session='different';
          return 'synthetic';
        }};
      window.fetch=async(url,init)=>{
        if(url!==window.replyConfig.supabaseUrl+'/rest/v1/rpc/warmth_link_ai')return nativeFetch(url,init);
        const args=JSON.parse(init.body);
        if(args.p_room!=='books'||args.p_context!==true)throw Error('unexpected scope');
        reads++;
        if(step==='duringScope')session='different';
        if(step==='serverDenied')return Response.json({},{status:403});
        const tail=step==='limit'?Array.from({length:4},(_,i)=>({id:15+i,who:'其他角色',text:'新留言',bot:true,me:false})):
          step==='ownElsewhere'?[{id:15,who:'讀者',text:'已回覆',bot:true,me:true}]:[];
        return Response.json({enabled:step!=='disabled',consent:step!=='noConsent',epoch:step==='epoch'?'old':'current',
          lines:step==='removed'?[]:[{id:14,who:'小夏',text:'借新書嗎？',bot:false,me:false},...tail],book:'本群共用設定'});
      };
      app.llm.get=()=>({name:'guest-test',stream:async request=>{
        models++;
        forwarded=!!request.signal;
        const text=JSON.stringify([request.system,request.messages]);
        if(!text.includes('本群共用設定')||!text.includes('借新書嗎')||text.includes('偽造的對話'))leak=true;
        if(step==='modelAbort')ctrl.abort();
        if(step==='paused')document.dispatchEvent(new CustomEvent('yw:writer-paused'));
        if(step==='session')localStorage.setItem('yowen_session',JSON.stringify({id:'different'}));
        if(step==='cloudSwitch')session='different';
        const revise=async(path,patch)=>{
          const res=await nativeFetch('/api/characters/'+id+'/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)});
          if(!res.ok)throw Error('could not update fixture settings');
        };
        if(step==='logout')document.dispatchEvent(new CustomEvent('yowen:logout'));
        if(step==='blocked')await revise('block',{on:true});
        if(step==='muteGroup'||step==='rejoin'){
          await revise('rel',{restrict:{group:false}});
          if(step==='rejoin')await revise('rel',{restrict:{group:true}});
        }
        if(step==='persona'){
          const next={...character,persona:'改過的設定'};
          db.run('UPDATE characters SET data=?,updated_at=? WHERE id=?',JSON.stringify(next),now+1,id);
        }
        if(step==='lateError'){session='different';throw Error('上次的錯誤');}
        stopped=!!request.signal?.aborted;
        return '需要的話，我可以整理書單。';
      }});
      const result=await window.fetch('/api/link/reply',{method:'POST',signal:ctrl.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({characterId:id,roomId:'books',messageId:14,owner:'測試',
          epoch:'current',origin:step==='originGone'?11:step==='originAfter'?17:14,book:'偽造的對話',lines:[{id:14,text:'偽造的對話'}]})});
      const payload=await result.json();
      const card=await nativeFetch('/api/link/card',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({characterId:id})}).then(r=>r.json());
      data[step]={reads,models,forwarded,stopped,leak,card:!!card.persona,status:result.status,answered:!!payload.text,oldError:JSON.stringify(payload).includes('上次的錯誤')};
      localStorage.setItem('yowen_session',original);
    }
    return data;
  });
  console.log(JSON.stringify({browser:browser.version(),cases,errors}));
  assert.deepEqual(errors,[]);
  for(const [k,r] of Object.entries(cases)){
    assert.equal(r.reads,k==='duringToken'?0:1,k+' reading');
    assert.equal(r.models,+!['disabled','noConsent','epoch','removed','duringToken','duringScope','serverDenied','originGone','originAfter','ownElsewhere','limit'].includes(k),k+' model');
    assert.ok(!r.leak&&!r.oldError);
    assert.equal(r.answered,k==='normal'||k==='after',k+' late result');
    if(r.models)assert.ok(r.forwarded,k+' cancellation signal');
    if(['modelAbort','paused','blocked','muteGroup','rejoin','logout'].includes(k))assert.ok(r.stopped,k+' cancellation observed');
    if(['blocked','muteGroup'].includes(k))assert.equal(r.card,false,k+' stale character card');
    if(k==='rejoin'||k==='after')assert.equal(r.card,true);
  }
  console.log('✓ 聯機聊天室 23 種本機回覆情境，模型前覆核同意，取消、切帳號、改人設與封鎖都不沿用舊結果');
}finally{await browser.close();srv.close();}
