// 每一種問法問什麼、怎麼接下去、想完怎麼收成筆記。題目不靠模型，離線也完整。
import { store } from '../../core/store.mjs';
import { newBlock } from '../../fmt/blocks.mjs';

const short = (s, n = 26) => { const t = String(s || '').split(/\n|[。！？!?]/).map((x) => x.trim()).find(Boolean) || ''; return t.length > n ? t.slice(0, n) + '…' : t; };
const S = (q, hint, more) => ({ q, hint, ...more });
export const WAYS = [
  { id: 'why5', name: '五個為什麼', for: '找出真正的原因', icon: 'arrow-down-to-line', steps: (t) => [S(`為什麼「${short(t)}」？`, '寫你現在想到的那個原因就好'), S(null), S(null), S(null), S(null), S('最底下的那個原因，你可以先動哪一點？', '小到今天就能做的')],
    ask: (thought, i) => { const a = thought.steps[i - 1]?.a; return a?.trim() ? `那為什麼「${short(a.replace(/^因為/, ''))}」？` : '再往下一層：為什麼會這樣？'; } },
  { id: 'hats', name: '六頂帽子', for: '要做決定的時候', icon: 'hat-glasses', steps: () => [S('你確定知道的事實有哪些？還缺什麼？', '只寫事實，先不評價', { hat: 'white' }), S('不用講道理，直覺是什麼感覺？', '喜歡、害怕、煩，都可以', { hat: 'red' }), S('最好的情況會是怎樣？', '有什麼好處，誰會高興', { hat: 'yellow' }), S('哪裡最可能出錯？', '風險、代價、會後悔的地方', { hat: 'black' }), S('還有沒有別的做法？', '不用可行，先寫三個', { hat: 'green' }), S('看完上面這些，你決定怎麼做？', '下一步是什麼，什麼時候', { hat: 'blue' })] },
  { id: 'first', name: '第一性原理', for: '打掉重想', icon: 'blocks', steps: () => [S('現在大家都怎麼做？你原本打算怎麼做？'), S('裡面哪些是真的非這樣不可，哪些只是習慣？', '一條一條分開寫'), S('拆到不能再拆，剩下哪些事實？'), S('只用這些事實，從零開始你會怎麼做？'), S('跟原本差在哪裡？哪一塊可以先試？')] },
  { id: 'invert', name: '反過來想', for: '先避開會失敗的', icon: 'flip-vertical-2', steps: () => [S('要怎樣保證這件事一定失敗？', '寫三個最有效的方法'), S('上面哪幾個，你現在其實正在做？'), S('把它們反過來，會變成哪些做法？'), S('先停掉哪一件，影響最大？')] },
  { id: 'ten', name: '十年後看', for: '放不下、很猶豫的事', icon: 'telescope', steps: () => [S('十分鐘後，你會怎麼感覺？'), S('十個月後呢？'), S('十年後的你，還會記得這件事嗎？會怎麼說它？'), S('十年後的你只能留一句話給現在的你，會是什麼？'), S('那麼，現在要做的是什麼？')] },
  { id: 'against', name: '跟反方說話', for: '檢查自己的想法', icon: 'messages-square', steps: () => [S('你主張什麼？為什麼？', '講到對方聽得懂'), S('最強的反對意見是什麼？', '替對方講，講到他會點頭', { foe: true }), S('對方說對了哪一部分？'), S('你還是不同意的是哪裡？證據是什麼？'), S('改過以後，你的想法變成什麼？')] },
  { id: 'free', name: '自由發散', for: '先要很多點子', icon: 'network', steps: () => [] }
];
export const wayOf = (id) => WAYS.find((w) => w.id === id) || WAYS[0];
export const HATS = { white: '事實', red: '直覺', yellow: '好處', black: '風險', green: '新的可能', blue: '結論' };
export const begin = (topic, way = 'why5') => store.create('thought', { title: topic.trim().slice(0, 200), way, steps: wayOf(way).steps(topic).map((s) => ({ ...s, a: '', more: [] })) }, { undo: false });
/** 這一題現在該問什麼（五個為什麼會接著上一題的回答問） */
export const questionAt = (t, i) => t.steps[i]?.q || wayOf(t.way).ask?.(t, i) || '';

// 追問：沒有模型時用這些，挑一個跟這次回答比較合的
const DIG = [[/(覺得|感覺|好像|可能|應該|大概)/, '這是你知道的，還是你猜的？'], [/(都|總是|每次|從來|永遠|所有)/, '有沒有哪一次不是這樣？'], [/(他|她|他們|老師|老闆|爸|媽|別人)/, '如果換成對方來說，他會怎麼講？'], [/(沒有|不能|沒辦法|不行|不可能)/, '如果一定要做到，需要先有什麼？'], [/(應該|必須|一定|不得不)/, '不這樣做的話，真的會怎麼樣？']];
const DIG_ANY = ['可以舉一個最近的例子嗎？', '這句話裡，哪個詞最模糊？', '如果只能留一點，會留哪一點？', '說出來以後，心裡覺得哪裡怪怪的？', '這跟你一開始問的事有什麼關係？'];
export function digQuestion(answer, used = []) { const hit = DIG.find(([re, q]) => re.test(answer) && !used.includes(q)); return hit?.[1] || DIG_ANY.find((q, i) => i >= answer.length % DIG_ANY.length && !used.includes(q)) || DIG_ANY.find((q) => !used.includes(q)) || '還有嗎？'; }
export const digPrompt = (t, i, mode) => ({ system: mode === 'foe' ? '你是使用者找來的反方。站在最合理的反對立場，用對方會說的話，直接反駁他的主張，指出一個最關鍵的弱點，最後丟一個他得回答的問題。語氣平靜、不嘲諷、不討好。繁體中文（台灣），120 字以內，不要列點。' : '你陪使用者把一件事想清楚。讀他剛剛的回答，只問一個更往裡面的問題，指向他含糊、跳過或自己矛盾的地方。只輸出那一個問題，30 字以內，繁體中文（台灣）。不要給建議、不要評論、不要安慰。',
  text: `在想的事：${t.title}\n\n${t.steps.slice(0, i + 1).map((s, k) => (s.a ? `問：${questionAt(t, k)}\n答：${s.a}${(s.more || []).map((m) => `\n追問：${m.q}\n答：${m.a}`).join('')}` : '')).filter(Boolean).join('\n\n')}` });

