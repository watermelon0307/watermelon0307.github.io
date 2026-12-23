// 名片：看一個人、加好友。搜尋、掃碼、群成員、朋友圈、邀請連結都開到這一頁。
//   openPerson(stage, { person })            已經有摘要（lookup、search 回來的 person）
//   openPerson(stage, { id })                只有編號：群成員、好友
//   openPerson(stage, { by: 'invite', key }) 從邀請碼、好友碼、名片卡片
import { h, icon, btn, iconBtn, avatar, row, list, section, field, area, input, chips, switchRow, empty, waiting, broken, nameOf, name, tag, time } from './kit.mjs';
import { rpc, pid, cache } from './net.mjs';

export const SOURCE = { handle: '虹信號', uid: 'UID', phone: '手機號碼', code: '好友碼', qr: '二維碼', invite: '邀請連結', member: '群聊', group: '群聊', card: '名片分享', meet: '面對面', name: '暱稱搜尋', talk: '陌生訊息' };
export const sourceText = (s) => (s?.by ? '透過' + (SOURCE[s.by] || '好友碼') + (s.ref ? (s.by === 'member' || s.by === 'group' ? '「' + s.ref + '」' : '（' + s.ref + '）') : '') : '');
export const MOODS = { study: ['book-open', '學習中'], game: ['gamepad', '遊戲中'], busy: ['ban', '忙碌'], rest: ['moon', '休息'], work: ['laptop', '工作中'], music: ['headphones', '聽歌中'], read: ['book', '看書中'], travel: ['plane', '旅行中'], custom: ['smile', ''] };
export const moodText = (m) => (m ? [m.emoji, m.text || MOODS[m.key]?.[1]].filter(Boolean).join(' ') : '');

/** 名片上半部：頭像、名字、虹信號、個性簽名。自己的名片、別人的名片、我的二維碼都用這一塊 */
export function hero(p, { stage, size = 88 } = {}) {
  return h('div.sc-hero', { key: 'hero' }, avatar(p, size), h('h2.nm', name(nameOf(p))),
    p.remark && p.nickname !== p.remark && h('span.sub', '暱稱：', name(p.nickname)),
    p.handle && h('button.id', { 'aria-label': '複製虹信號', onclick: async () => { try { await navigator.clipboard.writeText(p.handle); stage?.toast('虹信號複製好了'); } catch { stage?.toast('複製不了，請長按選取'); } } }, '虹信號', name(p.handle), icon('copy')),
    p.mood && h('div', { style: { marginTop: '10px' } }, tag(moodText(p.mood), { quiet: true })), p.sign && h('p.sg', { 'data-no-hans': '' }, p.sign));
}

/** 送好友申請：驗證訊息、備註、標籤、權限。person.ask 是對方設的驗證問題。成功回傳 { state, room } */
export async function apply(stage, person, { invite } = {}) {
  const f = { note: '', remark: '', answer: '', see_me: true, tags: [] }, mine = cache('contacts').get(), tags = mine?.tags || [], nick = mine?.me?.nickname || ''; let wrong = '';
  const s = stage.sheet({ title: invite?.auto ? '加為好友' : '申請加好友', focus: true, body: () => [
    person.ask && !invite && field(person.ask, input({ value: f.answer, max: 60, placeholder: '寫下你的答案', oninput: (t) => { f.answer = t; } }), { error: wrong, hint: '這是對方設的驗證問題。' }),
    !invite?.auto && field('驗證訊息', area({ value: f.note, max: 60, rows: 2, placeholder: nick ? '我是' + nick : '讓對方知道你是誰', oninput: (t) => { f.note = t; } }), { hint: '對方通過之前，只看得到這句話和你的名片。' }),
    field('備註', input({ value: f.remark, max: 24, placeholder: person.nickname, oninput: (t) => { f.remark = t; } }), { hint: '只有你看得到。' }),
    tags.length > 0 && h('div.so-fld', h('div.lb', '標籤'), chips(tags.map((t) => [t.id, t.name]), f.tags, (v) => { f.tags = v; s.redraw(); }, { multi: true, label: '標籤' })),
    h('div', { style: { margin: '4px calc(-1 * var(--pad))' } }, switchRow({ title: '讓對方看我的動態', on: f.see_me, onchange: (v) => { f.see_me = v; } }))
  ], foot: btn(invite?.auto ? '加為好友' : '送出申請', stage.run(async () => {
    const r = await rpc('apply', { p_user: person.id, p_note: f.note.trim(), p_opts: { answer: f.answer.trim(), remark: f.remark.trim(), tags: f.tags, see_me: f.see_me } });
    if (r.state === 'wrong') { wrong = '答案不對，再想一想。'; s.redraw(); return; }
    if (r.state === 'ask') { person.ask = r.question; s.redraw(); return; }
    s.close(r);
  }), { kind: 'main', block: true }) });
  return s.done;
}
/** 打開和這個人的聊天室：在聊天頁裡就直接換過去，不然開 Link */
export function chat(room) { if (window.WarmthLinkExt) { window.WarmthLinkExt.over.close(); window.WarmthLinkExt.openRoom(room); } else window.WOS.go('Link.html#room=' + room); }

