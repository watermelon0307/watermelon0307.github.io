// 語音的工具。要用麥克風的只把畫面打開，一定要人自己按。
import { store } from '../../core/store.mjs';
import { runTool } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { placeText } from '../../ai/context.mjs';
import { NO_NOTE, askNote, noteArg, whichNote } from '../notes/which.mjs';
import { langOf, nameOfLang, readLang } from '../translate/langs.mjs';
import { read, reading, sleepIn, stop } from './reader.mjs';
import { sourceOf } from './source.mjs';
import { route } from '../../core/router.mjs';
import { QTY, num } from '../../nl/number.mjs';

export const run = {
  dictate_note: () => ({ message: '聽寫開好了，按黃色的麥克風就可以說。', open: '#/voice' }),
  async read_aloud({ text = '', noteId = '', url = '', daily = false, minutes }) { const r = await read(await (daily ? dailyBrief() : sourceOf({ text: text || (noteId || url ? '' : placeText()), noteId, url }))); if (minutes) sleepIn(minutes); return { message: `開始唸「${r.title}」${minutes ? `，${minutes} 分鐘後停` : ''}`, open: '#/voice/read' }; },
  live_captions({ from, to }) {
    const was = settings.peek('voice.captions', { from: 'en', to: 'zh-Hant' }), id = (v, old) => (v ? (langOf(v) ? v : readLang(v)) || old : old), pair = { from: id(from, was.from), to: id(to, was.to) }; if (pair.from === pair.to) pair.to = pair.from === 'zh-Hant' ? 'en' : 'zh-Hant';
    settings.set('voice.captions', pair); return { message: `即時字幕開好了：聽${nameOfLang(pair.from)}，看${nameOfLang(pair.to)}。按黃色的麥克風才會開始聽。`, open: '#/voice/captions' };
  },
  stop_reading() { if (!reading.peek()) return { message: '現在沒有在唸。' }; const { title } = reading.peek(); stop(); return { message: `停了，剛剛在唸「${title}」` }; },
  async voice_command({ text = '' }, ctx) { if (!text.trim()) return { message: '按黃色的麥克風，說要做什麼。', open: '#/voice/command' }; const [{ plan }, { argsOf, plainOrder }] = await Promise.all([import('../../ai/rules.mjs'), import('./order.mjs')]), p = (await plan(plainOrder(text)))[0]; if (!p || p.tool.name === 'voice_command') throw new Error(`聽不懂「${text}」要做什麼。`); if (p.ask?.length) throw new Error(`還缺一個答案：${p.ask[0].text}`); return runTool(p.tool.name, argsOf(p), ctx); }
};
/** 今日那一頁的每日簡報：重寫過就唸重寫的那一份 */
async function dailyBrief() { const { briefText, saved } = await import('../today/brief.mjs'); return { title: '今天的簡報', text: saved()?.text || briefText() }; }
const POLITE = /^(?:請|幫我|我要|我想|麻煩)+/, SAY = '(?:唸|念|朗讀)', DONE = /(?:給我|來)?(?:聽聽?看?|出來|一下|一遍|一次)$/, HEAR_DAILY = /^(?:把|將)?(?:(?:唸|念|朗讀|讀|播報|播|聽)(?:一下|一遍)?(?:我的)?(?:今天|今日|每日|早上|早晨|晨間)?的?(?:每日)?(?:簡報|早報)|(?:我的)?(?:今天|今日|每日|早上|早晨|晨間)?的?(?:每日)?(?:簡報|早報)(?:唸|念|朗讀|讀|播)(?:一下|一遍)?)(?:給我)?(?:聽聽?看?|出來|一下|一遍|一次)*$/, LATER = /^給(?!我)|\d+\s*(?:分鐘?|小時)$|[一二兩三四五六七八九十半]+\s*個?(?:分鐘|小時)$/, DAILY = /^(?:我的)?(?:今天|今日|每日|早上|早晨|晨間)?的?(?:每日)?(?:簡報|早報)(?:內容)?$/, STUDY = /^(?:書|大學|高中|國中|國小|小學|幼稚園|研究所|碩士|博士|經|佛|叨|頭)|系$|所$/;
const captionsIn = (t) => /即時.{0,4}字幕(?!檔)/.test(t) || /(?:打開|開啟|開|顯示)(?:一下)?(?:雙語)?字幕$|雙語字幕/.test(t) && !/影片|錄音|這[支段]|字幕(?:檔|組)|翻譯?字幕|字幕翻/.test(t);
// 「唸這則筆記，十分鐘後停」
const STOP_IN = new RegExp(`[，,、\\s]*(\\d+|${QTY})\\s*分鐘(?:之?後)?(?:就|再)?(?:自動)?(?:停(?:止|下來)?|關掉?)[。！!]?$`);
export const match = {
  dictate_note: (t) => (/^(?:開始)?(?:聽寫|語音輸入|語音筆記|用說的記(?:一則|下來)?|我?(?:要|想)?用說的(?:來)?(?:寫|記)?(?:一則|一篇)?(?:筆記|日記)?|口述(?:一則|一篇)?筆記)[。！]?$/.test(t.trim().replace(POLITE, '')) ? { args: {}, score: 0.95 } : null),
  live_captions(t) { if (!captionsIn(t.trim())) return null; const [, from, to] = /聽?(\S{2,4}?文|\S{2,4}?語)(?:翻(?:譯)?(?:成|為)?|轉成?|看|到|和|跟)(\S{2,5}?文|\S{2,5}?語)/.exec(t) || [], a = from && readLang(from), b = to && readLang(to); return { args: { ...(a && { from: a }), ...(b && { to: b }) }, score: 0.93 }; },
  async read_aloud(t, ctx) {
    const stop = STOP_IN.exec(t.trim()); if (stop?.index) { const r = await match.read_aloud(t.trim().slice(0, stop.index), ctx); return r && { ...r, args: { ...r.args, minutes: num(stop[1]) } }; }
    const s = t.trim().replace(POLITE, '').replace(/[。！!]$/, ''), m = new RegExp(`^(?:把|將)?(.*?)${SAY}(?:給我聽|出來|一下|一遍)?([：:，,\\s]*)([\\s\\S]*)$`).exec(s) ; if (HEAR_DAILY.test(s) && !/不要|別/.test(s)) return { args: /[今每早晨]/.test(s) || route.peek().id !== 'slides' ? { daily: true } : {}, score: 0.95 }; if (!m || /不要|別|停/.test(m[1])) return null;
    const [, before, colon, after] = m, what = (colon.trim() ? after : after.replace(DONE, '') || before).trim().replace(/[，,、]$/, ''), order = after ? !before : /^(?:把|將)/.test(s) || !before || /給我聽|出來$/.test(s); if (!order || ((STUDY.test(what) || LATER.test(what)) && !/給我聽|出來$|[「『]/.test(s))) return null;
    if (/^[「『][\s\S]+[」』]$/.test(what) && !(await whichNote(what, ctx)).id) return { args: { text: what.slice(1, -1) }, score: 0.92 }; const body = /[：:]/.test(colon) ? what : /^(?:這|那|下面|以下)(?:一?[段句些]|幾個|個)?(?:話|字|文字|句子)?\s*[：:]\s*([\s\S]+)$/.exec(what)?.[1]; if (body) return { args: { text: body }, score: 0.92 };
    if (DAILY.test(what)) return { args: { daily: true }, score: 0.95 }; const url = /https?:\/\/\S+/.exec(what)?.[0]; if (url) return { args: { url }, score: 0.93 };
    const w = await whichNote(what, ctx); if (w.id) return { args: { noteId: w.id }, score: 0.95 };
    if (w.here) return !/筆記|[這那]一?[則篇]/.test(what) && placeText().trim() ? { args: {}, score: 0.93 } : ((q) => (q ? { args: {}, score: 0.93, ask: [q] } : { args: { noteId: NO_NOTE }, score: 0.93 }))(askNote('noteId', w, '唸'));
    if (/筆記$/.test(what)) { const got = await noteArg(what, 'noteId', ctx, '唸'); return got && { ...got, score: 0.92 }; } return after && what.length > 5 ? { args: { text: what }, score: 0.82 } : null;
  },
  stop_reading(t) { const s = t.trim().replace(POLITE, ''); return /^(?:不要|別|停止?|先停)(?:再)?(?:唸|念|朗讀)了?[。！]?$/.test(s) || (reading.peek() && /^(?:安靜|停下來)[。！]?$/.test(s)) ? { args: {}, score: 0.97 } : null; }
};
