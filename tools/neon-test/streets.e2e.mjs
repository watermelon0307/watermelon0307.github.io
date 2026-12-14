import {strict as assert} from 'node:assert';
import {createRequire} from 'node:module';
import {startServer} from './lib.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const server=await startServer(),browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1152,height:680},hasTouch:true,reducedMotion:'reduce'});
await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack);});
page.setDefaultTimeout(7000);
const pos=()=>page.evaluate(()=>NNC.life().world.street);
const shot=async name=>{
  if(process.env.NEON_SHOTS){
    await page.waitForTimeout(240);
    await page.screenshot({path:process.env.NEON_SHOTS+'/city-'+name+'.png'});
  }
};
const jump=async id=>{
  await page.locator('.nb-map').tap();
  await page.locator('.nb-zone[data-did='+id+']').tap();
  await page.waitForFunction(d=>NNC.life().loc==='district:'+d,id);
};
try{
  await page.goto(server.base+'/os/NeonEntry.html#debug');
  await page.waitForFunction(()=>window.NCB&&window.NNC&&window.__go);
  await page.evaluate(()=>{
    NCB.newLife();NCB.applyReg({name:'雨河',job:'free',age:24});
    Object.assign(NNC.life(),{entered:true,district:'alley',residence:'小巷雅房',homeView:'side',loc:'home',day:1,min:660,money:34850,weather:'clear'});
    __go('city');
  });
  await page.locator('#dock button').filter({hasText:'地圖'}).click();
  await page.locator('.na-root [data-region="center"]').click();
  await page.getByRole('button',{name:'前往街區散步'}).click();
  await page.locator('#sheet button').filter({hasText:'出發'}).click();
  await page.waitForSelector('.nb-street');
  assert.equal(await page.evaluate(()=>NNC.life().loc),'district:center');
  const funds=await page.evaluate(()=>NNC.life().money);
  const report=await page.evaluate(()=>{
    const B=NeonBlocks,venues=NEON_VENUES.all(),model=B.city(venues),missing=[],unreachable=[];
    const p=model.centres.center;
    for(const v of Object.values(venues).flat()){
      const k=v.did+'/'+v.id,a=model.addresses.get(k);
      if(!a){missing.push(k);continue;}
      const path=NeonAtlas.route(B.free,p.x,p.y,a.x,a.y,B.width);
      if(!path||!B.free(a.x,a.y)||B.free(a.x,a.y-1)||B.zone(a.x,a.y)!==v.did)unreachable.push(k);
    }
    // 各式建築和地標都要能畫出，包含未營業的夜景。
    for(const lot of model.lots)for(const night of [false,true]){
      const cv=B.paint(lot,night?3:0,night,!night);
      cv.width=cv.height=1;
    }
    return {missing,unreachable,count:model.addresses.size};
  });
  assert.deepEqual(report,{missing:[],unreachable:[],count:73});
  console.log('六區 73 個門牌、步行網格、日夜繪製通過');
  await shot('center');
  const start=await pos();
  await page.keyboard.press('ArrowRight');
  assert.equal((await pos()).x,start.x+1);
  const scene=page.locator('.nv-street');
  await page.getByRole('button',{name:'放大',exact:true}).tap();
  assert.ok(await scene.evaluate(e=>e._st.zoom>1));
  await page.getByRole('button',{name:'回到人物'}).tap();
  for(const did of ['green','alley','seawall','harbor','academy','center']){
    await jump(did);
    const state=await page.evaluate(()=>({
      district:NNC.life().district,coin:NNC.life().money,did:NeonWorld.snap().dist,
      cards:document.querySelectorAll('#cvDistrict .pl-v').length,tags:document.querySelectorAll('.nv-st-b').length
    }));
    assert.equal(state.district,'alley');assert.equal(state.coin,funds);
    assert.equal(state.did,did);assert.equal(state.cards,state.tags);
    await shot(did);
  }
  assert.ok(await page.evaluate(()=>NNC.life().min>660));
  await page.locator('.nv-st-b[data-vid=store]').tap();
  await page.waitForSelector('.nv');
  assert.equal(await page.evaluate(()=>NEON_VENUES.current().id),'store');
  const door=await pos();
  await page.locator('.nv-back').tap();
  await page.waitForSelector('.nb-street');
  assert.deepEqual(await pos(),door);
  await page.evaluate(()=>NNC.saveNow());
  await page.reload();
  await page.waitForFunction(()=>window.NCB&&window.NeonStreets);
  await page.evaluate(()=>NCB.cont());
  await page.waitForSelector('.nb-street');
  assert.deepEqual(await pos(),door);
  console.log('實際走訪六區、進便利商店、出門和讀檔定位通過');
  await page.setViewportSize({width:390,height:844});
  await jump('alley');await shot('phone');
  await page.locator('.nb-index').tap();
  await page.locator('.pl-card[data-vid=mart]').tap();
  await page.waitForSelector('.nv');
  assert.equal(await page.evaluate(()=>NEON_VENUES.current().id),'mart');
  await page.locator('.nv-back').tap();
  await page.locator('.nb-index').tap();
  await page.setViewportSize({width:844,height:390});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForTimeout(140);
  await page.locator('.nb-map').tap();
  await page.locator('.nb-zone[data-did=harbor]').tap();
  await page.waitForSelector('.nb-halt');
  await page.waitForTimeout(320);
  await page.locator('.nb-halt').tap();
  const paused=await pos();
  await page.waitForTimeout(290);
  assert.deepEqual(await pos(),paused);
  await jump('seawall');
  await page.locator('.nb-halt').waitFor({state:'hidden'});
  await shot('landscape');
  assert.deepEqual(errors,[]);
  console.log('手機操作、行走中斷與跨區動畫通過');
}catch(e){
  console.error(e,errors);await shot('error');process.exitCode=1;
}finally{await browser.close();await server.close();}
