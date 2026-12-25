// 每日簡報：照實從資料寫兩句話，不靠 AI 也能用；想要別的口吻可以請芝芝重寫。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, addDays, timeOf, nowISO, fmtDuration, hm, mins } from '../../core/time.mjs';
import { occurrencesOn, openTasks, tasksOn, gapsOn, minutesOn } from '../../core/agenda.mjs';
import { toast } from '../../core/ui/overlay.mjs';

const part = (t) => { const h = +t.slice(0, 2); return h < 12 ? '上午' : h < 18 ? '下午' : '晚上'; };
const say = (t) => { const [h, m] = t.split(':').map(Number); return `${part(t)} ${h > 12 ? h - 12 : h} 點${m ? (m === 30 ? '半' : ` ${m} 分`) : ''}`; };
export function counts(date = today()) {
  const occ = occurrencesOn(date);
  return { tasks: openTasks(date).length, events: occ.filter((o) => o.event.status !== 'done').length, notes: store.all('note', { archived: false }).length, inbox: store.where('inbox', (o) => o.state === 'new', { archived: false }).length, focus: minutesOn(date), late: tasksOn(date).late.length, done: tasksOn(date).done.length, occ };
}
// 首頁輸入卡裡的那一兩句：有幾件事、下一件是什麼。沒有安排就回空字串
export function briefLine(date = today()) {
  const c = counts(date), h = new Date().getHours(), late = h >= 21, d = late ? addDays(date, 1) : date, n = late ? { tasks: openTasks(d).length, occ: occurrencesOn(d) } : c, ev = late ? n.occ.length : c.events, a = [n.tasks && `${n.tasks} 項待辦`, ev && `${ev} 個日程`].filter(Boolean).join('、');
  const next = n.occ.find((o) => !o.allDay && o.event.status === 'scheduled' && (late || Date.parse(o.startAt) > Date.now())), out = [];
  if (late) out.push(c.done ? `今天完成了 ${c.done} 件事。` : '', a ? `明天有 ${a}。` : ''); else out.push(a ? `今天有 ${a}。` : c.done ? `今天的 ${c.done} 件事都做完了。` : '');
  if (next && a) out.push(`${late ? '第一個' : '接下來'}是 ${timeOf(next.startAt)}「${next.event.title}」。`); if (!late && c.late) out.push(`有 ${c.late} 項過了期限。`); return out.filter(Boolean).slice(0, 2).join('');
}
// 白天說今天有什麼、下一件是什麼；晚上說做了什麼、明天有什麼
export function briefText(date = today()) {
  const c = counts(date), now = nowISO(), h = new Date().getHours(), out = [];
  if (h >= 21) {
    const tm = addDays(date, 1), t = openTasks(tm).length, e = occurrencesOn(tm);
    out.push(c.done ? `今天完成了 ${c.done} 件事${c.focus ? `，專注了 ${fmtDuration(c.focus)}` : ''}。` : c.focus ? `今天專注了 ${fmtDuration(c.focus)}。` : '今天到這裡就可以了。');
    const first = e.find((o) => !o.allDay); out.push(t || e.length ? `明天有 ${[t && `${t} 項待辦`, e.length && `${e.length} 個日程`].filter(Boolean).join('、')}${first ? `，第一個是${say(timeOf(first.startAt))}的「${first.event.title}」` : ''}。` : '明天還沒有安排。');
    if (c.tasks) out.push('沒做完的明天再看，也可以直接改到別天。');
    return out.join('');
  }
  const a = [c.tasks && `${c.tasks} 項待辦`, c.events && `${c.events} 個日程`].filter(Boolean), tail = c.inbox ? (a.length ? '和一些尚未整理的靈感' : '一些尚未整理的靈感') : '';
  out.push(a.length || tail ? `今天有 ${a.join('、')}${tail}。` : '今天還沒有安排。');
  const next = c.occ.find((o) => !o.allDay && Date.parse(o.startAt) > Date.parse(now) && o.event.status === 'scheduled');
  if (next) out.push(`接下來是${say(timeOf(next.startAt))}的「${next.event.title}」。`);
  const from = Math.max(mins(hm()), 540), gap = gapsOn(date, { min: 60 }).map((g) => ({ s: Math.max(mins(timeOf(g.startAt)), from), e: mins(timeOf(g.endAt)) || 1440 })).filter((g) => g.e - g.s >= 60).sort((x, y) => y.e - y.s - (x.e - x.s))[0];
  if (c.late) out.push(`有 ${c.late} 項過了期限，看看要不要改天做。`);
  else if (gap && a.length) out.push('也可以為自己預留一些自由時間。');
  return out.join('');
}
export async function readAloud() { const { speak, canSpeak } = await import('../../core/speech.mjs'); if (!canSpeak()) return toast('這個瀏覽器沒有朗讀功能', { tone: 'warn' }); speak(saved()?.text || briefText(), { id: 'brief' }); }
// 芝芝重寫的那一份只留當天
export const saved = () => { const s = settings.get('today.brief', null); return s?.date === today() ? s : null; };
export async function rewrite() {
  const { complete } = await import('../../ai/agent.mjs'), date = today(), c = counts(date);
  const facts = [`日期：${date}，現在 ${hm()}`, `今天的待辦：${openTasks(date).slice(0, 12).map((t) => t.title + (t.dueTime ? `（${t.dueTime}）` : '')).join('、') || '沒有'}`, `今天的日程：${c.occ.map((o) => (o.allDay ? '整天' : timeOf(o.startAt)) + ' ' + o.event.title).join('、') || '沒有'}`, `還沒整理的靈感：${c.inbox} 則`, `今天已完成：${c.done} 件`].join('\n');
  const text = (await complete({ area: 'plan', system: '你是芝芝，說話自然、簡短、不誇張、不催促。只根據給你的資料寫，不要自己加事情。', prompt: `用兩到三句話告訴使用者今天的樣子，指出一件最值得先做的，並留一點自由時間給他。不要用條列、不要問候語、不要表情符號。\n\n${facts}`, maxTokens: 300, use: 'write' })).trim();
  if (text) settings.set('today.brief', { date, text }); return text;
}
