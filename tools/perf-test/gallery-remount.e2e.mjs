// The same WebGL canvas is reused when an actor or hall changes. Retired
// pointer handlers must not mutate old scenes, fire callbacks or retain GPU work.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.llm && window.WarmthOS?.visible,null,{timeout:45000});
  const baseline=process.env.STATE_BASELINE==='1';
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    llm.forceMock=true;
    localStorage.setItem('warmth.gallery.intro','1');
    for(const [i,name] of ['拾月','日光','雲朵'].entries()){
      const id='room_'+i;
      const data=JSON.stringify({personality:{humor:20+i*30},persona:'這是測試專用的私有設定'});
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,1,1)",id,name,data);
    }
    sessionStorage.setItem('warmth.gallery.char','room_0');
    localStorage.setItem('warmth.gallery',JSON.stringify({hall:'midnight'}));
    WarmthOS.nav('Gallery.html',{});
  });
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>
    f.src.includes('Gallery.html')&&f.contentWindow?.IGX?.S?.snap?.characterId==='room_0'),null,{timeout:60000});
  const frame=page.frames().find(f=>f.url().includes('Gallery.html'));

  await frame.waitForFunction(()=>!!window.IG3D?.ctx()?.r,null,{timeout:45000});
  const outcome=await frame.evaluate(async()=>{
    const g=window.IG3D, first=g.ctx(), can=first.r.domElement, clicks={},evt=[];
    const dispatch=(type,id=12,x=118,y=125)=>can.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,isPrimary:id===12,bubbles:true}));
    const ping=(name,act)=>{
      evt.length=0;
      act();
      clicks[name]=evt.map(e=>e.type);
    };
    const observe=e=>evt.push(e.detail);
    window.addEventListener('ig3d-evt',observe);
    const start=performance.now();
    const envs=new Set([first.env]);
    const previous=[];
    for(let i=0;i<5;i++){
      const prev=g.ctx();
      prev.state.light=true;
      previous.push(prev);
      g.mount(first.el,'midnight',first.snap,{},{});
      if(g.ctx().r.domElement!==can)throw Error('canvas replaced');
      envs.add(g.ctx().env);
    }
    const time=Math.round(performance.now()-start);
    g.ctx().state.light=true;
    const drag=()=>{dispatch('pointerdown');dispatch('pointermove',12,161,128);dispatch('pointerup',12,161,128)};
    ping('live',drag);
    ping('cancel',()=>{dispatch('pointerdown');dispatch('pointercancel');dispatch('pointerup')});
    ping('loss',()=>{dispatch('pointerdown');dispatch('lostpointercapture');dispatch('pointermove',12,175,131);dispatch('pointerup')});
    ping('extra',()=>{dispatch('pointerdown');dispatch('pointerdown',13,178);dispatch('pointerdown',14,208);dispatch('pointerup',14);dispatch('pointerup',13);dispatch('pointerup')});
    ping('tap',()=>{dispatch('pointerdown');dispatch('pointerup')});
    ping('paused',()=>{
      dispatch('pointerdown');
      g.pause();
      dispatch('pointerup');
      drag();
      g.resume();
    });
    const before=previous.map(c=>c.state.dist);
    can.dispatchEvent(new WheelEvent('wheel',{deltaY:220,cancelable:true}));
    const changed=previous.filter((c,i)=>c.state.dist!==before[i]).length;
    const envIsShared=first.env===g.ctx().env;
    const info={soft:window.W3D?.gpu?.soft,tier:window.W3D?.Q?.tier,pr:g.perf().pr};
    g.unmount();
    ping('unloaded',drag);
    const other=first.snap;
    const lights=new Map();
    const proto=g.T.PMREMGenerator.prototype;
    const make=proto.fromScene;
    proto.fromScene=function(...args){
      const target=make.apply(this,args);
      lights.set(target.texture,target);
      return target;
    };
    g.mount(first.el,'sculpture',other,{},{});
    const sculpt=g.ctx(), oldEnv= sculpt.env;
    g.mount(first.el,'sculpture',other,{},{});
    const reused=oldEnv===g.ctx().env;
    const root=g.ctx();
    let disposed=0;

    // Three releases a framebuffer via WebGLRenderTarget.dispose. A texture-only
    // disposal cannot free all attachments and doesn't count here.
    lights.get(root.env)?.addEventListener('dispose',()=>disposed++);
    const capture=root.capture(128,80,{canvas:true});
    const exported=[capture.width,capture.height];
    // Failure during readback still has to restore all frame and camera state.
    const sceneState=()=>JSON.stringify([root.cam.fov,root.cam.aspect,root.cam.view,root.r.toneMappingExposure,
      root.r.getPixelRatio(),can.width,can.height,root.scene.children.map(c=>c.visible)]);
    const beforeRead=sceneState(),url=can.toDataURL;
    let threw=false;
    can.toDataURL=()=>{throw Error('readback unavailable')};
    try{root.capture(62,90,{transparent:true,exposure:1.4,fov:46,oy:.25});}
    catch(e){threw=e.message==='readback unavailable'}
    finally{can.toDataURL=url}
    const restored=threw && beforeRead===sceneState();
    root.freeze();
    const frozen=root.frozen&&can.style.visibility==='hidden';
    g.mount(first.el,'sculpture',other,{},{});
    const visible=!g.ctx().frozen && !first.el.querySelector('.ig-staticimg') && can.style.visibility!=='hidden';
    const workshop=window.IGAtelier;
    const preset=workshop.get();
    let workshopDisposed=0;
    workshop.apply({...preset,bg:'studio',studio:'#beeff9'});
    const custom=g.ctx().scene.environment;
    lights.get(custom)?.addEventListener('dispose',()=>workshopDisposed++);
    workshop.apply(preset);
    workshop.apply({...preset,bg:'studio',studio:'#beeff9'});
    const hit=g.ctx().scene.environment===custom && custom!==g.ctx().env;
    proto.fromScene=make;
    g.unmount();
    window.removeEventListener('ig3d-evt',observe);
    return {clicks,time,restored,workshopDisposed,hit,exported,frozen,visible,envs:envs.size,envIsShared,changed,reused,disposed,info};
  });
  console.log('Gallery remount',JSON.stringify(outcome));
  if(!baseline) {
    assert.deepEqual(outcome.clicks,{live:['light'],cancel:[],loss:[],extra:[],tap:['tap'],paused:[],unloaded:[]});
    assert.equal(outcome.changed,0,'stale wheel listener on a retired scene');
    assert.equal(outcome.reused,true);
    assert.equal(outcome.envs,1);
    assert.equal(outcome.envIsShared,true);
    assert.equal(outcome.disposed,1,'custom light target must retire on final unmount');
    assert.deepEqual(outcome.exported,[128,80]);
    assert.equal(outcome.frozen,true);
    assert.equal(outcome.restored,true,'camera and screen size not restored after a rejected export');
    assert.equal(outcome.hit,true);
    assert.equal(outcome.workshopDisposed,1);
    assert.equal(outcome.visible,true,'new scene must not inherit hidden canvas');
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();srv.close()}
