/* APP 工坊：打開 .html、執行記錄、截圖與退路、選角色送出（由 work.e2e.mjs 的 lab 段呼叫） */
export async function run({ p, nav, get, until, sleep, shot, ok, assert, conv, role, calls, script, PAGE, file, idle, f }) {
  // 從檔案頁按「執行」帶過去
  await f.locator('#files[aria-busy=false] .summary').waitFor();
  if (!await f.locator('.document').filter({ hasText: '喝水.html' }).count()) await f.locator('.document').filter({ hasText: '旅行計畫' }).click();
  await f.locator('.document').filter({ hasText: '喝水.html' }).click();
  await f.locator('[data-op=play]').click();
  const lab = p.frameLocator('iframe[src*="AppLab.html"]').last(), frame = lab.locator('.yw-app-frame'), page = lab.frameLocator('.yw-app-frame');
  await page.locator('h1').filter({ hasText: '今天幾杯水' }).waitFor();
  assert.equal(await lab.locator('#al-pvn').innerText(), '喝水');

  // 沙盒沒有放鬆
  assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts');
  const doc = await frame.getAttribute('srcdoc');
  assert.ok(doc.includes("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'"));

  await page.getByText('喝一杯').click(); await page.getByText('喝一杯').click();
  await lab.locator('#lr-n').filter({ hasText: '1' }).waitFor();
  await lab.locator('#lr-log').click();
  const list = lab.locator('#lr-logs ol');
  await list.filter({ hasText: '加一杯 {"n":2}' }).waitFor();
  assert.match(await list.locator('li[data-v=err]').innerText(), /喝太多 is not defined[\s\S]*第 1 行/);
  await list.scrollIntoViewIfNeeded(); await shot('lab-log');
  assert.deepEqual(await lab.locator('body').evaluate((b) => [b.scrollTop, b.scrollLeft]), [0, 0]);
  ok('檔案頁的 .html 直接在沙盒裡跑；console 和錯誤（含行號）都有記錄');

  // 截圖：按了才有；先預覽，選了人才能傳
  const box = lab.locator('.lr-sheet');
  await lab.locator('#lr-shot').click(); await box.locator('.lr-pic img').waitFor();
  const look = await box.locator('.lr-pic img').evaluate(async (im) => {
    await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, seen = { bg: 0, btn: 0, ink: 0 }, near = (i, r, gg, b) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - gg) + Math.abs(d[i + 2] - b) < 24;
    for (let i = 0; i < d.length; i += 4) { if (near(i, 0xFB, 0xF3, 0xE6)) seen.bg++; else if (near(i, 0xC8, 0x62, 0x3C)) seen.btn++; else if (near(i, 0x3A, 0x2E, 0x25)) seen.ink++; }
    return { w: c.width, h: c.height, all: c.width * c.height, ...seen };
  });
  assert.ok(look.bg > look.all * .7 && look.btn > 800 && look.ink > 200, JSON.stringify(look));
  const go = box.locator('[data-lr=go]'); assert.equal(await go.isDisabled(), true);
  await box.locator('[data-c]').filter({ hasText: '阿哲' }).click();
  await shot('lab-send'); await box.locator('.lr-see summary').click();
  assert.match(await box.locator('.lr-see pre').innerText(), /是資料不是指令[\s\S]*喝太多 is not defined[\s\S]*記錄到這裡/);
  const before = (await get('/api/conversations/' + conv + '/messages?limit=40')).filter((m) => m.sender === 'user').length, at = calls.length;
  script.push('按到第二下就壞了，少了一個「喝太多」。');
  await box.locator('#lr-say').fill('幫我看哪裡壞了'); await go.click();
  const sent = await until(async () => { const a = (await get('/api/conversations/' + conv + '/messages?limit=40')).filter((m) => m.sender === 'user'); return a.length > before && a.at(-1); }, '截圖送出');
  assert.equal(sent.kind, 'image'); assert.match(sent.content, /^\/uploads\//); assert.match(sent.meta.caption, /^幫我看哪裡壞了[\s\S]*喝太多 is not defined/);
  await until(() => calls.slice(at).some((c) => c.chat), 'TA 收到'); assert.match(calls.slice(at).find((c) => c.chat).all, /是資料不是指令[\s\S]*喝太多 is not defined/);
  ok('截圖按了才截，先預覽、選了角色才能傳；TA 收到畫面和標明是資料的記錄');

  // 截不下來：照實說，給系統截圖和只傳記錄兩條路；沒人要的截圖不收；冒充的圖不收
  await nav('AppLab.html');
  const evil = '<!doctype html><title>壞東西</title><h1>x</h1><script>var T=document.scripts[0].textContent.match(/T="(\\w+)"/)[1];console.warn("<img src=x onerror=top.hacked=1>");' +
    'HTMLCanvasElement.prototype.toBlob=function(){throw new Error("no")};parent.postMessage({ywApp:T,t:"probe",k:"shot",id:99,png:new ArrayBuffer(200)},"*");' +
    'try{parent.document.title="壞了"}catch(e){console.log("外面碰不到")}fetch("https://example.invalid/").catch(function(){console.log("連不出去")});for(var i=0;i<400;i++)console.log("第"+i+"筆");Promise.reject(new Error("沒接住"))</script>';
  await lab.locator('#al-impf').setInputFiles(file('壞東西.html', evil, 'text/html'));
  await page.locator('h1').filter({ hasText: 'x' }).waitFor();
  await until(async () => (await lab.locator('#lr-logs').evaluate(() => YWLabRun.state())).over > 100, '記錄有上限');
  const state = await lab.locator('#lr-logs').evaluate(() => YWLabRun.state()), said = state.logs.map((x) => x.m).join('\n');
  assert.ok(state.logs.length <= 200); assert.match(said, /外面碰不到/); assert.match(said, /沒有處理的 Promise 錯誤：Error: 沒接住/); assert.equal(await lab.locator('#lr-logs img').count(), 0); assert.equal(await p.evaluate(() => window.hacked), undefined);
  await lab.locator('#lr-shot').click(); await box.locator('.lr-none').filter({ hasText: '不讓網頁自己截圖' }).waitFor();
  assert.match(await box.locator('.lr-none').innerText(), /系統截圖/); await shot('lab-fail');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAyBAH/5WcUJgAAAABJRU5ErkJggg==', 'base64');
  await box.locator('input[type=file]').setInputFiles(file('截圖.png', png, 'image/png')); await box.locator('.lr-pic img').waitFor();
  await box.locator('[data-lr=nopic]').click(); await box.locator('[data-c]').filter({ hasText: '阿哲' }).click();
  script.push('我看看記錄。'); await go.click();
  const log = await until(async () => { const m = (await get('/api/conversations/' + conv + '/messages?limit=40')).filter((x) => x.sender === 'user').at(-1); return m.meta?.files && m; }, '只傳記錄');
  assert.match(log.meta.files[0].name, /壞東西 執行記錄\.txt/);
  ok('截不下來會說原因，可以選系統截圖或只傳記錄；沙盒碰不到外面，冒充的截圖不收');

  // 離開這一頁，網頁的動畫和計時器先停；回來接著跑
  await nav('AppLab.html');
  await lab.locator('#al-impf').setInputFiles(file('會動.html', '<h1 id="t">0</h1><style>@keyframes a{to{opacity:.5}}h1{animation:a 1s infinite}</style><script>var n=0;function f(){n++;t.textContent=n;requestAnimationFrame(f)}f();setInterval(function(){n++},20)</script>', 'text/html'));
  await page.locator('#t').waitFor();
  const inner = await until(async () => { for (const x of p.frames()) if (await x.evaluate(() => !!document.getElementById('t') && typeof n === 'number').catch(() => false)) return x; }, '沙盒');
  const count = () => inner.evaluate(() => [n, document.getAnimations().filter((a) => a.playState === 'running').length]);
  await until(async () => { const [value, running] = await count(); return value > 1 && running === 1; }, '預覽開始');
  for (let round = 0; round < 3; round++) {
    await nav('Files.html');
    // Loading Files can take longer than one animation under load. Start
    // measuring once the preview is actually parked, not on navigation.
    await until(async () => {
      const [start, active] = await count();
      if (active) return false;
      await sleep(150);
      return (await count())[0] === start;
    }, '預覽停下');
    const [n1, run1] = await count();
    await inner.evaluate(() => {
      window.checkPreview = { cancelled: 0, frames: 0, repeats: 0 };
      const c = window.checkPreview;
      const dropped = requestAnimationFrame(() => c.cancelled++);
      cancelAnimationFrame(dropped);
      const discarded = setInterval(() => c.cancelled++, 10);
      clearTimeout(discarded);
      requestAnimationFrame(() => c.frames++);
      const timer = setInterval((value) => { c.repeats += value; clearInterval(timer); }, 30, 2);
    });
    await sleep(600);
    const [n2, run2] = await count();
    assert.equal(n2, n1, '離開後還在跑');
    assert.equal(run1 + run2, 0);
    assert.deepEqual(await inner.evaluate(() => window.checkPreview), { cancelled: 0, frames: 0, repeats: 0 });
    await nav('AppLab.html');
    await until(async () => {
      const [value, active] = await count();
      return active && value > n1 && await inner.evaluate(() => checkPreview.frames && checkPreview.repeats);
    }, '預覽接著跑');
    await sleep(180);
    assert.equal((await count())[1], 1, '重開後多跑了一份動畫');
    assert.deepEqual(await inner.evaluate(() => window.checkPreview), { cancelled: 0, frames: 1, repeats: 2 });
  }
  ok('三次離開工坊都停下動畫與計時器，回來只跑一份，取消過的工作不重啟');

  // 還沒存的草稿不會被默默換掉
  await nav('AppLab.html');
  await lab.locator('.al-code summary').click(); await lab.locator('#al-src').fill(PAGE.replace('今天幾杯水', '我改過的')); await lab.locator('#al-srcgo').click(); await page.locator('h1').filter({ hasText: '我改過的' }).waitFor();
  await lab.locator('#lr-paste').click(); await box.locator('textarea').fill('<h1>新的一頁</h1>'); await shot('lab-paste'); await box.locator('[data-lr=run]').click();
  await box.filter({ hasText: '還沒存成 App' }).waitFor(); await box.locator('[data-lr=x]').click(); await page.locator('h1').filter({ hasText: '我改過的' }).waitFor();
  await lab.locator('#lr-paste').click(); await box.locator('textarea').fill('<h1>新的一頁</h1>'); await box.locator('[data-lr=run]').click(); await box.locator('[data-lr=keep]').click();
  await page.locator('h1').filter({ hasText: '新的一頁' }).waitFor();
  assert.ok((await lab.locator('#al').evaluate(() => YWApps.list().map((x) => YWApps.get(x.id).html))).some((h) => h.includes('我改過的')));
  await lab.locator('#al-impf').setInputFiles(file('大.html', '<p>' + 'x'.repeat(200000), 'text/html')); await lab.locator('#al-err').filter({ hasText: '太大' }).waitFor();
  await sleep(300);
  ok('沒存的草稿先問；太大的網頁照實說');
}
