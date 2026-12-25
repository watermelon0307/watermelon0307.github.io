#!/usr/bin/env node
/* 元件樣式（os/ui-parts）真的會換到別的 App：
   沒選過＝不載入、畫面不變；在介面工作室挑一套按「套用」，設定、商店、日記的按鈕／開關／卡片算出來的樣式就變；
   只換元件不動桌布與聊天室；按鈕字的對比日夜都夠；版面不被撐壞；換回原本之後一點都不剩；整套方案帶得走。
   PLAYWRIGHT_MODULE=… node tools/look-test/parts.e2e.mjs（SETS=candy,riso 只跑幾套） */
import assert from 'node:assert/strict';
import { start, sleep } from './rig.mjs';
const KEY = 'warmth.ui.parts', APPS = ['Settings.dc.html', 'Store.html', 'Diary.dc.html'], ok = (t) => console.log('✓ ' + t);
const r = await start({ chat: false, seed: { 'warmth.wall': 'mine', 'warmth.ui.tone': 'mist', 'warmth.studio.hint.v1': '1', 'warmth.tutorial': '{"v":0,"steps":{},"hints":false}' } });
// 每個看得到的元素算出來的外觀（不含一直在動的）
const snap = (f) => f.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.offsetWidth && !e.closest('svg, canvas, video')).slice(0, 900).map((e) => { const c = getComputedStyle(e); return [e.tagName, c.backgroundColor, c.backgroundImage.slice(0, 160), c.borderRadius, c.boxShadow, c.color, c.borderTopWidth, e.offsetWidth, e.offsetHeight].join('|'); }));
const trace = (f) => f.evaluate(() => ({ css: !!document.getElementById('ywp-css'), js: !!document.getElementById('ywp-js'), api: !!window.YWParts, tags: document.querySelectorAll('[data-ywp]').length, html: [...document.documentElement.attributes].filter((a) => /^data-ywp/.test(a.name)).map((a) => a.name), rad: document.documentElement.style.getPropertyValue('--wk-r') }));
const put = (v) => r.page.evaluate(([k, v]) => { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); const all = [window]; for (const f of document.querySelectorAll('iframe')) try { all.push(f.contentWindow); } catch { /* 略過 */ } for (const w of all) try { w.dispatchEvent(new w.StorageEvent('storage', { key: k, newValue: v, storageArea: w.localStorage })); } catch { /* 略過 */ } }, [KEY, v && JSON.stringify({ v: 1, ...v })]);
const settle = async (f) => { await sleep(700); await f.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => 0))).then(() => 1)).catch(() => 0); };
// 顏色一律用畫布算成 0–255（color-mix 算出來是 color(srgb …)，只認 rgb() 會漏看）；半透明的疊在底色上再比
const COLOR = () => {
  if (window.__cr) return; const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), memo = {};
  const one = (v) => memo[v] || (memo[v] = (x.clearRect(0, 0, 1, 1), x.fillStyle = '#000', x.fillStyle = v, x.fillRect(0, 0, 1, 1), ((d) => [d[0], d[1], d[2], d[3] / 255])([...x.getImageData(0, 0, 1, 1).data])));
  const all = (v) => (String(v).match(/(?:rgba?|color|oklab|oklch|hsla?)\([^()]*\)|#[0-9a-f]{3,8}\b/gi) || []).map(one);
  const over = (c, u) => c.slice(0, 3).map((v, i) => v * c[3] + u[i] * (1 - c[3])), L = (c) => { const [a, b, d] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return a * 0.2126 + b * 0.7152 + d * 0.0722; };
  // 一個元素的底色（可能好幾個：漸層的每一站）：不透明的才算底，不夠就往外找
  const under = (e) => { for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p), base = one(c.backgroundColor), img = c.backgroundImage.includes('url(') ? [] : all(c.backgroundImage); if (base[3] > 0.9) return [base.slice(0, 3)].concat(img.filter((g) => g[3] > 0.5).map((g) => over(g, base))); const s = img.filter((g) => g[3] > 0.9); if (s.length) return s.map((g) => g.slice(0, 3)); } return [[255, 255, 255]]; };
  window.__cr = { under, one, all, ratio: (ink, bgs) => Math.min(...bgs.map((b) => { const a = L(over(one(ink), b)), y = L(b); return (Math.max(a, y) + 0.05) / (Math.min(a, y) + 0.05); })) };
};
const contrast = async (f, kind) => { await f.evaluate(COLOR); return f.evaluate((kind) => [...document.querySelectorAll('[data-ywp~="' + kind + '"]')].filter((e) => e.offsetWidth && e.textContent.trim() && !e.disabled && !e.closest('[data-ywp-warn]')).slice(0, 8).map((e) => ({ t: e.textContent.trim().slice(0, 8), r: __cr.ratio(getComputedStyle(e).color, __cr.under(e)) })), kind); };
try {
  /* ---- 沒選過：不載入、沒有任何記號 ---- */
  const base = {}, frames = {};
  for (const p of APPS) { const f = frames[p] = await r.nav(p, 1800); await settle(f); assert.deepEqual(await trace(f), { css: false, js: false, api: false, tags: 0, html: [], rad: '' }, p + '：沒選過不載入'); base[p] = await snap(f); }
  assert.equal(await r.page.evaluate(() => performance.getEntriesByType('resource').filter((x) => /ui-parts/.test(x.name)).length), 0);
  ok('沒選過：三個 App 都不載入元件樣式，沒有任何記號');

  /* ---- 介面工作室：挑、預覽、按住看原本、套用 ---- */
  const s = await r.nav('Studio.dc.html#parts', 1500); await s.waitForSelector('#sd-parts [data-set="candy"]'); await s.waitForSelector('#sdmini .yv-page');
  // 開關的圓鈕照每顆開關自己的高度算（App 裡有 20～32 高的），不能比軌道還大
  const knob = await s.evaluate(() => [...document.querySelectorAll('#sd-parts [data-set]:not([data-set="warmth"]) [data-ywp~="sw"]')].map((e) => [parseFloat(getComputedStyle(e).backgroundSize), e.offsetHeight]));
  assert(knob.length >= 7, '看得到各組的開關'); for (const [k, h] of knob) assert(k > h * 0.25 && k < h, `開關圓鈕 ${k}／軌道 ${h}`);
  const wall = await s.evaluate(() => [localStorage.getItem('warmth.wall'), localStorage.getItem('warmth.tokens'), localStorage.getItem('warmth.os.skin')]);
  await s.evaluate(() => document.querySelector('#sd-parts [data-set="candy"]').click()); await sleep(300);
  assert.equal(await s.evaluate((k) => localStorage.getItem(k), KEY), null, '還沒按套用就不換'); assert.equal(await s.evaluate(() => document.getElementById('sdmini').dataset.ywpBtn), 'candy', '大預覽先換');
  assert.match(await s.evaluate(() => document.querySelector('.st-bar').textContent), /改了元件.*還沒套用/);
  const hold = s.locator('.st-hold'), hb = await hold.boundingBox(); await r.page.mouse.move(hb.x + 20, hb.y + 12); await r.page.mouse.down(); await sleep(250);
  assert.equal(await s.evaluate(() => document.getElementById('sdmini').dataset.ywpBtn || ''), '', '按住＝看原本'); await r.page.mouse.up(); await sleep(250);
  assert.equal(await s.evaluate(() => document.getElementById('sdmini').dataset.ywpBtn), 'candy', '放開＝回到修改');
  await s.evaluate(() => WOS.instance().undo()); assert.equal(await s.evaluate(() => WOS.instance().state.tok.parts || null), null, '可以復原');
  await s.evaluate(() => document.querySelector('#sd-parts [data-set="candy"]').click()); await sleep(200); await s.evaluate(() => document.querySelector('.st-apply').click()); await sleep(300);
  assert.equal(JSON.parse(await s.evaluate((k) => localStorage.getItem(k), KEY)).btn, 'candy');
  assert.deepEqual(await s.evaluate(() => [localStorage.getItem('warmth.wall'), localStorage.getItem('warmth.tokens'), localStorage.getItem('warmth.os.skin')]), wall, '只換元件：桌布、主題、聊天室都不動');
  assert.match(await s.evaluate(() => document.querySelector('.st-bar').textContent), /已套用/); assert.equal((await trace(s)).html.length, 0, '工作室自己不換，才看得清楚');
  ok('工作室：先預覽、按住看原本、復原、套用；只換元件不動桌布和聊天室');

  const list = await s.evaluate(() => YWParts.SETS.map((x) => ({ id: x.id, n: x.n, p: x.p }))), pick = (process.env.SETS || '').split(',').filter(Boolean);
  const sets = list.filter((x) => Object.keys(x.p).length && (!pick.length || pick.includes(x.id))); assert.equal(list.length, 8, '八組整套');

  /* ---- 每一組都真的換到三個 App，日夜的按鈕字都看得清楚 ---- */
  const looks = {}; let low = 99;
  for (const night of [false, true]) {
    await s.evaluate((t) => WOS.instance().pickTone(t), night ? 'night' : 'mist'); await sleep(500);
    for (const p of APPS) {
      const f = frames[p] = await r.nav(p, 700);
      for (const x of sets) {
        await put(x.p); await settle(f);
        const t = await trace(f); assert(t.css && t.html.includes('data-ywp-any') && t.tags > 3, p + ' 換上「' + x.n + '」');
        const now = await snap(f), diff = now.filter((v, i) => v !== base[p][i]).length;
        if (!night) { assert(diff > 4, p + '「' + x.n + '」算出來的樣式有變（' + diff + '）'); (looks[p] = looks[p] || new Set()).add(await f.evaluate(() => { const e = document.querySelector('[data-ywp~="card"], [data-ywp~="btn"]'), c = getComputedStyle(e); return [c.backgroundImage, c.borderRadius, c.boxShadow, c.backgroundColor, c.borderTopWidth].join('|'); })); }
        const wide = await f.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(wide <= 1, p + '「' + x.n + '」沒有把版面撐寬（' + wide + '）');
        for (const c of await contrast(f, 'btn')) { low = Math.min(low, c.r); assert(c.r >= 4.5, `${night ? '夜' : '日'} ${p}「${x.n}」按鈕「${c.t}」對比 ${c.r.toFixed(2)}`); }
      }
    }
  }
  if (sets.length > 3) for (const p of APPS) assert(looks[p].size >= sets.length - 1, p + '：每一組看起來都不一樣（' + looks[p].size + '／' + sets.length + '）');
  ok(sets.length + ' 組 × 3 個 App × 日夜：樣式真的換了、不撐壞版面，按鈕字對比最低 ' + low.toFixed(2));

  /* ---- 底部分頁列：選中的那一格也要看得清楚（相簿是深色頁、時鐘和聊天是滑動膠囊） ---- */
  let tl = 99; const TABS = ['Main.dc.html', 'Album.html', 'Clock.dc.html', 'Pay.html', 'Settings.dc.html'];
  for (const night of [false, true]) {
    await s.evaluate((t) => WOS.instance().pickTone(t), night ? 'night' : 'mist'); await sleep(400);
    for (const p of TABS) {
      const f = await r.nav(p, 1200);
      for (const x of sets) {
        await put(x.p); await settle(f);
        await f.evaluate(COLOR); const got = await f.evaluate(() => [...document.querySelectorAll('[data-ywp~="tab"]')].filter((n) => n.offsetWidth).flatMap((n) => {
          const on = [...n.querySelectorAll('button, a')].find((b) => b.matches('.on, .active, .wk-cap-cur, [aria-selected="true"], [aria-current="page"]')); if (!on) return [];
          // 細線、小圓點的樣子（no-repeat）不在字下面，底就是整排的底
          const pad = n.querySelector(':scope > :is(.wk-cap, .ind)') || on, thin = /no-repeat/.test(getComputedStyle(pad).backgroundRepeat) && getComputedStyle(pad).backgroundSize !== 'auto', bg = __cr.under(thin ? n : pad);
          return [...on.querySelectorAll('span, small, b')].concat(on).filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim())).map((e) => ({ t: e.textContent.trim(), r: __cr.ratio(getComputedStyle(e).color, bg) }));
        }));
        assert(got.length, p + '「' + x.n + '」找得到選中的那一格'); for (const c of got) { tl = Math.min(tl, c.r); assert(c.r >= 4.5, `${night ? '夜' : '日'} ${p}「${x.n}」分頁「${c.t}」對比 ${c.r.toFixed(2)}`); }
      }
    }
  }
  ok('五個 App 的底部分頁列：選中的字日夜都看得清楚，最低 ' + tl.toFixed(2));

  /* ---- 卡片圓角：跟著色調算，拿掉就沒有 ---- */
  await s.evaluate(() => WOS.instance().pickTone('mist')); await sleep(400); await put({ rad: 50 }); let f = frames[APPS[0]] = await r.nav(APPS[0], 700); await settle(f);
  
  // 材質（data-dmat）晚一點才到，圓角要照最後的基準重算；不管先到後到，都是「這一頁原本的圓角」的一半
  const half = () => f.evaluate(() => { const H = document.documentElement, v = H.style.getPropertyValue('--wk-r'); H.style.removeProperty('--wk-r'); const base = parseFloat(getComputedStyle(H).getPropertyValue('--wk-r')); H.style.setProperty('--wk-r', v); return (base / 2).toFixed(1) + 'px'; });
  let t = await trace(f); assert.equal(t.rad, await half());
  await f.evaluate(() => { const H = document.documentElement, k = H.getAttribute('data-dmat'); H.__k = k; H.removeAttribute('data-dmat'); }); await sleep(150); assert.equal((await trace(f)).rad, await half(), '材質拿掉：圓角跟著重算');
  await f.evaluate(() => { const H = document.documentElement; if (H.__k) H.setAttribute('data-dmat', H.__k); }); await sleep(150); assert.equal((await trace(f)).rad, await half(), '材質到了：圓角跟著重算'); assert.equal(t.tags, 0, '只改圓角：不掃頁面');

  /* ---- 換回原本：一點都不剩 ---- */
  await put(null);
  for (const p of APPS) { f = await r.nav(p, 900); await settle(f); t = await trace(f); assert.deepEqual([t.tags, t.html, t.rad], [0, [], ''], p + '：記號清乾淨'); const now = await snap(f), left = now.filter((v, i) => v !== base[p][i]); assert(now.length === base[p].length && left.length === 0, p + '：和原本一模一樣（差 ' + left.length + '：' + left[0] + '）'); }
  ok('換回原本：三個 App 和沒選過的時候一模一樣');

  /* ---- 整套方案與美化碼帶得走，壞資料當作沒有 ---- */
  await put({ btn: 'riso', sw: 'riso', rad: 130 }); const g = await r.nav('Studio.dc.html#scheme', 1200); await g.waitForSelector('.ls-add');
  const back = await g.evaluate(() => { const c = YWLookSlots.encode().code; return [YWLookSlots.decode(c).parts, YWParts.clean({ btn: 'nope', sw: 3, card: '<b>', rad: 9999 }), YWParts.clean('x')]; });
  assert.deepEqual(back, [{ btn: 'riso', sw: 'riso', rad: 130 }, {}, {}]);
  ok('美化碼帶著元件與圓角；亂填的不收');
  assert.deepEqual(r.errs, []);
  console.log('元件：全部通過');
} finally { await r.close(); }
