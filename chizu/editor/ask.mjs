// 請芝芝改這幾塊：改寫、續寫、摘要、翻譯、校對、變清單、拆待辦。結果一律先給差異預覽，接受了才放進去。
// 沒有模型時：摘要、變清單、拆待辦、標點檢查用這台裝置上的引擎做，畫面會寫清楚；其餘的照實說做不到。
import { toast, prompt } from '../core/ui/overlay.mjs';
import { store } from '../core/store.mjs';
import { canShareWithAI } from '../core/registry.mjs';
import { snapshot } from '../core/versions.mjs';
import { nowISO, localTz } from '../core/time.mjs';
import { mdToBlocks, blocksToMd } from '../fmt/md.mjs';
import * as M from './model.mjs';
import { isTextType, createBlock, blockText } from './registry.mjs';
import { textRun, parseInline, writeInline, sliceRuns, spliceRuns, lenOf, NONE } from './inline.mjs';
import { replaceBlocks, insertBlocks } from './api.mjs';

const KEEP = '只輸出結果本身，不要說明、不要加前言。保留原本的 Markdown 寫法、[[筆記連結]]、#標籤、[@人名](#/…) 與網址，不要更動裡面的字。沒有特別要求時用繁體中文（台灣用語）。';
// add：結果加在後面，不取代原文；local：沒有模型時怎麼做
const JOBS = {
  rewrite: { name: '改寫', icon: 'pen-line', doing: '改寫', ask: '把這段改寫得更通順、清楚，意思和語氣不變，長度差不多。' },
  proof: { name: '校對', icon: 'spell-check', doing: '校對', ask: '校對這段：只改錯字、漏字、標點和明顯不通的地方，其他一個字都不要動。', local: tidyMarks, note: '這次只檢查了標點與空格。要檢查錯字，先接上模型。' },
  shorter: { name: '寫短一點', icon: 'fold-vertical', doing: '縮短', ask: '把這段縮短到大約一半，留下重點，語氣不變。' },
  longer: { name: '寫詳細一點', icon: 'unfold-vertical', doing: '補充', ask: '把這段寫得詳細一點，補上必要的說明；不要編造事實、數字或引言。' },
  summary: { name: '摘要', icon: 'list-collapse', doing: '整理重點', add: true, ask: '整理這段的重點，用 Markdown 清單列出 3 到 6 點，每點一句。', local: points, note: '這是在這台裝置上整理的。' },
  next: { name: '續寫', icon: 'text-cursor-input', doing: '續寫', add: true, before: true, ask: '接著這段往下寫一到兩段，語氣、人稱、文體都跟前面一致；不要重複前面說過的。' },
  translate: { name: '翻譯', icon: 'languages', doing: '翻譯', sub: [['英文'], ['日文'], ['韓文'], ['繁體中文'], ['簡體中文']], ask: (to) => `翻譯成${to}，語氣自然。人名與專有名詞第一次出現時保留原文。` },
  list: { name: '變成清單', icon: 'list', doing: '整理成清單', ask: '把這段改成 Markdown 清單，一點一句，有主從關係就縮排，不要漏掉內容。', local: asList, note: '這是照句子拆開的。' },
  tasks: { name: '拆成待辦', icon: 'list-checks', doing: '拆成待辦', add: true, ask: '從這段找出要做的事，拆成可以直接動手的步驟，每件一行，格式是「- [ ] 要做的事」。提到的期限寫在後面。沒有要做的事就只輸出「沒有」。', local: asTasks, note: '這是在這台裝置上找出來的。' },
  free: { name: '自己說…', icon: 'message-square', doing: '處理' }
};
export function askItems(s) {
  return Object.entries(JOBS).map(([id, j]) => ({ label: j.name, icon: j.icon, ...(j.sub ? { sub: j.sub.map(([to]) => ({ label: to, run: () => runAsk(s, id, to) })) } : { run: () => runAsk(s, id) }) }));
}

