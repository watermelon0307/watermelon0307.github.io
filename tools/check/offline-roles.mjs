// Exercise only local role data and a disabled alarm under a fresh origin.
// No browser notification, remote call, sound or background alarm is needed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const files=[
  "os/Angel.html", "os/ncm-client.js", "os/angel/angel.css?v=20261230sora2",
  "os/air/dial.css", "os/air/dial.mjs", "os/air/dial-plan.mjs", "os/air/dial-engine.mjs", "os/air/dial-point.mjs", "os/air/dial-carry.mjs",
  "os/air/album.css", "os/air/album.mjs","os/air/album-list.mjs","os/air/mixdown.mjs", "os/air/story.css", "os/air/letters.mjs", "os/air/cue-index.mjs", "os/air/repeat.mjs", "os/air/story.mjs", "os/air/music.mjs",
  "os/angel/an-core.js?v=20270101cards", "os/angel/an-feed.js?v=20270101thread", "os/angel/an-people.js?v=20270101cards",
  "os/angel/an-club.js?v=20261222myday", "os/angel/an-room.js?v=20261217af", "os/angel/an-library.js?v=20261220lineup", "os/angel/studio.mjs", "os/angel/special.mjs", "os/angel/ensemble.mjs", "os/angel/playlist.mjs", "os/angel/lineup.mjs", "os/angel/shelf.mjs", "os/angel/recording.mjs", "os/air/voiceover.mjs", "os/air/compressed.mjs", "os/air/wav.mjs", "os/air/program-file.mjs", "os/shared/uuid.mjs", "os/angel/an-fm.js?v=20261221dial",
  "os/angel/an-space.js?v=20270101cards", "os/angel/an-works.js", "os/angel/an-works.css", "os/angel/an-settings.js?v=20261221slots", "os/angel/an-main.js?v=20261230sora",
  'yw-angel.js','yw-angel-room.js','yw-angel-social.mjs','yw-angel-activity.mjs','os/proactive.js?v=20261217b','os/preferences.js',
  'yw-events.js','os/Universe.html','os/universe.js','os/universe.css',
  'os/bridge.js','os/Workspace.html','os/workspace.js','os/workspace.css','os/skin/Workspace.css',
  'os/mood-store.js','os/todo-core.js','os/album-store.js',
  'yw-living-soul.js','yw-taphone.js','yw-ring.js','yw-phone-tools.js','os/remote-link.js','os/phone-agent.js',
  'os/LifeFile.html','os/lifefile.css?v=20261221topic','os/lifefile.js?v=20261221find','os/skin/LifeFile.css',
  'os/TaPhone.html','os/ta-phone.css','os/ta-phone.js','os/skin/TaPhone.css',
  'os/Clock.dc.html','os/skin/Clock.css','os/clock3d.js','os/slash.js','os/demo-chars.js',
  'os/Dream.html','os/dream.css?v=20261217b','os/dream-store.js?v=20261221grant','os/dream.js?v=20261221grant','os/dream-sharing.mjs',
  'os/rating.js','os/skin/Dream.css','os/dream-store.js'
];
const label='借書提醒';
async function back(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash') &&
    !!document.querySelector('.wos-win.top.ready[data-page="Home"]'));
}
async function enter(page,path){
  await back(page);
  await page.evaluate(path=>WarmthOS.nav(path,{}),path);
  const doc=page.locator('.wos-win.top.ready iframe[src*="'+path.split('?')[0]+'"]');
  const frame=await (await doc.elementHandle({timeout:22000})).contentFrame();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  return frame;
}
// Save a private reply in the previous release. Reopen it from the
// upgraded shell with the browser offline, including its off-page target.
async function verifyReader(page,social,build){
  if (!build) await page.evaluate(async()=>{
    const db=YWVecMemApp.db, at=Date.now()-60000;
    db.tx(()=>{
      db.run("INSERT INTO an_accounts(id,kind,name,handle,created_at,updated_at) VALUES('offline_writer','char','木子','writer',?,?)",at,at);
      db.run("INSERT INTO an_posts(id,author,kind,text,vis,gen,created_at) VALUES('offline_post','me','post','屋頂的貓','private','user',?)",at);
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<37)
        INSERT INTO an_comments(id,post,author,text,gen,created_at)
        SELECT 'offline_c'||i,'offline_post','offline_writer','窗邊 '||i,'ai',? FROM seq`,at+1);
    });
    await __yuwenLocal.flush();
  });
  await social.evaluate(()=>AN.openPost('offline_post'));
  const input=social.locator('.an-reply textarea'), oldest=social.locator('[data-reply="offline_c1"]');
  const draft='晚一點牠還會來嗎？';
  await input.waitFor();
  if (!build) {
    const older=social.locator('[data-thread="older"]');
    if (!await oldest.count() && await older.count()) await older.click();
    await oldest.click();
    await input.fill(draft);
    // Normal desktop navigation flushes the draft, without a test-only write.
  } else {
    assert.equal(await page.evaluate(()=>navigator.onLine),process.env.OFFLINE_DROP_TEST==='1');
    assert.equal(await input.inputValue(),draft);
    assert.equal(await input.getAttribute('placeholder'),'回覆 木子…');
    assert.equal(await social.locator('.an-thread .an-c').count(),30);
    await social.locator('[data-thread="older"]').click();
    await oldest.waitFor();
    assert.equal(await social.locator('.an-thread .an-c').count(),7);
    assert.equal(await input.inputValue(),draft);
    await social.locator('[data-thread="newer"]').click();
    await social.locator('[data-reply="offline_c37"]').waitFor();
    assert.equal(await input.inputValue(),draft);
    await social.locator('.an-reply [type="submit"]').click();
    await social.waitForFunction(()=>document.querySelector('.an-reply textarea')?.value==='');
    const rows=await page.evaluate(text=>YWVecMemApp.db.all("SELECT reply_to FROM an_comments WHERE post='offline_post' AND text=?",text),draft);
    assert.deepEqual(rows,[{reply_to:'offline_c1'}]);
    await page.evaluate(()=>__yuwenLocal.flush());
    console.log('✓ 斷網更新後保留舊版跨頁草稿、雙向翻頁，送出時只寫入一次且回覆對象正確');
  }
  await social.evaluate(()=>{AN.closeAside(); AN.closeSheet();});
}
export async function visit(page,build=null){
  if (build) await page.waitForFunction(()=>!!window.YWLivingSoul?.snapshot);
  await page.waitForFunction(()=>!!(window.YWPhoneAgent?.clock?.list && window.YWTaPhone?.diarySrc &&
    window.YWRing?.play && window.YWPhoneTools && window.YWRemoteLink));
  if (!build) {
    const saved=await page.evaluate(label=>YWPhoneAgent.clock.add({h:9,m:25,label,on:false}),label);
    assert.ok(saved.ok);
    await page.evaluate(async()=>{
      const {db}=YWVecMemApp, at=Date.now()-1000;
      db.tx(()=>{
        for(const [id,name] of [['offline_river','小溪'],['offline_path','山徑']]){
          db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,name,
            JSON.stringify({privacyLock:{phone:false},growth:{enabled:false},proactiveOff:true}),at,at);
        }
        db.run("INSERT INTO relations(a,b,description) VALUES('offline_river','offline_path','PRIVATE_PAIR')");
      });
      await __yuwenLocal.flush();
    });
  }
  const alarms=await page.evaluate(()=>YWPhoneAgent.clock.list().map(x=>[x.label,x.h,x.m,x.on]));
  assert.deepEqual(alarms,[[label,9,25,false]]);
  let hashes=null;
  if (build) {
    const expected=await Promise.all(files.map(async path=>{
      const body=await readFile(new URL('../../'+path.split('?')[0],import.meta.url));
      return createHash('sha256').update(body).digest('hex');
    }));
    hashes=await page.evaluate(async ({build,files})=>{
      const cache=await caches.open('yw-shell-'+build);
      return Promise.all(files.map(async path=>{
        const response=await cache.match('/'+path);
        if (!response?.ok) return null;
        const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
        return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
      }));
    },{build,files});
    for(let i=0;i<files.length;i++)assert.equal(hashes[i],expected[i],files[i]);
  }
  const life=await enter(page,'LifeFile.html?c=offline_char');
  await life.waitForFunction(()=>document.querySelector('.lf-cv-n h2')?.textContent==='小禾');
  const phone=await enter(page,'TaPhone.html?c=offline_char');
  await phone.waitForFunction(()=>!!document.querySelector('.tp-grid,.tp-lock')&&
    document.getElementById('tptitle')?.textContent.includes('小禾'));
  if(build) {
    assert.ok(await page.evaluate(()=>typeof YWAngel.phonePeers==='function'));
    const locked=await phone.evaluate(async()=>{
      const values=await Promise.all(['contacts','activity','links','chatlog'].map(t=>WOS.api('/api/characters/offline_char/phone/'+t)));
      return values.every(x=>x.locked && !x.contacts && !x.items && !x.chats && !x.links);
    });
    assert.ok(locked,'離線升級後預設仍須先申請查看聯絡人與 App 紀錄');
    assert.equal(await phone.locator('[data-a="directory"]').count(),0);
    const other=await enter(page,'TaPhone.html?c=offline_river');
    await other.waitForFunction(()=>document.querySelector('#tptitle')?.textContent==='小溪 的手機');
    await other.locator('[data-a="directory"]').first().click();
    await other.locator('[data-t="links"]').first().click();
    await other.getByText('山徑',{exact:true}).first().waitFor();
    assert.doesNotMatch(await other.locator('#tpview').textContent(),/PRIVATE_PAIR/);
    const state=await other.evaluate(async()=>{
      const q=()=>WOS.api('/api/characters/offline_river/phone/links');
      const x=await q();
      if(x.links[0].enabled)await WOS.api('/api/characters/offline_river/phone/links',{method:'PUT',body:{on:false,token:x.links[0].token}});
      return {enabled:(await q()).links[0].enabled,on:(await q()).on};
    });
    assert.deepEqual(state,{enabled:false,on:false});
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM ai_chats").n),0);
  }
  if (build) {
    const hub=await enter(page,'Universe.html');
    const opt=hub.locator('#permissions [data-cmd="agenda"]');
    await opt.waitFor();
    assert.equal(await opt.getAttribute('aria-checked'),'false');
    await opt.click();
    await hub.locator('#permissions [data-cmd="agenda"][aria-checked="true"]').waitFor();
    page.once('dialog',dialog=>dialog.accept());
    await opt.click();
    await hub.locator('#permissions [data-cmd="agenda"][aria-checked="false"]').waitFor();
  }
  const dream=await enter(page,'Dream.html');
  await dream.waitForFunction(()=>!!window.YWDream?.load && !!document.querySelector('#drview [data-t="new"]'));
  if (build) {
    assert.ok(await dream.evaluate(()=>!!window.YWDream?.exportData && typeof YWDream.linked==='function'));
    assert.ok(await page.evaluate(()=>!!window.YWDream?.exportData &&
      typeof YWDreamDB.shareSlice==='function' && typeof YWDreamDB.roleScope==='function' &&
      typeof YWDreamDB.grantSnapshot==='function' && typeof YWDream.prompt==='function' &&
      typeof YWDream.linked==='function' && !YWDream.note({id:'missing_dream_role',createdAt:1})));
    await dream.locator('#drview [data-t=sharing]').click();
    await dream.locator('#drsheet #drSharing').waitFor();
    await dream.locator('#drsheet').getByText(/目前沒有分享紀錄/).waitFor();
    await dream.locator('#drsheet button[data-s=x]').click();
  }
  const social=await enter(page,'Angel.html');
  await social.waitForFunction(()=>window.AN?.S?.cfg && typeof window.AN.openSettings==='function');
  if (process.env.OFFLINE_THREADS==='1') await verifyReader(page,social,build);
  if (build) {
    const comparison=await page.evaluate(async()=>{
      const r=await fetch('/api/an/community/offline/slots',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({durationMin:60})});
      return [typeof YWAngel.clubSlots,r.status,(await r.json()).error];
    });
    assert.deepEqual(comparison.slice(0,2),['function',403]);
    assert.match(comparison[2],/社團活動/);
    await social.evaluate(()=>AN.openSettings());
    const visits=social.locator('button[data-k="participate"]');
    assert.equal(await visits.getAttribute('aria-checked'),'false');
    await visits.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).participate===true);
    await visits.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).participate===false);
    assert.ok(await page.evaluate(()=>!!YWVecMemApp.db.get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='an_visits'")));
    const world=social.locator('button[data-k="world"]'), actors=social.locator('button[data-k="worldActors"]');
    assert.equal(await world.getAttribute('aria-checked'),'false');
    assert.equal(await actors.getAttribute('aria-checked'),'false');
    await world.click();
    await social.waitForFunction(()=>AN.S.cfg.world===true && !AN.S.cfg.worldActors);
    await actors.click();
    await social.waitForFunction(()=>AN.S.cfg.worldActors===true);
    await world.click();
    await social.waitForFunction(()=>!AN.S.cfg.world && !AN.S.cfg.worldActors);
    assert.equal(await actors.getAttribute('aria-checked'),'false');
    assert.ok(await page.evaluate(()=>!!YWVecMemApp.db.get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='an_world'")));
    const sw=social.locator('button[data-k="soul"]');
    assert.equal(await sw.getAttribute('aria-checked'),'false');
    await sw.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).soul===true);
    await sw.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).soul===false);
  }
  const clock=await enter(page,'Clock.dc.html');
  await clock.waitForFunction(label=>!!window.WOS?.instance()?.state?.alarms?.some(x=>x.label===label && !x.on),label);
  await back(page);
  return {roles:2,dream:true,angel:true,alarms:alarms.length,files:hashes?Object.fromEntries(files.map((k,i)=>[k,hashes[i]])):{}};
}
