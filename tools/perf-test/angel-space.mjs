// 我的空間（N4）：真的瀏覽器裡改簡介、帳號名稱、興趣、封面（純色、相簿的照片）、主題色；草稿；從舊版 ANGEL.NET 帶入（按了才寫）。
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
}
