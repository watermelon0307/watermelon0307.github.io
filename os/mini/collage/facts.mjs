// 這段時間真的一起做了什麼：從別的小程式留下來的東西讀出來，一件一句，不用 AI。共同週報、回憶冊共用。
//   const f = await facts(app, a, b);   a、b 毫秒，b 不含
//   f.news  [{ id, app, at, day, text, w 份量 1–3 }]，照時間    f.next(a, b) 同樣的樣子，說好了還沒到的事
//   f.nums  [{ k, l 名稱, v 數字或字, u 單位 }]                  f.photos [{ b, w, h, at, by, cap }]    f.days { 日期: 幾則訊息 }
// 每個小程式存什麼由它自己決定：這裡一律寬鬆地讀，缺欄位就略過，讀不到就當沒有。
import { rpc, cache, pid } from '../../social/net.mjs';
import { time } from '../../social/kit.mjs';
import { times, gap } from '../calendar/days.mjs';
import { peeks, whenOf, others } from './sources.mjs';

const KEYS = ['travel', 'watch', 'wish', 'memory', 'trail', 'calendar', 'capsule', 'todo', 'diary', 'album', 'collage', 'draw', 'notes', 'books', 'cinema', 'cowrite'];
const isKey = (k) => /^\d{4}-\d\d-\d\d$/.test(k || ''), cut = (s, n = 26) => { const c = [...String(s || '').replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); }, plain = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
const CN = '零一二三四五六七八九十'; export const cn = (n) => (n <= 10 ? CN[n] : n < 20 ? '十' + CN[n - 10] : n < 100 ? CN[Math.floor(n / 10)] + '十' + (n % 10 ? CN[n % 10] : '') : String(n));
const q = (s) => '「' + cut(s, 20) + '」', book = (s) => '《' + cut(s, 20).replace(/[《》]/g, '') + '》';

