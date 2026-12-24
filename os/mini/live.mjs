// 直播間：一台紅色的小電視，沒人開台就是黑的；開台的人把鏡頭、畫面或聲音直接傳給群裡的人（最多六個人同時看）。
// 首頁在這裡；開台前與結束之後在 live/pages.mjs；正在播的那一頁在 live/stage.mjs；連線在 live/air.mjs。
import { h, svg, icon, btn, avatar, css, time } from '../social/kit.mjs';
import { minor } from '../social/net.mjs';
import { unlock } from './sync/follow.mjs';
import { canCast, canWatch } from './live/air.mjs';
import { prime } from './live/gear.mjs';
import { frozen } from './sync/play.mjs';

const pages = () => import('./live/pages.mjs'), stage = () => import('./live/stage.mjs');
export const hostOf = (x) => x.data.host || x.author;
export const nameOf = (app, p) => (p === app.me ? '你' : app.room.nameOf(p));
/** 沒寫標題就用主播的名字 */
export const titleOf = (app, x) => x.title || (hostOf(x) === app.me ? '你的直播' : app.room.nameOf(hostOf(x)) + '的直播');
export const onAir = (app) => app.store.list('live', { state: 'on', sort: (a, b) => (b.data.began || 0) - (a.data.began || 0) })[0] || null;
export const past = (app) => app.store.list('live', { state: 'done', sort: (a, b) => (b.data.began || b.made) - (a.data.began || a.made) });
export const says = (s, id) => s.list('say', { parent: id, sort: (a, b) => a.pos - b.pos || a.made - b.made });
/** 能不能開台；不能就說為什麼 */
export const noCast = () => (minor() ? '受保護的帳號不能開台，也不能進直播，留言還是看得到。' : !canCast() ? '這個瀏覽器不能開台。要用 Safari 或 Chrome 打開，網址是 https 開頭才可以。' : '');
/** 看：這一下就是點擊，聲音要現在解鎖 */
export const watch = (ctx, id) => { prime(unlock); return stage().then((m) => m.airPage(ctx, id)).catch((e) => ctx.app.stage.fail(e)); };
export const backstage = (ctx, id) => pages().then((m) => m.backPage(ctx, id)).catch((e) => ctx.app.stage.fail(e));
export const program = (ctx, id) => pages().then((m) => m.donePage(ctx, id)).catch((e) => ctx.app.stage.fail(e));

export default {
  async open(app, item) {
    await css(import.meta.url, './live.css'); const ctx = { app, get locked() { return frozen(app); } }, x = item && app.store.get(item); home(ctx);
    const id = x?.kind === 'live' ? x.id : x?.kind === 'say' ? x.parent : null, y = id && app.store.get(id); if (item && !y) app.toast('那一場已經拿掉了。'); else if (y?.state === 'done') program(ctx, id);
    // 開了頁面卻沒開成的（剛好當掉）：自己的收掉，不要留在別人的清單
    for (const z of app.store.list('live', { state: '' })) if (z.author === app.me && app.store.now() - z.made > 10 * 60000) app.store.drop(z.id).catch(() => {});
  },
  brief(app) { const x = onAir(app); return x ? app.room.nameOf(hostOf(x)) + '正在播' + (x.title ? '：' + x.title : '') : ''; }
};

/** 電視。on＝有人在播 */
function tv(o, ...glass) {
  return h('div.live-tv', { key: 'tv', class: o.on && 'on' }, svg('svg.ant', { viewBox: '0 0 300 74', 'aria-hidden': 'true' }, svg('path', { d: 'M138 74 64 6M162 74 246 14' }), svg('circle', { cx: 63, cy: 5, r: 4 }), svg('circle', { cx: 247, cy: 13, r: 4 }), svg('path.cap', { d: 'M124 74c0-9 11-14 26-14s26 5 26 14z' })),
    h('div.box', h('div.bezel', h('div.glass', h('div.in', ...glass))), h('div.deck', { 'aria-hidden': 'true' }, h('i.slits'), h('i.lamp'), h('i.knob.a'), h('i.knob.b'))), h('i.feet', { 'aria-hidden': 'true' }));
}