/** 還沒回答的題目，收尾時不放進筆記 */
export const answered = (t) => t.steps.map((s, i) => ({ ...s, q: questionAt(t, i), more: (s.more || []).filter((m) => m.a?.trim()) })).filter((s) => s.a?.trim() || s.more.length);
export function toNote(t) {
  return store.tx('收成筆記', () => {
    const P = (content) => content.split(/\n+/).map((x) => x.trim()).filter(Boolean).map((x) => newBlock('paragraph', { content: x })), blocks = [];
    if (t.gist?.trim()) blocks.push(newBlock('callout', { content: t.gist.trim() }));
    if (t.way === 'free') blocks.push(newBlock('mindmap', { content: [t.title, ...t.tree.split('\n').filter((l) => l.trim()).map((l) => '  ' + l)].join('\n') }));
    else for (const s of answered(t)) { blocks.push(newBlock('heading', { level: 3, content: (s.hat ? HATS[s.hat] + '：' : '') + s.q }), ...P(s.a)); for (const m of s.more) blocks.push(newBlock('quote', { content: m.q }), ...P(m.a)); }
    const n = store.create('note', { title: t.title || '想了一件事', tags: ['思考'], blocks, excerpt: (t.gist || answered(t)[0]?.a || '').slice(0, 80), links: [{ to: t.id, rel: '來源' }] });
    store.update(t.id, { state: 'done', noteId: n.id }); return n;
  });
}

// ── 自由發散：一行一個點子，前面兩格空白代表多一層 ──
export const treeOf = (text) => text.split('\n').filter((l) => l.trim()).map((l, i) => ({ i, depth: Math.floor(/^ */.exec(l)[0].length / 2), text: l.trim() }));
export const treeText = (rows) => rows.map((r) => '  '.repeat(r.depth) + r.text).join('\n');
/** 接在 parent 後面最後一個孩子之後；parent 是 -1 就放最外層 */
export function plant(rows, parent, text) { const depth = parent < 0 ? 0 : rows[parent].depth + 1; let at = rows.length; if (parent >= 0) { at = parent + 1; while (at < rows.length && rows[at].depth >= depth) at++; } return [...rows.slice(0, at), { depth, text }, ...rows.slice(at)].map((r, i) => ({ ...r, i })); }
export function prune(rows, i) { let end = i + 1; while (end < rows.length && rows[end].depth > rows[i].depth) end++; return [...rows.slice(0, i), ...rows.slice(end)].map((r, k) => ({ ...r, i: k })); }
export const SPARKS = ['如果只能花十分鐘呢？', '小孩會怎麼做？', '最笨的做法是什麼？', '把順序倒過來。', '拿掉你最喜歡的那一塊。', '它像哪一種動物？為什麼？', '如果完全不能用電。', '讓它大十倍，會先壞在哪裡？', '哪個不相干的行業早就解決過？', '只給一個人用，會變成怎樣？', '把兩個點子硬湊在一起。', '如果一定會失敗，你還想試哪個？', '用顏色來想，它是什麼顏色？', '最貴的版本長什麼樣子？', '最便宜的呢？'];

// ── 芝芝用的工具 ──
export function fromTool({ topic, way }) { if (!topic?.trim()) throw new Error('要想什麼事呢'); const t = begin(topic, WAYS.some((w) => w.id === way) ? way : 'why5'); return { message: `用「${wayOf(t.way).name}」來想，第一題在畫面上了`, ids: [t.id], open: '#/thinking/' + t.id, undo: () => store.remove(t.id, { undo: false }) }; }
const NAMES = [['why5', /五個為什麼|5\s*個為什麼|5\s*why/i], ['hats', /六頂(思考)?帽|六帽/], ['first', /第一性原理/], ['invert', /反過來想|逆向思考/], ['ten', /十年後/], ['against', /反方|魔鬼代言|反駁我/], ['free', /腦力激盪|發散|發想/]];
export function match(text) {
  const way = NAMES.find(([, re]) => re.test(text))?.[0], ask = /(陪我想|想不通|想清楚|幫我想想|思考室)/.test(text); if (!way && !ask) return null;
  const topic = text.replace(/^(請|幫我|陪我|我想|我要|來)*/, '').replace(NAMES.find(([id]) => id === way)?.[1] || /(陪我想|幫我想想|想清楚|思考室)/, '').replace(/^(用|的方式|的方法|來|想|一下|看|看看|關於|[：:，,\s])+|(的方式|的方法|來想(一下)?|想想)$/g, '').replace(/^(用)?/, '').trim();
  return topic.length > 1 ? { args: { topic, ...(way && { way }) }, score: way ? 0.88 : 0.7 } : { args: { ...(way && { way }) }, score: way ? 0.8 : 0.6, ask: [{ field: 'topic', text: '要想什麼事？', options: [] }] };
}
