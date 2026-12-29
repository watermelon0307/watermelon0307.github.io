// Real IndexedDB. No app startup, backend or user data. Exercise the storage
// path in isolation before the browser-level gallery regression.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
import {boot,openApp,putSnaps,IDS,snapValues} from './mood-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.route(base+'/state-history',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>History fixture</title>'}));
  await page.goto(base+'/state-history');
  await page.addScriptTag({url:base+'/os/state-engine.js'});
  const baseline=process.env.STATE_BASELINE==='1';
  const result=await page.evaluate(async before=>{
    const ws=WarmthState,id='role',n=4096,step=1200000,first=Date.now()-n*step;
    const checks=[];
    function check(ok,name){if(!ok)throw Error(name);checks.push(name)}
    const database=await new Promise((resolve,reject)=>{
      const q=indexedDB.open('warmth-state',1);
      q.onupgradeneeded=()=>q.result.createObjectStore('snaps',{keyPath:'k'}).createIndex('cid','cid');
      q.onsuccess=()=>resolve(q.result);
      q.onerror=()=>reject(q.error);
    });
    const write=transaction=>new Promise((resolve,reject)=>{
      const t=database.transaction('snaps','readwrite');
      t.oncomplete=resolve;t.onabort=()=>reject(t.error);
      transaction(t.objectStore('snaps'));
    });
    const add=(s,cid,i)=>{
      const at=first+step*i;
      s.put({cid,k:cid+'|'+String(at).padStart(14,'0'),at,v:Array.from({length:24},(_,j)=>(i+j)%101),why:'本機回歸',sv:2});
    };
    await write(store=>{
      for(let i=0;i<n;i++)add(store,id,i);
      add(store,'peer',2);
    });
    const valid=(arr,start,count)=>arr.length===count&&arr.every((s,i)=>s.cid===id&&s.at===first+step*(i+start)&&s.v[0]===(i+start)%101);
    check((await ws.latest(id)).at===first+(n-1)*step,'latest');
    const p=IDBObjectStore.prototype,all=p.getAll,cursor=p.openCursor;
    let callbacks=0,maxRows=0,interrupt=false;
    function watch(q){
      q.addEventListener('success',()=>{
        callbacks++;
        if(Array.isArray(q.result))maxRows=Math.max(maxRows,q.result.length);
        if(interrupt&&callbacks===2)q.transaction.abort();
      });
      return q;
    }
    p.getAll=function(...a){return watch(all.apply(this,a))};
    p.openCursor=function(...a){return watch(cursor.apply(this,a))};
    const samples=[];
    try{
      for(let trial=0;trial<3;trial++){
        callbacks=maxRows=0;
        const t=performance.now(),rows=await ws.history(id,first,first+(n-1)*step);
        const ms=+(performance.now()-t).toFixed(1);
        samples.push({ms,callbacks,maxRows});
        check(valid(rows,0,n),'ordered full range '+trial);
        check(before?callbacks===n+1:callbacks===n/128&&maxRows===128,'bounded batch '+trial);
      }
      for(const length of [1,127,128,129,256,257]){
        const start=21;
        const rows=await ws.history(id,first+start*step,first+(start+length-1)*step);
        check(valid(rows,start,length),'inclusive range '+length);
      }
      check(!(await ws.history('missing')).length,'empty');
      if(!before){
        const full=await ws.readHistory(id,first);
        const expected=new TextEncoder().encode(JSON.stringify(full)).length;
        callbacks=maxRows=0;
        let largest=0;
        const stringify=JSON.stringify;
        JSON.stringify=function(data,...args){
          if(Array.isArray(data))largest=Math.max(largest,data.length);
          return stringify(data,...args);
        };
        try {
          const start=performance.now(),summary=await ws.historyStats(id,first,first+(n-1)*step);
          const ms=+(performance.now()-start).toFixed(1);
          check(summary.count===n&&summary.bytes===expected,'UTF-8 full summary');
          check(largest<=128&&maxRows===128&&callbacks===n/128,'bounded summary');
          samples.push({operation:'summary',ms,callbacks,maxRows,largest,expected});
        } finally {JSON.stringify=stringify}
        for(const length of [0,1,127,128,129,257]){
          const part=await ws.historyStats(id,first,first+(length-1)*step);
          check(part.count===length&&part.bytes===new TextEncoder().encode(JSON.stringify(full.slice(0,length))).length,'stats '+length);
        }
        p.getAll=undefined;
        check(valid(await ws.history(id,first,first+step*4),0,5),'legacy cursor');
        check((await ws.historyStats(id,first,first+step*4)).count===5,'legacy summary');
        p.getAll=function(...a){return watch(all.apply(this,a))};
        callbacks=0;interrupt=true;
        const stopped=await ws.readHistory(id,first).then(()=>false,()=>true);
        check(stopped&&callbacks===2,'strict read rejects aborted second page');
        callbacks=0;
        check((await ws.history(id,first)).length===0,'chart never returns a partial list');
        callbacks=0;
        check(await ws.historyStats(id,first).then(()=>false,()=>true),'no partial statistics on abort');
        interrupt=false;
        await write(store=>{add(store,id+'|2',0);add(store,id+'|x',1)});
        check(valid(await ws.history(id),0,n),'prefix isolation');
        check((await ws.historyStats(id)).count===n,'isolated summary');
        check((await ws.latest(id)).cid===id,'latest owner');
        await ws.event(id,{kind:'chat',capture:false});
        await ws.event('peer',{kind:'chat',capture:false});
        const denied=await ws.clearHistory(id,()=>false).then(()=>false,()=>true);
        check(denied&&valid(await ws.history(id),0,n),'denied');
        const del=p.delete;
        let aborted=false;
        p.delete=function(...a){
          const q=del.apply(this,a);
          if(!aborted){aborted=true;this.transaction.abort()}
          return q;
        };
        let failed;
        try{failed=await ws.clearHistory(id,()=>true).then(()=>false,()=>true)}finally{p.delete=del}
        check(failed&&aborted&&valid(await ws.history(id),0,n)&&ws.events(id).length===1,'failed delete retained all');
        const saved=await ws.clearHistory(id,()=>true);
        check(saved.eventsRemoved&&(await ws.history(id)).length===0&&ws.events(id).length===0,'confirmed delete');
        check((await ws.historyStats(id)).count===0,'empty summary after delete');
        for(const other of ['peer',id+'|2',id+'|x']){
          check((await ws.history(other)).length===1,'preserved '+other);
        }
        check(ws.events('peer').length===1,'preserved peer events');
      }
    }finally{p.getAll=all;p.openCursor=cursor;database.close()}
    return {n,samples,checks};
  },baseline);
  assert.deepEqual(errors,[]);
  console.log({samples:result.samples,checks:result.checks.length});
  if(process.env.STATE_OUT)writeFileSync(process.env.STATE_OUT,JSON.stringify({engine:browser.version(),baseline,...result,errors},null,2)+'\n');
}finally{await browser.close();srv.close();}

