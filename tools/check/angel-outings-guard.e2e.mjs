// Two characters on the world channel. Real local API and scheduling,
// including cancellation after a read was authorized but before it renders.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
const H=3600000;
await withAngel(async page=>{
  page.setDefaultTimeout(14000);
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const path=id=>'characters/'+id+'/life/social';
    window.outRead=id=>api(path(id));
    window.outPut=async(id,token,on=true,history=false)=>{
      const r=await fetch('/api/'+path(id),{method:'PUT',body:JSON.stringify({token,on,history}),headers:{'Content-Type':'application/json'}});
      return r.status;
    };
    for(const id of ['painter','friend']){
      angelAdd(id,{likes:['美術','插畫']},'寫生時段');
      await api('characters/'+id+'/state');
    }
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    await api('an/tick',{syncOnly:true,sync:true});
    const disabled=await outRead('friend');
    if(disabled.enabled || disabled.token || disabled.sources.length)throw Error('default');
    await api('an/cfg',{ai:false,freq:'high',world:true,worldActors:true,quiet:{on:false}});
    // The same visible option can refer to a different permission period.
    const prior=await outRead('friend');
    sim.now+=1;
    await api('an/cfg',{quiet:{on:true,from:'22:00',to:'06:00'}});
    if(await outPut('friend',prior.token)!==409)throw Error('authorization period changed');
    const who='friend',old=await outRead(who);
    await api('characters/'+who,{name:'岸邊的朋友'},'PUT');
    if(await outPut(who,old.token)!==409)throw Error('name changed');
    const cur=await outRead(who);
    if(cur.sources.join()!=='world' || await outPut(who,cur.token)!==200)throw Error('access');
    sessionStorage.setItem('warmth.life.char','painter');
    WarmthOS.nav('LifeFile.html');
  });
  const f=page.frameLocator('iframe[src*="LifeFile.html"]').last(),sheet=f.locator('.lf-out');
  const button=a=>f.locator('[data-a="out-'+a+'"]');
  await button('open').click();
  await button('start').click();
  await sheet.getByText(/還沒有符合/).waitFor();
  const advance=()=>page.evaluate(H=>{sim.now+=H;},H);
  await advance();
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT count(*) n FROM an_visits WHERE source='rule'").n===2,null,{timeout:45000});
  await sheet.getByText(/岸邊的朋友/).first().waitFor();
  assert.match(await sheet.innerText(),/廣場上空白的牆/);
  const checked=await page.evaluate(async()=>{
    // sql.js exports reopen their SQLite connection, which resets total_changes().
    // Finish the previous visit transaction and its snapshot before sampling.
    await __yuwenLocal.flush();
    const db=YWVecMemApp.db;
    const before=db.get('SELECT total_changes() n').n;
    const post=async()=>{const p=await outRead('painter');
      const r=await fetch('/api/characters/painter/life/social/source',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:p.token,index:0})});
      return r.json();
    };
    const dest=await post();
    if(!dest.post || Object.keys(dest).join()!=='post')throw Error('wrong source');
    const times=[];
    for(let n=0;n<16;n++){
      const start=performance.now(),s=await outRead('painter');
      times.push(performance.now()-start);
      if(s.items.length!==1 || !s.items[0].peer || s.items[0].source!=='world')throw Error('world row');
      if(/PRIVATE_|friend|ap_|ev_city_|新聞台/.test(JSON.stringify(s.items)))throw Error('private data');
    }
    const after=db.get('SELECT total_changes() n').n;
    return {changes:after-before,p50:times.sort((a,b)=>a-b)[8],peak:times[15],calls:sim.calls};
  });
  console.log('world social view ms',JSON.stringify(checked));
  assert.equal(checked.calls,0);
  assert.equal(checked.changes,0);
  const hide=()=>f.locator('body').evaluate(()=>document.dispatchEvent(new Event('wos:covered')));
  const unhide=()=>f.locator('body').evaluate(()=>document.dispatchEvent(new Event('wos:uncovered')));
  await hide();
  assert.equal(await f.locator('#lf-sheet-b').innerHTML(),'');
  await unhide();
  // Delay delivery of an authentic response to a drawer that is then closed.
  await f.locator('body').evaluate(()=>{
    const api=WOS.api;
    WOS.api=async(...args)=>{
      const data=await api(...args);
      if(args[0].endsWith('/life/social') && data.items[0]?.peer && !window.done){
        WOS.api=api;
        await new Promise(ok=>{window.done=ok;document.body.dataset.delayed='true';});
      }
      return data;
    };
  });
  await button('open').click();
  await f.locator('body[data-delayed=true]').waitFor();
  await hide();
  await f.locator('body').evaluate(async()=>{window.done();await new Promise(ok=>requestAnimationFrame(ok));});
  assert.equal(await f.locator('#lf-sheet-b').textContent(),'');
  await unhide();
  await button('open').click();
  await sheet.getByText(/岸邊的朋友/).first().waitFor();
  const old=await page.evaluate(()=>outRead('painter'));
  await page.evaluate(()=>api('an/block',{target:'friend',kind:'mute'}));
  await sheet.getByText(/岸邊的朋友/).first().waitFor({state:'detached'});
  await button('source').first().waitFor();
  assert.doesNotMatch(await sheet.innerText(),/岸邊的朋友/);
  const reset=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    await api('characters/painter/reset',{clearLife:true,keepChat:true,keepMemory:true});
    const empty=await outRead('painter');
    const rev=await outPut('painter',empty.token,true,true);
    return {rev,enabled:empty.enabled,first:empty.first,items:empty.items,visits:db.get("SELECT COUNT(*) n FROM an_visits").n};
  });
  assert.deepEqual(reset,{rev:409,enabled:false,first:false,items:[],visits:2});
  await sheet.getByText('已關閉',{exact:true}).waitFor();
  assert.equal(await button('history').count(),0);
  const last=await page.evaluate(async token=>{
    const db=YWVecMemApp.db;
    const stale=await outPut('painter',token,false);
    const fresh=await outRead('painter');
    const status=await outPut('painter',fresh.token,true,false);
    const empty=await outRead('painter');
    await api('autonomy/pause',{paused:true},'PUT');
    const paused=await outRead('painter');
    const revoked=await outPut('painter',paused.token,false);
    const friend=await outRead('friend');
    const r=await fetch('/api/characters/friend',{method:'DELETE'});
    const old=await outPut('friend',friend.token,false);
    return {status,stale,empty:empty.items,revoked,paused:paused.items,enabled:paused.enabled,removed:r.ok,old,calls:sim.calls,
      retained:db.get("SELECT count(*) n FROM settings WHERE key='life:outings:v1:friend'").n};
  },old.token);
  assert.deepEqual(last,{status:200,stale:409,empty:[],revoked:200,paused:[],enabled:true,removed:true,old:404,retained:0,calls:0});
  console.log('PASS actual world encounter, renaming, read-only lookup, late delivery, mute, reset, paused opt-out, deletion');
},{width:390,height:844},undefined,{mobileTouch:true});
