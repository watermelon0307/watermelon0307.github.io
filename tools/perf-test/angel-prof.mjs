// 角色主頁（N7）：真的瀏覽器裡打開你的角色的 ANGEL.NET 主頁（AN.page：封面用 TA 的頭像、精選、貼文／關係／最近），
// 「生命檔案」打開那一位角色的 LifeFile（已經開著時換成這一位）、「TA 的手機」上鎖時照原本的規則先看到鎖定畫面和「向 TA 申請查看」、
// 「和 TA 聊天」打開聊天；編輯主頁（換配色封面、挑精選）寫進 an:prof；不是你的角色照實說沒有出口、沒有編輯；an:open 深連結打開的也是新版面。
// 由 tools/perf-test/angel.mjs 的 verifyAngel 呼叫（PERF_ONLY=angel node tools/perf-test/perf.mjs）。
// 手機 390×844、平板 820×1180（淺色、深色）截圖；按鈕至少 44px、沒有橫向捲動、文字沒有他／她（「其他」不算）。
import assert from 'node:assert/strict';

export async function verifyProf({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(350); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const db=(sql,...a)=>p.evaluate(([sql,a])=>YWVecMemApp.db.all(sql,...a),[sql,a]);
  const night=on=>f.evaluate(on=>{ try { if(on) localStorage.setItem('warmth.ui.tone','night'); else localStorage.removeItem('warmth.ui.tone'); } catch(e) {} window.dispatchEvent(new StorageEvent('storage',{key:'warmth.ui.tone'})); return document.documentElement.classList.contains('wk-night'); },on);
  const topPage=()=>p.evaluate(()=>document.querySelector('.wos-win.top')?.getAttribute('data-page')||'');
  async function topFrame(name) {
    for (let i=0;i<150;i++) {
      for (const fr of p.frames()) {
        if (fr.url().indexOf('/os/'+name)<0) continue;
        const el=await fr.frameElement().catch(()=>null);
        if (el && await el.evaluate(n=>!!n.closest('.wos-win.top')).catch(()=>false)) return fr;
      }
      await wait(100);
    }
    throw new Error('沒有打開 '+name);
  }
  async function backToAngel() {
    for (let i=0;i<5 && await topPage()!=='Angel';i++) { await p.evaluate(()=>WarmthOS.back()); await wait(1100); }
    assert.equal(await topPage(),'Angel','回到 ANGEL.NET');
  }
  // 看得到的按鈕都至少 44px；沒有橫向捲動；文字沒有他／她
  const fit=sel=>f.evaluate(sel=>{
    const b=document.querySelector(sel), d=document.documentElement;
    const small=[...b.querySelectorAll('button, input, textarea')].filter(x=>x.offsetParent && (x.offsetHeight<44 || (x.tagName==='BUTTON' && x.offsetWidth<44)) && !x.closest('.an-post'))
      .map(x=>(x.textContent||x.id||x.getAttribute('aria-label')||'').trim().slice(0,20)+' '+x.offsetWidth+'×'+x.offsetHeight);
    return {small,over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText.replace(/其他/g,''))};
  },sel);
  const ok=async(sel,label)=>{ const m=await fit(sel); assert.deepEqual(m.small,[],label+'：按鈕至少 44px'); assert.ok(!m.over && !m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  const sheet='#ansheet:not([hidden]) .an-sh-b';

  // 兩位你的角色：晚晴（手機上鎖、有頭像）、書遠（沒有頭像）
  const AV=await f.evaluate(()=>{const c=document.createElement('canvas');c.width=48;c.height=48;const g=c.getContext('2d');const l=g.createLinearGradient(0,0,48,48);l.addColorStop(0,'#3d5a80');l.addColorStop(1,'#ee6c4d');g.fillStyle=l;g.fillRect(0,0,48,48);return c.toDataURL('image/png');});
  const mk=async(name,data,avatar)=>{ const r=await api(p,'/api/characters',{body:{name,avatar,data:Object.assign({age:26,relation:'朋友',occupation:'書店店員',persona:'安靜、愛看書',likes:['散步'],growth:{enabled:false},privacyLock:{phone:false,diary:false}},data||{})}}); assert.equal(r.status,200,JSON.stringify(r.body)); return r.body.id||r.body.character?.id; };
  const wq=await mk('晚晴',{privacyLock:{phone:true,diary:false}},AV), sy=await mk('書遠',{});
  assert.ok(wq && sy,'建立了兩位角色');
  assert.equal((await api(p,'/api/an/tick',{body:{sync:true,syncOnly:true}})).status,200);
  const acc=await db('SELECT id, mine, active, avatar IS NOT NULL AS av FROM an_accounts WHERE id IN (?,?) ORDER BY name',wq,sy);
  assert.ok(acc.length===2 && acc.every(a=>a.mine===1 && a.active===1),'兩位都是你的角色帳號：'+JSON.stringify(acc));
  // 晚晴的兩則 AI 貼文（一則 3 個讚、一則 1 個讚），和兩個不是你角色的帳號
  await p.evaluate(([wq])=>{ const d=YWVecMemApp.db, now=Date.now();
    d.tx(()=>{
      d.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,created_at) VALUES('n7p1',?,'post','今天在書店整理了一整排舊詩集。','ai','public',?)",wq,now-3*36e5);
      d.run("INSERT INTO an_posts(id,author,kind,text,gen,vis,created_at) VALUES('n7p2',?,'post','傍晚的雨停了，河堤很安靜。','ai','public',?)",wq,now-2*36e5);
      for (const a of ['x1','x2','x3']) d.run("INSERT INTO an_reacts(post,actor,kind,created_at) VALUES('n7p1',?,'like',?)",a,now);
      d.run("INSERT INTO an_reacts(post,actor,kind,created_at) VALUES('n7p2','x1','like',?)",now);
      d.run("INSERT OR IGNORE INTO an_accounts(id,kind,tag,name,handle,avatar,bio,interests,style,habit,ai,mine,family,active,created_at,updated_at) VALUES('npc:e2e_n7','npc','新霓市居民','路燈','e2en7npc',NULL,'','[]','','{}',1,0,0,1,?,?)",now,now);
      d.run("INSERT OR IGNORE INTO an_accounts(id,kind,tag,name,handle,avatar,bio,interests,style,habit,ai,mine,family,active,created_at,updated_at) VALUES('e2e_n7_off','official','官方角色','遠山','e2en7off',NULL,'','[]','','{}',1,0,0,1,?,?)",now,now);
    }); },[wq]);

  // ---- 打開晚晴的主頁 ----
  await close();
  await f.evaluate(id=>AN.openProfile(id),wq);
  await f.waitForFunction(()=>/晚晴/.test(document.querySelector('#ansheet .an-page.an-prof .an-page-t h3')?.textContent||''));
  let s=await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-page');return {
    cover:b.querySelector('.an-cover')?.className, img:!!b.querySelector('.an-cover.av img[src^="data:image/png"]'),
    gos:[...b.querySelectorAll('.an-pf-go')].map(x=>[x.dataset.go,x.textContent.trim(),x.offsetHeight>=44]),
    feat:[...b.querySelectorAll('.an-pf-feat .an-post')].map(x=>x.dataset.post), featBy:b.querySelector('.an-pf-feat')?.dataset.feat, featSub:b.querySelector('.an-pf-feat .an-sec small')?.textContent,
    gen:b.querySelector('.an-pf-feat .an-post')?.innerText||'', edit:!!b.querySelector('.an-pf-feat [data-op=prof]'),
    tabs:[...b.querySelectorAll('.an-ptabs button')].map(x=>x.textContent), acts:[...b.querySelectorAll('.an-page-acts button')].map(x=>x.textContent),
    note:b.querySelector('.an-pf-gonote')?.textContent||''};});
  assert.ok(/\ban-cover\b.*\bimg\b.*\bav\b/.test(s.cover) && s.img,'封面是 TA 既有的頭像（放大、模糊），不是生成的：'+s.cover);
  assert.deepEqual(s.gos,[['life','生命檔案',true],['phone','TA 的手機',true],['chat','和 TA 聊天',true]],'你的角色：生命檔案、TA 的手機、和 TA 聊天三個出口，至少 44px');
  assert.match(s.note,/上鎖時，打開後要先問過 TA/);
  assert.deepEqual([s.feat,s.featBy],[['n7p1'],'likes'],'精選＝最近 7 天最多讚的那一則（真的讚數）');
  assert.match(s.featSub,/最多讚 · 依資料整理/);
  assert.match(s.gen,/AI 生成/,'精選的貼文照舊標「AI 生成」');
  assert.ok(s.edit,'你的角色有「編輯主頁」');
  assert.deepEqual(s.tabs.map(x=>x.replace(/\d+$/,'')),['貼文','TA 的關係','最近'],'AN.page 的三個分頁');
  assert.deepEqual(s.acts.map(x=>x.replace('已追蹤','追蹤')),['追蹤','靜音','封鎖'],'追蹤（你的角色一開始就是已追蹤）、靜音、封鎖照舊');
  await ok(sheet,'角色主頁');
  await snap('angel-prof-phone');
  console.log('✓ 你的角色的主頁用 AN.page：頭像當封面、三個出口、最多讚的精選（依資料整理）、三個分頁');

  // ---- 「生命檔案」：打開這一位的 LifeFile ----
  await f.click('#ansheet .an-pf-go[data-go=life]');
  let lf=await topFrame('LifeFile.html');
  await lf.waitForFunction(()=>/晚晴/.test(document.querySelector('.lf-cv-n h2')?.textContent||''),null,{timeout:30000});
  assert.equal(await topPage(),'LifeFile');
  console.log('✓ 從角色主頁點「生命檔案」：打開晚晴的生命檔案');
  await shot(p,'angel-prof-lifefile');
  await backToAngel();
  assert.ok(await f.evaluate(()=>AN.sheetOpen() && /晚晴/.test(document.querySelector('#ansheet .an-page-t h3')?.textContent||'')),'返回：回到晚晴的主頁');
  // 生命檔案已經開著（外殼留著那一頁）：從書遠的主頁點，換成書遠
  await close();
  await f.evaluate(id=>AN.openProfile(id),sy);
  await f.waitForFunction(()=>/書遠/.test(document.querySelector('#ansheet .an-page.an-prof .an-page-t h3')?.textContent||''));
  s=await f.evaluate(()=>({cover:document.querySelector('#ansheet .an-cover')?.className,feat:!!document.querySelector('#ansheet .an-pf-feat .an-post'),hint:document.querySelector('#ansheet .an-pf-feat .an-hint')?.textContent||''}));
  assert.ok(!/\bav\b/.test(s.cover),'沒有頭像：封面用帳號顏色（不放壞圖）');
  assert.ok(!s.feat && /還沒有人按讚/.test(s.hint),'沒有讚：沒有自動精選，照實說並說可以自己挑');
  await f.click('#ansheet .an-pf-go[data-go=life]');
  lf=await topFrame('LifeFile.html');
  await lf.waitForFunction(()=>/書遠/.test(document.querySelector('.lf-cv-n h2')?.textContent||''),null,{timeout:30000});
  console.log('✓ 生命檔案已經開著時：換成這一位（書遠）');
  await backToAngel();

  // ---- 「TA 的手機」：晚晴的手機上鎖 → 照原本的規則，先看到鎖定畫面和「向 TA 申請查看」 ----
  await close();
  await f.evaluate(id=>AN.openProfile(id),wq);
  await f.waitForSelector('#ansheet .an-pf-go[data-go=phone]');
  await f.click('#ansheet .an-pf-go[data-go=phone]');
  const tp=await topFrame('TaPhone.html');
  await tp.waitForSelector('.tp-lock',{timeout:30000});
  const lock=await tp.evaluate(()=>({ask:document.querySelector('[data-a="ask"]')?.textContent||'',text:document.body.innerText,apps:document.querySelectorAll('.tp-appic').length}));
  assert.match(lock.ask,/向 TA 申請查看/,'上鎖：要先問 TA');
  assert.ok(/要先問過 TA/.test(lock.text) && /晚晴/.test(lock.text) && lock.apps===0,'鎖定畫面，沒有任何 App 內容');
  console.log('✓ 手機鎖住時點「TA 的手機」：照既有規則先看到鎖定畫面、「向 TA 申請查看」');
  await shot(p,'angel-prof-taphone-locked');
  await backToAngel();

  // ---- 「和 TA 聊天」：打開聊天 ----
  await f.waitForSelector('#ansheet .an-pf-go[data-go=chat]');
  await f.click('#ansheet .an-pf-go[data-go=chat]');
  for (let i=0;i<60 && await topPage()!=='Main';i++) await wait(150);
  assert.equal(await topPage(),'Main','「和 TA 聊天」打開聊天');
  const conv=await db("SELECT id FROM conversations WHERE type='direct' AND members=?",JSON.stringify([wq]));
  assert.equal(conv.length,1,'和晚晴的聊天室（既有的那一間，沒有多開）');
  console.log('✓ 「和 TA 聊天」打開和晚晴的聊天');
  await backToAngel();

  // ---- 編輯主頁：換配色封面、挑兩則精選 ----
  if (!await f.evaluate(()=>AN.sheetOpen())) { await f.evaluate(id=>AN.openProfile(id),wq); }
  await f.waitForSelector('#ansheet .an-pf-feat [data-op=prof]');
  await f.click('#ansheet .an-pf-feat [data-op=prof]');
  await f.waitForSelector(sheet+' .an-pf-pick');
  s=await f.evaluate(()=>({h:document.querySelector('#ansheet .an-sh-h h2').textContent,covers:[...document.querySelectorAll('#ansheet .an-sw-o')].map(x=>[x.getAttribute('aria-label'),x.getAttribute('aria-checked')]),posts:[...document.querySelectorAll('#ansheet [data-post]')].map(x=>x.dataset.post)}));
  assert.equal(s.h,'編輯 晚晴 的主頁');
  assert.deepEqual(s.covers.slice(0,2),[['TA 的頭像','true'],['帳號的顏色','false']],'封面選項：TA 的頭像（預設）、帳號的顏色、四組配色');
  assert.equal(s.covers.length,6);
  assert.deepEqual(s.posts.slice(0,2),['n7p2','n7p1'],'精選從 TA 最近的貼文裡挑');
  await ok(sheet,'編輯主頁');
  await snap('angel-prof-edit-phone');
  await f.click('#ansheet .an-sw-o[aria-label="純色：薄荷綠"]');
  await f.click('#ansheet [data-post=n7p2]'); await f.click('#ansheet [data-post=n7p1]');
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet [data-fh]').textContent),/現在選了 2 則/);
  assert.ok(await f.evaluate(()=>/\bsolid\b/.test(document.querySelector('#ansheet [data-prev] .an-cover').className)),'預覽跟著換成純色');
  await f.click('#ansheet [data-save]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-pf-feat')?.dataset.feat==='you');
  s=await f.evaluate(()=>({feat:[...document.querySelectorAll('#ansheet .an-pf-feat .an-post')].map(x=>x.dataset.post),sub:document.querySelector('#ansheet .an-pf-feat .an-sec small')?.textContent,cover:document.querySelector('#ansheet .an-cover').className}));
  assert.deepEqual(s.feat,['n7p2','n7p1'],'主頁照你挑的順序放精選');
  assert.equal(s.sub,'你挑的');
  assert.ok(/\bsolid\b/.test(s.cover),'封面換成純色');
  const set=(await db("SELECT value FROM settings WHERE key='an:prof'"))[0];
  const pv=JSON.parse(set.value).chars[wq];
  assert.deepEqual([pv.cover,pv.feat,pv.rev],[{kind:'color',i:2},['n7p2','n7p1'],1],'寫進設定 an:prof（只有這一位）');
  // 另一個視窗用舊的 rev 存：409，不蓋掉
  const stale=await api(p,'/api/an/account/'+encodeURIComponent(wq)+'/prof',{body:{rev:0,feat:[]}});
  assert.equal(stale.status,409,'舊的 rev：409');
  // 不是你的角色：API 403
  assert.equal((await api(p,'/api/an/account/npc%3Ae2e_n7/prof',{body:{rev:0,feat:[]}})).status,403,'不是你的角色不能設定（403）');
  assert.equal((await api(p,'/api/an/account/nobody_n7/prof',{body:{rev:0,feat:[]}})).status,404,'找不到的帳號 404');
  await snap('angel-prof-featured-phone');
  console.log('✓ 編輯主頁：換純色封面、挑兩則精選，存進 an:prof；舊的 rev 409、不是你的角色 403');

  // ---- 不是你的角色：照實說沒有出口、沒有編輯 ----
  for (const [id,re] of [['npc:e2e_n7',/新霓市的居民/],['e2e_n7_off',/TA 還不是你的角色/]]) {
    await close();
    await f.evaluate(id=>AN.openProfile(id),id);
    await f.waitForSelector('#ansheet .an-page.an-prof');
    s=await f.evaluate(()=>({go:document.querySelectorAll('#ansheet .an-pf-go').length,edit:!!document.querySelector('#ansheet [data-op=prof]'),why:document.querySelector('#ansheet .an-pf-nogo')?.textContent||''}));
    assert.ok(s.go===0 && !s.edit && re.test(s.why),id+'：沒有出口、沒有編輯，照實說為什麼：'+s.why);
    await ok(sheet,'不是你的角色的主頁');
  }
  await snap('angel-prof-other');
  console.log('✓ 不是你的角色（新霓市居民、還沒加入的官方角色）：沒有假的按鈕，照實說為什麼');

  // ---- 深連結（an:open → wos:shown）打開的也是新的角色主頁 ----
  await close();
  await f.evaluate(id=>{ sessionStorage.setItem('an:open',JSON.stringify({account:id,t:Date.now()})); document.dispatchEvent(new Event('wos:shown')); },wq);
  await f.waitForFunction(()=>/晚晴/.test(document.querySelector('#ansheet .an-page.an-prof .an-page-t h3')?.textContent||'') && !!document.querySelector('#ansheet .an-pf-go'));
  console.log('✓ 深連結 an:open { account } 打開晚晴的新版主頁');

  // ---- 平板 820×1180、深色 ----
  await p.setViewportSize({width:820,height:1180}); await wait(600);
  await close();
  await f.evaluate(id=>AN.openProfile(id),wq);
  await f.waitForSelector('#ansheet .an-page.an-prof .an-pf-go, #anaside .an-page.an-prof .an-pf-go');
  const where=await f.evaluate(()=>document.querySelector('#anaside:not([hidden]) .an-page')?'#anaside .an-sh-b':'#ansheet .an-sh-b');
  await ok(where,'平板角色主頁');
  await snap('angel-prof-tablet');
  assert.ok(await night(true),'切到深色');
  await wait(400);
  await snap('angel-prof-tablet-night');
  await f.click(where.split(' ')[0]+' .an-pf-feat [data-op=prof]');
  await f.waitForSelector(sheet+' .an-pf-pick');
  await ok(sheet,'平板編輯主頁');
  await snap('angel-prof-edit-tablet-night');
  await night(false);
  await p.setViewportSize({width:390,height:844}); await wait(600);
  await close();
  // 手機深色（頭像封面在深色裡壓暗）
  await f.evaluate(id=>AN.openProfile(id),sy);
  await night(true); await wait(400);
  await f.evaluate(id=>AN.openProfile(id),wq);
  await f.waitForSelector('#ansheet .an-page.an-prof');
  await snap('angel-prof-phone-night');
  await night(false);
  await close();
  console.log('✓ 平板 820×1180、深色：按鈕 44px、沒有橫向捲動，截圖');
}
