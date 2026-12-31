// Browser-local fixture. A fresh, isolated role and no external requests.
import assert from "node:assert/strict";
export async function exercise(page,shot,say,api,cid) {
  page.setDefaultTimeout(4600);
  const first="明日はいっしょに図書館で勉強しよう。",edit="明年春天想學日語，先從星座的名字開始。";
  const press=name=>page.locator('.wcp-memos [data-note="'+name+'"]').first().click();
  const read=()=>page.evaluate(()=>WarmthCallContext.notes(YWCall.state.id,YWCall.state.charId));
  const picked=item=>page.evaluate(item=>WarmthCallContext.reference(YWCall.state.id,YWCall.state.charId,item),item);
  const done=async()=>{
    await page.waitForFunction(()=>!document.querySelector(".wcp-memos [data-note=confirm]")||
      !/正在/.test(document.querySelector(".wcp-memos [role=status]")?.textContent||"正在"));
    const text=await page.textContent(".wcp-memos [role=status]");
    assert.match(text,/已儲存|已刪除/);
  };
  const id=await page.evaluate(()=>{
    if(YWCall.state.output) YWCall.toggleSpeaker();
    return YWCall.state.id;
  });
  const add=(characterId,content)=>api(page,"/api/calls/"+encodeURIComponent(id)+"/notes",{body:{characterId,content}});
  assert.equal((await add("another","不允許")).status,409);
  assert.equal((await add(cid,"x".repeat(501))).status,400);
  await say(page,first);
  await page.waitForFunction(()=>!YWCall.state.generating);
  await page.click('.wp-head [data-wcp="call"]');
  await page.click('[data-action="notes"]');
  await page.waitForSelector(".wcp-memos");
  try {
    const info=await read();
    assert.ok(info?.enabled&&!info.auto);
    assert.equal(info.rows.length,0);
    await press("last");
    assert.equal(await page.inputValue(".wcp-memos textarea"),first);
    await press("confirm");await done();
    const row=(await read()).rows[0];
    assert.equal(await picked(row),first);
    assert.equal(await page.evaluate(()=>YWCall.noteChannel()),undefined);
    await press("edit");
    await page.fill(".wcp-memos textarea",edit);await press("confirm");await done();
    assert.equal(await picked(row),"");
    const after=(await read()).rows[0];
    assert.equal(await picked(after),edit);
    await shot(page,"notes");
    await press("write");
    await page.fill(".wcp-memos textarea","<em>これは保存しない</em>");
    await press("cancel");
    assert.equal((await read()).rows.length,1);
    await press("delete");await press("cancel");
    assert.equal(await picked(after),edit);
    await press("delete");await press("confirm");await done();
    assert.equal(await picked(after),"");
    assert.equal((await read()).rows.length,0);
    assert.equal((await api(page,"/api/characters/"+encodeURIComponent(cid)+"/memories?all=1"))
      .body.memories.some(r=>r.id===after.id||r.id===row.id),false);
    await press("write");await page.fill(".wcp-memos textarea","離開時丟棄");
    await page.evaluate(()=>YWCall.stop());
    await page.waitForSelector(".wcp-memos",{state:"detached"});
    assert.equal(await read(),undefined);
    assert.equal((await add(cid,"掛斷後無法寫入")).status,409);
    console.log("✓ Notes stay with one character. Explicit save, multilingual edit, deletion and invalidation verified.");
  } catch(err) {
    console.log(await page.textContent(".wcp-memos").catch(()=>"no drawer"));
    throw err;
  }
}
