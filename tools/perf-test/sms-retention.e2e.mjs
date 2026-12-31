import assert from 'node:assert/strict';
import {smsFixture} from './sms-fixture.mjs';

await smsFixture(500,async ({page,launch})=>{
  const f=await launch('Messages');
  const stored=await f.evaluate(async()=>{
    const sms=WOS.instance(), id='ctester0';
    const msgs=Array.from({length:200},(_,i)=>({id:101+i,from:'them',text:'舊紀錄'+i,at:Date.now()-100000+i,t:'text',st:''}));
    sms.setData(d=>({...d,seq:301,cfg:{...d.cfg,npc:0},convs:{...d.convs,[id]:{...d.convs[id],msgs}}}));
    if(!sms.saveNow())throw Error('seed not saved');
    sms.open(id);
    const raw=()=>JSON.parse(localStorage.getItem('warmth.msg')).convs[id];
    sms.addMsg(id,{from:'them',text:'最新一則'});
    sms.kbPut('未交稿',3);
    window.dispatchEvent(new CustomEvent('wos:closing'));
    const c=raw();
    return [c.msgs.length,c.msgs[0].text,c.msgs.at(-1).text,c.draft,c.dcur,c.actor];
  });
  assert.deepEqual(stored,[201,'舊紀錄0','最新一則','未交稿',3,'tester0']);
  // Reload the actual frame, checking that successive boots neither grow the
  // retired list nor resurrect examples, and that pending AI is never replayed.
  const reload=async (ok=true)=>{
    await Promise.all([f.waitForNavigation({waitUntil:'domcontentloaded'}),f.evaluate(()=>location.reload())]);
    if (ok) await f.waitForFunction(()=>!!window.WOS?.instance()?.state.data?.convs?.ctester0 && !WOS.instance()._rosterPending);
    else await f.locator('.sms-issue').waitFor();
  };
  const read=fn=>f.evaluate(fn);
  const original=await read(()=>localStorage.getItem('warmth.msg'));
  await reload();
  await reload();
  await f.waitForTimeout(410);
  // Migration can insert defaults in a different key order. Compare parsed
  // contents and separately require the stored bytes to remain untouched.
  assert.deepEqual(await read(()=>WOS.instance().state.data),JSON.parse(original));
  assert(await f.evaluate(prev=>localStorage.getItem('warmth.msg')===prev,original),'repeated boot touched SMS');
  const rec=await read(()=>{
    const s=WOS.instance();
    const before=s.conv('ctester0');
    s.addMsg('ctester0',{from:'me',text:'未確認傳送',st:'sent'});
    s.saveNow();
    return [before.msgs.length,before.msgs[0].text,before.draft];
  });
  assert.deepEqual(rec,[201,'舊紀錄0','未交稿']);
  await reload();
  assert.equal(await read(()=>WOS.instance().conv('ctester0').msgs.at(-1).st),'paused');
  const real=await read(()=>{
    const i=WOS.instance();
    // The app is still foreground. Navigation and editing happen in the
    // same task, before the ordinary debounce can run.
    i.open('ctester0');
    i.kbPut('從桌面重開',5);
    const state={ok:false};
    window.addEventListener('wos:closing',()=>{state.ok=JSON.parse(localStorage.getItem('warmth.msg')).convs.ctester0.draft==='從桌面重開'},{once:true});
    top.WarmthOS.home();
    window.archiveCheck=state;
    return true;
  });
  assert.equal(real,true);
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving'));
  if(!f.isDetached()) assert(await read(()=>archiveCheck.ok),'must flush on commit, before parking');
  assert.deepEqual(await page.evaluate(()=>{
    const c=JSON.parse(localStorage.getItem('warmth.msg')).convs.ctester0;
    return [c.draft,c.msgs.length,c.msgs[0].text,c.msgs.at(-1).st];
  }),['從桌面重開',202,'舊紀錄0','paused']);
  console.log('PASS retained 200 earlier texts, 2 new texts, draft and uncertain status across reload and Home');

});
