import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function exercise({f,page,ev,until,shot,speakUp,sizeCall,night}) {
  const q=s=>f.locator('.gc-choir '+s);
  const choose=s=>q(s).click({timeout:4500});
  const press=k=>choose('[data-choir='+k+']');
  const visible=()=>f.locator('.gc-choir').isVisible();
  const playing=n=>until(async()=>await q('.is-singing').count()===n,'singing parts '+n);
  const control=k=>f.locator('[data-c="'+k+'"]').click({timeout:5500});
  const before=await ev(()=>[T.calls.length,T.tts.length,T.rows().length]);
  await f.evaluate(()=>{
    window.testNode={open:0,posted:[],starts:0,playing:0,Worker,AudioContext};
    testNode.songLib=window.top.YWSing;
    window.top.YWSing={...testNode.songLib,async rehearsal(key){
      if(!key)return [{id:"paired",title:"兩段練習"}];
      if(key!=="paired")return null;
      const {score}=WarmthSinging.sequence(testNode.first,0,"vary");
      return {title:"兩段練習",score,prefs:{bpm:125,shift:1}};
    }};
    window.Worker=class extends Worker {
      constructor(...a){super(...a);this.music=String(a[0]).endsWith('/os/call-score.js');}
      postMessage(m,...args){
        if(this.music){
          testNode.posted.push(m.choir);
          this.addEventListener("message",e=>{testNode.first??=e.data.score;},{once:true});
        }
        return super.postMessage(m,...args);
      }
    };
    window.AudioContext=class extends AudioContext {
      constructor(...a) {super(...a);testNode.open++;}
      close(){testNode.open--;return super.close();}
      createBufferSource(){
        const src=super.createBufferSource();
        const play=src.start.bind(src),stop=src.stop.bind(src);
        src.start=(...a)=>{testNode.starts++;testNode.playing++;return play(...a);};
        src.stop=(...a)=>{testNode.playing--;return stop(...a);};
        return src;
      }
    };
  });
  await control('dir');
  await control('choir');
  await until(visible,'local ensemble');
  const count=await q('[data-actor]').count();
  assert.equal(count,4);
  assert.equal(await f.evaluate(()=>testNode.posted.length),0);
  assert.deepEqual(await q('[data-patch]').evaluateAll(list=>list.map(i=>i.value)),
    ['nasal','round','open','nasal']);
  for(const i of [3,2,1])await choose('[data-actor="'+i+'"]');
  assert.ok(await q('[data-choir=play]').isDisabled());
  await choose('[data-actor="1"]');
  await q('[data-patch="1"]').selectOption('open');
  await press('play'); await playing(1);
  await choose('[data-bar="1"]');
  await until(()=>q('[data-actor="1"].is-singing').count(),'next voice carries the melody');
  for (const short of ['嗯嗯','（咳嗽）']) {
    await speakUp(short); await playing(0); await playing(1);
    assert.equal(await f.evaluate(()=>testNode.posted.length),1);
  }
  await speakUp('先停一下');
  await playing(0);
  await page.waitForTimeout(1050);
  assert.equal(await f.evaluate(()=>testNode.playing),0);
  await speakUp('繼續唱');
  await playing(1);
  assert.equal(await f.evaluate(()=>testNode.posted.length),1,'resume reuses the prepared score');
  await speakUp('升兩個半音');
  await until(async()=>await q('[data-key]').innerText()==='+2 半音','voice command');
  await playing(1);
  await choose('[data-mode=choir]');
  for(const i of [2,3])await choose('[data-actor="'+i+'"]');
  await press('play');await playing(4);
  await sizeCall(f,320,670);
  assert.ok(await f.evaluate(()=>{const b=document.getElementById('gc-sheet-b');return b.scrollWidth<=b.clientWidth+1;}));
  await sizeCall(f,390,844);await shot('03a-choir');
  const posted=await f.evaluate(()=>testNode.posted);
  assert.equal(posted.at(-1).cast.length,4);
  assert.equal(posted.at(-1).cast[1].humColor,'open');
  for(const msg of posted) for(const p of msg.cast)
    assert.deepEqual(Object.keys(p).sort(),['breath','feeling','humColor','singStyle','vibrato']);
  await press('stop'); await playing(0);
  const [dl]=await Promise.all([page.waitForEvent('download',{timeout:7000}),press('midi')]);
  const raw=await readFile(await dl.path());
  assert.ok(raw.includes(Buffer.from('Vocal 4')) && !raw.includes(Buffer.from('林霽')));
  await dl.delete();
  await night(true);
  await choose('[data-mode=duet]');
  await press('play');await playing(2);
  await shot('03b-choir-night');
  await press("book");await choose('[data-song="paired"]');
  await until(async()=>await q("[data-bar]").count()===8,"whole score loaded");
  await choose('[data-bar="6"]');
  assert.equal(await q('[data-bar="6"]').getAttribute("aria-current"),"step");
  await press("play");await playing(2);
  await until(()=>q('[data-bar="6"][aria-current="step"]').count(),"begins inside second phrase");
  await speakUp("降兩個半音");
  await until(async()=>await q('[data-key]').innerText()==='-1 半音','stay in the second phrase');
  await playing(2);
  assert.equal(await q('[data-bar="6"]').getAttribute("aria-current"),"step");
  assert.equal(await q('[data-bars]').innerText(),"8 小節");
  await shot('03c-choir-long');
  await press("new");await playing(2);
  assert.equal(await q("[data-bar]").count(),4);
  await press('back');
  assert.equal(await visible(),false);
  assert.deepEqual(await f.evaluate(()=>[testNode.open,testNode.playing]),[0,0]);
  await night(false);
  const hold=()=>f.locator('.gc-dir [data-c="hold"][data-id="d"]').click();
  await hold();
  await control('choir');await until(visible,'open ensemble again');
  assert.equal(await q('[data-actor]').count(),3,'held roles should stay silent');
  await press('play');await playing(1);
  await ev(()=>T.mic.state('speaking','cloud'));
  await playing(0);
  await ev(()=>T.mic.state('listening','cloud'));
  await press('stop');
  await page.waitForTimeout(1050);
  assert.deepEqual(await f.evaluate(()=>[testNode.open,testNode.playing]),[1,0]);
  await press('back');
  await hold();
  await control('choir');await until(visible,'re-open after stop');
  await press('new');
  await control('sheet-x');
  await page.waitForTimeout(500);
  assert.deepEqual(await f.evaluate(()=>[testNode.open,testNode.playing]),[0,0]);
  assert.deepEqual(await ev(()=>[T.calls.length,T.tts.length,T.rows().length]),before);
  assert.equal(await ev(()=>!!T.mic),true);
  await f.evaluate(()=>{
    window.top.YWSing=testNode.songLib;
    window.Worker=testNode.Worker;
    window.AudioContext=testNode.AudioContext;
    delete window.testNode;
  });
}
