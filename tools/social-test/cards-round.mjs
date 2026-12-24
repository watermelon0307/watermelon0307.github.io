// 名片的每一個畫面走一遍：霧、夜兩種色調都不能有超出、切字、按不到、太小、看不清楚。cards-screens（手機）和 cards-wide（平板）共用。
//   TONES=1 另外留下四種色調的截圖（t-<寬>-<畫面>.png）
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { put, say, wait, enter } from './cards-lib.mjs';
const P = 'Profile.html', L = 'Link.html';
export async function screens(width, height) {
  const a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澄'), z = await account('默'), bad = [], room = await befriend(a, b); await befriend(a, c);
  const mine = []; for (const k of ['watch', 'game', 'oc', 'work']) mine.push(await put(a, k)); await a.rpc('card_code', { p_id: mine[0] });
  const theirs = await put(b, 'rp'), his = await put(b, 'game', { template: 'poster', ink: 'cobalt' }), gone = await put(b, 'daily'), far = await put(c, 'oc', { who: 'all', template: 'wall', ink: 'green' });
  for (const [id, d] of [[theirs, { note: '線下展認識的，聊得來', folder: '同好' }], [his, {}], [gone, { folder: '同好' }], [far, { note: '想找他對戲' }]]) await a.rpc('card_keep', { p_id: id, p_data: d }); await b.rpc('card_drop', { p_id: gone });
  await say(b, room, 'text', '這是我的自我介紹卡'); for (const [w, card] of [[b, { t: 'intro', id: theirs }], [a, { t: 'intro', id: mine[0] }], [a, { t: 'person', id: c.me.id }]]) await say(w, room, 'card', '', { card });
  const group = (await a.rpc('group_create', { p_name: '夜貓子小隊', p_ids: [b.me.id, c.me.id] })).room; await say(c, group, 'text', '晚上有人要一起看嗎');
  await open(a, { width, height }); const f = () => a.frame(P), g = () => a.frame(L), top = () => f().locator('.so-view').last(), shut = async () => { await f().locator('.so-sheet [aria-label="關閉"]').last().click(); await sleep(400); }, tab = async (t) => { await f().locator('.pc-ed-t [role=tab]', { hasText: t }).click(); await sleep(350); };
  const see = async (name, part = P, x = a) => { for (const t of ['mist', 'night']) { await x.tone(t); await sleep(200); const r = await x.audit(part); if (r.length) { bad.push(width + ' ' + name + ' ' + t + '：' + r.join('；')); console.log(bad.at(-1)); } } if (process.env.TONES) await x.tones('t-' + width + '-' + name); else await x.tone('mist'); };

  await a.nav(P + '#cards'); await wait(f(), '.pc-leaf'); await sleep(800); await see('hand'); await f().locator('[aria-label="新名片"]:visible').first().click(); await sleep(900); await see('starts');
  await a.nav(P + '#card=' + mine[0]); await wait(f(), '.pc-flip'); await sleep(700); await see('mine'); await f().locator('.pc-flip:visible').click(); await sleep(600); await see('back');
  await top().locator('.so-foot .main').click(); await sleep(900); await see('share'); await f().locator('.pc-act', { hasText: '存圖片' }).click(); await f().waitForSelector('.pc-shot img', { timeout: 30000 }); await sleep(500); await see('picture');
  await a.nav(P + '#card=' + theirs); await wait(f(), '.pc-see .pc-news'); await sleep(900); await see('theirs');
  await a.nav(P + '#kept'); await wait(f(), '.pc-k'); await sleep(900); await see('kept'); await f().locator('.pc-k:visible .so-ib').last().click(); await sleep(400); await f().locator('.so-menu button', { hasText: '備註' }).click(); await sleep(600); await see('note'); await shut();

  await a.nav(P + '#cards'); await wait(f(), '.pc-leaf'); await sleep(600); for (let i = 0; i < 3; i++) { await f().locator('.pc-fan:visible').press('ArrowRight'); await sleep(400); }
  await top().locator('.so-foot button', { hasText: '編輯' }).click(); await wait(f(), '.pc-tpl'); await sleep(900); await see('edit-look'); for (const [t, n] of [['內容', 'words'], ['照片', 'photo'], ['設定', 'set']]) { await tab(t); await see('edit-' + n); }
  for (const p of ['title', 'f:0', 'f:1', 'f:2', 'f:3']) { await f().locator('.pc-ed-d [data-part="' + p + '"]').first().click(); await sleep(700); await see('sheet-' + p.replace(':', '')); await shut(); }
  await tab('內容'); const add = async () => { await f().locator('.pc-li.add').scrollIntoViewIfNeeded(); await f().locator('.pc-li.add').click(); await sleep(600); }; await add(); await see('add'); for (const [k, n] of [['進度', 'bar'], ['時段', 'when']]) { await f().locator('.pc-kinds button', { hasText: k }).click(); await sleep(900); await see('sheet-' + n); await shut(); await add(); } await shut();

  await enter(a, room); await wait(g(), '.pc-msg .pc-art'); await sleep(1200); await see('chat', L); await g().evaluate(() => WarmthLinkExt.call('card-pick')); await wait(g(), '.pc-pick .pc-art'); await sleep(900); await see('pick', L);
  await g().locator('.pc-pick .pc-strip > button').nth(1).click(); await sleep(600); await see('preview', L); await g().evaluate(() => WarmthLinkExt.closeSheet()); await sleep(400);
  await enter(a, group); await wait(g(), ':is(.lk-avb, button.cr-av)'); await sleep(900); await g().locator(':is(.lk-avb, button.cr-av)[data-id="' + c.me.id + '"]').first().click(); await wait(g(), '.pc-room'); await sleep(900); await see('member', L);
  await a.ctx.close(); await open(z, { width, height }); await z.nav(P + '#cards'); await wait(z.frame(P), '.pc-start'); await sleep(900); await see('empty-cards', P, z); await z.nav(P + '#kept'); await sleep(900); await see('empty-kept', P, z);
  assert.deepEqual([bad, a.errors, z.errors], [[], [], []]); console.log('✓ 名片的每個畫面（寬 ' + width + '）：霧與夜都沒有問題'); await done();
}
