// 名片：看一個人、加好友。搜尋、掃碼、群成員、朋友圈、邀請連結、聊天裡的名片都開到這一頁。
//   openPerson(stage, { person })            已經有摘要（lookup、search 回來的 person）
//   openPerson(stage, { id, from? })         只有編號：群成員、好友。from＝{ by:'member', room, ref:'群名' } 時來源記那個群
//   openPerson(stage, { by, key })           by：invite 邀請碼、qr 掃到的、code 好友碼、card 聊天裡那則名片的訊息編號
// 已經是好友就改開好友頁（friend.mjs），正在申請我的就改開那個申請（requests.mjs）。
//
// 一定要成立的事：還沒有互相同意之前，這一頁沒有任何聊天入口；「打招呼」只在對方開放陌生訊息時出現，而且進的是對方的陌生訊息收件箱。
import { h, icon, btn, iconBtn, avatar, avatars, row, list, field, area, input, chips, switchRow, empty, waiting, broken, nameOf, name, tag, copy, css } from './kit.mjs';
import { rpc, pid, minor, cache, maybe, watch } from './net.mjs';
import { mediaURL } from './media.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './person.css');

// ---------- 來源、狀態 ----------
export const SOURCE = { handle: '虹信號', uid: 'UID', phone: '手機號', code: '好友碼', qr: '二維碼', invite: '邀請連結', member: '群聊', group: '群聊', card: '好友推薦', meet: '面對面', name: '暱稱', talk: '陌生訊息', match: '同好匹配', moment: '公開動態' };
/** 好友來源：來自群聊《週末看片會》、來自邀請連結（社團招新）。邀請的備註只有邀請的主人拿得到 */
export const sourceText = (s) => {
  if (!s?.by) return '';
  if (s.by === 'member' || s.by === 'group') return s.ref ? '來自群聊《' + s.ref + '》' : '來自群聊';
  if (s.by === 'card') return s.ref ? '來自' + s.ref + '的推薦' : '來自公開名片';   // 沒有推薦人：從公開的自我介紹卡加的
  if (['handle', 'uid', 'phone', 'name'].includes(s.by)) return '來自' + SOURCE[s.by] + '搜尋';
  return '來自' + (SOURCE[s.by] || '好友碼') + (s.by === 'invite' && s.ref ? '（' + s.ref + '）' : '');
};
export const MOODS = { study: ['book-open', '學習中'], game: ['gamepad', '遊戲中'], busy: ['ban', '忙碌'], rest: ['moon', '休息'], work: ['laptop', '工作中'], music: ['headphones', '聽歌中'], read: ['book', '看書中'], travel: ['plane', '旅行中'], custom: ['smile', ''] };
export const moodText = (m) => (m ? [m.emoji, m.text || MOODS[m.key]?.[1]].filter(Boolean).join(' ') : '');

// ---------- 名片上半部 ----------
const HEX = /^#[0-9a-f]{6}$/i, dead = new Set();   // 讀不到的背景圖：這次不再試
/** 頭像、名字、虹信號、個性簽名。look 是主要名片的樣子：有背景圖就放在上面，主題色是「個性簽名」後面那一小段，沒戴裝扮的頭像框時用名片選的那個框 */
export function hero(p, { stage, size = 76, look } = {}) {
  const img = look?.bg?.img || (typeof look?.bg === 'string' ? look.bg : ''), own = HEX.test(look?.accent || ''), mine = own ? look.accent : avatar.look?.(p.id)?.acc || null;   // 名片沒選主題色就用裝扮的名片色
  const pic = /^[0-9a-f-]{36}$/.test(img) && !dead.has(img) && h('div.ps-cover', { key: 'cover' + img, keep: true, ref: (el) => { if (el.__got) return; el.__got = true; mediaURL(img).then((u) => el.append(h('img', { src: u })), () => { dead.add(img); el.remove(); }); } });
  return [pic, h('div.ps-hero', { key: 'hero', data: own ? null : { acc: p.id }, style: mine ? { '--mine': mine } : null }, avatar(p, size, { frame: look?.frame, dot: p.online }), h('h2.nm', name(nameOf(p))),
    h('div.meta', p.remark && p.nickname !== p.remark && h('span.so-clip', '暱稱：', name(p.nickname)),
      p.handle && h('button.ps-id', { 'aria-label': '複製虹信號 ' + p.handle, onclick: async () => stage?.toast((await copy(p.handle)) ? '已複製虹信號' : '複製不了，請長按選取') }, h('span.so-clip', '虹信號：', name(p.handle)), icon('copy')),
      p.mood && h('span', { style: { marginTop: '6px' } }, tag(moodText(p.mood), { quiet: true }))),
    p.sign && h('div.sg', h('small', '個性簽名'), h('p', { 'data-no-hans': '' }, p.sign)))];
}

