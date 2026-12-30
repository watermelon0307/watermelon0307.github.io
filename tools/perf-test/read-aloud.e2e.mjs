// Read-aloud lifecycle with an isolated account and real IndexedDB. Supply
// controllable decoder callbacks and TTS bodies, never a live synthesis call.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser(undefined,[],{
  serve(req,res,path){
    if(path!=='read-aloud-test')return;
    res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});
    res.end('<button data-yvp="msg">播放</button>');return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto(base+'/read-aloud-test');
  await page.evaluate(()=>{
    const voice={provider:'test',voiceId:'v1',rate:1.1};
    const ch={id:'reader',data:{voice}},msg={id:'msg',from:'npc',text:'午安'};
    const state={view:'chat',who:'a',threads:{a:[msg]}};
    const probe=window.probe={requests:0,plays:0,writes:0,paused:0,cleaned:0,committed:0};
    const inst={__live:{charOf:{a:ch}},state,renderVals(){return {msgs:state.threads[state.who].map(()=>({}))}},setState(){},flash(){}};
    const f=window.f={voice,ch,msg,state,inst,play:()=>document.querySelector('button').click()};
    window.YWIdn={scope:'test-user',isCurrent:()=>f.current!==false};
    window.YWVoiceOut={clean(t){probe.cleaned++;return t.replace(/[*][^*]+[*]/g,'')}};
    localStorage.setItem('yowen_session',JSON.stringify({id:'tester'}));
    localStorage.setItem('warmth.voice.autoplay','0');
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      if(this.name==='clips'){
        probe.writes++;
        this.transaction.addEventListener('complete',()=>probe.committed++,{once:true});
      }
      return put.apply(this,args);
    };
    window.Audio=class {
      pause(){probe.paused++}
      play(){
        f.player=this;
        probe.plays++;
        if(f.denied)return Promise.reject(new DOMException('no gesture','NotAllowedError'));
        queueMicrotask(()=>{
          if(f.broken){this.error={code:3};this.onerror?.();return}
          this.onplaying?.();
          if(!f.keep)this.onended?.();
        });
        return Promise.resolve();
      }
    };
    window.WOS={root:()=>document.body,adapt:(name,fn)=>fn(inst),onOwnerChange:fn=>f.leave=fn,onVisibility:fn=>{f.show=fn;fn(true);},host:{
      fetch:async(url,init)=>{
        if(url!=='/api/tts')throw Error('Unexpected request');
        f.last=JSON.parse(init.body).text;
        const turn=++probe.requests;
        if(f.hold)await new Promise(r=>{f.finish=r;f.signal=init.signal;});
        return new Response(new ReadableStream({
          start(c){c.enqueue(new TextEncoder().encode('body-'+turn));},
          pull(c){if(!f.holdBody)c.close();},
          cancel(){f.cancelled=true;}
        }),{headers:{'content-type':'audio/wav','cache-control':f.noStore?'no-store':'private'}});
      }
    }};
  });
  await page.addScriptTag({url:base+'/os/chat-voice.js'});
  const bench=await page.evaluate(()=>{
    const {inst,msg,state}=f;
    const rows=state.threads.a=Array.from({length:72},(_,i)=>({
      id:'n'+i,from:'npc',text:'今天在山上散步，*看遠方* 遇到貓咪。'.repeat(i%3===1?16:1)+i
    }));
    inst.renderVals();
    probe.cleaned=0;
    const start=performance.now();
    let hash=0;
    for(let i=0;i<120;i++){
      rows[rows.length-1].text='讀到第'+i+'頁了';
      const items=inst.renderVals().msgs;
      for(const v of items)hash+=v.yvDur.length;
    }
    const ms=performance.now()-start,cleaned=probe.cleaned;
    const old=inst.renderVals().msgs[4].yvDur;
    rows[4].text='好';
    const edited=inst.renderVals().msgs[4].yvDur;
    rows[4].text='*走到窗邊*';
    const empty=inst.renderVals().msgs[4].yvOn;
    window.YWVoiceOut.clean=s=>s;
    const visible=inst.renderVals().msgs[4].yvOn;
    state.threads.a=[msg];inst.renderVals();
    return {ms:Math.round(ms*10)/10,hash,cleaned,old,edited,empty,visible};
  });
  console.log('refresh',JSON.stringify(bench));
  assert.ok(bench.hash>0&&bench.old!==bench.edited&&!bench.empty&&bench.visible);
  const settled=()=>page.waitForFunction(()=>!f.inst.__readingText,null,{timeout:4000});
  const read=()=>page.evaluate(()=>({...probe}));
  const tap=async()=>{await page.evaluate(()=>f.play());await settled();};
  await page.evaluate(()=>{f.hold=true;f.play();});
  await page.waitForFunction(()=>f.finish);
  // Even if a late backend response arrives before the next render, the
  // text it belonged to has been replaced. It may not play or be saved.
  await page.evaluate(()=>{f.msg.text='改過的內容';f.finish();f.finish=null;f.hold=false;});
  await settled();
  const stale=await read();
  console.log('late edit',JSON.stringify(stale));
  assert.deepEqual([stale.requests,stale.plays,stale.writes],[1,0,0]);
  assert.ok(bench.cleaned<=121,'unchanged messages should not be parsed again');
  await tap();
  await page.waitForFunction(()=>probe.committed===1,null,{timeout:3000});
  await tap();
  const cached=await read();
  assert.deepEqual([cached.requests,cached.plays,cached.writes],[2,2,1]);
  await page.evaluate(()=>{f.denied=true;});await tap();
  await page.evaluate(()=>{f.denied=false;});await tap();
  assert.equal((await read()).requests,2,'autoplay denial must not discard usable audio');
  await page.evaluate(()=>{f.broken=true;});await tap();
  assert.equal((await read()).requests,2,'decoder failure must not retry automatically');
  await page.evaluate(()=>{f.broken=false;});await tap();await tap();
  assert.equal((await read()).requests,3,'one explicit tap can replace an unreadable clip');
  await page.evaluate(()=>{f.keep=true;f.play();});
  await page.waitForFunction(()=>probe.plays===8);
  await page.evaluate(()=>{f.state.threads.a=[];f.inst.renderVals();});
  await settled();
  assert.equal((await read()).paused,8);
  await page.evaluate(()=>{f.keep=false;f.state.threads.a=[f.msg];f.msg.text='尚未完成';f.hold=true;f.play();});
  await page.waitForFunction(()=>f.finish);
  await page.evaluate(()=>{f.state.threads.a[0].text='不再朗讀';f.inst.renderVals();});
  assert.ok(await page.evaluate(()=>f.signal.aborted));
  await page.evaluate(()=>{f.holdBody=true;f.cancelled=false;f.finish();f.hold=false;f.finish=null;});
  await page.waitForFunction(()=>f.cancelled,null,{timeout:3000});
  // Historic rows loaded before the current viewport can never create
  // synthesis calls, even when explicit autoplay is enabled for new messages.
  const prior=await read();
  await page.evaluate(()=>{
    f.hold=f.keep=f.holdBody=false;
    localStorage.setItem('warmth.voice.autoplay','1');
    const {inst,state}=f;
    inst.__threadLoaded=()=>f.loaded;
    state.view='list';inst.renderVals();
    state.view='chat';f.loaded=false;state.threads.a=[];inst.renderVals();
    f.loaded=true;state.threads.a=[{id:'history',from:'npc',text:'一段以前的對話',srv:true}];inst.renderVals();
    state.threads.a.unshift(...Array.from({length:40},(_,n)=>({id:'prev-'+n,text:'更早的記錄'+n,from:'npc',srv:true})));
    inst.renderVals();
  });
  await page.waitForTimeout(420);
  assert.equal((await read()).requests,prior.requests,'initial history and prepends never synthesize');
  await page.evaluate(()=>{
    f.add=(id,text)=>{f.state.threads.a.push({id,sid:id,from:'npc',text,srv:true});f.inst.renderVals()};
    f.add('now','最新的一則');
  });
  await page.waitForFunction(n=>probe.plays===n,prior.plays+1,{timeout:3000});
  await settled();
  await page.evaluate(()=>{
    f.add('queued','即將切換');
    f.show(false);
    f.add('covered','在背景到達的訊息');
  });
  await page.waitForTimeout(300);
  await page.evaluate(()=>{
    f.show(true);f.inst.renderVals();
    f.state.threads.a=[{id:'jump',from:'npc',srv:true,text:'跳到日期'}];
    f.inst.renderVals();
    f.state.threads.a.push({id:'irrelevant',from:'npc',srv:true,text:'剛才的片段'});
    f.inst.__live.convOf={a:{id:'new-conversation'}};f.inst.renderVals();
  });
  await page.waitForTimeout(360);
  assert.equal((await read()).requests,prior.requests+1,'cancel when covered, never autoplay history or a new conversation');
  await page.evaluate(()=>{
    f.add('b','剛收到的文字');
    f.state.threads.a.at(-1).text='尚在更新的文字';f.inst.renderVals();
  });
  await page.waitForFunction(n=>probe.plays===n,prior.plays+2,{timeout:3000});
  assert.equal(await page.evaluate(()=>f.last),'尚在更新的文字');
  await settled();
  await page.evaluate(()=>{localStorage.setItem('warmth.voice.autoplay','0');});
  await page.evaluate(()=>{f.state.threads.a=[f.msg];f.inst.renderVals();});
  const played=(await read()).plays;
  await page.evaluate(()=>{f.holdBody=false;f.hold=true;f.play();});
  await page.waitForFunction(()=>f.finish);
  await page.evaluate(()=>{f.current=false;f.leave();f.finish();});
  await settled();
  assert.ok(await page.evaluate(()=>f.signal.aborted));
  assert.equal((await read()).plays,played);
  assert.deepEqual(errors,[]);
  console.log('PASS only current text plays, invalid cache is recoverable, edits and owner changes stop old audio');
} finally {
  await browser.close();
  srv.close();
}
