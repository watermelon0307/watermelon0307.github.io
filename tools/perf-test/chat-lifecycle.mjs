// Real WOS windows and local database. Only clock registration and the
// synthetic account's server events are controlled by this test.
import assert from 'node:assert/strict';

export async function emptyInbox(page) {
  await page.addInitScript(()=>{
    const active=new Set(), start=window.setInterval, end=window.clearInterval;
    const counts=window.__roomTasks={ticks:0,active};
    window.setInterval=function(fn,ms,...args) {
      const tracked=typeof fn==='function' && /stopBtn|vstate\.id|this\.state\.call|duckCheck/.test(String(fn));
      if(!tracked)return start.call(window,fn,ms,...args);
      const id=start.call(window,function(...a){counts.ticks++;return fn.apply(this,a);},ms,...args);
      active.add(id);
      return id;
    };
    window.clearInterval=function(id) { active.delete(id); return end.call(window,id); };
  });
  await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    WarmthOS.nav('Main.dc.html');
  });
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor({timeout:30000});
  const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await frame.waitForFunction(()=>!!window.WOS?.instance()?.__live && WOS.instance().__stkp);
  await frame.evaluate(async()=>{
    const i=WOS.instance();
    await i.__live.reload();
    if (Object.keys(i.__live.keyOfConv).length)throw Error('Expected empty inbox');
    window.__initial=i;
    const api=WOS.api;
    window.__assets={offline:true,reads:0,writes:0,early:0,full:0};
    WOS.api=async function (path,...args) {
      const a=window.__assets;
      if (path==='/api/generation/stop') {
        (a.stops??=[]).push(args[0].body.conversationId);
        await new Promise(resume=>a.releaseStop=resume);
      }
      if(path==='/api/sticker-lib?view=builtin') {
        a.reads++;
        if(a.offline)throw new Error('offline sticker read');
      }
      if(path==='/api/sticker-lib'||path.endsWith('/stickers')) {
        a.full++;
        if(a.offline)throw new Error('offline sticker read');
      }
      if(path==='/api/stickers/import') { a.writes++; if(a.offline)a.early++; }
      return api.call(this,path,...args);
    };
  });
  if(process.env.LATE_ROSTER==='1') await page.waitForTimeout(31200);
  return frame;
}

export async function lifecycle(page,frame,select) {
  await frame.evaluate(()=>WOS.instance().__live.reload());
  await frame.waitForFunction(()=>__assets.reads>0);
  await frame.waitForTimeout(100);
  assert.deepEqual(await frame.evaluate(()=>[__assets.early,__assets.reads,__assets.full]),[0,1,0]);
  await frame.evaluate(()=>{
    __assets.offline=false;
    for(let i=0;i<8;i++)window.dispatchEvent(new Event('online'));
  });
  await page.waitForFunction(()=>YWVecMemApp.db.get(
    "SELECT COUNT(*) n FROM stickers_ai WHERE url LIKE '%/assets/stk/%'").n>0,null,{timeout:15000});
  assert.ok(await frame.evaluate(()=>__initial===WOS.instance()));
  assert.deepEqual(await frame.evaluate(()=>[__assets.early,__assets.writes,__assets.full,__assets.reads]),[0,1,0,2]);
  console.log('PASS first character syncs stickers without reopening the empty inbox');
  await select(frame,1);
  const typing=on=>page.evaluate(on=>YWVecMemApp.bus.publish({
    type:'typing',conversationId:'room_1',generation:'room-task-test',on
  }),on);
  const stop=frame.locator('.xp-stopgen');
  const expect=async on=>{
    await frame.waitForFunction(on=>{
      const i=WOS.instance(),b=document.querySelector('.xp-stopgen');
      if(!b || !on)return b && b.hidden;
      return !b.hidden && i.__generating(i.state.who) && parseFloat(b.style.bottom)>0;
    },on);
    assert.equal(await stop.count(),1);
  };
  await typing(true); await expect(true);
  await stop.evaluate(b=>{b.click();b.dispatchEvent(new MouseEvent('click'));});
  assert.deepEqual(await frame.evaluate(()=>__assets.stops),['room_1']);
  await select(frame,2); await expect(false);
  await frame.evaluate(()=>__assets.releaseStop());
  await page.evaluate(()=>YWVecMemApp.bus.publish({
    type:'typing',conversationId:'room_2',generation:'other-room-task',on:true
  }));
  await expect(true);
  assert.ok(await stop.isEnabled());
  await page.evaluate(()=>YWVecMemApp.bus.publish({
    type:'typing',conversationId:'room_2',generation:'other-room-task',on:false
  }));
  await expect(false);
  await select(frame,1); await expect(true);
  // A larger composer must lift the stop control without polling.
  const bottom=await stop.evaluate(b=>parseFloat(b.style.bottom));
  await frame.evaluate(()=>{
    const bar=document.querySelector('.cr-foot');
    bar.style.setProperty('padding-top','100px','important');
  });
  await frame.waitForFunction(y=>parseFloat(document.querySelector('.xp-stopgen').style.bottom)>y+20,bottom);
  await frame.evaluate(()=>document.querySelector('.cr-foot').style.removeProperty('padding-top'));
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.locator('.wos-win.top.ready iframe[src*="Notes.dc.html"]').waitFor({timeout:30000});
  await expect(false);
  assert.equal(await frame.evaluate(()=>__roomTasks.active.size),0);
  await page.evaluate(()=>WarmthOS.back());
  await expect(true);
  await typing(false); await expect(false);
  console.log('PASS generation controls follow the room, composer size, cover and return');
  await frame.evaluate(()=>{
    const i=WOS.instance();
    i.setState({call:{who:i.state.who,dir:'out',phase:'live'},secs:0});
  });
  await frame.waitForFunction(()=>WOS.instance().state.secs>=1);
  assert.equal(await frame.evaluate(()=>__roomTasks.active.size),1);
  await frame.evaluate(()=>WOS.instance().setState({call:null}));
  await frame.waitForFunction(()=>!__roomTasks.active.size);
  const snapshot=()=>frame.evaluate(()=>[WOS.instance().state.secs,__roomTasks.ticks]);
  const last=await snapshot();
  await page.waitForTimeout(1250);
  assert.deepEqual(await snapshot(),last);
  console.log('PASS only a live call advances the call clock, no periodic controls at rest');
}
