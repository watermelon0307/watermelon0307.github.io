// 名片：看一個還不是好友的人、加好友。搜尋、掃碼、群成員、朋友圈、邀請連結都開到這一頁；已經是好友就帶到好友頁。
//   openPerson(stage, { person })            已經有摘要（lookup、search 回來的 person）
//   openPerson(stage, { id })                只有編號：群成員、好友
//   openPerson(stage, { by: 'invite', key }) 從邀請碼、好友碼、名片卡片
import { h, icon, btn, avatar, field, area, input, empty, waiting, broken, nameOf, name, tag, tone } from './kit.mjs';
import { rpc, me, pid, minor, watch, cache } from './net.mjs';
import { go } from './go.mjs';
import { style, stamp, book, newcomer, filled } from './people.mjs';

export const SOURCE = { handle: '虹信號', uid: 'UID', phone: '手機號碼', code: '好友碼', qr: '二維碼', invite: '邀請連結', member: '群聊', group: '群聊', card: '名片分享', meet: '面對面', name: '暱稱搜尋', talk: '陌生訊息', again: '以前的好友', match: '同好匹配' };
export const sourceText = (s) => (s?.by ? '透過' + (SOURCE[s.by] || '好友碼') + (s.ref ? (s.by === 'member' || s.by === 'group' ? '「' + s.ref + '」' : '（' + s.ref + '）') : '') : '');
export const MOODS = { study: ['book-open', '學習中'], game: ['gamepad', '遊戲中'], busy: ['ban', '忙碌'], rest: ['moon', '休息'], work: ['laptop', '工作中'], music: ['headphones', '聽歌中'], read: ['book', '看書中'], travel: ['plane', '旅行中'], custom: ['smile', ''] };
export const moodText = (m) => (m ? [m.emoji, m.text || MOODS[m.key]?.[1]].filter(Boolean).join(' ') : '');
export const copyHandle = async (stage, handle) => { try { await navigator.clipboard.writeText(handle); stage?.toast('虹信號複製好了'); } catch { stage?.toast('複製不了，請長按選取'); } };

/** 名片上半部（置中）：我的二維碼那一張用的 */
export function hero(p, { stage, size = 88 } = {}) {
  return h('div.sc-hero', { key: 'hero' }, avatar(p, size), h('h2.nm', name(nameOf(p))),
    p.remark && p.nickname !== p.remark && h('span.sub', '暱稱：', name(p.nickname)),
    p.handle && h('button.id', { 'aria-label': '複製虹信號', onclick: () => copyHandle(stage, p.handle) }, '虹信號', name(p.handle), icon('copy')),
    p.mood && h('div', { style: { marginTop: '10px' } }, tag(moodText(p.mood), { quiet: true })), p.sign && h('p.sg', { 'data-no-hans': '' }, p.sign));
}

/** 送好友申請：驗證訊息、備註、標籤、權限。person.ask 是對方設的驗證問題。成功回傳 { state, room } */
export async function apply(stage, person, { invite } = {}) {
  const f = { note: '', remark: '', answer: '', see_me: false, tags: [], folder: null }; let wrong = '';
  const s = stage.sheet({ title: invite?.auto ? '加好友' : '好友申請', focus: true, body: () => [
    person.ask && !invite && field(person.ask, input({ value: f.answer, max: 60, placeholder: '輸入答案', oninput: (t) => { f.answer = t; } }), { error: wrong }),
    !invite?.auto && field('驗證訊息', area({ value: f.note, max: 60, rows: 2, placeholder: '介紹一下自己', oninput: (t) => { f.note = t; } })),
    field('備註', input({ value: f.remark, max: 24, placeholder: person.nickname, oninput: (t) => { f.remark = t; } })), newcomer(stage, f, () => s.redraw())
  ], foot: btn(invite?.auto ? '加好友' : '送出申請', stage.run(async () => {
    const { note, ...o } = f, r = await rpc('apply', { p_user: person.id, p_note: note.trim(), p_opts: filled({ ...o, answer: o.answer.trim(), remark: o.remark.trim() }) });
    if (r.state === 'wrong') { wrong = '答案不正確'; s.redraw(); return; }
    if (r.state === 'ask') { person.ask = r.question; s.redraw(); return; }
    s.close(r);
  }), { kind: 'main', block: true }) });
  return s.done;
}
/** 打開和這個人的聊天室：在聊天頁裡就直接換過去，不然開 Link */
export function chat(room) { if (window.WarmthLinkExt) { window.WarmthLinkExt.over.close(); window.WarmthLinkExt.openRoom(room); } else window.WOS.go('Link.html#room=' + room); }

