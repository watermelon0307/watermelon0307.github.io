// 放進動態的卡片：作品進度、推角、周邊、清單、自我介紹卡、我的主頁、好友的名片，每一種都從自己的東西裡挑得到、對方點得開；
// 從別的畫面（作品、遊戲成績）帶著卡片回來，正在寫的那一則和打好的字都還在。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, at, on, ok, until, line, toast, say, back, start, page, friends, pen, send, entry, go, post, face, clean } from './moments-lib.mjs';

const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')); await befriend(a, b); await a.rpc('moment_doors', { p_open: [b.me.id] }); await b.rpc('moment_doors', { p_open: [a.me.id] });
const id = Object.fromEntries(['work', 'oshi', 'goods', 'list', 'intro', 'score'].map((k) => [k, randomUUID()]));
await a.rpc('works_put', { p_items: [{ id: id.work, title: '葬送的芙莉蓮', kind: 'anime', state: 'doing', progress: 18, total: 28, unit: 'ep' }] }); await a.rpc('list_save', { p_id: id.list, p_list: { title: '冬天一個人看', items: [] } }); await a.rpc('list_add', { p_id: id.list, p_works: [id.work] });
await a.rpc('oshi_put', { p_oshi: { id: id.oshi, name: '費倫', work: '葬送的芙莉蓮', who: 'friends' } }); await a.rpc('goods_put', { p_items: [{ id: id.goods, name: '修塔爾克立牌', type: 'stand', state: 'own' }] }); await a.rpc('card_save', { p_id: id.intro, p_data: { purpose: 'watch', title: '小野的名片', line: '只看完結的', template: 'obi', ink: 'red', who: 'friends', fields: [] } });
await a.rpc('arcade_save', { p_id: id.score, p_game: 'bingo', p_data: { board: 'anime', marks: '1'.repeat(25) } });

// ---------- 一種一種挑 ----------
await start(a); await page(a); await friends(a); await at(a, '.mo-none button').click(); await at(a, '.mo-ink textarea').waitFor(); await F(a).fill(V + '.mo-ink textarea', '最近在看這個。');
const put = async (kind, pick) => { await at(a, '.mo-tools button', '卡片').click(); await on(a, '.so-sheet h2', '放一張卡片').waitFor(); await on(a, '.so-sheet .so-row', kind).click(); if (pick) { await on(a, '.so-sheet button', pick).click(); } };
for (const [kind, label, title, pick] of [['推角', '推角', '費倫', '費倫'], ['周邊', '周邊', '修塔爾克立牌', '修塔爾克立牌'], ['清單', '坑單', '冬天一個人看', '冬天一個人看'], ['自我介紹卡', '自我介紹卡', '小野的名片', '小野的名片'], ['我的主頁', '個人主頁', '藍瀨'], ['好友的名片', '名片', 'Haru', 'Haru'], ['作品進度', '作品', '葬送的芙莉蓮', '葬送的芙莉蓮']]) {
  await put(kind, pick); await until(async () => { const t = await line(at(a, '.mo-got.card')); return t.startsWith(label + '|') && t.includes(title); }, kind + '：' + title); assert.equal(await at(a, '.mo-ink textarea').inputValue(), '最近在看這個。');
}
await clean(a, '卡片放進去', { wide: false }); ok('七種卡片都從自己的東西裡挑得到，換一張就換掉原本那張，寫好的字不動');

// ---------- 走去別的畫面再帶回來 ----------
await put('遊戲成績'); await until(async () => (await F(a).locator('.mo-layer .so-view').count()) > 2, '走到小遊戲'); await go(a, 'compose', { type: 'score', card: { t: 'score', id: id.score } }); await until(async () => /^遊戲成績\|/.test(await line(at(a, '.mo-got.card'))), '成績帶回來'); assert.equal(await at(a, '.mo-ink textarea').inputValue(), '最近在看這個。'); await until(async () => (await F(a).locator('.mo-layer .so-view').count()) === 2, '應該回到正在寫的那一則，不是再開一頁');
await send(a); await toast(a, '發布了'); await entry(a, '最近在看這個').locator('.so-linkcard').waitFor(); ok('去小遊戲挑成績，回來還是原本在寫的那一則');

// ---------- 對方點得開 ----------
const all = [['work', id.work, '葬送的芙莉蓮'], ['oshi', id.oshi, '費倫'], ['goods', id.goods, '修塔爾克立牌'], ['list', id.list, '冬天一個人看'], ['intro', id.intro, '只看完結的'], ['home', a.me.id, '藍瀨'], ['person', a.me.id, '藍瀨']]; for (const [t, x] of all) await post(a, { text: '這是 ' + t + ' 卡片', card: { t, id: x } });
await start(b); await page(b); await friends(b); for (const [t, , word] of all) {
  const c = entry(b, '這是 ' + t + ' 卡片').locator('.so-linkcard'); await c.scrollIntoViewIfNeeded(); await c.click(); await until(async () => (await F(b).locator('.mo-layer .so-view').count()) > 1, t + ' 打開'); await until(() => F(b).evaluate(([v, w]) => { const n = [...document.querySelectorAll(v)].at(-1); return !n.classList.contains('mo-feed') && !n.querySelector('.so-empty') && (n.innerText.includes(w) || !!n.querySelector('canvas,svg.pf-card')); }, [V.trim(), word]), t + ' 的內容：' + word); await b.p.evaluate(() => WarmthOS.back()); await until(async () => (await F(b).locator('.mo-layer .so-view:not(.out)').count()) === 1, '回到動態');
}
ok('對方點每一種卡片，都打開那一樣東西');
for (const x of [a, b]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);
