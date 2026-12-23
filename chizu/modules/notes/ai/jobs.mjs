// 會改到內容的工作：整理、改寫、續寫、翻譯、校對。每一個都回傳「改好的區塊」，要不要換上去由人看過差異再決定。
import { diffBlocks } from '../../../text/index.mjs';
import { similarity } from '../../../text/diff.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { askModel, toBlocksOf, mdOf, ready } from './engine.mjs';
import { flat, tidyBlocks, TEXTY } from './logic.mjs';
import { findTasks } from './extract.mjs';

const same = (a, b) => a.type === b.type && (a.content || '') === (b.content || '') && JSON.stringify(a.rows) === JSON.stringify(b.rows);
/** 模型回的是新的區塊：和原本一樣或很像的，沿用原本的編號與欄位（待辦的連結、課堂的重點欄才不會掉） */
export function carry(before, after) {
  const left = [...before], used = new Set();
  const take = (test) => { const i = left.findIndex((b, k) => !used.has(k) && test(b)); if (i < 0) return null; used.add(i); return left[i]; };
  const first = after.map((a) => take((b) => same(a, b)));
  return after.map((a, i) => first[i] || (() => { const b = a.content && take((x) => x.type === a.type && similarity(x.content || '', a.content) > .55); return b ? { ...b, content: a.content } : a; })());
}
const zoned = (part, out) => { const z = part.length && part.every((b) => b.zone === part[0].zone) && part[0].zone; return z ? out.map((b) => ({ ...b, zone: z })) : out; };
const back = (part, md) => zoned(part, carry(part, toBlocksOf(md)));

// 逐段對照的工作（翻譯、校對）：每段編號送出去、編號收回來，結構與編號完全不動
const TARGET = (b) => TEXTY.has(b.type) && (b.content || '').trim();
async function byLine(note, part, prompt, opts) {
  const list = [], walk = (bs) => { for (const b of bs) { if (b.cols) b.cols.forEach((c) => walk(c.blocks)); else if (TARGET(b)) list.push({ id: b.id, text: b.content }); else if (b.rows) b.rows.forEach((r, y) => r.forEach((c, x) => c.trim() && list.push({ id: `${b.id}|${y}|${x}`, text: c }))); } }; walk(part);
  const got = new Map(); for (let i = 0; i < list.length; i += 60) { const some = list.slice(i, i + 60); opts.onStep?.(Math.min(list.length, i + 60), list.length); const r = await askModel(note, `${prompt}\n每一段前面有編號。輸出 JSON 物件：{"編號": "結果"}，編號照抄，值保留原本的 Markdown。`, { ...opts, onText: undefined, json: true, text: some.map((x, k) => `[${i + k}] ${x.text}`).join('\n') }); for (const [k, v] of Object.entries(r)) { const x = list[+String(k).replace(/\D/g, '')]; if (x && typeof v === 'string' && v.trim()) got.set(x.id, v.replace(/^\[\d+\]\s*/, '')); } }
  return got;
}
const fill = (part, got, pair) => part.flatMap((b) => {
  if (b.cols) return [{ ...b, cols: b.cols.map((c) => ({ ...c, blocks: fill(c.blocks, got, pair) })) }];
  if (b.rows) return [{ ...b, rows: b.rows.map((r, y) => r.map((c, x) => got.get(`${b.id}|${y}|${x}`) ?? c)) }];
  const v = got.get(b.id); if (v === undefined || v === b.content) return [b];
  return pair ? [b, newBlock(b.type === 'heading' ? 'paragraph' : b.type === 'checkbox' ? 'bullet' : b.type, { content: v, indent: b.indent || 0, color: 'soft', ...(b.zone && { zone: b.zone }) })] : [{ ...b, content: v }];
});

