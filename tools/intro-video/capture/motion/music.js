/* 餘溫介紹影片 · 音樂播放頁，390×844，DPR 2
   music-playing：全螢幕播放器（立體專輯在轉、進度在走、聲波在跳）約 10 秒
   music-vinyl  ：切到「黑胶」外觀（黑膠唱片在轉）約 8 秒
   music-lyrics ：切到「歌词」分頁，歌詞一句句往上捲、目前那句亮起來，約 10 秒
   曲庫用 capture/stills/ncm-mock.js（站上自己的虛構歌曲＋倉庫裡的配樂），播放進度由虛擬時鐘帶（見 vt-init.js），所以歌詞每一格的位置都是確定的。
   第三方音樂平台的登入卡（.wos-ncm）與「· 网易云」字樣不放進宣傳素材（跟靜態截圖那邊一致）。

   node music.js [--probe] [--at 22]        （--at：從歌曲第幾秒開始錄；--probe 只每 30 格存一張到 scratchpad/mo/） */
'use strict';
const A = require('./app'), R = require('./recorder');
const probe = process.argv.includes('--probe');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const AT = +arg('at', 22), SECONDS = +arg('seconds', 10);
const only = arg('only', '');

(async () => {
  const app = await A.boot({ dpr: 2, css: '.wos-ncm{display:none!important}', verbose: process.argv.includes('--verbose') });
  const rec = app.rec;
  const adv = async (n, gap) => { for (let i = 0; i < n; i++) { await app.tick(); await R.sleep(gap == null ? 20 : gap); await rec.step(1); } };
  await rec.page.evaluate(() => window.WarmthOS.nav('Music.dc.html', {}));
  await adv(100);
  const f = await app.waitFrame('Music', 30000);
  if (!f) throw new Error('音樂頁沒有開起來');
  await adv(160);
  const strip = () => f.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (/[·・]\s*(网易云|網易雲)/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\s*[·・]\s*(网易云|網易雲)(音乐|音樂)?/, ''); } });
  const click = (text, sel) => f.evaluate(([text, sel]) => { const els = [...document.querySelectorAll(sel || 'button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); const t = (b) => (b.getAttribute('aria-label') || b.innerText || '').replace(/\s+/g, ' ').trim(); const el = els.find((b) => t(b) === text) || els.find((b) => (b.innerText || '').replace(/\s+/g, '') === text); if (el) { el.click(); return true; } return false; }, [text, sel]);
  const state = () => f.evaluate(() => { const a = Array.from(document.querySelectorAll('audio')); const all = a.concat(window.__vt && window.__vt.realm && window.__vt.realm.known ? Array.from(window.__vt.realm.known) : []); const m = all.find((x) => !x.paused) || all[0]; return { n: all.length, t: m ? +m.currentTime.toFixed(2) : null, paused: m ? m.paused : null, dur: m ? m.duration : null, mfp: !!document.querySelector('#mfp') && document.querySelector('#mfp').getBoundingClientRect().height > 100 }; }).catch((e) => ({ err: String(e).slice(0, 100) }));
  await strip();
  if (probe) await app.shot('music-p-home');
  console.log('播放', await click('播放'), JSON.stringify(await state()));
  await adv(150);
  await strip();
  if (probe) await app.shot('music-p-mini');
  console.log('打开播放器', await click('打开播放器'), JSON.stringify(await state()));
  await adv(150);
  // 跳到歌曲中段（進度條是 0–1000 的千分比）
  const dur = (await state()).dur || 209;
  await f.evaluate((v) => { const el = document.querySelector('#mseek') || document.querySelector('#mfp input.rsk'); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); return true; }, String(Math.round(AT / dur * 1000)));
  await adv(150);
  console.log('seek', JSON.stringify(await state()));

  const take = async (name, seconds, note) => {
    const total = Math.round(seconds * 60);
    const t0 = (await state()).t;
    if (probe) { for (let i = 0; i < total; i++) { await adv(1); if (i % 30 === 29) await app.shot(name + '-p' + String(i + 1).padStart(4, '0')); } console.log('probe', name, 't0', t0, JSON.stringify(await state())); return; }
    const n = await rec.record({ name, frames: total, quality: 94, onFrame: async () => { await app.tick(); await R.sleep(15); }, note: note + '歌曲時間從 ' + t0 + ' 秒起。' });
    console.log('錄好 ' + name + '：' + n + ' 格', JSON.stringify(await state()));
  };
  if (!only || only === 'playing') await take('music-playing', SECONDS, '音樂全螢幕播放器（〈余温〉，站上自己的虛構歌曲）：立體專輯轉動、進度條與時間在走、聲波跳動。內容持續變化，不是嚴格循環（要循環請頭尾疊化）。');
  if (!only || only === 'vinyl') {
    console.log('黑胶', await click('黑胶', '#mfp button'));
    await adv(150);
    await take('music-vinyl', 8, '音樂全螢幕播放器的「黑胶」外觀：黑膠唱片轉動、唱針、進度與聲波。不是嚴格循環。');
  }
  if (!only || only === 'lyrics') {
    console.log('歌词', await click('歌词', '#mfp button'));
    await adv(150);
    await take('music-lyrics', SECONDS, '音樂播放器的「歌词」分頁：歌詞逐句亮起並往上捲。不循環。');
  }
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
