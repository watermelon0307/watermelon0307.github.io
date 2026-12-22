// Run the real shell as well as the embedded page. Frame and WebView resizes
// can be delivered at different times, particularly on iOS.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},['--disable-3d-apis'],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    if (window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_layout',login:'local',nick:'測試'}),
      'warmth.local.hop.display':'flat','warmth.market.builtin':'["hop","tycoon","drawparty","play"]'
    })) localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS?.homeReady,null,{timeout:60000});
  if(process.env.CHECK_PACKAGED_IOS==='1'){
    // Let the packaged shell, rather than a page mock, set the store flag.
    assert.equal(await page.evaluate(()=>window.__YW_STORE_BUILD__),true);
    await page.evaluate(()=>{WarmthOS.nav('Store.html#topup',{});});
    const wallet=page.frameLocator('.wos-win.top[data-page=Store] iframe');
    await wallet.locator('#stview [data-s=limits]').first().waitFor();
    assert.equal(await wallet.locator('.st-tier,.st-pay,[data-kind=coins],[data-kind=bundle],[data-s=exchange]').count(),0);
    assert.doesNotMatch(await wallet.locator('#stview').innerText(),/充值中心|支付寶|微信支付|¥|兌換碼/);
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving'));
    console.log('✓ 打包後的主畫面開啟錢包時使用商店版設定');
  }
  const home=page.frames().find(f=>/\/os\/Home(\.dc)?\.html/.test(f.url()));
  await home.waitForSelector('a.app[href="Hop.html"]',{state:'attached',timeout:25000});
  const shelf=home.locator('.hl-land');
  const rot=async(w,h)=>{
    await page.setViewportSize({width:w,height:h});
    await home.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[w,h]);
  };
  const shot=async name=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/rotation-'+name+'.png',scale:'css'});};
  assert.equal(await shelf.isVisible(),false);
  for(const [w,h] of [[844,390],[568,320],[640,360]]){
    await rot(w,h);
    await shelf.waitFor();
    await shelf.locator('[data-shelf=games]').tap();
    await shelf.locator('[data-play=Tycoon]').waitFor();
    assert.equal(await shelf.locator('[data-play]').count(),6);
    const entries=shelf.locator('.hl-app:not([hidden])');
    assert.equal(await shelf.locator('.hl-app[data-id=hop]').count(),1);
    assert.equal(await shelf.locator('.hl-app[data-id=boardclub]').count(),0,'skip uninstalled games');
    assert.ok(await entries.evaluateAll(els=>els.every(el=>{
      const b=el.getBoundingClientRect();
      return b.width>=44 && b.height>=44 && b.left>=0 && b.right<=innerWidth;
    })));
    assert.equal(await home.locator('.ywhc:visible').count(),0);
    await shot('shelf-'+w);
    for (const [keyword,id] of [['阿瓦隆','EternalNight'],['炸彈貓','CatPanic'],['uno','CardClub'],['你畫我猜','Guess'],['狼人殺','Werewolf'],['大富翁','Tycoon']]){
      await shelf.locator('input').fill(keyword);
      assert.ok(await shelf.locator('[data-play='+id+']').isVisible(),keyword);
    }
    await shelf.locator('input').fill('跳一跳');
    assert.equal(await shelf.locator('[data-id=hop]').isVisible(),true);
    await shelf.locator('input').fill('');
    await shelf.locator('[data-origin]').tap();
    assert.equal(await shelf.isVisible(),false);
    assert.equal(await home.locator('[data-wos-root=Home]').evaluate(el=>el.inert),false);
    await home.locator('.hl-land-back').tap();
  }
  await rot(390,844);
  await shelf.waitFor({state:'hidden'});
  await home.locator('.hl-btn[aria-label*="App"]').tap();
  await home.locator('.hl-pane.on input').fill('UNO');
  await home.locator('.hl-pane [data-play=CardClub]').tap();
  await page.locator('.wos-win.top[data-page=CardClub] iframe').waitFor();
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving'));
  await rot(844,390);
  for(const [id,path] of [['Tycoon','Tycoon.html#board'],['Guess','DrawParty.html#guess'],['CatPanic','CatPanic.html'],
                         ['Werewolf','Werewolf.html'],['EternalNight','EternalNight.html']]){
    await shelf.locator('[data-play='+id+']').tap();
    await page.waitForFunction(path=>{
      const frame=document.querySelector('.wos-win.top iframe');
      return frame?.contentWindow?.location.href.endsWith('/os/'+path) && frame.contentDocument.readyState==='complete';
    },path);
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving'));
  }
  await shelf.locator('[data-id=hop]').tap();
  const child=page.frameLocator('.wos-win[data-page=Hop] iframe');
  await child.locator('#hop[data-renderer=flat]').waitFor({timeout:30000});
  const game=page.frames().find(f=>/\/os\/Hop\.html/.test(f.url()));
  await game.evaluate(()=>__hop.launch('casual'));
  await game.waitForFunction(()=>!__hop.G.match.frozen);
  const seed=await game.evaluate(()=>__hop.G.match.seed);
  for(const [w,h] of [[390,844],[568,320],[844,390],[820,1180],[320,568]]){
    await page.setViewportSize({width:w,height:h});
    await game.waitForFunction(([w,h])=>{
      const c=document.getElementById('hopc'),s=__hop.S;
      return s.W===w && s.H===h && Math.abs(c.width/c.height-w/h)<.01;
    },[w,h]);
    assert.equal(await game.evaluate(()=>__hop.G.match.seed),seed);
    const pad=game.locator('.hop-press');
    await pad.waitFor();
    assert.ok(await pad.evaluate(b=>{
      const p=b.getBoundingClientRect();
      return (p.bottom<=innerHeight && b.contains(document.elementFromPoint(p.left+30,p.top+20)));
    }));
    await shot('hop-'+w);
  }
  // Chromium can emulate nonzero CSS env() values. Test the real app inside
  // its window, so a second Back button drawn by the shell also blocks a tap.
  if(process.env.CHECK_WEBKIT!=='1'){
    const session=await page.context().newCDPSession(page);
    const homeAgain=()=>page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
    await page.evaluate(()=>WarmthOS.home());await homeAgain();
    for(const [id,controls] of [
      ['Play',['.headrow [data-act=back]']],
      ['Tycoon',['#tabMono','#btnSound']],
      ['Werewolf',['.ww-top [data-a=exit]','.ww-top [data-a=sound]']],
      ['EternalNight',['.en-top [data-a=exit]','.en-top [data-a=settings]']],
      ['Connect',['.cn-top [data-a=back]']]
    ]){
      await page.evaluate(id=>WarmthOS.nav(id+'.html'+(id==='Tycoon'?'#board':''),{}),id);
      const frame='.wos-win.top.ready[data-page="'+id+'"] iframe';
      await page.locator(frame).waitFor();
      const app=page.frameLocator(frame);
      for(const [width,height,top,side,bottom] of [[874,402,0,62,21],[402,874,62,0,34]]){
        await session.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,right:side,bottom,left:side}});
        await page.setViewportSize({width,height});
        await page.waitForFunction(([selector,w,h])=>{
          const child=document.querySelector(selector)?.contentWindow;
          return child && innerWidth===w && innerHeight===h &&
            (child.innerWidth>child.innerHeight)===(w>h);
        },[frame,width,height]);
        for(const selector of controls){
          const button=app.locator(selector);
          await button.tap({trial:true});
          const b=await button.boundingBox();
          assert.ok(b && b.x>=side-1 && b.y>=top-1 && b.x+b.width<=width-side+1 && b.y+b.height<=height-bottom+1,
            id+' '+selector+' outside the usable area at '+width+'×'+height+' '+JSON.stringify(b));
          if(id==='Tycoon'||id==='Connect') assert.ok(b.width>=44&&b.height>=44);
        }
      }
      if(id==='Connect') {
        assert.equal(await page.locator('.wos-win.top .wos-crumb:visible').count(),0);
        await app.locator(controls[0]).tap();
      }else await page.evaluate(()=>WarmthOS.home());
      await homeAgain();
    }
    console.log('✓ 狀態列與橫向鏡頭不遮住工具列，萬物互聯只有一個返回鍵');
  }
  assert.deepEqual(errors,[]);
  console.log('✓ 外殼橫向列表遵守安裝狀態，能搜尋及返回原桌面，遊戲跨手機與平板旋轉不變形');
}finally{await browser.close();srv.close()}
