import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {prepare} from './relay-fixture.mjs';

const width=Number(process.env.AIR_WIDTH||390);
const run=lab=>withAngel(async (page,origin)=>{
  const f=await prepare(page,lab);
  const {base,id,cast}=f;
  await page.evaluate(({base,cast})=>api(base+'/band/partners',{v:1,rev:0,op:'save',cast:cast.slice(1,3)}),f);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>frame.locator(s),panel=q('.fm-relay');
  const button=k=>panel.locator('[data-relay="'+k+'"]'),tap=k=>button(k).tap();
  const calls=()=>lab?lab.requests.length:page.evaluate(()=>airLog.length);
  const record=()=>page.evaluate(base=>api(base+'/fm'),base);
  const issue=t=>panel.locator('[data-issue]').filter({hasText:t}).waitFor();
  const inspect=async label=>{
    const overflow=await panel.evaluate(root=>[root,...root.querySelectorAll('p,fieldset,li,summary,select,button,[data-body]')]
      .filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+2||el.matches('button,summary,select')&&el.clientHeight<40))
      .map(el=>[el.tagName,el.outerHTML.slice(0,105),el.clientWidth,el.scrollWidth,el.clientHeight]));
    assert.deepEqual(overflow,[],label);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'relay-'+width+'-'+label+'.png'),scale:'css'});
  };
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('[data-a=fm-open][data-id="'+id+'"]').tap();
  const start=q('.an-fm [data-a=fm-relay]');
  await start.tap();
  try{
    await button('preview').waitFor({timeout:8500});
    await inspect('start');
    await tap('preview');await issue('請先填寫');
    await panel.locator('input').fill(f.title);
    await tap('preview');await issue('不同的角色');
    await panel.locator('[data-host="3"]').selectOption(cast[1]);
    await tap('preview');await issue('中間不要留空');
    await panel.locator('[data-host="3"]').selectOption('');
    await tap('groups');
    const group=panel.locator('[data-team]');
    await group.selectOption('1');
    await tap('apply');
    await panel.locator('[data-status]').filter({hasText:'帶入 3 人'}).waitFor();
    assert.equal(await panel.locator('input').inputValue(),f.title);
    for(let i=1;i<=2;i++)assert.equal(await panel.locator('[data-host="'+i+'"]').inputValue(),cast[i]);
    await panel.locator('[data-score="1"]').selectOption('rain');
    await tap('preview');await issue('不同的配樂');
    await panel.locator('[data-score="1"]').selectOption('paper');
    await tap('preview');
    await button('line').waitFor();
    await inspect('first');
    assert.equal(await calls(),0);
    for(let i=0;i<3;i++){
      await panel.locator('[data-step]').filter({hasText:'第 '+(i+1)+' / 3 棒'}).waitFor({timeout:lab?65000:8000});
      const profile=panel.locator('[data-review]');
      assert.match(await profile.innerText(),new RegExp(f.topics[i]));
      assert.doesNotMatch(await profile.innerText(),/NEVER_TRANSFER|私人收藏|行程機密|PRIVATE/);
      if(i===1){
        await tap('edit');
        await button('keep').waitFor();
        await tap('keep');
        if(!lab)assert((await profile.innerText()).includes(f.examples[0]));
      }
      await panel.locator('summary').tap();
      const [sent,message]=await panel.locator('[data-request] p').allTextContents();
      if(i===1)await inspect('next');
      assert.equal(await calls(),i);
      const waiting=lab?null:page.waitForFunction(n=>airLog.length===n,i+1,{timeout:11000});
      await tap('line');
      if(!lab){
        await waiting;
        const log=await page.evaluate(i=>airLog[i],i);
        assert.equal(log.system,sent);
        assert.deepEqual(log.msg,[{role:'user',content:message}]);
        assert.equal(log.id,cast[i]);
      }
    }
    await button('save').waitFor({timeout:lab?65000:12000});
    assert.equal(await calls(),3);
    assert.equal((await record()).count,0);
    await inspect('full');
    await tap('save');
    const show=q('.an-fm-show').filter({hasText:f.title});
    await show.waitFor({timeout:12000});
    assert.equal(await show.count(),1);
    assert.equal(await q('[data-songst=playing]').count(),0);
    const state=await record();
    assert.deepEqual(state.shows[0].segs.map(g=>g.who),cast.slice(0,3));
    assert.equal(state.shows[0].playedAt,null);
    let checked=false;
    if(!lab&&width<500){
      // Exercise the actual SQLite → IndexedDB → next JS realm path.
      // Playback must need neither the approval ticket nor a model.
      const time=await page.evaluate(()=>sim.now);
      await page.evaluate(()=>__yuwenLocal.flush());
      await page.goto(origin+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:45000});
      await page.evaluate(time=>{
        YWVecMemApp.now=()=>new Date(time);
        window.airLog=[];
        YWVecMemApp.llm.get=()=>({name:'mock',stream(){window.airLog.push('unexpected');throw Error('no model');}});
        WarmthOS.nav('Angel.html',{});
      },time);
      await q('#annav [data-tab=live]').tap();
      await q('#anmain [data-sub=fm]').tap();
      await q('[data-a=fm-open][data-id="'+id+'"]').tap();
      await show.waitFor({timeout:12000});
      const saved=await page.evaluate(async path=>(await fetch('/api/'+path+'/fm')).json(),base);
      assert.equal(saved.count,1);
      assert.deepEqual(saved.shows[0].segs,state.shows[0].segs);
      assert.equal(saved.calls,3);
      checked=true;
    }
    await show.locator('[data-a=fm-play]').tap();
    await q('.an-fm [data-songst=playing]').waitFor();
    await q('.an-fm [data-score-time]').filter({hasText:'0:01'}).waitFor();
    assert.match(await q('.an-fm [data-player]').innerText(),/東野/);
    assert(!await q('.an-fm-voice').isVisible());
    assert.match(await show.innerText(),/角色接力特輯/);
    if(!lab){
      if(width===320)await q('.an-fm [data-a=fm-toggle]').tap();
      await page.evaluate(who=>YWVecMemApp.db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES(?,'block',?)",who,Date.now()),cast[2]);
      await q(width===320?'.an-fm [data-a=fm-toggle]':'.an-fm [data-a=fm-next]').tap();
      await show.waitFor({state:'detached',timeout:6000});
      assert.equal(await q('[data-songst=playing]').count(),0);
      assert.doesNotMatch(await q('.an-fm [data-player]').textContent(),/東野|白羽|遠川/);
    }else await q('.an-fm [data-a=fm-stop]').tap();
    assert.equal(await calls(),checked?0:3);
    console.log(checked?'Persisted relay':'Relay',width,'saved groups, permission and order, inspect model request, manual review, three real scores, no TTS');
    if(lab)console.log('Local relay',lab.answers.map(s=>s.slice(0,161)));
  }catch(e){
    console.log('Editor',(await q('#ansheet').innerText({timeout:600}).catch(()=>'-')).slice(0,496));
    throw e;
  }
},{width,height:width>500?1040:844},null,{mobileTouch:true});

if(process.env.KNOWLEDGE_MODEL_FILE){
  const {withInference}=await import('../knowledge-test/inference.mjs');
  await withInference(run,{maxTokens:360});
}else await run();
