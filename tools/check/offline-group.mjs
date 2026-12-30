// Local-only. The old room has both a persisted message and an unsent
// draft, so a restored page with an empty database cannot pass.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const disconnect=process.env.OFFLINE_DROP_TEST==='1';
const liteMode=disconnect?'lite:network':'lite:offline';
const last='舊群裡的觀星筆記',draft='尚未送出的行程',room='offline_group';
const html=await readFile(new URL('../../os/Group.html',import.meta.url),'utf8');
const files=new Set(['os/Group.html','os/finder/group.mjs','os/finder/catalog.mjs','os/finder/panel.mjs','os/group-turns.mjs','os/skin/Group.css','os/skin/kit.css','os/skin/aero.css','os/skin/motion.js',...[...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))"/g)]
  .map(m=>new URL(m[1],'https://offline.invalid/os/Group.html').pathname.slice(1))]);

const oldText='只有本機可讀的語氣回饋';
for(const file of ['os/Memory.html','os/memory.css','os/memory-tidy.css','os/skin/Memory.css','os/memory.js',
  'os/memory-shore.js','os/image-memory.js','os/memory-eyes.js','os/memory-vec.js','os/memory-tidy.js','os/memory-3d.js','os/memory-3d-lite.js','os/memory-layout.mjs','vendor/three/three.min.js','os/chat-menu.js'])files.add(file);

export async function notebook(page,{offlineMap=false}={}){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.memory.char','offline_guide');
    if(WarmthOS.depth)WarmthOS.home();
  });
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Memory.html',{}));
  const frame=page.frameLocator('.wos-win.top.ready[data-page="Memory"] iframe');
  if(offlineMap){
    // The previous build can be missing this renderer, so assert it on
    // the installed candidate, with all network access still disabled.
    await frame.locator('html[data-mm3d="'+liteMode+'"]').waitFor({state:'attached',timeout:10000});
    const target=await frame.locator('html').elementHandle();
    const scope=await target.ownerFrame();
    assert.ok(scope);
    await scope.waitForFunction(expected=>navigator.onLine===expected && !!window.MM3DLite,disconnect,{timeout:8000});
    assert.deepEqual(await scope.evaluate(()=>performance.getEntriesByType('resource')
      .filter(r=>/\/(?:core\.glb|specimens\.glb|w3d\.js)$/.test(r.name)).map(r=>r.name)),[]);
    console.log('✓ 記憶館離線直接載入星圖，未嘗試抓取大型模型或 3D 引擎');
  }
  await frame.locator('[data-m="go"][data-v="notes"]').first().click({timeout:10000});
  const row=frame.locator('[data-m="rule-del"][data-id="offline_ooc"]');
  await row.waitFor({timeout:8000});
  const text=await row.evaluate(el=>el.closest('li').innerText);
  assert(text.includes(oldText));
  return {row,text,frame};
}

// Read the first offline copy, before any update can fill its missing files.
// Only the candidate is required to support this. Older releases still need
// to reach their text notes even if their 3D assets were never cached.
export async function firstMap(page){
  const {row,frame}=await notebook(page,{offlineMap:true});
  const name=frame.locator('#mname');
  const back=frame.locator('[data-m="back"]').first();
  const next=frame.locator('[data-m="next"]').first();
  const prev=frame.locator('[data-m="prev"]').first();
  const stars=frame.locator('[data-m="go"][data-v="stars"]').first();
  await next.click();
  await name.filter({hasText:'小禾'}).waitFor();
  await row.waitFor({state:'detached',timeout:8000});
  await prev.click();
  await name.filter({hasText:'南星'}).waitFor();
  await row.waitFor({timeout:8000});
  assert.ok((await row.evaluate(el=>el.closest('li').innerText)).includes(oldText));
  await back.click();
  await stars.click();
  await frame.locator('#mview.mm-starsv').waitFor();
  // The DOM switches before the worker has answered its link check.
  // Verify the actual backend before restoring the network.
  const doc=await frame.locator('html').elementHandle();
  await (await doc.ownerFrame()).waitForFunction(()=>window.MM3D?.backend==='lite',null,{timeout:10000});
  assert.equal(await frame.locator('html').getAttribute('data-mm3d'),liteMode);
  // Hardware-free CI still verifies the renderer and the text path.
  if(process.env.OFFLINE_MAP_GL==='1')await frame.locator('#mstage canvas').waitFor({state:'attached',timeout:8000});
  console.log('✓ 首次斷網重開星圖，切換角色時保留各自的觀察手記');
  return async()=>{
    // Reconnecting by itself must not switch the current scene.
    assert.equal(await frame.locator('html').getAttribute('data-mm3d'),liteMode);
    await back.click();
    await stars.waitFor();
    await frame.locator('html[data-mm3d="'+liteMode+'"]').waitFor({state:'detached',timeout:8000});
    assert.equal(await name.innerText(),'南星 的記憶館');
    console.log('✓ 重連不打斷正在看的星圖，返回核心時才重試完整版');
  };
}

async function visit(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Group.html',{}));
  const f=page.frameLocator('.wos-win.top.ready[data-page="Group"] iframe');
  const open=f.locator('[data-g=open][data-id=offline_group]');
  await open.waitFor({timeout:14000});
  await open.click();
  await f.getByText(last,{exact:true}).first().waitFor({timeout:8000});
  return f;
}