// ---------- 送申請、接受時一起填的東西 ----------
const flat = (folders, parent = null, deep = 0) => folders.filter((x) => (x.parent || null) === parent).flatMap((x) => [{ ...x, deep }, ...flat(folders, x.id, deep + 1)]);
/** 備註、標籤、分組、允許查看動態。f 是那張表 { remark, tags, folder, see_me }，改了會叫 redraw */
export function extras(stage, f, person, redraw) {
  const box = cache('contacts'), mine = f.mine ||= box.get() || {}, tags = mine.tags || [], folders = mine.folders || [];
  if (!f.asked) { f.asked = true; import('./share.mjs').then((m) => m.contacts((d) => { f.mine = d; redraw(); })).catch(() => {}); }   // 先用上次的，再更新
  const keep = (k, x) => { f.mine = { ...f.mine, [k]: [...(f.mine[k] || []), x] }; };
  const newTag = stage.run(async () => { const t = await stage.ask({ title: '新標籤', placeholder: '標籤名稱', max: 16, allowEmpty: false }); if (!t) return; const r = await rpc('tag_save', { p_name: t }); if (!tags.some((x) => x.id === r.id)) keep('tags', { id: r.id, name: t }); if (!f.tags.includes(r.id)) f.tags = [...f.tags, r.id]; redraw(); });
  const pickFolder = stage.run(async () => {
    const all = flat(f.mine.folders || []), id = await stage.choose({ title: '分組', value: f.folder || '', items: [{ id: '', title: '不分組' }, ...all.map((x) => ({ id: x.id, title: h('span', { style: { paddingLeft: x.deep * 16 + 'px' } }, name(x.name)) })), { id: '+', title: '新分組', icon: 'folder-plus' }] });
    if (id == null) return; if (id !== '+') { f.folder = id || null; redraw(); return; }
    const t = await stage.ask({ title: '新分組', placeholder: '分組名稱', max: 16, allowEmpty: false }); if (!t) return; const r = await rpc('folder_save', { p_name: t }); keep('folders', { id: r.id, parent: null, name: t }); f.folder = r.id; redraw();
  });
  return [
    field('備註（僅自己可見）', input({ value: f.remark, max: 24, placeholder: person.nickname, raw: true, oninput: (t) => { f.remark = t; } }), { key: 'remark' }),
    h('div.so-fld', { key: 'tags' }, h('div.lb', '標籤'), chips(tags.map((t) => [t.id, name(t.name)]), f.tags, (v) => { f.tags = v; redraw(); }, { multi: true, max: 20, label: '標籤', tail: h('button.so-chip', { key: '+', onclick: newTag }, icon('plus'), '新標籤') })),
    h('div.so-list.flat', { key: 'more', style: { marginTop: '12px' } }, row({ key: 'folder', title: '分組', value: folders.find((x) => x.id === f.folder)?.name || '未分組', onclick: pickFolder }), switchRow({ key: 'see', title: '允許查看動態', on: f.see_me, onchange: (v) => { f.see_me = v; } }))
  ];
}
export const blank = (o) => ({ remark: '', tags: [], folder: null, see_me: false, ...o });
export const optsOf = (f) => ({ remark: f.remark.trim(), tags: f.tags, ...(f.folder ? { folder: f.folder } : {}), see_me: f.see_me });

