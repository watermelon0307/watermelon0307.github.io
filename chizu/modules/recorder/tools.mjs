// 錄音筆給芝芝和流程用的工具。開始錄音一定要人自己按，工具只負責把畫面打開。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fold } from '../../text/index.mjs';
import { dateOf, fmtDate, fmtRelDay, nowISO } from '../../core/time.mjs';
import { parseQuery, parseWhen } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { QTY, num } from '../../nl/number.mjs';
import { clock } from '../media/logic.mjs';
import { titleOf } from '../../core/registry.mjs';
import { foldText } from '../../core/find.mjs';
import { openMedia } from '../media/which.mjs';
import { recordings, toMap, toNote, when } from './data.mjs';
import { live } from './engine.mjs';

const pick = (id) => { const o = id ? store.peek(id) : recordings()[0]; if (!o || o.kind !== 'media') throw new Error(id ? '找不到這段錄音。' : '還沒有錄音。'); return o; };
export const run = {
  start_recording({ others }) { if (live.peek()) return { message: '已經在錄了。', open: '#/recorder' }; if (others !== undefined) settings.set('recorder.others', !!others); return { message: '錄音筆開好了。要由你自己按下黃色的鍵才會開始錄。', open: '#/recorder' }; },
  list_recordings({ query = '', from, to, limit = 10 }) { const q = fold(query), days = (o) => { const d = dateOf(when(o)); return (!from || d >= from) && (!to || d <= to); }, l = recordings().filter((o) => days(o) && (!q || fold([o.title, ...(o.marks || []).map((m) => m.text), ...(o.transcript || []).map((x) => x.text)].join(' ')).includes(q))).slice(0, limit); return { message: l.length ? `找到 ${l.length} 段：${l.slice(0, 5).map((o) => `${o.title}（${clock(o.duration)}，${fmtRelDay(when(o))}）`).join('、')}` : from || to ? `${from === to ? fmtDate(from) : '那段時間'}沒有錄音。` : '沒有找到錄音。', data: l.map((o) => ({ id: o.id, title: o.title, seconds: o.duration, recordedAt: when(o), others: !!o.others, marks: (o.marks || []).length, hasText: !!o.transcript?.length })), ids: l.map((o) => o.id), open: '#/recorder' }; },
  async recording_to_note({ id, as = 'note' }) { const o = pick(id), map = as === 'mindmap', n = await (map ? toMap : toNote)(o); return { message: `「${o.title}」變成${map ? '心智圖' : '筆記'}了`, data: { id: n.id }, ids: [n.id], open: '#/notes/' + n.id }; },
  async join_recordings({ ids, title }, ctx) { const l = inOrder(ids), n = await (await import('./edit.mjs')).join(l, { title: title?.trim() || `${l[0].title}（合併）`, signal: ctx?.signal }); return { message: `接成一段了：「${n.title}」，${clock(n.duration)}。原本的 ${l.length} 段還在。`, data: { id: n.id, title: n.title }, ids: [n.id], open: '#/recorder/' + n.id }; }
};
/** 要接起來的那幾段，照錄的先後排 */
function inOrder(ids = []) { const l = [...new Set(ids)].map(pick).sort((a, b) => when(a).localeCompare(when(b))); if (l.length < 2) throw new Error('要兩段以上的錄音才接得起來。'); return l; }
export const preview = {
  join_recordings({ ids }) { let l; try { l = inOrder(ids); } catch (e) { return e.message; } return `照錄的先後接成一段新的，原本的不動：\n${l.map((o, i) => `${i + 1}. ${o.title}（${clock(o.duration)}）`).join('\n')}`; }
};
const PLEASE = '^(?:請|幫我|我要|我想|可以)*(?:現在)?', FRESH = 30 * 60000;
/** 說的是哪一段：有名稱照名稱，再來是打開的、剛錄好的；都不是就問，不要隨便拿一段 */
function takeIn(t, last = []) {
  const all = recordings(), says = foldText(t), named = all.find((o) => titleOf(o).length > 1 && says.includes(foldText(titleOf(o)))), now = openMedia();
  const just = last.map((id) => store.peek(id)).find((o) => o?.from === 'recorder' && !o.deletedAt) || (/剛剛|剛才|最新|最近|上一段/.test(t) || (all[0] && Date.parse(nowISO()) - Date.parse(when(all[0])) < FRESH) ? all[0] : null);
  const hit = named || (now?.mediaType === 'audio' ? now : null) || just || (all.length === 1 ? all[0] : null); if (hit) return { args: { id: hit.id } };
  return { args: {}, ...(all.length && { ask: [{ field: 'id', text: '要用哪一段錄音？', options: all.slice(0, 5).map((o) => ({ value: o.id, label: `${o.title}（${clock(o.duration)}）` })) }] }) };
}
const INTO = /^(?:請|麻煩|幫我|我想|我要)*(?:把|將|用|拿)?(.{0,40}?)(?:變|存|轉|做|整理|改|換)(?:成|為)\s*(?:一[張份則篇])?\s*(心智圖|心智導圖|筆記|會議記錄|會議紀錄)$/, TAKE = /(?:錄音|音檔|[這那]一?段(?:聲音)?|(?:剛剛?|剛才)錄(?:好|完|下來)?的?(?:那[一]?段|東西|聲音|內容)?)$/;
/** 沒說「錄音」兩個字，但名稱就是某一段錄音：「把想到的旋律變成心智圖」 */
const isTake = (raw) => TAKE.test(raw) || recordings().some((o) => foldText(titleOf(o)) === foldText(raw.replace(/^[「『]|[」』]$/g, '')));
const SPAN = '(?:今天|今日|昨天|昨晚|前天|這週|本週|這星期|上週|上星期|這個月|本月|上個月|上月|去年|今年)', LIST = new RegExp(`^(?:請|幫我|我想|我要)*(?:找|列出|看看?|查|聽)?(?:一下)?(?:我)?(${SPAN}|最近)?(?:早上|上午|中午|下午|晚上)?(?:錄)?的?(.*?)的?錄音(?:有哪些|列表|清單)?[。？?]?$`);
/** 「上週」→ 那幾天 */
function spanIn(t) { const c = nlContext(), r = parseQuery(`${t}的日程`, c)?.range, d = r?.from ? null : parseWhen(t, c)?.date; return r?.from ? { from: r.from, to: r.to || r.from } : d ? { from: d, to: d } : {}; }
const JOIN = new RegExp(`^(?:請|幫我)*(?:把|將)?(.{0,60}?)(?:接起來|接在一起|接成|合併|合成|併成|併在一起)(?:成|為)?(?:一?段)?$|^(?:請|幫我)*合併(.{0,60}?錄音)$`);
export const match = {
  start_recording: (t) => { const s = t.trim(); return new RegExp(`${PLEASE}(?:開始|啟動)?(?:錄音|錄下來|錄一段(?:話|聲音)?|錄一下)(?:吧|喔)?[。！]?$`).test(s) ? { args: /有(?:其他|別)人|會議|開會/.test(s) ? { others: true } : {}, score: 0.95 } : null; },
  list_recordings: (t) => { const s = t.trim(), m = LIST.exec(s); if (!m || (!m[1] && !/^(?:請|幫我|我想|我要)*(?:找|列出|看|查|聽)/.test(s)) || /刪|剪|轉|變/.test(m[2])) return null; const query = m[2].replace(/^(?:所有|全部|我|一下|的)$/, ''); return { args: { ...(query && { query }), ...(m[1] && m[1] !== '最近' && spanIn(m[1])) }, score: 0.88 }; },
  recording_to_note(t, ctx) { const m = INTO.exec(t.trim().replace(/[。！]$/, '')); if (!m || !isTake(m[1].trim())) return null; const got = takeIn(t, ctx?.last); return { ...got, args: { ...got.args, ...(/心智/.test(m[2]) && { as: 'mindmap' }) }, score: 0.94 }; },
  join_recordings(t) {
    const s = t.trim().replace(/[。！]$/, ''), m = JOIN.exec(s), raw = m && (m[1] || m[2] || ''); if (!raw || /影片|筆記|檔案|PDF|照片/i.test(raw)) return null; const all = recordings(), says = foldText(raw), named = all.filter((o) => titleOf(o).length > 1 && says.includes(foldText(titleOf(o)))); if (named.length > 1) return { args: { ids: named.map((o) => o.id) }, score: 0.94 };
    if (!/錄音|音檔|[這那]?(?:兩|2|幾|三|3)段(?:聲音)?$/.test(raw)) return null; const n = new RegExp(`(${QTY})\\s*[段個]`).exec(raw); return { args: { ids: all.slice(0, n ? num(n[1]) : 2).map((o) => o.id) }, score: 0.93 };
  }
};
