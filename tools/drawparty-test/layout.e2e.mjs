// 傳話遊戲（os/DrawParty.html）的版面保證：三種螢幕（手機直拿、iPad 直拿、iPad 橫拿）都不會左右溢出、
// 每個按得到的東西至少 44×44、返回鍵不會連帶觸發大廳的按鈕（DP-01）、怎麼玩／進階設定／暫停／快速開局都在。
// 跑法：PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/drawparty-test/layout.e2e.mjs
import { strict as assert } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
let passed = 0;
function check(ok, msg) { assert.ok(ok, msg); console.log('✓', msg); passed++; }

const VPS = { '手機 390×844': { width: 390, height: 844 }, 'iPad 直 820×1180': { width: 820, height: 1180 }, 'iPad 橫 1180×820': { width: 1180, height: 820 } };
const browser = await chromium.launch();

async function open(viewport, init) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'dp.test') return route.abort();
    const path = resolve(root, '.' + decodeURIComponent(u.pathname));
    if (!path.startsWith(resolve(root) + sep)) return route.abort();
    try { await readFile(path); return await route.fulfill({ path }); } catch { return route.fulfill({ status: 404, body: '' }); }
  });
  await ctx.addInitScript((init) => {
    // 外殼的「返回」：記下次數，不真的離開
    history.back = function () { window._exited = (window._exited || 0) + 1; };
    try {
      localStorage.setItem('warmth.drawparty.settings', JSON.stringify({ sound: false, haptics: false, aiPace: 'fast' }));
      for (const [k, v] of Object.entries(init || {})) localStorage.setItem(k, v);
    } catch (e) { /* 略過 */ }
  }, init || {});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://dp.test/os/DrawParty.html');
  await page.waitForSelector('.dp-lobby');
  return { ctx, page, errors };
}

/** 版面量測：左右溢出、太小的按鈕、跑出畫面的按鈕 */
function audit(page) {
  return page.evaluate(() => {
    const vw = innerWidth, out = { over: [], small: [], off: [] };
    const de = document.documentElement, v = document.getElementById('dpview');
    if (de.scrollWidth > de.clientWidth) out.over.push('document ' + de.scrollWidth + '>' + de.clientWidth);
    if (v && v.scrollWidth > v.clientWidth) out.over.push('#dpview ' + v.scrollWidth + '>' + v.clientWidth);
    const shown = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let p = el; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false; } return true; };
    const inScroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
    const name = el => (el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : el.tagName.toLowerCase()) + ' ' + JSON.stringify((el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 16));
    for (const el of document.querySelectorAll('#dp button, #dp a[href], #dp input:not([type=hidden]), #dp select, #dp textarea, #dp [data-a], #dp summary')) {
      if (el.tagName === 'INPUT' && /checkbox|radio/.test(el.type) && el.closest('label')) continue; // 開關：按的是整個 label
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) out.small.push(name(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      if (r.right > vw + 1 && !inScroller(el)) out.off.push(name(el) + ' right=' + Math.round(r.right));
    }
    for (const k of Object.keys(out)) out[k] = [...new Set(out[k])];
    return out;
  });
}
async function layoutOK(page, where) {
  await page.waitForTimeout(250);
  const a = await audit(page);
  check(!a.over.length, where + '：沒有左右溢出' + (a.over.length ? '（' + a.over.join('、') + '）' : ''));
  check(!a.small.length, where + '：按得到的東西都至少 44×44' + (a.small.length ? '（' + a.small.slice(0, 6).join('、') + '）' : ''));
  check(!a.off.length, where + '：沒有按鈕跑出畫面' + (a.off.length ? '（' + a.off.slice(0, 6).join('、') + '）' : ''));
}
const screen = page => page.evaluate(() => document.getElementById('dp').getAttribute('data-screen'));
const back = page => page.click('#dp .dp-head [data-a=back]');