const FOUND = { handle: '用虹信號找到', uid: '用 UID 找到', phone: '用手機號碼找到', code: '用好友碼找到', qr: '用二維碼找到', meet: '面對面', name: '搜尋暱稱找到', invite: '打開了對方的邀請', card: '從朋友推薦的名片', member: '一起在群聊裡', match: '同好匹配' };
const STATE = { none: '還不是好友', pending_out: '申請送出了', pending_in: '想加你為好友', blocked: '你封鎖了對方', self: '這是你' };
const WHY = { gone: ['邀請失效了', '請對方再給一個新的。'], closed: ['對方沒有開放這個方式', '可以請對方給你邀請連結。'], none: ['找不到這個人', '檢查一下號碼。'] };

export async function openPerson(stage, o = {}) {
  await style();
  const pal = o.person?.id || o.id; if (!o.stay && pal && (o.person?.state === 'friend' || book()?.friends.some((f) => f.id === pal))) return go(stage, 'friend', { id: pal });
  return stage.push((v) => {
    let p = o.person || null, invite = o.invite || null, by = o.person ? '' : o.by || (o.id ? 'member' : ''), error = null, gone = '', ask = null, Q = null;
    v.title('名片');
    /** 變成好友了：這一頁換成好友頁 */
    const turn = async () => { if (!v.alive) return; await go(stage, 'friend', { id: p.id }); stage.pop(v); };
    /** 對方寫來的申請：跟「新的朋友」是同一封信 */
    const letter = async () => { if (p.state !== 'pending_in' || ask) return; Q ||= await import('./requests.mjs'); ask = (cache('requests').get() || {}).incoming?.find((x) => x.from.id === p.id) || (await rpc('requests')).incoming.find((x) => x.from.id === p.id) || null; };
    const load = async () => {
      error = null;
      try {
        const r = o.key ? await rpc('lookup', { p_by: o.by || 'auto', p_key: o.key }) : o.person ? null : await rpc('lookup', { p_by: 'member', p_key: o.id });
        if (r && !r.found) gone = r.why || 'none'; else if (r) { p = r.person; invite = r.invite; by = r.by || by; }
        if (p?.state === 'friend' && !o.stay) { await turn(); return; } if (p) await letter();
      } catch (e) { error = e; }
      v.redraw();
    };
    // 對方那邊接受、婉拒、撤回，這裡跟著變。只問關係，不重新找人（找人有次數限制）
    v.on(watch(['list'], async () => { if (!p || p.state === 'self') return; const r = await rpc('friend', { p_friend: p.id }); if (!v.alive) return; const s = r.state === 'gone' ? (r.asked ? 'pending_out' : 'none') : r.state; if (s === 'friend') { await turn(); return; } if (s !== p.state) { p = { ...p, state: s }; await letter(); v.redraw(); } }).stop);

    const joined = async (r, say) => { if (r.state === 'friend') { p = { ...p, state: 'friend' }; stage.toast('你們是好友了', { action: { label: '傳訊息', run: () => chat(r.room) } }); await turn(); } else { p = { ...p, state: r.state === 'not_found' ? 'none' : r.state }; v.redraw(); stage.toast(r.state === 'not_found' ? '對方現在不收好友申請' : say); } };
    const add = stage.run(async () => { const r = await apply(stage, p, { invite }); if (r) await joined(r, '申請送出了'); });
    const yes = stage.run(async () => { if (!ask) { ask = null; await letter(); } if (!ask) { stage.toast('這個申請已經處理過了'); return; } const r = await Q.accept(stage, ask); if (r) await joined(r, '這個申請過期了'); });
    const no = stage.run(async () => { if (ask) await rpc('respond', { p_id: ask.id, p_accept: false, p_opts: {} }); const was = ask; ask = null; p = { ...p, state: 'none' }; v.redraw(); if (was) stage.toast('婉拒了，對方不會知道', { action: { label: '復原', run: () => rpc('respond', { p_id: was.id, p_accept: false, p_opts: { undo: true } }).then(() => { ask = was; p = { ...p, state: 'pending_in' }; v.redraw(); }).catch((e) => stage.fail(e)) } }); });
    const undo = stage.run(async () => { const q = (await rpc('requests')).outgoing.find((x) => x.to.id === p.id && x.kind === 'add' && x.status === 'pending'); if (q) await rpc('request_cancel', { p_id: q.id }); p = { ...p, state: 'none' }; v.redraw(); stage.toast('申請收回了'); });
    const talk = stage.run(async () => { const t = await stage.ask({ title: '傳一句話給 ' + p.nickname, max: 60, multi: true, allowEmpty: false, ok: '送出', placeholder: '先說你是誰' }); if (!t) return; const r = await rpc('apply', { p_user: p.id, p_note: t, p_opts: { talk: true } }); stage.toast(r.state === 'not_found' ? '對方現在不收訊息' : '傳出去了，回覆會在陌生訊息裡', r.state === 'not_found' ? {} : { action: { label: '去看', run: () => go(stage, 'strangers') } }); });
    const free = stage.run(async () => { await rpc('unblock', { p_user: p.id }); p = { ...p, state: 'none' }; v.redraw(); });

    v.draw(() => {
      if (error) { v.foot(); return broken(error, load); }
      if (gone) { v.foot(); const [title, text] = WHY[gone] || WHY.none; return empty({ icon: 'user-x', title, text }); }
      if (!p) { v.foot(); return waiting(); }
      const s = p.id === pid() ? 'self' : p.state || 'none', mine = s === 'pending_out' && me();
      v.foot(s === 'self' || s === 'friend' ? null : s === 'pending_in' ? [btn('婉拒', no, { class: 'fit', kind: 'text' }), btn('接受', yes, { kind: 'main' })] : s === 'pending_out' ? btn('收回申請', undo) : s === 'blocked' ? btn('解除封鎖', free)
        : [p.talk && !minor() && btn('先傳一句話', talk, { kind: 'text', class: 'fit' }), btn('加好友', add, { kind: 'main', icon: 'user-plus' })]);
      return [h('header.pe-head', { key: 'head' }, h('button.av', { 'aria-label': '個人主頁', onclick: () => go(stage, 'home', { user: p.id }) }, avatar(p, 88)),
        h('div.t', h('h2', name(nameOf(p))), nameOf(p) !== p.nickname && h('p', '暱稱 ', name(p.nickname)), p.handle && h('button.id', { onclick: () => copyHandle(stage, p.handle), 'aria-label': '複製虹信號 ' + p.handle }, h('span.so-clip', '虹信號 ', name(p.handle)), icon('copy', 14))), p.sign && h('p.sg', { 'data-no-hans': '' }, p.sign)),
      s === 'pending_in' && ask ? h('article.pe-letter.solo', { key: 'letter', class: tone(p.id) }, h('header', h('div', h('h2', STATE.pending_in), Q.postmark(ask)), stamp(p)), Q.words(ask, p.nickname), h('footer', btn('個人主頁', () => go(stage, 'home', { user: p.id }), { small: true, kind: 'text' })))
      // 還沒寄出的明信片：對方的郵票貼好了，旁邊留一格給我的。送出申請就貼上去，成為好友才會蓋郵戳
      : h('section.pe-card.blank', { key: 'card', class: tone(p.id), 'aria-label': STATE[s] || '' },
        h('div.msg', h('h3', STATE[s] || ''), h('p', invite?.title ? '邀請「' + invite.title + '」' : FOUND[by] || ''), s === 'pending_out' && h('p', '等對方回覆')),
        h('div.adr', h('div.stamps', s === 'self' ? null : mine ? stamp({ ...mine, id: mine.id }) : h('span.pe-slot', { 'aria-hidden': 'true' }), stamp(p)),
          p.mutual != null && s !== 'self' && h('p.ln', { key: 'pals' }, h('span', '共同好友'), h(p.mutual ? 'b' : 'span', p.mutual ? p.mutual + ' 位' : '沒有')),
          h('button.ln', { key: 'home', onclick: () => go(stage, 'home', { user: p.id }) }, h('span', '個人主頁'), icon('chevron-right', 15))))];
    });
    if (!p) load(); else if (p.state === 'pending_in') letter().then(() => v.redraw()).catch(() => {});
  });
}