// ---------- 離線校對：只動一定不會錯的標點與空格 ----------
const CJK = '\\u3400-\\u9fff\\u3040-\\u30ff', HALF = { ',': '，', '.': '。', ';': '；', ':': '：', '?': '？', '!': '！' };
export function tidyMarks(s) {
  return s.split(/(`[^`]*`|\[[^\]]*\]\([^)]*\)|\[\[[^\]]*\]\]|https?:\/\/\S+)/).map((part, i) => (i % 2 ? part : part
    .replace(new RegExp(`([${CJK}])\\s*([,;:?!])\\s*(?=[${CJK}]|$)`, 'g'), (_, a, m) => a + HALF[m]).replace(new RegExp(`([${CJK}])\\.(?=[${CJK}]|$)`, 'g'), '$1。')
    .replace(new RegExp(`([${CJK}，。、！？；：]) +(?=[${CJK}，。、！？；：])`, 'g'), '$1').replace(/。{3,}|\.{3,}|…(?!…)(?=[^…]|$)/g, (m, at, all) => (all[at - 1] === '…' ? m : '……')).replace(/([，、；：])\1+/g, '$1').replace(/。。(?!。)/g, '。'))).join('');
}
export const EDITS = {
  tidy: {
    name: '整理', doing: '整理', local: '沒有接上模型：會收掉空行和重複的，把要做的、還沒確定的歸到一起。',
    async run(note, part, _, opts) {
      if (ready(note)) return back(part, await askModel(note, '把這則雜亂的筆記整理清楚：相關的放在一起，加上小標題，句子寫通順但意思不變；要做的事變成「- [ ] 」。任何一件資訊都不能漏掉、也不能加新的。輸出 Markdown，不要大標題。', { ...opts, blocks: part }));
      return tidyBlocks(part, (await findTasks(note, part)).map((t) => t.blockId));
    }
  },
  rewrite: {
    name: '改寫', doing: '改寫',
    run: async (note, part, o, opts) => back(part, await askModel(note, `改寫這段筆記，意思不變。${{ natural: '語氣自然通順。', formal: '語氣正式、專業。', lively: '語氣輕鬆活潑，像在跟朋友說。', plain: '用最簡單白話的字，國中生也看得懂。' }[o.tone] || ''}${{ short: '縮短到大約一半，留下重點。', same: '長度差不多。', long: '寫得更詳細，把省略的說清楚，但不要編造事實。' }[o.size] || ''}${o.more ? `另外的要求：${o.more.slice(0, 300)}。` : ''}輸出 Markdown。`, { ...opts, blocks: part }))
  },
  next: {
    name: '續寫', doing: '續寫', add: true,
    run: async (note, part, o, opts) => zoned(part.slice(-1), toBlocksOf(await askModel(note, `接著這段往下寫${{ one: '一段', few: '三到四段', end: '，把它寫完、收個尾' }[o.size] || '一段'}。語氣、人稱、文體都跟前面一致；不要重複前面說過的。${o.more ? `接下來想寫的：${o.more.slice(0, 300)}。` : ''}只輸出新寫的部分。`, { ...opts, blocks: part })))
  },
  translate: {
    name: '翻譯', doing: '翻譯',
    run: async (note, part, o, opts) => fill(part, await byLine(note, part, `翻譯成${o.to}，語氣自然。人名與專有名詞第一次出現時括號保留原文。`, opts), o.pair)
  },
  proof: {
    name: '校對', doing: '校對', local: '沒有接上模型：只檢查標點與空格，錯字看不出來。',
    async run(note, part, _, opts) {
      if (ready(note)) return fill(part, await byLine(note, part, '校對：只改錯字、漏字、標點和明顯不通的地方，其他一個字都不要動。沒有錯的段落不要輸出。', opts), false);
      const got = new Map(); for (const b of flat(part)) if (TARGET(b)) { const v = tidyMarks(b.content); if (v !== b.content) got.set(b.id, v); } return fill(part, got, false);
    }
  },
  own: { name: '我的指令', doing: '處理', run: async (note, part, o, opts) => { const md = await askModel(note, `${o.prompt}\n\n輸出 Markdown。`, { ...opts, blocks: part }); return o.add ? toBlocksOf(md) : back(part, md); } }
};
export const changed = (before, after) => diffBlocks(before, after).some((d) => d.op !== 'same');
export { mdOf };