/** 找人。網站先更新、後端還沒更新時，好友碼與公開暱稱改走舊的查找；old 記著：申請也走舊的，其他還沒有的先收起來 */
export async function seek(by, key) {
  try { return await rpc('lookup', { p_by: by, p_key: key }); } catch (e) {
    const code = key.toUpperCase().replace(/[\s-]/g, '');
    if (e.code !== 'MISSING' || !['auto', 'qr', 'code'].includes(by)) throw e;
    if (/^[2-9A-HJ-NP-Z]{8}$/.test(code)) { const r = await rpc('find', { p_code: code }); return r.found ? { found: true, by: 'code', person: { ...r, id: r.id || '', old: true } } : r; }
    if (by !== 'auto' || /^[+\d\s\-().]+$/.test(key)) throw e;   // 手機號、UID：舊的沒有
    return { found: false, people: (await rpc('search', { p_query: key.slice(0, 36) })).map((p) => ({ ...p, old: true })) };
  }
}
/** 送好友申請：驗證訊息、備註、標籤、分組。person.ask 是對方設的驗證問題。成功回傳 { state, room }，取消是 undefined */
export async function apply(stage, person, { invite, note = '' } = {}) {
  const f = blank({ note, answer: '' }); let wrong = '';
  const s = stage.sheet({ title: invite?.auto ? '加好友' : '好友申請', body: () => [
    person.ask && !invite && field(name(person.ask), input({ value: f.answer, max: 60, placeholder: '輸入答案', oninput: (t) => { f.answer = t; if (wrong) { wrong = ''; s.redraw(); } } }), { key: 'ask', error: wrong }),
    !invite?.auto && field('驗證訊息', area({ value: f.note, max: 60, rows: 2, placeholder: '介紹一下自己', oninput: (t) => { f.note = t; } }), { key: 'note', hint: '申請時僅顯示訊息與名片' }),
    ...(person.old ? [] : extras(stage, f, person, () => s.redraw()))
  ], foot: btn(invite?.auto ? '加好友' : '送出申請', stage.run(async () => {
    if (person.old) { s.close(await (person.code ? rpc('request', { p_code: person.code, p_note: f.note.trim() }) : rpc('request_id', { p_id: person.id, p_note: f.note.trim() }))); return; }
    const r = await rpc('apply', { p_user: person.id, p_note: f.note.trim(), p_opts: { ...optsOf(f), answer: f.answer.trim() } });
    if (r.state === 'wrong') { wrong = '答案不正確'; s.redraw(); return; }
    if (r.state === 'ask') { if (person.ask === r.question) wrong = '請先回答這個問題'; person = { ...person, ask: r.question }; invite = null; s.redraw(); s.body.scrollTop = 0; return; }
    s.close(r);
  }), { kind: 'main', block: true }) });
  return s.done;
}
/** 打開和這個人的聊天室：在聊天頁裡就直接換過去，不然開 Link */
export function chat(room) { if (window.WarmthLinkExt) { window.WarmthLinkExt.over.close(); window.WarmthLinkExt.openRoom(room); } else window.WOS.go('Link.html#room=' + room); }
/** 剛和這個人斷開（刪除、黑名單），而這裡正開著跟他的聊天：那一頁跟著收掉，並在下一頁說一聲，回傳 true */
export function part(id, say) {
  const X = window.WarmthLinkExt; if (!id || X?.S?.chat?.info?.peer?.id !== id) return false;
  X.over.close(true); X.leaveToHome(say); return true;
}
/** 封鎖了一個人：開著的群聊（別頁留著的也算）和這台留著的那幾份，他說過的話都收起來。伺服器本來就不會再給 */
export function hush(id) {
  const all = new Set([window]); try { for (const f of window.top.document.querySelectorAll('iframe')) all.add(f.contentWindow); } catch { /* 單獨開這一頁 */ }
  for (const w of all) try { w.WarmthLinkExt?.dropFrom(id); } catch { /* 別的網域，或那一頁還沒好 */ }
  import('./last.mjs').then((m) => m.last.hush(id)).catch(() => {});
}
/** 收掉這一頁再說一句：疊在聊天室上的那一層跟著收掉時，話由聊天室說 */
export function closing(stage, v, say, result) { const X = window.WarmthLinkExt; v?.close(result); (X && X.over.stage !== stage ? X : stage).toast(say); }
/** 成為好友之後的那句提示：可以直接去聊天 */
export const befriended = (stage, room) => { try { window.top.WarmthNews?.met(room); } catch { /* 單獨開這一頁 */ } stage.toast('你們是好友了', room ? { action: { label: '傳訊息', run: () => chat(room) } } : {}); };   // 自己按的，外殼不用再跳一次（news.mjs）
/** 把名片傳給好友或群聊。自己的，或好友的（對方要開放「可以被推薦」；伺服器會再查一次） */
export async function recommend(stage, p) {
  const { shareCard } = await import('./share.mjs');
  return shareCard(stage, { t: 'person', id: p.id }, '[名片] ' + (p.nickname || ''), { title: '傳送名片' });
}
/** 共同好友的清單 */
export function openMutuals(stage, p, people) {
  const s = stage.sheet({ title: '共同好友', body: () => (people ? h('div.so-list.flat', people.map((x) => row({ key: x.id, person: x, title: name(nameOf(x)), sub: x.handle, onclick: () => { s.close(); openPerson(stage, { id: x.id }); } }))) : waiting()) });
  if (!people) rpc('mutuals', { p_user: p.id }).then((r) => { people = r; s.redraw(); }, (e) => { s.close(); stage.fail(e); });
}