export async function runAsk(s, id, extra) {
  const job = JOBS[id], part = partial(s, job), ids = s.targets();
  if (!ids.length || (!job.add && s.refuseLocked(ids))) return;
  const before = id === 'next' ? s.doc.slice(0, M.indexOf(s.doc, ids[ids.length - 1]) + 1).slice(-30) : s.doc.filter((b) => ids.includes(b.id)), text = part ? writeInline(part.runs) : mdOf(before);
  if (!text.trim()) return void toast('這裡還沒有字可以' + job.doing);
  const want = id === 'free' ? extra || await prompt({ title: '想請芝芝怎麼改？', placeholder: '例如：改成給客戶看的語氣', ok: '開始', multiline: true }) : typeof job.ask === 'function' ? job.ask(extra) : job.ask;
  if (!want?.trim()) return;
  const got = await working(s, job, ids, (signal) => make(s, job, want, text, before, part, signal));
  if (!got) return;
  if (s.opts.noteId && store.peek(s.opts.noteId)) await snapshot(s.opts.noteId, '芝芝修改前').catch(() => {});
  return !!await review(s, job, got, { before, ids, part });
}
// 只選了一句話裡的幾個字：只改那幾個字
function partial(s, job) {
  const r = s.picked.peek() ? null : M.ordered(s.doc, s.sel);
  if (!r || r.i !== r.j || job.add || M.isCaret(s.sel) || !isTextType(s.doc[r.i].type)) return null;
  const b = s.doc[r.i], runs = M.runsOf(b);
  return r.from.off === 0 && r.to.off >= lenOf(runs) ? null : { id: b.id, from: r.from.off, to: r.to.off, runs: sliceRuns(runs, r.from.off, r.to.off) };
}
const mdOf = (blocks) => blocksToMd({ blocks }, { frontmatter: false, title: false }).trim();

async function make(s, job, want, text, before, part, signal) {
  const note = s.opts.noteId && store.peek(s.opts.noteId), share = !note || canShareWithAI(note);
  try {
    if (!share) throw Object.assign(new Error('這篇設定成不給芝芝看'), { code: 'none', hidden: true });
    const [{ complete }, { wrapData }] = await Promise.all([import('../ai/agent.mjs'), import('../ai/context.mjs')]);
    const out = await complete({ use: 'write', system: '你是筆記裡的寫作助手。' + KEEP, prompt: `${want}\n\n${wrapData('筆記內容', text)}`, signal });
    return { md: clean(out), by: 'ai' };
  } catch (e) {
    if (signal.aborted) return null;
    if (e.code !== 'none') { console.warn(e); toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '芝芝沒有回應，等一下再試', { tone: 'bad' }); return null; }
    if (job.local) await loadText();
    const local = job.local?.(part ? [M.withRuns(M.paragraph(), part.runs)] : before);
    if (local) return { ...local, by: 'local' };
    toast(e.hidden ? '這篇設定成不給芝芝看，沒辦法' + job.doing : job.doing + '要先接上模型', e.hidden ? { icon: 'lock' } : { action: { label: '去接上', run: () => s.opts.go?.('#/agents/models') } });
    return null;
  }
}
// 有些模型會多包一層程式碼框
const clean = (t) => t.trim().replace(/^```(?:markdown|md)?\n([\s\S]*)\n```$/, '$1').replace(/^<資料[^>]*>\s*|\s*<\/資料>$/g, '');

