// Empty and rejected takes, cancellation and a lost save reply. The last
// case discards the response only after the real SQLite commit succeeded.
import {withAngel} from '../check/angel-fixture.mjs';
import {prepare} from './relay-fixture.mjs';
import assert from 'node:assert/strict';
const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async page=>{
  const f=await prepare(page);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>frame.locator(s);
  const panel=q('.fm-relay');
  const button=name=>panel.locator('[data-relay="'+name+'"]');
  const tap=async name=>button(name).tap({timeout:7200});
  const set=mode=>page.evaluate(mode=>{window.alter=mode;},mode);
  const info=()=>page.evaluate(base=>api(base+'/fm'),f.base);
  const cover=async()=>{
    await panel.evaluate(()=>{
      AN.panel({title:'私人空間',key:'relay-cover',body:'<div data-cover>暫時離開</div>'});
    });
    await q('[data-cover]').waitFor();
    await q('#ansheet .an-sh-h [data-a=close]').tap();
  };
  const choose=async()=>{
    await panel.locator('input').fill('窗外的雨停了');
    await panel.locator('[data-host="1"]').selectOption(f.cast[1]);
    await tap('preview');
    await button('line').waitFor({timeout:7200});
  };
  const next=()=>page.waitForFunction(n=>airLog.length===n,1,{timeout:7800});
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('[data-a=fm-open][data-id="'+f.id+'"]').tap();
  await q('.an-fm [data-a=fm-relay]').tap();
  try{
    await choose();
    await cover();
    await button('reload').waitFor({timeout:4700});
    assert.equal(await panel.locator('[data-review]').count(),0);
    await tap('reload');
    await choose();
    await set('hold');
    await tap('line');
    await next();
    if(width===320)await tap('stop');
    else if(width>500)await cover();
    else await panel.evaluate(()=>document.dispatchEvent(new Event('wos:covered')));
    await button('reload').waitFor({timeout:7800});
    await page.waitForFunction(()=>airLog[0].aborted,null,{timeout:8500});
    const aborted=await info();
    assert.equal(aborted.count,0);
    assert.equal(aborted.day.used,1);
    await page.evaluate(()=>{sim.now+=62000;});
    await tap('reload');
    await choose();
    await set('reject');
    await tap('line');
    await panel.locator('[data-issue]').filter({hasText:'未通過'}).waitFor({timeout:7000});
    assert.doesNotMatch(await panel.innerText(),/invalid\.example/);
    assert.equal((await info()).day.used,2);
    await set('');
    await tap('line');
    await panel.locator('[data-step]').filter({hasText:'第 2 / 2 棒'}).waitFor();
    const correction=panel.locator('[data-correction]');
    const first='咚一聲，雨落在鼓面上。你打算用什麼收音？';
    const last='我把麥克風往後拉了一點，剛好能錄到回聲。';
    await tap('rewrite');
    assert.equal(await correction.inputValue(),f.examples[0]);
    await correction.fill('雨聲');
    await tap('revise');
    await panel.locator('[data-issue]').filter({hasText:'6 到 90'}).waitFor();
    const invalid='去看看 https://invalid.example/ 再聊。';
    await correction.fill(invalid);
    await tap('revise');
    await panel.locator('[data-issue]').filter({hasText:'避免重複'}).waitFor({timeout:5200});
    assert.equal(await correction.inputValue(),invalid);
    await correction.fill(first);
    await tap('revise');
    await panel.locator('[data-review]').filter({hasText:first}).waitFor({timeout:7200});
    await tap('rewrite');
    await correction.fill('這一行不會保留。');
    await tap('keep');
    await panel.locator('[data-review]').filter({hasText:first}).waitFor();
    assert.equal((await info()).day.used,3);
    await tap('line');
    await button('save').waitFor();
    const sent=await page.evaluate(()=>JSON.stringify(airLog.at(-1)));
    assert(sent.includes(first));
    assert(!sent.includes(f.examples[0]));
    assert.doesNotMatch(sent,/invalid[.]example|這一行不會保留/);
    await tap('rewrite');
    assert.equal(await correction.inputValue(),f.examples[1]);
    await correction.fill(last);
    await tap('revise');
    await button('save').waitFor();
    assert.equal(await panel.locator('[data-order] li').filter({hasText:'已修稿'}).count(),2);
    assert.equal((await info()).count,0);
    await panel.evaluate(()=>{
      const original=AN.api;
      AN.api=async(...args)=>{
        const value=await original(...args);
        if(args[0].endsWith('/fm/relay')&&args[1]?.op==='save'&&value.made){
          AN.api=original;
          throw Error('Simulated delivery loss after local commit');
        }
        return value;
      };
    });
    await tap('save');
    await panel.locator('[data-issue]').filter({hasText:'沒有收到'}).waitFor({timeout:8900});
    assert.equal((await info()).count,1);
    await tap('save');
    await q('.an-fm-show').filter({hasText:'窗外的雨停了'}).waitFor();
    const done=await info();
    assert.equal(done.day.used,4);
    assert.equal(done.count,1);
    assert.equal(await page.evaluate(()=>airLog.length),4);
    assert.equal(done.shows[0].playedAt,null);
    assert.match(done.shows[0].genLabel,/已修稿/);
    for(const [i,part] of done.shows[0].segs.entries()){
      assert.match(part.genLabel,/已修稿/);
      assert.equal(part.text,f.cast[i]+' · '+[first,last][i]);
    }
    const row=await page.evaluate(id=>YWVecMemApp.db.get("SELECT * FROM an_shows WHERE id=?",id),done.shows[0].id);
    for(const line of f.examples)assert(!JSON.stringify(row).includes(line));
    console.log('Relay interruption',width,'cover, abort, retry after rejection, local edits, dropped save response, no replay.');
  }catch(e){
    console.log('Editor',(await q('#ansheet').innerText({timeout:600}).catch(()=>'-')).slice(0,371));
    throw e;
  }
},{width,height:width>500?1040:840},null,{mobileTouch:true});