export async function prepare(page,old){
  await page.evaluate(async({room,last,oldText})=>{
    const {db}=YWVecMemApp,at=Date.now()-1000;
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'offline_guide','南星',JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,created_at) VALUES(?,'group','舊觀星社',?,?,?,?,?)",
        room,'["offline_char","offline_guide"]',JSON.stringify({sharedMemory:false,speakMode:'mention'}),at,at,at);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
        'offline_group_msg',room,'offline_guide',last,at);
      db.run("INSERT INTO rules(id,character_id,source,content,created_at) VALUES('offline_ooc','offline_guide','ooc',?,?)",oldText,at);
    });
    await __yuwenLocal.flush();
  },{room,last,oldText});
  await notebook(page);
  const f=await visit(page);
  await f.locator('#gdraft').fill(draft);
  const end=Date.now()+12000;
  while(!await page.evaluate(async old=>!!await caches.match('/os/Group.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/Group.html',{cacheName:'yw-shell-'+old}),old)){
    assert(Date.now()<end,'Existing worker did not store Group.html');
    await page.waitForTimeout(120);
  }
}

export async function rollback(page){
  assert.equal(await page.evaluate(()=>navigator.onLine),disconnect);
  const f=await visit(page);
  assert.equal(await f.locator('#gdraft').inputValue(),draft);
  assert.deepEqual(await page.evaluate(room=>{
    const {db}=YWVecMemApp;
    return [db.all('SELECT content FROM messages WHERE conversation_id=?',room).map(m=>m.content),
      db.get("SELECT content FROM rules WHERE id='offline_ooc'")?.content];
  },room),[[last],oldText]);
  return f;
}

export async function verify(page,build,boot){
  const hashes=await page.evaluate(async({files,build})=>{
    const cache=await caches.open('yw-shell-'+build),out={};
    for(const k of await caches.keys()){
      const c=await caches.open(k);
      for(const r of await c.keys()){
        if(/\/api\/(conversations|core\/(groups|find)|characters|generation)/.test(new URL(r.url).pathname))
          throw Error('Unexpected private data in Cache Storage');
      }
    }
    for(const path of files){
      const r=await cache.match('/'+path);
      if(!r)throw Error('Missing Group asset '+path);
      const sum=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      out[path]=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('');
    }
    return out;
  },{files:[...files],build});
  for(const [k,v] of Object.entries(hashes)){
    const src=await readFile(new URL('../../'+k,import.meta.url));
    assert.equal(createHash('sha256').update(src).digest('hex'),v,k);
  }
  const f=await rollback(page);
  // First import of the finder occurs after the server is disconnected.
  await f.locator('.g-roombar [data-g=search]').click();
  await f.locator('.g-history [data-in=sq]').fill('觀星筆記');
  await f.locator('.g-history [data-sx=go]').click();
  await f.locator('.g-history .g-hit').filter({hasText:last}).click({timeout:10000});
  await f.locator('.g-msg.flash').filter({hasText:last}).waitFor({timeout:7000});
  assert.equal(await f.locator('#gdraft').inputValue(),draft);
  // A cached frame can still show the previous two-second highlight.
  // The Home search must complete its own jump, not match that old row.
  await f.locator('.g-msg.flash').filter({hasText:last}).first().evaluate(el=>{window.__previousGroupHit=el;});
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  const home=page.frameLocator('.wos-win.top[data-page="Home"] iframe').first();
  await home.locator('.hl-btn[aria-label*="App"]').click();
  await home.locator('[data-find=groups]').click();
  await home.locator('.hl-pane.on input').fill('觀星筆記');
  await home.locator('.hl-hit').filter({hasText:last}).click({timeout:9000});
  await page.waitForFunction(last=>{
    const w=document.querySelector('.wos-win.top.ready[data-page="Group"] iframe')?.contentWindow;
    const hit=w?.document.querySelector('.g-msg.flash');
    return hit && hit!==w.__previousGroupHit && hit.textContent.includes(last);
  },last,{timeout:9000});
  await f.locator('.g-msg.flash').filter({hasText:last}).waitFor({timeout:9000});
  await f.locator('html').evaluate(()=>{delete window.__previousGroupHit;});
  assert.equal(await f.locator('#gdraft').inputValue(),draft);
  console.log('✓ 斷網後首次使用群聊與主畫面搜尋，原文定位和草稿皆保留');
  await f.locator('[data-g=list]').first().click();
  await f.locator('[data-g=new]').first().click();
  for(const id of ['offline_char','offline_guide'])await f.locator('[data-g=c-pick][data-id='+id+']').first().click();
  await f.locator('[data-g=c-quick]').click();
  await f.locator('#gdraft').waitFor();
  const id=await f.locator('#groot').evaluate(el=>el.ownerDocument.defaultView.GR.S.conv.id);
  assert.notEqual(id,room);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  await rollback(page);
  const saved=await page.evaluate(id=>{
    const {db}=YWVecMemApp;
    return db.all('SELECT sender FROM messages WHERE conversation_id=?',id).map(m=>m.sender);
  },id);
  assert.deepEqual(saved,['system']);
  const {row,text}=await notebook(page,{offlineMap:true});
  assert.match(text,/僅供查看/);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM rules WHERE id='offline_ooc' AND ooc_room IS NULL AND ooc_message IS NULL AND ooc_tip IS NULL").n),1);
  await row.click();
  await row.waitFor({state:'detached',timeout:8000});
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM rules WHERE id='offline_ooc'").n),0);
  console.log('✓ 離線保留舊版回饋。記憶館標示僅供查看，自行刪除後重開不再出現。');
  return {checked:files.size};
}
