// 很長的好友動態：兩百則照時間排、一頁接一頁讀下去，不重複也不漏；照片捲到附近才下載、看不到的不畫；正在讀的時候有人發新的，
// 只說一聲、畫面不跳；留一樣東西只動那一則；往下拉重新整理。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { sql } from './signin.mjs';
import { F, V, at, on, ok, until, start, page, friends, entry, face, photos, media, post, finger } from './moments-lib.mjs';

const N = 200, a = await account('藍瀨', face('aobuta-mai.jpg')), pals = await Promise.all(['Haru', '小滿', '北野', '木棉'].map((n, i) => account(n, face(['aobuta-sakuta.jpg', 'aobuta-tomoe.jpg', 'aobuta-rio.jpg', 'aobuta-shoko.jpg'][i])))); for (const b of pals) { await befriend(a, b); await b.rpc('moment_doors', { p_open: [a.me.id] }); }
await start(a); const shots = await photos(a, [['紅', 800, 600], ['綠', 600, 800], ['藍', 800, 800], ['黃', 900, 600]]);
/** 第 1 則最舊。每四則有一則帶一到三張照片 */
await Promise.all(pals.map(async (b, k) => { for (let i = k + 1; i <= N; i += 4) { const n = i % 16 < 4 ? 1 + i % 3 : 0, pics = []; for (let j = 0; j < n; j++) { const [w, h] = [[800, 600], [600, 800], [800, 800], [900, 600]][(i + j) % 4]; pics.push({ id: await media(b, shots[(i + j) % 4].buffer), w, h }); } await post(b, { text: '第 ' + i + ' 則。' + '今天走了平常不走的那條路，巷口的貓還在同一個位置。'.repeat(1 + i % 5), ...(n && { photos: pics }) }); } }));
const OURS = "author = any(array[" + pals.map((b) => "'" + b.me.id + "'::uuid").join() + '])';   // 同一個資料庫裡還有別的測試在跑
await sql("update public.warmth_link_moments set at = now() - (200 - substring(text from '第 ([0-9]+) 則')::int) * interval '3 hours' - interval '1 minute' where " + OURS); const total = (await sql("select sum(jsonb_array_length(body -> 'photos'))::int n from public.warmth_link_moments where body ? 'photos' and " + OURS))[0].n;

// ---------- 第一頁：只下載看得到的 ----------
const asked = []; a.p.on('request', (r) => { const m = /warmth_link_(\w+)$/.exec(r.url()); if (m) asked.push(m[1]); }); const times = (n) => asked.filter((x) => x === n).length, nums = () => F(a).evaluate((v) => [...document.querySelectorAll(v + '.mo-e .mo-tx')].map((n) => +/第 (\d+) 則/.exec(n.textContent)?.[1]), V);
await page(a); await friends(a); await entry(a, '第 200 則').waitFor(); await sleep(900); const first = await nums(); assert.ok(first.length >= 15 && first.length <= 45, '一開始讀了 ' + first.length + ' 則'); assert.ok(times('media') < 16, '一開始就下載了 ' + times('media') + ' 張'); ok('兩百則：一開始只讀 ' + first.length + ' 則、下載 ' + times('media') + ' 張照片（全部有 ' + total + ' 張）');

// ---------- 往下讀，中間有人發新的 ----------
const scroll = (to) => F(a).evaluate(async ([v, to]) => { const b = document.querySelector(v + '.so-body'); for (let i = 0; i < 400; i++) { const end = b.scrollHeight - b.clientHeight - b.scrollTop < 4, n = document.querySelectorAll(v + '.mo-e').length; if (n >= to && (to < 200 || end)) break; b.scrollTop += 620; await new Promise((r) => setTimeout(r, end ? 90 : 34)); } return document.querySelectorAll(v + '.mo-e').length; }, [V, to]);
await scroll(80); await sleep(500); const spot = () => F(a).evaluate((v) => { const b = document.querySelector(v + '.so-body'), y = b.getBoundingClientRect().top, el = [...document.querySelectorAll(v + '.mo-e')].find((n) => n.getBoundingClientRect().bottom > y + 40); return [/第 (\d+) 則/.exec(el.textContent)[1], Math.round(el.getBoundingClientRect().top)]; }, V), here = await spot();
await post(pals[0], { text: '剛剛發的一則。' }); await until(async () => /1 則新動態/.test(await on(a, '.mo-new').innerText()), '說一聲有新的', 25000); assert.deepEqual(await spot(), here, '正在讀的地方跳掉了'); assert.equal((await nums()).includes(undefined), false); assert.equal(await at(a, '.mo-e', '剛剛發的一則').count(), 0); ok('讀到第 ' + here[0] + ' 則的時候有人發新的：只說一聲，那一則一個像素都沒動');
assert.equal(await scroll(N), N); const list = await nums(); assert.deepEqual(list, Array.from({ length: N }, (_, i) => N - i), '順序不對、有重複或漏掉的'); ok('一路讀到最舊的一則：兩百則照時間排，不重複也不漏');

// ---------- 畫面輕不輕 ----------
const drawn = await F(a).evaluate((v) => [...document.querySelectorAll(v + '.mo-e')].filter((n) => n.firstElementChild?.checkVisibility({ contentVisibilityAuto: true })).length, V); assert.ok(drawn < 24, '同時畫了 ' + drawn + ' 則');
await F(a).evaluate((v) => { window.moved = new Set(); new MutationObserver((l) => l.forEach((m) => window.moved.add((m.target.nodeType === 1 ? m.target : m.target.parentNode).closest('.mo-e')?.dataset.at || (m.target.closest?.('.mo-e') ? 'one' : m.target.className)))).observe(document.querySelector(v + '.mo-flow'), { childList: true, subtree: true, attributes: true, characterData: true }); [...document.querySelectorAll(v + '.mo-e')].forEach((n, i) => { n.dataset.at = i; }); }, V); await sleep(200); await F(a).evaluate(() => window.moved.clear());
const low = entry(a, '第 1 則'); await low.locator('.give').click(); await on(a, '.mo-tray button', '喜歡').click(); await low.locator('.give[aria-label="你留下了一朵花"]').waitFor(); await sleep(300); assert.deepEqual(await F(a).evaluate(() => [...window.moved]), ['199']); ok('同時只畫 ' + drawn + ' 則；留下一朵花，只有那一則重畫');

// ---------- 新的、往下拉 ----------
await on(a, '.mo-new').click(); await entry(a, '剛剛發的一則').waitFor(); await until(() => F(a).evaluate((v) => document.querySelector(v + '.so-body').scrollTop < 4, V), '回到最上面'); assert.equal((await nums()).length, N + 1); await sleep(500);
const touch = await finger(a), n0 = times('moments'); await touch('Start', 195, 320); for (let i = 1; i <= 12; i++) { await touch('Move', 195, 320 + i * 18); await sleep(24); } assert.equal(await F(a).evaluate((v) => getComputedStyle(document.querySelector(v + '.mo-pull')).opacity, V), '1'); await touch('End'); await until(() => times('moments') > n0, '重新讀'); await until(() => F(a).evaluate((v) => !document.querySelector(v + '.mo-pull').classList.contains('go') && !document.querySelector(v + '.so-body > *').style.transform, V), '收回去'); assert.equal((await nums()).length, N + 1); ok('按了才放進來；往下拉會重新讀，已經讀過的都還在');

assert.deepEqual(a.errors, [], '頁面有錯誤'); await done(); process.exit(0);
