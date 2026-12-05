/* 音乐页的假曲库：把「云端音乐」那台伺服器（ncm_web/public-config.js 的 apiBase）的 API 拦下来，
 * 换成音乐页自己内建的那批虚构歌曲（os/Music.dc.html 的 SONGS：〈余温〉〈第七区的雨〉〈慢慢说〉…，歌名、歌手、歌词都是站上原创的），
 * 封面是照每首歌的代表色画的 SVG，声音用仓库自己的配乐（intro/*.mp3、os/abyss-music.mp3）。
 * 没有任何真实歌曲、真实帐号，也不会连到外面。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function hansConv(SITE) {
  const w = { localStorage: { getItem: () => '' }, document: { addEventListener() {}, documentElement: {}, readyState: 'loading' }, addEventListener() {} };
  w.window = w; vm.createContext(w);
  try { vm.runInContext(fs.readFileSync(path.join(SITE, 'yw-hans.js'), 'utf8'), w); } catch (e) { /* 只要 conv */ }
  return (w.YWHans && w.YWHans.conv) || ((s) => s);
}

function songs(SITE) {
  const src = fs.readFileSync(path.join(SITE, 'os', 'Music.dc.html'), 'utf8');
  const a = src.indexOf('SONGS = ['), b = src.indexOf('];', a);
  const list = vm.runInNewContext('(' + src.slice(a + 8, b + 1) + ')');
  const conv = hansConv(SITE);
  const AUDIO = ['/intro/music.mp3', '/intro/vapor.mp3', '/os/abyss-music.mp3', '/intro/valentine.mp3', '/intro/christmas.mp3', '/intro/gothic.mp3'];
  // 先放有歌词的；〈余温〉排第一
  const order = list.filter((s) => s.lr && !s.nc).sort((x, y) => (y.id === 11) - (x.id === 11)).concat(list.filter((s) => !s.lr && !s.nc));
  const out = order.map((s, i) => ({
    id: 9000 + s.id, name: conv(s.t), artists: s.a.map(conv), album: conv(s.al), duration: s.d * 1000, c: s.c,
    lr: (s.lr || [[0, '♪ 纯音乐']]).map((x) => [x[0], conv(x[1])]), audio: AUDIO[i % AUDIO.length], noCopyright: false,
  }));
  // 指定主打歌（CAP_FEATURE_SONG='{"name":"…","artists":["…"],"album":"…","c":["#..","#.."]}'）：排到最前面。
  // 只放歌名與演唱者；封面是自己畫的、歌詞留白、聲音仍是倉庫自己的配樂。
  if (process.env.CAP_FEATURE_SONG) {
    try { const f = JSON.parse(process.env.CAP_FEATURE_SONG); out.unshift({ id: 9099, name: f.name, artists: f.artists || [], album: f.album || f.name, duration: (f.d || 215) * 1000, c: f.c || ['#8A5A8C', '#F3B7C8'], lr: [[0, '♪']], audio: AUDIO[0], noCopyright: false, cat: true }); } catch (e) { /* 格式不對就不加 */ }
  }
  return out;
}

