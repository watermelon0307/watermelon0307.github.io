// 影片存成筆記：影片本身、摘要、重點、章節、自己記的、逐字稿都在，時間點得回影片。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withMedia } from './media-kit.mjs';

test('影片存成筆記', { timeout: 200000 }, () => withMedia(async (page) => {
  const got = await page.evaluate(async () => {
    const { store, load, lines, plain } = window.M, T = await load('media/think.mjs'), { readNote } = await load('notes/data.mjs');
    const o = store.create('media', { title: '光合作用', mediaType: 'video', url: 'https://example.invalid/a.mp4', duration: 60, transcript: lines, chapters: [{ t: 0, title: '開頭' }, { t: 2, title: '光反應' }], digest: { summary: '葉綠體怎麼用光。', points: [{ t: 1, text: '吸收紅光和藍光' }] } });
    const n = await T.toNote(o, { parts: ['digest', 'chapters', 'marks', 'transcript'] }), r = await readNote(n.id); return { id: o.id, title: r.title, blocks: plain(r.blocks).map((b) => [b.type, b.content || b.title || '']) };
  });
  assert.match(got.title, /光合作用/); assert.equal(got.blocks[0][0], 'video'); const text = got.blocks.map((b) => b[1]).join('\n');
  for (const w of ['葉綠體怎麼用光。', '重點', '吸收紅光和藍光', '章節', '光反應', '逐字稿', '光反應會放出氧氣']) assert.ok(text.includes(w), `少了「${w}」：${text}`);
  assert.ok(text.includes(`#/media/${got.id}?t=1`), '時間要點得回去'); assert.ok(got.blocks.length > 8, String(got.blocks.length));
  await page.evaluate(() => window.M.go('#/notes/' + window.M.store.all('note')[0].id)); await page.getByText('葉綠體怎麼用光。').first().waitFor();
  assert.deepEqual(page.errors.filter((e) => !/404|example\.invalid|ERR_/.test(e)), []);
}));
