import assert from "node:assert/strict";

// Real call surface and history. Stub only the recognition events. Opening,
// editing and cancelling must never submit a second copy of the utterance.
export async function exercise(page,shot,LLM){
  const edit="#root .call .yc-revise",input="#root .call .typebox :is(input,textarea)";
  const send="#root .call .typebox [type=submit]",cancel="#root .call .yc-drop-edit";
  const requests=()=>page.evaluate(()=>window.revisionRequests);
  const call=await page.evaluate(()=>{
    if(YWCall.state.output)YWCall.toggleSpeaker();
    localStorage.setItem("warmth.local.call.engine","hybrid");
    window.revisionRequests=[];
    const forward=window.fetch;
    window.fetch=(url,opts)=>{
      if(typeof url==="string"&&/\/api\/calls\/[^/]+\/say$/.test(url))revisionRequests.push(JSON.parse(opts.body));
      return forward(url,opts);
    };
    window.YWSTT={canListen:true,engine:"browser",ios:true,auto(end,partial,cont,o){
      window.transcribe=(s,draft)=>{
        o.onState("speaking","browser");
        if(draft)return partial(s);
        o.onState("listening","browser");
        end(s,{confidence:.999,endAt:Date.now(),sttAt:Date.now()});
      };
      o.onState("listening","browser");
      return {abort(){}};
    }};
    document.querySelector(".call .ctrls button.cbtn")?.click();
    return YWCall.state.id;
  });
  await page.waitForFunction(()=>typeof window.transcribe==="function");
  const phrase="我們週三去看海，好嗎？",fixed="我們週五去看海，好嗎？";
  LLM.replies.push(["週三","週三要幾點出發？"]);
  const inject=(s,partial=false)=>page.evaluate(([s,part])=>transcribe(s,part),[s,partial]);
  await inject("我們週三",true);
  assert.equal(await page.locator(edit).count(),0);
  await inject(phrase);
  await page.waitForSelector(edit);
  await page.waitForFunction(()=>revisionRequests.length===1&&!YWCall.state.generating);
  await shot(page,"revise-subtitle");
  await page.click(edit);
  await page.waitForSelector(cancel);
  const seed=await page.inputValue(input);
  assert.equal(seed,"更正，"+phrase);
  assert.ok(await page.isDisabled(send));
  await page.press(input,"Control+Enter");
  assert.equal((await requests()).length,1);
  const tooLong="更正，"+"甲".repeat(998);
  await page.fill(input,tooLong);
  await page.click(send);
  assert.equal((await requests()).length,1);
  assert.equal(await page.inputValue(input),tooLong);
  await page.fill(input,"更正，"+fixed);
  await page.getByText("更正內容太長",{exact:true}).waitFor({state:"hidden"});
  await page.locator(input).evaluate(el=>el.setSelectionRange(6,7));
  await shot(page,"revise-keyboard");
  for(const [width,height] of [[320,486],[390,548],[844,390],[667,300]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(180);
    for(const selector of [input,send,cancel]){
      const box=await page.locator(selector).boundingBox();
      assert.ok(box&&box.x>=0&&box.x+box.width<=width+1&&box.y>=0&&box.y+box.height<=height+1,
        JSON.stringify({selector,width,height,box}));
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.click(cancel);
  assert.equal((await requests()).length,1);
  await page.locator("#root .call .ctrls button.cbtn").filter({hasText:"打字"}).click();
  await page.fill(input,"自己寫到一半的文字");
  await page.click(edit);
  assert.equal(await page.inputValue(input),"自己寫到一半的文字");
  await page.fill(input,"");await page.click(edit);
  await page.fill(input,"更正，"+fixed);
  await page.click(send);
  await page.waitForFunction(()=>revisionRequests.length===2&&!YWCall.state.generating);
  const rows=await requests();
  assert.deepEqual(rows.map(r=>r.text),[phrase,"更正，"+fixed]);
  assert.ok(!rows[1].display&&!rows[1].mayContinue&&!rows[1].sing);
  assert.equal(await page.locator(edit).count(),0);
  assert.equal(await page.inputValue(input),"");
  assert.equal(await page.evaluate(()=>YWCall.state.id),call);
  const history=await page.evaluate(async id=>(await (await fetch("/api/calls/"+id)).json()).transcript,call);
  assert.deepEqual(history.filter(x=>x.who==="user").map(x=>x.text),[phrase,"更正，"+fixed]);
  await inject("What time should we meet?");
  await page.waitForSelector(edit);
  await page.click(edit);
  assert.equal(await page.inputValue(input),"I meant to say, What time should we meet?");
  await page.click(cancel);
  await page.evaluate(()=>YWCall.stop());
  console.log("PASS no interim edit, no automatic resend, no draft clobber, one explicit correction and original transcript retained");
}
