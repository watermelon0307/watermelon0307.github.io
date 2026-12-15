import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import {deskDefaults,buttonIndex} from './concierge.mjs';
import {angelThemes} from './panels.mjs';
import {html} from './build.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const executablePath=process.env.CHROMIUM_PATH||(!existsSync(chromium.executablePath())&&existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
const browser=await chromium.launch({executablePath});
const page=await browser.newPage({viewport:{width:390,height:844},locale:'zh-TW',serviceWorkers:'block'});
const origin='https://warmth.test',gateway='https://gate.test',issues=[];
page.setDefaultTimeout(5500);
page.on('pageerror',e=>issues.push(e.message));
const shot=async name=>{if(process.env.QQ_SHOTS)await page.screenshot({path:process.env.QQ_SHOTS+'/'+name+'.png',fullPage:true})};
const fitted=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
let account={},desk=deskDefaults();
try{
  await page.addInitScript(()=>{window.__wc={base:location.origin+'/relay'}});
  await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.origin===gateway){
      if(u.pathname==='/')return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
      if(u.pathname==='/admin/api'){
        const data=route.request().postDataJSON();
        if(data?.app)account={app:data.app,role:data.role,callback:'https://gate.test/qq/example',link:{enabled:false}};
        if(typeof data?.background==='boolean')account.link={enabled:data.background,online:data.background,lastAck:Date.now()};
        if(data?.deskTag){
          assert.equal(data.deskTag,'0123456789');
          if(data.desk){assert.deepEqual(data.original,desk);desk=data.desk}
          return route.fulfill({json:{desk,labels:buttonIndex,themes:angelThemes}});
        }
        if(data?.groupMode){account.cards=data.cards;account.groupMode=data.groupMode;account.welcome=data.welcome}
        if(data?.topicTag)account.groupsSeen[0].topics=data.topics;
        if(account.app){
          account.chat=true;
          account.groupsSeen??=[{tag:'0123456789',received:Date.now(),topics:false}];
        }
        return route.fulfill({json:account});
      }
      return route.abort();
    }
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/relay')return route.fulfill({json:{ok:true}});
    const path=fileURLToPath(new URL('../..'+u.pathname,import.meta.url));
    return existsSync(path)?route.fulfill({path,...(path.endsWith('.mjs')?{contentType:'text/javascript'}:{})}):route.fulfill({status:404});
  });
  await page.goto(origin+'/os/Connect.html#qq');
  await page.waitForSelector('[data-a=qq-mcp]');await fitted();await shot('native');
  await page.click('[data-a=qq-mcp]');
  for(const [key,value] of Object.entries({transport:'http',name:'QQ Bot',url:'https://warmth-qq-gateway.yami0307.chatgpt.site/api/qq/mcp',ms:'60',dom:'chat',via:'relay',authType:'bearer'}))
    assert.equal(await page.inputValue('#cnsf [name="'+key+'"]'),value,key);
  for(const key of ['memSrc','memWrite'])assert.equal(await page.isChecked('[name="'+key+'"]'),false);
  await page.fill('[name=auth]','wrong-token');
  await page.click('[data-a=srv-save]');
  assert.equal(await page.inputValue('[name=auth]'),'');
  await page.goto(origin+'/qqbot/index.html');
  await page.waitForSelector('#buttons button');
  assert.equal(await page.locator('#buttons button').count(),24);
  await fitted();await shot('panel');
  await page.getByRole('button',{name:'簽到',exact:true}).click();
  await page.getByText('簽到成功！',{exact:false}).waitFor();
  await page.reload();
  await page.getByRole('button',{name:'簽到',exact:true}).click();
  await page.getByText('今天已簽到',{exact:false}).waitFor();
  await page.click('#browse');await page.fill('#query','记忆搜索');
  assert.equal(await page.locator('#results button').count(),1);
  await page.click('#results button');assert.equal(await page.inputValue('#line'),'/記憶搜索 ');
  await page.goto(gateway+'/');await page.waitForSelector('#app');
  await fitted();await shot('credentials');
  await page.fill('#app','123456789');await page.fill('#secret','dummy-secret');
  await page.selectOption('#role',{index:1});await page.click('form button');
  await page.waitForSelector('#callback');assert.equal(await page.inputValue('#secret'),'');
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('dummy-secret')),false);
  await page.getByRole('button',{name:'啟用雲端連線'}).click();
  await page.getByRole('button',{name:'暫停雲端連線'}).waitFor();
  assert.ok((await page.innerText('#linkState')).includes('QQ 已登入'));
  assert.match(await page.innerText('#chatService'),/共用每日 100 次/);
  assert.ok((await page.innerText('#lastAck')).includes('上次心跳確認'));
  await page.setViewportSize({width:320,height:640});await fitted();await shot('cloud-qq');
  assert.match(await page.innerText('#groupPanel'),/免@測試/);
  assert.match(await page.innerText('#topics'),/尚未確認收到未 @ 訊息/);
  await page.click('#groupPanel summary');
  assert.match(await page.innerText('#groupPanel'),/获取群内全部消息/);
  await fitted();
  account.groupsSeen[0].plain=Date.now();
  await page.click('#check');
  await page.getByText('上次收到未 @ 訊息',{exact:false}).waitFor();
  await fitted();
  assert.equal(await page.isChecked('#welcome'),false);
  assert.ok(await page.isChecked('#cards'));
  await page.click('#deskEditor summary');await page.click('#loadDesk');
  await page.waitForSelector('#deskHost');
  assert.equal(await page.inputValue('#deskHost'),'Angel');
  await page.fill('#deskHost','星澄');await page.selectOption('#deskTheme','stars');
  await page.check('#deskEnabled');await fitted();
  page.once('dialog',d=>d.accept());await page.click('#saveDesk');
  await page.getByText('已儲存到群組 0123456789').waitFor();
  assert.equal(desk.host,'星澄');assert.equal(desk.theme,'stars');assert.equal(desk.enabled,true);
  await page.setViewportSize({width:390,height:844});await fitted();await shot('reception');
  await page.uncheck('#cards');
  await page.check('#welcome');
  await page.selectOption('#groupMode','mentions');
  await page.click('#saveGroup');
  await page.waitForFunction(()=>!document.querySelector('#saveGroup').disabled);
  await page.getByRole('button',{name:'啟用主動開話題'}).click();
  await page.getByRole('button',{name:'停止主動開話題'}).waitFor();
  await page.reload();
  await page.waitForSelector('#groupMode');
  assert.equal(await page.inputValue('#groupMode'),'mentions');
  assert.equal(await page.isChecked('#cards'),false);
  assert.ok(await page.isChecked('#welcome'));
  await page.getByRole('button',{name:'停止主動開話題'}).click();
  await page.getByRole('button',{name:'啟用主動開話題'}).waitFor();
  await page.getByRole('button',{name:'暫停雲端連線'}).click();
  await page.getByRole('button',{name:'啟用雲端連線'}).waitFor();
  await page.click('#methods summary');
  await page.waitForSelector('#online');
  await fitted();
  await page.goto(origin+'/qqbot/setup.html');await fitted();
  assert.deepEqual(issues,[]);
  console.log('Mobile QQ panel and management OK');
}finally{await browser.close()}
