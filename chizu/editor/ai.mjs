// 請芝芝改寫：送出選到的那幾段 → 邊寫邊看 → 差異預覽 → 使用者逐段決定。沒有連接模型時，能在這台裝置上做的照做。
import { html, useState, useEffect, useRef } from '../core/lib.mjs';
import { dialog, prompt, toast } from '../core/ui/overlay.mjs';
import { Btn, Icon } from '../core/ui/base.mjs';
import { go } from '../core/router.mjs';
import { aiReady, complete } from '../ai/agent.mjs';
import { wrapData } from '../ai/context.mjs';
import { newBlock, blocksToText } from '../fmt/blocks.mjs';
import { mdToBlocks, blocksToMd } from '../fmt/md.mjs';
import { whole } from './model.mjs';
import { fromText } from './inline.mjs';

const RULE = '你在幫使用者改筆記。只輸出改好的內容本身，用 Markdown，不要前言、不要解釋、不要用程式碼框包起來。保留原本的連結（[[…]]、網址）、標籤與數字。使用台灣的繁體中文與用語，除非使用者要求別種語言。';
const JOBS = [
  ['smooth', '改得更順', 'wand-sparkles', '把文字改得更通順、更好讀，意思不變，長度差不多。'],
  ['short', '寫短一點', 'fold-vertical', '精簡成原本的一半左右，重點都要留著。'],
  ['long', '寫詳細一點', 'unfold-vertical', '補上細節與例子讓內容更完整，但不要編造事實。'],
  ['fix', '改錯字和標點', 'spell-check', '只改錯字、標點和明顯的語病，其他一個字都不要動。'],
  ['points', '整理成重點', 'list', '整理成條列重點，最多七點，每點一句話。'],
  ['table', '整理成表格', 'table', '整理成一張 Markdown 表格，欄位自己訂得清楚。'],
  ['todo', '找出要做的事', 'list-checks', '把裡面提到要做的事列成「- [ ] 」清單，一行一件，有日期就寫在後面。']
];
const TONE = [['正式', '改成正式、適合寫給主管或客戶的語氣。'], ['輕鬆', '改成輕鬆、像跟朋友聊天的語氣。'], ['溫柔', '改成溫柔、體貼的語氣。'], ['專業', '改成專業、精準的語氣。']];
const LANGS = ['英文', '日文', '韓文', '簡體中文', '法文', '西班牙文', '泰文', '越南文'];
export function askItems(ed, ids) {
  const run = (title, how, key, keep) => () => rewrite(ed, ids, { title, how, key, keep });
  return [...JOBS.map(([key, label, icon, how]) => ({ label, icon, run: run(label, how, key) })), { label: '換語氣', icon: 'message-circle-heart', sub: TONE.map(([l, how]) => ({ label: l, run: run(`換成${l}的語氣`, how) })) }, { label: '翻譯', icon: 'languages', sub: LANGS.map((l) => ({ label: l, run: run(`翻成${l}`, `翻譯成${l}，語氣自然，不要逐字直譯。`) })) }, '-', { label: '接著往下寫', icon: 'pen-line', run: run('接著往下寫', '接在這段內容後面繼續寫一到三段，語氣和原本一致。只輸出新寫的部分。', 'next', true) }, { label: '自己說要怎麼改', icon: 'message-circle', run: async () => { const v = await prompt({ title: '要怎麼改', placeholder: '例如：改成給客戶的信，語氣客氣一點', multiline: true, ok: '開始' }); if (v?.trim()) run('照你說的改', v.trim())(); } }];
}

