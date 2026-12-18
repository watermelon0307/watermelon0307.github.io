import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
import {robot,portrait} from './stage-model.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(8000);
  await page.evaluate(()=>{
    angelAdd('vega'); angelAdd('altair');
    WarmthOS.nav('Avatar.html',{});
  });
  const f=page.frameLocator('iframe[src*="Avatar.html"]').last();
  const click=key=>f.locator('[data-look="'+key+'"]').first().click();
  await f.locator('[data-t="pick"][data-id=vega]').click();
  const frame=page.frames().find(fr=>fr.url().includes('Avatar.html'));
  const read=()=>frame.evaluate(()=>YWAvatars.looks('vega'));
  const submit=()=>f.locator('dialog [type=submit]').click();
  try {
    const photo=await portrait(page);
    async function upload() {
      await click('portrait');
      await f.locator('dialog [name=title]').fill('Sea <fish>');
      await f.locator('dialog [type=file]').setInputFiles(photo);
      await submit();
    }
    await upload();
    await f.getByText('Sea <fish>',{exact:true}).waitFor();
    await click('preview');
    await frame.waitForFunction(()=>document.querySelector('dialog img')?.naturalWidth===72);
    assert.equal(await f.locator('dialog [type=submit]').count(),0);
    assert.equal(await f.locator('fish').count(),0);
    await click('close');
    await upload();
    await f.locator('dialog [role=alert]').filter({hasText:/36/}).waitFor();
    await click('close');
    assert.equal((await read()).rev,1);
    const other=await frame.evaluate(async()=>{
      const looks=await YWAvatars.looks('altair');
      let code='';
      try { await YWAvatars.look('altair',(await YWAvatars.looks('vega')).items[0].id); } catch(e) {code=e.code;}
      return [looks.items.length,code,YWAvatars.binding('vega')];
    });
    assert.deepEqual(other,[0,'lookMissing',null]);
    const importFile=(bytes,verify=false)=>frame.evaluate(async({data,verify})=>{
      const file=new File([Uint8Array.from(atob(data),v=>v.charCodeAt(0))],'robot.vrm');
      const A=YWAvatars;
      try {
        const m=await A.importVRM(file);
        if(!verify){A.bind('vega',m,{framing:'face',bg:'none',scale:1.5,tone:{sat:.8,hue:45,bri:1}});}
        return m.id;
      }catch(e){return e.code;}
    },{data:bytes.toString('base64'),verify});
    assert.equal(await importFile(robot({external:true}),true),'external');
    const id=await importFile(robot());
    assert.match(id,/^vrm_/);
    await f.locator('[data-t=tab][data-k=vrm]').click();
    await click('capture');
    await f.locator('dialog [name=title]').fill('Prism');
    await submit();
    await f.getByText('Prism',{exact:true}).waitFor();
    const saved=(await read()).items[0];
    assert.equal(saved.kind,'vrm');
    const report=await frame.evaluate(async({lid,id})=>{
      const A=YWAvatars, get=()=>JSON.stringify(A.binding('vega'));
      const {cfg}=await A.look('vega',lid);
      const prior=get();
      A.update('vega',{scale:.6,framing:'full',bg:'night'});
      const codes=[];
      for (const fn of [()=>A.changeLook('vega',1,'remove',{id:lid}),
                        ()=>A.wearLook('vega',lid,prior),()=>A.wearLook('vega',lid,get(),()=>false)]) {
        try {await fn();} catch(e){codes.push(e.code);}
      }
      const original=A.binding('vega');
      const result=await A.wearLook('vega',lid,get());
      A.update('vega',{scale:.85});
      return {cfg,codes,original,result,models:(await A.list()).length,source:(await A.data(id)).buf.byteLength};
    },{lid:saved.id,id});
    assert.equal(report.models,1);
    assert.equal(report.source,robot().length);
    assert.deepEqual(report.codes,Array(3).fill('lookChanged'));
    assert.equal(report.original.scale,.6);
    assert.equal(report.result.scale,1.5);
    assert.equal(report.result.tone.hue,45);
    assert.equal(report.result.bg,'night');
    assert.ok(!('bg' in report.cfg));
    const gl=await frame.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
    if (gl) {
      await click('preview');
      await f.locator('dialog [type=submit]:enabled').waitFor({timeout:20000});
      const rendered=await frame.evaluate(()=>{
        const win=document.querySelector('dialog iframe').contentWindow;
        return [win.YWAvatarStage.state.state,win.document.querySelectorAll('canvas').length];
      });
      assert.deepEqual(rendered,['ready',1]);
      // A stage cue must be applied *before* the first ready notification.
      // Reopening a normal preview must reset it without retaining the cue.
      const ready=await frame.evaluate(async()=>{
        const a=document.querySelector('dialog iframe').contentWindow.YWAvatarStage;
        const {id,cfg}=a.state, events=[],original=a.onstate;
        a.onstate=e=>{if(e.state==='ready')events.push(a.state.emotion);};
        try {
          await a.open(id,cfg,{initialEmotion:'think',charId:'vega'});
          await a.open(id,cfg,{charId:'vega'});
          return events;
        } finally {a.onstate=original;}
      });
      assert.deepEqual(ready,['think','neutral']);
      await submit();
      await f.locator('dialog').waitFor({state:'hidden'});
      assert.equal(await frame.evaluate(()=>YWAvatars.binding('vega').scale),1.5);
    }
    // Several slider inputs and a switch to another character occur in
    // the same task. Neither a delayed timer nor an old iframe callback
    // may write into the second character, even with the same model.
    const switched=await frame.evaluate(async id=>{
      const a=YWAvatars;
      a.bind('altair',await a.get(id),{x:.08,scale:.94});
      const input=(k,value)=>{
        const el=document.querySelector('#avr-'+k);
        el.value=String(value);
        el.dispatchEvent(new Event('input',{bubbles:true}));
      };
      input('scale',1.2);input('x',.21);
      document.querySelector('[data-t=back]').click();
      document.querySelector('[data-t=pick][data-id=altair]').click();
      return [a.binding('vega').scale,a.binding('vega').x,a.binding('altair').scale,a.binding('altair').x];
    },id);
    assert.deepEqual(switched,[1.2,.21,.94,.08]);
    await f.locator('[data-t=back]').click();
    await f.locator('[data-t=pick][data-id=vega]').click();
    const removal=await frame.evaluate(async({id,lid})=>{
      const A=YWAvatars;
      await A.remove(id);
      const calls=await Promise.allSettled([A.changeLook('vega',2,'remove',{id:lid}),A.changeLook('vega',2,'remove',{id:lid})]);
      return [calls.filter(v=>v.status==='fulfilled').length,A.binding('vega')];
    },{id,lid:saved.id});
    assert.deepEqual(removal,[1,null]);
    assert.equal((await read()).rev,3);
    await f.locator('[data-t=tab][data-k=builtin]').click();
    await f.locator('li').filter({hasText:'Sea <fish>'}).locator('[data-look=remove]').click();
    await submit();
    await f.locator('dialog').waitFor({state:'hidden'});
    assert.equal((await read()).items.length,0);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
    await f.locator('#avbody').waitFor({state:'detached'});
    console.log('PASS wardrobe · scoped IndexedDB · image · real GLB import · conflicts · removal · logout · WebGL2 '+(gl?'rendered':'unavailable'));
  } catch(e) {
    console.error(await frame.evaluate(()=>[document.querySelector('#avlooks')?.innerText,
      document.querySelector('dialog')?.innerText,document.querySelector('dialog iframe')?.contentWindow?.YWAvatarStage?.state,
      document.querySelector('#avtoast')?.innerText]).catch(()=>[]));
    throw e;
  }
},{width:375,height:812});
