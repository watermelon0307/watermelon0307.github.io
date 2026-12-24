// 聊天室跟「一起聽、一起看、直播間」接起來的地方：＋面板的入口、頂列下面「現在誰在聽、誰在播」那一條、聊天裡的電影票。
import { h, svg, avatars, css } from '../social/kit.mjs';
import { hidden, rpc, watch } from '../social/net.mjs';
import { seatName, ticket } from '../mini/cinema/ticket.mjs';

/** 三個小東西：一捲卡帶、一張票、一台電視 */
const THING = {
  music: () => svg('svg.pic', { viewBox: '0 0 44 32', 'aria-hidden': 'true' }, svg('rect.a', { x: 2, y: 3, width: 40, height: 26, rx: 3.5 }), svg('rect.b', { x: 6, y: 7, width: 32, height: 12, rx: 1.5 }), svg('circle.c', { cx: 16, cy: 15.5, r: 4 }), svg('circle.c', { cx: 28, cy: 15.5, r: 4 }), svg('path.d', { d: 'M12 29l2-6h16l2 6' })),
  cinema: () => svg('svg.pic', { viewBox: '0 0 44 32', 'aria-hidden': 'true' }, svg('path.a', { d: 'M3 5h38v7a4 4 0 0 0 0 8v7H3v-7a4 4 0 0 0 0-8z' }), svg('path.d', { d: 'M30 7v18' }), svg('path.e', { d: 'M9 13h15M9 19h10' })),
  live: () => svg('svg.pic', { viewBox: '0 0 44 32', 'aria-hidden': 'true' }, svg('path.d', { d: 'M22 9L14 2M22 9l8-7' }), svg('rect.a', { x: 4, y: 8, width: 36, height: 22, rx: 5 }), svg('rect.b', { x: 8, y: 12, width: 21, height: 14, rx: 3 }), svg('circle.c', { cx: 34.5, cy: 16, r: 2 }), svg('path.e', { d: 'M32.5 21h4M32.5 24h4' }))
};
const SAY = { music: ['在聽', '一起聽'], cinema: ['在看', '進場'], live: ['在直播', '進去看'] };

export default function (X) {
  css(import.meta.url, './onair.css'); css(import.meta.url, '../mini/cinema/ticket.css');
  let on = [], look = null;

  // ---------- 入口 ----------
  for (const k of ['cinema', 'live']) X.act('mini-' + k, () => X.mini(k));
  // 以前的「一起聽歌、一起看片」只能放聊天裡 5 MB 以內的檔案，現在走新的那兩個；發出去過的邀請卡片照樣打得開
  const NEW = { music: 'music', video: 'cinema' }, was = X.act('create-activity', (b) => (NEW[b.dataset.type] ? X.mini(NEW[b.dataset.type]) : was?.(b)));

  // ---------- 現在誰在聽、誰在播 ----------
  X.act('onair', (b) => X.mini(b.dataset.app, b.dataset.app === 'music' ? null : b.dataset.id));
  async function load() {
    const C = X.S.chat; if (!C?.info || X.over.stage || hidden()) return; const r = await rpc('onair', { p_room: C.id }); if (X.S.chat !== C) return;
    if (JSON.stringify(r.on) !== JSON.stringify(on)) { on = r.on; X.paintHead(); } await new Promise((ok) => setTimeout(ok, 2000));   // 畫板那種一秒好幾筆的，不用每一筆都問
  }
  X.on('open', () => { look = watch(['mini'], load, { live: 60000, poll: 20000, first: true }); }); X.on('close', () => { look?.stop(); look = null; on = []; });
  const back = X.over.open; X.over.open = (fn, o = {}) => back(fn, X.over.stage ? o : { ...o, onClose: () => { o.onClose?.(); look?.now(); } });
  X.head((C) => on.map((x) => {
    const [does, go] = SAY[x.app] || []; if (!does) return null; const me = X.S.me?.id, others = x.with.filter((p) => p !== me), first = x.host || others[0]; if (!first) return null;
    const n = others.length, who = first === me ? '你' : X.memName(first), line = who + (x.app !== 'live' && n > 1 ? '和另外 ' + (n - 1) + ' 個人' : '') + does;
    return h('button.oa', { class: x.app, 'data-a': 'onair', 'data-app': x.app, 'data-id': x.id, 'aria-label': line + (x.title ? '，' + x.title : '') + '，' + go }, THING[x.app](), h('span.x', h('small', { 'data-no-hans': '' }, line), x.title && h('b.so-clip', { 'data-no-hans': '' }, x.title)), avatars((x.app === 'live' ? x.with.filter((p) => p !== x.host) : others).map((p) => C.mem[p]).filter(Boolean).map((m) => ({ id: m.id, nickname: X.memName(m.id), avatar: m.avatar })), 22, 3), h('i.go', go));
  }).filter(Boolean));

  // ---------- 聊天裡的電影票 ----------
  X.act('ticket-open', (b) => X.mini('cinema', b.dataset.item));
  X.card('card:ticket', (m) => { const c = m.meta?.card; return c ? h('button.oa-ticket', { 'data-a': m.pending ? 'noop' : 'ticket-open', 'data-menu': '1', 'data-id': m.id, 'data-item': c.id, 'aria-label': '電影票：' + (c.title || '還沒決定片子') }, ticket({ id: c.id, title: c.title, house: '一起看', due: Date.parse(c.due) || null, blank: '點開劃位', small: true, foot: c.seat && (m.pending || X.isMine(m) ? '你' : X.memName(m.sender)) + '坐 ' + seatName(c.seat) })) : null; });
}
