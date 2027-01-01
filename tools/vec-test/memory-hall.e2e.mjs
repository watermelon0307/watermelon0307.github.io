// 記憶館畫面：海岸線、標題／標籤／附圖、誰看得到、待審核、每輪上限、最近想起的；相簿的「記進 TA 的記憶」。
// 用正式的頁面與頁內後端、全新的本機資料，不連任何外部服務。
// 用法：PLAYWRIGHT_MODULE=… node tools/vec-test/memory-hall.e2e.mjs
//   SHOTS=資料夾 會另外存截圖；TONE=night、SIZE=1024x1366 換深色與平板（只截圖和基本檢查）
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';

const [w,h]=(process.env.SIZE||'390x844').split('x').map(Number), tone=process.env.TONE||'mist', SHOTS=process.env.SHOTS||'', only=!!process.env.LOOK;
SHOTS&&mkdirSync(SHOTS,{recursive:true});
const {browser,page,base,srv}=await localBrowser({width:w,height:h});
const errors=[], ok=m=>console.log('  ✓ '+m);
const shot=async name=>{ if(SHOTS){ await page.waitForTimeout(700); await page.screenshot({path:join(SHOTS,name+'-'+(tone==='night'?'night':'day')+'-'+w+'.png')}); } };
const frame=async name=>{
  for(let i=0;i<120;i++){ const f=page.frames().find(f=>f.url().includes('/os/'+name)); if(f&&await f.evaluate(()=>document.readyState==='complete').catch(()=>false)) return f; await page.waitForTimeout(150); }
  throw Error('打不開 '+name);
};
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(([origin,tone])=>{
    if(location.origin!==origin)return;
    localStorage.setItem('warmth.ui.tone',JSON.stringify(tone)); localStorage.setItem('warmth.ui.tone',tone);
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'hall_test',login:'tester',nick:'測試'})})) localStorage.setItem(k,v);
  },[new URL(base).origin,tone]);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.ywMind?.pm&&window.WarmthOS?.homeReady,null,{timeout:60000});
  await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,D=864e5,now=Date.now();
    db.setSetting('yw:initMode','none'); db.setSetting('angel:sim',false); YWVecMem.setCfg({mode:'local'});
    db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES('vera','薇拉','{}',?,?)",now-90*D,now)
    const removed=await fetch('/api/characters/vera',{method:'DELETE'})
    if(!removed.ok)throw new Error('test character not retired')
    for(const [id,name] of [['mira','米拉'],['noel','諾爾'],['vera','薇拉'],['namesake','薇拉']]){
      db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',id,name,JSON.stringify({proactiveOff:true,memoryPrefs:{longTerm:true}}),now-90*D,now);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,'{}',?)",'room_'+id,JSON.stringify([id]),now-90*D);
    }
    // 一張真的圖，走真的上傳
    const c=document.createElement('canvas'); c.width=480; c.height=360; const g=c.getContext('2d');
    const s=g.createLinearGradient(0,0,0,360); s.addColorStop(0,'#8fb7d6'); s.addColorStop(.55,'#f3d9b1'); s.addColorStop(1,'#d08a5a'); g.fillStyle=s; g.fillRect(0,0,480,360);
    g.fillStyle='#5b4636'; g.fillRect(0,250,480,110); g.fillStyle='#e08b3e'; g.beginPath(); g.ellipse(240,230,86,52,0,0,7); g.fill(); g.beginPath(); g.arc(320,196,32,0,7); g.fill();
    g.beginPath(); g.moveTo(296,178); g.lineTo(302,140); g.lineTo(322,166); g.moveTo(322,166); g.lineTo(344,142); g.lineTo(346,184); g.fill();
    const fd=new FormData(); fd.append('file',await new Promise(r=>c.toBlob(r,'image/jpeg',.9)),'a.jpg');
    window.hallPic=(await (await fetch('/api/upload',{method:'POST',body:fd})).json()).url;
    const M=[['m1','芒果洗澡的樣子','洗澡時全程瞪著人','上週日第一次幫芒果洗澡，牠全程瞪著人，洗完躲進衣櫃裡一個下午才肯出來。',['芒果','洗澡'],4,0,'chat',0,'event',2,window.hallPic,'窗邊的芒果'],
      ['m2','週五交地圖集','','要在週五前把藍色封面的地圖集還給圖書館。',['圖書館'],3,0,'chat',0,'promise',1],
      ['m3','','','喜歡下雨天去有落地窗的咖啡店坐一下午。',[],3,1,'user',null,'preference',20],
      ['m4','生日蛋糕','','生日蛋糕要芋頭口味，不要水果。',['生日','蛋糕'],5,1,'user',null,'preference',40],
      ['m5','','','在河岸邊的新家住了三個月，最近在學做飯。',[],3,0,'chat',null,'fact',55]];
    for(const m of M) db.run("INSERT INTO memories(id,character_id,kind,content,state,importance,pinned,source,created_at,title,brief,kwords,reviewed_at,image,image_name) VALUES(?,?,?,?,'',?,?,?,?,?,?,?,?,?,?)",
      m[0],'mira',m[9],m[3],m[5],m[6],m[7],now-m[10]*D,m[1]||null,m[2]||null,JSON.stringify(m[4]),m[8],m[11]||null,m[12]||null);
    const K=['event','fact','preference','promise'];
    for(let i=0;i<64;i++) db.run("INSERT INTO memories(id,character_id,kind,content,state,importance,pinned,source,created_at) VALUES(?,?,?,?,'',?,0,'user',?)",
      'bulk'+i,'mira',K[i%4],['那天在河堤散步到路燈亮起來','喜歡把書的封面朝外放','說好下次一起去看海','靈感來的時候會寫在便條紙上'][i%4]+'（'+(i+1)+'）',1+i%5,now-(3+i*1.3)*D);
    // 聊天時留下的「想起了什麼」
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('q1','room_mira','user','text','芒果今天又躲進衣櫃了','{}',?)",now-36e5);
    const T=['上週日第一次幫芒果洗澡，牠全程瞪著人，洗完躲進衣櫃裡一個下午才肯出來。','喜歡下雨天去有落地窗的咖啡店坐一下午。','對方怕家裡的貓打翻花瓶'];
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('t1','room_mira','mira','thinking','想到牠上次洗澡',?,?)",
      JSON.stringify({mems:T,memIds:{[T[0]]:'m1',[T[1]]:'m3'},memWhy:{[T[0]]:'標籤對上了「芒果」、7 天內剛寫',[T[2]]:'諾爾那邊分享的、你提到「芒果」'}}),now-36e5+4000);
    sessionStorage.setItem('warmth.memory.char','mira');
  });
  const see=e=>{ let p=e.parentElement; while(p&&!(/auto|scroll/.test(getComputedStyle(p).overflowY)&&p.scrollHeight>p.clientHeight))p=p.parentElement;
    if(p){ const a=e.getBoundingClientRect(), b=p.getBoundingClientRect(), k=b.height/p.offsetHeight||1; p.scrollTop+=((a.top+a.height/2)-(b.top+b.height/2))/k; } };
  const row=id=>page.evaluate(id=>YWVecMemApp.db.get('SELECT * FROM memories WHERE id=?',id),id);
  let late=false
  if(process.env.MEMORY_LATE_SHORE==='1'){
    // Hold the real script until the real data and header are visible.
    // Only the network ordering changes. No synthetic model or panel.
    await page.route(/\/os\/memory-shore\.js(?:\?|$)/,async route=>{
      const frame=route.request().frame()
      try{
        await frame.waitForFunction(()=>window.MM?.S?.active?.length && !MM.S.loading &&
          !!document.querySelector('#mview .mm-core'),null,{timeout:15000})
        late=await frame.evaluate(()=>{
          window.initialCore=document.querySelector('#mview .mm-core')
          return !window.MMShore && !!document.getElementById('mm-wait-shore')
        })
      }catch{late=false}
      finally{await route.continue()}
    })
  }
  const open=async()=>{ await page.evaluate(()=>WarmthOS.nav('Memory.html',{})); const f=await frame('Memory.html'); await f.waitForFunction(()=>window.MM?.S?.active?.length&&!MM.S.loading&&document.getElementById('mshore'),null,{timeout:45000}); return f; };
  const f=await open();
  if(process.env.MEMORY_LATE_SHORE==='1'){
    assert(late,'test requires the read to finish before the shoreline script')
    assert.deepEqual(await f.evaluate(()=>[
      window.initialCore===document.querySelector('#mview .mm-core'),
      document.querySelectorAll('#mshore').length,document.querySelectorAll('#mrc').length,
      document.querySelectorAll('#mm-wait-shore,#mm-wait-recalls').length
    ]),[true,1,1,0])
    ok('資料先到，保留同一個角色畫面，海岸線與最近想起的各補一次')
  }
  const $=s=>f.locator(s), tap=async s=>{ await $(s).first().evaluate(see); await $(s).first().click(); };
  // 只捲真的能捲的那一層；外層是固定畫面，不能被帶著移動
  const wait=(fn,a)=>f.waitForFunction(fn,a,{timeout:15000});
  const wide=()=>f.evaluate(()=>{ const v=document.getElementById('mview'); return v.scrollWidth-v.clientWidth; });
  // The imported direct chat contributes one first-meeting card in the
  // same response as the 69 fixtures, including when Shore is loaded late.
  await wait(()=>Array.isArray(MM.S.active)&&MM.S.active.length>0&&document.querySelector('#mshore'));
  assert.deepEqual(await f.evaluate(()=>MM.S.active.filter(m=>m.card?.title==='初遇').map(m=>m.sourceMessageId)),['q1']);
  assert.equal(await f.evaluate(()=>MMShore.grains().length),70);
  await wait(()=>document.querySelector('.mm-rcb'));
  await page.waitForTimeout(1500);
  await shot('01-海岸線');

  // ---- V5 海岸線：最上面、每段記憶一粒、點得到、鍵盤也能用
  assert.ok(await f.evaluate(()=>document.getElementById('mview').firstElementChild.id==='mshore'),'海岸線在最上面');
  const at=await f.evaluate(()=>{ const g=MMShore.grains().find(x=>x.id==='m4'), b=document.getElementById('mshore-c').getBoundingClientRect(), k=b.width/document.getElementById('mshore-c').clientWidth; return {x:g.x,y:g.y,k}; });
  await $('#mshore-c').click({position:{x:at.x*at.k,y:at.y*at.k}});
  await wait(()=>/芋頭|生日蛋糕/.test(document.getElementById('mshore-t').textContent));
  await shot('02-點一粒星砂');
  await $('#mshore-c').focus(); await page.keyboard.press('End');
  await wait(()=>/芒果今天又躲進衣櫃/.test(document.getElementById('mshore-c').getAttribute('aria-valuetext')));
  await page.keyboard.press('ArrowLeft');
  await wait(()=>/週五交地圖集/.test(document.getElementById('mshore-c').getAttribute('aria-valuetext')));
  await page.keyboard.press('Enter'); await wait(()=>/週五前/.test(document.getElementById('msheet').textContent)&&document.querySelector('.mm-acts'));
  await page.keyboard.press('Escape'); await wait(()=>document.getElementById('msheet').hidden);
  assert.ok(await wide()<=0,'沒有左右捲動'); ok('海岸線');

  // ---- V4 最近想起的
  assert.match(await $('.mm-rcb').first().textContent(),/想起 3 條/);
  await $('.mm-rcb').first().evaluate(see); await shot('02b-最近想起的');
  await tap('.mm-rcb'); await wait(()=>document.querySelector('.mm-rcl'));
  const rs=await $('.mm-rcl').textContent();
  assert.match(rs,/標籤對上了「芒果」、7 天內剛寫/); assert.match(rs,/沒有留下原因/);
  assert.match(await $('.mm-rcsaid').textContent(),/芒果今天又躲進衣櫃了/);
  // 別的角色分享的那一條不在這間記憶館：不放按了會失敗的按鈕
  assert.equal(await $('.mm-rcl li').nth(2).locator('button').count(),0); assert.match(await $('.mm-rcl li').nth(2).textContent(),/不能在這裡標/);
  await shot('03-想起了哪幾條');
  if(!only){
    await $('[data-m="rc-stale"]').first().click(); await wait(()=>document.querySelector('[data-m="rc-undo"]'));
    assert.ok((await row('m1')).retracted_at,'過時了＝收回'); await $('[data-m="rc-undo"]').first().click();
    await wait(()=>!document.querySelector('[data-m="rc-undo"]')); assert.equal((await row('m1')).retracted_at,null);
  }
  await page.keyboard.press('Escape'); await wait(()=>document.getElementById('msheet').hidden); ok('最近想起的');

  // ---- V1／V6／V7 展廳與詳情
  await tap('.mm-revline'); await wait(()=>MM.S.view==='gallery'&&MM.S.filter==='review'&&document.querySelectorAll('#mm-results .mm-ex').length===2);
  // Only visible local thumbnails may read the shell's file store.
  await $('.mm-thumb').first().evaluate(see);
  await f.waitForFunction(()=>{const i=document.querySelector('.mm-thumb img');return i&&i.naturalWidth>0;},null,{timeout:15000});
  await page.waitForTimeout(600); await $('.mm-revbar').evaluate(see);
  await shot('04-待審核');
  assert.match(await $('#mm-results').textContent(),/芒果洗澡的樣子.*洗澡時全程瞪著人.*#芒果.*待審核/s);
  await $('#mq').fill('窗邊的芒果'); await wait(()=>document.querySelectorAll('#mm-results .mm-ex').length===1); await $('#mq').fill('');
  await $('#mq').evaluate(e=>e.blur());
  await tap('[data-m="mem"][data-id="m1"]'); await wait(()=>document.querySelector('.mm-acts')&&document.querySelector('.mm-fig img')?.naturalWidth>0);
  await shot('05-詳情');
  assert.match(await $('#msheet').textContent(),/窗邊的芒果/);
  if(!only){
    await $('[data-m="review"]').click(); await wait(()=>document.getElementById('msheet').hidden&&MM.byId('m1').reviewed>0); assert.ok((await row('m1')).reviewed_at>0);
    await wait(()=>!MM.S.loading&&document.querySelectorAll('#mm-results .mm-ex').length===1);
    await tap('[data-m="review-all"]'); await wait(()=>MM.S.filter==='all'&&!MM.S.active.some(MM.unread)); assert.ok((await row('m2')).reviewed_at>0);
  }
  ok('待審核、標題、標籤、附圖');

  // ---- V2 誰看得到：共享關著時說清楚；打開後選得到，存得進去
  const detail=async id=>{ await f.evaluate(id=>MM.openMem(id),id); await wait(()=>document.querySelector('.mm-acts')); };
  if(await f.evaluate(()=>!document.getElementById('msheet').hidden)){ await page.keyboard.press('Escape'); await wait(()=>document.getElementById('msheet').hidden); }
  await detail('m1'); await tap('[data-m="scope"]'); await wait(()=>document.querySelector('#me-scope'));
  assert.equal(await $('#me-scope .mm-chip:disabled').count(),2); assert.match(await $('#msheet').textContent(),/跨角色記憶共享/);
  await $('[data-m="go-control"]').click(); await wait(()=>MM.S.view==='control');
  await tap('[data-m="perm"][data-v="share"]'); await wait(()=>MM.prefs().share);
  await page.waitForTimeout(300); await $('#mm-recall').evaluate(see);
  await tap('[data-m="recall-max"][data-v="2"]'); await wait(()=>MM.prefs().recallMax===2&&document.querySelector('[data-m="recall-max"][data-v="2"].on'));
  assert.equal(await page.evaluate(()=>JSON.parse(YWVecMemApp.db.get("SELECT data FROM characters WHERE id='mira'").data).memoryPrefs.recallMax),2);
  await shot('06-每輪想起幾條'); ok('每輪最多想起幾條');
  await f.evaluate(()=>{MM.S.filter='all';MM.go('gallery');}); await detail('m1'); await tap('[data-m="scope"]'); await wait(()=>document.querySelector('#me-scope'));
  await $('#me-scope [data-v="some"]').click(); await $('[data-m="scope-save"]').click(); assert.match(await $('#me-error').textContent(),/至少一位/);
  await $('[data-to="noel"]').evaluate(e=>e.click()); assert.deepEqual(await f.evaluate(()=>[document.body.scrollLeft,document.body.scrollTop]),[0,0],'整頁沒有被推歪'); await shot('07-誰看得到');
  await $('[data-m="scope-save"]').click(); await wait(()=>MM.byId('m1')?.scope==='some');
  assert.deepEqual([(await row('m1')).scope,(await row('m1')).scope_to],['some','["noel"]']);
  await wait(()=>/米拉、諾爾/.test(document.querySelector('[data-m="mem"][data-id="m1"]')?.textContent||'')); ok('誰看得到');

  // Reusing an identifier never preselects the new recipient. Explicit
  // selection records the current lifetime alongside the named audience.
  await detail('m1'); await tap('[data-m="scope"]'); await wait(()=>document.querySelector('#me-scope'))
  const revived=$('[data-to="vera"]'), namesake=$('[data-to="namesake"]')
  assert.match(await revived.textContent(),/同名 [12]\/2.*已重建/)
  assert.doesNotMatch(await namesake.textContent(),/已重建/)
  assert.notEqual(await revived.textContent(),await namesake.textContent())
  assert.equal(await revived.getAttribute('aria-checked'),'false')
  await revived.evaluate(e=>e.click())
  await $('[data-m="scope-save"]').click()
  await wait(()=>MM.byId('m1')?.scopeRoles?.some(c=>c.id==='vera'))
  const saved=JSON.parse((await row('m1')).scope_to)
  assert.deepEqual(saved.ids.sort(),['noel','vera'])
  assert.deepEqual(saved.roles,[{id:'vera',roleStamp:await page.evaluate(()=>YWRoleIdentity.get('vera'))}])
  await wait(()=>document.getElementById('msheet').hidden)
  ok('同名角色與重建後重新指定')

  // ---- V1／V7 修改與新增：標題、標籤、圖片
  await detail('m1'); await tap('.mm-acts [data-m="edit"]'); await wait(()=>document.querySelector('#me-tt'));
  await shot('08-修改');
  if(!only){
    assert.equal(await $('#me-kw').inputValue(),'芒果 洗澡');
    await $('#me-kw').fill('芒果 洗澡 一二三四五六七八九十甲乙丙'); await $('[data-m="save-mem"]').click(); assert.match(await $('#me-error').textContent(),/12 個字/);
    await $('#me-kw').fill('芒果、貓'); await $('#me-tt').fill('芒果第一次洗澡'); await $('[data-m="save-mem"]').click();
    await wait(()=>MM.byId('m1')?.title==='芒果第一次洗澡'); const m1=await row('m1');
    assert.deepEqual([m1.kwords,m1.scope,m1.image_name,m1.superseded_by],['["芒果","貓"]','some','窗邊的芒果',null]);
    await f.evaluate(()=>MM.go('gallery')); await tap('[data-m="add"]'); await wait(()=>document.querySelector('#me-img'));
    const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1200;c.getContext('2d').fillRect(0,0,90,90);return c.toDataURL('image/png').split(',')[1];});
    await $('#me-ct').fill('一起選了陽台的窗簾'); await $('#me-imgfile').setInputFiles({name:'x.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await wait(()=>document.getElementById('me-img').dataset.url); await $('#me-imgname').fill('陽台窗簾'); await $('#me-scope [data-v="me"]').click();
    await $('[data-m="save-mem"]').click(); await wait(()=>MM.S.active.some(m=>m.imageName==='陽台窗簾'));
    const add=await page.evaluate(()=>YWVecMemApp.db.get("SELECT * FROM memories WHERE image_name='陽台窗簾'"));
    assert.match(add.image,/^\/uploads\//); assert.deepEqual([add.scope,add.source,add.reviewed_at],['me','user',null]);
    const size=await page.evaluate(async u=>{const b=await createImageBitmap(await (await fetch(u)).blob());return [b.width,b.height];},add.image); assert.deepEqual(size,[1600,800]);
    // 圖檔不見了照實說
    await page.evaluate(()=>YWVecMemApp.db.run("UPDATE memories SET image='/uploads/u_gone.jpg' WHERE id='m2'")); await f.evaluate(()=>MM.reload());
    await $('[data-m="mem"][data-id="m2"] .mm-thumb').evaluate(see);
    await wait(()=>/圖片不在了/.test(document.querySelector('[data-m="mem"][data-id="m2"]')?.textContent||'')); ok('修改、新增、附圖');
  } else { await page.keyboard.press('Escape'); }

  // ---- V7 相簿：記進 TA 的記憶
  await page.evaluate(()=>WarmthOS.nav('Album.html',{})); const al=await frame('Album.html'); await al.waitForFunction(()=>window.WarmthAlbum&&window.AL,null,{timeout:30000});
  await al.evaluate(async()=>{ const c=document.createElement('canvas'); c.width=640; c.height=480; const g=c.getContext('2d'); g.fillStyle='#1f8275'; g.fillRect(0,0,640,480); g.fillStyle='#f4e3c1'; g.beginPath(); g.arc(320,240,110,0,7); g.fill(); await WarmthAlbum.add(await new Promise(r=>c.toBlob(r)),{id:'bell',note:'小風鈴'}); });
  await al.waitForSelector('[data-a="open"][data-id="bell"]',{timeout:15000}); await al.locator('[data-a="open"][data-id="bell"]').first().click();
  await al.waitForSelector('[data-v="more"]'); await page.waitForTimeout(500); await al.locator('[data-v="more"]').click();
  await al.waitForSelector('[data-a="m:remember"]'); await page.waitForTimeout(600); await al.locator('[data-a="m:remember"]').click();
  await al.waitForSelector('.ywim [data-c="noel"]',{timeout:15000}); await al.locator('.ywim [data-c="noel"]').click();
  assert.equal(await al.locator('.ywim .nm').inputValue(),'小風鈴'); await al.locator('.ywim .ct').fill('旅行時在小店買的風鈴，掛在窗邊');
  await shot('09-相簿記進記憶'); await al.locator('.ywim .ok').click(); await al.waitForFunction(()=>!document.querySelector('.ywim'),null,{timeout:15000});
  const bell=await page.evaluate(()=>YWVecMemApp.db.get("SELECT * FROM memories WHERE character_id='noel' AND image_name='小風鈴'"));
  assert.match(bell.image,/^\/uploads\//); assert.equal(bell.title,'小風鈴'); ok('相簿記進記憶');
  assert.deepEqual(errors,[],'沒有頁面錯誤');
  console.log('✓ 記憶館畫面');
} catch(e) { console.log('頁面錯誤：',errors.slice(0,5)); if(SHOTS) await page.screenshot({path:join(SHOTS,'zz-fail.png')}).catch(()=>{}); throw e; }
finally { await browser.close(); srv.close(); }
