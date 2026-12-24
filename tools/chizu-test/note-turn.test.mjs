// 筆記拿去做別的：劇本和分鏡表變成分鏡、整則筆記封進時光膠囊再打開
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const SCRIPT = `## 第 1 場　內景．咖啡店　日
△ 門鈴響了。

**沈渡**
（低聲）
第一天上班，
千萬不要遲到。

**阿海**：你已經遲到了。

音效：杯子放下

---
## 這一場
- 角色進場時想要：不被發現
- 時間長度：約 2 分鐘`;
const TABLE = `## 海灘
| 鏡 | 畫面 | 鏡位、運鏡 | 對白、聲音 | 秒 |
| --- | --- | --- | --- | --- |
| 1 | 海面慢慢退下去 | 遠景，推 | 音效：潮聲 | 4 |
| 2 | 沈渡回頭 | 近／中／遠，推／拉 | 沈渡：來了 | 2.5 |
| 3 | | | | 3 |`;

test('劇本筆記、分鏡表、一般筆記都拆得成分鏡；整理用的小節不會混進來', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/#/notes', size: 'desktop' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const r = await page.evaluate(async ([script, table]) => {
      const { mdToBlocks } = await import('/chizu/fmt/md.mjs'), { blockShots } = await import('/chizu/modules/story/note-in.mjs'), cut = (l) => l.map(({ scene, size, move, act, who, line, sound, sec }) => ({ scene, size, move, act, who, line, sound, sec })), read = (md) => cut(blockShots(mdToBlocks(md, { keepTitle: true }).blocks));
      return { script: read(script), table: read(table), plain: read('海邊的早晨\n\n他把信放進瓶子裡。'), none: read('') };
    }, [SCRIPT, TABLE]);
    assert.deepEqual(r.script.map((s) => [s.scene, s.act, s.who, s.line, s.sound]), [['內景．咖啡店　日', '門鈴響了。', '', '', ''], ['內景．咖啡店　日', '低聲', '沈渡', '第一天上班，千萬不要遲到。', ''], ['內景．咖啡店　日', '', '阿海', '你已經遲到了。', '杯子放下']]);
    assert.equal(r.table.length, 2, '空的那一列不算一格'); assert.deepEqual({ ...r.table[0] }, { scene: '', size: '遠景', move: '推近', act: '海面慢慢退下去', who: '', line: '', sound: '潮聲', sec: 4 });
    assert.deepEqual([r.table[1].size, r.table[1].move, r.table[1].who, r.table[1].line, r.table[1].sec], ['中景', '固定', '沈渡', '來了', 2.5], '還沒圈的選項不當真');
    assert.deepEqual(r.plain.map((s) => s.act), ['海邊的早晨', '他把信放進瓶子裡。']); assert.equal(r.none.length, 0);
    // 從筆記的選單按
    const id = await page.evaluate(async (md) => { const { createNote } = await import('/chizu/modules/notes/data.mjs'); return (await createNote({ title: '第一場', markdown: md })).id; }, SCRIPT);
    await page.goto(page.url().split('#')[0] + '#/notes/' + id); await page.locator('.nt-page').getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: '拿去做成' }).click(); await page.getByRole('menuitem', { name: '分鏡', exact: true }).last().click();
    await page.waitForFunction(() => location.hash.startsWith('#/story/b/')); await page.getByText('門鈴響了。').first().waitFor();
    const made = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.all('shots').map((o) => [o.title, o.shots.length, !!o.fromNote]); }); assert.deepEqual(made, [['第一場 分鏡', 3, true]]); assert.deepEqual(page.errors, []);
  });
});

