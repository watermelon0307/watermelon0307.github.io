// 學習、知識、聲音、筆記、回憶的工具：說一句，真的做一次，再看做出來的東西對不對（選對工具的部分在 say/fix-learn-say.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withSay } from './say-kit.mjs';

/** 說一句 → 工具、確認卡、結果。answers 照順序回答工具反問的 */
const say = (page, text, ...answers) => page.evaluate(async ({ text, answers }) => {
  const [{ plan, readAnswer }, { runTool }, { store }] = await Promise.all([import('/chizu/ai/rules.mjs'), import('/chizu/core/registry.mjs'), import('/chizu/core/store.mjs')]), p = (await plan(text))[0]; if (!p) return { tool: null };
  const args = structuredClone(p.args); for (const [i, q] of (p.ask || []).entries()) { const v = await readAnswer(q, answers[i]); args[q.field] = v; q.apply?.(args, v); }
  let card = ''; const r = await runTool(p.tool.name, args, { source: 'ai', confirm: async (x) => { card = JSON.stringify(x.preview ?? ''); return true; } }).catch((e) => ({ error: e.message }));
  return JSON.parse(JSON.stringify({ tool: p.tool.name, asked: (p.ask || []).length, card, error: r.error, message: r.message, open: r.open, ids: r.ids || [], made: (r.ids || []).map((id) => store.peek(id)) }));
}, { text, answers });
const words = (o) => JSON.stringify([o.title, o.blocks, o.map, o.body]);

