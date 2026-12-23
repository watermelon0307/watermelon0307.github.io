// 註銷帳號：先說清楚什麼會消失、朋友那邊還看得到什麼，再把自己當群主的群交出去。
// 真正的刪除交給「帳號與安全」原本的流程（os/account.js：再看一次、輸入驗證碼才會刪），這裡什麼都不刪。
import { h, icon, btn, row, list, section, name, nameOf, waiting, broken, css } from './kit.mjs';
import { rpc, maybe, watch, pid } from './net.mjs';
import { go } from './go.mjs';
import { toAccount } from './safety.mjs';

export async function openClosing(stage) {
  await css(import.meta.url, './account.css');
  return stage.push((v) => {
    v.title('註銷帳號');
    let d = null, err = null, said = '那就週六見';   // said＝群裡說過的話之後在別人那邊的樣子，找得到就用自己真的說過的
    const groups = new Map(), told = new Map();     // 我當群主的群；told＝在這一頁處理好的，留在原位寫著現在是誰的
    const mine = () => [...groups.values()].filter((g) => !told.has(g.room));
    const load = async () => {
      try {
        d = await rpc('farewell'); err = null; const now = new Map(d.owned.filter((g) => g.heir).map((g) => [g.room, g]));
        for (const id of groups.keys()) if (!now.has(id) && !told.has(id)) groups.delete(id);
        for (const [id, g] of now) { groups.set(id, g); told.delete(id); }
      } catch (e) { if (d) throw e; err = e; }
      if (v.alive) v.redraw();
    };
    const quote = async () => {
      const g = (await rpc('rooms')).rooms.find((x) => x.kind === 'group'); if (!g) return;
      const m = (await maybe(rpc('history_page', { p_room: g.id }), { rows: [] })).rows.find((x) => x.kind === 'text' && x.sender === pid() && x.body); if (m && v.alive) { said = m.body; v.redraw(); }
    };
    /** 選人接手，或解散。回傳有沒有處理好 */
    const give = async (g) => {
      const others = (await rpc('room', { p_room: g.room })).members.filter((m) => !m.me).sort((a, b) => (b.id === g.heir.id) - (a.id === g.heir.id));
      const l = stage.sheet({ title: g.name + '交給誰', body: [
        list(others.map((m) => row({ key: m.id, person: m, title: name(nameOf(m)), chevron: false, onclick: () => l.close(m) }))),
        h('div.ac-or', list(row({ title: '解散這個群', bad: true, onclick: () => l.close('end') })))] }), to = await l.done;
      if (!to) return false;
      if (to === 'end') {
        if (!await stage.confirm({ title: '解散「' + g.name + '」？', text: '每個人的聊天記錄和小程式都會消失，找不回來。', ok: '解散', danger: true })) return false;
        await rpc('dissolve', { p_room: g.room }); told.set(g.room, '解散了');
      } else { await rpc('owner_set', { p_room: g.room, p_user: to.id }); told.set(g.room, '現在的群主是' + nameOf(to)); }
      await load(); return true;
    };
    const all = stage.run(async () => { for (const g of mine()) if (!await give(g)) break; });
    const part = (key, n, title, text, more) => h('li', { key }, h('b.n', { class: typeof n === 'string' ? 'word' : '' }, String(n)), h('div', h('h2', title), h('p', text), more));
    v.draw(() => {
      if (err) return broken(err, load); if (!d) return waiting();
      const left = mine().length, n = d.groups - d.owned.filter((g) => !g.heir).length;   // 只剩自己的群會跟著刪掉，不算在「說過的話還在」裡
      v.foot(left ? btn('交出 ' + left + ' 個群', all, { kind: 'main', key: 'give' }) : btn('繼續註銷', () => toAccount('delete'), { kind: 'bad', key: 'go' }));
      return h('div.ac-bye',
        h('ul', { key: 'what' },
          d.friends > 0 && part('f', d.friends, '位好友', '他們的通訊錄裡不再有你'),
          d.chats > 0 && part('c', d.chats, '個私聊', '整段記錄消失，對方那邊也是'),
          n > 0 && part('g', n, '個群組', '說過的話還在，名字變成這樣', h('div.ac-ghost', h('span', { 'aria-hidden': 'true' }, icon('user', 18)), h('div', h('small', '已離開的成員'), h('p', { 'data-no-hans': '' }, said)))),
          part('all', '全部', '動態、主頁、名片、坑單、收藏', '照片也一起刪掉，找不回來')),
        h('div.b', { key: 'b' },
          groups.size > 0 && section('你當群主的群', { key: 'own', note: left ? '交出去就算數，之後決定不註銷也不會還回來。' : null }, list([...groups.values()].map((g) => { const now = told.get(g.room); return row({ key: g.room, person: { id: g.room, nick: g.name, avatar: g.avatar }, group: true, title: name(g.name), sub: now || g.n + ' 個人', onclick: now ? null : stage.run(() => give(g)), end: now ? icon('check', 18) : null }); }))),
          section('', { key: 'keep', note: '角色、雲端存檔、會員和虹幣，下一頁會說清楚，也會再確認一次。' }, list(row({ icon: 'download', title: '先留一份給自己', sub: '聊天、動態、名片，存成檔案', onclick: () => go(stage, 'export') })))));
    });
    load(); quote().catch(() => {}); v.on(watch(['list'], load).stop);
  });
}
