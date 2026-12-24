// 錄音筆給芝芝和流程用的工具。開始錄音一定要人自己按，工具只負責把畫面打開。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fold } from '../../text/index.mjs';
import { fmtRelDay, nowISO } from '../../core/time.mjs';
import { clock } from '../media/logic.mjs';
import { titleOf } from '../../core/registry.mjs';
import { foldText } from '../../core/find.mjs';
import { openMedia } from '../media/which.mjs';
import { recordings, toMap, toNote, when } from './data.mjs';
import { live } from './engine.mjs';

const pick = (id) => { const o = id ? store.peek(id) : recordings()[0]; if (!o || o.kind !== 'media') throw new Error(id ? '找不到這段錄音。' : '還沒有錄音。'); return o; };
export const run = {
  start_recording({ others }) { if (live.peek()) return { message: '已經在錄了。', open: '#/recorder' }; if (others !== undefined) settings.set('recorder.others', !!others); return { message: '錄音筆開好了。要由你自己按下黃色的鍵才會開始錄。', open: '#/recorder' }; },
  list_recordings({ query = '', limit = 10 }) { const q = fold(query), l = recordings().filter((o) => !q || fold([o.title, ...(o.marks || []).map((m) => m.text), ...(o.transcript || []).map((x) => x.text)].join(' ')).includes(q)).slice(0, limit); return { message: l.length ? `找到 ${l.length} 段：${l.slice(0, 5).map((o) => `${o.title}（${clock(o.duration)}，${fmtRelDay(when(o))}）`).join('、')}` : '沒有找到錄音。', data: l.map((o) => ({ id: o.id, title: o.title, seconds: o.duration, recordedAt: when(o), others: !!o.others, marks: (o.marks || []).length, hasText: !!o.transcript?.length })), ids: l.map((o) => o.id), open: '#/recorder' }; },
  async recording_to_note({ id, as = 'note' }) { const o = pick(id), map = as === 'mindmap', n = await (map ? toMap : toNote)(o); return { message: `「${o.title}」變成${map ? '心智圖' : '筆記'}了`, data: { id: n.id }, ids: [n.id], open: '#/notes/' + n.id }; }
};
const PLEASE = '^(?:請|幫我|我要|我想|可以)*(?:現在)?', FRESH = 30 * 60000;
/** 說的是哪一段：有名稱照名稱，再來是打開的、剛錄好的；都不是就問，不要隨便拿一段 */
function takeIn(t, last = []) {
  const all = recordings(), says = foldText(t), named = all.find((o) => titleOf(o).length > 1 && says.includes(foldText(titleOf(o)))), now = openMedia();
  const just = last.map((id) => store.peek(id)).find((o) => o?.from === 'recorder' && !o.deletedAt) || (/剛剛|剛才|最新|最近|上一段/.test(t) || (all[0] && Date.parse(nowISO()) - Date.parse(when(all[0])) < FRESH) ? all[0] : null);
  const hit = named || (now?.mediaType === 'audio' ? now : null) || just || (all.length === 1 ? all[0] : null); if (hit) return { args: { id: hit.id } };
  return { args: {}, ...(all.length && { ask: [{ field: 'id', text: '要用哪一段錄音？', options: all.slice(0, 5).map((o) => ({ value: o.id, label: `${o.title}（${clock(o.duration)}）` })) }] }) };
}
const INTO = /(?:錄音|音檔|[這那]一?段(?:聲音)?)(?!筆).{0,8}?(?:變|存|轉|做|整理|改|換)(?:成|為)\s*(?:一[張份則篇])?\s*(心智圖|心智導圖|筆記|會議記錄|會議紀錄)$/;
export const match = {
  start_recording: (t) => { const s = t.trim(); return new RegExp(`${PLEASE}(?:開始|啟動)?(?:錄音|錄下來|錄一段(?:話|聲音)?|錄一下)(?:吧|喔)?[。！]?$`).test(s) ? { args: /有(?:其他|別)人|會議|開會/.test(s) ? { others: true } : {}, score: 0.95 } : null; },
  list_recordings: (t) => { const m = /^(?:請|幫我)?(?:找|列出|看|查)(?:一下)?(.*?)的?錄音(?:有哪些|列表|清單)?[。？?]?$/.exec(t.trim()); return m ? { args: { query: m[1].replace(/^(?:最近|所有|全部|我)$/, '') }, score: 0.85 } : null; },
  recording_to_note(t, ctx) { const m = INTO.exec(t.trim().replace(/[。！]$/, '')); if (!m) return null; const got = takeIn(t, ctx?.last); return { ...got, args: { ...got.args, ...(/心智/.test(m[1]) && { as: 'mindmap' }) }, score: 0.94 }; }
};
