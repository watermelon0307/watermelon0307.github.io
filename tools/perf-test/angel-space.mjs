// 我的空間（N4）：真的瀏覽器裡改簡介、帳號名稱、興趣、封面（純色、相簿的照片）、主題色；草稿；從舊版 ANGEL.NET 帶入（按了才寫）。
// 置頂與區塊（N5，verifyPins）：從貼文「⋯」置頂、滿 3 則被拒、刪掉的照實說並能拿掉、調整區塊（上移／開關）、最近互動只列真的紀錄。
// 訪客預覽與單則可見範圍（N6，verifyPreview）：公開訪客／熟人／指定角色各看得到的和後端（YWAngel.seenBy）逐則一致、唯讀、翻頁帶 as；
//   從預覽改一則成「只有自己」（先確認、照實說之前的回應會留著）→ 預覽、角色的 ctxFor 都讀不到；「⋯」改回公開；別人的貼文 403。
// 由 tools/perf-test/angel.mjs 的 verifyAngel 呼叫（PERF_ONLY=angel node tools/perf-test/perf.mjs）。
// 手機 390×844、平板 820×1180，淺色和深色都截圖；按鈕至少 44px、沒有橫向捲動、文字沒有他／她。
import assert from 'node:assert/strict';

export async function verifySpace({p,api,f,shot}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const snap=async name=>{ await f.evaluate(()=>document.getElementById('antoast').classList.remove('on')); await wait(350); await shot(p,name); };
  const close=()=>f.evaluate(()=>{AN.closeSheet(true,true);AN.closeAside();});
  const night=on=>f.evaluate(on=>{ try { if(on) localStorage.setItem('warmth.ui.tone','night'); else localStorage.removeItem('warmth.ui.tone'); } catch(e) {} window.dispatchEvent(new StorageEvent('storage',{key:'warmth.ui.tone'})); return document.documentElement.classList.contains('wk-night'); },on);
  // 抽屜裡看得到的按鈕、輸入框都至少 44px；沒有橫向捲動；文字沒有他／她
  const fit=()=>f.evaluate(()=>{
    const b=document.querySelector('#ansheet:not([hidden]) .an-sh-b'), d=document.documentElement;
    const small=[...b.querySelectorAll('button, input:not([type=file]), textarea')].filter(x=>x.offsetParent && (x.offsetHeight<44 || (x.tagName==='BUTTON' && x.offsetWidth<44)) && !x.closest('.an-post'))
      .map(x=>(x.textContent||x.id||x.getAttribute('aria-label')||'').trim().slice(0,20)+' '+x.offsetWidth+'×'+x.offsetHeight);
    return {small,over:b.scrollWidth>b.clientWidth+1,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText)};
  });
  const ok=(m,label)=>{ assert.deepEqual(m.small,[],label+'：按鈕、輸入框至少 44px'); assert.ok(!m.over && !m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  // 一張真的小圖（瀏覽器自己畫的 PNG），給上傳封面用
  const PNG=Buffer.from((await f.evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=40;const g=c.getContext('2d');const l=g.createLinearGradient(0,0,64,40);l.addColorStop(0,'#2b3a55');l.addColorStop(1,'#d9a7a0');g.fillStyle=l;g.fillRect(0,0,64,40);return c.toDataURL('image/png');})).split(',')[1],'base64');
  const head=()=>f.evaluate(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent);

  // 舊版 ANGEL.NET 的「我的主頁」寫過帳號名稱和簡介（走舊版真的路由）
  const old=await api(p,'/api/angel/me',{method:'PUT',body:{name:'小雨',handle:'rainy_e2e',bio:'舊版寫的自我介紹：喜歡雨天'}});
  assert.equal(old.status,200,JSON.stringify(old.body));
  const before=await api(p,'/api/an/space');
  assert.equal(before.status,200);
  assert.ok(before.body.legacy && before.body.legacy.handle==='rainy_e2e','舊版有資料、這裡還空著 → 給帶入：'+JSON.stringify(before.body.legacy));
  assert.equal(before.body.space.rev,0,'打開我的空間不會自動寫入');
  const def=before.body.account.handle;

  await close();
  await f.click('#anme');
  await f.waitForSelector('#ansheet .an-page[data-key=me] .an-sp-legacy');
  let s=await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');return {sub:b.querySelector('.an-page-t .an-sub').textContent,card:b.querySelector('.an-sp-legacy').innerText,
    acts:[...b.querySelectorAll('.an-page-acts button')].map(x=>[x.textContent,x.dataset.op,x.offsetHeight])};});
  assert.ok(s.sub.includes(def) && !s.sub.includes('rainy_e2e'),'還沒按：帳號名稱還是原本的 '+s.sub);
  assert.match(s.card,/@rainy_e2e/); assert.match(s.card,/按了才會帶入/);
  assert.deepEqual(s.acts.map(x=>[x[0],x[1]]),[['編輯','edit'],['發一則動態','compose']],'兩個動作都是真的：編輯、發文');
  assert.ok(s.acts.every(x=>x[2]>=44));
  ok(await fit(),'我的空間（舊版帶入）');
  await snap('angel-space-legacy-phone');
  await f.click('#ansheet [data-op=import]');
  await f.waitForFunction(()=>{const b=document.querySelector('#ansheet .an-sh-b');return b && !b.querySelector('.an-sp-legacy') && /rainy_e2e/.test(b.querySelector('.an-page-t .an-sub')?.textContent||'');});
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet .an-page .an-bio').textContent),/舊版寫的自我介紹/);
  console.log('✓ 從舊版 ANGEL.NET 帶入：沒按之前不寫、按了帳號名稱和簡介才換上、卡片收起來');

  // 編輯抽屜：疊在我的空間上
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector('#an-sp-bio');
  assert.equal(await head(),'編輯我的空間');
  assert.equal(await f.inputValue('#an-sp-h'),'rainy_e2e');
  ok(await fit(),'編輯抽屜');
  await snap('angel-space-edit-phone');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');b.scrollTop=b.scrollHeight;});
  await snap('angel-space-edit-phone-bottom');
  await f.evaluate(()=>{document.querySelector('#ansheet .an-sh-b').scrollTop=0;});
  // 不合格的帳號名稱：說原因、不能存
  await f.fill('#an-sp-h','ab');
  let e=await f.evaluate(()=>({save:document.querySelector('[data-save]').disabled,hint:document.querySelector('[data-hh]').textContent,inv:document.getElementById('an-sp-h').getAttribute('aria-invalid')}));
  assert.ok(e.save && /3～16/.test(e.hint) && e.inv==='true','帳號名稱太短：說明規則、不能存 '+JSON.stringify(e));
  await f.fill('#an-sp-h','Yu.E2E');
  await f.fill('#an-sp-bio','喜歡夜裡散步，拍路燈和貓。');
  await f.fill('#an-sp-i','攝影、夜景 貓');
  await f.click('.an-sw-o[data-g=cover][data-v=c1]');
  await f.click('.an-sw-o[data-g=accent][data-v="2"]');
  e=await f.evaluate(()=>({prev:!!document.querySelector('[data-prev] .an-cover.solid'),acc:document.querySelector('[data-prev]').classList.contains('has-acc'),chips:[...document.querySelectorAll('[data-prev] .an-chip')].map(x=>x.textContent),
    checked:[...document.querySelectorAll('.an-sw-o[aria-checked=true]')].map(x=>x.dataset.g+':'+x.dataset.v)}));
  assert.ok(e.prev && e.acc,'預覽馬上換成純色封面和主題色');
  assert.deepEqual(e.chips,['攝影','夜景','貓']);
  assert.deepEqual(e.checked,['cover:c1','accent:2']);
  // 草稿：關掉再打開，接著改
  await p.evaluate(()=>WarmthOS.back()); await wait(500);
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間');
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector('#an-sp-bio');
  e=await f.evaluate(()=>({note:document.querySelector('[data-dn]')?.textContent||'',bio:document.getElementById('an-sp-bio').value,h:document.getElementById('an-sp-h').value,
    checked:[...document.querySelectorAll('.an-sw-o[aria-checked=true]')].map(x=>x.dataset.g+':'+x.dataset.v)}));
  assert.match(e.note,/接著上次沒儲存的修改/);
  assert.equal(e.bio,'喜歡夜裡散步，拍路燈和貓。'); assert.equal(e.h,'Yu.E2E');
  assert.deepEqual(e.checked,['cover:c1','accent:2'],'封面和主題色也在草稿裡');
  ok(await fit(),'編輯抽屜（草稿）');
  console.log('✓ 編輯抽屜：預覽、帳號名稱規則、草稿關掉再打開還在');

  // 從相簿選照片：上傳後預覽拿到外殼給的 blob 圖
  await f.setInputFiles('#ansheet [data-file]',{name:'cover.png',mimeType:'image/png',buffer:PNG});
  await f.waitForFunction(()=>document.querySelector('.an-sw-o[data-v=img]')?.getAttribute('aria-checked')==='true' && document.querySelector('[data-prev] .an-cover.img img'));
  await f.waitForFunction(()=>/^blob:/.test(document.querySelector('[data-prev] .an-cover.img img')?.getAttribute('src')||''),null,{timeout:10000});
  assert.match(await f.evaluate(()=>document.querySelector('[data-ch]').textContent),/按「儲存」才會換上/);
  // 上傳失敗：照實說、封面維持原本的
  // 外殼的 WarmthOS.fetch 是凍結的，改攔外殼視窗的 fetch（WarmthOS.fetch 每次都呼叫它）
  await p.evaluate(()=>{ window.__hf=window.fetch; window.fetch=(u,o)=>u==='/api/upload'?Promise.resolve(new Response(JSON.stringify({error:'請上傳 5MB 以內的圖片'}),{status:400,headers:{'content-type':'application/json'}})):window.__hf(u,o); });
  await f.setInputFiles('#ansheet [data-file]',{name:'big.png',mimeType:'image/png',buffer:PNG});
  await f.waitForFunction(()=>/沒有上傳成功：請上傳 5MB 以內的圖片/.test(document.querySelector('[data-ch]').textContent));
  assert.equal(await f.evaluate(()=>document.querySelector('.an-sw-o[data-v=img]').getAttribute('aria-checked')),'true','失敗時封面還是剛剛那張');
  await p.evaluate(()=>{ window.fetch=window.__hf; delete window.__hf; });
  await f.click('[data-save]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間' && /yu\.e2e/.test(document.querySelector('#ansheet .an-page-t .an-sub')?.textContent||''));
  await f.waitForFunction(()=>/^blob:/.test(document.querySelector('#ansheet .an-page > .an-cover.img img')?.getAttribute('src')||''),null,{timeout:10000});
  s=await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-page');return {bio:b.querySelector('.an-bio').textContent,chips:[...b.querySelectorAll('.an-chips .an-chip')].map(x=>x.textContent),acc:b.classList.contains('has-acc'),
    post:document.querySelector('#ansheet .an-ppanel[data-tab=posts] .an-post .an-sub')?.textContent||''};});
  assert.equal(s.bio,'喜歡夜裡散步，拍路燈和貓。');
  assert.deepEqual(s.chips,['攝影','夜景','貓']);
  assert.ok(s.acc,'主題色套上');
  ok(await fit(),'我的空間（照片封面）');
  await snap('angel-space-photo-phone');
  const draft=await f.evaluate(()=>WOS.draftStore('angel-space',1024).get('edit'));
  assert.equal(draft,'','存好後草稿清掉');
  console.log('✓ 相簿的照片當封面（上傳失敗照實說）、儲存後個人頁馬上換上');

  // 換成純色封面，深色模式看一次
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector('#an-sp-bio');
  await f.click('.an-sw-o[data-g=cover][data-v=c1]');
  await f.click('[data-save]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間' && document.querySelector('#ansheet .an-page > .an-cover.solid'));
  await snap('angel-space-solid-phone');
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector('#an-sp-bio');
  await f.waitForFunction(()=>/^blob:/.test(document.querySelector('.an-sw-o[data-v=img] img')?.getAttribute('src')||''),null,{timeout:10000});
  assert.equal(await f.evaluate(()=>document.querySelector('[data-pick] span').textContent),'換一張照片','換成純色後，上次的照片還在、可以點回來');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');b.scrollTop=b.scrollHeight;});
  await snap('angel-space-edit-phone-bottom-photo');
  await p.evaluate(()=>WarmthOS.back()); await wait(500);
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間');
  assert.ok(await night(true),'切到深色');
  await wait(300);
  s=await f.evaluate(()=>{const c=getComputedStyle(document.querySelector('#ansheet .an-page .an-chip')), bg=getComputedStyle(document.querySelector('#ansheet .an-page > .an-cover')).backgroundColor;return {fg:c.color,bg:c.backgroundColor,cover:bg};});
  await snap('angel-space-solid-phone-dark');
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector('#an-sp-bio');
  ok(await fit(),'編輯抽屜（深色）');
  await snap('angel-space-edit-phone-dark');
  // 對比：興趣標籤的字和底色至少 4.5:1
  const lum=c=>{const m=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);});return 0.2126*m[0]+0.7152*m[1]+0.0722*m[2];};
  const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
  if(/^rgb/.test(s.bg) && /^rgb/.test(s.fg)) assert.ok(ratio(s.fg,s.bg)>=4.5,'深色模式興趣標籤對比 '+ratio(s.fg,s.bg).toFixed(2)+' '+JSON.stringify(s));
  // 別處改過（rev 不對）：不蓋掉，說明怎麼辦
  const now=await api(p,'/api/an/space');
  const other=await api(p,'/api/an/space',{body:{rev:now.body.space.rev,bio:'在另一個視窗改的'}});
  assert.equal(other.status,200);
  await f.fill('#an-sp-bio','這邊晚一步');
  await f.click('[data-save]');
  await f.waitForFunction(()=>/別的地方改過/.test(document.querySelector('[data-err]')?.textContent||''));
  assert.equal((await api(p,'/api/an/space')).body.space.bio,'在另一個視窗改的','沒有蓋掉另一邊的修改');
  await night(false);
  await close();
  console.log('✓ 純色封面、深色模式對比、別處改過時不蓋掉');

  // 平板 820×1180
  await p.setViewportSize({width:820,height:1180});
  await wait(600);
  await f.click('#anme');
  await f.waitForSelector('#ansheet .an-page[data-key=me]');
  ok(await fit(),'平板我的空間');
  await snap('angel-space-tablet');
  await f.click('#ansheet [data-op=edit]');
  await f.waitForSelector('#an-sp-bio');
  ok(await fit(),'平板編輯抽屜');
  await snap('angel-space-edit-tablet');
  await night(true); await wait(300);
  await snap('angel-space-edit-tablet-dark');
  await night(false);
  // 捨棄草稿（剛剛那份「這邊晚一步」）：回到存好的內容
  if(await f.$('[data-discard]')) { await f.click('[data-discard]'); assert.equal(await f.inputValue('#an-sp-bio'),'在另一個視窗改的'); }
  await close();
  await p.setViewportSize({width:390,height:844});
  await wait(600);
  console.log('✓ 平板：我的空間、編輯抽屜（淺色、深色）截圖');
  await verifyPins({p,api,f,shot,snap,close,night,fit,ok});
  await verifyPreview({p,api,f,snap,close,night,fit,ok});
}

