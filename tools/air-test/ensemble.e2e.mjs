// Disposable profiles, loopback-only HTTP. Observe real Web Audio output.
// No downloaded player, authenticated listener or outside API is needed.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {join} from 'node:path';
const width=+(process.env.AIR_WIDTH||390);

async function watch(root){
  await root.evaluate(async()=>{
    const {ScorePlayer}=await import('./air/music.mjs');
    const sync=ScorePlayer.prototype.sync,log=window.observedScores=[];
    ScorePlayer.prototype.sync=function(cue,time){
      sync.call(this,cue,time);
      const out=this.out,analyser=this.context.createAnalyser();
      out.connect(analyser);
      const data=new Float32Array(analyser.fftSize);
      const row={track:cue.track,offset:time-Date.parse(cue.cue),started:performance.now(),peak:0,span:cue.lengthMs};
      log.push(row);
      const measure=()=>{
        if(this.out!==out){row.end=performance.now();analyser.disconnect();return;}
        analyser.getFloatTimeDomainData(data);
        row.peak=Math.max(row.peak,...data);
        setTimeout(measure,30);
      };
      measure();
    };
  });
}

const run=lab=>withAngel(async page=>{
  if(lab){await lab.intercept(page);await lab.connect(page);}
  const id=await page.evaluate(async real=>{
    const db=YWVecMemApp.db,host='清璃';
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd(host,{age:23,persona:'在海岸收集聲音的錄音師，說話簡潔，喜歡觀察浪花。',likes:['錄音'],speech:{catchphrases:['先聽左邊。']}});
    angelAdd('朗星',{age:25,persona:'設計露台花園的園丁，總先說植物的名字，說話像在寫詩。',likes:['蕨類']});
    await api('an/tick',{sync:true,syncOnly:true});
    const {id}=await api('an/rooms',{kind:'radio',title:'潮汐筆記',host});
    await api('an/cfg',{ai:true,library:true,soul:true,freq:'normal'});
    db.setSetting('an:st',{...db.getSetting('an:st',{}),lastCall:sim.now});
    // The fixture normally freezes its day. Let the same clock advance
    // while sound is produced, independent of dispatch and rendering order.
    const anchor=performance.now();
    YWVecMemApp.now=()=>new Date(sim.now+performance.now()-anchor);
    window.bandTest={calls:0,leak:false,aborted:false};
    if(!real)sim.model={name:'local',model:'隔離測試',stream:async q=>{
      if(q.tag!=='angel_band'){otherCalls.push(q.tag);throw Error('unexpected model call');}
      const log=bandTest;
      log.calls++;
      log.leak||=/PRIVATE|絕密留言|潮汐筆記|蕨類/.test(q.system)||!q.ywDistinct;
      if(log.calls>1)return new Promise(resolve=>q.signal.addEventListener('abort',()=>{log.aborted=true;resolve('');},{once:true}));
      return '{"text":"像兩滴碰到水面的聲音，第二下的波紋會更寬。"}';
    }};
    return id;
  },!!lab);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last(),q=s=>frame.locator(s);
  const a=key=>q('#ansheet [data-a="band-'+key+'"]').first();
  const action=key=>q('[data-ensemble="'+key+'"]');
  const song=k=>q('[data-key="'+k+'"][data-ensemble]');
  const root=q('#anroot');
  const state=()=>root.evaluate(()=>AN.band.state());
  const wait=(cond,n=8000)=>root.evaluate((_,{cond,n})=>new Promise((resolve,reject)=>{
    const start=performance.now();
    const step=()=>{
      const s=AN.band.state();
      const ok=cond==='active'?s?.playing&&s.time>.5:cond==='end'?s?.phase==='end':cond==='message'?!!document.querySelector('[data-a=band-msg]'):cond==='sample'?observedScores[0]?.peak>.00001:cond==='new'?s?.i===1&&s.time>.3:cond==='heard'?s?.time>=10.3:false;
      if(ok){resolve(s);return;}
      if(performance.now()-start>=n){reject(Error(cond+' '+JSON.stringify(s)+' '+document.querySelector('#ansheet [data-note],#ansheet [data-issue]')?.textContent));return;}
      setTimeout(step,100);
    };
    step();
  }),{cond,n});
  const inspect=async step=>{
    const issues=await q('#ansheet').evaluate(el=>[...el.querySelectorAll('.fm-editor,.fm-editor button,.fm-editor select,.fm-score,.an-band [data-player],.an-band .an-lv-bar')]
      .filter(x=>x.clientWidth>0&&(x.scrollWidth>x.clientWidth+2||x.matches('button')&&x.clientHeight<40)).map(x=>[x.tagName,x.className,x.dataset.ensemble,x.clientWidth,x.scrollWidth]));
    assert.deepEqual(issues,[],step);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'ensemble-'+width+'-'+step+'.png'),scale:'css'});
  };
  const log=()=>page.evaluate(()=>bandTest);
  const history=()=>page.evaluate(()=>YWVecMemApp.db.all("SELECT settings FROM conversations WHERE type='direct' ORDER BY id")
    .map(row=>JSON.parse(row.settings||'{}')?.listenHist).filter(Boolean));
  const status=()=>page.evaluate(id=>api('an/rooms/'+id+'/band'),id);
  await q('#annav [data-tab=live]').tap();await q('#anmain [data-sub=fm]').tap();
  await q('[data-a=fm-open][data-id="'+id+'"]').tap();
  await watch(root);
  await a('open').tap();
  const cast=async()=>{
    const other=q('[data-cast=朗星]');
    await other.waitFor();
    assert(await a('original').isDisabled());
    await other.tap();
    await a('original').tap();
    await action('review').waitFor();
    assert(await action('review').isDisabled());
    assert.equal(await q('[data-budget]').inputValue(),'0');
    assert.equal(await q('[data-memory]').inputValue(),'0');
  };
  await cast();
  await inspect('choose');
  await q('[data-preview=pool]').tap();
  await wait('sample');
  await q('[data-preview=pool]').tap();
  await song('signal').tap();
  await song('rain').tap();
  await song('pool').tap();
  await song('rain').tap();
  assert.match(await q('[data-order]').innerText(),/海岸訊號.*潮池倒影/);
  await q('[data-budget]').selectOption('1');
  await action('review').tap();
  const verified=q('[data-ensemble-root]');
  try{await action('start').waitFor({timeout:4500});}
  catch(e){console.log('review',await verified.innerText());throw e;}
  assert.match(await verified.innerText(),/錄音/);
  assert.match(await verified.innerText(),/蕨類/);
  await inspect('verify');
  await action('edit').tap();
  assert.equal(await q('[data-budget]').inputValue(),'1');
  await action('review').tap();
  if(lab)assert.equal(lab.requests.length,0);
  assert.equal((await log()).calls,0);
  await action('start').tap();
  await wait('active');
  await inspect('listen');
  await a('toggle').tap();
  const pause=await state();
  await page.waitForTimeout(520);
  assert.equal((await state()).time,pause.time);
  assert(pause.paused&&pause.time>0);
  const level=q('.an-band [data-level]');
  await level.evaluate(el=>{el.value='25';el.dispatchEvent(new Event('input'));});
  await a('toggle').tap();
  await wait('active');
  assert.equal((await state()).level,25);
  await q('#an-band-say').fill('絕密留言');
  await a('say').tap();
  await q('.an-band .mine').filter({hasText:'絕密留言'}).waitFor();
  await wait('heard',15000);
  assert.equal((await log()).calls,0);
  const started=performance.now();
  try{await wait('message',lab?38000:7400);}
  catch(e){
    if(lab)console.log('local',lab.requests.length,lab.answers.length,lab.answers[0]?.slice(0,102));
    console.log(await log(),(await status()).why,await q('.an-band').innerText());throw e;
  }
  const elapsed=performance.now()-started;
  if(lab){
    assert.equal(lab.requests.length,1);
    const raw=JSON.stringify(lab.requests[0].messages);
    assert.doesNotMatch(raw,/PRIVATE|絕密留言|潮汐筆記|蕨類/);
    assert.match(raw,/錄音/);assert.match(raw,/海岸訊號/);
    console.log('Local inference after hearing 10s',Math.round(elapsed),'ms',lab.answers[0]);
  }else assert.deepEqual(await log(),{calls:1,leak:false,aborted:false});
  await inspect('line');
  await a('next').tap();
  await wait('new');
  assert.equal((await state()).level,25);
  await a('end').tap();
  await q('.an-band-sum').filter({hasText:'沒有寫入'}).waitFor();
  assert.deepEqual(await history(),[]);
  assert.equal((await status()).session.on,false);
  assert.deepEqual(await page.evaluate(()=>otherCalls),[]);
  const trace=await root.evaluate(()=>observedScores);
  assert.deepEqual(trace.map(x=>x.track),['pool','signal','signal','pool']);
  assert.ok(trace.every(x=>x.peak>0));
  assert.ok(Math.abs(trace[2].offset/1000-pause.time)<.1);
  assert.ok(trace[2].end<=trace[3].started+100);
  console.log('Measured playback',width,trace.map(x=>[x.track,Math.round(x.offset),+x.peak.toFixed(4)]));
  if(!lab&&process.env.AIR_EXTENDED){
    const begin=async(keep=true,limit=0)=>{
      await a('again').tap();await cast();
      await song('paper').tap();
      if(keep)await q('[data-memory]').selectOption('1');
      if(limit)await q('[data-budget]').selectOption(String(limit));
      await action('review').tap();
      await action('start').tap();
      await wait('active');
    };
    await begin(true,1);
    await page.waitForFunction(()=>bandTest.calls===2,null,{timeout:18000});
    await a('cap').tap();
    await q('.an-lv-caps').waitFor();
    const hidden=(await state()).time;
    await page.waitForTimeout(450);
    assert.equal((await state()).time,hidden);
    await page.waitForFunction(()=>bandTest.aborted,null,{timeout:4000});
    await root.evaluate(()=>AN.closeSheet());
    await wait('active');
    await a('end').tap();
    await q('.an-band-sum').filter({hasText:'留下'}).waitFor();
    const saved=await history();
    assert.equal(saved.length,2);
    assert(saved.every(u=>u.length===1&&u[0].origin==='angel-fm'&&u[0].songs.join()==='紙飛機'&&!u[0].note));
    assert.equal((await log()).calls,2);
    await begin(false);
    await wait('end',54000);
    await a('end').tap();
    await q('.an-band-sum').filter({hasText:'這場聽了 1 首原創曲'}).waitFor();
    assert.equal((await log()).calls,2);
    assert.deepEqual(await history(),saved);
    const row=await root.evaluate(()=>observedScores.at(-1));
    assert(Math.abs((row.end-row.started)-48000)<2100,JSON.stringify(row));
    assert.deepEqual(await page.evaluate(()=>otherCalls),[]);
    console.log('Cancellation, memory, no external requests, complete original',Math.round(row.end-row.started),'ms');
  }
},{width,height:844},page=>page.addInitScript(()=>{
  window.otherCalls=[];
  const request=window.fetch;
  window.fetch=function(input,...rest){
    const name=typeof input==='string'?input:input.url;
    if(/\/api\/(tts|ncm)|\/functions\/v1\/llm/.test(name))otherCalls.push('unexpected request');
    return request.call(this,input,...rest);
  };
}),{mobileTouch:true});
if(process.env.KNOWLEDGE_MODEL_FILE){
  const {withInference}=await import('../knowledge-test/inference.mjs');
  await withInference(run,{maxTokens:140});
}else await run();
