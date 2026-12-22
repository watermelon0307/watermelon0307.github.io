// Real app boot, generation pipeline and local SQLite. The browser fixture
// denies external traffic. Only the model itself is scripted for these tests.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const errors=[], box=page.locator('#yw-toolbox'), lock=page.locator('.ywp-break.on');
const btn=name=>box.getByRole('button',{name,exact:true});
const q=name=>lock.getByRole('button',{name,exact:true});
const state=()=>page.evaluate(()=>YWPhoneAgent.settings.lock);
const shot=async name=>{
  if(process.env.LOCK_SHOTS) await page.screenshot({path:process.env.LOCK_SHOTS+'/'+name+'.png'});
};
const turn=(who,text='休息一下吧。[[手機 休息=15]]')=>page.evaluate(async({who,text})=>{
  const a=YWVecMemApp,{Ul,Xn,zA}=testBreak;
  testBreak.text=text;
  testBreak.prompt='';
  await Ul(a,{live:true,conv:Xn(a.db,who.chat),character:zA(a.db,who.role)});
  return testBreak.prompt.includes('【餘溫休息】');
},{who,text});
const waitLock=async()=>{await lock.waitFor();await page.waitForTimeout(440);};
const idle=async()=>{await lock.waitFor({state:'hidden'});assert.equal(await state(),null);};
try {
  page.on('pageerror',e=>errors.push(e.message));
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.testBreak={Ul,Xn,zA,Et};'}));
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'ai_lock_fixture',login:'tester',nick:'測試者'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthToolbox && window.__yuwenLocal && window.YWVecMemApp && document.querySelector('.wos-win.ready'));
  const [a,b]=await page.evaluate(async()=>{
    const app=YWVecMemApp, f=testBreak;
    app.db.setSetting('angel:sim',false);
    app.data.tuning.chat.voiceMessageChance=0;
    const list=[];
    for (const name of ['小秋','海音']) {
      const data=await WarmthExtras.local('/api/characters',{name,data:{age:25,persona:'插畫家',proactiveOff:true}});
      list.push({role:data.character.id,chat:data.conversationId});
      f.Et(app,{conversationId:data.conversationId,sender:'user',content:'PRIVATE-CANARY-'+name});
    }
    f.reviews=[];
    app.llm.get=opts=>({name:f.mock?'mock':'offline',model:'test',stream:async(input,write)=>{
      if (input.tag==='break-review') {
        f.signal=input.signal;
        f.reviews.push({by:opts.characterId,request:JSON.stringify(input)});
        if (f.reply==='wait') return new Promise(resolve=>{f.resume=resolve;});
        return f.reply;
      }
      if(input.purpose!=='chat') return '';
      f.prompt=input.system;
      write(f.text);
      return f.text;
    }});
    return list;
  });
  assert.equal(await turn(a),false);
  assert.equal(await state(),null);
  await page.evaluate(a=>WarmthToolbox.open({id:a.chat,role:a.role}),a);
  await btn('系統鎖定').click();
  await box.locator('input[type=number]').fill('2');
  await shot('lock-settings');
  await btn('授權此角色自動鎖定').click();
  await btn('撤銷授權').waitFor();
  await btn('關閉工具').click();
  const permissions=await page.evaluate(({a,b})=>{
    const ag=YWPhoneAgent;
    ag.handleMessage({id:'imported',sender:a.role,conversationId:a.chat,kind:'text',content:'[[手機 休息=3]]',meta:{imported:true}});
    return [ag.settings.confirm,ag.perm(a.role).lock,ag.perm(a.role).operate,ag.breakInfo(a.role).minutes,
      ag.breakInfo(b.role).enabled,!!ag.prepareBreak({id:a.chat,type:'group',members:[a.role,b.role]},a.role),
      !!ag.prepareBreak({id:a.chat,type:'direct',members:[b.role]},a.role),ag.locked];
  },{a,b});
  assert.deepEqual(permissions,['ask',false,false,2,false,false,false,false]);
  await page.evaluate(()=>WarmthExtras.local('/api/autonomy/pause',{paused:true},'PUT'));
  assert.equal(await turn(a),false);
  assert.equal(await state(),null);
  await page.evaluate(()=>WarmthExtras.local('/api/autonomy/pause',{paused:false},'PUT'));
  assert.equal(await turn(b),false);
  assert.equal(await state(),null);
  assert.equal(await turn(a,'引用例子 [[手機 休息=2]] 不是指令。'),true);
  assert.equal(await state(),null);
  assert.equal(await turn(a),true);
  await waitLock();
  const first=await state();
  assert.equal(first.by,a.role);
  assert.equal(first.until-first.at,120000);
  assert.equal(first.real,'');
  await shot('lock-active');
  assert.equal(await page.evaluate(async b=>{
    const r=await YWPhoneActions.run('unlockPhone',{},{by:b.role});
    return r.ok;
  },b),false);
  const forged=await page.evaluate(async a=>(await fetch(WarmthExtras.rolePath(a.role)+'/lock-review',{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{"ticket":"x"}'})).status,a);
  assert.equal(forged,403);
  await q('申請解鎖').click();
  assert.equal(await page.evaluate(()=>testBreak.reviews.length),0);
  await shot('lock-ask');
  await page.evaluate(()=>{testBreak.mock=true;});
  await q('送出申請').click();
  await lock.getByText(/先在 AI 設定/).waitFor();
  await page.evaluate(()=>{testBreak.mock=false;testBreak.reply='D';});
  await q('重新申請').click();
  await lock.getByText(/建議再休息/).waitFor();
  await shot('lock-reply');
  assert.equal((await state()).until,first.until);
  const reviews=await page.evaluate(()=>testBreak.reviews);
  assert.equal(reviews.length,1);
  assert.equal(reviews[0].by,a.role);
  assert.match(reviews[0].request,/我已經休息好了/);
  assert.match(reviews[0].request,/小秋/);
  assert.doesNotMatch(reviews[0].request,/PRIVATE-CANARY|海音|context|\[\[手機/);
  await page.evaluate(()=>{testBreak.reply='A [[手機 鎖機=60]]';});
  await q('重新申請').click();
  await lock.getByText(/沒有收到有效回應/).waitFor();
  assert.equal((await state()).until,first.until);
  await page.evaluate(()=>{testBreak.reply='B';});
  await lock.locator('select').selectOption({index:1});
  await q('重新申請').click();
  await idle();
  assert.match(await page.evaluate(()=>testBreak.reviews.at(-1).request),/有事需要處理/);
  assert.equal(await turn(a),true);
  await waitLock();
  await page.setViewportSize({width:320,height:568});
  await q('申請解鎖').click();
  await page.waitForFunction(()=>{
    const form=document.querySelector('.ywp-break.on'),ask=form?.querySelector('[data-k=ask]');
    if(!ask)return false;
    const r=ask.getBoundingClientRect(),footer=form.querySelector('.ywp-break-exit').getBoundingClientRect();
    return r.height>=44&&r.bottom<=footer.top+1&&footer.bottom<=innerHeight+1&&
      document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===ask;
  });
  await page.evaluate(()=>{testBreak.reply='wait';});
  await q('送出申請').click();
  await page.waitForFunction(()=>testBreak.resume);
  assert.equal(await q('等待回應中…').isDisabled(),true);
  await shot('lock-small');
  await q('立即退出').click();
  await idle();
  assert.equal(await page.evaluate(()=>testBreak.signal.aborted),true);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await turn(a),true);
  await waitLock();
  const last=await state();
  await page.evaluate(()=>testBreak.resume('A'));
  await page.waitForTimeout(100);
  assert.equal((await state()).at,last.at);
  await q('退出並撤銷此角色授權').click();
  await idle();
  assert.deepEqual(await page.evaluate(a=>[YWPhoneAgent.breakInfo(a.role).enabled,YWPhoneAgent.settings.lockCount.n],a),[false,3]);
  await page.evaluate(a=>YWPhoneAgent.setBreak(a.role,1),a);
  assert.equal(await turn(a),false);
  assert.equal(await state(),null);
  await page.evaluate(()=>YWPhoneAgent.save({lockPerDay:8}));
  // Only the completed generation may activate the lock. A grant revoked or
  // replaced while the model is working must invalidate its pending suggestion.
  assert.equal(await page.evaluate(async a=>{
    const ag=YWPhoneAgent, chat=testBreak.Xn(YWVecMemApp.db,a.chat);
    const old=ag.prepareBreak(chat,a.role);
    await ag.setBreak(a.role,0);
    await ag.setBreak(a.role,1);
    old.finish('[[手機 休息=1]]');
    return ag.locked;
  },a),false);
  // Exercise the same message and batch APIs as the chat composer.
  await page.evaluate(async a=>{
    testBreak.text='可以休息一會。[[手機 休息=1]]';
    const root='/api/conversations/'+a.chat;
    await WarmthExtras.local(root+'/messages',{text:'我想休息一下。'});
    await WarmthExtras.local(root+'/burst',{});
  },a);
  await waitLock();
  assert.equal(await page.locator('#wos-island .isl:not(.gone) .isl-v:not(.out)').filter({hasText:'休息'}).count(),0);
  await q('申請解鎖').click();
  // Speed up just the review timeout; the normal timer must keep its deadline.
  const deadline=(await state()).until;
  await page.evaluate(()=>{
    const timer=window.setTimeout;
    window.setTimeout=(fn,ms,...a)=>timer(fn,ms===25000?350:ms,...a);
    testBreak.reply='wait';
    testBreak.timer=timer;
  });
  await q('送出申請').click();
  await lock.getByText(/等待逾時/).waitFor();
  assert.equal(await page.evaluate(()=>{window.setTimeout=testBreak.timer;return testBreak.signal.aborted;}),true);
  assert.equal((await state()).until,deadline);
  await page.evaluate(()=>{testBreak.resume('A');testBreak.baseTime=Date.now;Date.now=()=>testBreak.baseTime()+65000;});
  await idle();
  await page.evaluate(()=>{Date.now=testBreak.baseTime;});
  assert.equal(await turn(a),true);
  await waitLock();
  await page.evaluate(a=>YWPhoneAgent.setPerm(a.role,'lock',false),a);
  await idle();
  assert.equal(await page.evaluate(a=>YWPhoneAgent.breakInfo(a.role).enabled,a),false);
  // Test locks and curfews must never present an AI review or accept a role unlock.
  assert.equal(await page.evaluate(a=>YWPhoneAgent.testLock(a.role).ok,a),true);
  await page.locator('.ywp-lock.on [data-k="hold"]').waitFor();
  assert.equal(await lock.count(),0);
  assert.equal(await page.evaluate(async a=>{
    const result=await YWPhoneActions.run('unlockPhone',{},{by:a.role});
    YWPhoneAgent.unlock();
    return result.ok;
  },a),false);
  await page.evaluate(a=>YWPhoneAgent.setBreak(a.role,1),a);
  assert.equal(await turn(a),true);
  await waitLock();
  const reload=await state();
  await page.evaluate(async()=>{await __yuwenLocal.flush();});
  // This loopback fixture serves files only. Reopen the entry document in this tab.
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await waitLock();
  assert.equal((await state()).until,reload.until);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('yw_phone_v1')).lock),null);
  assert.equal(await page.evaluate(()=>document.querySelector('.ywp-break .ywp-break-card strong').textContent),'小秋');
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  await idle();
  assert.equal(await page.evaluate(()=>!!document.querySelector('[data-ywp-inert]')),false);
  console.log('✓ Chat composer, expired grant, timeout, expiry, legacy controls, reload, account exit and focus restoration');

  assert.deepEqual(errors,[]);
  console.log('✓ Private AI turn, per-role opt-in, limits, approval, decline, no model, bad response, privacy, late reply, exit, revocation');
} catch(e) {
  await shot('lock-error');
  console.error('Browser errors',errors);
  throw e;
} finally {await browser.close();srv.close();}
