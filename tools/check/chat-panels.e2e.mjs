import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const hits=new Map();
let holding,release;
const {base,browser,context,page,srv}=await localBrowser(undefined,[],{
  async serve(req,res) {
    const name=new URL(req.url,'http://localhost').pathname.split('/').pop();
    if (!['chat-tools-ui.js','chat-tools.css','chat-hud-ui.js','chat-hud.css'].includes(name)) return false;
    const count=(hits.get(name)||0)+1;
    hits.set(name,count);
    if(count===1&&(name==='chat-tools.css'||name==='chat-hud-ui.js')) {
      res.writeHead(503,{'cache-control':'no-store'}).end();
      return true;
    }
    if(name===holding)await new Promise(r=>{release=r;});
    return false;
  }
});
async function waitForRequest() {
  const until=Date.now()+10000;
  while(!release) {
    if(Date.now()>until)throw Error('not requested '+holding);
    await new Promise(r=>setTimeout(r,10));
  }
  release();release=null;holding=null;
}
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db &&
    window.WarmthExtras?.local);

  assert.equal(hits.size,0,'no panel requests on the home path');
  await page.evaluate(()=>WarmthChatHUD.configure({enabled:false}));
  assert.equal(hits.size,0,'an invisible paint must not load the view');
  assert.equal(await page.evaluate(()=>WarmthToolbox.open()),false,'stylesheet failure');
  assert.equal(await page.locator('#yw-toolbox').count(),0,'unstyled view mounted');
  holding='chat-tools.css';
  await page.evaluate(()=>{
    window.attempt=WarmthToolbox.open();
    WarmthToolbox.close();
  });
  await waitForRequest();
  assert.equal(await page.evaluate(()=>attempt),false,'close while loading');
  assert.equal(await page.locator('#yw-toolbox').count(),0);
  await page.evaluate(()=>Promise.all([WarmthToolbox.open(),WarmthToolbox.open(),WarmthToolbox.open('focus')]));
  await page.locator('#yw-toolbox[open] .tx-clock').waitFor();
  const clock=page.locator('.tx-clock');
  await page.locator('#yw-toolbox').getByText('開始計時',{exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.tx-clock').innerText==='14:59');
  await page.locator('#yw-toolbox').getByText('立即結束',{exact:true}).click();
  assert.equal(await clock.innerText(),'尚未開始');
  assert.equal(await page.locator('#yw-toolbox').count(),1);
  assert.equal(hits.get('chat-tools-ui.js'),1);
  assert.equal(hits.get('chat-tools.css'),2);
  assert.equal(hits.has('chat-hud-ui.js')||hits.has('chat-hud.css'),false);
  await page.evaluate(()=>WarmthToolbox.close());
  assert.equal(await page.evaluate(()=>WarmthChatHUD.settings()),false,'script failure');
  assert.equal(await page.locator('#yw-hud-settings').count(),0);
  holding='chat-hud-ui.js';
  await page.evaluate(()=>{
    window.attempt=Promise.all([WarmthChatHUD.settings(),WarmthChatHUD.settings()]);
    WarmthChatHUDView.close();
  });
  await waitForRequest();
  await page.evaluate(()=>attempt);
  assert.equal(await page.locator('#yw-hud-settings').count(),0);
  await page.evaluate(()=>WarmthChatHUD.settings());
  await page.locator('#yw-hud-settings[open]').waitFor();
  assert.equal(hits.get('chat-hud-ui.js'),2);
  assert.equal(hits.get('chat-hud.css'),1);
  await page.evaluate(()=>WarmthChatHUDView.close());
  assert.equal(await page.evaluate(()=>['chat-tools','chat-hud'].every(n=>{
    const styles=document.querySelectorAll('link[href$="/'+n+'.css"]');
    return styles.length===1&&styles[0].sheet;
  })),true);
  const hud=page.locator('#yw-hud'), grip=hud.locator('.yh-grab');
  await page.evaluate(async()=>{
    const H=WarmthChatHUD;
    H.configure({enabled:true,compact:false,boundChatId:'fixture',maxLines:20});
    window.turn=H.begin({id:'fixture',title:'測試',type:'direct',generation:'check',members:['actor']});
    H.show();
    const write=(id,content,update=false)=>YWVecMemApp.bus.publish({
      type:update?'message_update':'message',conversationId:'fixture',
      message:{id:'id'+id,conversationId:'fixture',sender:'actor',kind:'text',createdAt:Date.now(),content}
    });
    for(let k=0;k<20;k++)write(k,'第'+k+'則 '+('段落'.repeat(12)));
    const list=document.querySelector('#yw-hud .yh-lines');
    const wait=async check=>{
      const end=performance.now()+4500;
      while(!check()){
        if(performance.now()>end)throw Error('line updates timed out');
        await new Promise(done=>setTimeout(done,20));
      }
    };
    await wait(()=>list.children.length===20);
    const anchor=list.children[7], tail=list.lastElementChild;
    list.scrollTop=anchor.offsetTop-list.offsetTop+2;
    const y=anchor.getBoundingClientRect().top;
    if(list.scrollTop<=0)throw Error('scroll setup');
    write(19,'只更新末行',true);
    await wait(()=>list.textContent.includes('只更新末行'));
    write(1,'第一段變長'.repeat(18),true);
    await wait(()=>list.textContent.includes('第一段變長'));
    if(tail!==list.lastElementChild||!anchor.isConnected||Math.abs(anchor.getBoundingClientRect().top-y)>2)
      throw Error('existing rows or reading position lost');
  });
  const r=await grip.boundingBox(),x=r.x+8,y=r.y+9;
  const prefs=()=>page.evaluate(()=>{const {x,y}=WarmthChatHUD.status().prefs;return [x,y];});
  const original=await prefs();
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(73,456,{steps:8});
  await page.waitForFunction(()=>document.querySelector('#yw-hud').style.transform.includes('translate3d'));
  assert.deepEqual(await prefs(),original,'no preference writes during drag');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  assert.deepEqual(await prefs(),original,'escape restores position');
  assert.equal(await hud.evaluate(el=>el.style.transform),'');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(1,501,{steps:6});
  await page.mouse.up();
  const [left,top]=await prefs();
  assert.ok(left>=8&&left<=18&&top>370,'drag clamps at the near edge');
  await grip.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal((await prefs())[0],left+12);
  await page.evaluate(()=>{turn.update('completed');WarmthChatHUD.configure({enabled:false});});
  await hud.waitFor({state:'hidden'});
  assert.equal((await hud.textContent()).trim(),'');
  assert.deepEqual(errors,[]);
  console.log('✓ No panel assets on cold home. Recover from 503s, close during load, one mount, focus shortcut, independent styles, timer, stable rows, drag/cancel, keyboard.',Object.fromEntries(hits));
} finally {
  release?.();
  await context.close();await browser.close();srv.close();
}
