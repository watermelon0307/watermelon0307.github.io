// 一起聽、一起看、直播間的測試共用：假的音樂來源（歌名、歌手、歌詞都是編的，聲音用專案裡的一段錄音）、開小程式、等狀態。
import { WEB, sleep } from './kit.mjs';
export const SONGS = [
  [101, '海風寄來的信', '林予安', '沿海鐵路', 252], [102, '夜間巴士', '南方旅館', '末班', 218], [103, '借你的傘', '溫小姐', '小雨來得正是時候', 235], [104, '第三月台', '北岸', '沿海鐵路', 281],
  [105, '睡在唱片行', '小行星合唱團', '二十四小時營業', 201], [106, '颱風假', '阿杏', '在家', 178], [107, '拿鐵與你的名字', '許見山', '一個人的早餐', 227], [108, '城南錄音', '平原', '城南錄音', 302], [109, '海風（現場）', '林予安', '現場', 268]
].map(([id, name, artist, album, sec]) => ({ id, name, artists: [artist], album, duration: sec * 1000, cover: '', noCopyright: id === 109 }));
const LRC = [[4, '風把信吹到窗台上'], [11, '郵戳糊掉了，看不出哪一天'], [18, '你說那邊的海比較安靜'], [25, '晚上睡覺不用關窗'], [33, '我把它念給樓下的貓聽'], [40, '牠聽到一半就睡著了'], [48, '如果路過我們以前的學校'], [55, '幫我看看那棵樹還在不在'], [63, '海風寄來的信'], [70, '沒有寫回信的地址'], [78, '我就站在窗邊念'], [86, '念到你好像聽見'], [100, '（間奏）'], [122, '今天換我寫一封'], [130, '跟你說樹還在'], [138, '貓胖了一點'], [146, '其他都沒有變']];
export const lrc = (list = LRC) => list.map(([t, x]) => `[${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}]${x}`).join('\n');
export const TUNE = '/os/abyss-music.mp3', TUNE_MS = 209300;
/** 假的音樂來源。down()＝連不上；a.music.asked：問過哪些 */
export async function music(a, { songs = SONGS, real = false } = {}) {
  const st = (a.music = { down: false, asked: [], dead: new Set() }), head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await a.ctx.route((u) => !u.href.startsWith(WEB) && /^\/api\/(search|playurl|lyric|health)$/.test(u.pathname) && !/^127\./.test(u.hostname), async (route) => {
    const u = new URL(route.request().url()), q = u.searchParams, id = +q.get('id'), send = (json) => route.fulfill({ status: 200, headers: head, json }); st.asked.push(u.pathname + u.search);
    if (st.down) return route.abort(); if (u.pathname.endsWith('health')) return send({ ok: true });
    if (u.pathname.endsWith('search')) { const w = (q.get('q') || '').split(/\s+/).filter(Boolean); return send({ songs: songs.filter((s) => w.some((x) => (s.name + s.artists + s.album).includes(x))) }); }
    if (u.pathname.endsWith('playurl')) return send(st.dead.has(id) || songs.find((s) => s.id === id)?.noCopyright ? { url: '', message: '沒有版權' } : { url: WEB + TUNE + '?s=' + id });
    return send({ lrc: id === 101 ? lrc() : '', tlyric: '' });
  });
  void real; return st;
}
export const track = (id, ms) => { const s = SONGS.find((x) => x.id === id); return { title: s.name, data: { artist: s.artists[0], album: s.album, ms: ms || s.duration, src: { t: 'ncm', id: String(id) } } }; };
let n = 0; export const uid = () => `11000000-0000-4000-8000-${(Date.now() % 1e9).toString(16).padStart(8, '0')}${(++n).toString(16).padStart(4, '0')}`;
export const put = async (who, room, app, kind, item, id = uid()) => { await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; };
/** 開小程式：等到畫面好了 */
export async function go(a, room, app, item) { await a.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); const f = a.frame('Mini.html'); await f.waitForSelector('.' + app + '-view', { timeout: 15000 }); await sleep(700); return f; }
export const until = async (fn, why, ms = 9000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(120); } };
