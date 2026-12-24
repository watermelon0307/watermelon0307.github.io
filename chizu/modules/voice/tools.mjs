// 語音的工具。要用麥克風的只把畫面打開，一定要人自己按。
import { store } from '../../core/store.mjs';
import { runTool } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { placeText } from '../../ai/context.mjs';
import { NO_NOTE, askNote, noteArg, whichNote } from '../notes/which.mjs';
import { langOf, nameOfLang, readLang } from '../translate/langs.mjs';
import { jump, lastRead, pause, read, reading, resume, setRate, skip, sleepIn, stop } from './reader.mjs';
import { clipCalled, clipsToRead, freshItems } from './articles.mjs';
import { sourceOf } from './source.mjs';
import { route } from '../../core/router.mjs';
import { QTY, num } from '../../nl/number.mjs';

export const run = {
  dictate_note: () => ({ message: '聽寫開好了，按黃色的麥克風就可以說。', open: '#/voice' }),
  async read_aloud({ text = '', noteId = '', url = '', daily = false, minutes, clipId = '', news = false }, ctx) {
    if (news) { const got = await pickArticle(ctx); if (got.message) return got; ({ clipId = '', url = '' } = got); }
    const r = await read(await (daily ? dailyBrief() : clipId ? clipText(clipId) : sourceOf({ text: text || (noteId || url ? '' : placeText()), noteId, url }))); if (minutes) sleepIn(minutes); return { message: `開始唸「${r.title}」${minutes ? `，${minutes} 分鐘後停` : ''}`, open: '#/voice/read' }; },
  live_captions({ from, to }) {
    const was = settings.peek('voice.captions', { from: 'en', to: 'zh-Hant' }), id = (v, old) => (v ? (langOf(v) ? v : readLang(v)) || old : old), pair = { from: id(from, was.from), to: id(to, was.to) }; if (pair.from === pair.to) pair.to = pair.from === 'zh-Hant' ? 'en' : 'zh-Hant';
    settings.set('voice.captions', pair); return { message: `即時字幕開好了：聽${nameOfLang(pair.from)}，看${nameOfLang(pair.to)}。按黃色的麥克風才會開始聽。`, open: '#/voice/captions' };
  },
  async adjust_reading({ speed, from_start = false, skip: n = 0, state }) {
    const now = reading.peek(), none = '現在沒有在唸';
    if (from_start) { if (now) { jump(0); return { message: `從頭唸「${now.title}」`, open: '#/voice/read' }; } const old = await lastRead(); if (!old) return { message: `${none}，也沒有唸到一半的。說「唸番茄鐘的做法給我聽」這樣就會開始。` }; await old.go(); jump(0); return { message: `從頭唸「${old.title}」`, open: '#/voice/read' }; }
    if (state === 'resume') { if (now) { resume(); return { message: `接著唸「${now.title}」`, open: '#/voice/read' }; } const old = await lastRead(); if (!old) return { message: `${none}，也沒有唸到一半的。` }; await old.go(); return { message: `接著唸「${old.title}」`, open: '#/voice/read' }; }
    if (state === 'pause') { if (!now) return { message: `${none}。` }; pause(); return { message: `先停在這裡。說「繼續唸」就接下去。`, open: '#/voice/read' }; }
    if (n) { if (!now) return { message: `${none}。` }; skip(n); return { message: n > 0 ? '跳到下一句了' : '退回上一句了', open: '#/voice/read' }; }
    const old = settings.peek('voice.rate', 1), want = speed === 'slower' ? old - 0.2 : speed === 'faster' ? old + 0.2 : +speed; if (!(want > 0)) throw new Error('要說慢一點、快一點，或 0.6 到 2 倍。');
    const rate = Math.round(Math.min(2, Math.max(0.6, want)) * 10) / 10, edge = rate === old ? (rate <= 0.6 ? '已經是最慢的了' : rate >= 2 ? '已經是最快的了' : '本來就是這個速度') : ''; if (!edge) setRate(rate);
    return { message: `${edge || (now ? `改成 ${rate} 倍` : `${none}。速度先改成 ${rate} 倍，下次就照這個唸`)}${edge ? `，現在是 ${rate} 倍` : ''}`, ...(!edge && { undo: () => setRate(old) }) };
  },
  stop_reading() { if (!reading.peek()) return { message: '現在沒有在唸。' }; const { title } = reading.peek(); stop(); return { message: `停了，剛剛在唸「${title}」` }; },
  async voice_command({ text = '' }, ctx) { if (!text.trim()) return { message: '按黃色的麥克風，說要做什麼。', open: '#/voice/command' }; const [{ plan }, { argsOf, plainOrder }] = await Promise.all([import('../../ai/rules.mjs'), import('./order.mjs')]), p = (await plan(plainOrder(text)))[0]; if (!p || p.tool.name === 'voice_command') throw new Error(`聽不懂「${text}」要做什麼。`); if (p.ask?.length) throw new Error(`還缺一個答案：${p.ask[0].text}`); return runTool(p.tool.name, argsOf(p), ctx); }
};
const clipText = (id) => { const c = store.peek(id); if (!c || c.deletedAt) throw new Error('找不到這篇剪藏。'); return clipsToRead.text(c); };
/** 「唸新聞」：這裡沒有新聞來源，照實說，再從存好的文章和追蹤的來源挑。連到網路的那幾篇寫清楚會連到哪裡，選了才連 */
async function pickArticle(ctx) {
  const mine = clipsToRead(), fresh = freshItems(), opts = [...mine.slice(0, 4).map((c) => ({ label: c.title, clipId: c.id })), ...fresh.slice(0, 3).map((x) => ({ label: `${x.title}（會連到 ${x.host}）`, url: x.url }))], none = '這裡沒有新聞來源。';
  if (!opts.length) return { message: `${none}看到想聽的文章，用剪藏存下來，或說「唸」再貼上網址，就能唸給你聽。`, open: '#/clipper' };
  const v = await ctx?.ask?.(`${none}可以唸你存的文章，要聽哪一篇？`, [...opts.map((o) => o.label), '不用']), hit = opts.find((o) => o.label === (v?.label ?? v)); return hit || { message: v == null ? `${none}存好可以唸的有：${opts.map((o) => `「${o.label}」`).join('、')}` : '好，先不唸。', open: v == null ? '#/clipper' : undefined };
}
/** 今日那一頁的每日簡報：重寫過就唸重寫的那一份 */
async function dailyBrief() { const { briefText, saved } = await import('../today/brief.mjs'); return { title: '今天的簡報', text: saved()?.text || briefText() }; }
const POLITE = /^(?:請|幫我|我要|我想|麻煩)+/, SAY = '(?:唸|念|朗讀)', DONE = /(?:給我|來)?(?:聽聽?看?|出來|一下|一遍|一次)$/, HEAR_DAILY = /^(?:把|將)?(?:(?:唸|念|朗讀|讀|播報|播|聽)(?:一下|一遍)?(?:我的)?(?:今天|今日|每日|早上|早晨|晨間)?的?(?:每日)?(?:簡報|早報)|(?:我的)?(?:今天|今日|每日|早上|早晨|晨間)?的?(?:每日)?(?:簡報|早報)(?:唸|念|朗讀|讀|播)(?:一下|一遍)?)(?:給我)?(?:聽聽?看?|出來|一下|一遍|一次)*$/, LATER = /^給(?!我)|\d+\s*(?:分鐘?|小時)$|[一二兩三四五六七八九十半]+\s*個?(?:分鐘|小時)$/, DAILY = /^(?:我的)?(?:今天|今日|每日|早上|早晨|晨間)?的?(?:每日)?(?:簡報|早報)(?:內容)?$/, STUDY = /^(?:書|大學|高中|國中|國小|小學|幼稚園|研究所|碩士|博士|經|佛|叨|頭)|系$|所$/;
const captionsIn = (t) => /即時.{0,4}字幕(?!檔)/.test(t) || /(?:打開|開啟|開|顯示)(?:一下)?(?:雙語)?字幕$|雙語字幕/.test(t) && !/影片|錄音|這[支段]|字幕(?:檔|組)|翻譯?字幕|字幕翻/.test(t);
// 「唸這則筆記，十分鐘後停」
const STOP_IN = new RegExp(`[，,、\\s]*(\\d+|${QTY})\\s*分鐘(?:之?後)?(?:就|再)?(?:自動)?(?:停(?:止|下來)?|關掉?)[。！!]?$`);
const NEWS = /^(?:一?[則篇]|今天|今日|最新|最近|早上|晚間|國際|科技|財經|的|我?(?:存|剪|收藏)(?:下來|好|起來)?的?|追蹤的?)*(?:新聞|頭條|剪藏|文章|來源|剪報)$/;
const SLOW = /慢/, RATE = new RegExp(`^(?:可以|能不能|再|稍微|把速度|速度|你)*(?:唸|念|讀|朗讀|說|講)?(?:得|的)?(?:再|太)?(慢|快)(?:一?點|一些|些|了)?(?:兒)?(?:唸|念)?$`), TIMES = new RegExp(`^(?:用|改成|改用|以)?\\s*(\\d(?:\\.\\d+)?|[一兩二半])\\s*倍速?(?:唸|念|朗讀)?$|^(?:唸|念|朗讀)(?:的)?(?:速度)?(?:改成|調成|用)?\\s*(\\d(?:\\.\\d+)?|[一兩二半])\\s*倍速?$`);
/** 說到「唸」才算，不然要正在唸：「太快了」「暫停」平常說的不是朗讀 */
function readingSaid(s) {
  const on = !!reading.peek(), says = /唸|念|朗讀/.test(s); if (!on && !says) return null; const r = RATE.exec(s); if (r) return { speed: (/太/.test(s) ? !SLOW.test(r[1]) : SLOW.test(r[1])) ? 'slower' : 'faster' };
  const x = TIMES.exec(s), n = x && num(x[1] || x[2]); if (n) return { speed: String(n) }; const W = '(?:唸|念|讀|朗讀)?';
  if (new RegExp(`^(?:從頭|重頭|重新|從最前面|從第一句)(?:再|開始|來)*${W}(?:一次|一遍|過|起)?$|^(?:再)?${says ? '(?:唸|念|朗讀)' : W}(?:從頭|回到最前面)(?:開始|再來)?$`).test(s)) return { from_start: true };
  if (new RegExp(`^(?:暫停|先停一下|停一下|等一下|先暫停)(?:一下)?${W}$`).test(s)) return { state: 'pause' }; if (new RegExp(`^(?:繼續|接著|接下去|恢復)(?:往下)?${W}(?:下去)?$`).test(s)) return { state: 'resume' };
  if (new RegExp(`^(?:跳過這一?句|${W}下一句|往後一句)$`).test(s)) return { skip: 1 }; if (new RegExp(`^(?:${W}(?:上|前)一句|(?:上|前)一句(?:再)?${W}(?:一次|一遍)?|往回一句|剛剛那句再${W}一次)$`).test(s)) return { skip: -1 }; return null;
}
export const match = {
  adjust_reading(t) { const a = readingSaid(t.trim().replace(POLITE, '').replace(/^芝芝|[。！!]$/g, '').replace(/(?:好嗎|可以嗎|好不好)[?？]?$/, '')); return a ? { args: a, score: 0.97 } : null; },
  dictate_note: (t) => (/^(?:開始)?(?:聽寫|語音輸入|語音筆記|用說的記(?:一則|下來)?|我?(?:要|想)?用說的(?:來)?(?:寫|記)?(?:一則|一篇)?(?:筆記|日記)?|口述(?:一則|一篇)?筆記)[。！]?$/.test(t.trim().replace(POLITE, '')) ? { args: {}, score: 0.95 } : null),
  live_captions(t) { if (!captionsIn(t.trim())) return null; const [, from, to] = /聽?(\S{2,4}?文|\S{2,4}?語)(?:翻(?:譯)?(?:成|為)?|轉成?|看|到|和|跟)(\S{2,5}?文|\S{2,5}?語)/.exec(t) || [], a = from && readLang(from), b = to && readLang(to); return { args: { ...(a && { from: a }), ...(b && { to: b }) }, score: 0.93 }; },
  async read_aloud(t, ctx) {
    const stop = STOP_IN.exec(t.trim()); if (stop?.index) { const r = await match.read_aloud(t.trim().slice(0, stop.index), ctx); return r && { ...r, args: { ...r.args, minutes: num(stop[1]) } }; }
    const s = t.trim().replace(POLITE, '').replace(/[。！!]$/, ''), m = new RegExp(`^(?:把|將)?(.*?)${SAY}(?:給我聽|出來|一下|一遍)?([：:，,\\s]*)([\\s\\S]*)$`).exec(s) ; if (HEAR_DAILY.test(s) && !/不要|別/.test(s)) return { args: /[今每早晨]/.test(s) || route.peek().id !== 'slides' ? { daily: true } : {}, score: 0.95 }; if (!m || /不要|別|停/.test(m[1])) return null;
    const [, before, colon, after] = m, what = (colon.trim() ? after : after.replace(DONE, '') || before).trim().replace(/[，,、]$/, ''), order = after ? !before : /^(?:把|將)/.test(s) || !before || /給我聽|出來$/.test(s); if (!order || ((STUDY.test(what) || LATER.test(what)) && !/給我聽|出來$|[「『]/.test(s))) return null;
    if (/^[「『][\s\S]+[」』]$/.test(what) && !(await whichNote(what, ctx)).id) return { args: { text: what.slice(1, -1) }, score: 0.92 }; const body = /[：:]/.test(colon) ? what : /^(?:這|那|下面|以下)(?:一?[段句些]|幾個|個)?(?:話|字|文字|句子)?\s*[：:]\s*([\s\S]+)$/.exec(what)?.[1]; if (body) return { args: { text: body }, score: 0.92 };
    if (DAILY.test(what)) return { args: { daily: true }, score: 0.95 }; const url = /https?:\/\/\S+/.exec(what)?.[0]; if (url) return { args: { url }, score: 0.93 };
    const w = await whichNote(what, ctx); if (w.id) return { args: { noteId: w.id }, score: 0.95 }; const clip = clipCalled(what); if (clip) return { args: { clipId: clip.id }, score: 0.95 }; if (NEWS.test(what)) return { args: { news: true }, score: 0.95 };
    if (w.here) return !/筆記|[這那]一?[則篇]/.test(what) && placeText().trim() ? { args: {}, score: 0.93 } : ((q) => (q ? { args: {}, score: 0.93, ask: [q] } : { args: { noteId: NO_NOTE }, score: 0.93 }))(askNote('noteId', w, '唸'));
    if (/筆記$/.test(what)) { const got = await noteArg(what, 'noteId', ctx, '唸'); return got && { ...got, score: 0.92 }; } return after && what.length > 5 ? { args: { text: what }, score: 0.82 } : null;
  },
  stop_reading(t) { const s = t.trim().replace(POLITE, ''); return /^(?:不要|別|停止?|先停)(?:再)?(?:唸|念|朗讀)了?[。！]?$/.test(s) || (reading.peek() && /^(?:安靜|停下來)[。！]?$/.test(s)) ? { args: {}, score: 0.97 } : null; }
};
