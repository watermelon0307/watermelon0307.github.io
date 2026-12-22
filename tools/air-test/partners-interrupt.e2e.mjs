// Delay only delivery of a real response. Never replace a failed API call.
import {withAngel} from '../check/angel-fixture.mjs';
import {stations} from './partners-fixture.mjs';
import assert from 'node:assert/strict';

const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async page=>{
  const {id,ids,path}=await stations(page);
  await page.evaluate(([path,ids])=>api(path,{v:1,op:'save',rev:0,cast:ids.slice(3,6)}),[path,ids]);
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=s=>frame.locator(s), team=s=>q('[data-team="'+s+'"]');
  const block=q('.an-partners'), pick=who=>q('[data-cast="'+who+'"]');
  const open=async()=>{
    await q('[data-a=band-partners]').tap();
    await team('use').waitFor();
  };
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('[data-a=fm-open][data-id="'+id+'"]').tap();
  await q('.an-fm [data-a=band-open]').tap();
  await pick(ids[1]).tap();
  await open();
  assert(await team('save').isEnabled());

  const mute=async on=>page.evaluate(([id,member,on])=>{
    const db=YWVecMemApp.db;
    const cfg=JSON.parse(db.get('SELECT cfg FROM an_rooms WHERE id=?',id).cfg||'{}');
    db.run('UPDATE an_rooms SET cfg=? WHERE id=?',JSON.stringify({...cfg,muted:on?{[member]:1}:{}}),id);
  },[id,ids[1],on]);
  await mute(true);
  await team('save').tap();
  await block.locator('[data-failure]').filter({hasText:'尚未儲存'}).waitFor();
  await team('refresh').tap();
  await team('save').waitFor();
  assert(await team('save').isDisabled());
  await mute(false);
  await team('refresh').tap();
  await q('[data-team=save]:enabled').waitFor();
  const info=()=>page.evaluate(path=>api(path),path);
  assert.equal((await info()).rev,1);
  const delay=async()=>block.evaluate(el=>{
    const original=AN.api;
    window.waitTeam={};
    AN.api=async (...args)=>{
      const data=await original(...args);
      if(args[0].endsWith('/partners')&&args[1]?.op==='use'){
        AN.api=original;
        await new Promise(resolve=>{
          waitTeam.signal=args[3];
          waitTeam.done=resolve;
          document.body.dataset.waiting='yes';
        });
        document.body.dataset.waiting='delivered';
      }
      return data;
    };
  });
  const go=async()=>{
    await delay();
    await team('use').tap();
    await q('body[data-waiting=yes]').waitFor();
    assert(await team('use').isDisabled());
    assert(await team('refresh').isDisabled());
  };
  const release=async()=>{
    assert(await q('body').evaluate(()=>{
      const aborted=waitTeam.signal.aborted;
      waitTeam.done();
      return aborted;
    }));
    await q('body[data-waiting=delivered]').waitFor();
  };
  await go();
  await team('back').tap();
  await pick(ids[0]).waitFor();
  await release();
  assert.equal(await pick(ids[1]).getAttribute('aria-checked'),'true');
  assert.equal(await pick(ids[4]).getAttribute('aria-checked'),'false');
  await open();
  await go();
  await q('body').evaluate(()=>{AN.panel({title:'另一頁',key:'cover-partners',body:'<p data-cover>等一下</p>'});});
  await q('[data-cover]').waitFor();
  await release();
  await page.evaluate(who=>YWVecMemApp.db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES(?,'mute',?)",who,sim.now),ids[4]);
  await q('#ansheet .an-sh-h [data-a=close]').tap();
  await team('use').waitFor();
  assert(await team('use').isDisabled());
  assert(!(await block.innerText()).includes(ids[4]));
  assert.equal((await info()).rev,1);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('Partners',width,'delayed response, station mute, back, stacked sheets, revocation, no stale selection');
},{width,height:width>500?1040:840},null,{mobileTouch:true});
