// Actual local score, worklet and PCM, with an oscillator as the input.
// No physical devices, network service, paid model, microphone or song.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function exercise(p,shot) {
  await p.setViewportSize({width:390,height:844});
  const button=id=>p.locator('[data-take="'+id+'"]');
  const box=p.locator(".wcp-take [type=checkbox]");
  const notice=p.locator(".wcp-take [role=status]");
  const action=id=>p.locator('.wcp [data-action="'+id+'"]').click({timeout:4800});
  const wait=async(fn,ms=7100)=>{
    try{await p.waitForFunction(fn,null,{timeout:ms});}
    catch(e){
      console.error(await p.evaluate(()=>({
        msg:document.querySelector("dialog.wcp [role=status]")?.textContent,
        panel:document.querySelector(".wcp-take")?.innerText,
        phase:YWCall.state.phase,mic:YWCall.state.micOn,paused:YWCall.music.paused,
        active:YWCall.music.active,hidden:YWCall.viewHidden
      })));
      throw e;
    }
  };
  await p.evaluate(async()=>{
    const audio=new AudioContext(),osc=audio.createOscillator(),gain=audio.createGain();
    gain.gain.value=.12;
    osc.frequency.value=226;
    osc.connect(gain);osc.start();
    await audio.resume();
    const api=window.__take={audio,mode:"deny",requests:0,tracks:[],posts:[],gain};
    const fetch=window.fetch;
    window.fetch=(url,init)=>{
      if(init?.body instanceof Blob||init?.body instanceof ArrayBuffer||init?.body instanceof FormData)
        api.posts.push(String(url));
      return fetch(url,init);
    };
    navigator.mediaDevices.getUserMedia=async cfg=>{
      if(cfg.video!==false||!cfg.audio.echoCancellation)throw Error("unexpected constraints");
      api.requests++;
      if(api.mode==="deny")throw new DOMException("not allowed","NotAllowedError");
      const d=audio.createMediaStreamDestination();
      gain.connect(d);
      api.tracks.push(d.stream.getAudioTracks()[0]);
      if(api.mode==="delay")await new Promise(r=>api.accept=r);
      return d.stream;
    };
  });
  const state=()=>p.evaluate(()=>[__take.requests,__take.tracks.map(t=>t.readyState),YWCall.state.micOn]);
  const opens=async()=>{
    await action("solo-take");
    await wait(()=>document.querySelector(".wcp-take input[type=checkbox]")?.disabled===false);
    assert.equal(await box.isChecked(),false);
    assert.ok(await button("record").isDisabled());
  };
  const begin=async mode=>{
    await p.evaluate(mode=>{__take.mode=mode;},mode);
    await box.check();
    await button("record").click();
  };
  await p.click(".wp-music");
  await p.fill("#wcp-topic","晚安星光");
  await p.locator("input[data-pref=bpm]").evaluate(el=>{
    el.value="175";el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  await action("sing");
  await wait(()=>YWCall.music.active);
  await p.click(".wp-music");
  await action("song-pause");
  await wait(()=>YWCall.music.paused);
  await p.click('[data-grid="scale"]');
  await opens();
  assert.deepEqual(await state(),[0,[],false]);
  await shot(p,"take-permission");
  await begin("deny");
  await wait(()=>document.querySelector(".wcp-take [role=status]").textContent.includes("未授權"));
  assert.equal(await box.isChecked(),false);
  assert.ok(await button("record").isDisabled());
  await begin("delay");
  await wait(()=>!!__take.accept);
  await button("cancel").click();
  await p.evaluate(()=>__take.accept());
  await wait(()=>__take.tracks[0].readyState==="ended");
  await begin("allow");
  await wait(()=>document.querySelector(".wcp-take")?.dataset.recording==="active");
  assert.deepEqual(await state(),[3,["ended","live"],false]);
  await wait(()=>document.querySelector(".wcp-take [data-heard]").textContent.includes("音高"));
  assert.ok((await p.locator(".wcp-take .wcp-pitches").getAttribute("d")).includes("M"));
  await shot(p,"take-live");
  await wait(()=>!document.querySelector(".wcp-take [data-mixer]").hidden,9500);
  assert.deepEqual(await state(),[3,["ended","ended"],false]);
  assert.match(await notice.innerText(),/已關閉/);
  await p.locator("input[data-mix=offset]").evaluate(el=>{
    el.value="65";el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  assert.ok((await p.locator(".wcp-take .wcp-points").getAttribute("d")).includes("M"));
  await shot(p,"take-mix");
  const contrast=await button("play").evaluate(x=>{
    const s=getComputedStyle(x);return s.color!==s.backgroundColor;
  });
  assert.ok(contrast);
  await button("play").click();
  await wait(()=>document.querySelector(".wcp-take [role=status]").textContent.includes("試聽中"));
  await button("play").click();
  assert.deepEqual(await state(),[3,["ended","ended"],false]);
  const files=[];
  for(const kind of ["dry","mix"]){
    const [d]=await Promise.all([p.waitForEvent("download",{timeout:6500}),button(kind).click()]);
    const file=await readFile(await d.path());
    assert.match(d.suggestedFilename(),kind==="dry"?/人聲\.wav$/:/合唱\.wav$/);
    assert.equal(file.toString("ascii",0,4),"RIFF");
    const rate=file.readUInt32LE(24);
    assert.equal(file.length,44+Math.round(960*rate/175)*2);
    assert.ok(file.subarray(5000,9000).some(c=>c>50));
    files.push(file);await d.delete();
  }
  assert.ok(!files[0].equals(files[1]));
  await button("extract").click();
  await wait(()=>!document.querySelector(".wcp-take [data-take=write]").disabled);
  assert.ok(await p.locator(".wcp-motif span").count()>=4);
  await p.locator("input[data-mix=offset]").evaluate(el=>{
    el.value="125";el.dispatchEvent(new Event("input",{bubbles:true}));
  });
  assert.ok(!await button("write").isVisible(),"old melody after re-aligning");
  await button("reset").click();
  assert.equal(await box.isChecked(),false);
  assert.ok(!await button("dry").isVisible());
  const count=await p.locator(".wcp-roll button").count();
  await box.check();
  await p.locator(".wcp-take [data-mode]").selectOption("free");
  assert.ok(!await box.isChecked()&&await button("record").isDisabled());
  await begin("allow");
  await wait(()=>document.querySelector(".wcp-take")?.dataset.recording==="active");
  await wait(()=>!document.querySelector(".wcp-take [data-mixer]").hidden,11000);
  assert.deepEqual(await state(),[4,["ended","ended","ended"],false]);
  assert.equal(await p.locator("input[data-mix=guide]").inputValue(),"0");
  await button("extract").click();
  await wait(()=>!document.querySelector(".wcp-take [data-take=write]").disabled);
  assert.ok((await p.locator(".wcp-motif").textContent()).includes("A3"));
  assert.ok(await button("mix").isDisabled());
  await shot(p,"take-phrase");
  await p.setViewportSize({width:320,height:568});
  const fit=await p.locator(".wcp-take").evaluate(node=>[node,node.querySelector(".wcp-body"),
    node.querySelector(".wcp-motif"),...node.querySelectorAll(".wcp-motif span")]
    .every(el=>el.scrollWidth<=el.clientWidth+1));
  assert.ok(fit,"narrow pitch preview");
  await p.setViewportSize({width:390,height:844});
  await button("write").click();
  await wait(()=>!document.querySelector(".wcp-take"));
  const updated=await p.locator(".wcp-roll button").count();
  assert.ok(updated>=count+4);
  assert.equal(await p.locator(".wcp-roll button").nth(count).getAttribute("aria-pressed"),"true");
  await p.click("[data-grid=undo]");
  assert.equal(await p.locator(".wcp-roll button").count(),count);
  await p.click("[data-grid=redo]");
  assert.equal(await p.locator(".wcp-roll button").count(),updated);
  await p.click("[data-grid=undo]");
  await opens();
  await begin("allow");
  await wait(()=>document.querySelector(".wcp-take")?.dataset.recording==="active");
  await p.evaluate(()=>{
    Object.defineProperty(document,"hidden",{value:true,configurable:true});
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await wait(()=>__take.tracks[3].readyState==="ended"&&!document.querySelector(".wcp-take"));
  await p.evaluate(()=>{
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await wait(()=>!YWCall.viewHidden);
  if(!await p.locator('[data-action="solo-take"]').count())await p.click(".wp-music");
  await opens();
  await begin("delay");
  await wait(()=>__take.tracks.length===5);
  await p.evaluate(()=>{YWCall.stop();__take.accept();});
  await wait(()=>__take.tracks.every(t=>t.readyState==="ended"));
  assert.deepEqual(await p.evaluate(()=>[YWCall.state.id,!!document.querySelector(".wcp-take"),__take.posts]),["",false,[]]);
  await p.evaluate(()=>__take.audio.close());
  console.log("✓ Consent, denied and late capture, four-bar worklet, time shift, separate WAVs, in-editor humming, undo, hidden, hang-up and zero media uploads.");
}
