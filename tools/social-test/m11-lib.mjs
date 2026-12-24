// 一起聽、一起看、直播間的測試共用：假的音樂來源（歌名、歌手、歌詞都是編的，聲音用專案裡的一段錄音）、開小程式、等狀態。
import { readFileSync } from 'node:fs';
import { WEB, sleep } from './kit.mjs';
/** 專案裡現成的頭像 */
export const img = (f) => 'data:image/jpeg;base64,' + readFileSync(new URL('../../avatars/' + f, import.meta.url)).toString('base64');
export const SONGS = [
  [101, '海風寄來的信', '林予安', '沿海鐵路', 252], [102, '夜間巴士', '南方旅館', '末班', 218], [103, '借你的傘', '溫小姐', '小雨來得正是時候', 235], [104, '第三月台', '北岸', '沿海鐵路', 281],
  [105, '睡在唱片行', '小行星合唱團', '二十四小時營業', 201], [106, '颱風假', '阿杏', '在家', 178], [107, '拿鐵與你的名字', '許見山', '一個人的早餐', 227], [108, '城南錄音', '平原', '城南錄音', 302], [109, '海風（現場）', '林予安', '現場', 268]
].map(([id, name, artist, album, sec]) => ({ id, name, artists: [artist], album, duration: sec * 1000, cover: '', noCopyright: id === 109 }));
const LRC = [[4, '風把信吹到窗台上'], [11, '郵戳糊掉了，看不出哪一天'], [18, '你說那邊的海比較安靜'], [25, '晚上睡覺不用關窗'], [33, '我把它念給樓下的貓聽'], [40, '牠聽到一半就睡著了'], [48, '如果路過我們以前的學校'], [55, '幫我看看那棵樹還在不在'], [63, '海風寄來的信'], [70, '沒有寫回信的地址'], [78, '我就站在窗邊念'], [86, '念到你好像聽見'], [100, '（間奏）'], [122, '今天換我寫一封'], [130, '跟你說樹還在'], [138, '貓胖了一點'], [146, '其他都沒有變']];
export const lrc = (list = LRC) => list.map(([t, x]) => `[${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}]${x}`).join('\n');
export const TUNE = '/os/abyss-music.mp3', TUNE_MS = 209300;
/** 假的音樂來源。down()＝連不上；a.music.asked：問過哪些 */
export async function music(a, { songs = SONGS } = {}) {
  const st = (a.music = { down: false, asked: [], dead: new Set() }), head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await a.ctx.route((u) => !u.href.startsWith(WEB) && /^\/api\/(search|playurl|lyric|health)$/.test(u.pathname) && !/^127\./.test(u.hostname), async (route) => {
    const u = new URL(route.request().url()), q = u.searchParams, id = +q.get('id'), send = (json) => route.fulfill({ status: 200, headers: head, json }); st.asked.push(u.pathname + u.search);
    if (st.down) return route.abort(); if (u.pathname.endsWith('health')) return send({ ok: true });
    if (u.pathname.endsWith('search')) { const w = (q.get('q') || '').split(/\s+/).filter(Boolean); return send({ songs: songs.filter((s) => w.some((x) => (s.name + s.artists + s.album).includes(x))) }); }
    if (u.pathname.endsWith('playurl')) return send(st.dead.has(id) || songs.find((s) => s.id === id)?.noCopyright ? { url: '', message: '沒有版權' } : { url: WEB + TUNE + '?s=' + id });
    return send({ lrc: id === 101 ? lrc() : '', tlyric: '' });
  });
  return st;
}
export const track = (id, ms) => { const s = SONGS.find((x) => x.id === id); return { title: s.name, data: { artist: s.artists[0], album: s.album, ms: ms || s.duration, src: { t: 'ncm', id: String(id) } } }; };
let n = 0; export const uid = () => `11000000-0000-4000-8000-${(Date.now() % 1e9).toString(16).padStart(8, '0')}${(++n).toString(16).padStart(4, '0')}`;
export const put = async (who, room, app, kind, item, id = uid()) => { await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; };
/** 開小程式：等到畫面好了 */
export async function go(a, room, app, item) { await a.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); const f = a.frame('Mini.html'); await f.waitForSelector(item ? '.so-view:not([inert]) .so-in > *' : '.' + app + '-view', { timeout: 15000 }); await sleep(700); return f; }
export const until = async (fn, why, ms = 9000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(120); } };
/** 假的影片網址 https://films.example.com/*：給一支真的能放、能跳秒數的檔案。a.films.down＝這個網址壞了 */
export async function films(a, file = new URL('./m11-film.webm', import.meta.url)) {
  const buf = readFileSync(file), st = (a.films = { down: false, asked: 0 }), type = 'video/webm';
  await a.ctx.route('https://films.example.com/**', (route) => {
    st.asked++; if (st.down) return route.fulfill({ status: 403, body: 'no' }); const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || ''), from = m ? +m[1] : 0, to = m?.[2] ? +m[2] : buf.length - 1;
    return route.fulfill({ status: m ? 206 : 200, headers: { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', ...(m ? { 'Content-Range': `bytes ${from}-${to}/${buf.length}` } : {}) }, body: buf.subarray(from, to + 1) });
  });
  return st;
}
/** 一起聽：這支手機的播放器真正放到哪裡（同一份模組，不是看畫面上的數字）。off＝它跟牆上時鐘的差，兩支手機的 off 一樣就是同一秒 */
export const ear = (x) => x.frame('Mini.html').evaluate(async () => { const { listen: l } = await import('/os/mini/music/player.mjs'), a = l.au, t = a ? a.currentTime : 0, now = Date.now() / 1000; return { t, off: t - now, on: !!a && !a.paused && a.readyState > 2, rate: a?.playbackRate, st: l.state, id: l.track, src: a?.src || '' }; });
/** 一起看：畫面上那支影片 */
export const eye = (x) => x.frame('Mini.html').evaluate(() => { const v = document.querySelector('.cinema-box video'), now = Date.now() / 1000; return v ? { t: v.currentTime, off: v.currentTime - now, on: !v.paused && v.readyState > 2, rate: v.playbackRate, src: v.src } : null; });
/** 兩支手機差幾秒：量五次取中間那個，免得剛好卡在畫面更新 */
export async function gap(a, b, read = ear) { const all = []; for (let i = 0; i < 5; i++) { const [x, y] = await Promise.all([read(a), read(b)]); all.push(x.off - y.off); await sleep(90); } return all.sort((p, q) => p - q)[2]; }
/** 直接進資料庫看：電話簿裡的編號換成名字不方便，測試只看值 */
export const item = async (who, id) => (await who.rpc('mini_get', { p_ids: [id] })).items[0];
export const list = async (who, room, app, kind) => (await who.rpc('mini', { p_room: room, p_app: app })).items.filter((x) => !x.gone && (!kind || x.kind === kind));
/** 片尾的分數：點那條尺的第 n 格 */
export const rate = async (x, n) => { const r = await x.frame('Mini.html').locator('.cinema-ten').boundingBox(); await x.p.mouse.click(r.x + r.width * (n - .5) / 10, r.y + r.height / 2); };