test('整則筆記封進時光膠囊：圖一起帶走、原本的先放垃圾桶；打開那天放得回來', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/#/notes', size: 'phone' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const id = await page.evaluate(async () => {
      const { createNote } = await import('/chizu/modules/notes/data.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }); c.getContext('2d').fillRect(0, 0, 40, 30);
      const pic = await blobs.put(await new Promise((r) => c.toBlob(r, 'image/png')), { name: '海.png' }); return (await createNote({ title: '給十年後的房間', blocks: [{ type: 'heading', level: 2, content: '現在的樣子' }, { type: 'paragraph', content: '書桌靠著窗戶。' }, { type: 'image', blobId: pic, name: '海.png' }], tags: ['房間'] })).id;
    });
    await page.goto(page.url().split('#')[0] + '#/notes/' + id); await page.locator('.nt-page').getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: '拿去做成' }).click(); await page.getByRole('menuitem', { name: '時光膠囊' }).last().click();
    await page.getByText('封進去的筆記').waitFor(); await page.getByText('原本那則會移到垃圾桶', { exact: false }).waitFor(); await page.getByRole('button', { name: '封起來' }).click(); await page.waitForFunction(() => /capsule\/capsule_/.test(location.hash));
    const r = await page.evaluate(async (old) => {
      const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), c = store.all('capsule')[0], raw = await (await blobs.blob(c.sealedId)).text(); return { title: c.title, hasNote: c.hasNote, gone: !!store.peek(old)?.deletedAt, leak: /書桌|房間|現在的樣子/.test(raw + JSON.stringify({ ...c, title: '' })), id: c.id };
    }, id);
    assert.deepEqual({ ...r, id: 0 }, { title: '給十年後的房間', hasNote: true, gone: true, leak: false, id: 0 });
    // 做一個已經到日子的：直接用同一套封法，日期放在過去
    const past = await page.evaluate(async () => { const { createNote } = await import('/chizu/modules/notes/data.mjs'), { makeCapsule } = await import('/chizu/modules/memories/data.mjs'), n = await createNote({ title: '那年的房間', markdown: '## 牆上\n\n一張海報。', tags: ['房間'] }), c = await makeCapsule({ title: '', date: '2024-01-01', note: n.id }, { sample: true }); return c.id; });
    await page.goto(page.url().split('#')[0] + '#/memories/capsule/' + past); await page.getByRole('button', { name: '打開', exact: true }).click(); await page.getByRole('heading', { name: '那年的房間' }).last().waitFor(); await page.getByText('一張海報。').waitFor();
    await page.getByRole('button', { name: '放回筆記' }).click(); await page.waitForFunction(() => location.hash.startsWith('#/notes/note_'));
    const back = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), n = store.peek(location.hash.split('/').at(-1)); return [n.title, n.tags, n.blocks.map((b) => b.content)]; }); assert.deepEqual(back, ['那年的房間', ['房間'], ['牆上', '一張海報。']]);
    // 原本的圖已經不在了：打開膠囊會放回來；再打開一次不會又多存一份
    const again = await page.evaluate(async (id) => {
      const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { makeCapsule, openCapsule } = await import('/chizu/modules/memories/data.mjs'), pic = store.peek(id).blocks.find((b) => b.type === 'image').blobId, c = await makeCapsule({ title: '', date: '2024-01-01', note: id }, { sample: true }).catch((e) => String(e));
      if (typeof c === 'string') return c; await blobs.remove(pic); const n0 = (await blobs.keys()).length, x = await openCapsule(c), n1 = (await blobs.keys()).length, y = await openCapsule(c), n2 = (await blobs.keys()).length; return { same: x.note.blocks.at(-1).blobId === pic && y.note.blocks.at(-1).blobId === pic, there: !!(await blobs.blob(pic)), more: [n1 - n0, n2 - n1] };
    }, await page.evaluate(async (old) => { const { store } = await import('/chizu/core/store.mjs'), { createNote } = await import('/chizu/modules/notes/data.mjs'); return (await createNote({ title: '再封一次', blocks: store.peek(old).blocks.map(({ id, ...b }) => b) })).id; }, id));
    assert.deepEqual(again, { same: true, there: true, more: [1, 0] }); assert.deepEqual(page.errors, []);
  });
});

test('用說的也行：把這則筆記變成分鏡、把某一則封進時光膠囊', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/#/notes', size: 'desktop' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const r = await page.evaluate(async (md) => {
      const { createNote } = await import('/chizu/modules/notes/data.mjs'), { moreReady } = await import('/chizu/core/registry.mjs'), { plan } = await import('/chizu/ai/rules.mjs'); await moreReady(); const n = await createNote({ title: '第一場', markdown: md }), say = async (s) => { const [p] = await plan(s); return p && { tool: p.tool?.name || p.name, note: p.args.note === n.id, date: p.args.open_date || '', ask: (p.ask || []).map((q) => q.field) }; };
      return { a: await say('把「第一場」這則筆記變成分鏡'), b: await say('把「第一場」這則筆記封進時光膠囊，一年後打開'), c: await say('把第一場的筆記封進時光膠囊') };
    }, SCRIPT);
    assert.equal(r.a?.tool, 'create_storyboard'); assert.equal(r.a.note, true); assert.equal(r.b?.tool, 'create_capsule'); assert.equal(r.b.note, true); assert.match(r.b.date, /^\d{4}-\d\d-\d\d$/); assert.deepEqual(r.b.ask, []); assert.equal(r.c?.tool, 'create_capsule'); assert.deepEqual([r.c.note, r.c.ask], [true, ['open_date']]);
  });
});

