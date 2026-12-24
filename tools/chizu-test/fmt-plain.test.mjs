// 貼給別人看的字：沒有程式的記號、代號、標籤設定；只有芝芝看得懂的連結換成字；自己讀回來用的完整版不受影響。
import test from 'node:test';
import assert from 'node:assert/strict';
import { blocksToMd } from '../../chizu/fmt/md.mjs';
import { newBlock as B } from '../../chizu/fmt/blocks.mjs';

const note = { title: '週會', tags: ['工作'], blocks: [
  B('heading', { content: '討論', level: 2, color: 'taro' }), B('paragraph', { content: '看 [[專案筆記|這則]] 和 [紅字]{c=taro}，時間 [12/30 14:00](#/calendar/2026-12-30/event_x)，還有 ((b_abc)) 和 [官網](https://a.b)', indent: 1 }),
  B('checkbox', { content: '交報告', taskId: 'task_01', due: '2026-12-30' }), B('image', { blobId: 'x', caption: '白板' }), B('image', { url: 'https://a.b/c.png', caption: '圖' }), B('audio', { blobId: 'x', title: '訪談' }), B('file', { blobId: 'y', name: '合約.pdf' }),
  B('callout', { content: '**注意**\n帶護照', tone: 'warn' }), B('toggle', { content: '收起來的' }), B('paragraph', { content: '裡面', indent: 1 }), B('poll', { question: '午餐', options: [{ text: '便當', votes: 3 }] }),
  B('columns', { cols: [{ w: 50, blocks: [B('paragraph', { content: '左' })] }, { w: 50, blocks: [B('paragraph', { content: '右' })] }] }), B('ref', { to: 'note_01' }), B('terminal', { content: 'ls' })
] };
test('貼給別人看的字', () => {
  const s = blocksToMd(note, { flavor: 'plain', nameOf: () => '另一則', textOf: () => '引用的那一段' });
  assert.doesNotMatch(s, /<!--|chizu|task_01|note_01|b_abc|\{c=|\[!|\[\[|#\/calendar|^---$|tags:/m, s);
  for (const w of ['# 週會', '## 討論', '看 這則 和 紅字，時間 12/30 14:00，還有 引用的那一段 和 [官網](https://a.b)', '- [ ] 交報告', '（圖片：白板）', '![圖](https://a.b/c.png)', '（錄音：訪談）', '（附件：合約.pdf）', '> **注意**', '> **收起來的**\n> 裡面', '- 便當（3 票）', '左\n\n右', '「另一則」', '```bash\nls\n```']) assert.ok(s.includes(w), `少了 ${w}\n${s}`);
});
test('完整版照舊：讀回來一樣不少', () => { const s = blocksToMd(note); assert.match(s, /<!-- chizu \{"taskId":"task_01"\} -->/); assert.match(s, /tags:/); });
