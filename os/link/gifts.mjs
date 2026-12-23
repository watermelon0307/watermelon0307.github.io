// 虛擬禮物：從＋面板送、在聊天裡拆開、回一句話、收進「收到的禮物」。伺服器在 20270426_warmth_link_gifts.sql，圖在 gift-art.mjs。
// 全部免費，每天五份，由伺服器數。附的話只有送的人和收的人看得到，所以不放在卡片裡，要另外問（gift_look）。
//   openGifts(stage, { user })   收到的禮物（go 的 'gifts'）；給 user 就是看好友的
import { h, icon, btn, iconBtn, textBtn, name, nameOf, avatar, field, input, list, section, switchRow, empty, waiting, broken, time, css } from '../social/kit.mjs';
import { rpc, watch, uuid, prefs } from '../social/net.mjs';
import { contacts, pickFriends, sendCard } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { KINDS, giftName, art, wrap } from './gift-art.mjs';
await css(import.meta.url, './gifts.css');

const plain = (k) => giftName(k).replace(/^一(杯|顆|張|朵|把|個|彎|枚|盞|塊|株|艘|雙|架|首)/, ''), GONE = '已註銷的帳號';
const seenGifts = new Map(), known = (g) => { seenGifts.delete(g.id); seenGifts.set(g.id, g); if (seenGifts.size > 400) seenGifts.delete(seenGifts.keys().next().value); return g; };

// 檢舉附的話或回謝：聊天裡那則訊息沒有這些字，要用禮物的編號檢舉，管理員才看得到
const tell = (stage, id, user, label) => go(stage, 'report', { user, kind: 'gift', ref: id, name: label });
/** 看一份禮物：還沒拆的先拆（紙包打開，東西自己畫出來），下面是附的話與回謝。from＝誰送的（顯示用）；o.report 有給才有檢舉 */
function openBox(stage, g, from, o = {}) {
  let now = g, busy = false, said = '', fresh = false;
  const s = stage.sheet({ title: '禮物', right: o.report && iconBtn('flag', '檢舉', () => { s.close(); o.report(); }), body: () => (!now.opened && now.forme
    ? h('div.gf-stage', { key: 'shut' }, h('button.gf-box', { 'aria-label': '拆開禮物', class: busy && 'go', disabled: busy, onclick: stage.run(pull) }, wrap()), h('p.gf-to', name(from), ' 送給你'))
    : h('div.gf-stage', { key: 'open', class: fresh && 'fresh' }, art(g.kind, { draw: fresh, move: true }), h('h3', giftName(g.kind)), now.note && h('p.gf-note', { 'data-no-hans': '' }, now.note),
      h('small', now.mine ? (now.opened ? '已拆開' : '等對方拆開') : now.forme ? [name(from), '・', time.day(g.at)] : '已拆開'),
      now.thanks && h('p.gf-back', h('span', now.mine ? '對方的回謝' : '我的回謝'), h('b', { 'data-no-hans': '' }, now.thanks)),
      now.forme && !now.thanks && o.friend !== false && h('div.gf-thank', h('input.so-in1', { maxlength: 60, placeholder: '回一句謝謝', 'aria-label': '回謝', oninput: (e) => { const had = !!said.trim(); said = e.target.value; if (had !== !!said.trim()) s.redraw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) say().catch((x) => stage.fail(x)); } }), btn('送出', stage.run(say), { kind: 'main', disabled: !said.trim() })))) });
  const foot = () => s.foot(!now.opened && now.forme && btn('拆開', stage.run(pull), { kind: 'main', block: true, disabled: busy }));
  async function pull() {
    if (busy || now.opened) return; busy = true; s.redraw(); foot();
    try { const [r] = await Promise.all([rpc('gift_open', { p_id: g.id }), new Promise((ok) => setTimeout(ok, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 760))]); now = known({ ...now, ...r }); fresh = true; o.done?.(now); } finally { busy = false; s.redraw(); foot(); }
  }
  async function say() { const t = said.trim(); if (!t) return; now = known({ ...now, ...await rpc('gift_thank', { p_id: g.id, p_text: t }) }); fresh = false; o.done?.(now); s.redraw(); }
  foot(); return s;
}

