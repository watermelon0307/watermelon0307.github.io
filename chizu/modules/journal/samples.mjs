// 範例：一本寫了一陣子的手帳。照片是現場畫的小風景，不佔下載量。
import { blobs } from '../../core/blobs.mjs';
import { today } from '../../core/time.mjs';
import { blankPage } from './layouts.mjs';
import { styleOf } from './styles.mjs';
import { settle, elId } from './data.mjs';
import { rng } from './draw.mjs';

// ---------- 四張小風景 ----------
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const fade = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
/** 一點顆粒和暗角，看起來才像拍的 */
function grain(c, x) { const w = c.width, h = c.height, d = x.getImageData(0, 0, w, h), r = rng(9); for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * 16; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75); v.addColorStop(0, 'rgba(40,26,14,0)'); v.addColorStop(1, 'rgba(40,26,14,.22)'); x.fillStyle = v; x.fillRect(0, 0, w, h); }
const SCENES = {
  sea(x, w, h) { const y = h * 0.52; x.fillStyle = fade(x, 0, 0, 0, y, [[0, '#8FB3CC'], [0.6, '#E8CDB6'], [1, '#F6DDBB']]); x.fillRect(0, 0, w, y); x.fillStyle = 'rgba(255,244,214,.95)'; x.beginPath(); x.arc(w * 0.66, y - h * 0.1, w * 0.045, 0, 7); x.fill(); x.fillStyle = fade(x, 0, y, 0, h * 0.86, [[0, '#7FA3B4'], [1, '#3F6D82']]); x.fillRect(0, y, w, h * 0.4); const r = rng(3); for (let i = 0; i < 190; i++) { const yy = y + r() ** 1.6 * h * 0.33, k = (yy - y) / (h * 0.33), near = Math.abs(r() - 0.5) * 0.24, xx = r() < 0.5 ? w * (0.66 + (r() < 0.5 ? near : -near)) : r() * w; x.strokeStyle = `rgba(255,236,206,${0.12 + 0.34 * r()})`; x.lineWidth = 1 + k * 4; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 16 + k * 90 * r(), yy); x.stroke(); } x.fillStyle = fade(x, 0, h * 0.84, 0, h, [[0, '#D9C3A0'], [1, '#B99B75']]); x.beginPath(); x.moveTo(0, h * 0.87); x.quadraticCurveTo(w * 0.45, h * 0.8, w, h * 0.9); x.lineTo(w, h); x.lineTo(0, h); x.fill(); x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, h * 0.87); x.quadraticCurveTo(w * 0.45, h * 0.8, w, h * 0.9); x.stroke(); },
  hills(x, w, h) { x.fillStyle = fade(x, 0, 0, 0, h, [[0, '#DCE6E4'], [0.55, '#F1EBD9'], [1, '#E4DFC4']]); x.fillRect(0, 0, w, h); [['#B9C9C2', 0.44, 0.07], ['#9DB49F', 0.55, 0.08], ['#7C9A78', 0.67, 0.07], ['#557655', 0.8, 0.05]].forEach(([c, y, a], i) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, h); for (let t = 0; t <= 40; t++) { const u = t / 40; x.lineTo(u * w, h * (y + a * Math.sin(u * (5 + i * 1.7) + i * 2.1) + a * 0.4 * Math.sin(u * 17 + i))); } x.lineTo(w, h); x.fill(); }); const r = rng(5); x.fillStyle = '#3F5C41'; for (let i = 0; i < 26; i++) { const xx = r() * w, s = h * (0.03 + r() * 0.05), y = h * (0.86 + r() * 0.12); x.beginPath(); x.moveTo(xx, y - s * 2); x.lineTo(xx + s * 0.5, y); x.lineTo(xx - s * 0.5, y); x.fill(); } },
  cup(x, w, h) { x.fillStyle = fade(x, 0, 0, w, h, [[0, '#C79A6B'], [1, '#A97B4E']]); x.fillRect(0, 0, w, h); const r = rng(8); x.strokeStyle = 'rgba(92,58,28,.16)'; for (let i = 0; i < 46; i++) { const y = r() * h; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + r() * 24 - 12, w * 0.7, y + r() * 24 - 12, w, y); x.stroke(); } const cx = w * 0.54, cy = h * 0.52, R = Math.min(w, h) * 0.3, disc = (k, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, R * k, 0, 7); x.fill(); }; x.shadowColor = 'rgba(50,28,10,.4)'; x.shadowBlur = R * 0.3; x.shadowOffsetY = R * 0.12; disc(1.28, '#F4EDE1'); x.shadowColor = 'transparent'; disc(1.1, '#E9DFCF'); disc(0.78, '#FBF7EF'); disc(0.68, '#8C5A33'); x.fillStyle = '#EAD3AE'; x.beginPath(); for (let i = 0; i < 5; i++) { const y = cy - R * 0.34 + i * R * 0.15, ww = R * (0.42 - i * 0.06); x.ellipse(cx, y, ww, R * 0.05, 0, 0, 7); x.closePath(); } x.fill(); x.fillStyle = '#FBF7EF'; x.beginPath(); x.arc(cx + R * 0.95, cy + R * 0.2, R * 0.2, 0, 7); x.fill(); },
  light(x, w, h) { x.fillStyle = fade(x, 0, 0, w, h, [[0, '#EFE3D2'], [1, '#D9C4A9']]); x.fillRect(0, 0, w, h); x.save(); x.transform(1, 0.16, -0.24, 1, w * 0.2, -h * 0.02); x.fillStyle = 'rgba(255,244,214,.82)'; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) x.fillRect(w * (0.12 + a * 0.3), h * (0.12 + b * 0.3), w * 0.27, h * 0.27); x.restore(); x.strokeStyle = x.fillStyle = 'rgba(116,92,62,.42)'; x.lineWidth = w * 0.008; x.beginPath(); x.moveTo(w * 0.78, h); x.quadraticCurveTo(w * 0.7, h * 0.7, w * 0.5, h * 0.46); x.stroke(); for (let i = 0; i < 9; i++) { const u = i / 9, px = w * (0.78 - 0.28 * u), py = h * (1 - 0.54 * u); x.save(); x.translate(px, py); x.rotate(-0.9 + (i % 2 ? 1.5 : -0.5)); x.beginPath(); x.ellipse(w * 0.08, 0, w * 0.085, w * 0.028, 0, 0, 7); x.fill(); x.restore(); } }
};
async function shoot(name, w, h) {
  const c = cv(w, h), x = c.getContext('2d'); SCENES[name](x, w, h); grain(c, x); const s = cv(Math.round(w / 3.4), Math.round(h / 3.4)); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
  const put = (k, n) => new Promise((ok) => k.toBlob((b) => ok(blobs.put(b, { name: n })), 'image/jpeg', 0.86)); const [blob, poster] = await Promise.all([put(c, `範例 ${name}.jpg`), put(s, `範例 ${name} 縮圖.jpg`)]); return { blob, poster, iw: w, ih: h };
}

