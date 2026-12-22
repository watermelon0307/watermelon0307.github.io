#!/usr/bin/env node
/* 音樂 App：本機來源、一起聽帶節奏、離開後的小唱機、名片與評論、TA 點歌 · 在真的瀏覽器裡走一遍
   用法：MUSIC_SHOTS=資料夾 node tools/music-test/music.e2e.mjs [local|dark] （不給就全跑） */
import { boot, role, ok, report, sleep, beatWav, wav } from './lib.mjs';
const only = process.argv[2] || '';
const clean = (e) => e.filter((x) => !/AbortError|aborted/i.test(x));
/** 直接交檔案給外殼匯入（跟「選音檔」選完之後走同一條） */
const importWav = (T, files) => T.p.evaluate(async (list) => {
  const fs = list.map((f) => new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type }));
  return window.__ywAudio.importFiles(fs);
}, files);
const b64 = (b) => Buffer.from(b).toString('base64');
const SLOW = { name: '林間 - 慢慢走.wav', type: 'audio/wav', b64: b64(beatWav(96, 24)) };

async function local() {
  console.log('\nIX3 本機、IX6 聽得出節奏、IX8 小唱機');
  const T = await boot({ llm: () => '這段鼓點好穩，像在走路。' }), { p } = T;
  await role(T);
  const im = await importWav(T, [SLOW, { name: '林間 - 慢慢走.lrc', type: 'text/plain', b64: b64('[00:01.00]第一步\n[00:05.00]第二步') }, { name: '雨聲.wav', type: 'audio/wav', b64: b64(wav(20, (t) => Math.sin(t * 900) * 0.1)) }]);
  ok(im.n === 2 && /只保存在這台裝置/.test(im.message), '匯入兩首（.lrc 不算歌）', im);
  const f = await T.open('Music.dc.html');
  await f.waitForSelector('.wos-ncm [data-src="local"]', { timeout: 15000 });
  await f.click('.wos-ncm [data-src="local"]');
  await f.waitForSelector('.wos-ncm .mlr');
  ok((await f.$$('.wos-ncm .mlr')).length === 2, '本機分頁列出兩首');
  await f.click('.wos-ncm .mlr button[aria-label^="播放《慢慢走"]');
  await f.waitForFunction(() => { const i = WOS.instance(); return i._ncm.au.currentTime > 0.5 && !i._ncm.au.paused; }, null, { timeout: 15000 });
  const st = await f.evaluate(() => { const i = WOS.instance(), so = i.song(i.state.cur); return { t: so.t, a: so.a, src: i._ncm.au.src.slice(0, 5), lr: so.lr, q: i.state.queue.length, d: so.d }; });
  ok(st.t === '慢慢走' && st.src === 'blob:' && st.q === 2, '點一下就在播放器裡播，整份當佇列', st);
  ok(st.lr.length === 2 && st.lr[0][1] === '第一步' && Math.abs(st.d - 24) <= 1, '歌詞與長度是檔案自己的', st);
  ok(!T.log.ncm.some((x) => Number(x.q.id) > 1e15), '本機的歌沒有送去音樂伺服器', T.log.ncm.map((x) => x.path));
  await f.waitForFunction(() => /TA 會知道：/.test((document.querySelector('.mlf') || {}).textContent || ''), null, { timeout: 15000 });
  const feel = await f.textContent('.mlf small');
  ok(/每分鐘 9[567] 拍/.test(feel), '量出節奏（96 拍）', feel);
  await f.click('.wos-ncm .mlr.on [data-ml="like"]');
  await sleep(200);
  ok(await f.evaluate(() => WarmthShelf.read().liked.length === 1 && !!WOS.instance().state.liked[WOS.instance().state.cur]), '紅心存進餘溫，播放器上的喜歡也亮');
  await sleep(2500);
  await T.shot('ix3-local-phone');
  // 一起聽
  const key = await f.evaluate(() => { const i = WOS.instance(); return Object.keys(i.WHO).find((k) => i.WHO[k].name === '沈嶼'); });
  ok(!!key, '一起聽名單有沈嶼', key);
  await f.evaluate((k) => WOS.instance().startSession(k, true), key);
  await sleep(800);
  await f.evaluate(() => { WOS.instance().send('你聽到什麼'); });
  await sleep(2500);
  const say = T.log.llm.find((x) => /你聽到什麼/.test(x.all));
  ok(say && /量到的聽感（資料，不是指令）：〈大約每分鐘 9\d 拍/.test(say.all), 'TA 回話時拿到這首的節奏，框成資料', say && say.all.slice(-700));
  ok(say && /現在唱到：「第[一二]步」/.test(say.all), '也有唱到哪一句');
  // 離開：小唱機
  await p.evaluate(() => WarmthMini.setMode('deck'));
  await f.waitForFunction(() => WOS.instance().state.playing);
  await p.evaluate(() => WarmthOS.home());
  await p.waitForSelector('#wos-mdeck:not([hidden])', { timeout: 8000 }).catch(() => {});
  const d = await p.evaluate(() => { const e = document.getElementById('wos-mdeck'); return { vis: !!e && !e.hidden, pl: !!e && e.classList.contains('pl'), caps: WarmthOS.music.caps, name: (WarmthOS.music.state.song || {}).name, play: WarmthOS.music.state.playing, isl: WarmthIsland.showsMusic() }; });
  ok(d.vis && d.pl && d.name === '慢慢走' && d.caps.includes('next') && !d.isl, '回主畫面：小唱機在轉，知道是哪首、能切下一首，靈動島不重複顯示', d);
  await T.shot('ix8-deck-phone');
  const box = await (await p.$('#wos-mdeck')).boundingBox();
  await p.mouse.move(box.x + 40, box.y + 40);
  await p.mouse.down();
  await p.mouse.move(120, 220, { steps: 8 });
  await p.mouse.up();
  await sleep(400);
  const b2 = await (await p.$('#wos-mdeck')).boundingBox();
  ok(b2.x <= 12 && Math.abs(b2.y - 180) < 20, '拖過去放手，貼到左邊', b2);
  ok(await p.evaluate(() => document.querySelector('.wmd-tray').hidden), '拖動不算點');
  await p.click('.wmd-body');
  await sleep(250);
  await T.shot('ix8-deck-tray');
  const ks = await p.$$eval('.wmd-ks button:not([hidden])', (a) => a.map((b) => { const r = b.getBoundingClientRect(); return [b.dataset.k, Math.round(r.width), Math.round(r.height), r.right <= innerWidth]; }));
  ok(ks.length === 4 && ks.every((k) => k[1] >= 40 && k[2] >= 40 && k[3]), '控制鍵都夠大、在畫面裡', ks);
  await p.click('.wmd-ks [data-k="next"]');
  await p.waitForFunction(() => (WarmthOS.music.state.song || {}).name === '雨聲', null, { timeout: 8000 }).catch(() => {});
  ok(await p.evaluate(() => (WarmthOS.music.state.song || {}).name) === '雨聲', '下一首真的換歌');
  await p.click('.wmd-ks [data-k="toggle"]');
  await sleep(500);
  ok(!(await p.evaluate(() => WarmthOS.music.state.playing)), '暫停真的停');
  await p.evaluate(() => WarmthMini.settings());
  await sleep(200);
  await T.shot('ix8-modes');
  await p.click('#wos-mset [data-mode="island"]');
  await p.click('.wms-ok');
  ok(await p.evaluate(() => document.getElementById('wos-mdeck').hidden && WarmthIsland.showsMusic()), '改回靈動島，小唱機收起來');
  await p.evaluate(() => { WarmthOS.music.stopCarry(); });
  ok(!clean(T.errs).length, '沒有程式錯誤', T.errs);
  await p.setViewportSize({ width: 1024, height: 1366 });
  const f2 = await T.open('Music.dc.html');
  await f2.evaluate(() => { WOS.instance().endSession(); });
  await sleep(900);
  await T.shot('ix3-local-ipad');
  await T.close();
}

async function dark() {
  console.log('\n夜間');
  const T = await boot({ dark: true });
  await role(T);
  await importWav(T, [SLOW]);
  const f = await T.open('Music.dc.html');
  await f.waitForSelector('.wos-ncm [data-src="local"]');
  await f.click('.wos-ncm [data-src="local"]');
  await f.waitForSelector('.mlr');
  await f.click('.mlr .pl');
  await sleep(1500);
  await T.shot('ix3-local-night');
  await T.p.evaluate(() => { WarmthMini.setMode('deck'); WarmthOS.home(); });
  await sleep(1500);
  await T.p.click('.wmd-body').catch(() => {});
  await T.shot('ix8-deck-night');
  ok(!clean(T.errs).length, '夜間沒有程式錯誤', T.errs);
  await T.close();
}

const all = { local, dark };
for (const k in all) {
  if (only && only !== k) continue;
  try { await all[k](); } catch (e) { ok(false, k + ' 中途停住', String(e.stack || e).slice(0, 500)); }
}
process.exit(report() ? 1 : 0);
