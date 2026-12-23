// 聊天頂列下面的一條：正在一起聽、放映中、直播中。點了進去；一起聽可以直接在這裡加入、暫停。
// 自己在別的聊天室聽歌時，這一條也在，點了回到那個聊天室。伺服器還沒更新（MISSING）就什麼都不出現。
import { h, icon, name, avatars, css } from '../social/kit.mjs';
import { rpc, watch, pid } from '../social/net.mjs';

export default function (X) {
  css(import.meta.url, './stage.css');
  let now = null, of = null, stop = null, music = null, off = false;
  const sound = () => (music ||= import('../mini/music-deck.mjs')), alive = (C) => X.S.chat === C;
  let deck = null; document.addEventListener('warmth:listening', () => { sound().then((m) => { deck = m.deckNow(); X.S.chat && X.paintHead(); }); });
  const pull = async (C) => { try { const r = await rpc('stage_now', { p_room: C.id }); if (!alive(C)) return; now = r; of = C.id; if (r.music) sound(); X.paintHead(); } catch (e) { if (e?.code === 'MISSING') { off = true; stop?.stop?.(); } } };
  X.on('open', (C) => { stop?.stop?.(); if (off) return; if (of !== C.id) now = null; stop = watch(['stage'], () => pull(C), { live: 45000, poll: 30000, first: true }); });
  X.on('close', () => { stop?.stop?.(); stop = null; now = null; of = null; });
  const say = (e) => X.fail(e), who = (C, ids) => avatars((ids || []).map((id) => (C.info?.members || []).find((m) => m.id === id) || C.info?.peer && C.info.peer.id === id && C.info.peer || { id }), 22, 3);
  const bar = (o) => h('div.sg-bar', { key: o.key, class: o.key }, h('button.t', { 'aria-label': o.label + '：' + o.title, onclick: o.open }, h('span.g', { class: o.turn && 'turn' }, icon(o.icon)), h('span.x', h('small', o.label), h('b', name(o.title)))), o.who, o.end);
  const live = (C) => {
    const d = deck?.joined ? deck : null, m = of === C.id ? now?.music : null, x = now && of === C.id ? now : {}, out = [];
    if (d && d.room !== C.id) out.push(bar({ key: 'music', icon: 'disc', turn: d.playing, label: '在別的聊天室聽', title: d.track?.title || '音樂台', open: () => X.openRoom(d.room), end: h('button.so-ib', { 'aria-label': '停止聆聽', onclick: () => d.leave() }, icon('x')) }));
    else if (d || m) {
      const on = d ? d.playing : m.on, title = d ? d.track?.title : m.title, here = d ? d.here.map((p) => p.p) : m.here;
      out.push(bar({ key: 'music', icon: 'disc', turn: on, label: d ? (d.own ? '自己聽' : '正在一起聽') : '一起聽・' + here.length + ' 人', title: title || '音樂台', open: () => X.mini('music'), who: who(C, here),
        end: d ? (d.may() || C.info?.kind !== 'direct' ? h('button.so-ib', { 'aria-label': on ? '暫停' : '播放', onclick: () => d.toggle().catch(say) }, icon(on ? 'pause' : 'play')) : null) : h('button.go', { onclick: () => sound().then((q) => q.deck(C.id)).then((q) => q.join()).catch(say) }, '加入') }));
    }
    if (x.cinema && !document.querySelector('.ci-room')) out.push(bar({ key: 'cinema', icon: 'film', label: x.cinema.state === 'play' ? '放映中' : '等候開場', title: x.cinema.title, open: () => X.mini('cinema', x.cinema.id), who: who(C, x.cinema.here), end: icon('chevron-right', 'c') }));
    if (x.live) out.push(bar({ key: 'live', icon: 'radio', label: x.live.by === pid() ? '你正在直播' : '直播中', title: x.live.title, open: () => X.mini('live', x.live.id), who: who(C, [x.live.by]), end: icon('chevron-right', 'c') }));
    return out.length ? h('div.sg-bars', out) : null;
  };
  X.head((C) => live(C));
}