function coverSvg(s) {
  const [c0, c1] = s.c, n = s.id % 5;
  const esc = (t) => String(t).replace(/[<&>]/g, '');
  const shapes = [
    `<circle cx="210" cy="96" r="70" fill="#fff" fill-opacity=".16"/><circle cx="84" cy="216" r="120" fill="${c1}" fill-opacity=".35"/><path d="M0 214 C80 170 150 250 300 196 V300 H0Z" fill="#000" fill-opacity=".22"/>`,
    `<rect x="40" y="40" width="220" height="220" rx="110" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><circle cx="150" cy="150" r="64" fill="${c1}" fill-opacity=".55"/><circle cx="188" cy="118" r="18" fill="#fff" fill-opacity=".7"/>`,
    `<path d="M0 190 L70 120 L130 170 L200 90 L300 180 V300 H0Z" fill="#000" fill-opacity=".25"/><circle cx="226" cy="72" r="30" fill="#fff" fill-opacity=".75"/><path d="M0 236 C90 210 180 262 300 226 V300 H0Z" fill="${c1}" fill-opacity=".4"/>`,
    `<g stroke="#fff" stroke-opacity=".3" stroke-width="2" fill="none"><path d="M-10 90 C80 50 200 130 310 80"/><path d="M-10 130 C80 90 200 170 310 120"/><path d="M-10 170 C80 130 200 210 310 160"/><path d="M-10 210 C80 170 200 250 310 200"/></g><circle cx="92" cy="92" r="40" fill="${c1}" fill-opacity=".6"/>`,
    `<rect x="60" y="54" width="90" height="190" rx="12" fill="#fff" fill-opacity=".14"/><rect x="164" y="96" width="76" height="148" rx="12" fill="${c1}" fill-opacity=".4"/><circle cx="222" cy="64" r="22" fill="#fff" fill-opacity=".7"/>`,
  ][n];
  if (s.cat) return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="h" cx=".3" cy=".2" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="214" cy="84" r="46" fill="#fff" fill-opacity=".78"/><circle cx="232" cy="72" r="40" fill="${c1}" fill-opacity=".55"/><path d="M0 232 C70 208 150 244 300 214 V300 H0Z" fill="#000" fill-opacity=".2"/><path d="M92 236 C84 196 96 170 110 158 L104 126 L128 146 C138 142 150 142 160 146 L184 126 L178 158 C192 170 204 196 196 236 Z" fill="#241a2e" fill-opacity=".88"/><path d="M196 226 C226 222 236 196 222 178" fill="none" stroke="#241a2e" stroke-opacity=".88" stroke-width="9" stroke-linecap="round"/><ellipse cx="130" cy="176" rx="5" ry="7" fill="${c1}"/><ellipse cx="158" cy="176" rx="5" ry="7" fill="${c1}"/><rect width="300" height="300" fill="url(#h)"/><text x="22" y="274" font-family="'Noto Serif SC','Songti SC',serif" font-size="24" fill="#fff" fill-opacity=".95">${esc(s.name)}</text><text x="22" y="290" font-family="'Noto Sans SC',sans-serif" font-size="10" letter-spacing="2" fill="#fff" fill-opacity=".72">${esc(s.artists.join(' / '))}</text></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="h" cx=".28" cy=".2" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="300" height="300" fill="url(#g)"/>${shapes}<rect width="300" height="300" fill="url(#h)"/><text x="22" y="270" font-family="'Noto Serif SC','Songti SC',serif" font-size="22" fill="#fff" fill-opacity=".92">${esc(s.name)}</text><text x="22" y="288" font-family="'Noto Sans SC',sans-serif" font-size="10" letter-spacing="2" fill="#fff" fill-opacity=".7">${esc(s.artists.join(' / '))}</text></svg>`;
}

function lrc(lr) {
  return lr.map(([t, x]) => { const m = Math.floor(t / 60), s = (t - m * 60).toFixed(2).padStart(5, '0'); return `[${String(m).padStart(2, '0')}:${s}]${x}`; }).join('\n');
}

/** 挂到 context 上。回传 { songs, apiBase } */
async function mockNCM(ctx, SITE, BASE) {
  const cfg = fs.readFileSync(path.join(SITE, 'ncm_web', 'public-config.js'), 'utf8');
  const apiBase = (cfg.match(/apiBase:\s*"([^"]+)"/) || [])[1] || 'https://ncm.capture.invalid';
  const host = new URL(apiBase).host;
  const S = songs(SITE);
  const pub = (s) => ({ id: s.id, name: s.name, artists: s.artists, album: s.album, duration: s.duration, cover: apiBase + '/cap/cover/' + s.id + '.svg', noCopyright: false });
  const all = S.map(pub);
  const json = (route, o) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) });
  await ctx.route('**://' + host + '/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), q = u.searchParams;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const m = u.pathname.match(/^\/cap\/cover\/(\d+)\.svg/);
    if (m) { const s = S.find((x) => x.id === +m[1]) || S[0]; return route.fulfill({ status: 200, headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'max-age=3600' }, body: coverSvg(s) }); }
    const one = () => S.find((x) => x.id === +q.get('id')) || S[0];
    switch (u.pathname) {
      case '/api/status': return json(route, { loggedIn: true, nickname: '小满', userId: 1, vip: false });
      case '/api/chart': return json(route, { songs: all });
      case '/api/daily': return json(route, { songs: all.slice(0, 10) });
      case '/api/playlists': return json(route, { lists: [{ id: 1, name: '我喜欢的音乐', liked: true, count: all.length, cover: all[0].cover }, { id: 2, name: '下雨天，慢慢听', count: 6, cover: all[1].cover }, { id: 3, name: '写方案的夜晚', count: 5, cover: all[3].cover }] });
      case '/api/playlist': return json(route, { songs: +q.get('id') === 1 ? all : all.slice(1, 7), total: +q.get('id') === 1 ? all.length : 6 });
      case '/api/simi': case '/api/heart': return json(route, { songs: all.filter((x) => x.id !== +q.get('id')).slice(0, 6) });
      case '/api/search': { const k = (q.get('q') || '').toLowerCase(); return json(route, { songs: all.filter((x) => (x.name + x.artists.join('') + x.album).toLowerCase().includes(k)) }); }
      case '/api/playurl': return json(route, { url: BASE + one().audio, freeTrial: false });
      case '/api/lyric': return json(route, { lrc: lrc(one().lr), tlyric: '', romalrc: '' });
      case '/api/pal': { const mm = (q.get('u') || '').match(/cover\/(\d+)\.svg/); const s = (mm && S.find((x) => x.id === +mm[1])) || S[0]; return json(route, { c: [s.c[0], s.c[1], s.c[1]] }); }
      case '/api/discover': return json(route, { banners: [], lists: [], songs: all.slice(0, 6), personalized: [] });
      case '/api/radar': return json(route, { lists: [] });
      case '/api/comments': return json(route, { comments: [], total: 0, hot: [] });
      default: return json(route, {});
    }
  });
  return { songs: S, apiBase };
}

module.exports = { mockNCM, songs, coverSvg };
