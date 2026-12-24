// 把一張卡帶插進去跑。放在架上的（內容存在聊天室）和試玩的（內容只在這台裝置）是同一個畫面，差在桌子（desk）不同。
import { h, btn, iconBtn, empty, waiting } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { Box, alias, scratch } from './box.mjs';
import { back } from './shelf.mjs';

// ---------- 交給小程式的顏色和字型 ----------
const TOKENS = { ink: '--ink', ink2: '--ink2', ink3: '--ink3', line: '--line2', paper: '--wk-bg0', card: '--solid', well: '--well', accent: '--btn', onAccent: '--btn-ink' };
/** 照現在的色調算出真的顏色：變數裡有混色，要讓瀏覽器算完再交出去 */
function theme(el) {
  const p = h('i', { hidden: true }), out = { night: document.documentElement.classList.contains('wk-night') }; el.append(p);
  for (const k in TOKENS) { p.style.color = ''; p.style.color = 'var(' + TOKENS[k] + ', var(--solid))'; out[k] = getComputedStyle(p).color; }
  const css = getComputedStyle(el); out.serif = '"WarmthLatin", ' + css.getPropertyValue('--serif').trim(); out.sans = css.getPropertyValue('--sans').trim(); p.remove(); return out;
}
let latin = null;
/** 盒子裡沒有網路，大數字用的字型由這裡讀好交進去 */
const fonts = () => (latin ||= Promise.all(['300', '400'].map(async (w) => { const b = new Uint8Array(await (await fetch(new URL('../../fonts/cormorant-garamond-' + w + '.woff2', import.meta.url))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return [w, btoa(s)]; })).catch(() => { latin = null; return []; }));

// ---------- 桌子：小程式存的東西放哪裡 ----------
function shared(app, id) {
  const s = app.store, here = new Set(app.room.people.map((p) => p.id)), row = (x) => { let data = null; try { data = JSON.parse(x.data.j); } catch { /* 存壞的就當作空的 */ } return { id: x.id, by: here.has(x.author) ? alias(id, x.author) : null, at: x.made, data }; };
  return {
    list: () => s.list('store', { parent: id, sort: (a, b) => a.made - b.made || (a.id < b.id ? -1 : 1) }).map(row),
    async save(key, data) { const j = JSON.stringify(data); return row(key ? await s.save(key, { data: { j } }, { force: true }) : await s.add('store', { parent: id, data: { j } })); },
    async drop(key) { await s.drop(key); }
  };
}

const WHY = { crowd: ['它一直停不下來', '這個小程式不斷地傳東西出來，先幫你關掉了。'], away: ['它想打開別的網頁', '小程式不能離開這裡，已經擋下來了。'], still: ['它沒有反應了', '可能是算太久卡住了。'] };
// 停不下來的迴圈會把整頁一起卡死，這裡來不及救。跑的時候留一個記號，好好關掉、切走都會擦掉；下次打開記號還在，就先問一句
const mark = cache('forge-run', 500);
/** 盒子裡沒有簡繁轉換。現成的那幾個是我們寫的，介面是簡體的人在交進去之前先換好；大家自己寫的不動 */
const plain = (text, from) => (/^tpl:/.test(from || '') && window.YWHans?.on ? window.YWHans.conv(text) : text);
/** 放小程式的那一塊。make() 給 { code, title, desk, id, from }；回傳 { node, start, stop, tell, bad } */
export function player(app, v, make, onbad) {
  const room = h('div.forge-room', { key: 'room', keep: true }), p = { node: room, box: null, bad: '' }; let turn = 0;
  const cover = (title, text, action) => room.replaceChildren(h('div.forge-cover', empty({ title, text, action })));
  p.stop = () => { turn++; if (p.box) mark.drop(); p.box?.stop(); p.box = null; };
  const seen = () => { if (p.box) { if (document.hidden) mark.drop(); else mark.set(p.at); } }; document.addEventListener('visibilitychange', seen); addEventListener('pagehide', mark.drop); v.on(() => { document.removeEventListener('visibilitychange', seen); removeEventListener('pagehide', mark.drop); });
  p.start = async (sure) => {
    p.stop(); const me = ++turn, o = make(); p.bad = ''; p.at = o.id + ':' + o.code.length;
    if (sure !== true && mark.get() === p.at) { mark.drop(); cover('上次它卡住了', '可能一打開就停不下來。真的打不開，就把它停用或收掉。', { label: '還是打開', onclick: () => p.start(true) }); return; } room.replaceChildren(waiting()); const f = await fonts(); if (me !== turn || !v.alive) return;
    const who = app.room.people.map((x) => ({ id: alias(o.id, x.id), name: x.nick || x.nickname || '旅人' }));   // 用本人的名字：小程式可能把它存起來給大家看，我給的備註不能進去
    p.box = new Box({ id: o.id, el: room, code: plain(o.code, o.from), title: o.title, desk: o.desk, people: who, me: who.find((x) => x.id === alias(o.id, app.me)) || { id: alias(o.id, app.me), name: '我' }, theme: theme(v.el), skew: app.store.skew, fonts: f,
      ontoast: (t) => app.toast(t), onerror: (t) => { if (p.bad) return; p.bad = t; onbad?.(t); }, onstop: (why) => { p.box = null; mark.drop(); const w = WHY[why] || WHY.still; cover(w[0], w[1], { label: '重新開始', onclick: () => p.start() }); } });
    seen();
  };
  p.tell = () => p.box?.tell(); p.cover = (...a) => { p.stop(); cover(...a); };
  // 換了色調就把新的顏色交進去，不用重開
  const eye = new MutationObserver(() => requestAnimationFrame(() => { if (v.alive) p.box?.theme(theme(v.el)); })); eye.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-tone'] });
  v.on(() => { eye.disconnect(); p.stop(); }); return p;
}
/** 插著的卡帶：只看得到上緣 */
export const slot = (tone) => h('div.forge-slot', { key: 'slot', class: tone || 't0', 'aria-hidden': 'true' }, h('i'));

/** 打開架上的一個 */
export function launch(app, id) {
  const s = app.store; let ver = 0, off = null;
  app.push((v) => {
    v.el.classList.add('forge-play'); const desk = shared(app, id), get = () => s.get(id);
    const p = player(app, v, () => ({ code: get().body, title: get().title, desk, id, from: get().data.from }), (t) => { bad = t; v.redraw(); }); let bad = '';
    v.right(iconBtn('more', '這張卡帶', () => back(app, id)));
    const sync = () => {
      const x = get(); if (!x) { p.cover('這張卡帶被收掉了', '它存的東西也一起不見了。', { label: '回到架上', onclick: () => v.close() }); v.title('小程式'); return; }
      v.title(x.title, { sub: app.room.title }); const n = x.data.n || 1;
      if (x.state === 'off') { if (off !== true) p.cover('這張卡帶停用中', '內容都還在，重新啟用就能繼續。', mine(app, x) ? { label: '重新啟用', onclick: app.run(() => s.save(id, { state: '' })) } : undefined); off = true; ver = n; return; }
      if (off !== false || n !== ver) { const first = off === null; off = false; ver = n; bad = ''; p.start(); if (!first) app.toast('換成第 ' + n + ' 版了'); } else p.tell();
    };
    v.on(s.on(() => { sync(); v.redraw(); }));
    v.draw(() => [slot(get()?.data.tone), p.node, bad && h('div.forge-oops', { key: 'bad', role: 'status' }, h('p', '有個地方出錯了', h('small', { 'data-no-hans': '' }, bad)), btn('重新開始', () => { bad = ''; v.redraw(); p.start(); }, { small: true }))]);
    queueMicrotask(sync);
  });
}
/** 能改這張卡帶的人：做的人和管理的人 */
export const mine = (app, x) => app.lead || x.author === app.me;

/** 試玩：還沒放上架的程式碼。foot(v) 給底下的按鈕；like＝拿哪一張現在存的東西抄一份來試（新版本要看得懂舊內容），改了也不會動到真的 */
export function bench(app, o, foot) {
  const id = o.like || 'try', me = alias(id, app.me), you = app.room.others[0]?.id, desk = scratch(me, o.seed ? JSON.parse(plain(JSON.stringify(o.seed(me, alias(id, you || app.me))), o.from)) : o.like ? shared(app, id).list() : []);
  return app.push((v) => {
    let bad = ''; v.el.classList.add('forge-play', 'try'); v.title(o.title || '試試看', { sub: '試玩，內容不會留下來' });
    const p = player(app, v, () => ({ code: o.code, title: o.title, desk, id, from: o.from }), (t) => { bad = t; v.redraw(); }); v.on(desk.on(() => p.tell()));
    v.right(iconBtn('refresh', '重新開始', () => { bad = ''; v.redraw(); p.start(); }));
    v.draw(() => [slot(o.tone), p.node, bad && h('div.forge-oops', { key: 'bad', role: 'status' }, h('p', '有個地方出錯了', h('small', { 'data-no-hans': '' }, bad)), o.fix && btn('去改', () => o.fix(bad, v), { small: true }))]);
    v.foot(...foot(v)); queueMicrotask(() => p.start());
  });
}
