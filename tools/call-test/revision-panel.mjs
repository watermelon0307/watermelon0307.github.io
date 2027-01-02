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
  const revise=page.locator('#root .call [data-wcp="revise"]');
  const proceed=page.locator('#root .call [data-wcp="resume"]');
  await inject("等我說完，好嗎？");
  await proceed.waitFor({state:"visible"});
  assert.ok(!await revise.isVisible());
  await inject("我們週三",true);
  assert.equal(await page.locator(edit).count(),0);
  await inject(phrase);
  await revise.waitFor({state:"visible"});
  // The name starts a sentence about a role. It does not lift the hold.
  await inject("餘溫和",true);
  assert.ok(await revise.isDisabled() && await proceed.isDisabled());
  await inject("餘溫和小川也要一起去。");
  assert.ok(await page.evaluate(()=>YWCall.state.paused));
  assert.equal(await revise.innerText(),"移除末段");
  await shot(page,"pause-addition");
  for (const [width,height] of [[320,486],[375,667],[568,320],[667,300],[844,390],[1024,768]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(180);
    const targets=await page.locator('.call :is(.wp-status,.wp-opts) button:visible').evaluateAll(buttons=>
      buttons.map(b=>{
        const {x,y,width:w,height:h}=b.getBoundingClientRect();
        return {x,y,w,h,hit:b.contains(document.elementFromPoint(x+w/2,y+h/2))};
      }));
    assert.equal(targets.length,4);
    for (const [i,a] of targets.entries()) {
      assert.ok(a.hit && a.h>=44 && a.w>=44 && a.x>=0 && a.x+a.w<=width+1 && a.y>=0 && a.y+a.h<=height+1);
      for (const b of targets.slice(i+1)) {
        assert.ok(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y,
          JSON.stringify({width,height,a,b}));
      }
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(180);
  await revise.click();
  assert.equal(await revise.innerText(),"還原末段");
  assert.ok(await page.evaluate(()=>YWCall.state.paused));
  assert.equal((await requests()).length,0);
  await shot(page,"pause-removed");
  await revise.click();
  assert.equal(await revise.innerText(),"移除末段");
  await revise.click();
  assert.equal((await requests()).length,0);
  await proceed.click();
  await revise.waitFor({state:"hidden"});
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
