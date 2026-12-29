// 真實本機路由和 SQLite。先開「我的」，再開分類和完整行事曆，三層分別檢查。
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(18000);
  const setup=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    angelAdd('a');
    db.run("WITH RECURSIVE t(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM t WHERE i<1207) "+
      "INSERT INTO todos(id,title,note,created_by,created_at,due_at,done_at) SELECT 'td_qa_'||i,"+
      "'記錄第'||i||'天','PRIVATE_NOTE',CASE WHEN i%3=0 THEN 'a' ELSE 'user' END,?+i,?+i,"+
      "CASE WHEN i>800 THEN ?+i ELSE NULL END FROM t",sim.now,sim.now,sim.now);
    const open=db.get("SELECT count(*) AS n FROM todos WHERE done_at IS NULL").n;
    const mode=await api('life/share');
    window.reads=[];
    const start=window.fetch;
    window.fetch=function(input,init){
      const u=new URL(input.url||input,location.href), q=u.searchParams;
      if (u.pathname==='/api/todos/query') {
        const {view}=JSON.parse(init.body);
        if (view==='settings'||view==='count') reads.push('tasks:'+view);
      }
      if (u.pathname==='/api/life/calendar'&&q.get('summary')!=='week') {
        // The independent daybook reads 120 days of open entries once mounted.
        const daybook=q.get('open')==='1'&&!q.has('summary')&&q.get('src')==='todo,plan,reminder,date,event';
        reads.push(daybook?'daybook':'calendar:'+(q.get('view')||q.get('summary')));
      }
      if (u.pathname==='/api/life/share') reads.push('share:'+(init?.method||'GET'));
      return start.apply(this,arguments);
    };
    WarmthOS.nav('Settings.dc.html');
    return {open,mode};
  });
  const f=await (await page.waitForSelector('.wos-win.top.ready[data-page="Settings"] iframe')).contentFrame();
  await f.waitForSelector('#sthub .sh-cat[data-cat="companion"]');
  const trace=()=>page.evaluate(()=>reads.splice(0));
  await page.waitForTimeout(270);
  const first=await trace();
  console.log('Home',first);
  assert.deepEqual(first,[]);
  await f.locator('[data-cat="companion"]').click();
  await f.waitForFunction(()=>WOS.instance().state.openCount!=null);
  const compact=await trace();
  console.log('Category',compact);
  assert.deepEqual(compact.sort(),['calendar:total','tasks:count']);
  const {label,tasks,total}=await f.evaluate(()=>{
    const w=WOS.instance();
    return {label:w.renderVals().td.sub,tasks:w.state.openCount,total:w.state.sumN};
  });
  assert.equal(tasks,setup.open);
  assert.ok(total>=1207);
  assert.match(label,new RegExp(tasks+' 件待辦，本週 '+total+' 個安排'));
  await f.locator('[data-wos="todo"]').click();
  await f.waitForFunction(()=>{
    const s=WOS.instance().state;
    return s.page==='todo'&&s.cal.st==='ok'&&s.todoSt==='ok'&&s.share.st==='ok';
  });
  const expanded=await trace();
  console.log('Full list',expanded);
  assert.equal(expanded.filter(x=>x==='tasks:settings').length,1);
  assert.deepEqual(expanded.filter(x=>x.startsWith('calendar:')),['calendar:panel']);
  assert.ok(expanded.filter(x=>x==='daybook').length<=1);
  assert.ok(await f.evaluate(()=>WOS.instance().state.cal.items.length<=140));
  assert.equal(expanded.filter(x=>x==='share:GET').length,1);
  assert.equal(await f.evaluate(()=>WOS.instance().state.cal.total),total);
  assert.equal(await f.evaluate(()=>WOS.instance().state.todoMeta.openTotal),tasks);
  const data=await page.evaluate(async()=>{
    const comparisons=[];
    for(const extra of ['','&open=1','&src=todo&carry=1','&src=todo&char=a','&src=event','&src=reminder,plan']){
      const query='life/calendar?limit=1'+extra;
      const full=await api(query);
      const count=await api(query+'&summary=total');
      comparisons.push([full.total,count]);
    }
    const invalid=await fetch('/api/life/calendar?summary=total&after=1:task');
    return {comparisons,invalid:invalid.status,task:await api('todos/query',{view:'count'}),mode:await api('life/share'),calls:sim.calls};
  });
  for(const [n,count] of data.comparisons) assert.deepEqual(count,{total:n});
  assert.deepEqual(data.task,{openTotal:tasks});
  assert.equal(data.invalid,400);
  assert.deepEqual(data.mode,setup.mode);
  assert.equal(data.calls,0);
  console.log('✓ Totals matched complete saved rows, no titles, notes, or model calls');

  // 背景不讀清單。重開時須照顧仍未搬移的舊裝置，不能把「不分享」當成同意。
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.current==='Home');
  await f.waitForFunction(()=>WOS.instance().lifeShown===false);
  await trace();
  await page.evaluate(()=>{
    const {db,bus}=YWVecMemApp;
    const prefs=JSON.parse(localStorage.getItem('warmth.settings')||'{}');
    prefs.sync=false;
    delete prefs.lifeShareMoved;
    localStorage.setItem('warmth.settings',JSON.stringify(prefs));
    db.run("UPDATE todos SET done_at=? WHERE id='td_qa_2'",sim.now);
    bus.publish({type:'refresh',scope:'todos'});
    bus.publish({type:'refresh',scope:'life:calendar'});
  });
  await page.waitForTimeout(450);
  assert.deepEqual(await trace(),[]);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await page.waitForSelector('.wos-win.top.ready[data-page="Settings"]');
  await f.waitForFunction(()=>!!YWPreferences.read().lifeShareMoved);
  await page.waitForTimeout(180);
  const resumed=await trace();
  console.log('Resumed',resumed);
  assert.deepEqual(resumed,['share:GET','share:PUT']);
  const privacy=await page.evaluate(()=>api('life/share'));
  assert.equal(privacy.saved,true);
  assert.equal(privacy.todos,false);
  await f.locator('[data-cat="companion"]').click();
  await f.waitForFunction(n=>WOS.instance().state.openCount===n,tasks-1);
  console.log('✓ Hidden changes, deferred refresh and legacy opt-out');
  const lifecycle=await f.evaluate(async()=>{
    const app=WOS.instance(), original={}, count={on:0,onVisibility:0}, peak={on:0,onVisibility:0};
    // A frame callback can run twice before the React commit, especially on
    // busy WebKit. Require a real mounted panel and a real teardown every time.
    const settled=async(open)=>{
      const until=performance.now()+9000;
      while (performance.now()<until) {
        const panel=document.querySelector('#stpage [data-daybook="list"]');
        if(open ? panel && app.daybook?.el===panel && count.on===1 && count.onVisibility===1
                : !panel && !app.daybook && count.on===0 && count.onVisibility===0) return;
        await new Promise(r=>requestAnimationFrame(r));
      }
      throw Error('Daybook did not '+(open?'mount':'unmount')+' '+JSON.stringify(count));
    };
    // 計算真實事件匯流排及可見性監聽的建立和解除，不攔截實際訂閱。
    for(const key of Object.keys(count)){
      original[key]=WOS[key];
      WOS[key]=function(...args){
        const stop=original[key].apply(this,args);
        peak[key]=Math.max(peak[key],++count[key]);
        let active=true;
        return ()=>{if(active){count[key]--;active=false;}stop();};
      };
    }
    let opened=0;
    try {
      for(let i=0;i<8;i++){
        app.push('todo');
        await settled(true);
        opened++;
        WOS.handleBack();
        await settled(false);
      }
    } finally { Object.assign(WOS,original); }
    return {opened,count,peak};
  });
  console.log('Daybook subscriptions',lifecycle);
  assert.equal(lifecycle.opened,8);
  assert.deepEqual(lifecycle.count,{on:0,onVisibility:0});
  assert.ok(lifecycle.peak.on>=1&&lifecycle.peak.onVisibility>=1);
},{width:390,height:844});
