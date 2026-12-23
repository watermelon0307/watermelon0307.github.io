// 同好會五個小程式，兩個帳號走一遍：共同坑單（分享、交集、安利收下、一起補、防劇透、紀念冊）→ 討論室 → 交換片單 → 年度榜單 → 問答區 → 離線、伺服器還沒更新、解除好友。
//   LOCAL_WEB_URL=… LOCAL_SUPABASE_URL=… node tools/social-test/mini-club.e2e.mjs
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { loadWorks, find, keyOf } from '../../os/den/works.mjs';
await loadWorks(); const W = (t) => { const w = find(t).work; return { title: w.title, cat: w.cat, key: keyOf({ title: w.title, cat: w.cat, work: w.id }) }; };
const ok = (t) => console.log('✓ ' + t);
const until = async (fn, what, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) assert.fail('等不到：' + what); await sleep(200); } };
try {
  const a = await account('Haru'), b = await account('藍瀨'), c = await account('路人'), room = await befriend(a, b);
  const items = async (w, app) => (await w.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items, of = async (w, app, kind) => (await items(w, app)).filter((x) => x.kind === kind);
  const put = async (w, app, kind, item) => { const id = randomUUID(); await w.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; };
  const go = async (w, app, item = '') => { await w.nav('Mini.html#room=' + room + '&app=' + app + (item && '&item=' + item) + '&n=' + Math.random()); await sleep(700); return until(async () => w.frame('Mini.html'), 'Mini.html'); };
  const top = (f) => f.locator('.so-view:not(.out)').last(), text = (f) => top(f).innerText(), html = (f) => f.locator('body').innerHTML(), foot = (f) => top(f).locator('.so-foot .so-btn'), sheet = (f) => f.locator('.so-sheet').last(), says = (f, re, what) => until(async () => re.test(await text(f)), what || String(re));
  const mark = (x, kind, p) => x?.marks?.find((m) => m.k === kind && m.p === p)?.v, pickOne = async (f, t) => { await sheet(f).locator('input').first().fill(t); await sheet(f).locator('.cb-pick', { hasText: W(t).title }).first().click(); };
  await open(a); await open(b);
  const den = (f, rows) => f.evaluate(async (rows) => { const { den } = await import('/os/den/store.mjs'); await den.ready(); const l = await den.needMain(); await den.put(rows.map((r) => ({ list: l.id, ...r }))); await den.sync(); }, rows), F = W('葬送的芙莉蓮'), Y = W('比宇宙更遠的地方'), H = W('冰菓');
  const inDen = (f, key) => f.evaluate(async (key) => { const { den } = await import('/os/den/store.mjs'); await den.ready(); return den.items(null).find((i) => i.key === key)?.state || ''; }, key);

  // ---------- 共同坑單 ----------
  let f = await go(a, 'library'), g = await go(b, 'library'); await says(f, /挑作品分享/); await den(f, [{ title: F.title, cat: F.cat, state: 'done' }, { title: Y.title, cat: Y.cat, state: 'want' }, { title: H.title, cat: H.cat, state: 'done' }]); await top(f).getByText('挑作品分享').last().click(); await top(f).locator('.lb-tick').nth(2).waitFor(); await top(f).locator('.lb-tick', { hasText: H.title }).click().catch(() => {}); assert.equal((await of(b, 'library', 'work')).length, 0, '還沒按分享，什麼都沒有送出去');
  await foot(f).last().click(); await until(async () => (await of(b, 'library', 'work')).length === 1, '只分享勾選的那一部'); assert.equal((await of(b, 'library', 'work'))[0].title, H.title);
  await a.rpc('club_share', { p_room: room, p_put: [{ k: F.key, t: F.title, c: F.cat, s: 'done' }, { k: Y.key, t: Y.title, c: Y.cat, s: 'want' }], p_off: [] }); await b.rpc('club_share', { p_room: room, p_put: [{ k: F.key, t: F.title, c: F.cat, s: 'done' }, { k: Y.key, t: Y.title, c: Y.cat, s: 'want' }], p_off: [] });
  f = await go(a, 'library'); await says(f, /都入坑[\s\S]*都想看/, '交集');
  await top(f).getByText('反向安利', { exact: true }).click(); await until(async () => /^反向安利\s+冰\s+冰菓/.test(await text(f)), '只列對方完全沒碰過的'); await top(f).locator('.lb-row .so-ib').click(); await sheet(f).locator('textarea').fill('第十一集半最好看'); await sheet(f).locator('.so-btn.main').click(); await until(async () => (await of(b, 'library', 'pitch')).some((x) => x.data.key === H.key && x.data.to.join() === b.me.id), '寄給對方'); await says(f, /已推薦/);
  f = await go(a, 'library'); await top(f).getByText('每週觀影會', { exact: true }).click(); await until(async () => (await top(f).locator('.mpoll-in input').first().inputValue()) === Y.title, '都想看的先放進選項'); await foot(f).last().click(); const film = await until(async () => (await of(b, 'poll', 'poll'))[0], '觀影會的投票'); assert.ok(film.data.club.at && film.data.options[0].t === Y.title);
  await b.nav('Link.html#room=' + room); let L = b.frame('Link.html'); await L.waitForFunction(() => window.WarmthLinkExt?.ext.ready && WarmthLinkExt.S.chat?.info, null, { timeout: 15000 }); for (const [n, t] of [['猜番', '出一局'], ['交換問卷', '出一份']]) { await L.evaluate(() => { WarmthLinkExt.mini(); }); await L.locator('.mi-tile', { hasText: n }).click(); await L.locator('.so-foot .main', { hasText: t }).waitFor(); await L.evaluate(() => WarmthLinkExt.over.close(true)); } await L.evaluate(() => { WarmthLinkExt.mini(); }); await L.locator('.mi-tile', { hasText: '同人創作室' }).waitFor(); await L.locator('.mi-tile', { hasText: '每週觀影會' }).click(); await L.locator('.mpoll-head h2', { hasText: '這週看哪一部' }).waitFor(); ok('反向安利只列對方沒碰過的；每週觀影會從坑單和抽屜都進得去');
  const pitch = await put(a, 'library', 'pitch', { title: '蟲師<b>一</b>', body: '下雨天看', data: { key: W('蟲師').key, cat: 'anime', to: [b.me.id] } }); g = await go(b, 'library', pitch); await says(g, /蟲師<b>一<\/b>/, '推薦信照字面顯示'); assert.equal(await inDen(g, W('蟲師').key), '', '沒按收下就不會進坑單'); await g.getByText('收下', { exact: true }).last().click();
  await until(async () => mark((await of(a, 'library', 'pitch')).find((x) => x.id === pitch), 'take', b.me.id)?.s === 'take', 'A 看到收下了'); await until(async () => (await g.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); return den.items(null).filter((i) => /蟲師/.test(i.title)).map((i) => i.state).join(); })) === 'want', '進了 B 的想看');
  const plan = await put(a, 'library', 'plan', { title: Y.title, data: { key: Y.key, cat: Y.cat, of: 3, at: 0 } }); await b.rpc('mini_mark', { p_id: plan, p_kind: 'pass', p_value: { n: 3 } }); await put(b, 'library', 'say', { parent: plan, body: '第三集的祕密', data: { at: 3 } });
  assert.ok(!JSON.stringify(await items(a, 'library')).includes('第三集的祕密'), '伺服器不送還沒看到的內容'); f = await go(a, 'library', plan); await says(f, /還沒看到這裡/);
  for (let i = 1; i <= 3; i++) { await foot(f).filter({ hasText: '看完第 ' + i }).click(); await until(async () => mark((await of(b, 'library', 'plan'))[0], 'pass', a.me.id)?.n === i, '第 ' + i + ' 集'); }
  await until(async () => (await of(b, 'library', 'plan'))[0].state === 'done', '都看完就完結'); f = await go(a, 'library', plan); await says(f, /第三集的祕密/, '紀念冊'); await assert.rejects(c.rpc('mini', { p_room: room, p_app: 'library', p_since: 0 }), '外人拿不到');
  ok('共同坑單：只分享勾選的、收下才進坑單、看到那裡才打開、都看完變紀念冊');

  // ---------- 討論室 ----------
  f = await go(a, 'talk'); await top(f).getByText('選一部作品').click(); await pickOne(f, '葬送的芙莉蓮'); await sheet(f).locator('#tk-n').fill('2'); await sheet(f).locator('.so-btn.main').click(); const topic = await until(async () => (await of(b, 'talk', 'topic'))[0], '討論室'); await until(async () => mark((await of(b, 'talk', 'topic'))[0], 'pass', a.me.id)?.n === 2, '進度');
  await b.rpc('mini_mark', { p_id: topic.id, p_kind: 'pass', p_value: { n: 5 } }); await put(b, 'talk', 'post', { parent: topic.id, body: '第五集的祕密', data: { at: 5 } }); await says(f, /還沒看到這裡/); assert.ok(!(await html(f)).includes('第五集的祕密')); await top(f).locator('.cb-veil button').first().click(); await says(f, /第五集的祕密/, '自己按先看');
  await top(f).locator('.tk-bar textarea').fill('兩集就喜歡'); await top(f).locator('.tk-bar .go').click(); const post = await until(async () => (await of(b, 'talk', 'post')).find((x) => x.author === a.me.id), '發言'); assert.equal(post.data.at, 2, '自動標上我的進度');
  g = await go(b, 'talk', post.id); await says(g, /兩集就喜歡/); await top(g).locator('[data-id="' + post.id + '"] footer button').first().click(); await until(async () => mark((await of(a, 'talk', 'post')).find((x) => x.id === post.id), 'like', b.me.id), '喜歡'); await assert.rejects(put(b, 'talk', 'topic', { title: F.title, data: { key: F.key } }), /ALREADY/);
  ok('討論室：發言帶進度、沒看到的先蓋住、一部作品只有一間');

  // ---------- 交換片單 ----------
  const list = (l) => ({ w: l.map((t) => ({ t: W(t).title, k: W(t).key, c: W(t).cat, y: '理由' + t })) });
  f = await go(a, 'swap'); await top(f).getByText('開始', { exact: true }).click(); await sheet(f).getByLabel('減少').click(); await sheet(f).getByLabel('減少').click(); await sheet(f).locator('.so-btn.main').click(); const round = await until(async () => (await of(b, 'swap', 'round'))[0], '一次交換'); assert.equal(round.data.n, 1);
  await foot(f).filter({ hasText: '包一份' }).click(); await top(f).locator('.cb-work').click(); await pickOne(f, '乒乓'); await top(f).locator('textarea').fill('祕密理由'); await foot(f).filter({ hasText: '包好' }).click(); await until(async () => (await of(b, 'swap', 'pick')).length === 1, 'A 交了'); assert.ok(!JSON.stringify(await items(b, 'swap')).includes('祕密理由'), '還沒都交，不送內容');
  const bp = await put(b, 'swap', 'pick', { parent: round.id, data: list(['蟲師']) }); await says(f, /蟲師[\s\S]*理由蟲師/, '一起打開'); await top(f).getByText('看完了', { exact: true }).click(); await sheet(f).getByLabel('4 顆星').click(); await sheet(f).locator('textarea').fill('雨聲很好聽'); await sheet(f).locator('.so-btn.main').click(); await until(async () => (await of(b, 'swap', 'note')).find((x) => x.parent === bp && x.data.r === 80), '感想');
  await assert.rejects(put(a, 'swap', 'note', { parent: (await of(a, 'swap', 'pick')).find((x) => x.author === a.me.id).id, slot: '0', body: '自己寫自己' }), /FORBIDDEN|BAD/); await put(b, 'swap', 'note', { parent: (await of(b, 'swap', 'pick')).find((x) => x.author === a.me.id).id, slot: '0', body: '整個人坐直', data: { r: 100 } }); await until(async () => (await of(a, 'swap', 'round'))[0].state === 'done', '都看完'); await top(f).getByText('小結', { exact: true }).click(); await says(f, /整個人坐直/);
  ok('交換片單：都交了才打開、收到的人寫感想、都看完有小結');

  // ---------- 年度榜單 ----------
  f = await go(a, 'ranking'); await top(f).getByText('開一份榜單').click(); await sheet(f).locator('.so-btn.main').click(); const year = await until(async () => (await of(b, 'ranking', 'year'))[0], '榜單'), slot = year.data.awards[0].id; await top(f).locator('.rk-blank').first().click(); await pickOne(f, '葬送的芙莉蓮'); const p1 = await until(async () => (await of(b, 'ranking', 'pick'))[0], '提名'), p2 = await put(b, 'ranking', 'pick', { parent: year.id, slot, title: H.title, data: { key: H.key, cat: H.cat } });
  await foot(f).filter({ hasText: '開始投票' }).click(); await sheet(f).locator('.so-btn.main').click(); await until(async () => (await of(b, 'ranking', 'year'))[0].state === 'vote', '開始投票'); await assert.rejects(put(b, 'ranking', 'pick', { parent: year.id, slot, title: 'x' }), /TOO_LATE/);
  await put(b, 'ranking', 'ballot', { parent: year.id, slot, data: { v: p1.id } }); await top(f).locator('.rk-vote button', { hasText: H.title }).click(); await until(async () => (await of(a, 'ranking', 'ballot')).length === 2, '兩票'); await top(f).locator('.rk-vote button', { hasText: F.title }).click(); await until(async () => (await of(a, 'ranking', 'ballot')).find((x) => x.author === a.me.id)?.data.v === p1.id, '改票'); assert.deepEqual((await of(a, 'ranking', 'ballot')).find((x) => x.author === b.me.id).data, {}, '看不到別人投給誰');
  await assert.rejects(a.rpc('club_result', { p_id: year.id }), /TOO_SOON/); await foot(f).filter({ hasText: '截止並揭曉' }).click(); await sheet(f).getByText('截止', { exact: true }).click(); await top(f).getByText('開始揭曉').click(); await top(f).getByText('揭曉', { exact: true }).click(); await says(f, /葬送的芙莉蓮[\s\S]*2 票/); await foot(f).last().click(); await says(f, /年度動畫[\s\S]*2 票/, '整份榜單'); assert.deepEqual((await of(a, 'ranking', 'ballot')).find((x) => x.author === b.me.id).data, {}, '揭曉後也不公開'); void p2;
  ok('年度榜單：截止前沒有票數、可以改票、揭曉後也不知道誰投誰');

  // ---------- 問答區 ----------
  f = await go(a, 'faq'); await top(f).getByText('提第一個問題').click(); await sheet(f).locator('#fq-t').fill('漫展第一天幾點排隊'); await sheet(f).locator('#fq-g').fill('漫展'); await sheet(f).getByText('加上').click(); await sheet(f).locator('.so-btn.main').click(); const q = await until(async () => (await of(b, 'faq', 'ask'))[0], '問題'); assert.deepEqual(q.data.tags, ['漫展']);
  g = await go(b, 'faq', q.id); await top(g).locator('.fq-bar textarea').fill('七點半'); await top(g).locator('.fq-bar .go').click(); await says(f, /七點半/); await top(f).getByText('採用', { exact: true }).click(); await until(async () => (await of(b, 'faq', 'ask'))[0].state === 'done', '採用'); await says(g, /採用的回答/); f = await go(a, 'faq'); await top(f).locator('.fq-find input').fill('七點'); await says(f, /漫展第一天幾點排隊/, '搜得到回答');
  ok('問答區：提問、回答、採用、搜尋');

  // ---------- 離線、舊伺服器、解除好友 ----------
  await sleep(1200); await a.ctx.setOffline(true); f = await go(a, 'faq').catch(() => a.frame('Mini.html')); await until(async () => /漫展第一天/.test(await text(f)), '離線先看上次的', 20000); await a.ctx.setOffline(false);
  await b.rpc('unfriend', { p_friend: a.me.id });
  for (const [x, id] of [['library'], ['talk', topic.id], ['swap', round.id], ['ranking', year.id], ['faq', q.id]]) { f = await go(a, x, id); await until(async () => /你們現在不是好友/.test(await text(f)), x + ' 解除之後是唯讀'); assert.equal(await top(f).locator('.so-foot .main, .so-foot textarea').count(), 0, x + ' 沒有主按鈕'); }
  await assert.rejects(a.rpc('club_share', { p_room: room, p_put: [{ k: F.key, t: F.title, c: F.cat, s: 'done' }], p_off: [] })); await go(a, 'library'); f = a.frame('Mini.html'); await top(f).locator('.so-bar .so-ib[aria-label="更多"]').click(); await f.getByText('收回我分享的').click(); await top(f).getByText('全部收回').click(); await sheet(f).locator('.so-btn').last().click(); await until(async () => (await of(a, 'library', 'work')).every((x) => !mark(x, 'mine', a.me.id)), '解除之後還是收得回來');
  ok('離線看得到上次的；解除好友後五個都只能看，自己分享的隨時收得回來');
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('同好會小程式走完');
} finally { await done(); }
