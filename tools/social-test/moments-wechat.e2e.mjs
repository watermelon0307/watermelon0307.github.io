// 微信排版的朋友圈：上面那一排只有一個「角色｜好友」，切得到好友的動態，也切得回來。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, at, until, say, start, page, friends, face, post, ok } from './moments-lib.mjs';
const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')); await befriend(a, b); await b.rpc('moment_doors', { p_open: [a.me.id] }); await a.rpc('moment_doors', { p_open: [b.me.id] });
await post(b, { text: '校慶那天的天空。' });
await start(a); await a.p.evaluate(() => { localStorage.setItem('warmth.chat.look.style', 'green'); }); await page(a); await sleep(800);
const D = process.env.SHOTS + '/moments/'; await a.p.screenshot({ path: D + 'wx-0.png' });
assert.equal(await F(a).locator('#mroot .wxm-bar .mo-sw').count(), 1);
await friends(a); await say(a, '.mo-e .mo-tx', '校慶那天的天空'); await a.p.screenshot({ path: D + 'wx-1.png' });
await at(a, '.mo-sw button', '角色').click(); await sleep(400); await F(a).evaluate(() => { const m = document.querySelector('#mfeed'); m.scrollTop = 600; }); await sleep(500); await a.p.screenshot({ path: D + 'wx-2.png' });
assert.deepEqual(a.errors, []); ok('微信排版也能切'); await done(); process.exit(0);