// ---------- 置頂、區塊、最近互動（N5） ----------
async function verifyPins({p,api,f,snap,close,night,fit,ok}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const toast=()=>f.evaluate(()=>document.getElementById('antoast').textContent);
  const pinsNow=async()=>(await api(p,'/api/an/space')).body.space.pins;
  const openSpace=async()=>{ await close(); await f.click('#anme'); await f.waitForSelector('#ansheet .an-page[data-key=me] .an-sp-lay'); };
  const menuPin=async id=>{   // 貼文的「⋯」→ 置頂那一列
    await f.click('#ansheet .an-ppanel[data-tab=posts] .an-post[data-post="'+id+'"] [data-a=pmore]');
    await f.waitForSelector('#ansheet [data-op=pin]');
    const label=await f.evaluate(()=>document.querySelector('#ansheet [data-op=pin]').textContent);
    await f.click('#ansheet [data-op=pin]');
    return label;
  };
  assert.deepEqual(await pinsNow(),[],'一開始沒有置頂');
  await openSpace();
  assert.match(await f.evaluate(()=>document.querySelector('#ansheet .an-sp-pinhint')?.textContent||''),/置頂到我的空間/,'沒有置頂時說怎麼置頂（不是假按鈕，只是說明）');
  const ids=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-ppanel[data-tab=posts] .an-list > .an-post')].map(x=>x.dataset.post).slice(0,5));
  assert.equal(ids.length,5);
  assert.equal(await menuPin(ids[1]),'置頂到我的空間');
  await f.waitForSelector('#ansheet .an-sp-pins .an-post[data-post="'+ids[1]+'"]');
  assert.match(await toast(),/已置頂到我的空間/);
  assert.deepEqual(await pinsNow(),[ids[1]]);
  // 再置頂兩則（後端），滿 3 則後從畫面再置頂一則：被拒、照實說，舊的不被擠掉
  for(const id of [ids[2],ids[3]]) assert.equal((await api(p,'/api/an/space/pin',{body:{post:id}})).status,200);
  await openSpace();
  assert.equal(await f.evaluate(()=>document.querySelector('#ansheet .an-sp-pins .an-sec small').textContent),'3 / 3');
  assert.equal(await menuPin(ids[4]),'置頂到我的空間');
  await f.waitForFunction(()=>/最多置頂 3 則/.test(document.getElementById('antoast').textContent));
  assert.deepEqual(await pinsNow(),[ids[3],ids[2],ids[1]],'第 4 則被拒，原本的 3 則都還在');
  assert.equal(await f.evaluate(()=>document.querySelectorAll('#ansheet .an-sp-pins .an-post').length),3);
  // 置頂的那一則：「⋯」顯示「取消置頂」
  await f.click('#ansheet .an-sp-pins .an-post[data-post="'+ids[3]+'"] [data-a=pmore]');
  await f.waitForSelector('#ansheet [data-op=pin]');
  assert.equal(await f.evaluate(()=>document.querySelector('#ansheet [data-op=pin]').textContent),'取消置頂');
  await f.evaluate(()=>AN.closeSheet(true));
  await f.waitForSelector('#ansheet .an-page[data-key=me]');
  console.log('✓ 從貼文「⋯」置頂到我的空間；滿 3 則時再置頂被拒、照實說，舊的不被擠掉；置頂的顯示「取消置頂」');

  // 最近互動：只列 AI 帳號真的按的讚和留言（直接寫進資料庫的兩筆，代表 tick 寫的紀錄）
  const ai=(await api(p,'/api/an/people')).body.people.find(x=>x.ai && !x.sys && x.block!=='block');
  assert.ok(ai,'有 AI 角色帳號');
  await p.evaluate(([who,a,b])=>{ const db=YWVecMemApp.db, t=Date.now();
    db.run("INSERT OR IGNORE INTO an_reacts(post, actor, kind, why, created_at) VALUES(?,?,'like','熟悉度 72',?)",a,who,t-60000);
    db.run("INSERT INTO an_comments(id, post, author, text, gen, created_at) VALUES('e2e_ai_cm',?,?,'這張的光線很溫柔','ai',?)",b,who,t-30000); },[ai.id,ids[2],ids[3]]);
  const truth=await p.evaluate(()=>{ const db=YWVecMemApp.db;
    return db.get("SELECT COUNT(*) n FROM an_reacts r JOIN an_posts p ON p.id=r.post JOIN an_accounts a ON a.id=r.actor WHERE p.author='me' AND p.deleted=0 AND r.kind='like' AND r.actor<>'me' AND a.ai=1 AND r.actor NOT IN (SELECT target FROM an_blocks WHERE kind='block')").n +
      db.get("SELECT COUNT(*) n FROM an_comments c JOIN an_posts p ON p.id=c.post JOIN an_accounts a ON a.id=c.author WHERE p.author='me' AND p.deleted=0 AND c.deleted=0 AND c.author<>'me' AND a.ai=1 AND c.author NOT IN (SELECT target FROM an_blocks WHERE kind='block')").n; });
  await openSpace();
  let r=await f.evaluate(()=>{ const b=document.querySelector('#ansheet [data-blk=recent]');
    return {sub:b.querySelector('.an-sec small').textContent,rows:[...b.querySelectorAll('.an-row')].map(x=>({t:x.innerText,ai:!!x.querySelector('.an-ai'),gen:x.querySelector('.an-gen')?.textContent,h:x.offsetHeight,id:x.dataset.id})),
      all:b.querySelector('[data-op=all]')?.textContent||''}; });
  assert.match(r.sub,/不是瀏覽紀錄/);
  assert.equal(r.rows.length,Math.min(3,truth),'區塊顯示最新 3 筆（資料庫裡 '+truth+' 筆）');
  assert.ok(r.rows.every(x=>x.ai && x.gen==='AI 生成' && x.h>=44),'每一列標 AI 帳號和「AI 生成」、至少 44px '+JSON.stringify(r.rows));
  assert.match(r.rows[0].t,/這張的光線很溫柔/,'最新的是那則留言');
  assert.match(r.rows[1].t,/理由：熟悉度 72/,'按讚附真的理由');
  if(truth>3) assert.match(r.all,new RegExp('看全部（'+Math.min(truth,12)+'）'));
  await f.click('#ansheet [data-blk=recent] .an-row');
  await f.waitForFunction(id=>document.querySelector('#ansheet .an-post[data-post="'+id+'"] .an-reply, #ansheet .an-reply'),ids[3]);
  await f.evaluate(()=>AN.closeSheet(true));
  await f.waitForSelector('#ansheet .an-page[data-key=me]');
  console.log('✓ 最近互動：只列 AI 帳號真的按讚和留言，每列標「AI 生成」、附理由，點了打開那則貼文');

  // 截圖：置頂＋區塊（手機淺色、深色）
  await f.evaluate(()=>{document.querySelector('#ansheet .an-sh-b').scrollTop=0;});
  ok(await fit(),'我的空間（置頂、區塊）');
  await snap('angel-space-pins-phone');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');b.scrollTop=document.querySelector('#ansheet [data-blk=favs]').offsetTop-60;});
  await snap('angel-space-blocks-phone');
  await night(true); await wait(300);
  await f.evaluate(()=>{document.querySelector('#ansheet .an-sh-b').scrollTop=0;});
  await snap('angel-space-pins-phone-dark');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');b.scrollTop=document.querySelector('#ansheet [data-blk=favs]').offsetTop-60;});
  await snap('angel-space-blocks-phone-dark');
  await night(false); await wait(300);

  // 在我的空間裡刪掉一則置頂的貼文：馬上重畫，不顯示、說有幾則，按了才從清單拿掉
  await openSpace();
  await f.click('#ansheet .an-sp-pins .an-post[data-post="'+ids[2]+'"] [data-a=pmore]');
  await f.waitForSelector('#ansheet [data-op=del]');
  await f.click('#ansheet [data-op=del]');
  await f.waitForSelector('#ansheet [data-ok]');
  await f.click('#ansheet [data-ok]');
  await f.waitForSelector('#ansheet .an-page[data-key=me] [data-pingone]');
  r=await f.evaluate(()=>({note:document.querySelector('#ansheet [data-pingone]')?.innerText||'',n:document.querySelectorAll('#ansheet .an-sp-pins .an-post').length}));
  assert.match(r.note,/有 1 則已經刪除/); assert.equal(r.n,2);
  assert.equal((await pinsNow()).length,3,'打開時不默默改清單');
  await snap('angel-space-pins-gone-phone');
  await f.click('#ansheet [data-op=pinclean]');
  await f.waitForFunction(()=>!document.querySelector('#ansheet [data-pingone]') && document.querySelectorAll('#ansheet .an-sp-pins .an-post').length===2);
  assert.deepEqual(await pinsNow(),[ids[3],ids[1]]);
  console.log('✓ 置頂的貼文刪掉了：照實說有幾則，按「從置頂拿掉」才改清單');

  // 調整區塊：最近互動移到最上面、關掉我的收藏
  await f.click('#ansheet [data-op=layout]');
  await f.waitForSelector('#ansheet .an-sp-lays .an-sp-lrow');
  ok(await fit(),'調整區塊');
  await snap('angel-space-layout-phone');
  for(let i=0;i<4;i++) await f.click('#ansheet .an-sp-lrow:nth-child('+(5-i)+') [data-mv="-1"]');
  r=await f.evaluate(()=>({order:[...document.querySelectorAll('#ansheet .an-sp-lrow b')].map(x=>x.textContent),focus:document.activeElement?.getAttribute('aria-label')||''}));
  assert.deepEqual(r.order,['最近互動','作品集','我的收藏','我加入的社群','我的活動']);
  assert.match(r.focus,/最近互動/,'焦點跟著移動的那一個');
  await f.click('#ansheet .an-sp-lrow:nth-child(3) [role=switch]');
  assert.equal(await f.evaluate(()=>document.querySelector('#ansheet .an-sp-lrow:nth-child(3) [role=switch]').getAttribute('aria-checked')),'false');
  await f.click('#ansheet [data-save]');
  await f.waitForFunction(()=>document.querySelector('#ansheet .an-sh-h h2')?.textContent==='我的空間' && document.querySelector('#ansheet .an-sp-blk[data-blk]:not([data-blk=pins])')?.dataset.blk==='recent');
  r=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-sp-blk[data-blk]')].map(x=>x.dataset.blk));
  assert.deepEqual(r.filter(x=>x!=='pins'),['recent','works','comms','events'],'順序照存的、收藏區塊不見了');
  assert.deepEqual((await api(p,'/api/an/space')).body.space.blocks,[{id:'recent',on:true},{id:'works',on:true},{id:'favs',on:false},{id:'comms',on:true},{id:'events',on:true}]);
  await snap('angel-space-layout-saved-phone');
  console.log('✓ 調整區塊：上移、開關（44px、焦點跟著走），存了之後順序照改、關掉的不顯示');

  // 平板：淺色、深色
  await close();
  await p.setViewportSize({width:820,height:1180}); await wait(600);
  await openSpace();
  ok(await fit(),'平板我的空間（置頂、區塊）');
  await snap('angel-space-pins-tablet');
  await night(true); await wait(300);
  await snap('angel-space-pins-tablet-dark');
  await f.click('#ansheet [data-op=layout]');
  await f.waitForSelector('#ansheet .an-sp-lays .an-sp-lrow');
  ok(await fit(),'平板調整區塊');
  await snap('angel-space-layout-tablet-dark');
  await night(false);
  await close();
  await p.setViewportSize({width:390,height:844}); await wait(600);
  console.log('✓ 平板：置頂、區塊、調整區塊（淺色、深色）截圖');
}

