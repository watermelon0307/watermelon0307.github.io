// Course maps in a standalone browser. No purchase, model, password or remote account.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1';
const {browser,page,base,srv}=await localBrowser({width:360,height:740});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const q=s=>page.locator(s);
const press=async s=>wk?q(s).first().tap():q(s).first().click();
try {
  page.setDefaultTimeout(6500);
  const main=base+'/os/Academy.html';
  await page.goto(main);
  const idx=await page.evaluate(()=>AcademyIndex);
  assert.equal(Object.keys(idx).length,13);
  await q('.ac-worlds').waitFor();
  assert.equal(await q('.ac-worlds [data-a=lang]').count(),13);
  assert.equal(await q('.ac-chips [data-a=lang]').count(),1);
  const by=(a,v='')=>'[data-a="'+a+'"]'+(v?'[data-v="'+v+'"]':'');
  for(const [id,entry] of Object.entries(idx)){
    await press('.ac-worlds '+by('lang',id));
    await q('.ac-path').waitFor();
    const stats=await page.evaluate(async lang=>{
      const bank=await WarmthAcademy.loadBank(lang);
      return {count:bank.q.length,first:bank.chs.find(x=>x.free&&x.q.length).id,
        chapters:bank.chs.length,locked:bank.chs.find(x=>!x.free)?.id};
    },id);
    assert.equal(stats.count,entry.q);
    assert.equal(await q('.ac-path>li').count(),stats.chapters);
    assert.equal(await q(by('exam')).count(),0); // no local backend outside the OS
    if(entry.developing){
      for(const lvl of entry.developing)assert.ok((await q('#acview').innerText()).includes(lvl));
    }
    if(stats.locked){
      await press('.ac-path '+by('ch',stats.locked));
      await q('#acsheet').waitFor();
      assert.equal(await q('.ac-qq').count(),0);
      await press('#acsheet button'+by('close'));await q('#acsheet').waitFor({state:'hidden'});
    }
    await press('.ac-path '+by('ch',stats.first));await press(by('quiz'));
    await q('.ac-qq').first().waitFor();
    const overflow=await q('#acview').evaluate(x=>x.scrollWidth-x.clientWidth);
    assert(overflow<=1,id+' overflow '+overflow);
    await press(by('pick','0'));await q(by('next')).first().waitFor();
    await page.goto(main+'?lang='+id);
  }
  for(const id of ['yue']){
    await press('.ac-chips '+by('lang',id));await q('.ac-path').waitFor();
    assert.equal(await page.evaluate(async id=>(await WarmthAcademy.loadBank(id)).trial,id),true);
    await press(by('back'));
  }
  // Continue the original trial, then read the poems before and during
  // an interrupted first connection to the new Chinese course.
  const previous=await page.evaluate(()=>{
    const ch=YWQuestions.library(AcademyData).trialBank('zh').chs[0],card=ch.vocab[2];
    const practice={type:'cards',version:'',ch:ch.id,title:ch.n,ids:ch.vocab.slice(2).map(v=>v.id),done:2,flip:false};
    localStorage.setItem('warmth.academy.v1',JSON.stringify({cur:'zh',L:{zh:{practice,v:{[card.id]:{b:3,n:7}}}}}));
    return card;
  });
  for(const offline of [false,true]){
    if(offline)await page.route('**/os/academy/zh.json',r=>r.abort());
    await page.goto(main+'?upgrade='+offline+'#zh');
    if(offline)await press(by('starter'));
    await press(by('resume'));
    assert.equal(await q('.ac-stage .fr .w').textContent(),previous.w);
    assert.match(await q('.ac-stage .fr').textContent(),/看過 7 次/);
    await press(by('back'));await q('.ac-path').waitFor();
    const path='.ac-path '+by('ch','zh-idiom');
    assert.match(await q(path).textContent(),/5 首唐詩/);
    await press(path);await press(by('read'));
    assert.equal(await q('.ac-gram article').count(),5);
    assert.match(await q('.ac-gram article').first().textContent(),/李白〈靜夜思〉.*床前明月光.*註解.*井欄/u);
    assert.equal(await q(by('rq')).count(),0);
    assert.ok(await q('#acview').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
  }
  await page.unroute('**/os/academy/zh.json');
  await page.goto(main+'?free#zh');
  await press('.ac-path '+by('ch','CY1'));await press(by('read'));
  assert.equal(await q('.ac-gram article').count(),3);
  await press(by('rq','0'));
  await q('.ac-qq').first().waitFor();
  assert.ok((await q('.ac-pass').textContent()).length>20);
  await press(by('pick','1'));await q(by('next')).first().waitFor();
  await page.goto(main+'?next');
  await q('.ac-worlds').waitFor();
  // A pre-upgrade, partially reviewed set of cards. Do not replace or renumber it.
  const original=await page.evaluate(()=>{
    const trial=YWQuestions.library(AcademyData).trialBank('en');
    const ch=trial.chs[0],card=ch.vocab[1];
    const practice={type:'cards',version:'',ch:ch.id,title:ch.n,ids:ch.vocab.slice(1).map(v=>v.id),done:1,flip:false};
    localStorage.setItem('warmth.academy.v1',JSON.stringify({cur:'en',L:{en:{practice}}}));
    return card.w;
  });
  await page.goto(main+'?original#en');
  await press(by('resume'));assert.equal(await q('.ac-stage .fr .w').textContent(),original);
  await page.route('**/os/academy/en.json',r=>r.fulfill({status:200,contentType:'application/json',body:'{"meta":{"lang":"en"},"q":[]}'}));
  await page.goto(main+'?mixed#en');
  await q(by('starter')).waitFor();
  assert.match(await q('#acview').textContent(),/教材版本/);
  await press(by('starter'));await press(by('resume'));
  assert.equal(await q('.ac-stage .fr .w').textContent(),original);
  await page.unroute('**/os/academy/en.json');
  await press(by('back'));await press(by('reloadCourse'));
  await q(by('place')).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS',wk?'WebKit':'Chromium','13 lesson maps, grade/entitlement boundaries, Cantonese trial, 5 Tang poems, legacy practice and offline fallback');
} catch(e){
  console.error(errors,(await q('#acview').innerText().catch(()=>'')).slice(0,340));
  throw e;
}finally{await browser.close();srv.close();}