/** 收到的禮物；給 user 就是看好友的（對方打開了才有，只有種類與數量） */
export function openGifts(stage, { user } = {}) {
  return stage.push((v) => {
    let d = null, err = null, more = false; v.title('收到的禮物');
    const load = async () => { try { d = await rpc('gifts', { p_user: user || null }); d.list?.forEach(known); more = d.list?.length === 60; err = null; } catch (e) { err = e; } v.redraw(); };
    const next = stage.run(async () => { const r = await rpc('gifts', { p_user: null, p_before: d.list.at(-1).at }); r.list.forEach(known); d.list.push(...r.list); more = r.list.length === 60; v.redraw(); });
    const drop = async (g) => { await rpc('gift_drop', { p_id: g.id }); d.list = d.list.filter((x) => x !== g); v.redraw(); stage.toast('已移除', { action: { label: '復原', run: async () => { try { await rpc('gift_drop', { p_id: g.id, p_on: false }); await load(); } catch (e) { stage.fail(e); } } } }); };
    const who = (g) => (g.from ? nameOf(g.from) : GONE);
    const show = (g) => { const s = openBox(stage, g, who(g), { friend: !!g.friend, report: g.from && (() => tell(stage, g.id, g.from.id, who(g))), done: (x) => { Object.assign(g, x); v.redraw(); } }); return s; };
    v.draw(() => {
      if (!d) return err ? broken(err, load) : waiting();
      if (user) return d.kinds.length ? h('div.gf-shelf', d.kinds.map((x) => h('div.gf-it', { key: x.kind }, art(x.kind), h('b', plain(x.kind)), h('small', x.n + ' 份')))) : empty({ icon: 'gift', title: d.show ? '還沒有禮物' : '對方未公開' });
      return [d.list.length ? h('div.gf-shelf', { key: 'all' }, d.list.map((g) => h('div.gf-it', { key: g.id }, h('button', { 'aria-label': (g.opened ? giftName(g.kind) : '還沒拆的禮物') + '，' + who(g), onclick: () => show(g) }, g.opened ? art(g.kind) : wrap(), h('b', g.opened ? plain(g.kind) : '還沒拆'), h('small', name(who(g)))),
          h('button.gf-dots', { 'aria-label': '更多', onclick: (e) => stage.menu(e.currentTarget, [g.from && { icon: 'flag', label: '檢舉', run: () => tell(stage, g.id, g.from.id, who(g)) }, { icon: 'trash', label: '移除', bad: true, run: () => drop(g).catch((x) => stage.fail(x)) }]) }, icon('ellipsis', 16)))))
          : empty({ icon: 'gift', title: '還沒有收到禮物', action: { label: '送好友一份', onclick: stage.run(() => sendTo(stage)) } }),
        more && h('p.gf-more', textBtn('載入更多', next)),
        section('隱私', { key: 'may' }, list(switchRow({ title: '好友可見', sub: '僅顯示種類與數量', on: d.show, onchange: async (on) => { await prefs.set('gifts', { show: on }, 0); d.show = on; } })))];
    });
    v.on(watch(['gift'], load, { first: true }).stop);
  });
}
/** 不在聊天室裡：先挑一位好友，再送到兩個人的聊天 */
async function sendTo(stage) {
  const [id] = await pickFriends(stage, { title: '送給', one: true }) || []; if (!id) return;
  const { room } = await rpc('direct', { p_friend: id });
  await pickGift(stage, { send: async (c) => { await sendCard(room, c, '[禮物] 一份小禮物'); stage.toast('已送出'); } });
}

/** 挑一份、寫一句、送出。people＝群組裡可以送的人（給了才要挑）；send(卡片)；mine＝打開收到的禮物 */
async function pickGift(stage, { people, send, mine }) {
  let kind = 'tea', to = people?.length === 1 ? people[0].id : '', d = null, err = null, note = '';
  const load = async () => { try { d = await rpc('gifts'); err = null; } catch (e) { err = e; } s.redraw(); foot(); };
  const s = stage.sheet({ title: '虛擬禮物', right: mine && textBtn('收到的', () => { s.close(); mine(); }), body: () => (err && !d ? broken(err, load) : people && !people.length ? empty({ small: true, icon: 'gift', title: '這裡沒有你的好友', text: '僅能送給好友。' }) : [
    h('div.gf-pick', { role: 'radiogroup', 'aria-label': '選一份禮物' }, KINDS.map(([k]) => h('button', { key: k, role: 'radio', 'aria-checked': k === kind, class: k === kind && 'on', onclick: () => { kind = k; s.redraw(); } }, art(k), h('span', plain(k))))),
    people?.length > 1 && field('送給', h('div.gf-who', people.map((p) => h('button', { key: p.id, 'aria-pressed': p.id === to, onclick: () => { to = p.id; s.redraw(); foot(); } }, avatar(p, 44), name(nameOf(p), { class: 'so-clip' }))))),
    h('div.gf-note-in', input({ value: note, max: 60, placeholder: '附一句話', label: '附一句話', raw: true, oninput: (t) => { note = t; } }))]) });
  const foot = () => { const none = d && d.left <= 0; s.foot(!(people && !people.length) && !(err && !d) && btn(none ? '今天送完了' : d ? '送出・今天還有 ' + d.left + ' 份' : '送出', stage.run(async () => { await send({ t: 'gift', id: uuid(), kind, note: note.trim(), ...(to ? { to } : {}) }); s.close(); }), { kind: 'main', block: true, disabled: !d || none || !!(people && !to) })); };
  foot(); load(); return s;
}

