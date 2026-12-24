// 給芝芝和自動化用的工具：翻一段文字、翻一份文件。
import { store } from '../../core/store.mjs';
import { langOf, nameOfLang, readLang } from './langs.mjs';
import { readAsk } from './pieces.mjs';

const lang = (v, fallback) => { if (!v) return fallback; const id = langOf(v)?.id || readLang(v); if (!id) throw new Error(`不認得「${v}」這個語言。`); return id; };
export const translateText = {
  name: 'translate_text', title: '翻譯文字', icon: 'translate', perm: 'read', desc: '把一段文字翻成別的語言，會套用使用者的固定譯名。繁簡互換不用連網；其他用瀏覽器內建翻譯或使用者的模型。',
  params: { type: 'object', required: ['text'], properties: { text: { type: 'string' }, to: { type: 'string', description: '翻成什麼：zh-Hant en ja ko zh-Hans fr de es it pt vi th id ms ru ar…，不給就翻成使用者的語言' }, from: { type: 'string', description: '原文語言，不給就自動判斷' }, tone: { type: 'string', enum: ['', 'casual', 'formal'], description: '輕鬆或正式' } } }, brief: (a) => `${String(a.text || '').slice(0, 40)} → ${nameOfLang(a.to) || a.to || '自己的語言'}`,
  match: (t) => { const a = readAsk(t, readLang), to = a?.to ? { to: a.to } : {}; return !a ? null : a.text ? { args: { text: a.text, ...to }, score: a.sure } : { args: to, score: a.sure, ask: [{ field: 'text', text: `要把哪一段翻成${nameOfLang(a.to)}？貼上來就好`, type: 'text' }] }; },
  async run({ text, to, from, tone = '' }, ctx) {
    if (!String(text || '').trim()) throw new Error('要翻什麼？給我一段文字。'); const [{ translate }, { targetOf, remember }, { detect }] = await Promise.all([import('./engine.mjs'), import('./state.mjs'), import('./langs.mjs')]), src = lang(from, detect(text)?.id || null), goal = lang(to, targetOf({ to: '' }, src));
    let r; try { r = await translate({ text, from: src || 'auto', to: goal, tone, signal: ctx?.signal }); } catch (e) { throw e.code === 'none' ? new Error(`還不能把${nameOfLang(src)}翻成${nameOfLang(goal)}。到「模型」接上一個模型，或用電腦版 Chrome 內建的翻譯。`) : e; } remember(text, r);
    return { message: r.by.way === 'same' ? `這段本來就是${nameOfLang(goal)}。` : r.text, data: { text: r.text, from: r.from, to: r.to, by: r.by.way, missed: r.missed.map((x) => x.to) }, open: '#/translate/saved' };
  }
};
export const translateFile = {
  name: 'translate_file', title: '翻譯文件', icon: 'file-text', perm: 'create', desc: '翻譯整份文件並保留格式：一篇筆記、檔案櫃裡的檔案（Markdown、文字、字幕、CSV、Word），或直接給內容。在背景一段一段翻，可以停、可以接著翻。',
  params: { type: 'object', properties: { id: { type: 'string', description: '筆記或檔案的編號' }, text: { type: 'string', description: '沒有編號時，直接給內容' }, format: { type: 'string', enum: ['md', 'txt', 'srt', 'vtt', 'csv'], description: '直接給內容時的格式，預設 md' }, title: { type: 'string' }, to: { type: 'string' }, from: { type: 'string' }, tone: { type: 'string', enum: ['', 'casual', 'formal'] }, column: { type: 'integer', description: 'CSV 要翻第幾欄，從 0 開始' } } }, brief: (a) => a.title || store.peek(a.id)?.title || '一份文件',
  // 「番茄鐘的做法翻譯成英文」：真的有這一則筆記就翻整則；沒有的話就只是要翻這幾個字
  async match(t, ctx) {
    const a = readAsk(t, readLang), what = a?.text || ''; if (!what || !a.to || what.length > 60 || /[「『"“][^」』"”]*[」』"”]\s*(?:這|那)?[一二兩三四五幾\d]*個?(?:字|詞|單字)/.test(t) || /怎麼[說講寫唸念]|是什麼|叫什麼/.test(t)) return null;
    const { whichNote, saysHere } = await import('../notes/which.mjs'), w = saysHere(what) ? {} : await whichNote(what, ctx); return w.id ? { args: { id: w.id, to: a.to }, score: 0.985 } : null;
  },
  async run({ id, text, format = 'md', title, to, from, tone = '', column = 0 }) {
    const [{ createDoc, readFile }, { runDoc }, { settings }] = await Promise.all([import('./doc.mjs'), import('./doc-run.mjs'), import('../../core/settings.mjs')]), goal = lang(to, settings.peek('translate.to', 'zh-Hant')); let file; const o = id && store.peek(id);
    if (id && !o) throw new Error('找不到這份文件，可能已經刪掉了。'); if (o?.kind === 'note') { const { blocksToMd } = await import('../../fmt/md.mjs'); file = { title: o.title || '筆記', format: 'md', source: blocksToMd({ title: '', blocks: o.blocks || [] }), noteId: o.id }; } else if (o) { const { blobs } = await import('../../core/blobs.mjs'), b = o.blobId && await blobs.blob(o.blobId); if (!b) throw new Error('這個檔案的內容不在這台裝置上。'); file = await readFile(new File([b], o.name || o.title, { type: b.type })); } else if (String(text || '').trim()) file = { title: title || '文件', format, source: text }; else throw new Error('要翻哪一份？給我筆記或檔案的編號，或直接貼內容。');
    const doc = await createDoc({ ...file, title: title || file.title, to: goal, from: from ? lang(from) : undefined, tone, column }); runDoc(doc.id); return { message: `開始翻「${doc.title}」，共 ${doc.total} 段，${nameOfLang(doc.from)} → ${nameOfLang(goal)}。離開這裡也會繼續翻。`, data: { id: doc.id, total: doc.total }, ids: [doc.id], open: '#/translate/doc/' + doc.id };
  }
};