test('參考板和日程做成筆記：圖不多存一份、說明和來源跟著、兩邊連著；同一個日程不會做出第二則', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/#/board', size: 'desktop' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const r = await page.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), D = await import('/chizu/modules/board/data.mjs'), { noteFromBoard } = await import('/chizu/modules/board/to-note.mjs'), pic = async (name, info) => { const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }); c.getContext('2d').fillRect(0, 0, 60, 40); return D.storePicture(new File([await new Promise((ok) => c.toBlob(ok, 'image/png'))], name, { type: 'image/png' }), info); };
      const b = D.newBoard({ title: '海邊的光' }); D.addTo(b.id, [await pic('一.png'), await pic('二.png'), await pic('三.png', { note: '側光，*很柔*', from: 'https://www.example.com/a_(1)', author: '林一' })]); const before = (await blobs.keys()).length, n = await noteFromBoard(b.id), after = (await blobs.keys()).length;
      let none = ''; try { await noteFromBoard(D.newBoard({ title: '空的' }).id); } catch (e) { none = e.message; } return { board: b.id, id: n.id, title: n.title, types: n.blocks.map((x) => x.type), wall: n.blocks[0].items?.length, words: n.blocks.map((x) => x.content || '').join('|'), same: before === after, linked: store.linked(n.id, 'board').length, none };
    });
    assert.deepEqual([r.title, r.types, r.wall, r.same, r.linked, r.none], ['海邊的光', ['gallery', 'image', 'paragraph', 'paragraph'], 2, true, 1, '板子上還沒有圖或字。']); assert.match(r.words, /側光，\\\*很柔\\\*/); assert.match(r.words, /來源：\[林一\]/);
    const ev = await page.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { addDays, today } = await import('/chizu/core/time.mjs'), { zonedToISO } = await import('/chizu/cal/index.mjs'), { calTz } = await import('/chizu/core/agenda.mjs').then((m) => (m.calTz ? m : import('/chizu/modules/calendar/create/words.mjs'))).catch(() => ({})), d = addDays(today(), 1), tz = calTz ? calTz() : 'Asia/Taipei', e = store.create('event', { title: '讀書會', startAt: zonedToISO(d, '15:00', tz), endAt: zonedToISO(d, '16:30', tz), location: '巷口咖啡', participants: [{ name: '小安' }, { name: '阿哲' }], checklist: [{ title: '帶書', completed: true }, { title: '印講義', completed: false }], description: '這次讀第三章' }); return { id: e.id, day: d };
    });
    await page.goto(page.url().split('#')[0] + `#/calendar/${ev.day}/${ev.id}`); await page.getByRole('heading', { name: '讀書會' }).waitFor(); await page.locator('.cm-card').getByRole('button', { name: '更多' }).click(); await page.getByRole('menuitem', { name: /做成筆記/ }).click(); await page.waitForFunction(() => location.hash.startsWith('#/notes/note_'));
    const made = await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'), n = store.peek(location.hash.split('/').at(-1)); return { title: n.title, text: n.blocks.map((b) => (b.type === 'checkbox' ? `[${b.checked ? 'x' : ' '}] ` : '') + (b.content || '')).join('\n'), back: store.linked(id, 'note').length }; }, ev.id);
    assert.equal(made.title, '讀書會'); for (const w of ['地點：巷口咖啡', '參加的人：小安、阿哲', '[x] 帶書', '[ ] 印講義', '這次讀第三章', '15:00']) assert.ok(made.text.includes(w), w + '\n' + made.text); assert.equal(made.back, 1);
    await page.goto(page.url().split('#')[0] + `#/calendar/${ev.day}/${ev.id}`); await page.locator('.cm-card').getByRole('button', { name: '更多' }).click(); await page.getByRole('menuitem', { name: /做成筆記/ }).click(); await page.waitForFunction(() => location.hash.startsWith('#/notes/note_'));
    assert.equal(await page.evaluate(async (id) => { const { store } = await import('/chizu/core/store.mjs'); return store.linked(id, 'note').length; }, ev.id), 1, '再按一次是打開原本那則'); assert.deepEqual(page.errors, []);
  });
});