// ---------- 訪客預覽、單則可見範圍（N6） ----------
async function verifyPreview({p,api,f,snap,close,night,fit,ok}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const toast=()=>f.evaluate(()=>document.getElementById('antoast').textContent);
  const visOf=id=>p.evaluate(id=>YWVecMemApp.db.get('SELECT vis FROM an_posts WHERE id = ?',id)?.vis,id);
  // 後端那一套（allows）實際的答案：哪幾則是這位看的人看得到的
  const truth=(ids,as)=>p.evaluate(([ids,as])=>{ const db=YWVecMemApp.db; return ids.filter(id=>YWAngel.seenBy(db,db.get('SELECT * FROM an_posts WHERE id = ?',id),as,Date.now())); },[ids,as]);
  const shown=()=>f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-pv-posts .an-list > .an-post')].map(x=>x.dataset.post));
  const head=()=>f.evaluate(()=>document.querySelector('#ansheet .an-pvb-t b')?.textContent||'');
  const mk=async(text,vis)=>{ const r=await api(p,'/api/an/post',{body:{text,vis}}); assert.equal(r.status,200,JSON.stringify(r.body)); return r.body.id; };
  const pub=await mk('訪客預覽：公開的一則，大家都看得到','public');
  const fr=await mk('訪客預覽：熟人的一則，只給互相追蹤的','friends');
  const pr=await mk('訪客預覽：只有我看得到的一則','private');
  // 和一位角色互相追蹤：你從 ANGEL.NET 追蹤（真的路由），TA 追蹤你那一半直接寫關係（這份測試資料裡沒有角色追蹤你）
  let people=(await api(p,'/api/an/people')).body.people.filter(x=>!x.sys && x.block!=='block');
  let friend=people.find(x=>x.followed && x.followsMe);
  if(!friend) {
    friend=people[0];
    assert.ok(friend,'有角色帳號');
    assert.equal((await api(p,'/api/an/follow',{body:{target:friend.id,on:true}})).status,200);
    await p.evaluate(id=>YWVecMemApp.db.run("INSERT INTO an_ties(a,b,follow,fam,updated_at) VALUES(?, 'me', 1, 0.6, ?) ON CONFLICT(a,b) DO UPDATE SET follow = 1",id,Date.now()),friend.id);
    people=(await api(p,'/api/an/people')).body.people;
    assert.ok(people.find(x=>x.id===friend.id && x.followed && x.followsMe),'互相追蹤了');
  }

  // 1) 入口 → 公開訪客
  await close(); await f.click('#anme');
  await f.waitForSelector('#ansheet .an-page[data-key=me] [data-op=preview]');
  await f.click('#ansheet [data-op=preview]');
  await f.waitForSelector('#ansheet .an-pvtop .an-pvb');
  assert.match(await head(),/預覽：公開訪客 看到的樣子/);
  let r=await f.evaluate(()=>{ const b=document.querySelector('#ansheet .an-sh-b');
    return {seg:[...b.querySelectorAll('.an-pvseg button')].map(x=>[x.textContent,x.getAttribute('aria-pressed'),x.offsetHeight]),
      acts:b.querySelectorAll('.an-pv-posts [data-a=like], .an-pv-posts [data-a=pmore], .an-pv-posts [data-a=fav], .an-pv-posts [data-a=profile], .an-page-acts button, [data-op=edit], [data-op=layout]').length,
      ro:/預覽是唯讀的/.test(b.innerText), blocks:b.querySelectorAll('[data-blk=favs],[data-blk=recent],[data-blk=comms],[data-blk=events]').length,
      count:b.querySelector('.an-pvcount')?.innerText||'', more:!!b.querySelector('.an-pv-posts [data-a=page][data-as=public]')}; });
  assert.deepEqual(r.seg.map(x=>[x[0],x[1]]),[['公開訪客','true'],['熟人','false'],['指定角色','false']]);
  assert.ok(r.seg.every(x=>x[2]>=44),'換角度的分段 44px');
  assert.equal(r.acts,0,'預覽唯讀：沒有讚、收藏、⋯、編輯、調整區塊');
  assert.ok(r.ro && r.blocks===0,'標明唯讀；收藏、最近互動這些只屬於你的區塊不放');
  assert.match(r.count,/看得到/); assert.match(r.count,/只有自己/); assert.match(r.count,/則貼文裡，看得到/);
  let ids=await shown();
  assert.ok(ids.includes(pub) && !ids.includes(fr) && !ids.includes(pr),'公開訪客：只有公開那則，熟人、只有自己的不出現');
  assert.deepEqual(await truth(ids,'public'),ids,'畫面上的每一則，後端 seenBy(公開訪客) 都說看得到');
  const page1=(await api(p,'/api/an/feed?author=me&as=public')).body.posts.map(x=>x.id);
  assert.deepEqual(ids,page1,'和 /api/an/feed?author=me&as=public 第一頁一樣');
  ok(await fit(),'訪客預覽（公開訪客）');
  await snap('angel-preview-public-phone');
  // 翻頁：as 一起帶，接上的是唯讀的預覽卡，而且都是公開的
  if(r.more) {
    await f.click('#ansheet .an-pv-posts [data-a=page]');
    await f.waitForFunction(n=>document.querySelectorAll('#ansheet .an-pv-posts .an-list > .an-post').length>n,ids.length);
    const all=await shown(), extra=all.slice(ids.length);
    assert.ok(extra.length>0 && await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-pv-posts .an-list > .an-post')].every(x=>x.hasAttribute('data-pv') && !x.querySelector('[data-a=like]'))),'翻頁接上的也是唯讀預覽卡');
    assert.deepEqual(await truth(all,'public'),all,'翻頁的每一則也都是公開訪客看得到的');
    console.log('✓ 訪客預覽翻頁：帶 as，接上 '+extra.length+' 則，都是唯讀、都看得到');
  }
  await night(true); await wait(300);
  await f.evaluate(()=>{document.querySelector('#ansheet .an-sh-b').scrollTop=0;});
  await snap('angel-preview-public-phone-dark');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');const e=document.querySelector('#ansheet .an-pv-posts');b.scrollTop+=e.getBoundingClientRect().top-b.getBoundingClientRect().top-170;});
  await snap('angel-preview-public-phone-posts-dark');
  await f.evaluate(()=>{document.querySelector('#ansheet .an-sh-b').scrollTop=0;});
  await night(false); await wait(300);

  // 2) 熟人
  await f.click('#ansheet .an-pvseg [data-as=friends]');
  await f.waitForFunction(()=>/熟人 看到的樣子/.test(document.querySelector('#ansheet .an-pvb-t b')?.textContent||''));
  ids=await shown();
  assert.ok(ids.includes(pub) && ids.includes(fr) && !ids.includes(pr),'熟人：公開＋熟人，只有自己的不出現');
  assert.deepEqual(await truth(ids,'friends'),ids);
  console.log('✓ 訪客預覽：公開訪客、熟人看到的和後端 seenBy 逐則一致；唯讀（沒有讚、⋯、編輯），只屬於你的區塊不放');

  // 3) 指定角色（先打開生成，讓「和 TA 聊天時會帶上的」有內容；之後關回去）
  assert.equal((await api(p,'/api/an/cfg',{body:{freq:'low'}})).status,200);
  await f.click('#ansheet .an-pvseg [data-op=pick]');
  await f.waitForSelector('#ansheet [data-pick]');
  r=await f.evaluate(()=>[...document.querySelectorAll('#ansheet [data-pick]')].map(x=>({h:x.offsetHeight,t:x.innerText})));
  assert.ok(r.length && r.every(x=>x.h>=44) && r.some(x=>/互相追蹤/.test(x.t)),'挑角色：每列 44px，寫出互相追蹤與否');
  ok(await fit(),'挑角色');
  await f.click('#ansheet [data-pick="'+friend.id+'"]');
  await f.waitForFunction(n=>(document.querySelector('#ansheet .an-pvb-t b')?.textContent||'').includes(n),friend.name);
  r=await f.evaluate(()=>({rule:document.querySelector('#ansheet .an-pvb-t small').textContent,chat:document.querySelector('#ansheet .an-pvchat-b')?.innerText||'',seg:document.querySelector('#ansheet .an-pvseg [data-op=pick]').textContent}));
  assert.match(r.rule,/你們互相追蹤/);
  assert.equal(r.seg,friend.name,'分段上寫是哪位');
  assert.match(r.chat,/和 TA 聊天時會帶上的/); assert.match(r.chat,/依資料整理/);
  const ctx=await p.evaluate(id=>YWAngel.ctxLines(YWVecMemApp.db,id,Date.now()),friend.id);
  const myPost=ctx.items.find(x=>x.kind==='my-post');
  assert.ok(myPost && r.chat.includes(myPost.text),'畫面上列的就是 ctxLines 實際的那幾行（你的貼文：'+(myPost&&myPost.text)+'）');
  ids=await shown();
  assert.ok(ids.includes(fr) && !ids.includes(pr),'互相追蹤的角色看得到熟人那則');
  assert.deepEqual(await truth(ids,friend.id),ids);
  ok(await fit(),'訪客預覽（指定角色）');
  await snap('angel-preview-char-phone');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');const e=document.querySelector('#ansheet .an-pvchat-b');b.scrollTop+=e.getBoundingClientRect().top-b.getBoundingClientRect().top-170;});
  await snap('angel-preview-char-phone-chat');
  await f.evaluate(()=>{const b=document.querySelector('#ansheet .an-sh-b');b.scrollTop=0;});
  console.log('✓ 指定角色：寫出你們的關係；「和 TA 聊天時會帶上的」就是 ctxLines 那幾行');

  // 4) 從預覽改熟人那則 → 只有自己：先確認、照實說，改完預覽和 ctxFor 都讀不到
  await f.click('#ansheet .an-pv-posts .an-post[data-post="'+fr+'"] [data-a=pvis]');
  await f.waitForSelector('#ansheet .an-vis-opts');
  r=await f.evaluate(()=>[...document.querySelectorAll('#ansheet .an-vis-o')].map(x=>[x.dataset.v,x.getAttribute('aria-checked'),x.offsetHeight]));
  assert.deepEqual(r.map(x=>[x[0],x[1]]),[['public','false'],['friends','true'],['private','false']]);
  assert.ok(r.every(x=>x[2]>=44));
  ok(await fit(),'誰看得到');
  await snap('angel-vis-sheet-phone');
  await f.click('#ansheet .an-vis-o[data-v=private]');
  await f.waitForSelector('#ansheet [data-ok]');
  const warn=await f.evaluate(()=>document.querySelector('#ansheet .an-sh-b').innerText);
  assert.match(warn,/之前已經看到的 AI 帳號可能已經回應了/); assert.match(warn,/聊天時也不會提到/);
  await snap('angel-vis-confirm-phone');
  await f.click('#ansheet [data-ok]');
  await f.waitForFunction(id=>document.querySelector('#ansheet .an-pvtop') && !document.querySelector('#ansheet .an-pv-posts .an-post[data-post="'+id+'"]') && /已改成「只有自己」/.test(document.getElementById('antoast').textContent),fr);
  assert.equal(await visOf(fr),'private');
  assert.ok(!(await p.evaluate(id=>YWAngel.ctxFor(YWVecMemApp.db,id,Date.now()),friend.id)).includes('熟人的一則'),'角色的 ctxFor 讀不到它');
  assert.ok(!(await shown()).includes(fr),'預覽馬上重讀：不見了');
  console.log('✓ 從預覽改成「只有自己」：先確認、照實說之前的回應會留著；改完預覽和角色的 ctxFor 都讀不到');
  assert.equal((await api(p,'/api/an/cfg',{body:{freq:'off'}})).status,200);

  // 5) 結束預覽 → 我的空間；「⋯」改回公開（放寬不用確認）
  await f.click('#ansheet [data-op=endpv]');
  await f.waitForSelector('#ansheet .an-page[data-key=me] [data-op=preview]');
  assert.equal(await f.$('#ansheet .an-pvtop'),null);
  await f.click('#ansheet .an-ppanel[data-tab=posts] .an-post[data-post="'+fr+'"] [data-a=pmore]');
  await f.waitForSelector('#ansheet [data-op=vis]');
  assert.equal(await f.evaluate(()=>document.querySelector('#ansheet [data-op=vis]').textContent),'誰看得到：只有自己');
  await f.click('#ansheet [data-op=vis]');
  await f.waitForSelector('#ansheet .an-vis-o[data-v=public]');
  await f.click('#ansheet .an-vis-o[data-v=public]');
  await f.waitForFunction(()=>/已改成「公開」/.test(document.getElementById('antoast').textContent));
  assert.equal(await visOf(fr),'public');
  assert.match(await toast(),/可能會來按讚或留言/);
  // 別人的貼文：後端 403
  const other=await p.evaluate(()=>YWVecMemApp.db.get("SELECT id FROM an_posts WHERE author <> 'me' AND deleted = 0 LIMIT 1")?.id);
  if(other) assert.equal((await api(p,'/api/an/post/'+encodeURIComponent(other)+'/vis',{body:{vis:'private'}})).status,403,'別人的貼文不能改');
  assert.equal((await api(p,'/api/an/space/preview?as=nope')).status,404);
  console.log('✓ 「⋯」→「誰看得到」改回公開（放寬不用確認）；別人的貼文 403、找不到的帳號 404');

  // 6) 平板：淺色、深色
  await close();
  await p.setViewportSize({width:820,height:1180}); await wait(600);
  await f.click('#anme');
  await f.waitForSelector('#ansheet [data-op=preview]');
  await f.click('#ansheet [data-op=preview]');
  await f.waitForSelector('#ansheet .an-pvtop .an-pvb');
  ok(await fit(),'平板訪客預覽');
  await snap('angel-preview-public-tablet');
  await night(true); await wait(300);
  await snap('angel-preview-public-tablet-dark');
  await f.click('#ansheet .an-pvseg [data-op=pick]');
  await f.waitForSelector('#ansheet [data-pick]');
  await f.click('#ansheet [data-pick="'+friend.id+'"]');
  await f.waitForFunction(n=>(document.querySelector('#ansheet .an-pvb-t b')?.textContent||'').includes(n),friend.name);
  await snap('angel-preview-char-tablet-dark');
  await night(false);
  await close();
  await p.setViewportSize({width:390,height:844}); await wait(600);
  console.log('✓ 平板：訪客預覽（淺色、深色）截圖');
}