const WHY = {
  gone: ['邀請已失效', '請對方重新分享'], used: ['邀請已用完', '請對方建立新的連結'], expired: ['邀請已過期', '請對方建立新的連結'],
  closed: ['對方未開放此方式', '可改用邀請連結'], apart: ['目前不是好友', '可用邀請連結加好友'], none: ['找不到這個人', '對方可能已更換二維碼或關閉搜尋']
};
/** 找不到、過期、用完、沒開放：各有各的話 */
export const lost = (why, action) => { const [title, text] = WHY[why] || WHY.none; return empty({ key: 'lost', icon: why === 'expired' ? 'hourglass' : ['gone', 'used'].includes(why) ? 'unlink' : 'user-x', title, text, action }); };

let briefs = true;   // 伺服器還沒有自我介紹卡時，問過一次就不再問
const isPal = (id) => !!id && !!cache('contacts').get()?.friends?.some((f) => f.id === id);
/** 好友走好友頁；那個檔案還沒有（舊版快取）就回 null，留在名片 */
async function friendPage(stage, id) { try { const m = await import('./friend.mjs'); return (await m.openFriend(stage, { id })) || null; } catch (e) { console.warn('[social] 好友頁打不開', e); return null; } }

export async function openPerson(stage, o = {}) {
  if (o.person?.state === 'friend' || isPal(o.id)) { const f = await friendPage(stage, o.person?.id || o.id); if (f) return f; }
  let p = o.person || null, invite = o.invite || null, from = o.from || null, error = null, gone = '', look = null, card = null, mutuals = null, hut = false;
  return stage.push((v) => {
    v.title('名片');
    const extra = (q) => {   // 主要名片的樣子、共同好友的頭像：慢一點補上，拿不到就不顯示
      if (q.old) return;
      if (briefs) rpc('card_brief', { p_user: q.id }).then((c) => { if (c && v.alive) { card = c; look = c.look || null; v.redraw(); } }, (e) => { if (e.code === 'MISSING') briefs = false; });
      if (q.id !== pid() && q.state !== 'blocked') import('../den/room.mjs').then((m) => m.open(q.id)).then((x) => { hut = x; if (hut && v.alive) v.redraw(); }, () => {});   // 對方讓我看小窩才有這一列
      if (q.id !== pid() && q.state !== 'blocked') maybe(rpc('peek', { p_user: q.id }), null).then((r) => { if (r?.online && v.alive) { p = { ...p, online: r.online }; v.redraw(); } }, () => {});   // 對方把在線狀態設成「公開」，還不是好友也看得到
      if (q.mutual > 0) maybe(rpc('mutuals', { p_user: q.id }), null).then((r) => { if (r && v.alive) { mutuals = r; v.redraw(); } }, () => {});
    };
    const settle = async () => {   // 換成更合適的那一頁
      if (p.old) return false;
      if (p.state === 'friend') { const f = await friendPage(stage, p.id); if (f && v.alive) stage.pop(v); return !!f; }
      if (p.state === 'pending_in') { try { const m = await import('./requests.mjs'); if (v.alive) await m.showRequest(v, p.id, p); return true; } catch (e) { console.warn('[social]', e); } }
      return false;
    };
    const load = async () => {
      error = null; v.redraw();
      try {
        const r = o.key ? await seek(o.by || 'auto', String(o.key)) : o.person ? null : await rpc('lookup', { p_by: 'member', p_key: o.id + (from?.room ? ':' + from.room : '') });
        if (!v.alive) return;
        if (r && !r.found) gone = r.why || 'none';
        else { if (r) { p = r.person; invite = r.invite; if (!from && ['member', 'card', 'invite', 'moment'].includes(r.by)) from = { by: r.by, ref: r.ref }; } if (!(await settle()) && v.alive) extra(p); }
      } catch (e) { error = e; }
      if (v.alive) v.redraw();
    };
    const add = async () => {
      const r = await apply(stage, p, { invite }); if (!r) return;
      if (r.state === 'not_found') { stage.toast('對方暫不接受申請'); return; }
      p = { ...p, state: r.state }; if (!v.alive) return; v.redraw();
      if (r.state !== 'friend') { stage.toast('申請已送出'); return; }
      befriended(stage, r.room); settle();
    };
    const hi = stage.run(async () => {
      if (await (await import('./requests.mjs')).goOn(stage, p.id)) return;
      const t = await stage.ask({ title: '打招呼', placeholder: '說一句話', max: 60, multi: true, allowEmpty: false, ok: '傳送', hint: '對方回覆前最多傳三句' }); if (!t) return;
      const r = await rpc('apply', { p_user: p.id, p_note: t, p_opts: { talk: true } }); stage.toast(r.state === 'not_found' ? '對方暫不接受訊息' : '已傳送，等對方回覆');
    });
    // 送出申請後常常就停在這一頁等：對方通過了就換成好友頁，過期了換回「加好友」。上面還疊著別頁時先不動，回來再看
    const sent = async () => (await rpc('requests')).outgoing?.find((x) => x.to.id === p.id && x.kind === 'add');
    const follow = async () => {
      const wait = () => v.alive && p?.state === 'pending_out' && !p.old && stage.top === v && !stage.layers.length; if (!wait()) return;
      const q = await sent(); if (!wait() || !q || q.to.state === 'pending_out') return;
      p = { ...p, state: q.to.state }; if (p.state === 'friend') stage.toast('對方通過了申請'); else if (p.state === 'none') stage.toast('申請已過期'); if (!(await settle()) && v.alive) v.redraw();
    };
    const undo = stage.run(async () => {
      const q = await sent(); if (q && q.status !== 'pending') return follow();
      if (q && (await rpc('request_cancel', { p_id: q.id })).canceled === 0) return follow();   // 按下去的同時對方剛好通過了
      p = { ...p, state: 'none' }; v.redraw(); stage.toast('申請已撤回');
    });
    const unblock = stage.run(async () => { await rpc('unblock', { p_user: p.id }); p = { ...p, state: 'none' }; v.redraw(); });
    const block = stage.run(async () => {
      if (!(await stage.confirm({ title: '封鎖這個人？', text: '對方找不到你，也不能再申請或傳訊息；群裡你也看不到對方說的話。可在黑名單解除。', ok: '封鎖', danger: true }))) return;
      await rpc('block', { p_user: p.id }); hush(p.id); if (part(p.id, '已封鎖')) return; p = { ...p, state: 'blocked' }; v.redraw(); stage.toast('已封鎖');
    });
    const talk = stage.run(async () => chat((await rpc('direct', { p_friend: p.id })).room));
    // 沒有往來的人（只是搜尋看到）不用封鎖：對方本來就傳不了東西；真的有問題就檢舉，那一頁可以一起封鎖
    const menu = (e) => stage.menu(e.currentTarget, [
      { icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { user: p.id, kind: 'account', name: nameOf(p) }) },
      p.state !== 'blocked' && from?.by === 'member' && { icon: 'ban', label: '封鎖', bad: true, run: block }
    ]);
    const foot = () => {
      if (p.old && ['friend', 'pending_out', 'blocked'].includes(p.state)) return btn({ friend: '已是好友', pending_out: '等待通過', blocked: '已封鎖' }[p.state], null, { block: true, disabled: true });
      if (p.state === 'friend') return btn('傳訊息', talk, { kind: 'main', block: true, icon: 'message' });
      if (p.state === 'pending_out') return [btn('撤回申請', undo, { class: 'fit' }), btn('等待通過', null, { disabled: true })];
      if (p.state === 'blocked') return btn('解除封鎖', unblock, { block: true });
      return [p.talk && !minor() && !invite && btn('打招呼', hi, { class: 'fit' }), btn('加好友', add, { kind: 'main', icon: 'user-plus' })];
    };
    v.draw(() => {
      if (error) return broken(error, load);
      // closed：從成員、推薦名片來的是對方沒開放；從聊天室或以前的好友頁來的，就是已經不是好友
      if (gone === 'closed') return lost(o.key || from?.room ? 'closed' : 'apart', { label: '邀請連結', kind: 'ghost', onclick: () => go(stage, 'invites') });
      if (gone) return lost(gone, o.key && { label: '新增好友', kind: 'ghost', onclick: () => go(stage, 'add') });
      if (!p) return waiting();
      const me = p.id === pid() || p.state === 'self';
      v.right(p.old ? null : me ? iconBtn('share', '傳送名片', stage.run(() => recommend(stage, p))) : iconBtn('more', '更多', menu)); v.foot(me ? [btn('編輯資料', () => go(stage, 'me'), { class: 'fit' }), btn('我的二維碼', () => go(stage, 'code'), { icon: 'qr' })] : foot());
      return [hero(p, { stage, look }), list(
        !me && p.mutual > 0 && row({ key: 'mutual', title: '共同好友', end: h('span.ps-mutual', mutuals && avatars(mutuals, 26, 3), h('span.so-row-v', p.mutual + ' 位')), chevron: true, onclick: () => openMutuals(stage, p, mutuals) }),
        (card || me) && !p.old && row({ key: 'card', title: '自我介紹卡', value: name(card?.title || ''), onclick: () => (me ? go(stage, 'cards') : go(stage, 'card', { user: p.id })) }),
        !p.old && row({ key: 'home', title: '個人空間', onclick: () => go(stage, 'home', { user: p.id }) }),
        hut && row({ key: 'nest', title: '次元小窩', onclick: () => go(stage, 'nest', { user: { id: p.id, nickname: nameOf(p), avatar: p.avatar } }) }),
        from && !me && row({ key: 'from', title: '來源', value: name(sourceText(from)), chevron: false }))];
    });
    if (p) { extra(p); if (p.state === 'pending_in') settle(); } else load();
    const eye = watch(['list'], follow); v.on(eye.stop); v.onShow(eye.now);
  });
}
