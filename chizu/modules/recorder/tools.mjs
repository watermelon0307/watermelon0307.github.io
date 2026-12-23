// 錄音筆給芝芝和流程用的工具。開始錄音一定要人自己按，工具只負責把畫面打開。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fold } from '../../text/index.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { clock } from '../media/logic.mjs';
import { recordings, toNote, when } from './data.mjs';
import { live } from './engine.mjs';

const pick = (id) => { const o = id ? store.peek(id) : recordings()[0]; if (!o || o.kind !== 'media') throw new Error(id ? '找不到這段錄音。' : '還沒有錄音。'); return o; };
export const run = {
  start_recording({ others }) { if (live.peek()) return { message: '已經在錄了。', open: '#/recorder' }; if (others !== undefined) settings.set('recorder.others', !!others); return { message: '錄音筆開好了。要由你自己按下黃色的鍵才會開始錄。', open: '#/recorder' }; },
  list_recordings({ query = '', limit = 10 }) { const q = fold(query), l = recordings().filter((o) => !q || fold([o.title, ...(o.marks || []).map((m) => m.text), ...(o.transcript || []).map((x) => x.text)].join(' ')).includes(q)).slice(0, limit); return { message: l.length ? `找到 ${l.length} 段：${l.slice(0, 5).map((o) => `${o.title}（${clock(o.duration)}，${fmtRelDay(when(o))}）`).join('、')}` : '沒有找到錄音。', data: l.map((o) => ({ id: o.id, title: o.title, seconds: o.duration, recordedAt: when(o), others: !!o.others, marks: (o.marks || []).length, hasText: !!o.transcript?.length })), ids: l.map((o) => o.id), open: '#/recorder' }; },
  async recording_to_note({ id }) { const o = pick(id), n = await toNote(o); return { message: `「${o.title}」變成筆記了`, data: { id: n.id }, ids: [n.id], open: '#/notes/' + n.id }; }
};
const PLEASE = '^(?:請|幫我|我要|我想|可以)*(?:現在)?';
export const match = {
  start_recording: (t) => { const s = t.trim(); return new RegExp(`${PLEASE}(?:開始|啟動)?(?:錄音|錄下來|錄一段(?:話|聲音)?|錄一下)(?:吧|喔)?[。！]?$`).test(s) ? { args: /有(?:其他|別)人|會議|開會/.test(s) ? { others: true } : {}, score: 0.95 } : null; },
  list_recordings: (t) => { const m = /^(?:請|幫我)?(?:找|列出|看|查)(?:一下)?(.*?)的?錄音(?:有哪些|列表|清單)?[。？?]?$/.exec(t.trim()); return m ? { args: { query: m[1].replace(/^(?:最近|所有|全部|我)$/, '') }, score: 0.85 } : null; },
  recording_to_note: (t) => (/(?:剛剛|剛才|最新|最近|上一段)(?:的|那段)?錄音(?:變成|存成|轉成|做成|整理成)筆記/.test(t) ? { args: {}, score: 0.93 } : null)
};