export default function (X) {
  const { S } = X, want = new Set(), said = new Set(); let t = 0;
  // 卡片要另外問現在怎麼樣（拆了沒、附了什麼）；畫面上的一起問
  const ask = (id) => { want.add(id); clearTimeout(t); t = setTimeout(flush, 60); };
  async function flush() {
    const C = S.chat, ids = [...want].slice(0, 60); ids.forEach((x) => want.delete(x)); if (!C) { want.clear(); return; }
    try {
      const r = await rpc('gift_look', { p_ids: ids }); r.forEach(known); ids.forEach((x) => { said.add(x); if (!r.some((g) => g.id === x)) seenGifts.delete(x); });
      if (S.chat === C) for (const m of C.msgs) if (ids.includes(m.meta?.card?.id)) X.touch(m);
    } catch { /* 沒網路：卡片先照原樣，回來時再問 */ }
    if (want.size) t = setTimeout(flush, 60);
  }
  X.giftOpen = (id) => !!seenGifts.get(id)?.opened;   // 長圖要知道該畫紙包還是裡面的東西
  X.on('open', () => { said.clear(); want.clear(); });
  X.L.listen?.((topic) => { if ((topic === 'gift' || topic === 'sync') && S.chat) for (const m of S.chat.msgs) if (m.meta?.card?.t === 'gift' && !seenGifts.get(m.meta.card.id)?.thanks) ask(m.meta.card.id); });

  X.salt((m) => { if (m.meta?.card?.t !== 'gift') return ''; const g = seenGifts.get(m.meta.card.id); return g ? 'g' + (g.opened ? 1 : 0) + (g.thanks ? 't' : '') : said.has(m.meta.card.id) ? 'gx' : ''; });
  X.card('card:gift', (m, C) => {
    const c = m.meta.card, g = seenGifts.get(c.id), lost = !g && !!m.id && said.has(c.id), mine = m.pending || X.isMine(m), open = !!g?.opened, show = open || mine;
    if (!g && !lost && m.id) ask(c.id);
    const me = X.L.me()?.id, to = c.to === me ? '你' : c.to ? (C.mem?.[c.to] ? X.memName(c.to) : c.to_name || '對方') : '對方', group = C.info?.kind === 'group' || C.info?.kind === 'thread', note = g?.note || (m.pending && c.note) || '';
    const title = show ? giftName(c.kind) : group && to !== '你' ? '給' + to + '的禮物' : '一份小禮物';
    const line = lost ? '已收回' : show && note ? note : open ? (mine ? to + '拆開了' : '已拆開') : mine ? '等' + to + '拆開' : g && !g.forme ? '還沒拆開' : '拆開看看';
    return h('button.lk-c.gf-card', { 'data-menu': '1', class: [lost && 'gone', open && 'open'], disabled: !g, 'aria-label': title + '，' + line,
      onclick: () => { const x = seenGifts.get(c.id) || g; if (!x.opened && !x.forme && !x.mine) return; const said_ = x.forme ? m.sender : x.mine && x.thanks ? c.to : null; openBox(X.sheets(), { ...x, at: x.at || m.at }, X.memName(m.sender), { report: said_ && (() => X.over.open((stage) => tell(stage, c.id, said_, X.memName(said_)))), done: () => X.touch(m) }); } },
      h('span.gf-pic', show ? art(c.kind) : wrap()), h('b', { 'data-no-hans': '' }, title), h('span.gf-line', { 'data-no-hans': '' }, line), g?.thanks && h('span.gf-re', { 'data-no-hans': '' }, icon('reply', 14), h('span', g.thanks)));
  });
  X.act('gift-new', async () => {
    const C = S.chat; if (!C?.info) return; X.setPanel(''); let people = null;
    if (C.info.kind !== 'direct') { const mine = new Set((await contacts()).friends.map((f) => f.id)); if (S.chat !== C) return; people = Object.values(C.mem || {}).filter((p) => !p.me && mine.has(p.id) && !p.blocked).map((p) => ({ ...p, nickname: X.memName(p.id), remark: '' })); }
    pickGift(X.sheets(), { people, mine: () => X.over.open((stage) => openGifts(stage)), send: async (card) => { if (S.chat === C) X.queue('card', '[禮物] 一份小禮物', { card }); } }).catch(X.fail);
  });
}
