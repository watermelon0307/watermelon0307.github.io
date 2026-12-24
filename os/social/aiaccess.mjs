// AI 權限中心：哪些聊天室讓 AI 讀我說的話、從哪一天起、拿來做什麼，一項一項都能收回。
// 只管我自己說的話；別人同意了什麼不顯示，也改不到。在聊天室裡按過的同意都會出現在這裡（warmth_link_ai_mine）。
import { h, avatar, name, btn, toggle, empty, waiting, broken, css, time } from './kit.mjs';
import { rpc, watch } from './net.mjs';
import { FEATURES } from './actions.mjs';

const label = (it) => (it.key !== 'guest' ? FEATURES[it.key]?.[0] || it.key : it.names?.length ? '角色 ' + it.names.join('、') : '角色來賓');

export async function openAccess(stage) {
  await css(import.meta.url, './account.css');
  return stage.push((v) => {
    v.title('AI 權限中心');
    // 收回的那幾項留在原地：看得到剛剛關了什麼，也還能照原本的範圍打開
    const rooms = new Map(); let ready = false, err = null, tick = 0;
    const items = () => [...rooms.values()].flatMap((r) => [...r.items.values()].map((it) => ({ ...it, room: r.room }))), on = () => items().filter((x) => x.on);
    const take = (r) => {
      const live = new Set();
      for (const x of r.rooms) {
        const at = rooms.get(x.room) || { items: new Map() }; rooms.set(x.room, Object.assign(at, { room: x.room, name: x.name, from: x.from, who: { id: x.peer || x.room, nick: x.name, avatar: x.avatar }, group: x.kind === 'group' }));
        for (const f of [...x.features.map((f) => ({ key: f.feature, since: f.since })), ...(x.guest ? [{ key: 'guest', since: x.guest.since, names: x.guest.names }] : [])]) { at.items.set(f.key, { ...f, on: true }); live.add(x.room + f.key); }
      }
      for (const [id, r] of rooms) for (const it of r.items.values()) it.on = live.has(id + it.key);
      ready = true; err = null; v.redraw();
    };
    const load = async () => { const n = ++tick; try { const r = await rpc('ai_mine'); if (v.alive && n === tick) take(r); } catch (e) { if (!v.alive || n !== tick) return; if (ready) throw e; err = e; v.redraw(); } };
    const send = async (list) => { ++tick; const r = await rpc('ai_mine', { p_set: list.map((x) => ({ room: x.room, feature: x.key, on: x.want, since: x.since })) }); if (v.alive) take(r); };
    const all = stage.run(async () => {
      const was = on(), guests = was.some((x) => x.key === 'guest');
      if (guests && !await stage.confirm({ title: '全部收回？', text: '角色要再讀聊天，得回到聊天室重新同意。其他的可以在這裡打開。', ok: '全部收回', danger: true })) return;
      await send(was.map((x) => ({ ...x, want: false })));
      const back = was.filter((x) => x.key !== 'guest');
      stage.toast('全部收回了', { action: back.length ? { label: '復原', run: stage.run(() => send(back.map((x) => ({ ...x, want: true })))) } : null });
    });
    // 讀得到多少：整條是這個聊天室從我加入到現在，填滿的那一段是 AI 讀得到的
    const part = (r, it) => { if (!it.on) return 0; if (!it.since) return 1; const a = Date.parse(r.from), now = Date.now(); return Math.max(.03, Math.min(1, (now - Date.parse(it.since)) / Math.max(1, now - a))); };
    const item = (r, it) => h('div.ac-may', { key: it.key, class: it.on ? '' : 'off' },
      h('span.x', h('b', label(it)), h('small', !it.on ? (it.key === 'guest' ? '收回了，要再開得回聊天室' : '收回了') : it.since ? '從 ' + time.date(it.since) + '起' : '從第一則訊息起')),
      it.key === 'guest' && !it.on ? null : toggle(it.on, (want) => send([{ ...it, room: r.room, want }]), label(it) + '，' + r.name),
      h('i.ac-reach', { 'aria-hidden': 'true' }, h('i', { style: { transform: `translateX(${(1 - part(r, it)) * 100}%)` } })));
    v.draw(() => {
      const n = [...rooms.values()].filter((r) => [...r.items.values()].some((x) => x.on)).length;
      v.foot(n ? btn('全部收回', all, { key: 'all' }) : null);
      if (err) return broken(err, load);
      if (!ready) return waiting();
      if (!rooms.size) return empty({ icon: 'eye-off', title: '沒有任何 AI 能讀你的聊天', text: '要用聊天摘要或翻譯官時，會先問你。' });
      // 寬螢幕分兩欄，哪一欄短就放哪一欄；手機上照原本的順序（order）
      const cols = [[], []], tall = [0, 0];
      [...rooms.values()].forEach((r, i) => { const k = tall[1] < tall[0] ? 1 : 0; tall[k] += r.items.size + 1; cols[k].push(h('section.so-card.ac-room', { key: r.room, style: { order: i }, 'aria-label': r.name }, h('header', avatar(r.who, 40, { group: r.group }), h('h2.so-clip', name(r.name))), [...r.items.values()].map((it) => item(r, it)))); });
      return [
        h('div.ac-say', { key: 'say', role: 'status' }, n ? [h('b', String(n)), h('p', '個聊天室', h('br'), '讓 AI 讀你說的話')] : h('p', '現在沒有任何 AI', h('br'), '能讀你的聊天')),
        h('div.ac-rooms', { key: 'rooms' }, cols.map((c, i) => h('div', { key: i }, c))),
        h('p.ac-fine', { key: 'fine' }, '收回之後就讀不到了。已經整理好的內容會留著。')
      ];
    });
    load(); v.on(watch(['ai', 'list'], load).stop);
  });
}
