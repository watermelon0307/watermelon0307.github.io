// Test-only local provider. Exercise the actual WOS API and SQLite permission
// boundary without an API key, outgoing message or model charge.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  page.setDefaultTimeout(8200);
  const result=await page.evaluate(async()=>{
    angelAdd('r1',{persona:'原始風格',secrets:[{text:'PRIVATE_SECRET'}],memory:'PRIVATE_MEMO'});
    angelAdd('r2',{persona:'另一位的口吻'});
    angelAdd('off',{rel:{restrict:{group:false}}});
    angelAdd('hidden',{rel:{hidden:true}});
    angelAdd('temp',{sandbox:true});
    const {actors,body}=await (async()=>{
      const actors=await api('core/stage/actors');
      const r=actors.find(v=>v.id==='r1');
      const body={id:crypto.randomUUID(),rev:0,title:'雨後',version:0,
        cast:[{role:'a',cid:r.id,name:r.name,created:r.createdAt,look:''}],
        script:{format:'warmth.stage/1',roles:[{id:'a',name:'小樹',part:'照顧隔壁的花園'},{id:'b',name:'池塘',part:'OTHER_ROLE_PRIVATE'}],
          scenes:[{id:'one',title:'陣雨',set:'coast',exit:'next',choices:[],lines:[
            {role:'b',text:'雨後會有彩虹。',feeling:'happy'},
            {role:'a',text:'編輯中的台詞',feeling:'think'},{role:'b',text:'SPOILER_LINE',feeling:'happy'}
          ]},{id:'two',title:'SPOILER_SCENE',set:'coast',exit:'end',choices:[],lines:[
            {role:'b',text:'SPOILER_STORY',feeling:'neutral'}
          ]}]}};
      return {body,actors};
    })();
    const fail=async fn=>{try{await fn();return null;}catch(e){return e.message;}};
    const wrong=await fail(()=>api('core/stage',{...body,cast:[{...body.cast[0],name:'r2'}]}));
    const policy=(await api('core/events')).policy;
    await api('core/permissions',{source:'stage',on:true,revision:policy.revision},'PUT');
    const saved=await api('core/stage',body);
    const events=await api('core/events?source=stage');
    sim.log=[];
    sim.model={name:'test-only',model:'draft-a',stream:async req=>{
      sim.log.push(JSON.parse(req.messages[0].content));
      if(sim.pending)await new Promise(resolve=>{sim.release=resolve;});
      return '草稿 '+sim.log.length;
    }};
    WarmthOS.nav('Stage.html',{});
    return {id:body.id,actors,wrong,events,saved};
  });
  assert.doesNotMatch(JSON.stringify(result.actors),/PRIVATE|原始風格|另一位的口吻/);
  assert.ok(!result.actors.some(a=>['off','temp','hidden'].includes(a.id)));
  assert.match(result.wrong,/role_permission/);
  assert.equal(result.events.items[0].topic,'stage.saved');
  assert.doesNotMatch(JSON.stringify(result.events),/雨後|小樹|PRIVATE|SPOILER/);
  const stage=page.frameLocator('iframe[src*="Stage.html"]').last();
  const btn=k=>stage.locator('[data-op="'+k+'"]').first();
  const tap=k=>btn(k).click();
  const text=stage.locator('[data-key=text]').nth(1);
  const draft=async()=>{
    await tap('ai');
    await btn('generate').waitFor();
    assert.equal(await stage.locator('#style').inputValue(),'');
    assert.doesNotMatch(await stage.locator('dialog').innerText(),/原始風格|SPOILER|PRIVATE|編輯中的台詞/);
  };
  const count=()=>page.evaluate(()=>sim.log.length);
  const doc=()=>page.evaluate(id=>api('core/stage/'+id),result.id);
  await tap('open');
  const fr=page.frames().find(x=>x.url().includes('Stage.html'));
  try {
    await draft();
    assert.equal(await count(),0);
    await page.evaluate(()=>{sim.model.model='draft-b';});
    await tap('generate');
    await stage.locator('#error').filter({hasText:/草稿/}).waitFor();
    assert.equal(await count(),0);
    await tap('cancel');
    await draft(); await tap('generate');await btn('accept').waitFor();
    assert.equal(await text.inputValue(),'編輯中的台詞');
    await tap('cancel');
    await draft();await tap('excerpt');
    assert.equal(await stage.locator('#style').inputValue(),'原始風格');
    await tap('generate');await tap('accept');
    assert.equal(await text.inputValue(),'草稿 2');
    assert.equal((await doc()).script.scenes[0].lines[1].text,'編輯中的台詞');
    const log=await page.evaluate(()=>sim.log);
    assert.doesNotMatch(JSON.stringify(log),/SPOILER|PRIVATE|r1|r2|編輯中的台詞|另一位的口吻/);
    assert.equal(log[0].speaking.voice,'');
    assert.equal(log[1].speaking.voice,'原始風格');
    assert.equal(log[1].speaking.part,'照顧隔壁的花園');
    assert.deepEqual(log[0].preceding,[{who:'池塘',said:'雨後會有彩虹。'}]);
    await tap('save'); await stage.locator('#status').filter({hasText:/已儲存/}).waitFor();
    await page.evaluate(()=>{sim.pending=true;});
    await draft();await tap('generate');await page.waitForFunction(()=>!!sim.release);
    await page.evaluate(async()=>{await api('characters/r1/block',{on:true});sim.release();});
    await stage.locator('#desk[aria-busy=false]').waitFor({state:'attached'});
    await btn('ai').waitFor({state:'detached'});
    assert.equal(await text.inputValue(),'草稿 2');
    const blocked=await doc();
    assert.equal(blocked.missing,1);assert.equal(blocked.cast.length,0);
    assert.equal(await btn('accept').count(),0);
    const after=await page.evaluate(async id=>{
      const d=await api('core/stage/'+id);
      await api('core/stage',{...d,version:d.position.version,script:{...d.script,scenes:d.script.scenes.map(s=>({...s,title:'新版本'}))}});
      return api('core/stage/'+id);
    },result.id);
    await text.fill('保留編輯');
    await tap('save');
    await stage.locator('#status').filter({hasText:'新版'}).waitFor();
    assert.equal(await text.inputValue(),'保留編輯');
    assert.equal((await doc()).rev,after.rev);
    await page.evaluate(()=>window.__yuwenLocal.flush());
    for(const lang of ['ja','en','ko','zh-Hans','zh-Hant']){
      await fr.evaluate(lang=>WarmthI18n.setLang(lang),lang);
      await fr.waitForFunction(lang=>document.documentElement.lang===lang,lang);
      const [width,header]=await fr.evaluate(()=>['#desk','header'].map(sel=>{
        const el=document.querySelector(sel);return el.scrollWidth-el.clientWidth;
      }));
      assert.ok(width<=1&&header<=1,lang+' overflow '+[width,header]);
      assert.equal(await text.inputValue(),'保留編輯');
    }
    assert.equal(await count(),3);
  }catch(err){
    console.error((await stage.locator('#studio').innerText()).slice(0,500));
    throw err;
  }
  console.log('PASS Stage · explicit consent, no future lines, delayed block, stale copy, mobile languages');
},{width:320,height:720});
