// Real WARMTH Core, SQLite, desktop switching and widget edit sessions.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const width=+(process.env.WIDGET_WIDTH||390),kit=process.env.CHECK_WEBKIT==='1';
const {browser,page,base,srv}=await localBrowser({width,height:width<350?650:890});
const errors=[];
const ready=async()=>{
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible&&window.YWVecMemApp,null,{timeout:42000});
};
const home=async()=>{
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
};
const frame=async(name)=>{
  const el=await page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe').elementHandle({timeout:18000});
  return el.contentFrame();
};
const host=(path,cmd)=>page.evaluate(async([path,cmd])=>{
  const response=await window.fetch('/api/core/'+path,cmd?{method:'POST',body:JSON.stringify(cmd),headers:{'content-type':'application/json'}}:{});
  return [response.status,await response.json()];
},[path,cmd]);
const capture=async name=>{
  if(!process.env.WIDGET_SHOTS)return;
  await mkdir(process.env.WIDGET_SHOTS,{recursive:true});
  await page.screenshot({path:process.env.WIDGET_SHOTS+'/'+name+'-'+width+'-'+(kit?'wk':'chromium')+'.png',scale:'css'});
};
let view;
const click=async(action,k='')=>view.locator('[data-do="'+action+'"]'+(k?'[data-kind="'+k+'"]':'')).first().click();
const quiet=()=>view.waitForFunction(()=>document.querySelector('#panel[aria-busy=false]')&&document.querySelector('#grid article'));
const fits=async()=>{
  const sizes=await view.evaluate(()=>{
    const cards=Array.from(document.querySelectorAll('article')).map(el=>el.getBoundingClientRect());
    return {
      clipped:document.querySelector('main').scrollWidth>innerWidth+1,
      small:Array.from(document.querySelectorAll('button')).filter(b=>b.getClientRects().length).filter(b=>{
        const r=b.getBoundingClientRect();return r.height<43||r.width<43;
      }).map(b=>b.dataset.do||b.id),
      overlap:cards.some((a,i)=>cards.slice(i+1).some(b=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
    };
  });
  assert.deepEqual(sizes,{clipped:false,small:[],overlap:false});
};
const api='widgets?preview=1';
const name='夜讀 <b>保密</b>',secret='PRIVATE_TEXT_DO_NOT_SHOW',filename='演出記錄';
const inspect=async()=>{const [code,data]=await host(api);assert.equal(code,200);return data;};
const allowed=async k=>{await click('allow',k);await click('grant',k);await quiet();};
const sequence=()=>view.locator('article').evaluateAll(list=>list.map(el=>el.dataset.id));
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.addInitScript(()=>{
    if(top!==self)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'off',
      yowen_session:JSON.stringify({id:'widget_test',login:'widgets',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await ready();
  await page.evaluate(async([name,secret])=>{
    const db=YWVecMemApp.db,t=Date.now();
    db.run('INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)','wdg',name,secret,t+3600000,'me',t);
    await __yuwenLocal.flush();
  },[name,secret]);
  const d0=await inspect();
  assert.deepEqual(d0.data,{});
  assert.equal(d0.active,'d1');
  assert.equal((await host('widgets?desk=other'))[0],409);
  const display={op:'display',source:'tasks',enable:true,before:false,confirm:false,desk:'d1',revision:0};
  assert.equal((await host('widgets',display))[0],409);
  const [created,doc]=await host('files',{op:'create',id:'widget-file-test',kind:'text',title:filename,text:secret});
  assert.equal(created,200,JSON.stringify(doc));
  await page.evaluate(()=>WarmthOS.nav('Workspace.html'));
  const workspace=await frame('Workspace');
  await workspace.locator('#ws-widgets').click();
  view=await frame('Widgets');await quiet();
  assert.deepEqual(await sequence(),['clock','month','agenda','tasks']);
  await fits();await capture('widgets');
  // A background update scrubs previews but must not dismiss a prompt.
  await click('allow','tasks');
  await view.evaluate(()=>dispatchEvent(new StorageEvent('storage',{key:'warmth.local.widget-view.test'})));
  await view.waitForFunction(()=>!document.querySelector('article'));
  assert.ok(await view.locator('dialog').isVisible());
  await click('close');await quiet();assert.deepEqual((await inspect()).data,{});
  for(const [code,label] of [['ja','デスクトップのウィジェット'],['ko','데스크톱 위젯'],['en','Desktop widgets'],['zh-Hans','桌面小组件'],['zh-Hant','桌面小組件']]){
    await view.evaluate(code=>WarmthI18n.setLang(code),code);
    assert.equal(await view.locator('h1').innerText(),label);
    await fits();
  }
  await allowed('tasks');
  await view.getByText(name,{exact:true}).waitFor();
  assert.equal(await view.locator('li b').count(),0);
  assert.ok(!JSON.stringify(await inspect()).includes(secret));
  await allowed('agenda');
  assert.ok(!JSON.stringify((await inspect()).data.agenda).includes(name));
  await view.locator('#lock').click();await click('deny','tasks');await quiet();
  assert.equal((await inspect()).allowed.tasks,false);
  assert.ok(!(await view.locator('body').textContent()).includes(name));
  console.log('✓ Preview opt-in, separate calendar and task grants, note omission, revoke and output escaping');
  await click('edit');
  await fits();await capture('layout');
  await view.locator('[data-drag=month]').press('ArrowLeft');
  assert.deepEqual((await sequence()).slice(0,2),['month','clock']);
  await view.locator('[data-drag=clock]').scrollIntoViewIfNeeded();
  const handle=await view.locator('[data-drag=clock]').boundingBox(),first=await view.locator('[data-id=month]').boundingBox();
  await page.mouse.move(handle.x+15,handle.y+15);await page.mouse.down();
  await page.mouse.move(first.x+first.width/2,first.y+45,{steps:4});await page.mouse.up();
  assert.deepEqual((await sequence()).slice(0,2),['clock','month']);
  await click('after','clock');
  await view.locator('[data-size-of=clock]').selectOption('l');
  await click('add','files');await click('add','stage');await click('add','table');await click('add','receipts');await click('add','money');
  await fits();
  await click('save');await quiet();
  const board=(await inspect()).board;
  assert.equal(board.items.length,9);assert.equal(board.items[1].size,'l');
  assert.equal(board.revision,1);
  await allowed('files');await view.getByText(filename,{exact:true}).waitFor();
  assert.ok(!JSON.stringify(await inspect()).includes(secret));
  await allowed('table');await allowed('stage');await allowed('receipts');
  assert.deepEqual((await inspect()).data.receipts,{last:null});
  await click('pin');await click('grant','shortcut');await quiet();
  assert.equal((await inspect()).shortcut,true);
  console.log('✓ Reordering, keyboard and pointer controls, 9 widgets, file names only, local shortcut');
  await view.locator('#desk').selectOption('d2');await quiet();
  await view.waitForFunction(()=>document.querySelector('#desk').value==='d2');
  assert.equal(await view.locator('article').count(),4);
  assert.ok(!(await view.locator('body').textContent()).includes(filename));
  await click('edit');await click('remove','tasks');await click('save');await quiet();
  assert.equal((await host('widgets?desk=d2&preview=1'))[1].board.items.length,3);
  assert.deepEqual((await inspect()).board,board);
  await click('current');await quiet();
  await allowed('tasks');
  if(width>=820){
    const changeDesk=async id=>{
      await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
      await page.locator('.wos-win.top .wos-tile-button').click();
      const dialog=page.locator('dialog.wos-tile-dialog');
      await dialog.locator('summary').click();
      await dialog.locator('[data-desk='+id+']').click();
      await dialog.waitFor({state:'detached'});
      await page.waitForFunction(id=>WarmthOS.widgetContext()?.active===id,id);
      view=await frame('Widgets');
      await view.waitForFunction(id=>document.querySelector('#desk')?.value===id,id);
      await quiet();
    };
    assert.ok(await page.evaluate(()=>WarmthOS.canPlaceOnDesktop('Widgets')));
    await changeDesk('d2');
    assert.equal(await view.locator('article').count(),3);
    assert.ok(!(await view.locator('body').textContent()).includes(filename));
    assert.deepEqual((await host('widgets?preview=1&desk=d1'))[1].data,{});
    assert.equal((await inspect()).shortcut,false);
    await changeDesk('d1');
    await view.getByText(name,{exact:true}).waitFor();
    console.log('✓ Shell virtual desktops switch the visible layout and shortcut, hiding other previews');
  }
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await frame('Settings');
  await view.waitForFunction(()=>!document.querySelector('article'));
  assert.ok(!(await view.locator('body').textContent()).includes(name));
  await page.evaluate(()=>WarmthOS.back());
  view=await frame('Widgets');await view.getByText(name,{exact:true}).waitFor();
  await click('edit');await click('remove','month');
  const other={op:'layout',desk:'d1',revision:1,items:board.items.slice(0,-1)};
  assert.equal((await host('widgets',other))[0],200);
  await click('save');
  await view.locator('aside.error').waitFor();
  assert.equal(await view.locator('[data-id=month]').count(),0);
  assert.deepEqual((await inspect()).board.items,other.items);
  await click('cancel');await click('discard');await quiet();
  await view.locator('[data-id=month]').waitFor({state:'attached'});
  assert.deepEqual(await sequence(),other.items.map(x=>x.kind));
  assert.ok(!JSON.stringify(await page.evaluate(()=>YWVecMemApp.db.getSetting('core.widgets.v1'))).includes(name));
  await page.evaluate(()=>__yuwenLocal.flush());
  await home();
  const h=await frame('Home');
  await h.locator('.hl-widgets').waitFor();
  await h.locator('.hl-widgets').click();await frame('Widgets');
  await ready();
  assert.deepEqual((await inspect()).board.items,other.items);
  const f=await frame('Home');await f.locator('.hl-widgets').click();view=await frame('Widgets');await quiet();
  await view.getByText(name,{exact:true}).waitFor();
  await page.evaluate(()=>{const k=Object.keys(localStorage).find(x=>x.includes('warmth.local.widget-view.')&&x.endsWith('.tasks'));localStorage.removeItem(k);});
  await view.waitForFunction(text=>!document.body.innerText.includes(text),name);
  await page.waitForTimeout(180);
  assert.equal((await inspect()).allowed.tasks,false);
  await click('pin');await quiet();
  await home();await f.locator('.hl-widgets').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('✓ Per-desktop restore, permission invalidation, hidden-page clearing and edit conflicts',width,kit?'WebKit':'Chromium');
} catch(e){
  console.error(await page.evaluate(()=>[WarmthOS?.current,WarmthOS?.depth]).catch(()=>null),errors);
  console.error(await view?.evaluate(()=>[document.body.innerText.slice(0,360),document.querySelector('aside')?.textContent,document.querySelector('#alert')?.textContent]).catch(()=>null));
  await capture('failure-widget');throw e;
} finally {await browser.close();srv.close();}
