// 一起玩：＋面板的那一格打開選單，挑一個就發邀請卡；對方按「加入」直接進同一間。
//   你畫我猜   開一間房（warmth_link_party_*），卡片是 card:game
//   雙人合作   Play.html 的四款，卡片是 activity/play；霧港調查社是 activity/casebook —— 卡片都由原本的伺服器函式發，這裡只管長相
//   小程式     直接在這個聊天室裡玩，發的是小程式卡片
// 一定要成立的事：只列得真的能跟真人玩的；卡片上有誰、能不能進，一律問伺服器（warmth_link_game_look）；按加入之前不會替任何人做決定。
import { h, icon, btn, row, list, section, chips, avatars, paint, css, svg } from '../social/kit.mjs';
import { rpc, pid, uuid, watch, hidden } from '../social/net.mjs';
await css(import.meta.url, './play.css');

const PLAY = { kitchen: ['潮汐食堂', ['海邊野餐', '港口早市', '燈塔晚班']], farm: ['晴田小舖'], bake: ['月台烘焙屋'], canal: ['引水花園'] };
const CASES = ['第七封潮信', '消失的首映', '玻璃花房的雪'];
// 圖示、人數、多久、一句玩法。only：direct 只在兩個人的聊天、group 只在群組
const GAMES = [
  { id: 'draw', name: '你畫我猜', icon: 'brush', tone: 't3', who: '2–16 人', long: '15 分鐘', line: '一個人畫，其他人搶答。', pick: (d) => ['玩法', [['guess', '經典'], ['quick', '35 秒快畫'], ...(d ? [] : [['classic', '傳話接力']])]], hint: { classic: '傳話接力要 4 個人以上。' } },
  { id: 'kitchen', name: '雙人廚房', icon: 'chef-hat', tone: 't1', who: '2 人', long: '10 分鐘', line: '潮汐食堂：各煮一道菜，一起裝滿港邊的便當。', only: 'direct', pick: () => ['關卡', PLAY.kitchen[1].map((t, i) => [i, t])] },
  { id: 'farm', name: '晴田小舖', icon: 'store', tone: 't2', who: '2 人', long: '10 分鐘', line: '一起種菜，把訂單出完。', only: 'direct' },
  { id: 'bake', name: '月台烘焙屋', icon: 'cake', tone: 't5', who: '2 人', long: '10 分鐘', line: '輪流備料，趕在列車開走前出爐。', only: 'direct' },
  { id: 'canal', name: '引水花園', icon: 'droplets', tone: 't0', who: '2 人', long: '10 分鐘', line: '一起轉動水道，讓花園都喝到水。', only: 'direct' },
  { id: 'case', name: '霧港調查社', icon: 'search', tone: 't7', who: '2–6 人', long: '30 分鐘', line: '每個人拿到不同的線索，說出來一起破案。', lead: true, pick: () => ['案件', CASES.map((t, i) => [i, t])] },
  { id: 'grid', name: '圈圈叉叉', icon: 'hash', tone: 't6', who: '2 人', long: '2 分鐘', line: '等人的時候下一盤。', only: 'direct' },
  { id: 'table', name: '好友戰役', icon: 'map', tone: 't4', who: '2–8 人', long: '長篇', line: '建立戰役、放好角色卡之後，在隊伍裡邀請。', go: 'Table.html' }
];
const ROOMS = [['host', '2 人以上'], ['tacit', '2 人以上'], ['arcade', '2 人以上'], ['farm', '一起照顧'], ['pet', '一起照顧']];
const WORLDS = [['group-isles', '渡星群島', 'map', 't6', '最多 8 人同時在線'], ['group-coast', '新霓市同行', 'map-pin', 't5', '最多 8 人同時在線']];

