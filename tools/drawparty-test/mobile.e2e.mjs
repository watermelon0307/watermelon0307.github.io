// Real drawing controller and turn engine on a loopback-only origin. The keyboard
// shrinks visualViewport independently of the layout viewport, as on iOS.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page:p,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
const a=id=>p.locator('[data-a="'+id+'"]').first();
const shot=async n=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/drawing-'+n+'.png',scale:'css'});};
const stage=p.locator('.dpc-stage'),msg=p.locator('[data-k=msg]');
const ops=()=>p.evaluate(()=>driver.drawing().ops.length);
async function size(width,height){
  await p.setViewportSize({width,height});
  await p.waitForFunction(w=>innerWidth===w,width);
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok)))));
}
async function reachable(locator){
  const b=await locator.evaluate(el=>{
    const b=el.getBoundingClientRect();
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return {w:b.width,h:b.height,left:b.left,right:b.right,bottom:b.bottom,vw:innerWidth,vh:visualViewport.height,visible:el.contains(hit),top:hit?.className};
  });
  if(!b.visible||b.bottom>b.vh+1)await shot('unreachable');
  assert.ok(b.h>=43.5&&b.w>=43.5&&b.left>=-1&&b.right<=b.vw+1&&b.bottom<=b.vh+1&&b.visible,
    String(locator)+' has a reachable touch target '+JSON.stringify(b));
}
async function keyboard(px){
  await p.evaluate(px=>{
    if(px) Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>innerHeight-px});
    else delete visualViewport.height;
    const m=document.querySelector('[data-k=msg]');
    if(px)m.focus();else m.blur();
    visualViewport.dispatchEvent(new Event('resize'));
  },px);
  // WebKit asynchronously repositions the field even with reduced motion.
  await p.waitForFunction(px=>{
    const inset=parseInt(getComputedStyle(document.querySelector('.dp-gplay')).getPropertyValue('--dp-keyboard'));
    return inset===px && document.querySelector('[data-k=msg]').getBoundingClientRect().bottom<=visualViewport.height+1;
  },px,{timeout:2500});
}
try{
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.goto(base+'/os/DrawParty.html');
  await p.waitForSelector('.dp-big');
  await p.evaluate(()=>{
    const seats=['玩家','小熊','小兔','小樹'].map((name,i)=>({name,me:i===0,id:String(i)}));
    window.newRound=()=>DP.guessLocal({cfg:{mode:'guess'},seats});
    window.driver=newRound();
    DP.show('guess',{drv:driver});
  });
  await a('choose').tap();
  await p.waitForSelector('.is-drawer.has-prompt .dpc-cv');
  assert.equal(await p.locator('.dp-ttl h1').textContent(),await p.evaluate(()=>'畫'+driver.view().turn.word));
  const color=p.locator('.dpc-colors .dpc-sw').nth(3);
  await color.tap();
  assert.equal(await color.getAttribute('aria-pressed'),'true');
  const {x,y,width,height}=await stage.boundingBox();
  // Draw a simple sample while exercising the native pointer pipeline.
  await p.mouse.move(x+width*.20,y+height*.55);await p.mouse.down();
  for(let i=1;i<=62;i++){
    const theta=Math.PI+2*Math.PI*i/62;
    await p.mouse.move(x+width*(.5+.3*Math.cos(theta)),y+height*(.55+.32*Math.sin(theta)));
  }
  await p.mouse.up();
  assert.equal(await ops(),1);
  // Validate the color and ordered stroke coordinates after every resize.
  const readStrokes=()=>p.evaluate(()=>driver.drawing().ops);
  const original=await readStrokes();
  assert.equal(original[0].c.toUpperCase(),(await color.getAttribute('data-c')).toUpperCase());
  assert.ok(original[0].pts.length>2);
  await shot('phone');
  await a('focusboard').tap();
  await a('enlarge').tap();
  assert.equal(await a('resetzoom').textContent(),'150%');
  await size(568,320);
  assert.equal(await a('resetzoom').textContent(),'150%');
  await a('resetzoom').tap();
  assert.equal(await a('resetzoom').textContent(),'100%');
  assert.ok((await stage.boundingBox()).width>=330);
  await a('pause').tap();
  await a('resume').waitFor();
  await p.keyboard.press('Control+z');
  assert.equal(await ops(),1,'pause dialog blocks undo');
  await a('resume').tap();
  await a('focusboard').tap();
  for(const [w,h,min] of [[320,568,273],[390,844,355],[568,320,273],[844,390,398],[820,1180,740],[1180,820,580]]) {
    await size(w,h);
    await p.waitForFunction(m=>{
      const stage=document.querySelector('.dpc-stage'), cv=stage.querySelector('.dpc-cv');
      return stage.clientWidth>=m && stage.clientWidth===cv.clientWidth && stage.clientHeight===cv.clientHeight;
    },min);
    await reachable(p.locator('.dpc-bar [data-act=undo]'));
    await reachable(p.locator('.dpc-colors .dpc-sw').first());
    await reachable(a('focusboard'));
    assert.ok(await p.evaluate(()=>{
      const b=q=>document.querySelector(q).getBoundingClientRect();
      const ok=(a,b)=>a.width===0||b.width===0||a.bottom<=b.top+1||b.bottom<=a.top+1||a.right<=b.left+1||b.right<=a.left+1;
      return ['.dpc-stage','.dp-scores','.dpc-bar'].every(q=>ok(b(q),b('.dpc-side')));
    }),w+' palette does not overlap board, tools or scores');
    if(w===568||w===320){
      await a('chattog').tap();
      await msg.fill('保留草稿');
      await keyboard(w===320?265:140);
      await reachable(msg);
      await reachable(p.locator('.dp-guessform button'));
      await keyboard(0);
      await a('chattog').tap();
      assert.equal(await msg.isVisible(),false);
      assert.equal(await msg.inputValue(),'保留草稿');
      if(w===568)await shot('landscape');
    }
    assert.deepEqual(await readStrokes(),original,'轉向後保留筆畫和顏色 '+w+'×'+h);
  }
  await p.locator('.dpc-bar [data-act=undo]').tap();
  assert.equal(await ops(),0);
  await p.locator('.dpc-bar [data-act=redo]').tap();
  assert.deepEqual(await readStrokes(),original,'重做後保留筆畫和顏色');
  console.log('✓ 畫家選色、觸控縮放、暫停、聊天與轉向保留筆畫');
  // Switch the drawer to another seat. The engine itself must redact the word
  // and any messages exchanged by players who know the answer.
  await p.evaluate(()=>{
    const d=newRound();d.choose(0);
    const t=DP.E.guess.cur(d.g);
    t.drawers=[1];
    DP.E.guess.say(d.g,1,'秘密提示',Date.now());
    window.driver=d;
    DP.show('guess',{drv:d});
  });
  await p.waitForSelector('.dp-hmask');
  assert.equal(await p.evaluate(()=>driver.view().turn.word),undefined);
  for(const [w,h,k] of [[320,568,290],[390,844,375],[568,320,148],[844,390,180],[820,1180,410]]){
    await size(w,h);
    assert.equal(await p.locator('.dp-gplay').evaluate(el=>el.textContent.includes('秘密提示')),false);
    assert.equal(await p.locator('.dp-hword').count(),0);
    await a('focusboard').tap();
    assert.equal(await p.locator('.dp-chat').isVisible(),false);
    await a('enlarge').tap();
    await a('resetzoom').tap();
    await a('focusboard').tap();
    await keyboard(k);
    await reachable(msg);
    await reachable(p.locator('.dp-guessform button'));
    if(w===320)await shot('keyboard');
    await keyboard(0);
    assert.equal(await a('report').isVisible(),true);
  }
  assert.deepEqual(errors,[]);
  console.log('✓ 猜題者看不到答案或私訊，鍵盤升起後仍能看到輸入框與送出鍵');
}finally{await browser.close();srv.close()}
