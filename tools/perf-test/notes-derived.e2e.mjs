// Local summaries and templates must preserve the source's visibility.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';
const width=Number(process.env.NOTE_WIDTH||390);
const probe=process.env.NOTE_DERIVED_PROBE==='1';
await withNotes({width,count:6,privacy:true},async({frame,page,home,launch})=>{
  const button=name=>frame.getByRole('button',{name,exact:true});
  const title=frame.locator('#ntitle');
  const db=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')));
  const saved=()=>frame.waitForFunction(()=>!WOS.instance()._dirty&&!WOS.instance().state.noteIssue);
  const unlock=async first=>{
    await frame.locator('button.nrow[aria-label="私密筆記"]').click();
    const dlg=frame.locator('[role=dialog][aria-label="私密筆記"]');
    for(const stage of first?['set','confirm']:['enter']){
      await frame.waitForFunction(s=>WOS.instance().state.lock?.ph===s,stage);
      for(const d of '8346')await dlg.getByRole('button',{name:d,exact:true}).click();
    }
    await frame.waitForFunction(()=>WOS.instance().state.scr==='list'&&WOS.instance().state.unlocked);
  };
  const original=()=>frame.locator('#nt-list button').filter({hasText:'僅限本人 1'}).first().click();
  const hide=async()=>{
    await home();
    assert.equal((await launch()).frame,frame);
    await frame.waitForFunction(()=>!WOS.instance().state.unlocked);
  };
  const clean=async()=>{
    const text=await frame.evaluate(()=>{
      const r=WOS.root();
      return [r.textContent,...[...r.querySelectorAll('input,textarea,[aria-label]')].map(n=>n.value||n.ariaLabel)].join('\n');
    });
    assert.doesNotMatch(text,/僅限本人|不出現在預覽/);
  };
  const templates=async()=>{
    await button('模板商店').click();
    await button('我的版型').click();
    await frame.waitForFunction(()=>WOS.instance().state.sarg==='mine');
  };
  const preview=async()=>{
    await button('WARMTH AI 整理').click();
    await button('摘要重點').click();
  };
  await unlock(true);
  await original();
  assert.equal(await title.inputValue(),'僅限本人 1');
  await button('更多').click();
  await button('存成版型').click();
  await saved();
  const before=await db();
  await preview();
  await button('建立新筆記').click();
  await frame.waitForFunction(()=>WOS.instance().state.db.notes.length===7);
  await saved();
  const summary=(await db()).notes[0];
  const flags={summaryLocked:!!summary.lock,privateTemplates:before.privateTpls?.length||0,
    publicTemplates:before.tpls.length};
  console.log(JSON.stringify(flags));
  if(probe)return;
  assert.ok(summary.blocks.some(b=>b.v.includes('不出現在預覽')));
  assert.deepEqual(flags,{summaryLocked:true,privateTemplates:1,publicTemplates:0});
  assert.deepEqual(summary.share,{});
  await hide();
  await clean();
  await templates();
  await clean();
  assert.equal(await frame.evaluate(k=>WOS.instance().newNote(k)??null,before.privateTpls[0].id),null);
  await frame.locator('[role=dialog][aria-label="模板商店"] button[aria-label="關閉"]').click();
  await unlock(false);
  await button('返回').click();
  await templates();
  const select=frame.getByRole('button',{name:/^僅限本人 1.*私密/});
  await select.click();
  await frame.waitForFunction(()=>WOS.instance().state.scr==='edit');
  assert.equal(await title.inputValue(),'僅限本人 1');
  await saved();
  const copy=(await db()).notes[0];
  assert.ok(copy.lock&&copy.id!==summary.id&&copy.id!=='probe_1');
  assert.equal(copy.blocks[0].v,'不出現在預覽 1');
  // Local rules run on the same turn. No stale text or classification
  // action from the protected note survives a hide or a note switch.
  await frame.evaluate(()=>{
    const e=WOS.instance(),original=e.later.bind(e);
    window.fakeWaits=0;
    e.later=(fn,ms)=>ms===820?++window.fakeWaits:original(fn,ms);
  });
  await button('WARMTH AI 整理').click();
  assert.equal(await button('選段請 AI 或角色幫忙').count(),0);
  assert.equal(await button('關鍵字分類').count(),0);
  await button('摘要重點').click();
  assert.deepEqual(await frame.evaluate(()=>[window.fakeWaits,WOS.instance().state.ai.ph]),[0,'preview']);
  await hide();
  assert.deepEqual(await frame.evaluate(()=>[WOS.instance().state.ai,WOS.instance().state.aiSel]),[null,null]);
  await clean();
  await frame.evaluate(()=>WOS.instance().openNote('probe_0'));
  await button('WARMTH AI 整理').click();
  await button('選段請 AI 或角色幫忙').waitFor();
  assert.equal(await frame.evaluate(()=>WOS.instance().state.ai.ph),'menu');
  await button('摘要重點').click();
  await button('插入下方').waitFor();
  assert.equal(await button('取代原文').count(),0);
  assert.equal(await frame.evaluate(()=>{
    const editor=WOS.instance(),before=JSON.stringify(editor.note().blocks);
    editor.aiApply('replace');
    return JSON.stringify(editor.note().blocks)===before&&editor.note().blocks.some(b=>b.ref==='probe_1');
  }),true);
  await frame.locator('[role=dialog][aria-label="WARMTH AI"] button[aria-label="關閉"]').click();
  await button('更多').click();
  await button('存成版型').click();
  await saved();
  assert.equal((await db()).tpls.length,1);
  await button('返回列表').click();
  await frame.evaluate(()=>WOS.instance().setState({scr:'lib'}));
  await templates();
  await clean();
  await frame.getByRole('button',{name:/^筆記樣本 0001/}).click();
  await saved();
  assert.equal((await db()).notes[0].lock,false);
  await frame.evaluate(()=>WOS.instance().setState({scr:'lib',nid:null}));
  await unlock(false);
  await button('返回').click();
  await templates();
  const forget=frame.getByRole('button',{name:/^移除版型.*僅限本人/});
  page.once('dialog',d=>d.dismiss());
  await forget.click();
  assert.equal((await db()).privateTpls.length,1);
  page.once('dialog',d=>d.accept());
  await forget.click();
  await forget.waitFor({state:'detached'});
  const after=await db();
  assert.equal(after.privateTpls.length,0);
  assert.equal(after.tpls.length,1);
  assert.ok(after.notes.find(n=>n.id===copy.id)?.lock);
  assert.ok(after.notes.find(n=>n.id==='probe_1')?.lock);
  console.log('Summary, private and ordinary templates, immediate local processing, cancellation and removal passed at',width);
});
