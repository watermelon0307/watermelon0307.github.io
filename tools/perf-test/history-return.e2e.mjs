// Browser Back can take longer than the outgoing window animation.
// Hold a real traversal, then exercise both the timeout and normal Back paths.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const settled=(name,depth)=>page.waitForFunction(([name,depth])=>
    WarmthOS.current===name && WarmthOS.depth===depth && (history.state?.wos??0)===depth &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
    !document.querySelector('.wos-moving,.wos-slash'),[name,depth]);
  const go=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
    await settled('Settings',1);
  };
  await page.waitForFunction(()=>!!window.WarmthNotify && WarmthOS.visible && !document.getElementById('wos-splash'));
  await go();
  const {open,held,at,after,depth}=await page.evaluate(async()=>{
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    let finish, start;
    const go=history.go;
    history.go=function(delta){
      delete history.go;
      start=performance.now();
      finish=()=>go.call(history,delta);
    };
    WarmthOS.home();
    while(WarmthOS.current!=='Home')await new Promise(requestAnimationFrame);
    const open=WarmthNotify.open('n');
    await delay(Math.max(0,1800-(performance.now()-start)));
    const at=performance.now()-start, held=history.state?.wos;
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('history traversal was never delivered')),8000);
      addEventListener('popstate',()=>{clearTimeout(timer);resolve();},{once:true});
      finish();
    });
    return {open,held,at,after:WarmthNotify.isOpen(),depth:WarmthOS.depth};
  });
  console.log('Home traversal', {open,held,at,after,depth});
  assert.equal(open,true);
  assert.equal(after,true,'late traversal closed a newer drawer');
  assert.equal(held,1,'rewrote the departing entry before native popstate');
  assert.equal(depth,0);
  await page.evaluate(()=>WarmthNotify.close(true));
  await settled('Home',0);
  console.log('✓ A delayed platform Back leaves a newer notification drawer open');
  for(const reason of ['ignored','throw']){
    await go();
    await page.evaluate(reason=>{
      history.go=()=>{
        delete history.go;
        if(reason==='throw')throw new Error('navigation rate limited');
      };
      WarmthOS.home();
    },reason);
    await settled('Home',0);
    await go();
    assert.ok(await page.evaluate(()=>WarmthNotify.open('c')));
    await page.evaluate(()=>history.back());
    await page.waitForFunction(()=>!WarmthNotify.isOpen());
    await settled('Settings',1);
    await page.evaluate(()=>history.back());
    await settled('Home',0);
    console.log('✓ After a browser '+reason+', real Back closes only the drawer, then the app');
  }
},{width:390,height:844},page=>page.setDefaultTimeout(30000),{mobileTouch:true});
