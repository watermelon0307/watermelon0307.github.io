// A drawn test page replaces the OS picker. No browser tab or actual
// desktop is captured. Only the local model fixture receives test images.
import assert from "node:assert/strict";

export async function exercise(page,shot,say,LLM,logs) {
  page.setDefaultTimeout(4300);
  const click=sel=>page.locator(sel).click();
  const wait=fn=>page.waitForFunction(fn,null,{timeout:6500});
  const act=name=>click('[data-share="'+name+'"]');
  const media=()=>LLM.calls.filter(c=>c.all.includes("data:image/jpeg;base64,"));
  const check=async n=>{
    for(let i=0;i<100&&media().length<n;i++)await page.waitForTimeout(35);
    assert.equal(media().length,n);
    await wait(()=>!YWCall.state.generating);
  };
  await page.evaluate(()=>{
    if(YWCall.state.output)YWCall.toggleSpeaker();
    const fixture=window.captureFixture={options:[],streams:[],mic:0,delay:false};
    navigator.mediaDevices.getUserMedia=async()=>{fixture.mic++;throw Error("Unexpected hardware access");};
    navigator.mediaDevices.getDisplayMedia=async args=>{
      fixture.options.push(args.audio);
      const canvas=document.createElement("canvas");
      canvas.width=1350;canvas.height=740;
      const ctx=canvas.getContext("2d");
      const draw=()=>{
        ctx.fillStyle="#dbedff";ctx.fillRect(0,0,1350,740);
        ctx.fillStyle="#25496f";ctx.font="bold 84px serif";
        ctx.fillText("餘溫學院",90,210);
        ctx.font="42px sans-serif";ctx.fillText("日本語   01   ｜  天氣與時間",90,325);
        ctx.fillStyle="#fff";ctx.fillRect(90,410,1160,200);
        ctx.fillStyle="#467499";ctx.font="62px serif";ctx.fillText("明日は晴れですか？",160,535);
      };
      draw();
      const stream=canvas.captureStream(5);fixture.streams.push(stream);
      const id=setInterval(()=>{if(stream.active)draw();else clearInterval(id);},110);
      if(fixture.delay)await new Promise(r=>fixture.resume=r);
      return stream;
    };
  });
  const preview=async(late=false)=>{
    await click('.wp-head [data-wcp="call"]');
    await click('.wcp [data-action="display"]');
    await page.waitForSelector(".wcp-screen");
    assert.equal(await page.evaluate(()=>captureFixture.streams.some(x=>x.active)),false);
    await act("pick");
    if(!late)await page.waitForSelector(".wcp-screen canvas:visible");
  };
  await preview();
  assert.equal(await page.textContent("#wcp-share-target"),"傳送至 llm.chatops.invalid");
  await shot(page,"screen-preview");
  assert.equal(media().length,0);
  await act("cancel");
  assert.equal(await page.evaluate(()=>captureFixture.streams.at(-1).active),false);
  await click(".wcp [data-action=close]");
  await preview();
  await page.fill("[data-share=question]","日文這一句怎麼念？");
  await act("send");
  await check(1);
  assert.equal(await page.evaluate(()=>captureFixture.streams.at(-1).active||YWCall.state.sharing),false);
  assert.ok(media()[0].all.includes("日文這一句怎麼念"));
  await say(page,"這一輪沒有圖片");
  await wait(()=>!YWCall.state.generating);assert.equal(media().length,1);
  await preview();await page.check("[data-share=repeat]");
  await act("send");await check(2);
  await wait(()=>!!document.querySelector(".wp-head [data-wcp=end-display]:not([hidden])"));
  await shot(page,"screen-live");
  await say(page,"繼續討論這張畫面");
  await check(3);
  await click(".wp-head [data-wcp=end-display]");
  await wait(()=>!YWCall.state.sharing&&!captureFixture.streams.some(x=>x.active));
  await preview();await page.check("[data-share=repeat]");await act("send");await check(4);
  await page.evaluate(()=>{
    document.querySelector(".call").hidden=true;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await wait(()=>!YWCall.state.sharing&&!captureFixture.streams.some(x=>x.active));
  await page.evaluate(()=>{
    document.querySelector(".call").hidden=false;
    document.dispatchEvent(new Event("visibilitychange"));captureFixture.delay=true;
  });
  await wait(()=>!YWCall.viewHidden);
  await preview(true);await act("cancel");await page.evaluate(()=>captureFixture.resume());
  await wait(()=>!captureFixture.streams.some(x=>x.active));
  await click(".wcp [data-action=close]");
  const s=await page.evaluate(()=>[captureFixture.options,captureFixture.mic,JSON.stringify(localStorage).includes("data:image/jpeg;base64,")]);
  assert.deepEqual(s[0],Array(5).fill(false));assert.equal(s[1],0);
  assert.ok(!JSON.stringify(await logs(page)).includes("data:image/jpeg;base64,"));
  await page.evaluate(()=>{captureFixture.delay=false;});
  await preview();await page.check("[data-share=repeat]");await act("send");await check(5);
  await page.evaluate(()=>YWCall.stop());
  await wait(()=>!captureFixture.streams.some(x=>x.active));
  console.log("✓ Screen consent, preview, once, explicit per-question refresh, minimize, late permission, no call-log images or hardware access.");
}