for (const [vn, vp] of Object.entries(VPS)) {
  const { ctx, page, errors } = await open(vp);
  await layoutOK(page, vn + ' 大廳');
  await page.evaluate(() => document.getElementById('dpview').scrollTo(0, 99999)); await layoutOK(page, vn + ' 大廳（捲到底）');
  for (const s of ['works', 'words', 'records', 'studio']) {
    await page.click('[data-a=go][data-s=' + s + ']');
    await page.waitForFunction(s => document.getElementById('dp').getAttribute('data-screen') === s, s);
    if (s === 'studio') await page.waitForSelector('.dpc-cv');
    await layoutOK(page, vn + ' ' + s);
    await back(page); await page.waitForSelector('.dp-lobby');
  }
  await page.click('[data-a=settings]'); await page.waitForSelector('.dp-settings'); await layoutOK(page, vn + ' 設定');
  await back(page); await page.waitForSelector('.dp-lobby');
  // 怎麼玩
  await page.click('.dp-big [data-a=howto][data-m=classic]'); await page.waitForSelector('#dpsheet .dp-how li');
  check((await page.locator('#dpsheet .dp-how li').count()) >= 3, vn + ' 怎麼玩：有分步驟說明');
  await layoutOK(page, vn + ' 怎麼玩');
  await page.click('#dpsheet .dp-row [data-a=sheetx]'); await page.waitForTimeout(350);
  check(!(await page.locator('#dpsheet .dp-how').count()), vn + ' 怎麼玩：按「知道了」會關上');
  // 開房間：進階設定收起來、開始列不擋點擊
  await page.click('.dp-big [data-a=start][data-m=classic]'); await page.waitForSelector('.dp-lroom');
  check(!(await page.locator('.dp-adv').evaluate(d => d.open)), vn + ' 開房間：進階設定預設收起來');
  check(/題庫|分類/.test(await page.locator('.dp-adv > summary').innerText()), vn + ' 開房間：收起來時看得到目前的題目設定摘要');
  check(await page.locator('.dp-fillcard [data-k=ai]').count() === 1, vn + ' 開房間：「角色補位」不收進進階設定');
  check(await page.locator('.dp-startbar').evaluate(el => getComputedStyle(el).pointerEvents === 'none' && getComputedStyle(el.querySelector('[data-a=start]')).pointerEvents !== 'none'), vn + ' 開房間：開始列只有按鈕會擋點擊');
  await layoutOK(page, vn + ' 開房間');
  await page.click('.dp-adv > summary');
  check(await page.locator('.dp-adv [data-k=cats]').isVisible(), vn + ' 開房間：打開進階設定看得到分類');
  await page.evaluate(() => document.getElementById('dpview').scrollTo(0, 99999)); await layoutOK(page, vn + ' 開房間（進階設定打開、捲到底）');
  // DP-01：從子畫面按返回，只回到大廳，不會連帶按到大廳同一個位置的按鈕、也不會離開遊戲
  await back(page); await page.waitForSelector('.dp-lobby'); await page.waitForTimeout(300);
  check(await screen(page) === 'lobby' && !(await page.locator('#dpsheet .dp-sheet').count()), vn + ' 開房間按返回：回到大廳，沒有多跳出別的東西');
  check((await page.evaluate(() => window._exited || 0)) === 0, vn + ' 開房間按返回：沒有連帶離開遊戲');
  await page.click('.dp-big [data-a=start][data-m=guess]'); await page.waitForSelector('.dp-lroom'); await layoutOK(page, vn + ' 開房間（你畫我猜）');
  await back(page); await page.waitForSelector('.dp-lobby');
  check(!errors.length, vn + '：沒有頁面錯誤' + (errors.length ? '（' + errors.join('；') + '）' : ''));
  await ctx.close();
}

// 快速開局：讀舊的房間設定（存檔格式不變），大廳多一顆「上次玩的」
{
  const { ctx, page } = await open(VPS['手機 390×844'], { 'warmth.drawparty.room.chain': JSON.stringify({ cfg: { mode: 'rush' }, want: 4 }) });
  const q = page.locator('.dp-quick[data-m=rush]');
  check(await q.count() === 1, '大廳：有上次玩的玩法時出現「快速開局」');
  await q.click(); await page.waitForSelector('.dp-lroom');
  check(/極速傳話/.test(await page.locator('.dp-modepick').innerText()), '快速開局：直接開好上次的玩法');
  await ctx.close();
}