// ── 不靠模型也做得到的 ──
const C = '[\u3400-\u9fff\u3040-\u30ff]', KEEP = /(`[^`]*`|\[\[[^\]]*\]\]|\]\([^)]*\)|https?:\/\/[^\s]+|\$[^$]+\$)/;
const FIX = [[`(${C})\\s*,\\s*(?=${C})`, '$1，'], [`(${C})\\s*;\\s*(?=${C})`, '$1；'], [`(${C})\\s*:\\s*(?=${C})`, '$1：'], [`(${C})\\s*\\?`, '$1？'], [`(${C})\\s*!(?!\\[)`, '$1！'], [`(${C})\\.(?=\\s|$|${C})`, '$1。'], [`(${C}|[，。、；：？！])[ \\t]+(?=${C})`, '$1'], ['，，+', '，'], ['。。(?!。)', '。'], ['([？！])\\1{2,}', '$1'], ['的的', '的'], ['了了(?=[，。])', '了']].map(([re, to]) => [new RegExp(re, 'g'), to]);
// 標點與多餘的空格；程式碼、連結、網址、算式裡面不碰
export const tidyText = (s) => s.split(KEEP).map((x, i) => (i % 2 ? x : FIX.reduce((t, [re, to]) => t.replace(re, to), x))).join('');
async function offline(key, blocks) {
  if (key === 'fix') return blocks.map((b) => (typeof b.content === 'string' && b.content && !/^(code|terminal|json|math|calc|raw|diagram|mindmap)$/.test(b.type) ? { ...b, content: tidyText(b.content) } : b));
  const text = blocksToText(blocks, { markers: true });
  if (key === 'points') { const { summarize } = await import('../text/summary.mjs'), r = summarize(text, { mode: 'points' }); return r.points.length ? r.points.map((p) => newBlock('bullet', { content: fromText(p) })) : null; }
  if (key === 'todo') { const { extractTasks } = await import('../text/tasks.mjs'), r = extractTasks(text, { now: new Date().toISOString() }); return r.length ? r.map((t) => newBlock('checkbox', { content: fromText(t.title), ...(t.due ? { due: t.due } : {}) })) : null; }
  return null;
}
const need = () => toast('這個要先連接一個 AI 模型', { icon: 'sparkles', action: { label: '去連接', run: () => go('#/ai/keys') } });
export async function rewrite(ed, ids, { title, how, key, keep }) {
  const set = new Set(whole(ed.blocks, ids)), before = ed.blocks.filter((b) => set.has(b.id)); if (!before.length || !blocksToText(before).trim()) { toast('這一段還沒有字'); return; }
  let after = null;
  if (aiReady('write', 'know')) { const md = await stream({ title, prompt: `${how}\n\n${wrapData('要改的內容', blocksToMd(before))}` }); if (md == null) return; after = mdToBlocks(md, { keepTitle: true }).blocks; } else { after = await offline(key, before); if (!after) { if (['points', 'todo'].includes(key)) toast(key === 'todo' ? '沒有找到要做的事' : '內容不長，不用整理'); else need(); return; } }
  if (!after.length) return; const low = Math.min(...before.map((b) => b.indent || 0)); if (low) after = after.map((b) => ({ ...b, indent: Math.min(6, (b.indent || 0) + low) }));
  if (keep) { ed.insertBlocks(after, before[before.length - 1].id); return; }
  if (key === 'fix' && before.every((b, i) => b.content === after[i]?.content)) { toast('沒有找到要改的地方', { icon: 'check' }); return; }
  const { reviewEdit } = await import('./review.mjs'), out = await reviewEdit({ title, before, after }); if (!out) return;
  const i = ed.blocks.findIndex((b) => b.id === before[0].id); if (i < 0) return; const rest = ed.blocks.filter((b) => !set.has(b.id)); rest.splice(i, 0, ...out); ed.commit(rest.length ? rest : [newBlock('paragraph')], null, { label: title });
}
// 邊寫邊看；關掉就停
export const stream = ({ title, prompt: p, system = RULE }) => dialog(({ close }) => html`<${Writing} title=${title} p=${p} system=${system} close=${close} />`, { bare: true, size: 'm' }).done.then((v) => v ?? null);
function Writing({ title, p, system, close }) {
  const [t, set] = useState(''), [bad, setBad] = useState(null), box = useRef(), stop = useRef(new AbortController());
  useEffect(() => { let on = true; complete({ area: 'know', prompt: p, system, use: 'write', signal: stop.current.signal, onText: (x) => { if (on) set(x); } }).then((x) => on && close(x), (e) => { if (on && e.name !== 'AbortError') setBad(e); }); return () => { on = false; stop.current.abort(); }; }, []);
  useEffect(() => { if (box.current) box.current.scrollTop = 1e6; }, [t]);
  return html`<div class="cz-ask ed-wr"><h3><${Icon} n="sparkles" />${title}</h3>${bad ? html`<p>${bad.message}</p>` : html`<div class="ed-wr-t" ref=${box} aria-live="polite">${t || '芝芝正在看…'}</div>`}<footer><${Btn} onClick=${() => close()}>${bad ? '關閉' : '停止'}</${Btn}>${bad?.code === 'none' && html`<${Btn} kind="primary" onClick=${() => { close(); go('#/ai/keys'); }}>去連接</${Btn}>`}</footer></div>`;
}

// 「芝芝」區塊用：整理、問答、翻譯整篇
export async function askNote({ mode, prompt: q, text }) {
  if (!text.trim()) throw new Error('這一篇還沒有內容'); const data = wrapData('這一篇筆記', text.slice(0, 60000));
  if (aiReady('write', 'know')) { const how = mode === 'qa' ? `根據筆記回答問題，筆記裡沒有的就說沒有寫到。問題：${q}` : mode === 'translate' ? `把整篇筆記翻譯成${q}，保留標題與清單結構。` : '整理這篇筆記的重點：先一句話說結論，再列三到七點。'; return { text: await complete({ area: 'know', prompt: how + '\n\n' + data, system: RULE, use: 'write' }), by: 'model' }; }
  if (mode === 'summary') { const { summarize } = await import('../text/summary.mjs'), r = summarize(text, { mode: 'points' }); if (!r.points.length) throw new Error(r.reason || '內容太短，直接看就好'); return { text: r.points.map((x) => '- ' + x).join('\n'), by: 'local' }; }
  if (mode === 'qa') { const { sentences, words } = await import('../text/seg.mjs'), want = new Set(words(q).map((x) => (typeof x === 'string' ? x : x.text)).filter((x) => x.length > 1)), hit = sentences(text).map((s) => ({ s, n: [...want].filter((w) => s.includes(w)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).slice(0, 3); if (hit.length) return { text: hit.map((x) => '> ' + x.s.trim()).join('\n\n'), by: 'local' }; }
  const e = new Error('這個要先連接一個 AI 模型'); e.code = 'none'; throw e;
}
