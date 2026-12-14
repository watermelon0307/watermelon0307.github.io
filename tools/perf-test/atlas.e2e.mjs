// 主題地圖 · 桌面入口、家具、觸控滑動、開場與共用存檔。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/manor/') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}));
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    if(location.search.includes('opening_test')){
      sessionStorage.removeItem('warmth.intro.session');
      localStorage.setItem('warmth.intro.pick','1');
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'christmas',intro:'short'}));
    }else sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(20000);
  const home = page.frameLocator('iframe[src*="Home.dc"]');
  const capture = async name => {
    if (!process.env.ATLAS_CAPTURE) return;
    await page.waitForTimeout(560);
    await page.screenshot({path:resolve(process.env.ATLAS_CAPTURE,name+'.jpg')});
  };
  const settle = depth => page.waitForFunction(d=>WarmthOS.depth===d && !document.querySelector('.wos-moving,.wos-slash'),depth);
  await page.emulateMedia({reducedMotion:'reduce'});
  await home.locator('.hl-atlas').waitFor();
  await settle(0);
  await capture('atlas-home');
  await home.locator('.hl-atlas').click();
  const atlas=page.frameLocator('iframe[src*="Atlas.html"]');
  await atlas.locator('.room-view').waitFor();
  await settle(1);
  assert.equal(await atlas.locator('#name').innerText(),'薔薇夜宴');
  await capture('atlas-rose');
  await atlas.locator('#labels').click();
  // Click the actual bell jar in the WebGL canvas, outside the label.
  const rect=await atlas.locator('.room-view').boundingBox();
  await page.mouse.click(rect.x+rect.width*.801,rect.y+rect.height*.542);
  await page.locator('.wos-win.ready iframe[src*="Main.dc.html"]').waitFor();
  await settle(2);
  await page.evaluate(()=>WarmthOS.back());
  await settle(1);
  assert.equal(await atlas.locator('#name').innerText(),'薔薇夜宴');
  await atlas.locator('#labels').click();
  await atlas.locator('#tray [data-panel=more]').click();
  await atlas.locator('[data-panel=shortcuts]').click();
  await atlas.locator('select[data-source="Main.dc"]').selectOption('Album');
  await atlas.locator('#close').click();
  assert.equal(await atlas.locator('.jewel[data-source="Main.dc"] b').innerText(),'相簿');
  await page.mouse.click(rect.x+rect.width*.801,rect.y+rect.height*.542);
  await page.locator('.wos-win.ready iframe[src*="Album.html"]').waitFor();
  await settle(2);
  await page.evaluate(()=>WarmthOS.back());
  await settle(1);
  await atlas.locator('#tray [data-panel=more]').click();
  await atlas.locator('[data-pref="start"][data-value="atlas"]').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.space.v1')).start),'atlas');
  await atlas.locator('#close').click();
  await atlas.locator('#overview').click();
  await atlas.locator('.storey[data-floor="1"]').click();
  await page.evaluate(()=>WarmthOS.back());
  await atlas.locator('.stack').waitFor();
  await atlas.locator('#leave').click();
  await atlas.locator('.portrait').waitFor();
  await atlas.locator('#leave').click();
  await settle(0);
  console.log('Home → Atlas → Chat → floor → house → Home passed');
  // The shell can release the animation frame immediately in reduced motion.
  // Use a minimal opening to exercise the real shell's arrival handler.
  await page.route('**/os/Abyss.html*',r=>r.fulfill({contentType:'text/html',body:'<body>開場</body>'}));
  await page.goto(base+'/index.html?opening_test');
  await page.locator('iframe[src*="Abyss.html"]').waitFor({state:'attached'});
  await page.evaluate(()=>WarmthOS.dream('arrive'));
  await atlas.locator('.room-view').waitFor();
  assert.equal(await atlas.locator('#name').innerText(),'聖誕雪屋');
  console.log('Intro arrival → matching 3D room passed');
  await page.close();

  const map=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
  map.setDefaultTimeout(12000);
  map.on('pageerror',e=>errors.push(e.message));
  map.on('response',r=>{if (r.url().includes('/manor/') && !r.ok()) errors.push(r.url());});
  await map.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  const url=base+'/os/Atlas.html';
  await map.goto(url);
  await map.locator('.room-view').waitFor({timeout:12000});
  const touch=await map.context().newCDPSession(map);
  async function swipe(y){
    for (const x of [310,275,217,135,82,0]){
      await touch.send('Input.dispatchTouchEvent',{
        type:x===310?'touchStart':x?'touchMove':'touchEnd',
        touchPoints:x?[{x,y}]:[]
      });
    }
  }
  const checkRoom=async id=>map.locator('#atlas[data-room="'+id+'"] .frame:not([inert])').waitFor();
  await checkRoom('ocean');
  await swipe(460);
  await checkRoom('vapor');
  await map.locator('.frame[inert]').first().waitFor({state:'detached'});
  // Rapid changes before decode completes must not mount an old room.
  await map.evaluate(()=>{
    for(let i=0;i<5;i++)window.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
  });
  await checkRoom('vapor');
  await map.locator('.frame:not([inert]) .room-view').waitFor();
  assert.ok((await map.locator('.frame:not([inert]) .portrait img').getAttribute('src')).endsWith('/vapor.webp'));
  assert.equal(await map.locator('.room-view').count(),1);
  await map.locator('#overview').tap();
  await map.locator('.frame:not([inert]) [data-floor="0"]').tap();
  await swipe(365);
  assert.equal(await map.locator('.level[aria-current=true]').innerText(),'主屋');
  await map.locator('#leave').tap();
  await map.reload();
  await checkRoom('vapor');
  await map.goto(url+'?room=valentine');
  await checkRoom('valentine');
  await map.locator('#title').tap();
  await map.locator('[data-follow]').tap();
  await checkRoom('ocean');
  console.log('Touch swipe, saved choice, explicit room and follow passed');
  await map.emulateMedia({reducedMotion:'reduce'});
  const edit=async()=>{
    await map.locator('#tray [data-panel=more]').tap();
    await map.locator('[data-panel=shortcuts]').tap();
  };
  await edit();
  const choices=map.locator('select[data-source="Main.dc"]');
  const apps=await choices.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
  for(const app of apps)assert.equal((await fetch(base+'/os/'+app+'.html')).status,200,app);
  await choices.selectOption('Notes.dc');
  await map.locator('#close').tap();
  await map.locator('#labels').tap();
  await map.reload();
  await checkRoom('ocean');
  assert.equal(await map.locator('#labels').getAttribute('aria-pressed'),'false');
  await map.locator('#labels').tap();
  const seat=map.locator('.jewel[data-source="Main.dc"]');
  assert.equal(await seat.getAttribute('href'),'Notes.dc.html');
  await map.locator('#positions [data-theme-index="1"]').tap();
  assert.equal(await seat.getAttribute('href'),'Main.dc.html');
  await map.locator('#positions [data-theme-index="0"]').tap();
  await map.locator('#overview').tap();
  await map.locator('.storey[data-floor="1"]').tap();
  await edit();
  assert.equal(await choices.inputValue(),'Main.dc');
  await choices.selectOption('TimeLab');
  await map.locator('#close').tap();
  for(const type of ['.spot','.actions a']){
    assert.equal(await map.locator(type+'[data-source="Main.dc"]').getAttribute('href'),'TimeLab.html');
  }
  await edit();
  await map.locator('#defaults').tap();
  assert.equal(await choices.inputValue(),'Main.dc');
  await map.locator('#close').tap();
  await map.locator('#leave').tap();
  await map.locator('#leave').tap();
  assert.equal(await seat.getAttribute('href'),'Notes.dc.html');
  await edit();
  await map.locator('#defaults').tap();
  await map.locator('#close').tap();
  await map.locator('#title').tap();
  await map.locator('[data-follow]').tap();
  console.log(apps.length,'custom destinations, reset, persisted labels and isolated mappings passed');
  await map.locator('#weather').tap();
  for(const k of ['rain','snow','fog','clear','storm']){
    await map.locator('[data-pref=weather][data-value='+k+']').tap();
    assert.equal(await map.locator('#atlas').getAttribute('data-weather'),k);
  }
  await map.locator('[data-pref=time][data-value=night]').tap();
  await map.locator('#close').tap();
  await map.goto(url);
  await checkRoom('ocean');
  assert.equal(await map.locator('#atlas').getAttribute('data-night'),'true');
  assert.equal(await map.locator('#atlas').getAttribute('data-weather'),'storm');
  const testLayout=async selector=>{
    const missed=await map.locator(selector).evaluateAll(nodes=>nodes.filter(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(x+width/2,y+height/2));
    }).map(el=>el.outerHTML.slice(0,86)));
    assert.deepEqual(missed,[]);
  };
  const links=new Set();
  for(const [intro,id,width,height] of [
    ['abyss','ocean',320,568],['vapor','vapor',820,1080],['christmas','christmas',568,320],
    ['valentine','valentine',390,844],['gothic','gothic',1180,740]
  ]){
    await map.setViewportSize({width,height});
    await map.evaluate(theme=>{
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme}));
      const s=JSON.parse(localStorage.getItem('warmth.space.v1'));
      s.rooms.ocean={layout:{sofa:{x:1}}};
      localStorage.setItem('warmth.space.v1',JSON.stringify(s));
    },intro);
    await map.reload();
    await checkRoom(id);
    await map.locator('.room-view').waitFor({timeout:12000});
    assert.ok(await map.locator('.room-view').evaluate(c=>c.getContext('webgl2') && c.width>180));
    await map.locator('.portrait img').evaluate(im=>im.decode());
    let loads=0;
    const count=r=>{if(r.url().endsWith('.bin'))loads++;};
    map.on('request',count);
    await testLayout('.jewel,#positions button,#tray button:visible,#weather,#title,#leave');
    for(const href of await map.locator('.jewel').evaluateAll(els=>els.map(a=>a.href)))links.add(href);
    await map.locator('#overview').tap();
    for (let i=0;i<2;i++){
      await map.locator('.stack canvas.room-view').waitFor();
      const images=await map.locator('.stack img').evaluateAll(els=>Promise.all(els.map(async im=>{
        await im.decode();
        return im.src.endsWith('-night.webp');
      })));
      assert.deepEqual(images,Array(4).fill(!i));
      await testLayout('.storey,#tray button,#weather,#title,#leave');
      await map.locator('#clock').tap();
    }
    for(let f=0;f<4;f++){
      await map.locator('.storey[data-floor="'+f+'"]').tap();
      await map.locator('.mini canvas.room-view').waitFor();
      await map.locator('.mini img').evaluate(im=>im.decode());
      await testLayout('.spot,.actions a,.level,#tray button,#weather,#title,#leave');
      const targets=await map.locator('.actions a').evaluateAll(els=>els.map(a=>a.href));
      assert.equal(targets.length,3);
      for(const href of targets)links.add(href);
      await map.locator('#overview').tap();
    }
    assert.equal(await map.evaluate(()=>JSON.parse(localStorage.getItem('warmth.space.v1')).rooms.ocean.layout.sofa.x),1);
    map.off('request',count);
    assert.equal(loads,4,'reuse floor buffers between overview, night mode and closeups');
    console.log(id, width, height, 'day/night & 4 floors passed');
  }
  await map.locator('#overview').tap();
  const canvas=map.locator('.room-view');
  await canvas.waitFor();
  const oldCanvas=await canvas.elementHandle();
  await oldCanvas.evaluate(c=>c.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  assert.equal(await canvas.isVisible(),false);
  await testLayout('.jewel');
  await map.locator('#positions [data-theme-index="1"]').tap();
  await checkRoom('vapor');
  assert.equal(await map.locator('.jewel').count(),6);
  await oldCanvas.evaluate(c=>c.dispatchEvent(new Event('webglcontextrestored')));
  await canvas.waitFor();
  await testLayout('.jewel');
  console.log('WebGL interruption, fallback navigation and recovery passed');
  for(const link of links)assert.equal((await fetch(link)).status,200,link);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); srv.close(); }
