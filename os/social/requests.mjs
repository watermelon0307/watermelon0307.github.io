// 新的朋友、陌生訊息。一則申請就是一封信：右上角貼著對方的郵票，接受之前可以先來回問幾句。
import { h, icon, btn, iconBtn, textBtn, avatar, row, section, field, input, waiting, broken, name, tone, time } from './kit.mjs';
import { rpc, watch, cache, fresh, prefs } from './net.mjs';
import { chat, apply } from './person.mjs';
import { go } from './go.mjs';
import { style, stamp, newcomer, filled } from './people.mjs';

const ref = (s) => (s.ref ? '「' + s.ref + '」' : '');
const VIA = { handle: '用虹信號找到你', uid: '用 UID 找到你', phone: '用手機號碼找到你', qr: '掃了你的二維碼', meet: '面對面', name: '搜尋暱稱找到你', again: '以前的好友' };
/** 對方從哪裡找到我 */
const viaText = (s) => (!s?.by ? '' : s.by === 'group' || s.by === 'member' ? '來自群聊' + ref(s) : s.by === 'match' ? '來自同好匹配' + ref(s) : s.by === 'invite' ? '用邀請連結' + ref(s) : s.by === 'card' ? (s.ref ? '看到「' + s.ref + '」推薦的名片' : '看到朋友推薦的名片') : VIA[s.by] || '用好友碼找到你');
/** 「我是北野，…」→ 北野：備註可以直接用 */
const said = (note) => { const m = /(?:我是|我叫|叫我|這裡是)\s*([^\s，。、,.!！?？~～（(]{1,8})/.exec(note || ''); return m && !/^[你妳他她它的誰]/.test(m[1]) ? m[1] : ''; };

const full = (r) => ({ incoming: [], outgoing: [], strangers: [], handled: [], ...r });   // 伺服器還沒更新：少的那幾樣當成沒有
const read = (paint) => fresh(cache('requests'), () => rpc('requests'), (r) => paint(full(r)));
/** 對話像劇本一樣一行一行：左邊是誰，右邊是話。還不是好友，所以不用聊天室的氣泡 */
const script = (r, who, max = 99) => { const all = r.notes || [], l = all.slice(-max); return l.length > 0 && h('div.pe-script', { key: 'script' }, l.map((n, i) => h('p', { key: String(all.length - l.length + i), class: n.mine && 'me' }, h('b.so-clip', n.mine ? '你' : name(who)), h('span', { 'data-no-hans': '' }, n.body)))); };
/** 信的內文：問題和回答、留的話、來回的幾句。名片上「想加你為好友」的人也用這一份 */
export const words = (r, who, max) => [r.question && r.answer && h('dl', h('dt', r.question), h('dd', { 'data-no-hans': '' }, r.answer)),
  r.note ? h('p.note', { 'data-no-hans': '' }, r.note) : !r.answer && h('p.note.none', '沒有留話'), script(r, who, max)];
/** 信頭的小字：從哪裡來的、有幾位共同好友 */
export const postmark = (r) => [h('p', viaText(r.source)), r.from.mutual > 0 && h('p', r.from.mutual + ' 位共同好友')];
/** 沒有信的時候：一封空白的信，郵票那一格還空著 */
const blank = (title, text, act, onclick) => h('article.pe-letter.blank', { key: 'none' }, h('header', h('div', h('h2', title), h('p', text)), h('span.pe-slot', { 'aria-hidden': 'true' })), h('footer', btn(act, onclick, { small: true, kind: 'soft' })));
/** 回一句：打到一半離開也還在。回傳每次重畫要放進去的那一列 */
function replyBox(stage, r, o = {}) {
  const key = 'draft:ask:' + r.id; let t = prefs.peek(key, '') || '';
  const send = stage.run(async () => { const s = t.trim(); if (!s) return; await rpc('request_note', { p_id: r.id, p_body: s }); t = ''; prefs.set(key, null); o.sent({ mine: true, body: s, at: new Date().toISOString() }); });
  return () => h('div.pe-reply', { key: 'reply' }, input({ value: t, max: 200, placeholder: o.placeholder || '回一句', label: '回一句', enter: 'send', oninput: (x) => { t = x; prefs.set(key, x.trim() ? x : null, 1500); }, onenter: send }), iconBtn('send', '送出', send));
}
/** 剛送出的先放上去，不等重讀 */
const add1 = (r, n) => { r.notes = [...(r.notes || []), n]; };
/** 接受：備註、標籤、分組、要不要給對方看動態，一張面板一次填完。回傳伺服器的結果，沒接受是 null */
export async function accept(stage, r) {
  const o = { remark: '', tags: [], folder: null, see_me: false }, hint = said(r.note), use = hint && hint !== r.from.nickname ? hint : '';
  const s = stage.sheet({ title: '接受 ' + r.from.nickname, body: () => [
    field('備註', input({ value: o.remark, max: 24, placeholder: r.from.nickname, oninput: (t) => { o.remark = t; s.redraw(); } }), { hint: use && !o.remark && h('button.pe-use', { onclick: () => { o.remark = use; s.redraw(); } }, '用「' + use + '」') }), newcomer(stage, o, () => s.redraw())],
  foot: btn('接受', stage.run(async () => s.close(await yes(r, { ...o, remark: o.remark.trim() }))), { kind: 'main', block: true }) });
  return (await s.done) || null;
}
const yes = (r, o = {}) => rpc('respond', { p_id: r.id, p_accept: true, p_opts: filled(o) });
/** 檢舉、封鎖：申請和陌生訊息共用的那兩列 */
const guard = (stage, p, done) => [{ icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { kind: 'user', ref: p.id, user: p.id, name: p.nickname }) },
  { icon: 'ban', label: '封鎖', bad: true, run: async () => { if (!(await stage.confirm({ title: '封鎖 ' + p.nickname, text: '對方不能再加你、傳訊息給你，也不會知道。', ok: '封鎖', danger: true }))) return; try { await rpc('block', { p_user: p.id }); done(); stage.toast('封鎖了', { action: { label: '復原', run: () => rpc('unblock', { p_user: p.id }).catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } } }];

export async function openRequests(stage) {
  await style();
  return stage.push((v) => {
    let data = null, error = null, sheet = null; const boxes = new Map(), writing = new Set(); let past = false;
    const paint = () => { v.redraw(); sheet?.paint(); };
    const load = () => read((d) => { data = d; error = null; if (v.alive) paint(); }).catch((e) => { error = e; if (v.alive) v.redraw(); });
    const live = watch(['list'], load, { live: 60000 }); v.on(live.stop); v.onShow(live.now);
    v.right(iconBtn('sliders', '誰可以加我', () => go(stage, 'privacy')), iconBtn('user-plus', '新增好友', () => go(stage, 'add')));

    // ---------- 收到的 ----------
    const off = (r) => { data = { ...data, incoming: data.incoming.filter((x) => x.id !== r.id) }; cache('requests').set(data); paint(); };
    const joined = (r, res) => {
      if (!res) return; off(r); live.now();
      if (res.state !== 'friend') { stage.toast(res.state === 'expired' ? '這個申請過期了' : '沒有加成，再試一次'); return; }
      stage.toast('你們是好友了', { action: { label: '傳訊息', run: () => chat(res.room) } });
    };
    const decline = (r) => stage.run(async () => { await rpc('respond', { p_id: r.id, p_accept: false, p_opts: {} }); off(r); stage.toast('婉拒了，對方不會知道', { action: { label: '復原', run: () => rpc('respond', { p_id: r.id, p_accept: false, p_opts: { undo: true } }).then(load).catch((x) => stage.fail(x)) } }); });
    const more = (el, r) => stage.menu(el, [{ icon: 'id-card', label: '看名片', run: () => go(stage, 'person', { person: r.from }) }, { icon: 'check', label: '直接接受', run: () => yes(r).then((x) => joined(r, x)).catch((x) => stage.fail(x)) }, '-', ...guard(stage, r.from, () => off(r))]);
    const box = (r) => { if (!boxes.has(r.id)) boxes.set(r.id, replyBox(stage, r, { sent: (n) => { add1(data.incoming.find((x) => x.id === r.id) || r, n); writing.delete(r.id); paint(); live.now(); } })); return boxes.get(r.id)(); };
    const letter = (r) => h('article.pe-letter', { key: 'r' + r.id, class: tone(r.from.id), 'aria-label': r.from.nickname + ' 的申請' },
      h('header', h('div', h('h2', name(r.from.nickname)), postmark(r)), h('button', { 'aria-label': '看名片', onclick: () => go(stage, 'person', { person: r.from }) }, stamp(r.from))),
      words(r, r.from.nickname, 6), writing.has(r.id) && box(r),
      h('footer', h('span.t', time.left(r.expires)), iconBtn('more', '更多', (e) => more(e.currentTarget, r)),
        !writing.has(r.id) && btn('回一句', (e) => { const el = e.currentTarget.closest('article'); writing.add(r.id); v.redraw.now(); el.querySelector('.pe-reply input')?.focus(); }, { small: true, kind: 'text' }), btn('婉拒', decline(r), { small: true, kind: 'text' }),
        btn('接受', async () => { try { joined(r, await accept(stage, r)); } catch (e) { stage.fail(e); } }, { small: true, kind: 'soft' })));

    // ---------- 送出的 ----------
    const last = (r) => { const n = (r.notes || []).findLast((x) => !x.mine); return n ? r.to.nickname + '：' + n.body : r.note; };
    const mine = (r) => row({ key: 'o' + r.id, person: r.to, title: name(r.to.nickname), sub: last(r) ? h('span', { 'data-no-hans': '' }, last(r)) : null, value: time.left(r.expires), chevron: false, onclick: () => showMine(r.id) });
    const showMine = (id) => {
      const get = () => data.outgoing.find((x) => x.id === id), r0 = get(); let reply = null;
      const drop = async () => { await rpc('request_cancel', { p_id: id }); data = { ...data, outgoing: data.outgoing.filter((x) => x.id !== id) }; cache('requests').set(data); s.close(); v.redraw(); stage.toast('撤回了'); };
      const foot = () => { const st = (get() || r0).status; return st === 'accepted' ? btn('去好友頁', () => { s.close(); go(stage, 'friend', { id: r0.to.id }); }, { kind: 'main' }) : st === 'pending' ? btn('撤回', stage.run(drop), { kind: 'bad' }) : null; };
      const s = stage.sheet({ title: '給 ' + r0.to.nickname, body: () => { const r = get() || r0; reply ||= r.notes?.length ? replyBox(stage, r, { placeholder: '再說一句', sent: (n) => { add1(get() || r0, n); s.redraw(); live.now(); } }) : null; return [r.status === 'accepted' ? h('p.so-lead', '對方接受了，你們是好友了。') : h('p.pe-mine', r.note ? h('span', { 'data-no-hans': '' }, r.note) : '沒有留話', h('small', time.day(r.at) + '送出，' + time.left(r.expires))), script(r, r.to.nickname), r.status === 'pending' && reply?.()]; },
        foot: foot(), onClose: () => { sheet = null; } });
      sheet = { paint: () => { s.redraw(); s.foot(foot()); } };
    };

    // ---------- 處理過的 ----------
    const DONE = { accepted: '成為好友', declined: '婉拒了', expired: '過期了' };
    const regret = (r) => stage.run(async () => { await rpc('respond', { p_id: r.id, p_accept: false, p_opts: { undo: true } }); await load(); stage.toast('放回上面了'); });
    const old = (r, out) => { const p = out ? r.to : r.from; return row({ key: (out ? 'x' : 'h') + r.id, person: p, title: name(p.nickname), sub: (out ? '你加對方，' : '') + (DONE[r.status] || '') + '，' + time.day(r.at), end: r.again ? btn('反悔', regret(r), { small: true, kind: 'soft' }) : null, tag2: r.again, chevron: r.status === 'accepted', onclick: r.again ? null : () => (r.status === 'accepted' ? go(stage, 'friend', { id: p.id }) : go(stage, 'person', { person: p.state ? p : { ...p, state: 'none' } })) }); };

    v.draw(() => {
      v.title('新的朋友', { big: true });
      if (!data) return error ? broken(error, load) : waiting();
      const inc = data.incoming, out = data.outgoing.filter((r) => r.kind === 'add' && r.status === 'pending'), done = [...(data.handled || []).filter((r) => r.kind === 'add').map((r) => [r, false]), ...data.outgoing.filter((r) => r.kind === 'add' && r.status !== 'pending').map((r) => [r, true])].sort((a, b) => (a[0].at < b[0].at ? 1 : -1));
      return [
        h('div.pe-post', { key: 'in' }, inc.length ? inc.map(letter) : blank('沒有新的申請', '把虹信號或二維碼給朋友，申請就會寄到這裡。', '新增好友', () => go(stage, 'add'))),
        data.strangers.length > 0 && h('nav.pe-doors.more', { key: 'str' }, h('button.pe-door', { onclick: () => go(stage, 'strangers') }, icon('mail'), h('span', '陌生訊息'), h('span.end', h('i', data.strangers.length + ' 則'), icon('chevron-right', 16)))),
        out.length > 0 && section('我送出的', { key: 'out' }, h('div.so-list.flat.pe-flat', out.map(mine))),
        done.length > 0 && h('section.so-sec', { key: 'done' }, h('button.pe-past', { 'aria-expanded': past, onclick: () => { past = !past; v.redraw(); } }, icon('chevron-right', 'chev'), '處理過的', h('i', String(done.length))), past && h('div.so-list.flat.pe-flat', done.map(([r, o]) => old(r, o))))];
    });
    live.now();
  });
}

// ---------- 陌生訊息 ----------
export async function openStrangers(stage) {
  await style();
  return stage.push((v) => {
    let data = null, error = null;
    const load = () => read((d) => { data = d; error = null; if (v.alive) v.redraw(); }).catch((e) => { error = e; if (v.alive) v.redraw(); });
    const live = watch(['list'], load, { live: 60000 }); v.on(live.stop); v.onShow(live.now);
    const wipe = stage.run(async () => { if (!(await stage.confirm({ title: '全部清掉', text: '這 ' + data.strangers.length + ' 則都會刪掉。寫的人不會知道。', ok: '清掉', danger: true }))) return; await rpc('strangers_clear'); data = { ...data, strangers: [] }; cache('requests').set(data); v.redraw(); });
    const line = (r, mine) => { const p = mine ? r.to : r.from, n = r.notes?.at(-1); return h('button.pe-bottle', { key: (mine ? 'o' : 'i') + r.id, onclick: () => openTalk(stage, r, mine) }, avatar(p, 44), h('span.x', h('b.so-clip', name(p.nickname)), h('small.so-clip2', { 'data-no-hans': '' }, n ? (n.mine ? '你：' : '') + n.body : (mine ? '你：' : '') + r.note)), h('time', time.stamp(n?.at || r.at))); };
    v.draw(() => {
      v.title('陌生訊息', { big: true });
      if (!data) { v.right(); return error ? broken(error, load) : waiting(); }
      const inc = data.strangers, out = data.outgoing.filter((r) => r.kind === 'talk' && r.status === 'pending');
      v.right(inc.length > 0 && textBtn('全部清掉', wipe));
      if (!inc.length && !out.length) return h('div.pe-post', { key: 'in' }, blank('沒有陌生訊息', '還不是好友的人傳來的話，會先放在這裡。', '誰可以傳給我', () => go(stage, 'privacy')));
      return [inc.length > 0 && h('div.pe-bottles', { key: 'in' }, inc.map((r) => line(r, false)), h('p.so-note', { key: 'n' }, '打開來看，對方不會知道。')), out.length > 0 && section('我傳出去的', { key: 'out' }, h('div.pe-bottles', out.map((r) => line(r, true))))];
    });
    live.now();
  });
}

/** 一段還不是好友的對話。mine＝我先寫給對方的 */
function openTalk(stage, r, mine) {
  const who = mine ? r.to : r.from;
  return stage.push((v) => {
    v.title(who.nickname); let ended = false;
    const load = () => read((d) => { const x = (mine ? d.outgoing : d.strangers).find((y) => y.id === r.id); ended = !x || x.status === 'accepted'; if (x) r = x; if (v.alive) v.redraw(); });
    const live = watch(['list'], load, { live: 60000 }); v.on(live.stop);
    const leave = async (fn, say, action) => { try { await fn(); v.close(); stage.toast(say, { action }); } catch (e) { stage.fail(e); } };
    const bin = () => (mine ? leave(() => rpc('request_cancel', { p_id: r.id }), '收回了') : leave(() => rpc('respond', { p_id: r.id, p_accept: false, p_opts: {} }), '刪掉了，對方不會知道', { label: '復原', run: () => rpc('respond', { p_id: r.id, p_accept: false, p_opts: { undo: true } }).catch((e) => stage.fail(e)) }));
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'id-card', label: '看名片', run: () => go(stage, 'person', { person: { state: 'none', ...who } }) }, { icon: 'trash', label: mine ? '收回' : '刪掉', run: bin }, '-', ...guard(stage, who, () => v.close())])));
    const add = stage.run(async () => { const x = await apply(stage, { ...who }); if (!x) return; if (x.state === 'friend') { v.close(); stage.toast('你們是好友了', { action: { label: '傳訊息', run: () => chat(x.room) } }); } else stage.toast(x.state === 'not_found' ? '對方現在不收好友申請' : '申請送出了'); });
    const reply = replyBox(stage, r, { sent: (n) => { add1(r, n); v.redraw(); live.now(); } });
    v.draw(() => {
      v.foot(ended ? null : reply());
      return [h('article.pe-letter.solo', { class: tone(who.id) }, h('header', h('div', h('h2', name(who.nickname)), h('p', mine ? '你寫給對方' : viaText(r.source)), h('p', time.at(r.at))), stamp(who)), words(r, who.nickname),
        ended ? h('p.so-note', '這段對話結束了。') : h('footer', h('span.t', time.left(r.expires)), btn('加好友', add, { small: true, kind: 'soft' }))),
        !mine && !ended && !r.notes?.length && h('p.so-note.pe-quietly', '回了之後，對方才會知道你看過。')];
    });
    live.now();
  });
}
