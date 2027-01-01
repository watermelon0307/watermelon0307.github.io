// Check real chat drafts and reading positions in an isolated account with real SQLite and IndexedDB.
// No provider, network, existing profile or production data is required.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

// ROOM_CASE can be hint, media, photos, batch, access, lifecycle, visit, historySwitch, previews, routing, effects, motion, first, settings, panels, editFocus, display, sendRecovery, styles, burst, delivery, voice, wallet, receipt, affection, videos, notices, stickers, sizing, scroll, windowed, oversize, branches, branchUI, search, many, inbox, inboxMany, submit, rooms, tab or local. ROOM_BASELINE=1 records missing data in a pre-fix build.
const cases=process.env.ROOM_CASE?[process.env.ROOM_CASE]:['scroll','rooms','tab','local'];
const baseline=process.env.ROOM_BASELINE==='1';
const report={crashes:[],errors:[]};
for(const mode of cases) {
  assert.ok(['hint','removals','switcher','access','lifecycle','visit','historySwitch','previews','routing','effects','motion','first','settings','panels','editFocus','display','sendRecovery','styles','burst','delivery','voice','wallet','receipt','videos','photos','consent','batch','media','notices','affection','stickers','sizing','scroll','windowed','oversize','branches','branchUI','search','many','inbox','inboxMany','submit','rooms','tab','local'].includes(mode));
  await verify(mode);
}
if(process.env.ROOM_OUT) writeFileSync(process.env.ROOM_OUT,JSON.stringify(report,null,2)+'\n');
assert.deepEqual(report.errors,[]);
if (report.rooms) {
  assert.equal(report.rooms.drafts,20);
  if(!baseline){
    assert.equal(report.rooms.saved,20);
    assert.equal(report.rooms.reading,20);
    assert.equal(report.rooms.input.savedBeforeReturn,report.rooms.input.count);
  }
}
if (!baseline) for(const c of report.crashes)assert.ok(c.latest && c.groupLatest);