export function openPerson(stage, o = {}) {
  let p = o.person || null, invite = o.invite || null, error = null, gone = '';
  return stage.push((v) => {
    v.title('名片');
    const load = async () => {
      error = null;
      try {
        const r = o.key ? await rpc('lookup', { p_by: o.by || 'auto', p_key: o.key }) : o.person ? null : await rpc('lookup', { p_by: 'member', p_key: o.id });
        if (r && !r.found) gone = r.why || 'none'; else if (r) { p = r.person; invite = r.invite; }
      } catch (e) { error = e; }
      v.redraw();
    };
    const add = async () => {
      const r = await apply(stage, p, { invite }); if (!r) return;
      p = { ...p, state: r.state === 'not_found' ? 'none' : r.state }; v.redraw();
      if (r.state === 'friend') { stage.toast('你們是好友了'); if (r.room) chat(r.room); } else stage.toast(r.state === 'not_found' ? '對方現在不接受好友申請。' : '申請送出了，等對方通過。');
    };
    const accept = stage.run(async () => {
      const q = (await rpc('requests')).incoming.find((x) => x.from.id === p.id); if (!q) throw new Error('這個申請已經處理過了。');
      const r = await rpc('respond', { p_id: q.id, p_accept: true, p_opts: {} }); p = { ...p, state: 'friend' }; v.redraw(); stage.toast('你們是好友了'); if (r.room) chat(r.room);
    });
    const talk = stage.run(async () => chat(await rpc('direct', { p_friend: p.id })));
    const unblock = stage.run(async () => { await rpc('unblock', { p_user: p.id }); p = { ...p, state: 'none' }; v.redraw(); });
    v.draw(() => {
      if (error) return broken(error, load);
      if (gone) return empty({ icon: 'user-x', title: gone === 'gone' ? '這個邀請已經失效' : gone === 'closed' ? '對方沒有開放這個方式' : '找不到這個人', text: gone === 'gone' ? '可能用完了，或超過期限。請對方再給你一個新的。' : gone === 'closed' ? '可以向對方要虹信號或邀請連結。' : '確認一下號碼有沒有打錯。' });
      if (!p) return waiting();
      const me = p.id === pid() || p.state === 'self';
      v.foot(me ? null : p.state === 'friend' ? btn('傳訊息', talk, { kind: 'main', block: true, icon: 'message' }) : p.state === 'pending_in' ? btn('通過驗證', accept, { kind: 'main', block: true })
        : p.state === 'pending_out' ? btn('等對方通過', null, { block: true, disabled: true }) : p.state === 'blocked' ? btn('解除封鎖', unblock, { block: true }) : btn('添加到通訊錄', add, { kind: 'main', block: true, icon: 'user-plus' }));
      return [hero(p, { stage }),
        list(p.mutual != null && !me && row({ title: '共同好友', value: p.mutual + ' 位', chevron: false }), row({ title: '個人空間', icon: null, onclick: () => window.WOS.go('Profile.html#u=' + p.id) }), invite?.title && row({ title: '邀請', value: invite.title, chevron: false }))];
    });
    if (!p) load();
  });
}
