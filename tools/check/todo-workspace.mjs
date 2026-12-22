import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// Disposable profile only. Change a task through another client while the
// first editor is open, and ensure neither the draft nor the remote edit wins
// without an explicit choice. The same flow runs after an offline update.
export async function verifyTasks(page,{offline=false}={}){
  const dir=process.env.TODO_SHOTS;
  if(dir)await mkdir(dir,{recursive:true});
  const shot=async label=>{
    if(!dir)return;
    const view=page.frameLocator('.wos-win.top.ready iframe').last();
    await view.locator('.wos-toast.on').waitFor({state:'hidden'});
    await page.screenshot({path:join(dir,label+'.png'),animations:'disabled',scale:'css'});
  };
  const home=async()=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  };
  const open=async name=>{
    await home();
    await page.evaluate(name=>name==='Settings.dc'?WarmthOS.openApp('#/life/todos'):WarmthOS.nav(name+'.html',{}),name);
    const doc=page.locator('.wos-win.top.ready iframe[src*="'+name+'.html"]').last();
    const f=await (await doc.elementHandle()).contentFrame();
    await f.waitForFunction(()=>window.WOS?.live&&window.YWTodoCore?.edit);
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    return f;
  };
  const confirm=async(el,expected,ok=true)=>{
    const [text]=await Promise.all([
      page.waitForEvent('dialog').then(async dialog=>{
        const s=dialog.message();
        if(ok)await dialog.accept();else await dialog.dismiss();
        return s;
      }),el.click()
    ]);
    assert.match(text,expected);
  };
  const title='整理讀書會的書單',revised='挑三本詩集帶去讀書會',note='帶上兩張空白書籤，留一張給下位讀者。';
  const work=await open('Workspace');
  await work.waitForSelector('#ws-td-in');
  const count=await page.evaluate(async()=> (await api('todos')).todos.length);
  await work.fill('#ws-td-in',title);
  await work.click('[data-f="todo"] .ws-add-b');
  const item=work.locator('[data-block="todos"] .ws-td').filter({hasText:title});
  await item.waitFor();
  const id=await item.getAttribute('data-id');
  const read=()=>page.evaluate(async id=>(await api('todos')).todos.find(row=>row.id===id),id);
  const update=async changes=>{
    const t=await read();
    return page.evaluate(([t,changes])=>api('todos/'+t.id,{revision:t.revision,...changes},'PUT'),[t,changes]);
  };
  await item.locator('[data-a="pin-todo"]').click();
  await item.locator('[data-a="pin-todo"][aria-pressed="true"]').waitFor();
  await item.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('list');
  const edit=work.locator('[data-block="todos"] [data-a="todo-edit"][data-id="'+id+'"]');
  await edit.click();
  const dialog=work.getByRole('dialog',{name:'編輯待辦'});
  const name=dialog.getByLabel('標題'),memo=dialog.getByLabel('備註'),due=dialog.locator('[type=datetime-local]');
  const save=dialog.getByRole('button',{name:'儲存',exact:true});
  await name.fill('   ');
  await save.click();
  assert.match(await dialog.getByRole('status').innerText(),/標題/);
  assert.equal((await read()).title,title);
  const today=await work.evaluate(()=>YWTodoCore.localMinute(Date.now()).slice(0,10));
  const local=today+'T19:15';
  await name.fill(revised);
  assert.equal(await dialog.getByRole('status').count(),0);
  await memo.fill(note);
  await dialog.getByText('改到明天').click();
  assert.notEqual((await due.inputValue()).slice(0,10),today);
  await due.fill(local);
  await name.focus();
  await name.blur();
  const bounds=await dialog.evaluate(box=>{
    const b=box.getBoundingClientRect();
    return b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1&&box.scrollWidth<=box.clientWidth+1;
  });
  assert(bounds,'dialog should fit frame');
  await shot('editor');
  await save.click();
  await dialog.waitFor({state:'detached'});
  const one=await read();
  assert.deepEqual([one.title,one.note,one.dueAt],[revised,note,await work.evaluate(s=>new Date(s).getTime(),local)]);
  assert.equal(await page.evaluate(async()=> (await api('todos')).todos.length),count+1);
  const pinned=work.locator('[data-block="pins"]').getByText(revised,{exact:true}).first();
  await pinned.waitFor();
  const agenda=work.locator('.ws-ev[data-src="todo"]').filter({hasText:revised});
  await agenda.waitFor();
  await agenda.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('calendar');
  console.log('✓ Editing one dated task refreshed the pin and calendar');
  await agenda.locator('[data-a=agenda-edit]').click();
  assert.equal(await memo.inputValue(),note);
  await name.fill('我的讀書筆記');
  const theirs=await update({title:'讀書會改到週六'});
  await save.click();
  await dialog.getByRole('button',{name:'載入新版',exact:true}).waitFor();
  assert.equal(await name.inputValue(),'我的讀書筆記');
  assert.equal((await read()).revision,theirs.revision);
  await work.waitForFunction(()=>{
    const b=document.querySelector('.yw-td-editor .td-controls:not([hidden]) + .td-actions')?.getBoundingClientRect();
    return b && b.bottom<=document.querySelector('.yw-td-editor').getBoundingClientRect().bottom+1;
  });
  await shot('conflict');
  await confirm(dialog.getByRole('button',{name:'載入新版',exact:true}),/草稿/,false);
  assert.equal(await name.inputValue(),'我的讀書筆記');
  await confirm(dialog.getByRole('button',{name:'載入新版',exact:true}),/草稿/);
  await work.waitForFunction(s=>document.querySelector('.yw-td-editor input')?.value===s,theirs.title);
  await dialog.getByText('清除時間').click();
  await save.click();
  await dialog.waitFor({state:'detached'});
  assert.equal((await read()).dueAt,null);
  await work.locator('.ws-ev[data-src="todo"]').filter({hasText:theirs.title}).waitFor({state:'detached'});
  await edit.click();
  await name.fill('留一份備用書單');
  await update({title:revised});
  await save.click();
  await confirm(dialog.getByRole('button',{name:'另存一份',exact:true}),/新標題/);
  await dialog.waitFor({state:'detached'});
  const list=await page.evaluate(async()=> (await api('todos')).todos);
  assert.equal(list.length,count+2);
  assert.equal(list.find(row=>row.title==='留一份備用書單')?.note,note);
  assert.equal((await read()).title,revised);
  console.log('✓ Older drafts kept for reload or explicit copy, deadline removed');
  await edit.click();
  const old=await read();
  await update({done:true});
  const done=await read();
  const rejected=await page.evaluate(async t=>(await fetch('/api/todos/'+t.id,{method:'DELETE',
    headers:{'content-type':'application/json'},body:JSON.stringify({revision:t.revision})})).status,old);
  assert.equal(rejected,409);
  assert.equal((await read()).revision,done.revision);
  await dialog.getByText('取消').click();
  const settings=await open('Settings.dc');
  await settings.waitForFunction(()=>window.WOS?.instance?.()?.push);
  await settings.waitForSelector('[data-life=page]');
  const share=settings.locator('[data-life=share] [role=switch]').first();
  const replies=settings.locator('[data-life=todo-replies] button');
  await settings.waitForSelector('[data-act=done-toggle]');
  const doneToggle=settings.locator('[data-act=done-toggle]');
  if(await doneToggle.getAttribute('aria-expanded')!=='true')await doneToggle.click();
  const row=settings.locator('[data-todo="'+id+'"]');
  await row.locator('button.tdn').click();
  const panel=settings.locator('.yw-td-editor');
  await panel.getByLabel('備註').fill('已經放進書袋了。');
  await panel.getByRole('button',{name:'儲存'}).click();
  await panel.waitFor({state:'detached'});
  assert.equal((await read()).doneAt,done.doneAt);
  assert.equal((await read()).note,'已經放進書袋了。');
  await row.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('done');
  await row.locator('[role=checkbox]').click();
  await settings.waitForFunction(id=>document.querySelector('[data-todo="'+id+'"] [role=checkbox][aria-checked=false]:not(:disabled)'),id);
  assert.equal((await read()).doneAt,null);
  assert.equal(await replies.getAttribute('aria-checked'),'false');
  if(await share.getAttribute('aria-checked')!=='true')await share.click();
  await settings.waitForSelector('[data-life=todo-replies] button:not(:disabled)');
  await replies.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('permission');
  await confirm(replies,/消耗額度/,false);
  assert.equal(await page.evaluate(async()=> (await api('life/share')).todoReplies),false);
  await confirm(replies,/消耗額度/);
  await settings.waitForSelector('[data-life=todo-replies] [aria-checked=true]:not(:disabled)');
  assert.equal(await page.evaluate(async()=> (await api('life/share')).todoReplies),true);
  await share.click();
  await settings.waitForSelector('[data-life=todo-replies] [aria-checked=false]:disabled');
  const off=await page.evaluate(()=>api('life/share'));
  assert.deepEqual([off.todos,off.todoReplies],[false,false]);
  await row.locator('button.tdn').click();
  await panel.getByLabel('標題').fill('未存草稿');
  await page.evaluate(async id=>{
    const r=(await api('todos')).todos.find(t=>t.id===id);
    await api('todos/'+id,{revision:r.revision},'DELETE');
  },id);
  await panel.getByRole('button',{name:'儲存'}).click();
  await panel.getByRole('button',{name:'另存一份',exact:true}).waitFor();
  assert.equal(await panel.getByRole('button',{name:'載入新版',exact:true}).isVisible(),false);
  assert.equal(await read(),undefined);
  assert.equal(await panel.getByLabel('標題').inputValue(),'未存草稿');
  await confirm(panel.getByText('取消'),/放棄/);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  if(offline){
    await page.evaluate(()=>window.__yuwenLocal.flush());
    assert(await page.evaluate(()=>!navigator.onLine));
  }else{
    await settings.locator('button.tdn').first().click();
    await panel.getByLabel('標題').fill('不跨身分帶過去');
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'another_fixture'}})));
    await panel.waitFor({state:'detached'});
  }
  await home();
  console.log('✓ Completed tasks keep timestamps, sharing revocation, stale delete and draft cleanup');
}
