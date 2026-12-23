// 語音的工具。要用麥克風的只把畫面打開，一定要人自己按。
import { store } from '../../core/store.mjs';
import { runTool } from '../../core/registry.mjs';
import { route } from '../../core/router.mjs';
import { read, reading, sleepIn, stop } from './reader.mjs';
import { sourceOf } from './source.mjs';

export const run = {
  dictate_note: () => ({ message: '聽寫開好了，按黃色的麥克風就可以說。', open: '#/voice' }),
  async read_aloud({ text = '', noteId = '', url = '', minutes }) { const r = await read(await sourceOf({ text, noteId, url })); if (minutes) sleepIn(minutes); return { message: `開始唸「${r.title}」${minutes ? `，${minutes} 分鐘後停` : ''}`, open: '#/voice/read' }; },
  stop_reading() { if (!reading.peek()) return { message: '現在沒有在唸。' }; const { title } = reading.peek(); stop(); return { message: `停了，剛剛在唸「${title}」` }; },
  async voice_command({ text = '' }, ctx) { if (!text.trim()) return { message: '按黃色的麥克風，說要做什麼。', open: '#/voice/command' }; const [{ plan }, { argsOf, plainOrder }] = await Promise.all([import('../../ai/rules.mjs'), import('./order.mjs')]), p = (await plan(plainOrder(text)))[0]; if (!p || p.tool.name === 'voice_command') throw new Error(`聽不懂「${text}」要做什麼。`); if (p.ask?.length) throw new Error(`還缺一個答案：${p.ask[0].text}`); return runTool(p.tool.name, argsOf(p), ctx); }
};
const POLITE = /^(?:請|幫我|我要|我想|麻煩)+/, near = (name) => { const w = name.replace(/[「」『』]/g, '').trim(); return w.length > 1 ? store.all('note', { archived: false }).find((n) => n.title === w) || store.all('note', { archived: false }).find((n) => n.title && n.title.includes(w)) : null; };
const newest = () => store.all('note', { archived: false }).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
/** 正在看的那則筆記：「唸這則筆記」指的就是它 */
const here = () => { const r = route.peek(); return r.id === 'notes' && store.peek(r.path?.[0])?.kind === 'note' ? r.path[0] : ''; };
export const match = {
  dictate_note: (t) => (/^(?:開始)?(?:聽寫|語音輸入|語音筆記|用說的記(?:一則|下來)?|我用說的)[。！]?$/.test(t.trim().replace(POLITE, '')) ? { args: {}, score: 0.95 } : null),
  read_aloud(t) {
    const s = t.trim().replace(POLITE, ''), m = /^(?:把|將)?(.*?)(?:唸|念|朗讀)(?:給我聽|出來|一下|一遍)?[：:，,\s]*([\s\S]*)$/.exec(s); if (!m || /不要|停/.test(m[1])) return null; const what = (m[2] || m[1]).trim(); if (!what || /^書/.test(what)) return null;
    if (/^(?:這|目前|現在)(?:一)?[則篇個份頁]?(?:筆記|文章|頁面?)?(?:給我聽)?$/.test(what)) { const id = here(); return id ? { args: { noteId: id }, score: 0.95 } : null; } if (/^(?:我)?(?:剛剛|剛才|最近|最新|最後)(?:寫|記|改)?的?(?:那則|那篇|一則|一篇)?筆記(?:給我聽)?$/.test(what)) { const n = newest(); return n ? { args: { noteId: n.id }, score: 0.92 } : null; }
    const url = /https?:\/\/\S+/.exec(what)?.[0]; if (url) return { args: { url }, score: 0.93 }; const n = near(what.replace(/(?:這則|那則|的)?筆記$/, '')); if (n) return { args: { noteId: n.id }, score: 0.92 }; return m[2] && what.length > 5 ? { args: { text: what }, score: 0.82 } : null;
  },
  stop_reading(t) { const s = t.trim().replace(POLITE, ''); return /^(?:不要|別|停止?|先停)(?:再)?(?:唸|念|朗讀)了?[。！]?$/.test(s) || (reading.peek() && /^(?:安靜|停下來)[。！]?$/.test(s)) ? { args: {}, score: 0.97 } : null; }
};
