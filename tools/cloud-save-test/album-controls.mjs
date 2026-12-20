import {album,createAccount,withDevices} from './album-devices.mjs';
import assert from 'node:assert/strict';
await withDevices(async open=>{
  const user=await createAccount();
  const a=await album(await open(user.first,{width:1080}));
  const b=await album(await open(await user.signIn(),{phone:true,width:375}));
  const click=(d,key)=>d.f.locator('#al-cloud [data-a="cloud'+key+'"]').click();
  const confirm=async(d,ok=true)=>d.f.locator('.sheet.on [data-x="'+(ok?1:0)+'"]').last().click();
  const manage=async d=>{
    const notice=d.page.locator('#ywn footer button[data-n="close"]');
    if(await notice.isVisible())await notice.click();
    await d.f.locator('.al-nav [data-t="manage"]').click();
    await d.f.locator('#al-cloud').waitFor();
  };
  const ready=async(d,rev)=>{
    const end=Date.now()+22000;
    while(Date.now()<end){
      const [state,code,version,on]=await d.f.evaluate(async()=>{
        const {state,code}=WarmthAlbumCloud.status();
        return [state,code,(await WarmthAlbum.kv('albumBase'))?.rev,!!AL.S.PR.cloud];
      });
      if(state==='err'&&code!=='REVIEW')throw Error('sync '+code);
      if(state==='idle'&&version===rev&&on)return;
      await new Promise(r=>setTimeout(r,60));
    }
    throw Error('lost revision '+rev);
  };
  const fit=async(d,selector)=>{
    const box=await d.f.locator(selector).last().evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {fits:el.scrollWidth<=el.clientWidth+2&&r.left>=-2&&r.right<=innerWidth+2,visible:r.width>160};
    });
    assert.ok(box.fits&&box.visible,selector+' must fit');
  };
  await a.add('s1','#654234');
  await manage(a);
  await click(a,'Toggle');await confirm(a,false);
  assert.equal(await a.f.evaluate(async()=>!!(await WarmthAlbum.prefs()).cloud),false);
  await click(a,'Toggle');await confirm(a);
  await ready(a,1);
  await manage(b);
  await click(b,'Toggle');await confirm(b);await ready(b,1);
  await a.patch('s1','平板');await b.patch('s1','手機');
  await click(a,'Sync');await ready(a,2);
  await click(b,'Sync');
  const dialog=b.f.locator('.sheet.on').filter({hasText:'請確認合併方式'});
  await dialog.waitFor();
  await fit(b,'.sheet.on');
  await b.shot('album-compare');
  await confirm(b,false);
  assert.equal((await b.rows()).length,1);
  await click(b,'Sync');
  await dialog.waitFor();
  await confirm(b);await ready(b,3);
  assert.equal((await b.rows()).length,2);
  await fit(b,'#al-cloud');
  await click(b,'History');
  const one=b.f.locator('.sheet.on [data-version="rev:1"]');
  await one.waitFor();
  await fit(b,'.sheet.on');
  await b.shot('album-versions');
  await one.click();
  const check=b.f.locator('.sheet.on [data-choice="0"]');
  await check.check();
  await fit(b,'.sheet.on');
  await b.f.locator('.sheet.on [data-history=save]').click();
  await confirm(b);
  await b.f.waitForFunction(()=>AL.S.P.length===3);
  assert.equal((await b.rows()).filter(r=>r[1]==='風景').length,1);
  await click(b,'Toggle');
  await confirm(b);
  await b.f.waitForFunction(()=>!AL.S.PR.cloud);
  assert.equal((await b.rows()).length,3);
  assert.equal((await a.history()).length,3);
  console.log('✓ real controls: opt in, dismiss then resolve, narrow history, restore a copy, turn off without deleting');
});
