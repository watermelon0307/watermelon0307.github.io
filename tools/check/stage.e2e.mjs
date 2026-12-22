import {withAngel} from './angel-fixture.mjs';
import {portrait} from './stage-model.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

await withAngel(async page=>{
  page.setDefaultTimeout(8000);
  page.on('dialog',dlg=>dlg.accept());
  await page.evaluate(()=>{
    angelAdd('speaker-a',{persona:'秘密人設'});
    angelAdd('speaker-b');angelAdd('speaker-x',{blocked:{at:1}});
    YWVecMemApp.db.run("UPDATE characters SET name='同名' WHERE id LIKE 'speaker-%'");
    WarmthOS.nav('Theater.html',{});
  });
  await page.frameLocator('iframe[src*="Theater.html"]').last().locator('[data-t=stage]').first().click();
  const f=page.frameLocator('iframe[src*="Stage.html"]').last();
  const find=op=>f.locator('[data-op="'+op+'"]');
  const field=(key,i=0)=>f.locator('[data-key="'+key+'"]').nth(i);
  const tap=async(op,i=0)=>{
    await find(op).nth(i).click();
    await f.locator('#desk[aria-busy=false]').waitFor({state:'attached'});
  };
  const select=async(key,value,i=0)=>{await field(key,i).selectOption(value);await f.locator('#desk[aria-busy=false]').waitFor({state:'attached'});};
  const fill=(key,text,i=0)=>field(key,i).fill(text);
  const picture=async key=>{if(process.env.STAGE_SHOTS)await page.screenshot({path:process.env.STAGE_SHOTS+'/'+key+'.png'});};
  const status=f.locator('#status');
  const list=()=>page.evaluate(()=>api('core/stage'));
  const read=id=>page.evaluate(id=>api('core/stage/'+id),id);
  try {
    await find('new').waitFor();
    const win=page.frames().find(fr=>fr.url().includes('Stage.html'));
    const photo=await portrait(page);
    const look=await win.evaluate(async data=>{
      const bytes=Uint8Array.from(atob(data),x=>x.charCodeAt(0));
      const shelf=await YWAvatars.changeLook('speaker-a',0,'portrait',{name:'青空',portrait:bytes.buffer});
      return shelf.items[0].id;
    },photo.buffer.toString('base64'));
    await picture('shelf');
    await tap('new');await fill('project','汽笛響起時');
    await tap('add-role');
    assert.equal(await field('cast').locator('[value=speaker-x]').count(),0);
    assert.equal((await field('cast').locator('option').filter({hasText:'同名'}).allTextContents()).length,2);
    await select('cast','speaker-a');await fill('name','飛行員');await fill('part','帶領隊伍');
    await select('look',look);
    await tap('add-role');
    assert.equal(await field('cast',1).locator('[value=speaker-a]').count(),0);
    await select('cast','speaker-b',1);await fill('name','領航員',1);
    await picture('cast');
    await tap('save');
    await status.filter({hasText:'已儲存'}).waitFor();
    const id=(await list()).items[0].id;
    assert.equal((await read(id)).issue,'empty_scene');
    await tap('run');assert.equal(await find('begin').count(),0);
    await tap('write');
    await fill('title','月台');await select('set','station');
    const cast=(await read(id)).cast;
    const roleA=cast.find(p=>p.cid==='speaker-a').role,roleB=cast.find(p=>p.cid==='speaker-b').role;
    await select('role',roleA);await select('feeling','think');
    await fill('text','出發嗎？');await tap('add-cue');
    await win.waitForFunction(()=>document.activeElement?.matches('[data-cue="1"] textarea'));
    await select('role',roleB,1);
    await fill('text','看看操縱桿。',1);
    await picture('edit');
    await tap('ai');
    await f.locator('#error').filter({hasText:/模型/}).waitFor();
    assert.equal(await find('generate').count(),0);
    await tap('cancel');
    // A rapid tap or keyboard user may move to the dialogue before the
    // first animation frame after inserting a scene. The editor must not
    // move focus back to the title, including across a backdrop repaint.
    const focusCue=redraw=>win.evaluate(async redraw=>{
      const field=k=>document.querySelector('[data-key="'+k+'"]');
      document.querySelector('[data-op=add-scene]').click();
      await Promise.resolve();
      if(redraw){
        const back=field('set');
        back.value='coast';
        back.dispatchEvent(new Event('change',{bubbles:true}));
        await Promise.resolve();
      }
      const line=field('text');
      line.focus();
      if(document.activeElement!==line)return 'target not focusable';
      return new Promise(resolve=>requestAnimationFrame(()=>resolve(document.activeElement?.dataset.key)));
    },redraw);
    assert.equal(await focusCue(false),'text');await fill('title','終點');await select('set','sky');await fill('text','我們還會再見。');
    await select('exit','end');
    assert.equal(await focusCue(true),'text');await fill('title','港口');await select('set','coast');await fill('text','<img src=x onerror=alert(1)>');
    const ids=await field('scene').locator('option').evaluateAll(opts=>opts.map(x=>x.value));
    await select('scene',ids[0]);
    await select('exit','choose');await fill('caption','留在車站');await select('to',ids[1]);
    await fill('caption','前往海邊',1);await select('to',ids[2],1);
    await tap('run');await tap('save');await status.filter({hasText:'已儲存'}).waitFor();
    const row=await read(id);
    assert.equal(row.rev,2);assert.equal(row.issue,null);
    assert.deepEqual(row.script.scenes.map(sc=>[sc.title,sc.lines[0].text]),[
      ['月台','出發嗎？'],['終點','我們還會再見。'],['港口','<img src=x onerror=alert(1)>']
    ]);
    await picture('run');
    const download=page.waitForEvent('download');
    await tap('export');
    const file=await download;
    const bytes=await readFile(await file.path());
    const portable=bytes.toString('utf-8');
    assert.doesNotMatch(portable,/秘密人設|同名|speaker-|portrait|cid|created|PRIVATE|image\/png/);
    assert.ok(!portable.includes(look));
    assert.deepEqual(JSON.parse(portable),row.script);
    await tap('begin');await f.locator('#person img').waitFor();
    await win.waitForFunction(()=>document.querySelector('#person img')?.naturalWidth===72);
    await picture('play');
    await tap('advance');
    await find('choose').first().waitFor();
    await tap('finish');await tap('back');
    await tap('open');await tap('resume');await tap('choose',1);
    assert.equal(await f.locator('#dialogue img').count(),0);
    await f.locator('#dialogue').filter({hasText:'onerror'}).waitFor();
    await tap('advance');
    await find('finish').last().waitFor();
    const completed=await read(id);
    assert.deepEqual(completed.position.endings,[2]);
    await tap('begin');await tap('advance');await tap('choose');await tap('advance');
    assert.deepEqual((await read(id)).position.endings,[2,1]);
    assert.equal((await page.evaluate(()=>api('core/events?source=stage'))).items.length,0);
    await tap('finish');await tap('back');
    await f.locator('#source').setInputFiles({name:'另一齣.stage.json',mimeType:'application/json',buffer:bytes});
    await field('project').waitFor();
    assert.equal(await field('project').inputValue(),'另一齣');
    assert.equal(await field('cast').inputValue(),'');
    await tap('save');
    assert.equal((await list()).total,2);
    await tap('back');
    await f.locator('#source').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"unknown"}')});
    await status.filter({hasText:'無法辨識'}).waitFor();
    assert.equal((await list()).total,2);
    await tap('files');
    const files=page.frameLocator('iframe[src*="Files.html"]').last();
    await files.locator('button.document').filter({hasText:'汽笛響起時'}).click();
    await files.locator('dialog summary').click();
    await files.locator('[data-op=version][data-id="1"]').click();
    await files.locator('dialog [data-op=stage]').click();
    await field('project').waitFor();
    assert.match(await field('project').inputValue(),/v1$/);
    assert.equal((await read(id)).rev,2);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
    await status.filter({hasText:'切換'}).waitFor();
    assert.equal(await f.locator('#desk input').count(),0);
  } catch(e) {
    console.error(await f.locator('#studio').innerText({timeout:900}).catch(()=>'-'));
    await picture('failed');
    throw e;
  }
  console.log('PASS Stage · two actors, wardrobe, scenes, multiple endings, resumption, files, transport, logout');
},{width:375,height:812});