async function review(s, job, got, { before, ids, part }) {
  const views = await import('./review.mjs').catch((e) => { console.warn(e); return null; });
  if (!views) return void toast('預覽畫面打不開，內容沒有動。重新整理後再試一次', { tone: 'bad' });
  const { reviewEdit, reviewText } = views;
  const title = job.name + (got.by === 'local' && job.note ? '：' + job.note : '');
  if (part) {
    const was = writeInline(part.runs), text = await reviewText({ title, before: was, after: got.md ?? got.blocks.map((b) => b.content).join('\n') }), b = s.block(part.id);
    if (text == null || text === was) return;
    if (!b || writeInline(sliceRuns(M.runsOf(b), part.from, part.to)) !== was) return void toast('這段文字剛剛改過了，請再試一次');
    const runs = parseInline(text.trim());
    s.setRuns(part.id, spliceRuns(M.runsOf(b), part.from, part.to, runs), { sel: { anchor: { id: part.id, off: part.from }, focus: { id: part.id, off: part.from + lenOf(runs) } }, label: '芝芝' + job.name, merge: null });
    return true;
  }
  const base = Math.min(...before.map((b) => b.indent || 0)), after = (got.blocks || mdToBlocks(got.md, { keepTitle: true }).blocks).map((b) => (base ? { ...b, indent: Math.min(M.MAX_INDENT, (b.indent || 0) + base) } : b));
  if (!after.length || /^沒有。?$/.test(got.md || '')) return void toast(job === JOBS.tasks ? '沒有找到要做的事' : '這次沒有結果，換個說法再試');
  const ok = await reviewEdit({ title, before: job.add ? [] : before, after });
  if (!ok) return;
  if (job.add) { if (s.rows.has(ids[ids.length - 1])) insertBlocks(s, ok, { after: ids[ids.length - 1], over: false, label: '芝芝' + job.name }); return true; }
  if (before.some((b) => s.block(b.id) !== b)) return void toast('這幾塊剛剛改過了，請再試一次');
  replaceBlocks(s, ids, keepIds(before, ok), { label: '芝芝' + job.name });
  return true;
}
// 一對一改寫時沿用原本的編號與欄位，連過來的連結、已勾選的狀態才不會不見
const keepIds = (before, after) => (before.length !== after.length ? after : after.map((b, i) => (b.type === before[i].type ? { ...before[i], ...b, id: before[i].id, taskId: before[i].taskId, checked: before[i].checked } : { ...b, id: before[i].id })));

// 進行中：那幾塊下面出現一小條，可以停止
async function working(s, job, ids, run) {
  const ctl = new AbortController();
  s.busy.value = { ids, text: `芝芝正在${job.doing}`, stop: () => ctl.abort() };
  try { return await run(ctl.signal); } finally { s.busy.value = null; }
}

// ── 沒有模型時 ──
const list = (type, texts) => ({ blocks: texts.map((t) => createBlock(type, { content: writeInline(textRun(t, NONE)) })) });
const plain = (blocks) => blocks.map(blockText).join('\n');
let text = null;
const loadText = async () => (text ||= await import('../text/index.mjs'));
function points(blocks) { const r = text?.summarize(plain(blocks), { mode: 'points', max: 5 }); return r?.points?.length ? list('bullet', r.points) : null; }
function asList(blocks) { const parts = blocks.flatMap((b) => (text ? text.sentences(blockText(b)) : [])).map((t) => t.trim().replace(/[。；;]$/, '')).filter(Boolean); return parts.length > 1 ? list('bullet', parts) : null; }
function asTasks(blocks) {
  const found = text?.extractTasks(plain(blocks), { now: nowISO(), tz: localTz() }) || [];
  return found.length ? { blocks: found.map((t) => createBlock('checkbox', { content: writeInline(textRun(t.title, NONE)), ...(t.due ? { due: t.due } : {}) })) } : { md: '沒有', blocks: [] };
}
// 夾在中文裡的半形標點、多餘空格、重複標點
export function tidyText(t) {
  const HAN = '[\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef]', wide = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！' };
  return t.replace(new RegExp(`(${HAN})([,;:?!])(?=\\s*(?:${HAN}|$))`, 'g'), (_, a, m) => a + wide[m]).replace(new RegExp(`(${HAN})\\.(?=\\s*(?:$|${HAN}))`, 'g'), '$1。')
    .replace(new RegExp(`(${HAN})[ \\t]+(?=${HAN})`, 'g'), '$1').replace(/([，、；：])\1+/g, '$1').replace(/。{2}(?!。)/g, '。').replace(/([^\s]) {2,}(?=\S)/g, '$1 ');
}
function tidyMarks(blocks) { return { blocks: blocks.map((b) => (isTextType(b.type) ? M.withRuns(b, M.runsOf(b).map((r) => (r.atom || r.marks.code || r.marks.link ? r : { ...r, text: tidyText(r.text) }))) : b)) }; }