/** 伺服器一次最多統計 400 天：太長就分幾段問，再加起來 */
async function stats(room, a, b) {
  const cuts = []; for (let t = b; t > a && cuts.length < 12; t -= 390 * 864e5) cuts.push([Math.max(a, t - 390 * 864e5), t]);
  const got = (await Promise.all(cuts.map(([x, y]) => rpc('mini_stats', { p_room: room, p_from: new Date(x).toISOString(), p_to: new Date(y).toISOString() }).catch(() => null)))).filter(Boolean);
  return got.length ? { items: got.flatMap((r) => r.items || []), messages: got.flatMap((r) => r.messages || []), first: got[0].first } : null;
}
export async function facts(app, a, b) {
  const used = cache('mini.' + app.host.at).get()?.apps, keys = used ? KEYS.filter((k) => used.some((x) => x.app === k && x.n)) : KEYS;
  const [s, stat, packs] = await Promise.all([peeks(app, keys), stats(app.room.id, a, b), others(app).catch(() => [])]);
  const list = (k, kind) => (s[k]?.list(kind) || []).filter((x) => !x.sealed && !x.gone), A = time.dayKey(a), B = time.dayKey(b - 1), inKey = (k) => isKey(k) && k >= A && k <= B, inMs = (t) => t >= a && t < b;
  /** from…to（日期鍵）之間發生的、或說好的 */
  const gather = (A, B, a, b, ahead) => {
    const out = [], inK = (k) => isKey(k) && k >= A && k <= B, inM = (t) => t >= a && t < b, skip = new Set(), add = (k, x, at, text, w = 2) => { if (text) out.push({ id: k + (x.id || ''), app: k, at, day: time.dayKey(at), text, w }); };
    for (const x of list('travel', 'trip')) {
      const d = x.data, from = d.from, to = isKey(d.to) ? d.to : from, where = cut(d.dest || x.title, 14); if (!isKey(from) || to < A || from > B) continue; const n = gap(from, to) + 1, starts = inK(from), ends = inK(to);
      if (ahead) { if (starts) add('travel', x, whenOf(from), '出發去' + where, 3); continue; } if (whenOf(from) > Date.now()) continue;
      add('travel', x, whenOf(starts ? from : A), starts && ends ? (n > 1 ? '去' + where + '玩了' + cn(n) + '天' : '去' + where + '玩了一天') : starts ? '出發去' + where : ends ? '從' + where + '回來' : '整段時間都在' + where, 3); if (d.cal) skip.add(d.cal);
    }
    for (const x of list('watch', 'film')) { const d = x.data; if (d.cal) skip.add(d.cal); if (ahead) { if (inK(d.on) && !d.day) add('watch', x, whenOf(d.on + (d.time ? 'T' + d.time : '')), '看' + book(x.title), 2); } else for (const k of new Set([...(d.was || []), d.day])) if (inK(k)) add('watch', { id: x.id + k }, whenOf(k + 'T21:00'), '看了' + book(x.title), 2); }
    for (const x of list('cinema', 'show')) { const t = x.due || x.made; if (!ahead && inM(t) && x.state && x.title && !out.some((o) => o.app === 'watch' && plain(o.text).includes(plain(x.title)))) add('cinema', x, t, '一起看' + book(x.title), 2); }
    for (const x of list('wish', 'wish')) { const d = x.data; if (d.event) skip.add(d.event); if (ahead) { if (x.state !== 'done' && inK(d.day)) add('wish', x, whenOf(d.day + (d.time ? 'T' + d.time : '')), cut(x.title), 3); } else if (inK(d.done)) add('wish', x, whenOf(d.done + 'T20:00'), '做到了' + q(x.title), 3); }
    if (!ahead) for (const x of list('memory', 'memory')) if (inK(x.data.date)) add('memory', x, whenOf(x.data.date), cut(x.title), 3);
    for (const x of list('calendar', 'event')) { if (x.state === 'canceled' || x.state === 'find' || skip.has(x.id) || !x.title) continue; let n = 0; for (const o of times(x, A, B, 40)) { if (o.start < a || o.start >= b || (!ahead && o.start > Date.now())) continue; if (++n > 2) break; out.push({ id: 'calendar' + x.id + o.on, app: 'calendar', at: o.start, day: o.from, text: cut(x.title), w: x.data.repeat ? 1 : 2, clock: o.all ? '' : time.clock(o.start) }); } }
    if (!ahead) for (const x of list('trail', 'step')) if (inK(x.data.date) && !x.data.from) add('trail', x, whenOf(x.data.date), cut(x.title), 2);
    for (const x of s.capsule?.list('capsule') || []) { const t = x.opens; if (ahead ? inM(t) : t && inM(t) && t <= Date.now()) add('capsule', x, t, ahead ? '時間膠囊可以打開了' : '打開了時間膠囊' + (x.title && !x.sealed ? q(x.title) : ''), 2); else if (!ahead && inM(x.made)) add('capsule', { id: x.id + 'm' }, x.made, '埋了一個時間膠囊', 1); }
    if (ahead) for (const x of list('todo', 'task')) if (x.state !== 'done' && inM(x.due)) add('todo', x, x.due, cut(x.title), 1);
    // 同一件事常常記在兩個地方：字一樣、或一個包著另一個，留份量重的
    return out.sort((x, y) => y.w - x.w || x.at - y.at).filter((x, i, all) => { const t = plain(x.text); return !all.slice(0, i).some((y) => { const u = plain(y.text); return Math.abs(y.at - x.at) < 4 * 864e5 && (u === t || (t.length > 2 && u.includes(t)) || (u.length > 2 && t.includes(u))); }); }).sort((x, y) => x.at - y.at || y.w - x.w);
  };
  const news = gather(A, B, a, b, false), many = (k, kind, say, w = 1, when = (x) => x.made) => { const l = list(k, kind).filter((x) => inMs(when(x))); if (l.length) { const at = Math.max(...l.map(when)); news.push({ id: k + 's', app: k, at, day: time.dayKey(at), text: say(l), w }); } return l.length; };
  const done = many('todo', 'task', (l) => (l.length > 2 ? '做完' + l.slice(-2).map((x) => q(cut(x.title, 10))).join('') + '等 ' + l.length + ' 件待辦' : '做完' + l.map((x) => q(cut(x.title, 14))).join('')), 1, (x) => (x.state === 'done' ? x.changed : 0));
  const pages = many('diary', 'entry', (l) => '交換日記寫了 ' + l.length + ' 頁'); many('collage', 'collage', (l) => (l.length > 1 ? '拼了 ' + l.length + ' 張拼貼' : '拼了一張' + (l[0].title ? q(l[0].title) : '拼貼')));
  many('draw', 'canvas', (l) => (l.length > 1 ? '一起畫了 ' + l.length + ' 張' : '一起畫了' + (l[0].title ? q(l[0].title) : '一張畫'))); many('notes', 'page', (l) => '寫了筆記' + q(l.at(-1).title || '未命名') + (l.length > 1 ? '等 ' + l.length + ' 篇' : '')); many('cowrite', 'part', (l) => '接力寫了 ' + l.length + ' 段');
  const fresh = many('album', 'photo', (l) => '相冊多了 ' + l.length + ' 張照片'); news.sort((x, y) => x.at - y.at);

  // ---------- 數字 ----------
  const msg = stat?.messages || [], sum = (f) => msg.filter(f).reduce((n, m) => n + m.n, 0), days = {}; for (const m of msg) days[m.day] = (days[m.day] || 0) + m.n; const total = sum(() => true), top = Object.entries(days).sort((x, y) => y[1] - x[1])[0], nums = [], num = (k, l, v, u) => v && nums.push({ k, l, v, u });
  num('msg', '訊息', total, '則'); if (top && Object.keys(days).length > 1) nums.push({ k: 'top', l: '話最多的一天', v: top[0], u: 'day', n: top[1] }); num('pic', '聊天裡的照片', sum((m) => m.kind === 'image'), '張'); num('album', '相冊新照片', fresh, '張'); num('stick', '貼圖', sum((m) => m.kind === 'sticker'), '張'); num('voice', '語音', sum((m) => m.kind === 'voice'), '則'); num('todo', '做完的事', done, '件'); num('diary', '日記', pages, '頁');
  const made = (k, kind) => (stat?.items || []).filter((x) => x.app === k && x.kind === kind).reduce((n, x) => n + x.n, 0); num('song', '一起聽的新歌', made('music', 'track'), '首'); num('film', '看完的片子', news.filter((x) => x.app === 'watch' || x.app === 'cinema').length, '部'); num('game', '玩了', made('arcade', 'round') + made('tacit', 'round') + made('host', 'game'), '局');
  const seen = new Set(), photos = packs.flatMap((p) => p.list.map((x) => ({ ...x, pack: p.name, src: p.app }))).filter((p) => inMs(p.at) && !seen.has(p.b) && seen.add(p.b)).sort((x, y) => x.at - y.at);
  return { news, nums, photos, days, total, by: Object.fromEntries(app.room.people.map((p) => [p.id, sum((m) => m.by === p.id)])), first: Date.parse(stat?.first) || 0, stores: s, next: (c, d) => gather(time.dayKey(c), time.dayKey(d - 1), c, d, true), me: pid() };
}
