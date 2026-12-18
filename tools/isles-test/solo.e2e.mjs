import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.ISLES_SHOTS;
const flat=process.env.ISLES_FLAT==='1';
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Isles.html"]').last(),q=sel=>f.locator(sel);
  const action=(act,id)=>q((act==='jump'?'#sheet ':'')+'[data-act="'+act+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  const tap=async el=>wk?el.tap():el.click();
  const idle=()=>q('#isles[aria-busy=false]').waitFor();
  const go=async (act,id)=>{await idle();await tap(action(act,id));await idle();};
  const shot=async name=>{if(dir)await page.screenshot({path:dir+'/'+(wk?'wk-':flat?'2d-':'c-')+name+'.png',scale:'css'});};
  const get=()=>page.evaluate(()=>api('core/isles'));
  const files=()=>page.evaluate(()=>api('core/files'));
  const read=id=>page.evaluate(id=>api('core/files/'+id),id);
  const canvas=()=>q('#world canvas').waitFor();
  const start=()=>page.evaluate(()=>WarmthOS.nav('Isles.html',{}));
  page.setDefaultTimeout(10000);
  try{
    await start();await idle();await action('solo').waitFor();await shot('home');
    assert.equal((await get()).rev,0);
    await go('dress');await go('cap',2);await go('coat',4);await shot('avatar');
    await go('outfit');assert.equal((await get()).avatar,16);
    await go('design');await go('area',4);await go('slot',27);await go('prop',6);
    await go('style',2);await go('sky',2);await go('undo');await go('sky',0);
    await shot('workshop');await go('preview');await canvas();
    await go('dest');await go('jump',4);
    await q('#hud').getByText('新霓月臺').waitFor();
    assert.equal((await get()).rev,1);
    await go('back');await go('export');await go('save');
    const rows=await files();
    const map=rows.items.find(r=>r.title.endsWith('.isles.json'));
    const archive=await read(map.id);
    const doc=JSON.parse(archive.body);
    assert.deepEqual(Object.keys(doc).sort(),['format','layout']);
    assert.equal(doc.layout.props[27],6);assert.equal(doc.layout.style,2);
    assert.equal(doc.layout.sky,0);
    await go('back');await go('abandon');
    assert.notDeepEqual((await get()).layout,doc.layout);
    await go('files');await go('import',map.id);
    assert.equal((await get()).rev,1);
    await go('load');await go('apply');
    assert.deepEqual((await get()).layout,doc.layout);
    await go('solo');await canvas();
    const is3d=await q('#world canvas').evaluate(c=>!!c.getContext('webgl2'));
    console.log('3D available',is3d);
    if(flat)assert.equal(is3d,false);
    if(process.env.ISLES_GL==='1')assert.equal(is3d,true);
    await shot('solo');
    if(is3d){await go('lens','rotate');await go('lens','in');await go('dest');await go('lens','reset');await go('mode');}
    await canvas();await go('lens','wide');await shot('overview');await go('lens','wide');
    const spot=await q('#world').evaluate(el=>({x:el.clientWidth/2+Math.min(el.clientWidth/16,el.clientHeight/17)*2,y:el.clientHeight*.51}));
    if(wk)await q('#world canvas').tap({position:spot});else await q('#world canvas').click({position:spot});
    await idle();assert.equal((await get()).x,2);
    await q('#world').focus();await page.keyboard.press('ArrowLeft');await idle();assert.equal((await get()).x,1);
    for(let i=0;i<5;i++){
      await go('dest');await go('jump',i);await go('light',i);
      assert.equal((await get()).lit,(2<<i)-1);
    }
    await go('show');await go('slide',1);await shot('exhibit');await go('card',1);await go('save');
    const card=(await files()).items.find(r=>r.title.endsWith('.txt'));
    const content=(await read(card.id)).body;
    assert.match(content,/星森書屋/);assert.doesNotMatch(content,/u_angel|PRIVATE|測試/);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    await go('back');await action('show').waitFor();
    await go('authorize');await go('dismiss');
    console.log('Isles local SQLite, map review, movement, gallery and virtual files OK');
  }catch(e){
    console.error('isles',await q('body').innerText({timeout:1200}).catch(()=>''));await shot('failed');throw e;
  }
},{width:390,height:844},async page=>{
  if(flat)await page.addInitScript(()=>{
    const orig=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){return /^webgl/.test(name)?null:orig.call(this,name,...args);};
  });
});
