// 自我介紹卡走一遍：做一張、欄位各自的對象、另一個身分不漏本人、聊天裡交換、對方改版自己選、收回與封鎖後看不到、版本還原、問卷互填。兩個真的帳號加一個陌生人。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';
const FACE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const a = await account('Haru', FACE), b = await account('阿落', FACE), x = await account('路人'), room = await befriend(a, b), id = b.me.id, uid = () => crypto.randomUUID();
const until = async (fn, why) => { for (let i = 0; i < 50; i++) { const r = await fn().catch(() => null); if (r) return r; await sleep(200); } assert.fail('等不到：' + why); };
const seed = { 'warmth.lang': 'zh-Hant' }; await open(a, { seed });
const page = async (hash, file = 'Profile.html') => { await a.nav(file + '#' + hash); const f = await until(async () => { const f = a.frame(file); return f && await f.evaluate((h) => location.hash === '#' + h && !!document.querySelector('.so-view') && !document.querySelector('.so-view .so-wait'), hash) && f; }, '打開 ' + hash); await sleep(500); return f; };
const top = (f) => f.locator('.so-view:not(.out)').last(), box = (f) => f.locator('.so-sheet:not(.out)').last(), foot = (f, t) => top(f).locator('.so-foot .so-btn', { hasText: t }).click();
try {
  // 一題一頁做出第一張：打了字沒按「加入」也不會不見
  let f = await page('newcard=anime'); await top(f).locator('.ak-a input').fill('晴子');
  for (let n = 0; n < 8 && await top(f).locator('.ak-q').count(); n++) { if (await top(f).locator('.fe-add input').count()) await top(f).locator('.fe-add input').fill('夜航船' + n); await sleep(120); await top(f).locator('.so-foot .so-btn').last().click(); await sleep(450); }
  let mine = (await until(async () => { const r = await a.rpc('cards'); return r.cards.length && r; }, '名片做好')).cards[0]; assert.equal(mine.main, true); assert.ok(JSON.stringify(mine.data).includes('夜航船'), '沒按加入的字要收進去');
  f = await page('cards'); await f.locator('.pc-face img.ok').first().waitFor({ state: 'attached' });   // 沒另外放頭像的卡：自己這邊也看得到帳號的頭像

  // 編輯：一欄只給自己看，儲存前上面就變，儲存後對方拿不到
  f = await page('cardedit=' + mine.id); await top(f).locator('.so-row', { hasText: '全部欄位' }).click(); await top(f).locator('.so-row', { hasText: 'MBTI' }).first().click(); await sleep(400);
  await until(async () => { await (await box(f).count() ? box(f) : top(f)).getByText('INFJ', { exact: true }).first().click(); return true; }, '選 MBTI'); await sleep(200); await (await box(f).count() ? box(f) : top(f)).getByText('僅自己', { exact: true }).click(); await (await box(f).count() ? box(f) : top(f)).locator('.so-btn', { hasText: '完成' }).click(); await sleep(400);
  await top(f).locator('.so-ib[aria-label="返回"]').click(); await sleep(400); await top(f).locator('.so-bar').getByText('儲存').click();
  mine = await until(async () => { const c = await a.rpc('card', { p_id: mine.id }); return c.data.some((d) => d.k === 'mbti' && d.see === 'me') && c; }, '欄位存好'); 
  let seen = await b.rpc('card', { p_id: mine.id }); assert.ok(!seen.gone && !JSON.stringify(seen).includes('INFJ'), '僅自己的欄位不能給好友'); assert.ok((await x.rpc('card', { p_id: mine.id })).gone, '陌生人看不到好友限定');

  // 別台改過：不會默默蓋掉
  f = await page('cardedit=' + mine.id); await top(f).locator('[role=radio], .so-seg button').filter({ hasText: '外觀' }).first().click(); await top(f).getByRole('radio', { name: '地雷系' }).click(); await sleep(400); const nos = await top(f).locator('.ji-no span').allInnerTexts(); assert.ok(nos.length > 1 && new Set(nos).size === 1, '上面的預覽和版型小圖是同一張卡，編號要一樣：' + nos); await top(f).getByRole('radio', { name: '霧頁' }).click(); const other = await a.rpc('card_save', { p_id: mine.id, p_card: { title: '另一台改的' }, p_rev: mine.rev });
  await top(f).locator('.so-bar').getByText('儲存').click(); await box(f).getByText('使用其他裝置的版本').click(); await sleep(400); assert.equal((await a.rpc('card', { p_id: mine.id })).title, '另一台改的'); mine = await a.rpc('card', { p_id: mine.id }); assert.ok(other.rev);

  // 另一個身分：拿連結的人看得到卡，看不到是誰
  f = await page('newcard'); await until(async () => (await top(f).locator('.cd-kinds').innerText()).includes('Haru'), '平常的預覽放自己的名字'); await top(f).getByRole('switch', { name: '另一個身分' }).click(); await until(async () => !(await top(f).locator('.cd-kinds').innerText()).includes('Haru'), '打開之後預覽就不放自己的名字');
  const mask = await a.rpc('card_save', { p_id: uid(), p_card: { purpose: 'oc', alias: true, see: 'link', data: [{ k: 'name', v: '無名' }] } }), { code } = await a.rpc('card_code', { p_id: mask.id });
  const got = await x.rpc('card', { p_code: code }); assert.equal(got.data[0].v, '無名'); assert.ok(!JSON.stringify(got).includes(a.me.id) && !JSON.stringify(got).includes('Haru'), '另一個身分不能漏出本人'); assert.ok(!JSON.stringify(await b.rpc('card_list', { p_user: a.me.id })).includes('無名'));

  // 從別人公開的名片加好友：不是同群、也不是好友，照樣開得到聯絡名片、送得出申請
  const pub = await x.rpc('card_save', { p_id: uid(), p_card: { purpose: 'daily', see: 'public', data: [{ k: 'name', v: '路人' }] } }), link = (await x.rpc('card_code', { p_id: pub.id })).code;
  f = await page('card=' + link); await foot(f, '加好友'); await top(f).locator('.ps-hero').waitFor(); await foot(f, '加好友'); await box(f).locator('.so-btn.main').click(); await until(async () => (await x.rpc('requests')).incoming.some((r) => r.from.id === a.me.id), '從公開名片送出申請');
  await a.rpc('request_cancel', { p_id: (await a.rpc('requests')).outgoing.find((r) => r.to.id === x.me.id).id }); const saved = await a.rpc('card_keep', { p_id: pub.id, p_code: link });   // 收藏起來，之後從名片夾聯絡也一樣
  f = await page('kept'); await top(f).locator('.kp-one').click(); await top(f).getByLabel('更多').click(); await f.getByText('聯絡名片').click(); await top(f).locator('.ps-hero').waitFor(); assert.ok((await top(f).locator('.so-foot').innerText()).includes('加好友')); await a.rpc('card_kept_drop', { p_ids: [saved.id] }); await page('cards');

  // 聊天裡交換：對方遞一張，我在聊天裡回一張，兩邊都收下
  const card = await b.rpc('card_save', { p_id: uid(), p_card: { purpose: 'oc', see: 'friends', title: 'OC 卡', data: [{ k: 'name', v: '阿落' }, { k: 'line', v: '第一版' }] } });
  await b.rpc('card_swap', { p_act: 'offer', p_user: a.me.id, p_card: card.id, p_note: '換一張' }); f = await page('room=' + room, 'Link.html').catch(() => a.frame('Link.html'));
  await f.locator('.lpc-acts button').click(); await box(f).locator('.so-btn.main').click(); await until(async () => (await a.rpc('card_kept', { p_opts: {} })).total === 1 && (await b.rpc('card_kept', { p_opts: {} })).total === 1, '兩邊都收下'); await f.locator('.lpc-card').nth(1).waitFor();

  // 對方改版：夾子裡還是當時的，自己選才換
  await b.rpc('card_save', { p_id: card.id, p_card: { data: [{ k: 'name', v: '阿落' }, { k: 'line', v: '第二版' }] }, p_rev: card.rev });
  f = await page('kept'); await top(f).locator('.kp-one .new').waitFor(); await top(f).locator('.kp-one .pc-face img.ok').waitFor({ state: 'attached' }); await top(f).locator('.kp-one').click(); await sleep(700); assert.ok((await top(f).innerText()).includes('第一版')); await foot(f, '換成新的'); await until(async () => (await top(f).innerText()).includes('第二版'), '換成新的');

  // 收回：只剩名字；封鎖：連名片列表都沒有
  await b.rpc('card_drop', { p_id: card.id }); await top(f).locator('.so-ib[aria-label="返回"]').click(); await top(f).locator('.kp-gone').waitFor(); assert.ok(!JSON.stringify(await a.rpc('card_kept', { p_opts: {} })).includes('第二版'), '收回之後不能留內容');

  // 版本：還原是新的一版，隱私跟著現在的
  const past = await a.rpc('card_versions', { p_id: mine.id }); await a.rpc('card_version', { p_id: mine.id, p_n: past.last, p_act: 'label', p_label: '一開始' }); mine = await a.rpc('card_save', { p_id: mine.id, p_card: { title: '改過的', see: 'private' }, p_rev: mine.rev });
  await a.rpc('card_version', { p_id: mine.id, p_n: past.last, p_act: 'restore' }); mine = await a.rpc('card', { p_id: mine.id }); assert.equal(mine.title, '另一台改的'); assert.equal(mine.see, 'private', '還原不能把名片重新打開給別人'); mine = await a.rpc('card_save', { p_id: mine.id, p_card: { see: 'friends' }, p_rev: mine.rev }); assert.ok(!(await b.rpc('card', { p_id: mine.id })).gone);

  // 問卷：沒答之前看不到出題人的回答
  const sid = uid(); await b.rpc('card_sheet_save', { p_id: sid, p_title: '認識一下', p_items: [{ id: 'aa', q: '最近迷上了什麼？', a: '露營', on: true }, { id: 'bb', q: '訊息多久回？', a: '隔天', on: false }] });
  const m = await b.rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card: { t: 'asks', id: sid } }, p_client_id: uid() }); assert.ok(!JSON.stringify(await a.rpc('card_sheet', { p_id: sid, p_msg: m.id })).includes('露營')); assert.ok((await x.rpc('card_sheet', { p_id: sid })).gone);
  f = await page('room=' + room, 'Link.html').catch(() => a.frame('Link.html')); await f.locator('.lpc-asks').click(); await top(f).locator('textarea').first().fill('桌遊'); await foot(f, '送出回答');
  await until(async () => (await top(f).innerText()).includes('露營'), '答完看得到對方的'); assert.ok(!(await top(f).innerText()).includes('隔天'), '沒公開的那題不給看'); assert.equal((await b.rpc('card_sheet', { p_id: sid })).fills[0].answers.aa, '桌遊');

  // 100 問、最近在看：在自己的頁面就能放上名片，好友看得到；最近在看跟著坑單，看完了自己拿下來
  const onCard = async (k) => JSON.stringify((await b.rpc('card', { p_id: mine.id })).data.find((d) => d.k === k)?.x || ''), place = async () => { await top(f).locator('.so-row', { hasText: '放在名片上' }).click(); await box(f).locator('.so-row', { hasText: '另一台改的' }).click(); await sleep(500); await box(f).locator('.so-btn', { hasText: '完成' }).click(); await sleep(400); };
  f = await page('hundred'); await foot(f, '開始作答'); await top(f).locator('textarea').fill('回到海邊'); await top(f).locator('[role=switch]').click(); await foot(f, '下一題'); await sleep(500); await top(f).locator('.so-ib[aria-label="返回"]').click(); await sleep(500); assert.ok(!(await onCard('hundred')).includes('回到海邊'), '還沒放上去'); await place(); await until(async () => (await onCard('hundred')).includes('回到海邊'), '公開的題目出現在好友看到的名片');
  f = await page('now'); await top(f).locator('[role=switch]').click(); await place(); const watch = (s) => f.evaluate(async (s) => { const { den } = await import('/os/den/store.mjs'); await den.ready(); await den.needMain(); const L = den.main(), had = den.items(L.id, {}).find((i) => i.title === '夜航船'); await den.put(had ? { id: had.id, state: s } : { list: L.id, title: '夜航船', cat: 'anime', state: s }); await den.share(L.id, { see: 'public' }); }, s);
  await watch('doing'); await until(async () => (await onCard('now')).includes('夜航船'), '坑單標觀看中，好友看到的名片跟著有'); await watch('done'); await until(async () => !(await onCard('now')).includes('夜航船'), '看完就從名片拿下來');

  // 封鎖之後：對方的名片、我的名片互相都看不到
  await a.rpc('block', { p_user: id }); assert.ok((await b.rpc('card', { p_id: mine.id })).gone); assert.ok(!(await b.rpc('card_brief', { p_user: a.me.id }))); assert.equal((await b.rpc('card_kept', { p_opts: {} })).items.filter((k) => k.state === 'ok').length, 0, '封鎖後夾子裡的也收回');
  assert.deepEqual(a.errors, []); console.log('cards ok');
} finally { await done(); }
