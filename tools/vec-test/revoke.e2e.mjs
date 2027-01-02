// Exercise the local app's background readers with a recording model.
// Work scheduling is deterministic. The production selectors, prompt
// builders, diary records, API flags and SQLite filters are real.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  // Diary helpers now belong to the role module. Expose them only in
  // this isolated browser, after the router bound them to the active save.
  await page.route('**/yw-role-routes.mjs*',async route=>{
    const response=await route.fetch();
    const source=await response.text();
    const bind=/^export function create\(A, \{[^\n]+\}\) \{$/m;
    assert.match(source,bind);
    const body=source.replace(bind,line=>line+'\n  Object.assign(window.readLab,{QRA,Qb,hRA});');
    await route.fulfill({response,body});
  });
  await page.route('**/index.app.js*',async route=>{
    const response=await route.fetch();
    const extension=`
    window.readLab={sc,zA,Kl,ywRecallRows,PeA,om,ywTidyCands,n0A,e0A,qpA,VpA,AyA,ywRecallGuard,
      Wo,ywDayRaw,sm,ywDreamTurn,
      readersLeft(e){return typeof ywMemoryReaders==="undefined" ? -1 : (ywMemoryReaders.get(e.db)?.size||0)+ywReaderStops.size;},
      async life(app,id,what){
        const ch=zA(app.db,id),t=app.data.tuning.inner;
        const originals={jn,db}, results={effects:0};
        let first=true;
        try {
          // Only provide the trigger and collect the resulting write. A
          // clock-dependent trigger must not make this test silently skip.
          if(what==='dream'){
            jn=(e,cid,read)=>{
              if(first){
                first=false;
                return {out:{plan:{depth:Object.keys(t.dream.dreamMaxChars)[0],at:e.now().getTime()},
                  images:[],name:ch.name,persona:''}};
              }
              results.effects++;
              const w={doc:{dreams:[]}};
              return {w,out:read(w)};
            };
            await PwA(app,id);
          }else{
            db=()=>{
              if(first){first=false;return {previous:null,awareness:''};}
              results.effects++;
              return null;
            };
            await TxA(app,ch);
          }
          return results.effects;
        }finally{jn=originals.jn;db=originals.db;}
      },
      thought(e,id,pool){
        const tune=e.data.tuning.inner.thoughts;
        return XpA(ywThoughtCandidates(e,id,pool,tune),tune);
      },
      opener(e,id,pool){
        const run=jn;
        try {
          jn=(ctx,c,fn)=>({out:fn({ctx,ch:zA(ctx.db,c),doc:{thoughts:pool},now:ctx.now().getTime(),t:ctx.data.tuning.inner})});
          return AyA(e,id);
        }finally{jn=run;}
      }
    };`;
    await route.fulfill({response,body:await response.text()+extension});
  });
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'scope_reader',login:'tester',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.readLab&&window.YWVecMemApp&&window.ywMind?.pm&&window.WarmthOS?.homeReady,null,{timeout:45000});
  assert.equal(await page.evaluate(async()=>{
    const r=await fetch('/api/characters/absent/life');
    return r.status===404 && [readLab.QRA,readLab.Qb,readLab.hRA].every(f=>typeof f==='function');
  }),true);
  const result=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,f=readLab;
    const day='2026-12-17',now=new Date(day+'T21:30:00').getTime();
    app.now=()=>new Date(now);
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    YWVecMem.setCfg({mode:'local'});
    const facts='星槐圖書館是星期五的讀書會地點';
    const todo='閱讀筆記還要裝訂';
    const tune=app.data.tuning.inner.thoughts;
    const modes=['active','off','ignored','recalled','sealed','sealedKeep','foreign','pending','archived','outdated','dream','deleted','visit','broken','wrongBranch'];
    const project='我們一起完成了週末展出的星軌手冊';
    const seed=(role,mode,sourceText=facts)=>{
      const source='src_'+role,room='r_'+role;
      const at=now-60000;
      db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)",role,'閱讀者',
        JSON.stringify({proactiveOff:true,memoryPrefs:{longTerm:mode!=='off'}}),at,at);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,?,?)",room,
        JSON.stringify([mode==='foreign'?'someone_else':role]),JSON.stringify(mode==='sealed'?{sealAt:now}:mode==='sealedKeep'?{sealAt:now,sealMem:true}:{}),at);
      const meta=mode==='broken'?'{':JSON.stringify(({ignored:{noMem:at},recalled:{recalled:true},visit:{visit:'elsewhere'}})[mode]||{});
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at) VALUES(?,?,'user','text',?,?,?,?)",
        source,room,sourceText,meta,at,mode==='deleted'?now:null);
      if(mode==='wrongBranch'){
        db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES(?,?,1,?)",'turn_'+role,room,at);
        db.run("UPDATE messages SET turn_id=?,variant=0 WHERE id=?",'turn_'+role,source);
      }
      db.run("INSERT INTO memories(id,character_id,kind,content,importance,state,source_message_id,created_at,retracted_at,superseded_by) VALUES(?,?,?,?,4,?,?,?,?,?)",
        'fact_'+role,role,mode==='dream'?'dream':'fact',sourceText,mode==='pending'?'待你同意':'',source,at,mode==='archived'?now:null,mode==='outdated'?'later':null);
      db.run("INSERT INTO unresolved(id,character_id,content,created_at,source_message_id) VALUES(?,?,?,?,?)",
        'question_'+role,role,todo,at-30*864e5,source);
    };
    const flag=async(role,on)=>{
      const r=await fetch('/api/messages/src_'+role+'/flag',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({noMem:on})});
      if(!r.ok)throw Error('flag '+r.status);
    };
    const prefs=(role,on)=>f.sc(app,role,{data:{memoryPrefs:{longTerm:on}}});
    const calls=[];
    let hook=null;
    app.llm.get=()=>({name:'fixture',stream:async input=>{
      const prompt=JSON.stringify(input);
      calls.push({tag:input.tag||'task',fact:prompt.includes(facts),loop:prompt.includes(todo),answer:prompt.includes('標準答案：星槐圖書館')});
      if(hook)await hook(input);
      if(input.mock?.kind==='diary')return '平靜\n下課後我借了一本書。';
      if(input.mock?.kind==='schedule')return JSON.stringify(['08:00','11:00','16:00'].map(time=>({time,activity:'借書'})));
      return JSON.stringify({question:'每星期在哪裡讀書？',answer:'星槐圖書館',dream:'看到一艘紙船',image:'小船',
        correct:true,retag:[{ref:'m1',kind:'event'}],resolve:[{ref:'u1'}]});
    }});
    // Exercise the shipped archive module and request boundary for both phases.
    async function tidy(id,plan){
      const path='/api/characters/'+encodeURIComponent(id)+'/memories/tidy'+(plan?'/apply':'');
      const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(plan?{planId:plan.planId,accept:plan.items.map(x=>x.id)}:{})});
      const result=await res.json();
      if(!res.ok)throw Error(result.error||String(res.status));
      return result;
    }
    const pool=(raw,link)=>{
      const empty={fleeting:[],lingering:[],steppedAt:now,seq:0};
      const p=f.VpA(empty,{...raw,intensity:1,sourceId:link},now,tune);
      return f.qpA(p,now,tune);
    };
    const scope={};
    for(const mode of modes){
      const id='role_'+mode;
      seed(id,mode);
      const topics=await f.PeA(app,id,{});
      // The initiative filter accepts completed collaborations. It must
      // never turn a private fact or unfinished task into an opener.
      const shared='work_'+mode;
      seed(shared,mode,project);
      const openings=await f.PeA(app,shared,{});
      const candidates=f.ywTidyCands(app,id);
      const thought=pool(f.n0A(facts,tune),'fact_'+id);
      const question=pool(f.e0A({text:todo,at:now-30*864e5},now,tune),'question_'+id);
      calls.length=0;
      await f.Wo(app,id,new Date(day+'T12:00:00'),{regen:true});
      const calendar=calls.length===1&&calls[0].loop;
      const daySent=calls.length===1;
      const dreamWrites=await f.life(app,id,'dream');
      const selfWrites=await f.life(app,id,'self');
      const diary=await f.QRA(app,id,day,f.om(app,id));
      const asked=calls.some(c=>c.tag==='diary'&&c.fact)||!!diary;
      const before=calls.length;
      const entry=await f.sm(app,id,day);
      const composed=calls.length===before+1 && calls.at(-1).tag==='diary' && entry?.src==='ai';
      scope[mode]={
        recall:f.ywRecallRows(app,id).some(m=>m.content===facts),
        collaboration:openings.some(x=>x.kind==='memory'&&x.seed.includes(project)),
        privateTopic:topics.some(x=>x.seed?.includes(facts)),
        tidy:candidates.mems.some(x=>x.content===facts),
        hook:topics.some(x=>x.seed?.includes(todo)),
        tidyHook:candidates.loops.some(x=>x.content===todo),calendar,
        thought:!!f.thought(app,id,thought),reminder:!!f.thought(app,id,question),
        dream:calls.some(c=>c.tag==='dream'&&c.fact),
        self:calls.some(c=>c.tag==='self'&&c.fact),
        diary:asked,entry:composed&&calls.at(-1).fact,
        checked:composed&&daySent&&calls.some(c=>c.tag==='dream')&&calls.some(c=>c.tag==='self')&&dreamWrites===1&&selfWrites===1
      };
    }
    const role='role_active';
    const active=pool(f.n0A(facts,tune),'fact_'+role);
    const wrong=pool(f.n0A(facts,tune),'fact_role_foreign');
    const personal=pool({text:'今天在畫室寫生',source:'interest',theme:'寫生'});
    const privatePool={...active,lingering:[...active.fleeting,...pool({text:todo,source:'reflection'}).fleeting],
      fleeting:pool(f.e0A({text:todo,at:now-30*864e5},now,tune),'question_'+role).fleeting};
    const safeTopic=!f.opener(app,role,privatePool) &&
      f.opener(app,role,{...privatePool,fleeting:personal.fleeting})?.seed.includes('寫生') &&
      f.opener(app,role,pool({text:'畫了海報',source:'activity'}))?.seed.includes('海報');
    const remembered=f.om(app,role).quiz[day];
    const profile=!!remembered;
    await flag(role,true);
    calls.length=0;
    const held=await f.QRA(app,role,day,f.om(app,role));
    const afterFlag=!held&&!calls.some(c=>c.fact)&&!f.thought(app,role,active);
    await flag(role,false);
    const afterRestore=!!f.thought(app,role,active)&&!f.thought(app,role,wrong);
    const untouched=!!f.thought(app,role,personal);
    const request=async(path,body,method='POST')=>{
      const res=await fetch(path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(body||{})});
      if(!res.ok)throw Error(path+' status '+res.status);
    };
    const changeSource=async(id,kind)=>{
      if(kind==='offOn'){prefs(id,false);prefs(id,true);return;}
      if(kind==='flag')return flag(id,true);
      if(kind==='other')return flag('role_active',true);
      if(kind==='edit')return request('/api/messages/src_'+id,{text:'天氣晴朗'},'PUT');
      if(kind==='variant')return request('/api/turns/turn_'+id+'/variant',{variant:1});
      if(kind==='session'){
        document.dispatchEvent(new CustomEvent('yw:writer-paused'));
        return;
      }
      // 封檔有兩種：那段的長期記憶一起收起來（seal），或還想得起來（sealKeep，畫面上的預設）。
      if(kind==='seal'||kind==='sealKeep')return request('/api/messages/src_'+id+'/seal',{mem:kind==='sealKeep'});
      return request('/api/messages/src_'+id+'/'+kind);
    };
    const prepare=async(id,kind)=>{
      seed(id,'active');
      if(kind==='variant'){
        db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES(?,?,0,2,?)",'turn_'+id,'r_'+id,now);
        db.run("UPDATE messages SET turn_id=?,variant=0 WHERE id=?",'turn_'+id,'src_'+id);
      }
    };
    const late=[];
    for(const what of ['dream','self','diary','tidy','schedule','answer','entry']){
      for(const change of ['offOn','flag','recall','seal','edit','variant','session']){
        const actor='late_'+what+'_'+change;
        await prepare(actor,change);
        if(what==='entry')await f.Wo(app,actor,new Date(day+'T12:00:00'));
        if(what==='answer'){
          await f.QRA(app,actor,day,f.om(app,actor));
          const check=await f.Qb(app,actor,day);
          if(!check.locked||!check.answerable)throw Error('quiz must be locked');
        }
        let aborted=false,started=false,pending;
        hook=input=>pending=(async()=>{
          if(started)throw Error('duplicate model call');
          started=true;
          await changeSource(actor,change);
          // Simulate a provider which still returns an answer after cancellation.
          aborted=input.signal?.aborted===true;
        })();
        calls.length=0;
        let saved=false;
        try{
          if(what==='entry'){
            const result=await f.sm(app,actor,day);
            saved=result?.src==='ai' || !!db.get("SELECT 1 FROM daily WHERE date=? AND ref=? AND kind='diary'",day,actor);
          }else if(what==='diary'){
            const quiz=await f.QRA(app,actor,day,f.om(app,actor));
            saved=!!quiz||!!f.om(app,actor).quiz[day];
          }else if(what==='answer'){
            const answer=await f.hRA(app,actor,day,'完全不相符');
            const cache=f.om(app,actor);
            saved=!!answer.correct||!!answer.entry||cache.opened.includes(day)||!!cache.attempts;
          }else if(what==='tidy'){
            try {saved=!!(await tidy(actor))?.planId;}
            catch(e) {if(e.name!=='AbortError'&&!/變動|中止|停止|過期/.test(e.message))throw e;}
          }else if(what==='schedule'){
            try {await f.Wo(app,actor,new Date(day+'T12:00:00'),{regen:true});}
            catch(e){if(e.name!=='AbortError'&&![409,499].includes(e.scheduleStatus))throw e;}
            await pending;
            saved=!!f.ywDayRaw(db,actor,day);
          }else saved=!!(await f.life(app,actor,what));
        }finally{hook=null;}
        const once=calls.length===1&&(what==='schedule'?calls[0].loop:what==='answer'?calls[0].answer:calls[0].fact);
        late.push({what,change,started,aborted,saved,once});
      }
    }
    const checks={};
    const inspect='controls';
    seed(inspect,'active');
    const earlier=f.om(app,inspect);
    hook=async()=>{
      await changeSource(inspect,'other');
      db.setSetting('diarylock:'+inspect,{quiz:{},attempts:{day,wrong:1},opened:['2026-11-01']});
    };
    const quiz=await f.QRA(app,inspect,day,earlier);
    hook=null;
    const saved=f.om(app,inspect);
    checks.isolated=!!quiz && saved.attempts?.wrong===1 && saved.opened.includes('2026-11-01');
    calls.length=0;
    const reread=await f.QRA(app,inspect,day,saved);
    checks.reused=!!reread&&reread.q===quiz.q&&calls.length===0;
    const before=f.n0A(facts,tune,'fact_'+inspect);
    const pool1=f.VpA({fleeting:[],lingering:[],steppedAt:now,seq:0},{...before,intensity:1},now,tune);
    checks.tagged=!!f.thought(app,inspect,f.qpA(pool1,now,tune))&&!f.thought(app,inspect,pool(before,null));
    db.run("UPDATE memories SET content='讀書會已改到校園' WHERE id=?",'fact_'+inspect);
    await f.QRA(app,inspect,day,saved);
    checks.edited=!f.thought(app,inspect,pool1)&&calls.length===1&&!calls[0].fact;
    for(const state of ['active','flag','off','seal','sealKeep','variant']){
      const id='apply_'+state;
      await prepare(id,state);
      const plan=await tidy(id);
      if(state==='off')prefs(id,false);
      else if(state!=='active')await changeSource(id,state);
      const done=await tidy(id,plan);
      const row=db.get("SELECT kind FROM memories WHERE character_id=?",id);
      const closed=db.get("SELECT closed_at FROM unresolved WHERE character_id=?",id);
      checks['apply_'+state]=plan.items.length===2 && (state==='active'||state==='sealKeep'
        ? done.done===2 && row.kind==='event' && !!closed.closed_at
        : done.done===0 && done.skipped.length===2 && row.kind==='fact' && !closed.closed_at);
    }
    // Stored dream fragments are opt-in and belong to a single role.
    // Pausing memory must not consume one of the fragment's mentions.
    const roleDream='dream_reader';
    seed(roleDream,'active');
    const clip='橋下漂著四隻藍色紙船';
    const stamp=Date.now(),story={id:'d1',cid:roleDream,at:stamp,upd:stamp,world:{name:'月港',me:'路人',ta:'記者'},
      msgs:[{id:'m',r:'a',t:'夜色',at:stamp}],woke:{title:'月港',ta:clip,text:'夜色',at:stamp,keep:false}};
    const shelf=YWDream.load();
    shelf.dreams.push(story);
    if (!YWDream.attach(story,f.zA(db,roleDream)) || !YWDream.save(shelf).ok || !YWDream.remember(story).ok)
      throw Error('dream fixture');
    const dreamNote=async id=>{
      const turn=f.ywDreamTurn(app,{id:'r_'+id},f.zA(db,id));
      if (!turn) return false;
      try {
        turn.start();
        return await turn.stream({stream:async input=>input.context.includes(clip)},{context:turn.text});
      } finally { turn.close(); }
    };
    const mentions=()=>YWDream.load().mem[roleDream]?.[0]?.turns;
    checks.dreamOptIn=await dreamNote(roleDream) && !await dreamNote('controls') && mentions()===1;
    prefs(roleDream,false);
    checks.dreamPaused=!await dreamNote(roleDream) && mentions()===1;
    prefs(roleDream,true);
    checks.dreamResume=await dreamNote(roleDream) && mentions()===2;
    YWDream.forget(roleDream,'d1');
    checks.dreamDropped=!await dreamNote(roleDream);

    const blocked='stale_permissions';
    seed(blocked,'active');
    const previous=localStorage.getItem('yowen_session');
    calls.length=0;
    try {
      localStorage.setItem('yowen_session',JSON.stringify({id:'switched_user',login:'other'}));
      const topics=await f.PeA(app,blocked,{});
      const dream=await f.life(app,blocked,'dream');
      const self=await f.life(app,blocked,'self');
      const question=await f.QRA(app,blocked,day,f.om(app,blocked));
      const entry=await f.sm(app,blocked,day);
      let planned=false;
      try {planned=!!(await tidy(blocked))?.planId;} catch {}
      checks.inactive=!topics.length && !dream && !self && !question && entry?.src!=='ai' && !planned && calls.length===0;
    } finally {localStorage.setItem('yowen_session',previous);}

    const closing='closing_task';
    seed(closing,'active');
    let closed, signal;
    hook=input=>{
      signal=input.signal;
      return closed=request('/api/unresolved/question_'+closing+'/close');
    };
    try {
      await f.Wo(app,closing,new Date(day+'T12:00:00'),{regen:true});
    } catch(e){if(e.name!=='AbortError'&&![409,499].includes(e.scheduleStatus))throw e;}
    finally{hook=null;}
    await closed;
    checks.closed=signal?.aborted===true&&!f.ywDayRaw(db,closing,day)&&
      !!db.get("SELECT closed_at FROM unresolved WHERE id=?",'question_'+closing)?.closed_at;
    checks.released=f.readersLeft(app)===0;
    return {scope,cache:{profile,safeTopic,afterFlag,afterRestore,untouched,...checks},late};
  });
  console.log(JSON.stringify({browser:browser.version(),...result,errors}));
  assert.deepEqual(errors,[]);
  for(const [mode,row] of Object.entries(result.scope)){
    // 封檔但記憶留著（sealedKeep）：和平常一樣想得起來，只有當天日記不再讀那段原文。
    const yes=mode==='active'||mode==='sealedKeep';
    const loop=yes||mode==='dream';
    assert.deepEqual(row,{recall:yes,collaboration:yes,privateTopic:false,tidy:yes,hook:false,tidyHook:loop,calendar:loop,thought:yes,reminder:loop,
      dream:yes,self:yes,diary:yes,entry:mode==='active'||mode==='dream',checked:true},mode);
  }
  assert.ok(Object.values(result.cache).every(Boolean),JSON.stringify(result.cache));
  assert.equal(result.late.length,49);
  assert.ok(result.late.every(x=>x.started&&x.once&&x.aborted&&!x.saved),JSON.stringify(result.late));
  console.log('✓ 15 種來源狀態下，主動話題只回顧可用的共作，不追問私人地點和待辦，夢境、日記和整理建議也核對來源');
  console.log('✓ 角色或出處不符時不重用舊話題和舊問題，保留無關興趣，恢復權限後可重新使用');
  console.log('✓ 夢境停用時不引用、不增加次數。變更帳號後不送出工作，關閉待辦時中斷舊行程');
  console.log('✓ 七種讀取工作 × 七種權限或來源變更，每次只送出一次，晚到回覆不會寫入，日記不會解鎖或扣次');
}finally{
  await browser.close();
  srv.close();
}
