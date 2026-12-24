// 新增好友：用虹信號或好友碼找人、找不到的時候說清楚、自己的名片（給對方掃、分享連結、複製虹信號），新的申請會跳出數字。
import assert from 'node:assert/strict';
import { account, open, done, sleep } from './kit.mjs';
const until = async (fn, word, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch(() => null); if (r) return r; await sleep(100); } throw new Error('沒有等到：' + word); };
const a = await account('小安'), b = await account('藍瀨'); await b.rpc('handle_set', { p_handle: 'lanlan_07' });
const F = () => a.frame('Social.html'), V = (sel) => F().locator('.so-view').last().locator(sel), flat = (t) => t.split(/\s*\n\s*/).filter(Boolean).join('|'), has = (sel, word) => until(async () => (await V(sel).allInnerTexts()).some((t) => flat(t).includes(word)), sel + ' 裡的「' + word + '」');
// 機器忙的時候換色調會慢半拍：不乾淨就等一下再看一次，還是不乾淨才算
const clean = async (what) => { for (const t of ['mist', 'night']) { await a.tone(t); let r = await a.audit('Social.html'); if (r.length) { await sleep(900); r = await a.audit('Social.html'); } assert.deepEqual(r, [], what + '，' + t); } await a.tone('mist'); };
const back = async () => { await V('[aria-label="返回"]').click(); await until(async () => (await F().locator('.so-view').count()) === 1, '回到新增好友'); };

await open(a); await a.nav('Social.html#add'); await has('.pe-visit h2', '小安'); await V('.pe-visit .so-qr').waitFor(); await clean('新增好友');
await V('.so-find input').fill('nobody_here'); await V('.so-find input').press('Enter'); await has('.pe-miss', '找不到「nobody_here」');
await V('.so-find input').fill('lanlan_07'); await V('.pe-door').filter({ hasText: '找「lanlan_07」' }).click(); await has('.pe-head h2', '藍瀨'); await has('.pe-card', '用虹信號找到'); await back();
await V('.so-find input').fill(b.me.code); await V('.so-find input').press('Enter'); await has('.pe-head h2', '藍瀨'); await has('.pe-card', '用好友碼找到'); await back(); await V('.so-find [aria-label="清除"]').click(); console.log('✓ 用虹信號、好友碼找得到人；找不到就說清楚');
await F().evaluate(() => { window.copied = []; const put = (t) => { window.copied.push(t); return Promise.resolve(); }; Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: put }, configurable: true }); });
await V('.pe-visit footer button').filter({ hasText: '分享連結' }).click(); await V('.pe-visit .id').click(); const got = await until(async () => { const l = await F().evaluate(() => window.copied); return l.length === 2 && l; }, '複製兩次'); assert.match(got[0], new RegExp('index\\.html\\?add=' + a.me.code + '$')); assert.equal(got[1], a.me.handle);
await V('.pe-visit .code').click(); await F().locator('.so-sheet .so-qr').waitFor(); await sleep(400); await clean('我的二維碼'); await F().locator('.so-sheet [aria-label="關閉"]').click(); console.log('✓ 自己的名片：分享的連結帶著好友碼，點虹信號就複製，二維碼可以放大');
await b.rpc('apply', { p_user: a.me.id, p_note: '嗨' }).catch(async () => { await b.rpc('lookup', { p_by: 'code', p_key: a.me.code }); await b.rpc('apply', { p_user: a.me.id, p_note: '嗨' }); }); await has('.pe-door', '新的朋友|1'); await a.size(820, 1180); await sleep(400); await clean('新增好友（平板）'); await a.size(390, 844);
await V('.pe-door').filter({ hasText: '新的朋友' }).click(); await has('.pe-letter', '嗨'); console.log('✓ 有人來申請，這一頁不用重新整理就看得到');
assert.deepEqual(a.errors, []); await done(); console.log('全部通過'); process.exit(0);
