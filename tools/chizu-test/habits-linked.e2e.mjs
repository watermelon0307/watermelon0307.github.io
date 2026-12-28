// 背景模組還沒載入就補登，完成後也必須核對整批日期、改期與還原。
import assert from 'node:assert/strict';
import {withBrowser, SIZES} from './browser.mjs';

await withBrowser(async({browser,url})=>{
  const opts={...SIZES.phone,locale:'zh-TW',timezoneId:'Asia/Taipei',reducedMotion:'reduce',serviceWorkers:'block'};
  if(browser.browserType().name()==='firefox')delete opts.isMobile;
  const ctx=await browser.newContext(opts), p=await ctx.newPage(), errors=[];
  p.setDefaultTimeout(45000);
  p.on('pageerror',e=>errors.push(e.message));
  let release;
  const ready=new Promise(resolve=>{ release=resolve; });
  await p.route('**/chizu/modules/habits/links.mjs',async route=>{
    await ready;await route.continue();
  });
  await p.exposeFunction('releaseLinks',()=>release());
  try {
    await p.clock.setFixedTime(new Date('2026-12-27T12:00:00+08:00'));
    const requested = p.waitForRequest('**/chizu/modules/habits/links.mjs');
    await p.goto(url+'/chizu/#/today',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('.cz-page');
    await p.waitForFunction(async()=>!(await import('/chizu/shell/state.mjs')).booting.peek());
    // 在看到連結模組的請求之後才送出，確保測試涵蓋載入期間。
    await requested;
    const r=await p.evaluate(async()=>{
      const [{store:S},T,D]=await Promise.all([
        import('/chizu/core/store.mjs'),import('/chizu/core/time.mjs'),import('/chizu/modules/habits/data.mjs')]);
      const days=Array.from({length:19},(_,i)=>T.addDays(T.today(),i-18)), weekAgo=days[11];
      const make=(link,extra={})=>S.create('habit',{title:link,link,target:3000,createdAt:days[0],logs:{},...extra}).id;
      const w=make('water'), k=make('tasks'), paused=make('water',{paused:true}), f=make('focus');
      const val=(id,d)=>D.valOn(S.peek(id),d);
      const wait=async pred=>{
        const t=performance.now();
        while(!pred()&&performance.now()-t<12000)await new Promise(resolve=>setTimeout(resolve,80));
      };
      let water,task,session;
      S.tx('整理舊紀錄',()=>{
        water=days.map((date,i)=>S.create('health',{type:'water',date,value:i+10}));
        task=S.create('task',{title:'讀書',doneLog:[{at:days[2]},{date:days[5]},weekAgo,{at:weekAgo}]});
        session=S.create('session',{type:'focus',startAt:days[4],minutes:20});
      });
      await window.releaseLinks();
      await wait(()=>days.every(d=>val(w,d)>0)&&val(k,weekAgo)===1&&val(f,days[4])===20);
      const batch=days.map(d=>val(w,d)), entries=days.map(d=>val(k,d)), stopped=days.map(d=>val(paused,d));
      S.tx('修正',()=>{
        S.update(session.id,{startAt:days[3],minutes:40});
        S.update(task.id,{doneLog:[{at:days[5]},days[8]]});
        S.remove([water[5].id]);
      });
      await wait(()=>val(w,days[5])===0&&val(k,days[8])===1&&val(f,days[3])===40&&val(f,days[4])===0);
      const edits=[val(k,days[2]),val(k,days[5]),val(k,days[8]),val(k,weekAgo),val(f,days[4]),val(f,days[3]),val(w,days[5])];
      S.restore(water[5].id);
      await wait(()=>val(w,days[5])===15);
      // 大量補登只寫一次習慣。檢查達標的日子、獎勵、取消打勾與重算不重發。
      const [links,leaf]=await Promise.all([import('/chizu/modules/habits/links.mjs'),import('/chizu/core/leaf.mjs')]);
      const extra=make('water',{target:26,rest:{[days[1]]:1}}),version=()=>S.peek(extra).version;
      const rewarded=d=>leaf.got('habit:'+extra+':'+d);
      const v=version();
      await links.sync(days);
      const writes=version()-v, awards=days.map(rewarded), resting=D.restOn(S.peek(extra),days[1]);
      await links.sync(days);
      const again=version()-v-writes;
      S.remove([water[17].id,water[18].id]);
      await wait(()=>!rewarded(days[17])&&!rewarded(days[18]));
      const afterRemoval=days.slice(-3).map(rewarded);
      S.restore([water[17].id,water[18].id]);
      await wait(()=>rewarded(days[17])&&rewarded(days[18]));
      return {batch,entries,stopped,edits,restored:val(w,days[5]),writes,awards,resting,again,afterRemoval,final:days.slice(-3).map(rewarded)};
    });
    assert.deepEqual(r.batch,Array.from({length:19},(_,i)=>i+10));
    assert.deepEqual(r.entries,Array.from({length:19},(_,i)=>+[2,5,11].includes(i)));
    assert.deepEqual(r.stopped,Array(19).fill(0));
    assert.deepEqual(r.edits,[0,1,1,0,0,40,0]);
    assert.equal(r.restored,15);
    assert.equal(r.writes,1);
    assert.equal(r.again,0);
    assert.equal(r.resting,false);
    assert.deepEqual(r.awards,Array.from({length:19},(_,i)=>i>=16));
    assert.deepEqual(r.afterRemoval,[true,false,false]);
    assert.deepEqual(r.final,[true,true,true]);
    assert.deepEqual(errors,[]);
    console.log('✓ 習慣島載入中補登 19 天、重複待辦去重與改期、專注改期、暫停、刪除和還原');
  } finally {
    release();await ctx.close();
  }
});