export default function (X) {
  const W = window.WOS, direct = (C) => C.info.kind === 'direct', friend = (C) => !direct(C) || !!C.info.peer?.friend;
  const fits = (g, C) => (!g.only || (g.only === 'direct') === direct(C)) && (!g.lead || direct(C) || C.info.me?.owner);
  const button = (id) => h('button', { 'data-id': id }), open = (act, id) => X.call(act, button(id));
  const enter = { draw: (c) => W.go('DrawParty.html#join=' + c), play: (id) => open('play-room', id), case: (id) => open('case-room', id) };

  // ---------- 選單 ----------
  X.act('play-menu', async () => {
    const C = X.S.chat; if (!C?.info) return; if (!friend(C)) return X.toast('需要先成為好友');
    X.setPanel(''); const { APPS } = await import('../mini/apps.mjs'); if (X.S.chat !== C) return;
    const stage = X.sheets(), shown = GAMES.filter((g) => fits(g, C)), [first, ...rest] = shown;
    const tap = (fn) => () => { l.close(); fn(); };
    const l = stage.sheet({ title: '一起玩', full: true, body: () => [
      h('button.lp-top', { key: 'top', onclick: tap(() => one(C, first)) }, h('span.lp-art', { 'aria-hidden': 'true' }, sketch()), h('span.x', h('b', first.name), h('small', first.who + '・' + first.long)), icon('chevron-right', 'chev')),
      section('發邀請', list(rest.map((g) => row({ key: g.id, icon: g.icon, tone: g.tone, title: g.name, sub: g.who + '・' + g.long, onclick: tap(() => one(C, g)) })))),
      section('在聊天室裡玩', list(ROOMS.filter(([k]) => APPS[k]).map(([k, who]) => row({ key: k, icon: APPS[k].icon, tone: APPS[k].tone, title: APPS[k].name, sub: who, onclick: tap(() => X.mini(k)) })))),
      !direct(C) && section('一起逛', list(WORLDS.map(([act, name, ic, tone, sub]) => row({ key: act, icon: ic, tone, title: name, sub, onclick: tap(() => X.call(act, button(''))) }))))
    ] });
  });

  function one(C, g) {
    if (g.go) return W.go(g.go); if (g.id === 'grid') return X.call('create-activity', h('button', { 'data-type': 'grid' }));
    const stage = X.sheets(), p = g.pick?.(direct(C)); let at = p ? p[1][0][0] : 0; const nonce = uuid();
    const l = stage.sheet({ title: g.name, body: () => [
      h('p.so-lead', g.line), h('dl.lp-facts', h('div', h('dt', '人數'), h('dd', g.who)), h('div', h('dt', '時間'), h('dd', g.long))),
      p && h('div.so-fld', h('div.lb', p[0]), chips(p[1], at, (v) => { at = v; l.redraw(); }), g.hint?.[at] && h('p.hint', g.hint[at]))
    ], foot: () => [btn('發出邀請', stage.run(async () => { await send(C, g, at, nonce); l.close(); }), { kind: 'main', icon: 'send', block: true })] });
  }
  async function send(C, g, at, nonce) {
    try {
      if (g.id === 'draw') await rpc('game_new', { p_room: C.id, p_mode: at, p_client: 'game-' + nonce });
      else if (g.id === 'case') await rpc('casebook_offer', { p_actor: pid(), p_target: direct(C) ? C.info.peer.id : C.id, p_kind: direct(C) ? 'direct' : 'group', p_story: at, p_nonce: nonce, p_confirm: true });
      else await rpc('play_offer', { p_me: pid(), p_friend: C.info.peer.id, p_mode: g.id, p_layout: at, p_nonce: nonce, p_confirm: true });
    } catch (e) {
      if (!['LINK_PLAY_OPEN', 'LINK_CASE_OPEN'].includes(e.code)) throw e;
      if (await X.sheets().confirm({ title: '已經有一場在進行', text: '先把這一場玩完，或進去結束它，才能再開新的。', ok: '進去看看' })) X.call(g.id === 'case' ? 'case-hub' : 'play-hub', button('')); return;
    }
    if (X.S.chat === C) { C.watcher?.now(); X.toast('邀請已發出'); }
  }

  // ---------- 邀請卡 ----------
  const kind = (m) => (m.kind === 'card' ? 'draw' : m.meta.type === 'casebook' ? 'case' : 'play'), ref = (m) => (m.kind === 'card' ? m.meta.card?.code : m.meta.activity);
  const title = (m) => { const c = m.meta.card; return m.kind === 'card' ? (c?.fam && c.fam !== 'guess' ? '傳話接力' : '你畫我猜') : m.meta.type === 'casebook' ? CASES[m.meta.story] || '霧港調查社' : (PLAY[m.meta.mode] || ['好友遊戲'])[0]; };
  const face = (m) => GAMES.find((g) => g.id === (kind(m) === 'play' ? m.meta.mode : kind(m))) || GAMES[0];
  const live = new Map();   // 聊天室裡看得到的卡片：訊息編號 → { box, m, s（伺服器說的現況）}
  let w = null, timer = 0, busy = false;

  const draw = (m, C, s) => {
    const g = face(m), mine = X.isMine(m), me = pid(), inside = s?.in.includes(me), over = s?.phase === 'over', full = s && s.in.length >= s.most && !inside, later = s?.later || [];
    const who = (s?.in || []).map((id) => C.info.members.find((p) => p.id === id) || { id, nickname: '已離開' });
    const line = !s ? g.who + '・' + g.long : over ? '已經結束' : (s.phase === 'play' ? '進行中・' : '') + who.length + ' 人已加入' + (mine && later.length ? '・' + later.length + ' 人晚點' : '');
    const go = async (e) => {
      const b = e.currentTarget; if (b.getAttribute('aria-busy') === 'true') return; b.setAttribute('aria-busy', 'true');
      try { if (!inside) await join(m); await enter[kind(m)](ref(m)); } catch (x) { X.fail(x); look(); } finally { b.removeAttribute('aria-busy'); }
    };
    // 上半張：只是進去看看，不會替他加入（加入一定是按「加入」）
    const peek = kind(m) !== 'draw' && ref(m) && !over ? { 'data-a': kind(m) + '-room', 'data-id': ref(m), 'aria-label': '打開' + title(m) } : null;
    return [h(peek ? 'button.hd' : 'span.hd', peek, h('span.so-tile', { class: g.tone }, icon(g.icon)), h('span.x', h('small', mine ? '你發出邀請' : X.memName(m.sender) + ' 邀你一起玩'), h('b', title(m)))),
      h('span.st', who.length ? avatars(who, 24, 4) : null, h('i', line)),
      m.id && s && !over ? h('span.go', !inside && !mine && s.phase === 'open' && h('button', { 'aria-pressed': later.includes(me), onclick: () => rpc('game_later', { p_id: m.id, p_on: !later.includes(me) }).then(take, X.fail) }, later.includes(me) ? '已說晚點' : '晚點'),
        h('button.main', { 'data-id': m.meta.activity || m.meta.card?.id, disabled: !!full, onclick: go }, inside ? '進入' : full ? '人滿了' : '加入')) : null];
  };
  async function join(m) {
    if (kind(m) === 'draw') { const r = await rpc('party_join', { p_code: ref(m) }); if (r.state !== 'ok') throw new Error('這個房間已經關閉，請朋友再開一間。'); }
    else if (kind(m) === 'play') await rpc('play_act', { p_game: ref(m), p_rev: 1, p_nonce: uuid(), p_op: 'accept' });
    else { const s = await rpc('casebook_state', { p_game: ref(m) }); await rpc('casebook_act', { p_game: ref(m), p_actor: pid(), p_rev: s.game.rev, p_nonce: uuid(), p_op: 'join', p_value: null, p_confirm: true }); }
  }
  const take = (r) => { const C = X.S.chat; if (!C) return; for (const s of r.games) { const c = live.get(s.id); if (c && JSON.stringify(c.s) !== JSON.stringify(s)) { c.s = s; paint(c.box, draw(c.m, C, s)); } } };
  // 還在等人、進行中的卡片才問；看不到畫面就不問
  async function look() {
    clearTimeout(timer); if (busy || !X.S.chat) return; for (const [id, c] of live) if (!c.box.isConnected && c.at < Date.now() - 4000) live.delete(id);
    const ids = [...live.values()].filter((c) => c.s?.phase !== 'over').map((c) => c.m.id).slice(-20); if (!ids.length) return;
    if (!hidden()) { busy = true; try { take(await rpc('game_look', { p_ids: ids })); } catch (e) { if (e.code === 'MISSING') return; } finally { busy = false; } }
    const fresh = [...live.values()].some((c) => c.s?.phase !== 'over' && Date.now() - Date.parse(c.m.at || 0) < 36e5);
    timer = setTimeout(look, fresh ? 7000 : 45000);
  }
  const card = (m, C) => {
    if (m.kind === 'card' && !m.meta.card?.id) return h('div.lp-card', { 'data-menu': '1' }, h('span.hd', h('span.so-tile.t3', icon('gamepad')), h('span.x', h('b', String(m.body || '一起玩').replace(/^\[一起玩\]\s*/, '')))));
    const old = m.id && live.get(m.id), box = h('div.lp-card', { 'data-menu': '1', tabindex: '-1' }, draw(m, C, old?.s));
    if (m.id) { live.set(m.id, { box, m, s: old?.s, at: Date.now() }); clearTimeout(timer); timer = setTimeout(look, 120); }
    return box;
  };
  X.card('card:game', card); X.card('play', card); X.card('casebook', card);
  X.on('open', () => { w?.stop(); w = watch('game', look); });
  X.on('close', () => { w?.stop(); w = null; clearTimeout(timer); live.clear(); });
}

/** 你畫我猜那張大卡片上的圖：畫到一半的貓和筆，一筆畫線條 */
const sketch = () => svg('svg', { 'data-so': '', viewBox: '0 0 128 92', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
  svg('path', { d: 'M30 62c-5-16-3-32 1-46 7 4 12 8 16 12 8-2.400 16-2.400 24 0 4-4 9-8 16-12 3.500 12 4.500 21 3.500 30' }), svg('path', { d: 'M47 45v4.500M71 45v4.500M57 56c1.500 2 3.500 2 4.500 0 1 2 3 2 4.500 0' }),
  svg('path', { d: 'M26 48l-13-3M26 55l-13 2.500', opacity: .5 }), svg('path', { d: 'M30 62c5 9 15 14 28 14.500', 'stroke-dasharray': '1 6' }), svg('path', { d: 'M106 40l9 9-32 32-13 4 4-13zM99 47l9 9' }));