// ---------- 聊天的心情月曆（os/chat-real.js）：標「模擬心情」，只有存了快照的日子上色 ----------
// 真的 App（本機後端、三位角色），快照寫進聊天頁同一個 IndexedDB。MOOD_SHOTS=<資料夾> 另存 390×844、820×1180 截圖。
if (process.env.STATE_BASELINE!=='1') {
  const SHOTS=process.env.MOOD_SHOTS || '';
  const now=new Date(), Y=now.getFullYear(), M=now.getMonth(), D=now.getDate();
  const past=D>3 ? D-3 : 0;   // 月初前三天沒有「這個月已經過去的日子」：只測其他天都是空的
  const at=(d,h,m)=>new Date(Y,M,d,h,m).getTime();
  for (const vp of SHOTS ? [{width:390,height:844},{width:820,height:1180}] : [{width:390,height:844}]) {
    const {browser,page,srv,errors}=await boot(vp);
    try {
      const chat=await openApp(page,'Main','Main.dc.html');
      const keyOf=id=>chat.evaluate(id=>{ const L=WOS.instance().__live; return L && L.charOf && Object.keys(L.charOf).find(k=>L.charOf[k] && L.charOf[k].id===id) || ''; },id);
      await chat.waitForFunction(ids=>{ const L=WOS.instance().__live; return !!L && !!L.charOf && ids.every(id=>Object.values(L.charOf).some(c=>c && c.id===id)); },[IDS.a,IDS.b],{timeout:20000});
      await chat.waitForFunction(()=>!!window.WarmthState && !!window.YWMoodStore,null,{timeout:30000});
      // 林知夏：三天前 9:10 悲傷、21:40 喜悅（當天最後一筆）；上個月最後一天一筆（不能畫進這個月）。周未眠（不顯示心情）三天前也有一筆
      const rows=[{cid:IDS.a,at:new Date(Y,M,0,12,0).getTime(),v:snapValues('anger')}];
      if (past) rows.push({cid:IDS.a,at:at(past,9,10),v:snapValues('sadness')},{cid:IDS.a,at:at(past,21,40),v:snapValues('delight')},{cid:IDS.b,at:at(past,20,0),v:snapValues('anger')});
      await putSnaps(chat,rows);
      const days=()=>chat.evaluate(()=>[...document.querySelectorAll('button.mn-day')].map(b=>{ const dot=b.querySelector('span > span'); return {a:b.getAttribute('aria-label'),c:getComputedStyle(dot).backgroundColor,op:getComputedStyle(dot).opacity}; }));
      const panel=()=>chat.evaluate(()=>{ const v=WOS.instance().renderVals(); return {title:v.cal.title,selTitle:v.cal.selTitle,selNote:v.cal.selNote,my:v.md.my,n:v.md.n}; });
      const ka=await keyOf(IDS.a), kb=await keyOf(IDS.b);
      await chat.evaluate(k=>WOS.instance().setState({who:k,side:true,calSel:null}),ka);
      await chat.waitForFunction(()=>{ const v=WOS.instance().renderVals(); return !/正在讀/.test(v.cal.selNote); },null,{timeout:20000});
      let p=await panel();
      assert.match(p.title,/ · 模擬心情$/,'月曆標「模擬心情」');
      let ds=await days();
      if (past) {
        await chat.waitForFunction(d=>[...document.querySelectorAll('button.mn-day')].some(b=>b.getAttribute('aria-label').startsWith(d) && /模擬心情/.test(b.getAttribute('aria-label'))),(M+1)+' 月 '+past+' 日，',{timeout:20000});
        ds=await days();
        const hit=ds.find(x=>x.a.startsWith((M+1)+' 月 '+past+' 日，'));
        assert.match(hit.a,/林知夏 模擬心情：喜悅/,'有快照的那天：當天最後一筆（喜悅）');
        assert.equal(hit.c,'rgb(241, 206, 137)','顏色是喜悅（os/state-engine.js 的 DEFS）');
        assert.equal(hit.op,'1');
        await chat.locator('button.mn-day[aria-label^="'+(M+1)+' 月 '+past+' 日，"]').click();
        p=await panel();
        assert.match(p.selTitle,/林知夏「喜悅」/); assert.match(p.selNote,/模擬心情/); assert.match(p.selNote,/21:40/); assert.match(p.selNote,/喜悅 82/);
        const other=ds.find(x=>!x.a.startsWith((M+1)+' 月 '+past+' 日'));
        await chat.locator('button.mn-day[aria-label="'+other.a+'"]').click();
        p=await panel();
        assert.match(p.selNote,/這天沒有 TA 的狀態快照|還沒到這一天/);
      }
      const others=ds.filter(x=>!past || !x.a.startsWith((M+1)+' 月 '+past+' 日'));
      assert.ok(others.every(x=>!/模擬心情/.test(x.a) && x.op==='0'),'沒有快照的日子不上色：'+others.filter(x=>x.op!=='0').map(x=>x.a));
      // 你自己的心情：心情日曆的存檔
      assert.equal(p.my,'還沒記錄');
      await chat.evaluate(d=>YWMoodStore.set(d[0],d[1],d[2],{mood:0,note:''}),[Y,M,D]);
      await chat.waitForFunction(()=>WOS.instance().renderVals().md.my==='開心',null,{timeout:10000});
      await chat.waitForFunction(d=>[...document.querySelectorAll('button.mn-day')].some(b=>b.getAttribute('aria-label').startsWith(d) && /你：開心/.test(b.getAttribute('aria-label'))),(M+1)+' 月 '+D+' 日',{timeout:10000});
      if (SHOTS) {
        await chat.locator('a.mn-cal').scrollIntoViewIfNeeded();
        if (past) await chat.locator('button.mn-day[aria-label^="'+(M+1)+' 月 '+past+' 日，"]').click();
        await page.waitForTimeout(700);
        await page.screenshot({path:SHOTS+'/chat-calendar-'+vp.width+'.png'});
      }
      // 周未眠：角色設定不顯示心情 → 有快照也不上色，說原因
      await chat.evaluate(k=>WOS.instance().setState({who:k,side:true,calSel:null}),kb);
      await chat.waitForFunction(()=>/不顯示心情/.test(WOS.instance().renderVals().cal.selNote),null,{timeout:20000});
      ds=await days();
      assert.ok(ds.every(x=>!/模擬心情/.test(x.a) && x.op==='0'),'不顯示心情：一天都不上色');
      p=await panel();
      assert.equal(p.n,'不顯示');
      if (SHOTS) { await chat.locator('a.mn-cal').scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await page.screenshot({path:SHOTS+'/chat-calendar-hidden-'+vp.width+'.png'}); }
      assert.deepEqual(errors,[]);
    } finally { await browser.close(); srv.close(); }
  }
  console.log('chat mood calendar ok');
}
