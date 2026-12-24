// 房間裡會動的東西，內容從同一個聊天室的其他小程式讀來。只讀，不改；別的小程式還沒用過就是 null。
import { MiniStore, marks } from '../store.mjs';
import { time } from '../../social/kit.mjs';
import { hueOf } from './live.mjs';

const md = (t) => { const d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; };
const inDays = (t) => { const n = Math.round((time.fromKey(time.dayKey(t)) - time.fromKey(time.dayKey())) / 864e5); return n <= 0 ? '今天' : n === 1 ? '明天' : '還有 ' + n + ' 天'; };
/** 毛色跟寵物小程式裡的一樣，窩裡睡著的才會是同一隻 */
const COAT = { tabby: '#A68862', ginger: '#D49C64', tuxedo: '#4A4543', calico: '#E7C9A0', blue: '#8A909B', white: '#F3EFE7', siamese: '#E6D8C2', shiba: '#C68C57', corgi: '#C99661', formosan: '#4C4542', golden: '#D3A268', wild: '#A5896A', dutch: '#565050', lop: '#B9A591', striped: '#8F8880', pudding: '#E6C48F', silver: '#EDE8E0', budgie: '#7DAE4E', sky: '#7FB4D8', java: '#8B93A3', cockatiel: '#8E9094', canary: '#F0CF5E', hermann: '#C9A152', redfoot: '#5E4634', sulcata: '#C2A06C' };
/** app 小程式、open 點開的說法、read 讀出畫面要的（要小、可以比對）、say 一句話 */
export const LIVE = {
  music: { app: 'music', open: '去一起聽', read(s) { const d = s.list('deck')[0], t = d && (s.get(d.data.track) || s.list('track', { state: 'played' }).at(-1)); return t ? { t: t.title, a: t.data.artist || '', on: !!d.data.playing && d.data.track === t.id, c: hueOf(t.title), id: t.id } : null; }, say: (x) => (x ? (x.on ? '正在放〈' : '上次放到〈') + x.t + '〉' + (x.a ? '，' + x.a : '') : '還沒放過歌') },
  books: { app: 'books', open: '打開閱讀清單', read(s) { const l = s.list('book'); return l.length ? { list: l.slice(0, 60).map((b) => b.title), n: l.length } : null; }, say: (x) => (x ? '一共 ' + x.n + ' 本，都是你們放進閱讀清單的' : '閱讀清單有書，這裡就會有書') },
  calendar: { app: 'calendar', open: '打開共同日程', async read(s) { const now = s.now(); let list = []; try { const { next } = await import('../calendar/days.mjs'); list = s.list('event').filter((x) => x.state !== 'off').map((x) => { const o = next(x, now); return o && { x, start: o.start }; }).filter(Boolean); } catch { list = s.list('event').filter((x) => x.due > now).map((x) => ({ x, start: x.due })); } list.sort((a, b) => a.start - b.start); const e = list[0], d = new Date(e ? e.start : now); return { y: d.getFullYear(), m: d.getMonth() + 1, d: e ? d.getDate() : 0, t: e?.x.title || '', at: e ? e.start : 0, id: e?.x.id || null }; }, say: (x) => (x?.t ? md(x.at) + '，' + x.t + '，' + inDays(x.at) : '最近沒有約') },
  todo: { app: 'todo', open: '打開共同待辦', read(s) { const l = s.list('task').filter((x) => x.state !== 'done'); return l.length ? { list: l.slice(0, 6).map((x) => x.title), n: l.length } : null; }, say: (x) => (x ? '還有 ' + x.n + ' 件，' + x.list.slice(0, 2).join('、') + (x.n > 2 ? '⋯⋯' : '') : '都做完了') },
  cinema: { app: 'cinema', open: '去一起看', read(s) { const l = s.list('show'), x = l.find((y) => y.state === 'on') || l.filter((y) => !y.state).sort((a, b) => (a.due || Infinity) - (b.due || Infinity))[0] || l.filter((y) => y.state === 'done').at(-1); return x ? { t: x.title, on: x.state === 'on', past: x.state === 'done', c: hueOf(x.title), id: x.id } : null; }, say: (x) => (x ? (x.on ? '正在播《' : x.past ? '上一場是《' : '下一場是《') + x.t + '》' : '還沒排放映') },
  travel: { app: 'travel', open: '打開旅行手帳', read(s) { const l = s.list('trip'), day = time.dayKey(), soon = l.filter((x) => x.data.from && (x.data.to || x.data.from) >= day).sort((a, b) => (a.data.from < b.data.from ? -1 : 1))[0], x = soon || l.sort((a, b) => ((a.data.from || '') < (b.data.from || '') ? 1 : -1))[0]; return x ? { t: x.data.dest || x.title, from: soon ? x.data.from : '', id: x.id } : null; }, say: (x) => (x ? (x.from ? md(time.fromKey(x.from)) + '去' + x.t + '，' + inDays(time.fromKey(x.from)) : '上次去了' + x.t) : '還沒計畫旅行') },
  pet: { app: 'pet', open: '去看牠', async read(s) { const p = s.list('pet')[0]; if (!p) return null; const C = await import('../pet/care.mjs'); return { n: C.callIt(p, marks(p, 'name')), sp: p.data.k, c: COAT[p.data.c] || null, id: p.id }; }, say: (x) => (x ? x.n + (x.sp === 'fish' ? '在魚缸裡' : x.sp === 'plant' ? '在窗邊曬太陽' : '在睡') : '還沒養') },
  album: { app: 'album', open: '打開共同相冊', read(s) { const l = s.list('photo').filter((x) => x.data.thumb || x.data.blob).sort((a, b) => b.made - a.made); return l.length ? { p: l.slice(0, 4).map((x) => x.data.thumb || x.data.blob), n: l.length } : null; }, say: (x) => (x ? '一共 ' + x.n + ' 張照片' : '相冊裡還沒有照片') },
  farm: { app: 'farm', open: '去農場', async read(s) { const farm = s.list('farm')[0]; if (!farm) return null; const [sim, c] = await Promise.all([import('../farm/sim.mjs'), import('../farm/crops.mjs')]), all = sim.store(farm, s.list('plot')), l = Object.entries(all).filter(([k]) => c.CROPS[k]).sort((a, b) => b[1] - a[1]); return { list: l.slice(0, 5).map(([k]) => [c.CROPS[k].name, c.CROPS[k].hue, /根|條|把|枝|束/.test(c.CROPS[k].unit) ? 1 : 0]), n: l.length }; }, say: (x) => (x?.n ? '倉庫裡有' + x.list.slice(0, 3).map((y) => y[0]).join('、') + (x.n > 3 ? '⋯⋯' : '') : '農場還沒有收成') },
  wish: { app: 'wish', open: '打開願望牆', read(s) { const l = s.list('wish'), n = l.filter((x) => x.state !== 'done').length; return l.length ? { n, done: l.length - n } : null; }, say: (x) => (x ? '還有 ' + x.n + ' 個願望' + (x.done ? '，做到 ' + x.done + ' 個了' : '') : '還沒寫下願望') },
  diary: { app: 'diary', open: '打開交換日記', async read(s, me) { const b = s.list('book').find((x) => x.state !== 'full'); if (!b) return null; let who = ''; if (b.data.mode === 'turn') { const last = s.list('entry', { parent: b.id }).sort((x, y) => y.made - x.made)[0], order = b.data.order || []; who = last ? order[(order.indexOf(last.author) + 1) % order.length] || '' : order[0] || ''; } return { t: b.title || '交換日記', who, turn: who === me, id: b.id }; }, say: (x, app) => (x ? '《' + x.t + '》' + (x.who ? (x.turn ? '輪到你寫' : '輪到' + app.room.nameOf(x.who) + '寫') : '一起寫') : '還沒開始寫') },
  clock: { app: null, read: () => null, say: () => '現在 ' + time.clock(Date.now()) }
};