async function verify(mode) {
  const mobileTouch=mode==='switcher' || mode==='display' && process.env.DISPLAY_TOUCH==='1';
  const {browser,context,page,base,srv}=await localBrowser(undefined,[],{mobileTouch,persistentWebKit:mode==='videos',desktopWebKit:mode==='photos' || mode==='scroll' || mode==='wallet'});
  try {
    if(mode==='settings' || mode==='voice' || mode==='wallet' || mode==='affection' || mode==='stickers') {
      if(mode==='settings')await page.setViewportSize({width:1180,height:700});
      await page.addInitScript(()=>{
        Object.defineProperty(navigator,'languages',{value:['zh-CN']});
        Object.defineProperty(navigator,'language',{value:'zh-CN'});
      });
    }
    if(mode==='first'||mode==='delivery'||mode==='voice')await (await import('./chat-delivery.mjs')).installDeliveryTest(page);
    if (mode==='videos') await (await import('./chat-video-sweep.mjs')).installSweep(page);
    if (mode==='photos') await (await import('./chat-photos.mjs')).installPhotoProbe(page);
    page.on('pageerror',e=>report.errors.push(e.message));
    await page.addInitScript(()=>{
      if(window!==top)return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      Object.defineProperty(navigator,'deviceMemory',{value:8});
      Object.defineProperty(navigator,'connection',{value:null});
      localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:true}));
      sessionStorage.setItem('warmth.intro.session','1');
      for(const [key,value] of Object.entries({
        'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
        yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
      }))localStorage.setItem(key,value);
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    report.engine=browser.version();
    const lifecycle=mode==='lifecycle'?await import('./chat-lifecycle.mjs'):null;
    const empty=lifecycle?await lifecycle.emptyInbox(page):null;
    const roster=Number(process.env.INBOX_ROSTER||70);
    if(mode==='inboxMany')assert.ok(Number.isInteger(roster)&&roster>=70&&roster<=1000);
    await page.evaluate(async count=>{
      const {db,now}=YWVecMemApp,at=now().getTime()-120000;
      db.setSetting('yw:initMode','none');
      db.setSetting('angel:sim',false);
      db.tx(()=>{
        for(let i=1;i<=count;i++){
          const id='reader_'+i,cid='room_'+i;
          db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
            id,'會話角色 '+i,JSON.stringify({proactiveOff:true}),at+i,at+i);
          db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
            cid,JSON.stringify([id]),at+150,at+150,at);
          if(count>=100){
            db.run(`WITH RECURSIVE seq(j) AS (VALUES(1) UNION ALL SELECT j+1 FROM seq WHERE j<150)
              INSERT INTO messages(id,conversation_id,sender,kind,content,created_at)
              SELECT ?||j,?,?,'text',?||j||' 號訊息',?+j FROM seq`,
              'read_'+i+'_',cid,id,'第 '+i+' 間 · ',at);
          } else for(let j=1;j<=150;j++){
            db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
              'read_'+i+'_'+j,cid,id,'第 '+i+' 間 · '+j+' 號訊息',at+j);
          }
        }
      });
      await __yuwenLocal.flush();
    },mode==='inboxMany'?roster:20);
    if(lifecycle)return await lifecycle.lifecycle(page,empty,select);
    if(mode==='branches')return await (await import('./chat-branches.mjs')).verifyBranches(page,baseline);
    if(mode==='batch')return await (await import('./chat-batch.mjs')).verifyPictureBatch(page);
    async function openMain() {
      await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
      await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor({timeout:30000});
      const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
      await frame.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.room_20,null,{timeout:20000});
      return frame;
    }
    async function select(frame,n){
      await frame.evaluate(n=>{ WOS.instance().__openConv('room_'+n); },n);
      await frame.waitForFunction(n=>{
        const i=WOS.instance(),rows=i.state.threads?.[i.state.who];
        return i.__viewingConv?.()==='room_'+n && rows?.at(-1)?.sid==='read_'+n+'_150' &&
          !!document.querySelector('#draft') && document.querySelectorAll('#msglist .xp-bub').length>1;
      },n,{timeout:16000});
    }

    async function switchRooms(frame) {
      const timing=[];
      const expected=[];
      const perf={switches:[],turns:[],saved:0,drafts:0,reading:0};
      await frame.evaluate(()=>{
        window.readAnchor=(sid)=>{
          const el=document.querySelector('#msglist'),inst=WOS.instance(),list=inst.state.threads[inst.state.who];
          const bounds=el.getBoundingClientRect();
          for(const cell of el.querySelectorAll('[data-xmid]')) {
            const rect=(cell.closest('.cr-row')||cell).getBoundingClientRect();
            if (!rect.height || rect.bottom<=bounds.top+2 || rect.top>=bounds.bottom) continue;
            const m=list.find(r=>String(r.id)===cell.dataset.xmid);
            if(m?.sid && (!sid || sid===m.sid))return {sid:m.sid,offset:(rect.top-bounds.top)/(bounds.height/el.offsetHeight)};
          }
          return null;
        };
        window.roomPositions=()=>JSON.parse(sessionStorage.getItem('warmth.local.chat.positions.v1')||'[]');
      });
      for (let n=1;n<=20;n++) {
        await select(frame,n);
        await frame.waitForFunction(()=>WOS.chatScroll?.state().stick && Math.abs(WOS.chatScroll.state().gap)<3);
        const r=await frame.evaluate(async n=>{
          const turn=()=>new Promise(r=>requestAnimationFrame(()=>r(performance.now())));
          const i=WOS.instance(),conv='room_'+n;
          if(document.querySelector('#draft').value!==''||i.state.draft!=='')throw Error('Unexpected text in another room');
          const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
          const samples=[];
          const key='yw.tabDraft.'+JSON.stringify([WOS.draftOwner(),'direct',conv]);
          let text='';
          for(const ch of '換房測試 '+n){
            // A render may replace the textarea between frames. Dispatch to
            // the current field, checking that no previous character was lost.
            const input=document.querySelector('#draft');
            if(!input || input.value!==text || i.state.draft!==text)
              throw Error('Room '+n+' lost input before character '+(text.length+1));
            const begin=performance.now();
            set.call(input,text+=ch);
            input.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:ch}));
            const ms=performance.now()-begin;
            if(i.state.draft!==text)throw Error('Room '+n+' input missing at character '+text.length);
            const saved=sessionStorage.getItem(key)===text;
            const t=await turn();
            samples.push({handler:+ms.toFixed(2),nextFrame:+(t-begin).toFixed(2),saved});
          }
          const box=document.querySelector('#msglist');
          WOS.chatScroll.release();
          box.scrollTop-=329+47*(n%6);
          const anchor=readAnchor();
          const start=performance.now();
          // A link or notification can switch chats before either scrollend or the capture timeout.
          if(!i.__openConv('room_'+(n%20+1)))throw Error('Next room unavailable');
          const switchMs=+(performance.now()-start).toFixed(2);
          const stored=roomPositions().find(x=>x.id===conv);
          return {anchor,samples,switchMs,saved:stored?.sid===anchor?.sid && Math.abs(stored.offset-anchor.offset)<1};
        },n);
        assert.ok(r.anchor?.sid.startsWith('read_'+n+'_'),JSON.stringify([n,r.anchor]));
        expected.push(r.anchor);
        timing.push(...r.samples);
        perf.switches.push(r.switchMs);
        if(r.saved)perf.saved++;
      }
      const stored=await frame.evaluate(()=>roomPositions());
      assert.ok(stored.every(x=>Object.keys(x).sort().join()==='depth,id,offset,sid'));
      for(let n=1;n<=20;n++){
        await select(frame,n);
        const entry=await frame.evaluate(async ({n,expected,stored})=>{
          const text='換房測試 '+n;
          const ok=()=>document.querySelector('#draft').value===text&&WOS.instance().state.draft===text;
          const draft=ok();
          let anchor=null,first=null,alignment=null,reading=false;
          // Enter restores an evicted conversation asynchronously and aligns to the measured row.
          for(let frame=0;frame<(stored?32:3);frame++){
            await new Promise(requestAnimationFrame);
            // A few pixels of the previous bubble can cross the 2 px
            // cutoff when a transition ends. Measure the saved message
            // itself. If the first bubble changed, require subpixel drift.
            first=readAnchor();
            const same=first?.sid===expected.sid;
            anchor=same?first:readAnchor(expected.sid);
            alignment=anchor?Math.abs(anchor.offset-expected.offset):null;
            reading=alignment!==null&&alignment<(same?5:1)&&!WOS.chatScroll.atLatest();
            if(reading && frame>3)break;
          }
          return {n,draft:draft&&ok(),reading,delta:alignment===null?null:+alignment.toFixed(2),sid:anchor?.sid,first:first?.sid,expected:expected.sid};
        },{n,expected:expected[n-1],stored:stored.some(s=>s.id==='room_'+n)});
        if(entry.draft)perf.drafts++;
        if(entry.reading)perf.reading++;
        perf.turns.push(entry);
      }
      const stats=name=>{
        const values=timing.map(r=>r[name]).sort((a,b)=>a-b);
        const p=q=>values[Math.ceil(values.length*q)-1];
        return {p50:p(.50),p95:p(.95),p99:p(.99),max:p(1)};
      };
      perf.input={count:timing.length,savedBeforeReturn:timing.filter(s=>s.saved).length,
        handler:stats('handler'),nextFrame:stats('nextFrame'),samples:timing};
      console.log('switch results',perf.saved,perf.drafts,perf.reading,perf.input.savedBeforeReturn,perf.input.nextFrame);
      return perf;
    }
    async function crash(frame,local) {
      const draft=frame.locator('#draft');
      await select(frame,1);
      await frame.evaluate(local=>{ if (local) WOS.localDrafts(true); },local);
      assert.equal(await frame.evaluate(()=>WOS.localDrafts()),local);
      const text=local?'本機恢復 甲':'分頁恢復 甲';
      await draft.fill(text);
      await frame.evaluate(text=>{
        window.groupDraft=WOS.draftStore('group',2000);
        groupDraft.set('group_fault',text);
      },text);
      await frame.waitForFunction(text=>WOS.instance().state.draft===text,text);
      await page.waitForTimeout(350);
      // Crash the disposable Chromium renderer at the last input event.
      // There is no pagehide, close, or normal reload before the interruption.
      const session=await context.newCDPSession(page);
      // Playwright discards its interception session when the renderer exits.
      // Keep this test on loopback throughout the crash and the reload.
      session.on('Fetch.requestPaused',({requestId,request})=>{
        void (new URL(request.url).origin===base
          ? session.send('Fetch.continueRequest',{requestId})
          : session.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})).catch(()=>{});
      });
      await session.send('Fetch.enable');
      await context.unrouteAll();
      await session.send('Page.enable');
      const event=page.waitForEvent('crash',{timeout:15000});
      await frame.evaluate(text=>{
        groupDraft.set('group_fault',text+'丙');
        const input=document.querySelector('#draft');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,text+'乙');
        input.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'乙'}));
        if (WOS.instance().state.draft!==text+'乙') throw Error('輸入尚未被接收');
      },text);
      const a=performance.now();
      void session.send('Page.crash').catch(()=>{});
      await event;
      const elapsed=Math.round(performance.now()-a);
      await session.send('Page.navigate',{url:base+'/index.html?from=intro'});
      void session.send('Runtime.runIfWaitingForDebugger').catch(()=>{});
      // Playwright treats the original page as crashed. Read the restored page through the same CDP session.
      async function until(fn,limit=40000){
        const end=Date.now()+limit;
        let last;
        do{
          const {result,exceptionDetails}=await session.send('Runtime.evaluate',{expression:'('+fn.toString()+')()',returnByValue:true});
          if (result.value) return result.value;
          last=exceptionDetails?.exception?.description;
          await new Promise(ok=>setTimeout(ok,50));
        }while(Date.now()<end);
        throw Error('Recovery timed out '+fn.toString().slice(0,110)+' '+last);
      }
      await until(()=>window.WarmthOS?.homeReady && WarmthOS.visible);
      await until(()=>{WarmthOS.nav('Main.dc.html');return true;});
      await until(()=>{
        const win=document.querySelector('.wos-win.top.ready iframe[src*="Main.dc.html"]')?.contentWindow;
        if(!win?.WOS?.instance()?.__live?.keyOfConv?.room_1)return false;
        win.WOS.instance().__openConv('room_1');
        return true;
      });
      const {actual,state,group,localCopies}=await until(()=>{
        const win=document.querySelector('.wos-win.top.ready iframe[src*="Main.dc.html"]')?.contentWindow;
        const i=win?.WOS?.instance(),draft=win?.document.querySelector('#draft');
        if(i?.__viewingConv?.()!=='room_1'||i.state.threads?.[i.state.who]?.at(-1)?.sid!=='read_1_150'||!draft)return false;
        const group=win.WOS.draftStore('group',2000).get('group_fault');
        return {actual:draft.value,state:i.state.draft,group,
          localCopies:Object.keys(localStorage).filter(k=>k.includes('yw.localDraft.')&&k.includes('room_1')).length};
      });
      const values={local,crashObservedMs:elapsed,latest:actual===text+'乙',prior:actual===text,
        consistent:state===actual,localCopies,groupLatest:group===text+'丙',groupPrior:group===text};
      console.log(JSON.stringify(values));
      assert.equal(values.consistent,true);
      assert.equal(values.localCopies,local?1:0);
      return values;
    }
    if(mode==='branchUI')await page.evaluate(guardVoice=>{
      const db=YWVecMemApp.db;
      const speaker=db.get("SELECT sender FROM messages WHERE conversation_id='room_1' AND sender NOT IN ('user','system') LIMIT 1").sender;
      if(guardVoice){
        db.run("UPDATE messages SET sender=?,kind='voice',content=?,meta='{}' WHERE id='read_1_143'",speaker,'還在準備的語音');
        db.run("UPDATE characters SET data=json_set(data,'$.voice',json(?)) WHERE id=?",JSON.stringify({provider:'fixture',voiceId:'source'}),speaker);
      }
      for (const [n,meta] of [[145,{}],[146,{hidden:true}],[147,{rejected:true}],[148,{error:true}]])
        db.run("UPDATE messages SET sender=?,meta=? WHERE id=?",speaker,JSON.stringify(meta),'read_1_'+n);
      YWVecMemApp.db.run(`INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,meta)
        SELECT 'm_rejected','room_1','user','text','這一則被拒收',created_at,? FROM messages WHERE id='read_1_149'`,
        JSON.stringify({rejected:true}));
    },process.env.CHECK_VOICE_OWNER==='1');
    if(mode==='editFocus'||mode==='branchUI')await page.evaluate(()=>{
      YWVecMemApp.db.run("UPDATE messages SET id='m_read_1_149',sender='user' WHERE id='read_1_149'");
    });
    if(mode==='panels')await page.evaluate(()=>{
      YWVecMemApp.db.run("UPDATE messages SET sender='user' WHERE id='read_1_149'");
    });
    if(mode==='wallet'||mode==='receipt')await page.evaluate(()=>{
      const {db}=YWVecMemApp;
      for(const [room,ywLedger] of [[2,'coins'],[3,'quota']]){
        const detail=YWErr.classify(Object.assign(Error('暫時無法確認扣款，請先查看交易紀錄'),{
          status:503,ywCode:'billing_unknown',ywLedger
        }),{official:true});
        const id='read_'+room+'_150';
        db.run("UPDATE messages SET kind='system',sender='system',content=?,meta=? WHERE id=?",
          detail.title,JSON.stringify(YWErr.meta(detail,'test-turn')),id);
        if(db.get("SELECT kind FROM messages WHERE id=?",id)?.kind!=='system')
          throw Error('pending transaction fixture not saved');
      }
    });
    // Enter through the same shortcut as a notification. On a slow device
    // waiting in the inbox for the driver can legitimately preload Moments
    // before the first room opens. Only time spent in chat is under test here.
    if(mode==='rooms')await page.evaluate(()=>sessionStorage.setItem('wos.openConv','room_1'));
    if (mode==='photos') await (await import('./chat-photos.mjs')).seedPhotos(page);
    const frame=await openMain();
    if(mode==='rooms')await frame.waitForFunction(()=>WOS.instance().__viewingConv?.()==='room_1');
    if (mode==='hint') {
      await (await import('./memory-hint.mjs')).verifyMemoryHint(frame,select);
    } else if (mode==='consent') {
      await select(frame,1);
      await (await import('./chat-photo-consent.mjs')).verifyPhotoConsent(frame);
    } else if (mode==='photos') {
      report.photos=await (await import('./chat-photos.mjs')).verifyPhotos(page,frame,select,baseline);
    } else if(mode==='motion') {
      await select(frame,1);
      await (await import('./chat-motion.mjs')).verifyChatMotion(page,frame);
    } else if(mode==='switcher'){
      await select(frame,1);
      report.switcher=await (await import('./switcher-state.mjs')).verifySwitcher(page,frame);
    } else if(mode==='inboxMany'){
      if(process.env.INBOX_ROSTER)await (await import('./inbox-scale.mjs')).probeInbox(frame,roster);
      else report.inboxMany=await (await import('./search-inbox.mjs')).inboxMany(page,frame);
    } else if(mode==='inbox'){
      report.inbox=await (await import('./search-inbox.mjs')).inbox(page,frame,baseline);
    } else if(mode==='many'){
      report.many=await (await import('./search-many.mjs')).verifyMany(page,frame,baseline);
    } else if(mode==='submit'){
      await select(frame,1);
      report.submit=await (await import('./search-submit.mjs')).searchSubmit(frame);
    } else if(mode==='visit') {
      await (await import('./chat-visit.mjs')).verifyVisit(frame,select);
    } else if(mode==='removals') {
      await select(frame,1);
      await (await import('./chat-removals.mjs')).removalBatch(frame,baseline);
    } else if(mode==='historySwitch') {
      await (await import('./chat-history-switch.mjs')).historySwitch(frame,select);
    } else if(mode==='branchUI') {
      await select(frame,1);
      await (await import('./chat-branch-actions.mjs')).checkBranchActions(page,frame,baseline);
    } else if(mode==='editFocus') {
      await select(frame,1);
      const draft=frame.locator('#draft');
      await draft.fill('留給下一句');
      await frame.waitForFunction(()=>WOS.instance().state.draft==='留給下一句');
      const mine=frame.locator('#msglist .xp-bub[data-xmid]').filter({hasText:'第 1 間 · 149 號訊息'}).first();
      await mine.dispatchEvent('contextmenu');
      const edit=frame.locator('.xm-sheet.in:not(.out) [data-xm=edit]');
      await edit.waitFor();
      // A fast selection happens in the same task as opening the editor.
      // Keep it through the slide-in animation, then replace exactly that text.
      const selected=await edit.evaluate(async button=>{
        button.click();
        const field=WOS.instance().__xmApi.sheet().querySelector('[data-in=t]');
        const initial=document.activeElement===field && field.selectionStart===field.value.length;
        field.focus();
        field.setSelectionRange(0,field.value.length);
        await new Promise(resolve=>setTimeout(resolve,220));
        return {initial,focus:document.activeElement===field,whole:field.selectionStart===0&&field.selectionEnd===field.value.length};
      });
      assert.deepEqual(selected,{initial:true,focus:true,whole:true});
      const sheet=frame.locator('.xm-sheet.in:not(.out)[aria-label="編輯訊息"]');
      await sheet.waitFor();
      await page.keyboard.insertText('重新寫一句');
      assert.equal(await sheet.locator('[data-in=t]').inputValue(),'重新寫一句');
      await sheet.locator('button[data-xm=close]').click();
      assert.equal(await draft.inputValue(),'留給下一句');
      const result=await frame.evaluate(async()=>{
        const i=WOS.instance();
        i.__verify(i.state.who);
        const panel=i.__xmApi.sheet(), field=panel.querySelector('[data-in=vf]');
        const first=document.activeElement===field && field.selectionStart===0 && field.selectionEnd===field.value.length;
        const cancel=panel.querySelector('button[data-xm=close]');
        cancel.focus();
        await new Promise(resolve=>setTimeout(resolve,220));
        const stayed=document.activeElement===cancel;
        i.__xmApi.closeSheet();
        return {first,stayed};
      });
      assert.deepEqual(result,{first:true,stayed:true});
      assert.equal(await draft.inputValue(),'留給下一句');
      assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT content FROM messages WHERE id='m_read_1_149'").content),'第 1 間 · 149 號訊息');
      console.log('✓ Immediate selection, replacement, verification focus, cancellation and the original draft');
    } else if(mode==='settings') {
      await select(frame,1);
      report.settings=await (await import('./settings-return.mjs')).verifySettings(page,frame,baseline);
    } else if(mode==='panels') {
      await select(frame,1);
      report.panels=await (await import('./chat-panels.mjs')).verifyPanels(frame,baseline);
    } else if(mode==='styles') {
      await select(frame,1);
      report.styles=await (await import('./chat-style-scope.mjs')).verifyStyles(frame);
    } else if(mode==='sendRecovery') {
      await select(frame,1);
      report.sendRecovery=await (await import('./chat-send-recovery.mjs')).verifySendRecovery(page,frame);
    } else if(mode==='display') {
      await select(frame,1);
      report.display=await (await import('./chat-display.mjs')).verifyDisplay(page,frame);
    } else if(mode==='burst') {
      await select(frame,2);
      const burst=await import('./chat-burst.mjs');
      report.burst=await burst.verifyBurst(frame,select);
      report.burst.reload=await burst.verifyBurstReload(page,frame,openMain);
    } else if(mode==='previews') {
      await select(frame,1);
      await (await import('./chat-routing.mjs')).verifyPreviews(frame,baseline);
    } else if(mode==='routing') {
      await select(frame,1);
      report.routing=await (await import('./chat-routing.mjs')).verifyRouting(frame,baseline);
    } else if(mode==='effects') {
      await select(frame,1);
      await (await import('./chat-effects.mjs')).verifyEffects(frame);
    } else if(mode==='first') {
      await select(frame,1);
      report.first=await (await import('./chat-first-bubble.mjs')).verifyFirstBubble(frame,baseline);
    } else if(mode==='delivery') {
      await select(frame,1);
      report.delivery=await (await import('./chat-delivery.mjs')).verifyDelivery(page,frame,baseline);
    } else if(mode==='voice') {
      await select(frame,1);
      await (await import('./chat-voice-preferences.mjs')).verifyVoice(page,frame);
    } else if(mode==='affection') {
      await (await import('./chat-affection.mjs')).verifyAffection(page,frame,openMain,baseline);
    } else if(mode==='videos') {
      await (await import('./chat-video-sweep.mjs')).verifySweep(page,frame,openMain);
    } else if(mode==='media') {
      await (await import('./chat-video-store.mjs')).verifyLocalVideo(page,frame,openMain,select);
    } else if(mode==='notices') {
      await select(frame,1);
      await (await import('./chat-notices.mjs')).verifyChatNotices(page,frame);
    } else if(mode==='access') {
      await select(frame,1);
      await (await import('./chat-access.mjs')).verifyAccess(page,frame,select);
    } else if(mode==='stickers') {
      await select(frame,1);
      await (await import('./chat-stickers.mjs')).verifyStickerNames(page,frame,baseline);
    } else if(mode==='receipt') {
      await select(frame,3);
      await (await import('./chat-receipt.mjs')).verifyReceipt(page,frame);
    } else if(mode==='wallet') {
      await select(frame,1);
      await (await import('./chat-wallet.mjs')).verifyWallet(page,frame);
    } else if(mode==='sizing') {
      await select(frame,1);
      report.sizing=await (await import('./chat-sizing.mjs')).verifySizing(page,frame,baseline);
    } else if(mode==='windowed') {
      await select(frame,1);
      await frame.waitForFunction(()=>WOS.chatScroll?.atLatest() && Math.abs(WOS.chatScroll.state().gap)<3);
      await (await import('./chat-scroll.mjs')).verifyWindowed(frame);
    } else if(mode==='oversize') {
      if(process.env.SEARCH_VARIANT!=='focus')await select(frame,1);
      const {verifyLargeSearch}=await import('./search-large.mjs');
      await verifyLargeSearch(page,'room_17',baseline,frame);
    } else if(mode==='scroll' || mode==='search') {
      await select(frame,1);
      await frame.waitForFunction(()=>WOS.chatScroll?.atLatest() && Math.abs(WOS.chatScroll.state().gap)<3);
      // Trusted touch input on Chromium, wheel input on desktop WebKit.
      if(mode==='scroll')report.scroll=await (await import('./chat-scroll.mjs')).verifyScroll(page,frame,baseline);
      if (!baseline) {
        await import('./chat-pages.test.mjs');
        const search=await import('./search.mjs');
        report.longSearch=await search.verifyLongThread(page,'room_17',report.errors);
        report.drawer=await search.verifySearchDrawer(page,frame,'room_17');
      }
    } else if(mode==='rooms') {
      assert.equal(await page.evaluate(()=>WarmthFluid.policy.preload),true);
      report.rooms=await switchRooms(frame);
      const nested='.wos-nest iframe[title="Moments"]';
      report.rooms.preloadedInChat=await frame.locator(nested).count();
      if(!baseline)assert.equal(report.rooms.preloadedInChat,0);
      await frame.evaluate(()=>WOS.instance().setState({view:'inbox'}));
      await frame.waitForFunction(selector=>document.querySelector(selector)?.contentWindow?.WOS?.instance()?.__live!=null,
        nested,{timeout:22000});
      report.rooms.preloadedInList=await frame.locator(nested).count();
      assert.equal(report.rooms.preloadedInList,1);
      if(!baseline){
        const limit=lowMemory=>page.evaluate(lowMemory=>WarmthFluid.save({...WarmthFluid.config,lowMemory}),lowMemory);
        assert.ok(await limit(true));
        assert.equal(await frame.locator(nested).count(),0);
        assert.ok(await limit(false));
        await frame.waitForFunction(selector=>document.querySelector(selector)?.contentWindow?.WOS?.instance()?.__live!=null,
          nested,{timeout:22000});
      }
      await frame.evaluate(()=>{window.fromList=document.querySelector('.wos-nest iframe');WOS.openNested('Moments');});
      await frame.locator('.wos-nest.ready.on').waitFor({state:'visible'});
      assert.equal(await frame.evaluate(()=>window.fromList===document.querySelector('.wos-nest iframe')),true);
      assert.equal(await frame.evaluate(()=>WOS.closeNested()),true);
      if(!baseline){
        assert.ok(await page.evaluate(()=>WarmthFluid.save({...WarmthFluid.config,lowMemory:true})));
        assert.equal(await frame.evaluate(()=>window.fromList===document.querySelector('.wos-nest iframe')),true);
        assert.ok(await page.evaluate(()=>WarmthFluid.save({...WarmthFluid.config,lowMemory:false})));
      }
      // Reclaim a parked real chat by reducing the budget from four to one.
      // A newly constructed frame must recover the unsent text, even offline.
      if(!baseline){
        await select(frame,4);
        const text='低記憶體模式 未傳送 甲乙';
        await frame.locator('#draft').fill(text);
        await frame.waitForFunction(t=>WOS.instance().state.draft===t,text);
        await page.evaluate(()=>WarmthOS.home());
        await page.locator('.wos-win.warm[data-page="Main"]').waitFor({state:'attached'});
        await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
        await page.locator('.wos-win.top.ready iframe[src*="Notes.dc"]').waitFor({state:'visible'});
        await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
        await page.evaluate(()=>WarmthOS.home());
        await page.locator('.wos-win.warm[data-page="Notes"]').waitFor({state:'attached'});
        assert.equal(await page.locator('.wos-win.warm[data-page="Main"]').count(),1);
        assert.ok(await page.evaluate(()=>WarmthFluid.save({...WarmthFluid.config,lowMemory:true})));
        await page.locator('.wos-win[data-page="Main"]').waitFor({state:'detached'});
        assert.equal(await page.locator('.wos-win.warm[data-page="Notes"]').count(),1);
        assert.ok(!await page.evaluate(()=>document.documentElement.hasAttribute('data-fluid-keep-chat')));
        const fresh=await openMain();
        assert.notEqual(fresh,frame);
        await context.setOffline(true);
        try{
          await select(fresh,4);
          await fresh.waitForFunction(t=>document.querySelector('#draft')?.value===t,text);
        } finally { await context.setOffline(false); }
        console.log('✓ Parked chat reclaimed, unsent draft recovered in the new frame offline');
      }
    } else report.crashes.push(await crash(frame,mode==='local'));
  } finally {
    await browser.close();
    srv.close();
  }
}
