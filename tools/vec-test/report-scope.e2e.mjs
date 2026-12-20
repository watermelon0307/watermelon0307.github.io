// Verify the phone menu without delivering a report or contacting a model.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const id=await page.evaluate(async()=>{
    const {conversationId,character}=await api('characters',{name:'觀星員',data:{age:24,proactiveOff:true}});
    const db=YWVecMemApp.db,t=sim.now;
    db.run("INSERT INTO turns(id,conversation_id,created_at) VALUES('test_report_turn',?,?)",conversationId,t);
    db.run(`INSERT INTO messages(id,conversation_id,sender,turn_id,content,created_at)
      VALUES('m_test_report',?,?,'test_report_turn','本機測試回覆',?)`,conversationId,character.id,t+1);
    db.run("UPDATE conversations SET last_message_at=? WHERE id=?",t+1,conversationId);
    if(window.YWOfficial?.signedIn)throw Error('This test requires the offline profile');
    WarmthOS.nav('Main.dc.html',{});
    return conversationId;
  });
  const f=page.frameLocator('.wos-win.top.ready[data-page="Main"] iframe');
  await f.locator('body').evaluate(async (el,id)=>{
    const w=el.ownerDocument.defaultView;
    const i=w.WOS.instance();
    await i.__live.reload();
    if(!i.__openConv(id))throw Error('Room not available');
    w.corrections=[];
    const old=w.WOS.api;
    w.WOS.api=function(url,opts){
      if(url.endsWith('/ooc'))w.corrections.push(url);
      return old.apply(this,arguments);
    };
  },id);
  await f.locator('.xp-bub[data-xmid]').filter({hasText:'本機測試回覆'}).first().dispatchEvent('contextmenu',{},{timeout:10000});
  const sheet=f.locator('.xm-sheet.in:not(.out)');
  await sheet.locator('[data-xm=report]').click({timeout:5000});
  await sheet.locator('[data-in=note]').fill('本機測試備註');
  await sheet.locator('[data-xm=r][data-v=other]').click({timeout:5000});
  await sheet.getByText(/確認補送|開啟回報頁/).first().waitFor({timeout:6000});
  const result=await f.locator('body').evaluate(el=>{
    const w=el.ownerDocument.defaultView;
    const notes=Object.keys(w.localStorage).filter(k=>k.startsWith('warmth.feedback.queue'))
      .flatMap(k=>JSON.parse(w.localStorage.getItem(k)));
    return {count:notes.length,kind:notes[0]?.kind,body:notes[0]?.body,
      corrections:w.corrections,calls:w.top.sim.calls,
      turn:w.top.YWVecMemApp.db.get("SELECT active_variant,variant_count FROM turns WHERE id='test_report_turn'"),
      rules:w.top.YWVecMemApp.db.get("SELECT COUNT(*) n FROM rules WHERE source='ooc'").n};
  });
  assert.equal(result.count,1);assert.equal(result.kind,'report');
  assert.match(result.body,/本機測試備註/);assert.match(result.body,/本機測試回覆/);
  assert.deepEqual(result.corrections,[]);
  assert.equal(result.calls,0);assert.equal(result.rules,0);
  assert.deepEqual(result.turn,{active_variant:0,variant_count:1});
  console.log('The offline phone menu queued only one private report. No character call, feedback rule or regenerated variant.');
},{width:390,height:844});
