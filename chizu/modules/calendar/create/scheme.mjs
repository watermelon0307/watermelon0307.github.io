// 還沒存之前，把要排成什麼樣子說清楚：什麼時候、多久，接下來哪幾次會撞到、會改到哪裡。
// 快速記錄的卡片、存之前的確認、存完的那句話都用這一份，看到的和存下去的才會一樣。
import { fmtDuration } from '../../../core/time.mjs';
import { clashOf, settle } from '../plan/check.mjs';
import { sayRange } from '../plan/range.mjs';
import { asksOf, lengthOf } from './draft.mjs';
import { whenOf } from './many.mjs';
import { md, sayDay, sayRule, saySpan, localDay, localTime } from './words.mjs';

const TROUBLE = { find_free: '撞到就找空檔', skip: '撞到就跳過那次', keep: '撞到也照排' };
const names = (hits) => [...new Set(hits.map((h) => `「${h.title}」`))].slice(0, 2).join('、');
const dayOnly = (d) => sayDay(d, { plain: true }).split(' ')[0];
// 重複的：「每週三 14:00 – 15:00，12/30 開始」；還不知道幾點的先說多久
function when(f) {
  if (!f.recurrence) return f.date && (f.allDay || f.start) ? whenOf(f) : [f.date && sayDay(f.date), !f.allDay && `${fmtDuration(f.length || lengthOf(f) || 60)}`].filter(Boolean).join('，');
  const time = f.allDay ? '整天' : f.start ? `${f.start} – ${f.end}` : '', long = !time && f.length ? `每次 ${fmtDuration(f.length)}` : '';
  return [[sayRule(f), time].filter(Boolean).join(' '), long, f.start && f.date && `${dayOnly(f.date)} 開始`].filter(Boolean).join('，');
}
/** → { when, rules, total, moves:[{ date, was, now, why }] }　now 是空的表示那一次沒有另外找到時間 */
export function schemeOf(f) {
  const { hits, checked } = clashOf(f), plan = hits.length ? settle(f) : { moved: [] }, dates = [...new Set(hits.map((h) => h.date))], was = `${f.start} – ${f.end}`;
  const spot = (d) => { const to = plan.moved.find((m) => m.date === d)?.to; return to ? (to.date === d ? saySpan(to.startAt, to.endAt) : `${sayDay(to.date)} ${saySpan(to.startAt, to.endAt)}`) : f.conflict === 'skip' ? '這次跳過' : f.conflict === 'keep' ? '照排' : ''; };
  const moves = dates.map((date) => ({ date, was, now: spot(date), why: `撞到${names(hits.filter((h) => h.date === date))}${f.conflict === 'find_free' && !spot(date) ? '，前後幾天都沒有空檔，先照原本的時間' : ''}` }));
  return { when: when(f), rules: [f.constraints && sayRange(f.constraints), !hits.length && TROUBLE[f.conflict]].filter(Boolean), total: checked, moves };
}
const count = (s) => (s.total < 2 ? '' : s.moves.length ? `接下來 ${s.total} 次裡有 ${s.moves.length} 次撞到` : `接下來 ${s.total} 次都沒有撞到`);
/** 工具的預覽。card：名稱已經寫在卡片上、要問的就在下面，不用再說一次 */
export function schemeText(forms, { card = false } = {}) {
  const l = forms.map((f) => ({ f, s: schemeOf(f), ask: asksOf(f)[0] })), one = l.length === 1;
  // 第一行是要排成什麼樣子，第二行是看過日曆之後的結果
  const line = ({ f, s }) => [`${card && one ? '' : `${card ? '' : '會新增'}「${f.title}」${one ? '，' : '　'}`}${s.when}`, ...s.rules].join('，');
  const text = l.map((x) => [line(x), one && count(x.s), !card && x.ask && `還要問：${x.ask.text}`].filter(Boolean).join('\n')).join('\n');
  return { text, changes: l.flatMap(({ f, s }) => s.moves.map((m) => ({ title: one ? sayDay(m.date) : `${f.title}　${sayDay(m.date)}`, before: m.was, after: m.now, note: m.why }))) };
}
/** 存好之後：「12/30 改到 16:00」。只有那幾次另外找了時間才有字 */
export function sayMoved(ev) {
  const l = Object.entries(ev.overrides || {}).filter(([, o]) => o?.startAt); if (!l.length) return '';
  const one = ([d, o]) => { const to = localDay(o.startAt); return `${md(d)} 改到 ${to === d ? '' : md(to) + ' '}${localTime(o.startAt)}`; };
  return `有 ${l.length} 次撞到，另外找了空檔：${l.slice(0, 3).map(one).join('、')}${l.length > 3 ? ' …' : ''}`;
}
