// 一件共同記憶的資料，和它現在算不算數。
//   title 標題 · body 經過
//   data.date '2026-08-12'、'2026-08'、'2026' 或沒有 · data.rough 大概的說法（夏天）· data.place 在哪裡 · data.mood 一個詞
//   data.photos [{ id, w, h }] · data.who 當時在場、要點頭的人（伺服器會補上）
//   data.two { of, by, body }：兩個人記得的不一樣、兩種都留著。of＝body 是誰寫的，by＝另一種是誰寫的
// 標記 agree＝點頭。內容改過，伺服器會把之前的點頭清掉，從改的人重新算起。
import { time } from '../../social/kit.mjs';
import { marks } from '../store.mjs';

const ABOUT = { 年初: 1, 春天: 4, 夏天: 7, 秋天: 10, 冬天: 12, 年底: 12 };
export const SEASONS = Object.keys(ABOUT);
export const MOODS = ['好笑', '安靜', '感動', '手忙腳亂', '有點冷', '捨不得', '勇敢', '很飽'];
export const parts = (d) => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(d?.date || ''); return m ? { y: +m[1], m: +(m[2] || 0), d: +(m[3] || 0) } : { y: 0, m: 0, d: 0 }; };
export const month = (x) => parts(x.data).m || ABOUT[x.data.rough] || 0;
/** 排先後用。沒有年份的是 0，排最後 */
export const rank = (x) => { const p = parts(x.data); return p.y * 1e4 + month(x) * 100 + p.d; };
/** 2026 年 8 月 12 日、2026 年夏天、夏天。short＝不寫年份（已經在那一年底下） */
export function when(d, short) {
  const p = parts(d), y = p.y && !short ? p.y + ' 年' : '', rest = p.m ? p.m + ' 月' + (p.d ? ' ' + p.d + ' 日' : '') : d?.rough || '';
  return y && rest ? y + (p.m ? ' ' : '') + rest : y || rest;
}
export const dayOf = (d) => { const p = parts(d); return p.d ? String(p.m).padStart(2, '0') + '-' + String(p.d).padStart(2, '0') : ''; };
export const week = (d) => { const p = parts(d); return p.d ? time.weekday(new Date(p.y, p.m - 1, p.d)) : ''; };

export class Wall {
  constructor(app) { this.app = app; this.s = app.store; }
  /** 要點頭的人：當時在場、現在也還在這個聊天室裡的 */
  need(x) { const here = this.app.room.people.map((p) => p.id), who = Array.isArray(x.data.who) && x.data.who.length ? x.data.who : here; return who.filter((id) => here.includes(id)); }
  yes(x) { const ids = new Set(marks(x, 'agree').map((m) => m.p)); if (x.fresh) ids.add(x.author); return ids; }
  /** mine＝等我點頭 · wait＝等別人 · kept＝掛上去了 */
  state(x) { const y = this.yes(x), n = this.need(x); return n.every((id) => y.has(id)) ? 'kept' : n.includes(this.app.me) && !y.has(this.app.me) ? 'mine' : 'wait'; }
  missing(x) { const y = this.yes(x); return this.need(x).filter((id) => !y.has(id)); }
  /** 最後一個人點頭的那天 */
  keptAt(x) { return Math.max(x.made, ...marks(x, 'agree').map((m) => m.at)); }
  mayEdit(x) { return !Array.isArray(x.data.who) || !x.data.who.length || x.data.who.includes(this.app.me) || this.app.lead; }
  mayDrop(x) { return x.author === this.app.me || this.app.lead; }
  all() { return this.s.list('memory'); }
  kept() { return this.all().filter((x) => this.state(x) === 'kept').sort((a, b) => rank(b) - rank(a) || b.made - a.made); }
  asks() { return this.all().filter((x) => this.state(x) !== 'kept').sort((a, b) => (this.state(a) === 'mine' ? 0 : 1) - (this.state(b) === 'mine' ? 0 : 1) || b.changed - a.changed); }
}