function home(ctx) {
  const { app } = ctx, s = app.store;
  app.page((v) => {
    v.el.classList.add('live-view'); v.right(app.more());
    v.draw(() => {
      const x = onAir(app), t = s.now(), list = past(app), no = ctx.locked || noCast(), mine = x && hostOf(x) === app.me, n = x?.data.now || 0, host = x && hostOf(x); v.title('直播間', { sub: app.room.title });
      const days = new Map(); for (const y of list.slice(0, ctx.all ? 300 : 12)) { const k = time.dayKey(y.data.began || y.made); days.set(k, [...(days.get(k) || []), y]); }
      return h('div.live-home', h('div.live-l', tv({ on: !!x }, x ? [h('p.who', avatar(app.room.person(host), 34), h('span', mine ? '你在播' : app.room.nameOf(host))), h('b.t', { 'data-no-hans': '' }, titleOf(app, x)), h('p.w', '開播 ' + (t - (x.data.began || t) < 60000 ? '不到一分鐘' : time.span(t - x.data.began)) + (n ? '，' + n + ' 個人在看' : ''))] : h('p.off', '現在沒有人開台')),
        h('div.live-go', x ? ctx.locked ? null : (mine ? btn('回到直播', () => backstage(ctx, x.id), { kind: 'main', icon: 'radio', block: true }) : minor() || !canWatch() ? null : btn(x.data.now >= 6 ? '人滿了，進去看留言' : '進去看', () => watch(ctx, x.id), { kind: 'main', icon: 'play', block: true })) : no ? null : btn('開台', () => backstage(ctx), { kind: 'main', icon: 'radio', block: true }),
          h('p', x && !ctx.locked ? (minor() ? '受保護的帳號不能進直播。' : !canWatch() ? '這個瀏覽器不能看直播，換 Safari 或 Chrome 打開。' : '畫面直接從' + (mine ? '你的裝置傳出去' : '他的裝置傳過來') + '，最多六個人同時看。') : no || '鏡頭、分享畫面，或只有聲音。最多六個人同時看，不會錄影。'))),
      h('div.live-r', h('div.live-h', h('h2', '節目表'), list.length ? h('span', '一共 ' + list.length + ' 場') : null), list.length ? [[...days].map(([k, xs]) => h('section.live-day', { key: k }, h('h3', time.date(time.fromKey(k)), h('span', time.weekday(time.fromKey(k)))), xs.map((y) => { const c = says(s, y.id).length; return h('button.live-row', { key: y.id, onclick: () => program(ctx, y.id) }, h('time', time.clock(y.data.began || y.made)), h('span', h('b', { 'data-no-hans': '' }, titleOf(app, y)), h('small', { 'data-no-hans': '' }, [...new Set((y.data.hosts || []).map((q) => q.p).concat(hostOf(y)))].map((p) => nameOf(app, p)).join('、') + '，' + time.span(y.data.secs * 1000 || 0))), y.data.shots?.length ? h('i', icon('image', 15), String(y.data.shots.length)) : null, c ? h('i', icon('message', 15), String(c)) : null); }))), list.length > 12 && !ctx.all ? h('div', { key: 'more', style: { textAlign: 'center', marginTop: '8px' } }, btn('全部 ' + list.length + ' 場', () => { ctx.all = true; v.redraw(); }, { kind: 'text' })) : null] : h('p.live-none', { key: 'none' }, '播過的會排在這裡，留言也會一起留著。')));
    });
    const tick = setInterval(() => { if (!document.hidden && onAir(app)) v.redraw(); }, 20000); v.on(() => clearInterval(tick));   // lint-ok：開播幾分鐘
  });
}
