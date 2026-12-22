// A real /note command while Notes is parked, followed by an edit from the
// previously open instance. Verify both stores. No model or remote service.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';

await withNotes({count:5},async({frame,page,home,launch})=>{
  const observe=process.env.NOTE_OBSERVE==='1';
  const cold=process.env.NOTE_COLD==='1';
  let resume,waiting=false;
  const gate=new Promise(resolve=>{resume=resolve});
  if(cold)await page.route(/\/os\/chat-menu\.js(?:\?.*)?$/,async route=>{
    waiting=true;
    await gate;
    await route.continue().catch(()=>{});
  });
  const text='週日讀書會\n15 時一起校稿';
  await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp, at=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'reader_note','讀書會角色',JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        'note_chat','["reader_note"]',at,at,at);
    });
    await __yuwenLocal.flush();
  });
  await home();
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Main"]'));
  const chat=await (await page.locator('.wos-win.top.ready iframe').elementHandle()).contentFrame();
  await chat.waitForFunction(cold=>!!WOS.instance()?.__live?.keyOfConv?.note_chat &&
    (cold||!!WOS.instance().__xm),cold);
  await chat.evaluate(()=>WOS.instance().__openConv('note_chat'));
  await chat.waitForFunction(()=>WOS.instance().__viewingConv?.()==='note_chat');
  try{
    if(cold){
      for(let tries=0;!waiting&&tries<150;tries++)await page.waitForTimeout(50);
      assert.ok(waiting,'Chat menu request is still in flight');
      assert.equal(await chat.evaluate(()=>!!WOS.instance().__xm),false);
      const keep=async cmd=>{
        await chat.locator('#draft').fill(cmd);
        await chat.locator('.cr-send').click();
        assert.equal(await chat.locator('#draft').inputValue(),cmd);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes.length),5);
      };
      await keep('/note');
      await keep('/search 這是本機查詢');
      await chat.evaluate(()=>{
        const native=Storage.prototype.setItem;
        window.endWriteFailure=()=>{Storage.prototype.setItem=native};
        Storage.prototype.setItem=function(k,v){
          if(String(k).endsWith('warmth.notes'))throw new DOMException('Quota exceeded','QuotaExceededError');
          return native.call(this,k,v);
        };
      });
      await keep('/note '+text);
      await chat.evaluate(()=>endWriteFailure());
    }
    await chat.locator('#draft').fill('/note '+text);
    await chat.locator('.cr-send').click();
    await chat.waitForFunction(()=>WOS.instance().state.draft==='',null,{timeout:7500});
    if(cold)assert.equal(await chat.evaluate(()=>!!WOS.instance().__xm),false);
  }finally{ resume(); }
  if(cold)await chat.waitForFunction(()=>!!WOS.instance().__xm);
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes);
  const created=(await read())[0];
  assert.equal(created.blocks[0].v,text);
  assert.equal(created.lock,false);
  assert.deepEqual(created.share,{});
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) AS n FROM messages WHERE conversation_id='note_chat'").n),0);
  await home();
  const fresh=await launch();
  assert.equal(fresh.frame,frame);
  const present=await frame.evaluate(id=>!!WOS.instance().note(id),created.id);
  if (!observe) {
    assert.ok(present,'Returning to Notes must include the new chat entry');
    await frame.locator('button[aria-label^="全部備忘錄"]').click();
    await frame.locator('button[aria-label="週日讀書會"]').waitFor();
    await frame.getByRole('button',{name:'筆記樣本 0001',exact:true}).click();
  } else {
    await frame.evaluate(()=>WOS.instance().openNote('probe_0'));
  }
  const title='校稿後的修訂';
  await frame.locator('#ntitle').fill(title);
  await page.waitForFunction(title=>JSON.parse(localStorage.getItem('warmth.notes')).notes.find(n=>n.id==='probe_0').title===title,title);
  const stored=await read();
  const copies=stored.filter(n=>n.id===created.id && n.blocks[0].v===text);
  console.log('Reopen',JSON.stringify({present,total:stored.length,copies:copies.length}));
  if (observe) return;
  assert.equal(copies.length,1);
  assert.equal(stored.length,6);
  await home();
  // A phone shortcut carries a stable ID, even when the viewer is cached.
  await page.evaluate(id=>localStorage.setItem('warmth.notes.open',id),created.id);
  assert.equal((await launch()).frame,frame);
  await frame.waitForFunction(id=>WOS.instance().state.nid===id && document.getElementById('ntitle')?.value==='週日讀書會',created.id);
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.notes.open')),null);
  // Before the editor's debounced write runs, another source appends a note.
  await frame.locator('#ntitle').fill('桌面版讀書會');
  const fast=await chat.evaluate(()=>ywChatCommand('/note 第二份紀錄',{},()=>{}));
  assert.equal(fast,true);
  await home();
  const joined=await read();
  assert.equal(joined.length,7);
  assert.equal(new Set(joined.map(n=>n.id)).size,7);
  assert.equal(joined.find(n=>n.id===created.id).title,'桌面版讀書會');
  assert.equal(joined.filter(n=>n.blocks[0].v==='第二份紀錄').length,1);
  assert.equal(joined.find(n=>n.id==='probe_0').title,title);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) AS n FROM messages WHERE conversation_id='note_chat'").n),0);
  console.log('Chat command, parked editor, shortcut and concurrent addition passed.');
});
