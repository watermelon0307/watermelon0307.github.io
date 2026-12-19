import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
await withAngel(async page=>{
  const start=await page.evaluate(async ()=>{
    const db=YWVecMemApp.db;
    db.tx(()=>{
      angelAdd('s1',{emotion:{showMood:false}});
      angelAdd('s2',{},'自訂內容','create');
      angelAdd('s3',{autoOff:{share:true}});
      angelAdd('s4',{autoOff:{moments:true}});
      angelAdd('s5',{rel:{restrict:{proactive:false}}});
      angelAdd('s6',{growth:{enabled:true,startRelation:'stranger'}});
      angelAdd('s7',{rel:{unfollow:true}});
      angelAdd('s8',{proactiveOff:true});
      angelAdd('s9',{});
      angelAdd('s10',{});
      angelAdd('s11',{emotion:{off:true}});
      angelAdd('s12',{});
      db.run("INSERT INTO footprints(id,character_id,kind,title,detail,src,created_at) VALUES('fp_art_s1_a','s1','artifact','PRIVATE_TITLE','PRIVATE_DETAIL','ai',?)",sim.now);
      db.run("INSERT INTO footprints(id,character_id,kind,title,detail,src,created_at) VALUES('fp_life_s1_a','s1','life','攝影 PRIVATE_TITLE','PRIVATE_DETAIL','ai',?)",sim.now);
    });
    await api('characters/s1/state');
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/block',{target:'s9',kind:'block'});
    await api('an/block',{target:'s10',kind:'mute'});
    const c=await api('an/cfg',{freq:'normal',ai:false});
    window.posts=()=>db.all("SELECT author,kind,text,basis FROM an_posts WHERE author GLOB 's[0-9]*' ORDER BY author,kind");
    const t=await api('an/tick',{});
    return {soul:c.soul,t,posts:posts(),calls:sim.calls};
  });
  assert.equal(start.soul,false);assert.equal(start.calls,0);
  assert.deepEqual(start.posts,[],'舊設定第一次開啟不會公開生活');
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=page.frameLocator('iframe[src*="Angel.html"]').last();
  await f.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first().click();
  const sw=f.locator('[data-k="soul"]');
  assert.equal(await sw.getAttribute('aria-checked'),'false');
  await sw.click();
  await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).soul===true);
  const allowed=await page.evaluate(async ()=>{
    for(let i=0;i<3;i++) await api('an/tick',{});
    return {posts:posts(),calls:sim.calls};
  });
  assert.equal(allowed.calls,0);
  assert.doesNotMatch(JSON.stringify(allowed),/PRIVATE_|心情/);
  assert.deepEqual(allowed.posts.map(x=>[x.author,x.kind,x.text]),[
    ['s1','post','今天的生活紀錄：完成作品、攝影。'],['s1','story','現在：閱讀與寫作'],
    ['s12','story','現在：閱讀與寫作'],['s2','story','現在：創作']
  ]);
  await sw.click();
  await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).soul===false);
  const later=await page.evaluate(async ()=>{
    sim.now+=4*36e5;
    YWVecMemApp.db.run("UPDATE an_accounts SET habit='{}' WHERE id='s1'");
    await api('an/tick',{});
    return posts();
  });
  assert.deepEqual(later,allowed.posts);
  console.log('✓ 升級預設關閉。手動同意才公開類別；足跡標題、內心、地點不公開，隱藏心情生效，撤回後舊文保留。');
});
