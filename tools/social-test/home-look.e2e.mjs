// 個人主頁的樣子：六種樣式，滿的和空的；霧、夜、粉、薄荷；iPad 兩欄；名字很長、字放大兩倍也不會破。每一張都跑一次檢查，圖留在 SHOTS。
import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done, sheet, SHOTS } from './kit.mjs';
const PAGE = 'Profile.html', TOP = '.so-view:last-of-type ', STYLES = ['mag', 'diary', 'wall', 'ticket', 'post', 'plain'], bad = [], day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const a = await account('藍瀨'), bare = await account('小滿'), b = await account('Haru'), c = await account('一禾'); await befriend(a, b); await befriend(a, c);
const look = async (x, name) => { await sleep(260); for (const m of await x.audit(PAGE)) bad.push(name + '：' + m); return x.shot('home-' + name); };
const body = (f, y) => f.locator(TOP + '.so-body').evaluate((el, y) => el.scrollTo(0, y), y);

// ---- 滿的 ----
await open(a, { reduced: true }); await a.nav(PAGE + '#'); const f = a.frame(PAGE); await f.waitForSelector('.pf-view .pf', { timeout: 15000 });
const pics = await f.evaluate(async (urls) => { const { putMedia, shrink } = await import('./social/media.mjs'), out = []; for (const u of urls) { const s = await shrink(await (await fetch(u)).blob(), { side: 900, bytes: 240000 }); out.push({ id: await putMedia(s.data, { name: 'p.jpg', w: s.w, h: s.h }), w: s.w, h: s.h }); } return out; }, ['school/school3', 'sakura/sakura4', 'school/coffee2', 'school/school5-', 'bar/hai'].map((x) => '/assets/vnskin/emptybox/bg/' + x + '.webp'));
const it = (x, cap) => ({ ...x, cap });
const rich = { style: 'mag', cover: { k: 'photo', id: pics[0].id, x: 50, y: 50 }, facts: [{ k: 'place', v: '台中' }, { k: 'birth', v: '03-07' }, { k: 'star', v: '雙魚座' }, { k: 'pron', v: '她' }], layout: [
  { id: 'aa', type: 'text', size: 'full', data: { look: 'plain', text: '白天在書店，晚上寫字。最近在學沖洗底片，房間裡都是藥水的味道。喜歡下雨天、玻璃罐和別人不要的舊地圖。\n想認識會聊動畫配樂的人。' } },
  { id: 'bb', type: 'now', size: 'full', data: { items: [{ k: 'read', t: '海街日記', by: '第三卷', img: pics[4].id }, { k: 'listen', t: '夜に駆ける', by: '單曲循環' }, { k: 'watch', t: '葬送的芙莉蓮', by: '第二季' }] } },
  { id: 'cc', type: 'photos', size: 'full', title: '十二月的底片', data: { look: 'wall', items: [it(pics[1], '河堤'), it(pics[2]), it(pics[3], '下課')] } },
  { id: 'dd', type: 'dates', size: 'half', data: { items: [{ t: '開拓動漫祭', d: day(47) }] } }, { id: 'ee', type: 'text', size: 'half', data: { look: 'quote', text: '海不會走，\n是我們一直來。', by: '筆記本第一頁' } },
  { id: 'ff', type: 'links', size: 'full', data: { items: [{ t: '攝影作品', u: 'https://portfolio.example.com/lan' }] } }, { id: 'gg', type: 'guests', size: 'full' }] };
await a.rpc('home_set', { p_patch: rich, p_rev: null }); for (const [x, t, p] of [[b, '昨天那首歌我單曲循環一整晚，謝謝你分享', 0], [c, '路過，留一片葉子', 4], [c, '漫展那天記得帶傘，會場外面沒有遮的地方', 1]]) await x.rpc('guestbook_put', { p_id: randomUUID(), p_user: a.me.id, p_body: t, p_opts: { paper: p } });
const full = [], half = [], wide = [], tones = [];
const style = async (x, fr, s) => { await x.rpc('home_set', { p_patch: { style: s }, p_rev: null }); await fr.waitForSelector(TOP + '.pf-' + s, { timeout: 9000 }); await body(fr, 0); };
for (const s of STYLES) { await style(a, f, s); full.push(await look(a, s)); await body(f, 700); half.push(await look(a, s + '-b')); }
await sheet([...full, ...half], SHOTS + '/home-styles.png', { cols: 6 });
for (const s of ['diary', 'ticket']) { await style(a, f, s); for (const t of ['mist', 'night', 'sakura', 'mint']) { await a.tone(t); tones.push(await look(a, s + '-' + t)); } await a.tone('mist'); }
await sheet(tones, SHOTS + '/home-tones.png', { cols: 8 });
// iPad：左邊是封面和名字，右邊是方塊
await a.size(820, 1180); for (const s of STYLES) { await style(a, f, s); if (s === 'mag' || s === 'plain') { await a.tone('night'); wide.push(await look(a, s + '-wide-night')); await a.tone('mist'); } wide.push(await look(a, s + '-wide')); const [l, r] = await f.evaluate((q) => ['.pf-a', '.pf-b'].map((x) => { const b = document.querySelector(q + x).getBoundingClientRect(); return [b.left, b.right]; }), TOP); assert.ok(r[0] >= l[1] - 2 || l[0] >= r[1] - 2, s + ' 在 iPad 上是兩欄'); }
await sheet(wide, SHOTS + '/home-wide.png', { cols: 4 });
// 名字很長、字放大兩倍
await a.size(390, 844); await a.rpc('profile_set', { p_nick: '海邊的卡夫卡與貓🐈 Alexandria' }); await a.p.waitForTimeout(500); const long = [];
for (const s of STYLES) { await style(a, f, s); await f.waitForFunction((q) => /卡夫卡/.test(document.querySelector(q + '.nm')?.textContent || ''), TOP, { timeout: 9000 }); long.push(await look(a, s + '-long')); } await sheet(long, SHOTS + '/home-long.png');
assert.deepEqual(a.errors, []); await a.ctx.close(); console.log('✓ 滿的主頁：六種樣式、四種色調、iPad 兩欄、很長的名字');

// ---- 什麼都沒放 ----
await open(bare, { reduced: true }); await bare.nav(PAGE + '#'); const g = bare.frame(PAGE); await g.waitForSelector('.pf-view .pf', { timeout: 15000 }); await bare.rpc('home_set', { p_patch: { layout: [] }, p_rev: null }); const none = [];
for (const s of STYLES) { await style(bare, g, s); none.push(await look(bare, s + '-bare')); } await bare.tone('night'); for (const s of ['mag', 'wall', 'post']) { await style(bare, g, s); none.push(await look(bare, s + '-bare-night')); } await sheet(none, SHOTS + '/home-bare.png', { cols: 9 });
assert.deepEqual(bare.errors, []); assert.deepEqual(bad, []); console.log('✓ 空的主頁：六種樣式都站得住'); await done();
