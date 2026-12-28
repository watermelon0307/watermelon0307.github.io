// 手帳的工具：替使用者寫、看某一天寫了什麼、翻找。
import { store } from '../../core/store.mjs';
import { journalEntry } from '../../ai/writing.mjs';
import { today, addDays, fmtRelDay, fmtDate } from '../../core/time.mjs';

const D = () => import('./data.mjs'), S = (title, more) => ({ type: 'string', title, ...more }), DATE = S('哪一天', { description: 'YYYY-MM-DD，預設今天' }), ok = (d) => { if (!/^\d{4}-\d\d-\d\d$/.test(d)) throw new Error('日期要寫成 YYYY-MM-DD'); return d; };
const dayIn = async (t) => { if (/明天/.test(t)) return addDays(today(), 1); if (/前天/.test(t)) return addDays(today(), -2); if (/昨天|昨晚/.test(t)) return addDays(today(), -1); const m = /(\d{1,2})[/月](\d{1,2})[日號]?/.exec(t); if (m) { const y = +today().slice(0, 4), d = `${y}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; return d > today() ? `${y - 1}${d.slice(4)}` : d; } return today(); };
const MOOD = { 開心: 'happy', 高興: 'happy', 快樂: 'happy', 幸福: 'love', 普通: 'idle', 平靜: 'idle', 心事: 'think', 累: 'sleep', 難過: 'sad', 傷心: 'sad', 驚訝: 'wow', 煩: 'oops', 生氣: 'oops' };

export const journalTools = [
  { name: 'write_journal', title: '寫手帳', icon: 'notebook', core: true, perm: 'create', keywords: '日記 手帳 心情 今天', desc: '在某一天的手帳加一段字，或記下心情。照使用者說的寫，不要自己編內容。', params: { type: 'object', properties: { text: S('要寫的字'), date: DATE, mood: S('心情', { enum: ['happy', 'love', 'idle', 'think', 'sleep', 'sad', 'wow', 'oops'] }) } }, brief: (a) => fmtRelDay(a.date || today()),
    async match(t) {
      const s = t.trim();
      const entry = journalEntry(s);
      const f = /^(今天|昨天)?(?:的)?(?:心情|覺得)(?:是|很|有點|：|:)*\s*(\S{1,3})[。.]?$/.exec(s);
      const mood = f && Object.keys(MOOD).find((x) => f[2].includes(x));
      const text = entry?.text;
      if (!mood && !text) return null;
      const day = entry?.day || f?.[1];
      const offset = { 昨天: -1, 前天: -2, 明天: 1 }[day];
      const at = offset ? { date: addDays(today(), offset) } : {};
      if (mood) return { args: { mood: MOOD[mood], ...at }, score: 0.93 };
      return { args: { text, ...at }, score: 0.94 };
    },
    async run(a) { const d = await D(), day = ok(a.date || today()); if (!a.text?.trim() && !a.mood) throw new Error('要說想寫什麼'); store.tx('寫手帳', () => { if (a.text?.trim()) d.writeOn(day, a.text.trim()); if (a.mood) d.setMood(day, a.mood); }); return { message: a.text ? `寫進${fmtRelDay(day)}的手帳了` : `記下${fmtRelDay(day)}的心情：${d.MOODS.find((m) => m.id === a.mood)?.name || a.mood}`, ids: [d.pageOf(day).id], open: '#/journal/' + day }; } },
  { name: 'read_journal', title: '看手帳', core: true, perm: 'read', keywords: '日記 寫了什麼 那天', desc: '讀某一天，或一段日期的手帳寫了什麼。', params: { type: 'object', properties: { date: DATE, to: S('到哪一天') } }, match: async (t) => { const s = t.trim(); if (!/手帳|日記/.test(s) || !/(寫了什麼|寫什麼|看|打開|翻|有什麼)/.test(s) || /[：:]/.test(s)) return null; const T = today(); return { args: /(這|本)(個)?月/.test(s) ? { date: T.slice(0, 8) + '01', to: T } : /(這|本)(週|禮拜|星期)|最近/.test(s) ? { date: addDays(T, -6), to: T } : { date: await dayIn(s) }, score: 0.92 }; },
    async run(a) { const d = await D(), from = ok(a.date || today()), to = a.to ? ok(a.to) : from, l = [...d.byDate.peek().values()].filter((j) => j.date >= from && j.date <= to && !d.isBlank(j)).sort((x, y) => x.date.localeCompare(y.date)).slice(-31); return { message: l.length ? l.map((j) => `**${fmtDate(j.date)}**${j.mood ? `　${d.MOODS.find((m) => m.id === j.mood)?.name}` : ''}\n${d.wordsOf(j) || '只有貼紙和照片'}`).join('\n\n') : `${from === to ? fmtRelDay(from) : '這幾天'}沒有寫手帳`, data: l.map((j) => ({ 日期: j.date, 心情: j.mood, 內容: d.wordsOf(j) })), open: '#/journal/' + from }; } }
];
