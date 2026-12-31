// In-call controls with the real app shell, without requesting device access.
import assert from "node:assert/strict";

export async function exercise(p,shot) {
  const click=sel=>p.locator(sel).click({timeout:3500});
  const tab=id=>click("dialog.wcp [data-tab='"+id+"']");
  const apply=()=>click("dialog.wcp [data-action=apply]");
  const pref=k=>"dialog.wcp [data-pref='"+k+"']";
  const read=()=>p.evaluate(()=>({
    id:YWCall.state.id,live:YWCall.state.micOn,
    audio:YWCall.state.output,cc:YWCall.state.captions,
    p:YWCall.preferences,role:YWCall.state.charId,
    v:WarmthRhythm.dna(YWCall.state.charId),mode:WarmthRhythm.mode()
  }));
  const begin=await read();
  assert.ok(begin.id&&begin.role);
  assert.equal(begin.live,false);
  const noCapture=await p.evaluate(()=>{
    const m=navigator.mediaDevices;
    if(!m) return false;
    window.qaPanelCapture=0;
    window.qaOldCapture=m.getUserMedia;
    m.getUserMedia=()=>{window.qaPanelCapture++;return Promise.reject(new Error("unexpected capture"));};
    return true;
  });
  assert.equal(begin.p.learn,false);
  const sizes=[[320,568],[375,667],[414,896],[568,320],[844,390],[820,1080],[1440,900],[390,844]];
  for (const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(275);
    const layout=await p.evaluate(()=>{
      const el=document.querySelector(".call");
      const root=el.getBoundingClientRect();
      const items=Array.from(document.querySelectorAll(".call button,.wos-pill")).filter(b=>b.offsetWidth&&getComputedStyle(b).visibility!=="hidden");
      return {
        outside:items.filter(b=>{
          const r=b.getBoundingClientRect();
          return r.width<42||r.height<40||r.left<0||r.top<0||r.bottom>innerHeight+1||r.right>innerWidth+1 ||
            !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        }).map(b=>b.innerText||b.getAttribute("aria-label")),
        spill:el.scrollWidth-root.width,
        inset:[root.x,root.y,innerWidth-root.right,innerHeight-root.bottom],
        portrait:el.querySelector(".top .avatar")?.getBoundingClientRect().height,
        ctrl:el.querySelector(".ctrls").getBoundingClientRect().left,
        name:el.querySelector(".top h2").getBoundingClientRect().right,
        head:getComputedStyle(document.querySelector(".app"),"::after").display
      };
    });
    assert.deepEqual(layout.outside,[],JSON.stringify({width,height,layout}));
    assert.ok(layout.spill<2);
    assert.equal(layout.head,"none");
    if(width>480)assert.ok(layout.inset.every(n=>Math.abs(n)<=1),JSON.stringify(layout));
    if(width===844||width===568){
      assert.ok(layout.portrait>50&&layout.ctrl>layout.name,JSON.stringify(layout));
    }
    if(width===320||width===844||width===1440)await shot(p,"call-"+width);
  }
  // A tall role name and the composer used to leave only 4px for captions.
  const composer=p.getByRole("button",{name:"打字",exact:true}).first();
  await composer.click();
  await p.waitForSelector(".call .typebox");
  await p.evaluate(()=>{
    const append=(selector,before,text)=>{
      const part=document.createElement("span");
      part.className="qa-size";part.textContent=text;
      document.querySelector(selector)[before?"prepend":"append"](part);
    };
    append(".call .top h2",true,"長名字和 AI 標記應能同時顯示");
    append(".call>.subs",false,"日文と中文。複數行即時字幕。Longer multilingual captions. ".repeat(4));
  });
  for(const [width,height] of [[568,320],[320,568],[380,768],[402,926],[390,844]]){
    await p.setViewportSize({width,height});
    await p.waitForTimeout(120);
    const layout=await p.evaluate(()=>{
      const sub=document.querySelector(".call>.subs"),tag=document.querySelector(".call .top h2");
      const controls=document.querySelector(".call>.ctrls").getBoundingClientRect();
      const cap=sub.getBoundingClientRect();
      return {height:cap.height,gap:controls.top-cap.bottom,spill:controls.bottom-innerHeight,
        ai:getComputedStyle(tag,"::after").position,margin:parseFloat(getComputedStyle(tag).paddingInlineEnd)};
    });
    assert.ok(layout.height>=48&&layout.gap>=-1&&layout.spill<=1,JSON.stringify({width,height,layout}));
    assert.ok(layout.ai==="absolute"&&layout.margin>=31);
  }
  await p.evaluate(()=>document.querySelectorAll(".qa-size").forEach(el=>el.remove()));
  await composer.click();
  await p.waitForSelector(".call .typebox",{state:"hidden"});
  await click("[data-wcp=sense]");
  assert.equal(await p.locator(".wcp [role=switch][aria-checked=true]").count(),10);
  await shot(p,"voice-sense");
  await click(".wcp [data-switch=learn]");
  await p.keyboard.press("Escape");
  assert.deepEqual(await read(),begin);
  // Use a synthetic timestamp trace only for the layout and clear action.
  await p.evaluate(()=>{
    window.WarmthRhythm.note("spoken",820);
    window.YWCall.turns.push({t:{speechEnd:100000,sttBack:100211,sent:100246,first:100421,seg1:100633,
      tts1Req:100633,tts1Back:100788,audio1:100820}});
    window.YWCall.turns.push({t:{sent:110000,audio1:110276}});
  });
  await click("[data-wcp=call]");
  assert.equal(await p.locator("[data-switch=compactVoice]").getAttribute("aria-checked"),"true");
  await click(".wcp [data-switch=compactVoice]");
  assert.equal(await p.locator("[data-switch=compactVoice]").getAttribute("aria-checked"),"false");
  await click(".wcp-latency summary");
  assert.equal(await p.locator(".wcp-tick").count(),6);
  assert.match(await p.locator(".wcp-latency").innerText(),/820 ms/);
  assert.ok(await p.locator(".wcp-latency").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await click(".wcp [data-action=clear-metrics]");
  assert.deepEqual(await p.evaluate(()=>[YWCall.latency,YWCall.metrics,YWCall.turns.length]),[null,{},0]);
  await p.keyboard.press("Escape");
  assert.deepEqual(await read(),begin);
  await click("[data-wcp=language]");
  await shot(p,"language");
  assert.ok(await p.locator(pref("mode")+" option").count()>=20);
  assert.equal(await p.locator(".wcp [data-locale=listen]").count(),1);
  assert.equal(await p.locator(".wcp [data-language]").count(),0);
  await tab("preview");
  const demos=await p.locator(".wcp [data-case]").count();
  const result=p.locator("#wcp-results");
  assert.match(await result.innerText(),/等待指示/);
  await shot(p,"thinking");
  // Buttons re-render on sample change. No interim command may leak
  // into the live language lock, change settings or submit user input.
  for (let i=0;i<demos;i++) {
    await click('.wcp [data-case="'+i+'"]');
    const text=await result.innerText();
    assert.doesNotMatch(text,/NaN|undefined|null/);
    if(i===1) assert.match(text,/繼續聆聽/);
    if(i===4) assert.match(text,/略過/);
    if(i===7) assert.match(text,/really/);
    if(i===9) assert.match(text,/日語/);
  }
  const enter=async text=>p.locator(pref("sample")).fill(text);
  const nextTurn=()=>click('[data-action="next-trial"]');
  const status=p.locator(".wcp-trial");
  await enter('等等，我還沒說完。');
  await nextTurn();
  assert.match(await status.innerText(),/等待指示/);
  await enter("今天很適合散步。");
  assert.match(await result.innerText(),/暫不回覆/);
  await enter('可以回答了');await nextTurn();
  await enter('接下來用日語回答我。');await nextTurn();
  assert.match(await status.innerText(),/指定回覆.*日語/);
  await enter('What kind of movies do you recommend?');
  assert.match(await result.innerText(),/回覆語言\s*日語/);
  await nextTurn();
  await enter('恢復自動跟隨。');await nextTurn();
  await enter('有冇啲搞笑嘅電影呀？');
  assert.match(await result.innerText(),/回覆語言\s*粵語/);
  await shot(p,'follow');
  await click('[data-action="clear-trial"]');
  assert.equal(await status.count(),0);
  assert.equal(await p.locator(pref("sample")).inputValue(),'');
  await p.locator(pref("sample")).fill('<img src=x onerror=alert(1)>');
  assert.equal(await p.locator("dialog.wcp img").count(),0);
  await tab("voice");
  await p.locator(pref("style")).selectOption("calm");
  await p.locator(pref("speed")).fill("1.1");
  await p.locator(pref("words")).fill("AI = 人工智慧");
  await shot(p,"dna");
  await tab("sense");
  await click(".wcp [data-value=patient]");
  await tab("language");
  await p.locator(pref("mode")).selectOption("fixed");
  const pick=field=>click(".wcp [data-locale="+field+"]");
  const search=p.locator(".wcp-languages input");
  const choice=id=>p.locator('.wcp-languages [data-language="'+id+'"]');
  assert.equal(await p.locator(".wcp-languages").count(),0);
  await pick("listen");
  assert.equal(await choice("").getAttribute("aria-pressed"),"true");
  assert.ok(await p.locator(".wcp [data-language]").count()>=101);
  await search.fill("廣東話");
  assert.equal(await choice("yue-HK").isVisible(),true);
  await search.fill("nothing-'<>");
  assert.equal(await p.locator(".wcp-languages [data-language]").count(),0);
  await click(".wcp-languages [aria-label=返回語言設定]");
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.locale),"listen");
  await pick("target");
  assert.equal(await choice("").count(),0);
  assert.equal(await p.locator(".wcp-languages [data-language]").count(),await p.evaluate(()=>Object.keys(WarmthPolyglot.catalogue).length));
  await shot(p,"locale-all");
  await search.fill("ja");
  await shot(p,"locale-search");
  await search.fill("日本語");
  await search.press("ArrowDown");
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.language),"ja-JP");
  await p.keyboard.press("Enter");
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.locale),"target");
  await click(".wcp [data-value=both]");
  await pick("subtitle");
  await p.keyboard.press("Escape");
  await p.waitForSelector(".wcp-languages",{state:"detached"});
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.locale),"subtitle");
  assert.deepEqual(await read(),begin);
  await apply();
  const mid=await read();
  assert.equal(mid.id,begin.id);
  assert.equal(mid.v.style,"calm");
  assert.equal(mid.v.speed,1.1);
  assert.equal(mid.p.sensitivity,"patient");
  assert.equal(mid.p.captions,"both");
  assert.equal(mid.p.target,"ja-JP");
  assert.equal(mid.p.mode,"fixed");
  assert.match(await p.locator(".wp-opts").innerText(),/日語/);
  await click(".wp-captions");
  assert.equal(await p.locator(".call .subs").isVisible(),false);
  await click(".wp-speaker");
  assert.equal((await read()).audio,false);
  assert.equal((await read()).cc,true);
  await click(".wp-speaker");
  await click("[data-wcp=call]");
  await tab("music");await shot(p,"singing");
  for(const key of ["voice","sense","language"]) {
    await tab(key);
    await click(".wcp [data-action=reset]");
  }
  await apply();
  assert.deepEqual(await read(),begin);
  await p.evaluate(()=>document.documentElement.classList.add("wk-night"));
  await shot(p,"call-night");
  await p.evaluate(()=>document.documentElement.classList.remove("wk-night"));
  if (noCapture) {
    assert.equal(await p.evaluate(()=>{
      navigator.mediaDevices.getUserMedia=window.qaOldCapture;
      delete window.qaOldCapture;
      return window.qaPanelCapture;
    }),0);
  }
  console.log("✓ "+sizes.length+" viewport sizes, long captions, 20 language modes, "+demos+" local previews, cancel/confirm/reset, speaker and captions without capture");
}