/** 房間裡有哪些會動的東西，就開哪些資料；內容真的變了才叫 tell */
export class Links {
  constructor(app, tell) { this.app = app; this.tell = tell; this.on = new Map(); }
  use(kinds) {
    for (const [k, x] of this.on) if (!kinds.has(k)) { x.s?.close(); this.on.delete(k); }
    for (const k of kinds) if (!this.on.has(k) && LIVE[k]?.app) this.#open(k);
  }
  async #open(k) {
    const x = { data: null, sig: '' }; this.on.set(k, x); const s = new MiniStore(this.app.room.id, LIVE[k].app);
    const read = async () => { let d = null; try { d = await LIVE[k].read(s, this.app.me); } catch { /* 那個小程式的資料還讀不懂：當成沒有 */ } if (this.on.get(k) !== x) return; const sig = JSON.stringify(d); if (sig !== x.sig) { x.sig = sig; x.data = d; this.tell(k); } };
    try { x.s = s; s.on(read); await s.open(); await read(); } catch { /* 沒網路或那個小程式沒開：照沒有內容畫 */ }
    if (this.on.get(k) !== x) s.close();
  }
  get(k) { return this.on.get(k)?.data ?? null; }
  /** 畫圖用：{ 種類: 內容 } */
  all() { const o = {}; for (const [k, x] of this.on) o[k] = x.data; return o; }
  stop() { for (const x of this.on.values()) x.s?.close(); this.on.clear(); }
}
