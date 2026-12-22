// Loopback only, in Chromium or mobile WebKit. No real account, public post or payment.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
const shot=async name=>{if(process.env.GAME_SHOTS)await page.screenshot({path:process.env.GAME_SHOTS+'/'+name+'.png'})};
const go=name=>page.goto(base+'/os/'+name+'.html');
const openGame=async(id,path=id+'.html')=>{
  await go('Play');
  await page.click('.quick [data-id="'+id+'"]');
  await page.waitForURL(base+'/os/'+path);
};
// 在續玩前決定這局由玩家先抽。手牌與牌堆仍用引擎原本發的牌。
async function firstDraw(app,key,cls){
  await page.evaluate(key=>{
    const live=JSON.parse(localStorage.getItem(key));
    live.s.turn=0; live.s.phase='play'; live.turnFor=null;
    localStorage.setItem(key,JSON.stringify(live));
  },key);
  await page.click('[data-a=resume]');
  await page.waitForSelector('.'+cls+'-hand.spread');
  const deck=page.locator('.'+cls+'-deck');
  const before=await page.evaluate(app=>window[app].state().run.s.draw.length,app);
  await deck.click();
  await page.waitForFunction(([app,before])=>window[app].state().run.s.draw.length<before,[app,before]);
}
async function checkDeck(cls,width) {
  const hit=await page.locator('.'+cls+'-deck').evaluate(n=>{
    const b=n.getBoundingClientRect();
    return document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest('[data-a]')===n;
  });
  assert.ok(hit,cls+' draw deck at '+width);
}
await page.emulateMedia({reducedMotion:'reduce'});
try {
  await openGame('CardClub');
  await page.click('[data-a=quick]');
  await page.click('[data-a=spread]');
  await page.waitForSelector('.cc-hand.spread .hc');
  const cards=page.locator('.cc-hand .hc');
  await cards.first().focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  assert.equal(await cards.nth(1).getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[820,1180],[1180,820]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(250);
    assert.ok(await cards.evaluateAll(nodes=>nodes.every(n=>n.offsetWidth>=44 && n.getBoundingClientRect().right<=innerWidth)));
    await checkDeck('cc',width);await shot('hand-'+width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await page.click('[data-a=leave]');
  await page.click('[data-a=go]');
  await page.waitForSelector('[data-a=resume]');
  const saved=()=>page.evaluate(()=>localStorage.getItem('warmth.cardclub.live'));
  const before=await saved();
  assert.ok(before);
  await page.click('[data-a=mode][data-v=watch]');
  await page.click('[data-a=start]');
  await page.waitForSelector('.cc-watchl');
  await page.waitForTimeout(500);
  await page.click('[data-a=leave]');
  await page.click('[data-a=go]');
  assert.equal(await saved(),before);
  await firstDraw('CardClub','warmth.cardclub.live','cc');
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  assert.equal(await page.evaluate(()=>CardClub.state().run.paused),true);
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  assert.equal(await page.evaluate(()=>CardClub.state().run.paused),false);
  console.log('✓ 卡牌攤開、鍵盤選牌、觀戰及續玩');

  await openGame('CatPanic');
  await page.click('[data-a=quick]');
  await page.click('[data-a=spread]');
  await page.waitForSelector('.cp-hand.spread .hc');
  const cats=page.locator('.cp-hand .hc');
  await cats.first().focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  assert.equal(await cats.nth(1).getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  assert.ok(await page.evaluate(()=>CatPanic.state().run.paused));
  for(const [width,height] of [[320,568],[390,844],[568,320],[844,390],[820,1180],[1180,820]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(200);
    assert.ok(await cats.evaluateAll(nodes=>nodes.every(n=>n.offsetWidth>=44 && n.getBoundingClientRect().right<=innerWidth)));
    await checkDeck('cp',width);await shot('cats-'+width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  assert.ok(await page.evaluate(()=>!CatPanic.state().run.paused));
  await page.click('[data-a=leave]');
  await page.click('[data-a=save]');
  const savedCats=()=>page.evaluate(()=>localStorage.getItem('warmth.catpanic.live'));
  const prev=await savedCats();
  assert.ok(prev);
  await page.click('[data-a=mode][data-v=watch]');
  await page.click('[data-a=start]');
  await page.waitForSelector('.cp-table.spec');
  await page.click('[data-a=leave]');
  assert.equal(await savedCats(),prev);
  await firstDraw('CatPanic','warmth.catpanic.live','cp');
  console.log('✓ 失控貓咪攤牌、暫停、觀戰和續玩');

  await openGame('Guess','DrawParty.html#guess');
  await page.waitForSelector('.dp-startbar [data-a=start]');
  assert.match(await page.locator('body').innerText(),/你畫我猜/);
  await go('DrawParty');
  await page.waitForSelector('.dp-big');
  await page.evaluate(()=>{
    const seats=['玩家','小熊','小兔'].map((name,i)=>({name,me:i===0,id:String(i)}));
    window.driver=DP.guessLocal({cfg:{mode:'guess'},seats});
    DP.show('guess',{drv:driver});
  });
  await page.locator('[data-a=choose]').first().click();
  await page.waitForSelector('.dpc-cv');
  for(const [width,height,min] of [[320,568,230],[390,844,350],[820,1180,750],[1180,820,600],[390,844,350]]) {
    await page.setViewportSize({width,height});
    // 平板轉回手機時，舊畫布也符合最小寬度。等外框和畫布都完成重排，
    // 避免 WebKit 還在縮小時，拿到跑出螢幕的下筆座標。
    await page.waitForFunction(([w,h,min])=>{
      if(innerWidth!==w || innerHeight!==h) return false;
      const stage=document.querySelector('.dpc-stage'), cv=stage?.querySelector('.dpc-cv');
      if(!cv || stage.clientWidth<min || cv.clientWidth!==stage.clientWidth ||
          cv.clientHeight!==stage.clientHeight) return false;
      const b=cv.getBoundingClientRect();
      return b.left>=0 && b.top>=0 && b.right<=w+1 && b.bottom<=h+1 &&
        document.elementFromPoint(b.left+90,b.top+90)===cv;
    },[width,height,min]);
    assert.ok(await page.locator('.dpc-bar').evaluate(el=>el.clientHeight>=44));
    if(width===320){
      await page.click('.dp-drawer-chat');
      await page.waitForSelector('[data-k=msg]');
      await page.click('.dp-drawer-chat');
      await page.waitForSelector('[data-k=msg]',{state:'hidden'});
    }
  }
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  assert.ok(await page.evaluate(()=>driver.view().paused));
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  assert.ok(await page.evaluate(()=>!driver.view().paused));
  const canvas=page.locator('.dpc-cv'), box=await canvas.boundingBox();
  const pen={pointerId:77,pointerType:'pen',clientX:box.x+50,clientY:box.y+50,button:0};
  await canvas.dispatchEvent('pointerdown',pen);
  await canvas.dispatchEvent('pointermove',{...pen,clientX:box.x+120});
  await canvas.dispatchEvent('pointercancel',pen);
  assert.equal(await page.evaluate(()=>driver.drawing().ops.length),0);
  await page.mouse.move(box.x+90,box.y+90);
  await page.mouse.down();
  await page.mouse.move(box.x+160,box.y+120,{steps:8});
  await page.mouse.up();
  assert.equal(await page.evaluate(()=>driver.drawing().ops.length),1);
  await page.locator('[data-act=undo]').click();
  assert.equal(await page.evaluate(()=>driver.drawing().ops.length),0);
  await page.locator('[data-act=redo]').click();
  assert.equal(await page.evaluate(()=>driver.drawing().ops.length),1);
  await page.keyboard.press('=');
  await page.waitForSelector('.dpc-zoom-reset');
  await shot('draw');
  await page.click('.dpc-zoom-reset');
  assert.equal(await page.locator('.dpc-zoom-reset').isVisible(),false);
  const input=page.locator('[data-k=msg]');
  await input.fill('保留草稿');
  await input.dispatchEvent('compositionstart');
  await input.press('Enter');
  assert.equal(await input.inputValue(),'保留草稿');
  await input.dispatchEvent('compositionend');
  await page.evaluate(()=>{driver.say=()=>new Promise(res=>{window.done=res})});
  await input.press('Enter');
  await page.evaluate(()=>window.done(null));
  assert.equal(await input.inputValue(),'保留草稿');
  await input.press('Enter');
  await input.fill('下一句');
  await page.evaluate(()=>window.done(null));
  assert.equal(await input.inputValue(),'下一句');
  console.log('✓ 畫布還原、輸入法、斷線保留草稿');

  await page.addInitScript(()=>{
    if (!location.pathname.endsWith('Forum.dc.html')) return;
    window.sent=[];
    window.fetch=async(url,opts)=>{
      if(!url.includes('/llm/forum/'))throw Error('unexpected URL');
      const path=new URL(url).pathname.split('/').pop();
      if(opts.method==='POST')sent.push({path,key:opts.headers['x-warmth-forum-guest'],body:JSON.parse(opts.body)});
      const post={id:1,kind:'player',board:'daily',author_name:'訪客',status:'visible',created_at:new Date().toISOString(),title:'大家好',body:'測試',comments:0,likes:0};
      const data=path==='list'?{list:sent.length?[post]:[]}:opts.method==='GET'?{post,comments:[]}:{id:1,status:'visible'};
      return Response.json(data);
    };
  });
  await go('Forum.dc');
  await page.click('[aria-label="發布新貼文"]');
  await page.fill('#atctitle','大家好');
  await page.waitForFunction(()=>document.querySelector('#atctitle').value==='大家好');
  await shot('forum');
  await page.getByText(/^發布到「/).last().click();
  await page.waitForFunction(()=>sent.length===1);
  await page.getByText('大家好',{exact:true}).first().click();
  await page.fill('#atcin','收到');
  await page.click('[aria-label="送出留言"]');
  await page.waitForFunction(()=>sent.length===2);
  const sent=await page.evaluate(()=>window.sent);
  assert.deepEqual(sent.map(x=>x.path),['post','comment']);
  assert.match(sent[0].key,/^[a-f0-9]{64}$/);
  assert.equal(sent[1].key,sent[0].key);
  await page.reload();
  const key=await page.evaluate(async()=>{
    await WarmthForum.comment({post:1,body:'再見'});
    return sent[0].key;
  });
  assert.equal(key,sent[0].key);
  console.log('✓ 訪客發文及留言');

  await page.addInitScript(()=>{
    if(!location.pathname.endsWith('Store.html'))return;
    window.orders=[]; window.bought=false;
    window.YWOfficial={base:'local',signedIn:true,statusMessage:()=>'',plans:async()=>null,status:async()=>({ready:true}),
      quota:async()=>({items:[],tier:'free'}),wallet:async()=>({coins:0,tx:[]}),
      orders:async()=>({orders,items:bought?[{sku:'bundle-starter'}]:[],coins:0}),
      order:async(kind,sku)=>{const order={code:'local',kind,sku,status:'pending',title:'新手禮包',amount:12};orders.push(order);return {order}}};
  });
  await go('Store');
  await page.click('[data-t=topup]');
  await page.click('.st-starter [data-s=buy]');
  await page.evaluate(()=>{const b=document.querySelector('#stpaybtn'); b.click();b.click()});
  await page.waitForFunction(()=>window.orders.length);
  assert.equal(await page.evaluate(()=>orders.length),1);
  await page.waitForSelector('.st-starter [data-t=me]');
  assert.match(await page.locator('.st-starter').innerText(),/待付款/);
  await page.evaluate(()=>{orders[0].status='paid';bought=true;window.__st.S.watch.poll()});
  await page.waitForFunction(()=>document.querySelector('.st-starter')?.innerText.includes('已購買'));
  assert.equal(await page.locator('.st-starter [data-s=buy]').count(),0);
  console.log('✓ 禮包待付款、重複點擊和已購買狀態');

  await page.evaluate(()=>{
    window.sku=__st.DATA().items.find(it=>it.cat==='brush').sku;
    orders.push({code:'item1',kind:'item',sku,status:'review',title:'筆刷',amount_cny:6});
    __st.setTab('shop');__st.openItem(sku);
    window.dispatchEvent(new Event('wos:cover'));
    window.dispatchEvent(new Event('wos:uncover'));
  });
  await page.waitForSelector('[data-item-action][data-t=me]');
  assert.match(await page.innerText('[data-item-action]'),/確認中/);
  assert.equal(await page.locator('.st-sheet [data-s=buy]').count(),0);
  await page.evaluate(()=>{
    orders[1].status='cancelled';
    window.dispatchEvent(new Event('wos:cover'));
    window.dispatchEvent(new Event('wos:uncover'));
  });
  await page.waitForSelector('[data-item-action][data-s=buy]');
  await page.evaluate(()=>{
    orders[1].status='paid';
    window.dispatchEvent(new Event('wos:cover'));
    window.dispatchEvent(new Event('wos:uncover'));
  });
  await page.waitForSelector('[data-item-action]:disabled');
  assert.match(await page.innerText('[data-item-action]'),/已擁有/);
  console.log('✓ 永久商品預覽跟著核對、取消與已購買狀態更新');
  await openGame('Hop');
  await page.waitForFunction(()=>window.__hop?.G);
  await page.evaluate(()=>__hop.launch('casual'));
  await page.waitForFunction(()=>!__hop.G.match.frozen && __hop.G.match.me.st==='ready');
  const pointer=type=>page.locator('#hop').dispatchEvent(type,{pointerId:42,pointerType:'touch',clientY:320});
  await pointer('pointerdown');
  await page.waitForSelector('.hop-meter.on');
  assert.equal(await page.locator('.hop-meter em').evaluate(el=>el.hidden),false);
  await pointer('pointercancel');
  assert.equal(await page.evaluate(()=>__hop.G.match.me.st),'ready');
  await page.keyboard.down('Space');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('Space');
  assert.equal(await page.evaluate(()=>__hop.G.match.me.jumps.length),0);
  console.log('✓ 落點區間、觸控取消及失焦不跳');
  assert.deepEqual(errors,[]);
} catch(e) {
  console.log((await page.locator('body').innerText()).slice(0,360));
  await shot('failure');
  throw e;
} finally {
  await browser.close();srv.close();
}
