// Local SQLite, isolated browsers and a host with an explicit public bio.
// The optional inference path replaces the test answer with a local GGUF.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {join} from 'node:path';
const width=+(process.env.AIR_WIDTH||390);
const run=lab=>withAngel(async page=>{
  if(lab){await lab.intercept(page);await lab.connect(page);}
  const format=lab?process.env.AIR_FORMAT||'walk':'walk';
  const id=await page.evaluate(async real=>{
    const db=YWVecMemApp.db,host='霽禾';
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd(host,{age:23,persona:'觀察潮汐的插畫師，習慣用顏色描述光影，喜歡紙船。',likes:['水彩'],speech:{length:'short'},personality:{humor:22}},'私人時程','create');
    await api('an/tick',{sync:true,syncOnly:true});
    const {id}=await api('an/rooms',{kind:'radio',title:'潮間畫室',host});
    await api('an/rooms/'+id+'/fm/picks',{on:true,song:{ncm:777,title:'PRIVATE_SONG',artist:'私人收藏'}});
    await api('an/cfg',{ai:true,soul:true,library:true,freq:'normal'});
    // Suppress unrelated autonomous feed generation in this isolated profile.
    db.setSetting('an:st',{...db.getSetting('an:st',{}),lastCall:sim.now});
    window.specialLog={calls:0,cancelled:false,leak:false,limits:false};
    if(!real)sim.model={name:'local',model:'測試模型',async stream(q){
      const log=specialLog;
      if(q.tag!=='angel_fm'){unexpectedCalls.push(q.tag);throw Error('unexpected request type');}
      log.calls++;
      log.leak||=/PRIVATE|潮間畫室|私人時程|私人收藏|測試模型/.test(q.system);
      log.limits=/惜字如金/.test(q.system)&&/水彩/.test(q.system)&&/雨巷散步/.test(q.system)&&/紙飛機/.test(q.system);
      if(log.calls>1)return new Promise(resolve=>q.signal.addEventListener('abort',()=>{
        log.cancelled=true;resolve('');
      },{once:true}));
      return JSON.stringify({title:'橋上的顏色',lines:['潮水在紙上留下灰藍色的邊。','對折兩道線，試著讓雲飛出紙面。','墨色慢慢乾了，留下一片白。']});
    }};
    return id;
  },!!lab);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>frame.locator(s);
  const btn=op=>q('[data-special="'+op+'"]').first();
  const pick=n=>q('[data-track="'+n+'"]');
  const inspect=async step=>{
    const overflow=await q('#anroot').evaluate(root=>Array.from(root.querySelectorAll('.fm-editor,.fm-editor button,.fm-editor [data-preview],.fm-editor select,.an-fm,.an-fm [data-bar]'))
      .filter(x=>x.clientWidth>0&&(x.scrollWidth>x.clientWidth+2||x.matches('button')&&x.clientHeight<40)).map(x=>[x.tagName,x.className,x.clientWidth,x.scrollWidth]));
    assert.deepEqual(overflow,[],step);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'special-'+width+'-'+step+'.png'),scale:'css'});
  };
  const log=()=>page.evaluate(()=>specialLog);
  const info=()=>page.evaluate(key=>api('an/rooms/'+key+'/fm'),id);
  await q('#annav [data-tab=live]').tap();await q('#anmain [data-sub=fm]').tap();
  await q('[data-a=fm-open][data-id="'+id+'"]').tap();
  const start=q('.an-fm [data-a=fm-special]');
  await start.tap();
  await btn('review').waitFor();
  await inspect('choose');
  await q('[data-format]').selectOption(format);
  await pick(1).selectOption('rain');
  await btn('review').tap();
  await q('[data-issue]').filter({hasText:'曲目重複'}).waitFor();
  await pick(1).selectOption('paper');
  await q('[data-topic]').fill('一座像水彩畫的橋');
  await q('[data-sample="0"]').tap();
  await q('[data-sample="0"][aria-pressed=true]').waitFor();
  await q('[data-sample="0"]').tap();
  await btn('review').tap();
  const preview=q('[data-preview]');
  await preview.filter({hasText:'水彩'}).waitFor();
  assert.match(await preview.innerText(),/雨巷散步[\s\S]*紙飛機/);
  assert.match(await preview.innerText(),/惜字如金/);
  await inspect('preview');
  assert.equal((await log()).calls,0);
  await btn('edit').tap();
  assert.equal(await pick(1).inputValue(),'paper');
  await btn('review').tap();
  if(lab)assert.equal(lab.requests.length,0);
  const started=performance.now();
  await btn('make').tap();
  const item=q('.an-fm-show').filter({hasText:'原創配樂特輯'});
  try{await item.waitFor({timeout:lab?70000:12000});}
  catch(e){
    if(lab)console.log('lab',lab.requests.length,lab.answers.length,lab.answers[0]?.slice(0,228));
    console.log('special result',await log(),await q('[data-issue]').first().innerText({timeout:700}).catch(()=>'-'));
    throw e;
  }
  if(lab){
    assert.equal(lab.requests.length,1);
    const req=lab.requests[0],prompt=JSON.stringify(req.messages);
    assert(!req.tools?.length);
    assert.doesNotMatch(prompt,/PRIVATE|潮間畫室|私人時程|私人收藏|測試模型|戶名|個人資料庫/);
    for(const s of ['惜字如金','水彩','雨巷散步','紙飛機'])assert(prompt.includes(s));
    console.log('local provider',format,Math.round(performance.now()-started),'ms',
      prompt.length,'chars in',lab.answers[0].length,'chars returned');
  }else assert.deepEqual(await log(),{calls:1,cancelled:false,leak:false,limits:true});
  const stored=(await info()).shows[0];
  assert.equal(stored.kind,'special');
  assert.deepEqual(stored.segs.map(p=>p.song?.score||''),['rain','paper','']);
  assert.equal(await q('[data-songst=playing]').count(),0);
  assert.equal(await item.locator('[data-a=fm-studio]').count(),0);
  await item.locator('[data-a=fm-play]').tap();
  await q('[data-songst=playing]').waitFor();
  assert(!await q('.an-fm-voice').isVisible());
  await q('[data-songst=playing]').first().evaluate(node=>new Promise((resolve,reject)=>{
    let tries=0;
    const check=()=>{
      const rect=node.getBoundingClientRect();
      const top=node.closest('[data-player]').querySelector('.an-fm-now').getBoundingClientRect().top;
      const min=node.closest('.an-sh-b').getBoundingClientRect().top;
      if(top>=min-1&&rect.bottom<=innerHeight)return resolve();
      if(++tries>100)return reject(Error('Player out of view: '+JSON.stringify(rect)));
      requestAnimationFrame(check);
    };
    check();
  }));
  if(lab)console.log('verified captions',stored.segs.map(s=>s.text).join(' '));
  await inspect('play');
  await q('[data-a=fm-next]').first().tap();
  await q('[data-songst=playing]').filter({hasText:'紙飛機'}).waitFor();
  await q('[data-a=fm-toggle]').first().tap();
  await q('[data-songst=paused]').waitFor();
  await q('[data-a=fm-toggle]').first().tap();
  await q('[data-songst=playing]').waitFor();
  await q('[data-a=fm-stop]').first().tap();
  if(!lab){
    await page.evaluate(()=>sim.now+=65000);
    await start.tap();
    await btn('review').tap();await btn('make').tap();
    await page.waitForFunction(()=>specialLog.calls===2);
    await btn('cancel').tap();
    await page.waitForFunction(()=>specialLog.cancelled);
    assert.equal((await info()).shows.length,1);
  }
  assert.deepEqual(await page.evaluate(()=>window.unexpectedCalls),[]);
  console.log('Special',width,'preview, local preview audio, role, queue order, private library, isolated playback, calls', lab?lab.requests.length:(await log()).calls);
},{width,height:844},page=>page.addInitScript(()=>{
  if(window!==top)return;
  window.unexpectedCalls=[];
  const request=window.fetch;
  window.fetch=function(input,...rest){
    const name=typeof input==='string'?input:input.url;
    if(/\/api\/(tts|ncm)|\/functions\/v1\/llm/.test(name))unexpectedCalls.push('remote');
    return request.call(this,input,...rest);
  };
}),{mobileTouch:true});
if(process.env.KNOWLEDGE_MODEL_FILE){
  const {withInference}=await import('../knowledge-test/inference.mjs');
  await withInference(run,{maxTokens:640});
}else await run();
