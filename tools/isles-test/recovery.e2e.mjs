// Drop acknowledgements after real SQLite writes. Do not mock the database or synthesize a successful response.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1';
await withAngel(async page=>{
  page.setDefaultTimeout(12500);
  const key='world.isles.v1';
  const state=()=>page.evaluate(k=>YWVecMemApp.db.getSetting(k,null),key);
  const run=(op,data,base)=>page.evaluate(([op,data,base])=>api('core/isles',{id:crypto.randomUUID(),op,data,base}),[op,data,base]);
  const set=v=>page.evaluate(([k,v])=>YWVecMemApp.db.setSetting(k,v),[key,v]);
  const future={v:7,rev:211,notes:'keep-this'};
  await set(future);
  await page.evaluate(()=>WarmthOS.nav('Isles.html',{}));
  const frame=await (await page.locator('.wos-win.top.ready[data-page="Isles"] iframe').elementHandle()).contentFrame();
  const el=sel=>frame.locator(sel);
  const button=(act,id)=>el('[data-act="'+act+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  const idle=()=>el('#isles[aria-busy=false]').waitFor();
  const go=async(act,id)=>{
    await idle();
    const b=act==='export'?el('#sheet [data-act="export"]'):button(act,id);
    if(wk)await b.tap();else await b.click();
    await idle();
  };
  try{
    await button('restore').waitFor();
    await go('restore');
    assert.match(await el('#main').innerText(),/請先更新/);
    await assert.rejects(run('avatar',{avatar:12},0),/409/);
    assert.deepEqual(await state(),future);
    await page.evaluate(k=>YWVecMemApp.db.run('DELETE FROM settings WHERE key=?',k),key);
    await go('restore');
    await button('solo').waitFor();
    const invalid=await page.evaluate(async()=>{
      const id=crypto.randomUUID();
      await api('core/files',{id,op:'create',kind:'text',title:'map.isles.json',text:'{"format":"raw","src":"https://example.invalid"}'});
      return id;
    });
    await go('files');await go('import',invalid);
    assert.match(await el('#warning').innerText(),/格式無效/);
    assert.equal(await state(),null);
    await go('dismiss');
    await frame.evaluate(()=>{
      const api=WOS.api;
      window.drops=['/api/core/isles','/api/core/files'];
      window.writes=[];
      WOS.api=async function(path,opt){
        const r=await api.call(this,path,opt);
        if(opt?.body){
          writes.push([path,opt.body.id]);
          if(drops[0]===path){drops.shift();throw Error('ACK dropped');}
        }
        return r;
      };
    });
    await go('dress');await go('coat',5);await go('outfit');
    const one=await state();
    assert.equal(one.rev,1);assert.equal(one.avatar,5);
    assert.equal((await frame.evaluate(()=>writes)).length,1);
    await go('design');await go('sky',3);
    const remote=await run('avatar',{avatar:9},1);
    await go('apply');
    await el('#sheet').getByText('進度已變更').waitFor();
    assert.deepEqual(await state(),remote);
    await go('export');await go('save');
    assert.match(await el('#warning').innerText(),/重試/);
    await go('save');
    const rows=await page.evaluate(()=>api('core/files'));
    const maps=rows.items.filter(x=>x.id!==invalid);
    assert.equal(maps.length,1);
    const copy=await page.evaluate(id=>api('core/files/'+id),maps[0].id);
    assert.equal(JSON.parse(copy.body).layout.sky,3);
    const writes=await frame.evaluate(()=>window.writes.filter(x=>x[0]==='/api/core/files'));
    assert.equal(writes.length,2);assert.equal(writes[0][1],writes[1][1]);
    await go('apply');await go('restore');
    await button('solo').waitFor();
    assert.deepEqual(await state(),remote);
    await go('design');await go('sky',2);
    await frame.evaluate(()=>{
      const api=WOS.api;
      window.stalled=false;
      WOS.api=async function(path,opt){
        const r=await api.call(this,path,opt);
        if(path.startsWith('/api/core/files?')){
          window.stalled=true;
          await new Promise(res=>{window.finish=res;});
        }
        return r;
      };
    });
    await go('back');await go('abandon');
    if(wk)await button('files').tap();else await button('files').click();
    await frame.waitForFunction(()=>window.stalled);
    await frame.evaluate(()=>{
      document.dispatchEvent(new Event('yw:owner-leaving'));
      window.finish();
    });
    await frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.equal(await el('#isles').innerHTML(),'');
    assert.deepEqual(await state(),remote);
    console.log('Protected future save, rejected malformed map, recovered two lost replies, preserved both revisions and retired late callback.');
  }catch(e){
    console.error((await el('body').innerText({timeout:1100}).catch(()=>'')).slice(-380));
    throw e;
  }
},{width:360,height:804});
