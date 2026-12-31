import assert from "node:assert/strict";
export async function exercise(page,shot,say) {
  page.setDefaultTimeout(2700);
  const click=sel=>page.click(sel);
  const wait=async fn=>{
    try {await page.waitForFunction(fn,null,{timeout:6500});}
    catch(e){
      console.error(await page.evaluate(()=>[YWCall.state.phase,YWCall.phrases,document.querySelector("dialog[open] footer")?.textContent,document.querySelector(".cs-dictionary")?.innerText,document.querySelector(".wcp-feedback")?.textContent]));
      throw e;
    }
  };
  const action=k=>click('.cs-dialog [data-act="'+k+'"]');
  assert.equal(await page.evaluate(()=>!!performance.getEntriesByType("resource").find(e=>e.name.includes("call-study."))),false);
  await page.evaluate(()=>{if(YWCall.state.output)YWCall.toggleSpeaker();});
  await say(page,"確認學院");
  await wait(()=>YWCall.phrases.some(x=>x.text.includes("学生")));
  await click(".wp-opts [data-wcp=language]");
  await click(".wcp [data-action=study]");
  await wait(()=>document.querySelector(".cs-dictionary [data-word]"));
  await shot(page,"study-subtitle");
  assert.ok((await page.innerText(".cs-source")).includes("学生"));
  assert.match(await page.innerText(".cs-dictionary"),/JLPT N5/);
  await click(".cs-dictionary [data-word]");
  const word=await page.inputValue(".cs-dialog textarea[name=text]");
  await page.fill(".cs-dialog textarea[name=sub]","自訂語伴筆記");
  await click('.cs-dialog [type=submit]');
  await wait(()=>document.querySelector(".cs-notes")?.textContent.includes("自訂語伴筆記"));
  await shot(page,"study-note");
  await action("edit");
  await page.fill(".cs-dialog textarea[name=sub]","我的筆記 <b>文字</b>");
  await click('.cs-dialog [type=submit]');
  assert.equal(await page.locator(".cs-notes b").count(),0);
  await action("review");await action("reveal");await action("known");
  await action("call");await action("edit");await click('.cs-dialog [type=submit]');
  assert.ok(await page.evaluate(()=>!localStorage.getItem("warmth.local.call.cards.v1").includes("確認學院")));
  await page.evaluate(()=>document.querySelector(".call .ctrls .c.red").click());
  await wait(()=>!YWCall.state.id&&!document.querySelector("dialog.cs-dialog"));
  assert.deepEqual(await page.evaluate(()=>YWCall.phrases),[]);
  await page.evaluate(()=>WarmthOS.nav("Academy.html"));
  await wait(()=>[...document.querySelectorAll('iframe[src*="Academy.html"]')].some(f=>f.contentDocument.querySelector('[data-a="call-cards"]')));
  const fr=page.frames().find(f=>f.url().includes("/os/Academy.html"));
  await fr.click('[data-a="call-cards"]');
  await fr.waitForSelector(".cs-dialog .cs-source");
  assert.match(await fr.innerText(".cs-dialog nav"),/收藏 2/);
  await shot(page,"academy-cards");
  await fr.click('[data-act="next"]');
  assert.equal(await fr.innerText(".cs-source"),word);
  assert.match(await fr.innerText(".cs-notes"),/我的筆記/);
  await fr.click('[data-act="remove"]');
  await fr.click('[data-act="remove"]');
  assert.match(await fr.innerText(".cs-dialog nav"),/收藏 1/);
  console.log("✓ Reviewed Japanese subtitle, private editable cards, spaced review, cleanup, Academy integration.");
}