// ---------- 內容 ----------
function fill(id, words, pics = [], more) {
  const p = blankPage(id), left = pics.slice(); const elements = p.elements.map((e) => { if (e.t === 'photo' && left.length) return { ...e, ...left.shift(), ...(words.cap && { cap: words.cap }) }; const s = words[e.role]; if (!s) return e; if (e.t === 'text') return settle({ ...e, text: s, ...(e.mark && words.done && { done: words.done }) }); if (e.t === 'cal') return { ...e, notes: s }; if (e.t === 'table') return { ...e, cells: s }; return e; });
  return { ...p, elements: [...elements, ...(more ? more(styleOf(p.style)) : [])] };
}
const stick = (s, x, y, w, h, r = 0, o) => ({ id: elId(), t: 'sticker', s, x, y, w, h, r, ...o });
export async function load() {
  const [sea, hills, cup, light] = await Promise.all([shoot('sea', 1200, 900), shoot('hills', 900, 1200), shoot('cup', 1000, 1000), shoot('light', 900, 1200)]);
  return ({ create, day }) => {
    const T = today(), last = (+T.slice(0, 4) - 1) + (T.slice(5) === '02-29' ? '-02-28' : T.slice(4)), book = create('jbook', { title: T.slice(0, 4), style: 'cream', cover: { ...styleOf('cream').cover, ribbon: true }, order: 0 }).id, trip = create('jbook', { title: '出門的時候', style: 'sea', cover: { ...styleOf('sea').cover, photo: sea.blob }, order: 1 }).id;
    const add = (date, page, o = {}) => create('journal', { bookId: book, date, mood: null, weather: null, place: '', tags: [], ...page, ...o });
    add(day(-1), fill('berry.day', { body: '下班繞去那間很小的店，\n老闆記得我不要糖。\n坐到窗邊的燈亮起來才走。', cap: '週二的拿鐵' }, [cup]), { mood: 5, weather: { sky: 'partly' }, place: '巷口咖啡', tags: ['咖啡'] });
    add(day(-2), fill('cream.photo', { body: '早上房間裡的光剛好落在書桌上，\n坐著看了一會兒，才開始工作。' }, [light]), { mood: 4, weather: { sky: 'sun' }, tags: ['房間'] });
    add(day(-4), fill('taro.day', { body: '把日文的第八課念完了。\n聽力還是跟不上，\n但第一次聽懂整句笑話。' }), { mood: 4, weather: { sky: 'cloud' }, tags: ['日文'] });
    add(day(-6), fill('cream.list', { title: '這個週末', list: '洗床單\n去圖書館還書\n把陽台的薄荷分盆\n打電話回家', done: [0, 2] }), { mood: 3 });
    add(day(-9), fill('matcha.hike', { title: '小觀音山', from: '登山口', top: '1066 m', km: '7.4 km', time: '4 小時', body: '起霧了一段，出來的時候整片都是綠的。\n膝蓋還好，水帶少了。' }, [hills, light]), { mood: 5, weather: { sky: 'fog' }, place: '小觀音山', tags: ['爬山'] });
    add(day(-13), fill('caramel.day', { title: '讀完了', body: '最後一章留到今天才看。\n想把第三章再讀一次，那時候讀得太快。' }), { mood: 4, weather: { sky: 'rain' }, tags: ['讀書'] });
    add(day(-20), fill('sea.trip', { from: '台北', to: '台東', no: '普悠瑪 402', time: '07:20', seat: '6 車 12', who: '小安', list: '雨衣\n底片兩捲\n帽子', done: [0, 1] }), { bookId: trip, mood: 5, weather: { sky: 'sun' }, place: '台東', tags: ['旅行'] });
    add(day(-19), fill('sea.collage', { cap1: '傍晚的海', cap2: '第二天早上', cap3: '民宿的杯子', body: '走到堤防盡頭再走回來，\n鞋子裡都是沙。' }, [sea, hills, cup]), { bookId: trip, mood: 5, weather: { sky: 'sun' }, place: '台東', tags: ['旅行'] });
    add(day(-34), fill('cream.day', { body: '換了新的檯燈，房間看起來不一樣。\n晚上煮了番茄湯，喝了兩碗。' }, [], () => [stick('food.lemon', 286, 330, 58, 58, 8)]), { mood: 4, weather: { sky: 'rain' } });
    add(day(-48), fill('matcha.day', { body: '薄荷長出新葉子了。\n剪了兩枝插在杯子裡。' }), { mood: 4, weather: { sky: 'sun' }, tags: ['植物'] });
    add(last, fill('cream.day', { body: '去年的今天。第一次一個人看完一場電影，\n散場以後在河邊走了很久。' }), { mood: 4, weather: { sky: 'cloud' }, place: '河濱', tags: ['電影'] });
  };
}