test('說一句就做得到', { timeout: 230000 }, async (t) => {
  await withSay(async (page) => {
    const note = (title, markdown) => page.evaluate(async (a) => { const { runTool } = await import('/chizu/core/registry.mjs'); return (await runTool('create_note', a)).ids[0]; }, { title, markdown }), get = (id) => page.evaluate(async (i) => structuredClone((await import('/chizu/core/store.mjs')).store.peek(i)), id), go = (hash) => page.evaluate(async (h) => { (await import('/chizu/core/router.mjs')).go(h); await new Promise((ok) => setTimeout(ok, 700)); }, hash);
    const brew = await note('手沖筆記', '粉水比：1 比 15，喜歡濃一點就 1 比 13\n\n水溫：深焙 88 度，淺焙 93 度\n\n悶蒸：先倒兩倍粉重的水，等 30 秒'), same = '磨得越細，萃取越快，喝起來越苦；磨粗一點，萃取比較慢，酸味會明顯一些。';

    await t.test('找重複：真的找得到，從那一則拆出來的小卡片不算', async () => {
      await note('研磨粗細', same); await note('研磨度與味道', same); const r = await say(page, '找出重複的筆記'); assert.equal(r.tool, 'find_duplicates_notes'); assert.equal(r.error, undefined); assert.match(r.message, /研磨粗細/); assert.match(r.message, /研磨度與味道/);
      const s = await say(page, '把手沖筆記拆成卡片'); assert.equal(s.tool, 'split_to_cards'); assert.ok(s.ids.length >= 2, JSON.stringify(s)); assert.ok(s.made.every((c) => c.links.some((l) => l.to === brew))); assert.doesNotMatch((await say(page, '有沒有重複的筆記')).message, /手沖筆記/);
    });
    await t.test('筆記變成閃卡：用的是說的那一則', async () => { const r = await say(page, '把手沖筆記變成閃卡'); assert.equal(r.tool, 'cards_from_note'); assert.ok(r.ids.length >= 1, JSON.stringify(r)); assert.match(JSON.stringify(r.made), /粉水比|水溫|悶蒸/); const s = await say(page, '把番茄鐘的做法這則筆記變成閃卡'); assert.ok(s.ids.length >= 1, `短短一則也要有一張：${JSON.stringify(s)}`); assert.match(JSON.stringify(s.made), /番茄鐘的做法/); });
    await t.test('寫下來的字一個都沒少', async () => { const a = await say(page, '寫一張卡片：睡前不看手機比較容易睡著'); assert.match(words(a.made[0]), /睡前不看手機比較容易睡著/); const b = await say(page, '存一個提示詞：海邊小鎮，黃昏，水彩'); assert.equal(b.made[0].body, '海邊小鎮，黃昏，水彩'); });
    await t.test('新增一門課：課表上的時間和教室都對；停課只停那一天', async () => {
      await say(page, '新增一門課：線性代數，每週二第 3-4 節，教室 A101'); const look = () => page.evaluate(async () => { const A = await import('/chizu/modules/academy/data.mjs'), T = await import('/chizu/core/time.mjs'), c = A.courses().find((x) => x.title === '線性代數'); return A.classesBetween(T.today(), T.addDays(T.today(), 21)).filter((o) => o.event.courseId === c.id).map((o) => [new Date(T.dateOf(o.startAt) + 'T00:00').getDay(), T.timeOf(o.startAt), T.timeOf(o.endAt), o.event.location, A.isOff(o)]); });
      const l = await look(); assert.ok(l.length >= 3); assert.ok(l.every((x) => x[0] === 2 && x[1] === '10:20' && x[2] === '12:10' && x[3] === 'A101' && !x[4]), JSON.stringify(l)); const r = await say(page, '線性代數下週二停課'); assert.equal(r.tool, 'change_class', JSON.stringify(r)); assert.equal((await look()).filter((x) => x[4]).length, 1);
    });
    await t.test('唸今天的簡報：唸的是今日那一份，不是「今天的簡報」這幾個字', async () => {
      const r = await say(page, '唸今天的簡報給我聽'); assert.equal(r.error, undefined); const [heard, brief] = await page.evaluate(async () => { const { reading, forSpeech } = await import('/chizu/modules/voice/reader.mjs'), B = await import('/chizu/modules/today/brief.mjs'), s = forSpeech(B.saved()?.text || B.briefText()); return [reading.peek()?.text, typeof s === 'string' ? s : s.text]; }); assert.ok(heard?.length > 10, heard); assert.equal(heard, brief); assert.equal((await say(page, '停止朗讀')).tool, 'stop_reading');
    });
    await t.test('錄音切開、接起來、變成心智圖：原本那段都還在', async () => {
      const tape = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), { recordings } = await import('/chizu/modules/recorder/data.mjs'), o = recordings()[0]; return { id: o.id, title: o.title, long: o.duration, blob: o.blobId, n: store.all('media').length }; });
      const cut = await say(page, `把${tape.title}從 0:08 切開`); assert.equal(cut.tool, 'split_media'); assert.match(cut.card, new RegExp(tape.title)); assert.equal(cut.made.length, 2, JSON.stringify(cut)); assert.ok(cut.made.every((o) => o.from === 'recorder')); const one = await say(page, '把這兩段錄音接起來'); assert.equal(one.tool, 'join_recordings'); assert.match(one.card, /原本的不動/); assert.equal(one.made.length, 1, JSON.stringify(one));
      const none = await say(page, `把${tape.title}這段錄音變成心智圖`); assert.match(none.error, /還沒有文字/); await page.evaluate(async (id) => (await import('/chizu/core/store.mjs')).store.update(id, { transcript: [[0, 4, '這次的市集要準備三件事'], [4, 8, '第一是攤位租金，下週五前要付'], [8, 12, '第二是水電，主辦單位會出一半'], [12, 16, '第三是保險，要請大家填資料']].map(([t, end, text]) => ({ t, end, text })) }), tape.id);
      const map = await say(page, `把${tape.title}這段錄音變成心智圖`); assert.equal(map.tool, 'recording_to_note'); assert.equal(map.error, undefined); assert.match(words(map.made[0]) + JSON.stringify(map.made[0]), /攤位租金/); const o = await get(tape.id); assert.equal(o.blobId, tape.blob); assert.equal(o.deletedAt ?? null, null);
    });
    await t.test('筆記：改名、匯出 PDF、恢復上一版先看差別', async () => {
      await go('#/notes/' + brew); const add = await say(page, '在這則筆記後面加上：水先煮開再放涼'); assert.equal(add.tool, 'append_block'); assert.match(words(await get(brew)), /水先煮開再放涼/);
      const back = await say(page, '恢復上一版'); assert.equal(back.tool, 'restore_version'); assert.match(back.card, /水先煮開再放涼/, '改回去之前要看得到差在哪'); assert.doesNotMatch(words(await get(brew)), /水先煮開再放涼/); assert.match(words(await get(brew)), /粉水比/);
      const pdf = await say(page, '把這則筆記匯出成 PDF'); assert.equal(pdf.tool, 'export_note'); assert.match(pdf.message, /列印/); const name = await say(page, '把手沖筆記改名成手沖配方'); assert.equal(name.tool, 'update_note'); assert.equal((await get(brew)).title, '手沖配方');
      const tpl = await say(page, '把這篇筆記變成模板'); assert.equal(tpl.tool, 'save_template'); assert.equal(tpl.error, undefined, JSON.stringify(tpl)); const near = await say(page, '推薦跟這則有關的舊筆記'); assert.equal(near.tool, 'find_related'); assert.equal(near.error, undefined);
    });
    await t.test('年度報告、時光膠囊', async () => {
      const r = await say(page, '幫我做年度報告'); assert.equal(r.tool, 'year_report'); assert.match(r.open, /^#\/memories/); const next = await page.evaluate(async () => +(await import('/chizu/core/time.mjs')).today().slice(0, 4) + 1), c = await say(page, '封一個時光膠囊到明年生日', `${next}-05-20`, '希望你還在畫畫'); assert.equal(c.tool, 'create_capsule'); assert.equal(c.asked, 2); assert.match(c.made[0].openAt, new RegExp(`^${next}-05-(?:19|20)`)); assert.doesNotMatch(JSON.stringify(c.made[0]), /希望你還在畫畫/);
    });
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
