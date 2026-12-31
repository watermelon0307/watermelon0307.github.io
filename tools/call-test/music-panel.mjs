// The actual call UI, account-scoped songbook, disposable original score,
// Web Worker, mixed PCM, HTMLAudioElement, and download links. All local.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function exercise(p,shot) {
  const click=sel=>p.click(sel,{timeout:2200});
  const action=act=>click("dialog.wcp [data-action='"+act+"']");
  const until=async fn=>{
    try { await p.waitForFunction(fn,null,{timeout:4800}); }
    catch(e){
      console.error(await p.evaluate(()=>[YWCall.state.song,YWCall.music.name,document.querySelector("dialog .wcp-feedback")?.textContent]));
      throw e;
    }
  };
  const set=async (k,v)=>p.locator('dialog.wcp input[data-pref="'+k+'"]').evaluate((x,a)=>{
    x.value=String(a);
    x.dispatchEvent(new Event('input',{bubbles:true}));
  },v);
  const open=async()=>{await click(".wp-music");await p.waitForSelector("dialog.wcp[open]");};
  await p.evaluate(()=>{
    window.audits={mic:0,workers:0,cloud:0};
    const f=window.fetch;
    window.fetch=async function(s,...args){
      if(String(s?.url||s).includes("/api/sing/music")) {audits.cloud++;throw Error("Unexpected billable request");}
      return f.call(this,s,...args);
    };
    navigator.mediaDevices.getUserMedia=()=>{audits.mic++;throw Error("unexpected capture");};
    window.Worker=class extends Worker {
      constructor(url,opts) {super(url,opts);if(String(url).includes("/call-score.js"))audits.workers++;}
    };
  });
  await open();
  const select=(name,val)=>click('dialog.wcp [data-pref="'+name+'"][data-value="'+val+'"]');
  await select("singMode","song");
  await select("writer","author");
  const author='dialog.wcp [data-switch="lyricRights"]';
  await p.fill("#wcp-lyrics","第一行測試\n第二行測試");
  await action("sing");
  assert.match(await p.textContent("dialog.wcp .wcp-feedback"),/授權/);
  await click(author);
  assert.equal(await p.getAttribute(author,"aria-checked"),"true");
  await p.fill("#wcp-lyrics","新的第一行\n新的第二行");
  assert.equal(await p.getAttribute(author,"aria-checked"),"false");
  await shot(p,"song-lyrics");
  await action("close");
  await open();
  assert.equal(await p.locator("#wcp-lyrics").count(),0);
  assert.ok(!await p.evaluate(()=>Object.values(localStorage).some(v=>v.includes("新的第二行"))));
  await p.fill("#wcp-topic","天色漸藍");
  await set("bpm",72);await set("harmony",42);
  await shot(p,"song-controls");
  await action("sing");
  await until(()=>YWCall.music.active&&YWCall.state.song?.time>.08);
  await shot(p,"song-day");
  const result=await p.evaluate(()=>({
    bpm:YWCall.music.prefs.bpm,score:YWCall.music.score,
    prep:YWCall.state.song.prepMs,harmony:YWCall.music.prefs.harmony
  }));
  console.log("本機合成準備時間",result.prep,"ms");
  assert.equal(result.bpm,72);assert.equal(result.harmony,42);
  for(const [w,h] of [[390,844],[320,568],[667,375],[844,390],[375,667],[430,932]]) {
    await p.setViewportSize({width:w,height:h});
    await p.waitForTimeout(190);
    const rects=await p.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect();
      const a=box(".call .top"),b=box(".yc-song.in"),c=box(".call .ctrls"),d=box(".yc-song-b");
      return {a:a.bottom,b:b.top,B:b.bottom,c:c.top,C:c.bottom,hit:d.height,
        clipped:document.querySelector(".yc-song").scrollWidth>Math.ceil(b.width)+1};
    });
    assert.ok(rects.b>=rects.a-1&&rects.c>=rects.B-1&&rects.C<=h+1&&rects.hit>=43&&!rects.clipped,
      w+"x"+h+" "+JSON.stringify(rects));
  }
  await p.evaluate(()=>document.documentElement.classList.add("wk-night"));
  await shot(p,"song-night");
  await p.evaluate(()=>document.documentElement.classList.remove("wk-night"));
  await p.setViewportSize({width:390,height:844});
  await click(".yc-song-b[data-act=pause]");
  await until(()=>YWCall.music.paused);
  assert.equal(await p.evaluate(()=>YWCall.sing("繼續唱")),true);
  await until(()=>YWCall.music.active&&YWCall.state.song.time>.24);
  assert.equal(await p.evaluate(()=>YWCall.sing("唱慢一點")),true);
  await until(()=>YWCall.music.active&&YWCall.music.prefs.bpm===65);
  assert.equal(await p.evaluate(()=>YWCall.music.score.seed),result.score.seed);
  await open();
  await action("song-pause");
  await until(()=>YWCall.music.paused&&document.querySelector("[data-action=song-resume]"));
  await shot(p,"song-studio");
  const second=await p.evaluate(()=>YWCall.music.score.notes[1]);
  await click('button[data-lane="1"]');
  await click('button[data-note="1"]');
  await click('button[data-step="-1"]');
  await p.locator('input[data-velocity]').evaluate(x=>{
    x.value="55";
    x.dispatchEvent(new Event("change",{bubbles:true}));
  });
  await click('button[data-grid="rest"]');
  await p.waitForSelector('button.rest[aria-pressed=true]',{timeout:2100});
  await click('button[data-grid="undo"]');
  await click('button[data-lane="2"]');
  await click('button[data-grid="rest"]');
  await click('button[data-lane="0"]');
  await click('button[data-note="0"]');
  const count=await p.locator('button[data-note]').count();
  await click('button[data-grid="join"]');
  assert.equal(await p.locator('button[data-note]').count(),count-1);
  await click('button[data-grid="split"]');
  assert.equal(await p.locator('button[data-note]').count(),count);
  await click('button[data-grid="undo"]');
  await click('button[data-grid="undo"]');
  await click("button[data-step='1']");
  await shot(p,"song-grid");
  await action("apply");
  await until(()=>YWCall.music.active&&YWCall.state.song.time>.15);
  assert.equal(await p.evaluate(()=>YWCall.music.score.notes[0].pitch),result.score.notes[0].pitch+1);
  assert.equal(await p.evaluate(()=>YWCall.music.prefs.bpm),65);
  const amended=await p.evaluate(()=>YWCall.music.score.notes[1]);
  assert.equal(amended.pitch,second.pitch);assert.equal(amended.lower,second.lower-1);
  assert.equal(amended.levels[1],55);assert.equal(amended.rests,4);
  await open();
  for(const [id,ext,header] of [["song-export",".wav","RIFF"],["song-midi",".mid","MThd"]]) {
    const [d]=await Promise.all([p.waitForEvent("download",{timeout:5000}),action(id)]);
    assert.equal(d.suggestedFilename(),"天色漸藍"+ext);
    const file=await readFile(await d.path());
    assert.equal(file.toString("ascii",0,4),header);
    await d.delete();
  }
  await action("song-save");
  await until(()=>YWCall.music.stored&&!document.querySelector("[data-action=song-save]"));
  const key=await p.evaluate(()=>YWCall.music.storedId);
  const exported=await p.evaluate(async k=>[await YWSing.rehearsal(),await YWSing.rehearsal(k)],key);
  assert.equal(exported[0].some(x=>x.id===key&&x.title==="天色漸藍"),true);
  assert.deepEqual(Object.keys(exported[1]).sort(),["bpm","id","prefs","score","title"]);
  assert.equal(exported[1].score.notes[0].pitch,result.score.notes[0].pitch+1);
  assert.equal(await p.evaluate(k=>YWSing.forget("another",k),key),false);
  assert.equal(await p.evaluate(k=>YWSing.recall({id:"another"},k),key),null);
  await action("song-stop");
  await until(()=>!YWCall.music.name);
  await click(".wcp-library summary");
  await p.waitForSelector(".wcp-works [data-recall]",{timeout:2100});
  await shot(p,"song-library");
  await click(".wcp-works [data-recall]");
  await until(()=>YWCall.music.active&&YWCall.state.song.time>.07);
  assert.equal(await p.evaluate(()=>YWCall.music.storedId),key);
  assert.equal(await p.evaluate(()=>YWCall.music.score.notes[0].pitch),result.score.notes[0].pitch+1);
  await click(".wcp-library summary");
  await click(".wcp-works [data-remove]");
  await click('.wcp-works [data-remove=""]');
  await click(".wcp-works [data-remove]");
  await click(".wcp-works [data-remove]");
  await until(()=>!YWCall.music.name&&!document.querySelector(".wcp-works [data-recall]"));
  assert.equal(await p.evaluate(k=>YWSing.recall({id:YWCall.state.charId},k),key),null);
  assert.equal(await p.evaluate(k=>YWSing.rehearsal(k),key),null);
  await p.keyboard.press("Escape");
  assert.equal(await p.evaluate(()=>YWCall.sing("唱一段原創日文歌")),true);
  await until(()=>document.querySelector("dialog.wcp[open] select[data-pref=songLanguage]")?.value==="ja-JP");
  await p.keyboard.press("Escape");
  assert.deepEqual(await p.evaluate(()=>audits),{mic:0,cloud:0,workers:3});
  await p.evaluate(()=>{YWCall.sing("哼一段");YWCall.songControl({kind:"stop"});});
  await p.waitForTimeout(350);
  assert.equal(await p.evaluate(()=>YWCall.music.active||YWCall.music.preparing),false);
  await p.evaluate(()=>YWCall.sing("哼一段"));
  await until(()=>YWCall.music.active);
  await click(".call .ctrls .c.red");
  await until(()=>!YWCall.state.id);
  assert.deepEqual(await p.evaluate(()=>[YWCall.music.name,YWCall.music.active,!!document.querySelector(".yc-song"),audits.mic,audits.cloud]),["",false,false,0,0]);
  console.log("✓ Wordless render, pitch and speed edits, pause/replay, downloads, songbook, cancellation, six viewports and hangup.");
}
