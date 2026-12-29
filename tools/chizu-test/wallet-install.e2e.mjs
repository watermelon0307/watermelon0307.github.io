import assert from 'node:assert/strict';
import {withBrowser,SIZES,overflow} from './browser.mjs';

await withBrowser(async({browser,url,goOffline})=>{
  const ctx=await browser.newContext({...SIZES.phone,timezoneId:'Asia/Taipei',locale:'zh-TW'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(155000);
  const home=url+'/chizu/money.html';
  // 離線啟動的驗收要等整頁模組載完。首頁可提早記帳另由 wallet-load 驗證。
  const ready=()=>p.locator('html[data-ready]').waitFor({state:'attached'});
  const reopen=async target=>{
    await ready();
    await p.goto('about:blank');
    await p.goto(target);
  };
  const packs=new Set();
  ctx.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(path.startsWith('/deploy/chizu/'))packs.add(path);
  });
  await p.goto(url+'/__chizu_host.html');
  await p.evaluate(()=>navigator.serviceWorker.register('/__chizu_host_sw.js').then(()=>navigator.serviceWorker.ready).then(()=>true));
  await p.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/__chizu_host_sw.js'));
  await p.addInitScript(()=>{
    window.offlineSteps=[];
    navigator.serviceWorker?.addEventListener('message',async event=>{
      if(event.data?.type!=='cz-offline-progress')return;
      // WebKit 會以檢查器腳本的網址解析 addInitScript 裡的相對路徑。
      const {offlineNote}=await import(location.origin+'/chizu/shell/state.mjs');
      window.offlineSteps.push(offlineNote.value);
    });
  });
  await p.goto(home+'?sw');
  await p.waitForSelector('.le-cheese .le-wallet');
  const draft=p.getByLabel('記一筆，用一句話',{exact:true});
  const started=await p.evaluate(()=>performance.timeOrigin);
  await draft.fill('未送出的午餐 85');
  assert.equal(await p.locator('html').getAttribute('data-solo'),'ledger');
  assert.match(await p.title(),/CHEESE MONEY/);
  assert.equal(await p.locator('.sh.is-solo').count(),1);
  const app=await p.evaluate(async()=>fetch(document.querySelector('[rel=manifest]').href).then(r=>r.json()));
  assert.equal(new URL(app.start_url,home).href,home+'#/ledger');
  assert.equal(new URL(app.share_target.action,home).href,home+'?receive=1');
  for(const ext of ['.cbook','.cproof']){
    assert.ok(app.share_target.params.files[0].accept.includes(ext));
    assert.ok(app.file_handlers.some(h=>Object.values(h.accept).flat().includes(ext)));
  }
  assert.deepEqual(await overflow(p),[]);
  await p.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/chizu/sw.js'));
  // 使用同步判斷式，避免瀏覽器把尚未求值的 Promise 當成離線就緒。
  await p.evaluate(async()=>{window.installState=(await import('/chizu/shell/state.mjs')).offline;});
  await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated'&&window.installState.value?.state==='ready');
  assert.equal(await p.evaluate(()=>performance.timeOrigin),started);
  assert.equal(await draft.inputValue(),'未送出的午餐 85');
  await draft.fill('');
  if(browser.browserType().name()==='chromium'){
    assert.ok(packs.has('/deploy/chizu/wallet.bin'));
    assert.ok(packs.has('/deploy/chizu/shell.bin'));
    assert.ok(packs.has('/deploy/chizu/app-icons.bin'));
    assert.ok(packs.has('/deploy/chizu/shared-js.bin'));
    assert.ok(packs.has('/deploy/chizu/wallet-fonts.bin'));
    const steps=await p.evaluate(()=>window.offlineSteps);
    assert.ok(steps.some(s=>/^準備離線資料中 · \d+%$/.test(s)),JSON.stringify(steps));
  }
  await p.locator('.le-bottom').getByRole('button',{name:'我的',exact:true}).click();
  await p.getByRole('button',{name:/獨立錢包.*可離線使用/}).click();
  await p.locator('.le-offline').getByText('可離線使用').waitFor();
  assert.deepEqual(await overflow(p),[]);
  // 模擬面板已開啟，瀏覽器這時才允許安裝。只在明確點擊後使用一次性提示。
  const panel=p.locator('.le-standalone');
  const install=panel.getByRole('button',{name:'安裝錢包',exact:true});
  const offer=()=>p.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true});
    event.prompt=async()=>{window.installAttempts=(window.installAttempts||0)+1;};
    event.userChoice=Promise.resolve({outcome:'dismissed'});
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.ok(await offer());
  await install.waitFor();
  assert.equal(await p.evaluate(()=>window.installAttempts||0),0);
  await install.click();
  await install.waitFor({state:'detached'});
  await panel.getByText(/加到主畫面/).waitFor();
  assert.ok(await offer());
  await install.waitFor();
  await p.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
  await install.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.installAttempts),1);
  await p.locator('.le-standalone').getByRole('button',{name:'關閉'}).click();
  await p.evaluate(async()=>{
    const [L,S]=await Promise.all(['modules/ledger/data','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    L.saveAcc(null,{title:'錢包共用',type:'cash',now:580});
    await S.flush();
  });
  await goOffline(ctx);
  await reopen(home+'#/ledger/accounts');
  await p.waitForSelector('.le-stack');
  assert.match(await p.locator('.le-stack').innerText(),/錢包共用/);
  await p.goto(home+'#/ledger');
  await p.locator('.le-wallet').waitFor();
  // 首頁和帳戶的預設字體在第一次離線啟動就可讀取。
  const fonts=await p.evaluate(async()=>{
    const urls=['fonts/ui/inter.woff2','fonts/noto/94.woff2','fonts/noto/123.woff2'];
    return Promise.all(urls.map(async url=>{
      const r=await fetch(url);
      return r.ok&&!!r.headers.get('x-chizu-hash')&&(await r.arrayBuffer()).byteLength>0;
    }));
  });
  assert.deepEqual(fonts,[true,true,true]);
  // 先前從未造訪卡面編輯器和工具箱。斷網後也能解碼取景提示、繁簡工具名稱與圖示。
  const art=await p.evaluate(async()=>{
    const {tools}=await import('/chizu/modules/ledger/tool-list.mjs');
    const {fold}=await import('/chizu/text/hans.mjs');
    const labels=tools.map(t=>[t.name,t.short,t.group,t.hint].join('')).join('');
    const glyphs=[...new Set(labels+fold(labels))].filter(c=>/[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/u.test(c)).join('');
    const faces=await Promise.all([
      document.fonts.load('600 16px "Noto Sans TC"','夜梟幀拖曳捏合門檻账单订阅结余银行账户储蓄卡交易金额币种待缴'+glyphs),
      document.fonts.load('600 16px "JetBrains Mono"','6288'),
      document.fonts.load('600 16px "JetBrains Mono"','₫'),
      document.fonts.load('600 16px "Inter"','₫')
    ]);
    const icon=new Image();
    icon.src='icons/money-192.png';
    await icon.decode();
    return [faces.every(group=>group.length>0&&group.every(f=>f.status==='loaded')),icon.naturalWidth,icon.naturalHeight];
  });
  assert.deepEqual(art,[true,192,192]);
  const send=async file=>{
    await ready();
    await p.evaluate(async file=>{
      const form=document.createElement('form');
      form.action='/chizu/money.html?receive=1';form.method='POST';form.enctype='multipart/form-data';
      const input=document.createElement('input');
      if(file){
        input.type='file';input.name='files';
        const bag=new DataTransfer();
        if(file==='book'){
          const {makeBookFile}=await import('/chizu/modules/ledger/book-package.mjs');
          const pass='離線測試共同帳本';
          bag.items.add(await makeBookFile({
            app:'chizu-ledger',v:1,book:{id:'lbook_trip26',title:'離線散步',currency:'TWD',members:[{name:'雨',id:'a'},{name:'雲',id:'b'}],owner:'a'},
            sender:'a',recipient:'b',role:'edit',list:[],gone:[]
          },'2026-12-26',{format:'sealed',pass,repeat:pass}));
        }else bag.items.add(new File(['名稱,日期,金額\n計程車,2026-12-25,-140'],'日常帳單.csv',{type:'text/csv'}));
        input.files=bag.files;
      }else{input.name='text';input.value='午餐120元';}
      form.append(input);document.body.append(form);form.submit();
    },file);
    await p.waitForSelector('.le-wallet-pickup',{timeout:30000});
    assert.equal(p.url(),home+'#/ledger');
    assert.deepEqual(await overflow(p),[]);
    assert.equal(await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense').length),0);
  };
  // 瀏覽器可能只回收其中一個入口。分享仍須用錢包的接收器，並移除網址中的分享憑證。
  const beforeShare = await p.evaluate(async () => {
    const name=(await caches.keys()).find(k=>/^chizu-[0-9a-f]{12}$/.test(k));
    const c=await caches.open(name), wallet=await c.match('/chizu/money.html');
    if(!await c.match('/chizu/index.html') || !await c.delete('/chizu/money.html')) throw Error('缺少測試用入口');
    return [name,wallet.headers.get('x-chizu-hash')];
  });
  await send(false);
  assert.deepEqual(await p.evaluate(async name=>[
    document.documentElement.hasAttribute('data-money'),
    document.documentElement.dataset.solo,
    document.querySelector('link[rel=manifest]')?.getAttribute('href'),
    document.querySelector('meta[name=referrer]')?.content,
    (await (await caches.open(name)).match('/chizu/money.html'))?.headers.get('x-chizu-hash')
  ],beforeShare[0]),[true,'ledger','money.webmanifest','no-referrer',beforeShare[1]]);
  await p.getByRole('button',{name:'預覽文字'}).click();
  await p.getByRole('dialog').first().waitFor();
  assert.match(await p.locator('textarea').first().inputValue(),/午餐120/);
  await reopen(home+'#/ledger');
  await p.locator('.le-wallet').waitFor();
  await send(true);
  assert.match(await p.locator('.le-wallet-pickup').innerText(),/日常帳單\.csv/);
  await p.getByRole('button',{name:/預覽交易明細/}).click();
  await p.getByRole('dialog').first().waitFor();
  assert.match(await p.getByRole('dialog').first().innerText(),/計程車/);
  const records=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return [store.all('expense').length,store.all('moneydraft').length,(await caches.keys()).includes('chizu-share')];
  });
  assert.deepEqual(records,[0,0,false]);
  await reopen(home+'#/ledger');
  await p.locator('.le-wallet').waitFor();
  await send('book');
  assert.match(await p.locator('.le-wallet-pickup').innerText(),/共同帳本-.*\.cbook/);
  await p.getByRole('button',{name:/預覽共同帳本/}).click();
  await p.locator('input[type=password][aria-label="檔案密碼"]').fill('離線測試共同帳本');
  await p.getByRole('button',{name:'解鎖並核對'}).click();
  await p.locator('.le-exchange').getByText('離線散步').waitFor();
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('lbook').length),0);
  await p.locator('.le-exchange').getByRole('button',{name:'取消'}).click();
  await p.getByRole('button',{name:'捨棄分享'}).click();
  await reopen(url+'/chizu/#/ledger');
  await p.waitForSelector('.le-wallet');
  assert.equal(await p.locator('.le-wallet-pickup').count(),0);
  assert.match(await p.locator('.le-wallet').innerText(),/錢包共用/);
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log('✓ 獨立錢包入口、離線重開、文字、CSV 與共同帳本系統分享、預覽不入帳，和芝芝使用同區資料');
});