// 本機遊戲可以暫停：計時停住、有遮罩、按繼續回來
{
  const { ctx, page, errors } = await open(VPS['手機 390×844']);
  await page.click('.dp-big [data-a=start][data-m=classic]'); await page.waitForSelector('.dp-lroom');
  await page.click('.dp-startbar [data-a=start]'); await page.waitForSelector('.dp-head [data-a=pause]', { timeout: 15000 });
  await layoutOK(page, '手機 傳話回合');
  await page.click('.dp-head [data-a=pause]'); await page.waitForSelector('.dp-pause');
  const t1 = await page.locator('.dp-head [role=timer]').innerText(); await page.waitForTimeout(2200);
  const t2 = await page.locator('.dp-head [role=timer]').innerText();
  check(t1 === t2, '暫停：計時停住（' + t1.trim() + '）');
  await layoutOK(page, '手機 暫停');
  await page.click('.dp-pause [data-a=resume]'); await page.waitForTimeout(300);
  check(!(await page.locator('.dp-pause').count()), '暫停：按「繼續」回到遊戲');
  await page.waitForTimeout(2200);
  check((await page.locator('.dp-head [role=timer]').innerText()) !== t2, '暫停：繼續之後計時接著走');
  check(!errors.length, '暫停：沒有頁面錯誤' + (errors.length ? '（' + errors.join('；') + '）' : ''));
  await ctx.close();
}

// 依樣畫葫蘆：暫停時「記住它」的倒數也要停住（DP-R2）
{
  const { ctx, page, errors } = await open(VPS['手機 390×844'], { 'warmth.drawparty.room.chain': JSON.stringify({ cfg: { mode: 'copy', peek: 20 }, want: 3 }) });
  await page.click('.dp-quick[data-m=copy]'); await page.waitForSelector('.dp-lroom');
  await page.click('.dp-startbar [data-a=start]'); await page.waitForSelector('.dp-head [data-a=pause]', { timeout: 15000 });
  // 第一頁畫一筆交出去
  const cv = page.locator('.dp-task canvas').last(); const bx = await cv.boundingBox();
  await page.mouse.move(bx.x + bx.width * 0.3, bx.y + bx.height * 0.3); await page.mouse.down();
  await page.mouse.move(bx.x + bx.width * 0.6, bx.y + bx.height * 0.6, { steps: 8 }); await page.mouse.up();
  await page.click('.dp-task [data-a=submit]');
  await page.waitForSelector('[data-k=peekn]', { timeout: 30000 });
  await page.waitForTimeout(1200);
  await layoutOK(page, '手機 依樣畫葫蘆記憶');
  // 「記住它」蓋住了上方的暫停鍵，卡片上要有自己的暫停
  await page.click('.dp-peek [data-a=pause]', { timeout: 3000 }); await page.waitForSelector('.dp-pause');
  const n1 = await page.locator('[data-k=peekn]').innerText(); await page.waitForTimeout(2600);
  const n2 = await page.locator('[data-k=peekn]').innerText();
  check(n1 === n2, '依樣畫葫蘆：暫停時記憶倒數停住（' + n1 + '）');
  await page.click('.dp-pause [data-a=resume]'); await page.waitForTimeout(2300);
  const n3 = await page.locator('[data-k=peekn]').innerText();
  check(Number(n3) < Number(n2) && Number(n2) - Number(n3) <= 3, '依樣畫葫蘆：繼續之後記憶倒數接著走（' + n2 + '→' + n3 + '）');
  check(!errors.length, '依樣畫葫蘆暫停：沒有頁面錯誤' + (errors.length ? '（' + errors.join('；') + '）' : ''));
  await ctx.close();
}

await browser.close();
console.log(`\n✓ ${passed} 項通過`);
