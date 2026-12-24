// 加入方式：要不要審核、邀請函（連結）、等著進來的人、黑名單。
import { h, icon, btn, iconBtn, row, list, section, switchRow, field, input, chips, empty, waiting, broken, avatar, name, nameOf, copy, qr, time } from '../kit.mjs';
import { rpc, watch } from '../net.mjs';
import { save } from '../media.mjs';
import { snap } from '../snap.mjs';
import { pickFriends, shareCard } from '../share.mjs';
import { go } from '../go.mjs';
import { style, page, seal } from './core.mjs';
import { letter } from './letter.mjs';

/** 用手機相機掃也能開：先回 WARMTH 首頁，登入後打開邀請函 */
export const joinLink = (code) => new URL('index.html?yw_open=' + encodeURIComponent('/link/social/join=' + code), new URL('..', new URL('.', document.baseURI))).href;
let lib = null;
const qrReady = () => (window.qrcode ? Promise.resolve() : (lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; s.remove(); no(new Error('二維碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s); })));

/** 還能用多久、用了幾次：一行講完 */
const state = (l) => (!l.live ? (l.uses && l.used >= l.uses ? '次數用完了' : l.expires && Date.parse(l.expires) <= Date.now() ? '過期了' : '已經失效') : (l.uses ? '剩 ' + (l.uses - l.used) + ' 次' : l.used ? '用了 ' + l.used + ' 次' : '還沒有人用') + '，' + (l.expires ? time.day(l.expires) + '到期' : '一直有效'));

/** 邀請朋友：從通訊錄直接拉進來，或做一張邀請函傳出去 */
export const invite = (stage, g, at) => stage.menu(at, [{ icon: 'users', label: '從通訊錄選', run: () => pull(stage, g) }, { icon: 'link', label: '做一張邀請函', run: () => newLink(stage, g) }]);
async function pull(stage, g) {
  const inside = new Set(g.d.members.map((m) => m.id)), ids = await pickFriends(stage, { title: '邀請進「' + g.d.name + '」', ok: '邀請', only: (f) => !inside.has(f.id), max: 50 - g.d.members.length }); if (!ids?.length) return;
  try { const r = await rpc('invite', { p_room: g.id, p_ids: ids }); stage.toast(r.waiting ? (r.added ? r.added + ' 個人進來了，' : '') + r.waiting + ' 個人等審核' : r.added + ' 個人進來了'); await g.load(); } catch (e) { stage.fail(e); }
}

const USES = [[0, '不限'], [1, '1 個人'], [10, '10 個人'], [50, '50 個人']], DAYS = [[24, '1 天'], [168, '7 天'], [720, '30 天'], [8760, '一年']];
async function newLink(stage, g) {
  await style(); const f = { title: '', uses: 0, hours: 168 };
  const s = stage.sheet({ title: '新的邀請函', body: () => [field('備註', input({ value: f.title, max: 16, placeholder: '自己看的，例如 貼在限動', oninput: (t) => { f.title = t; } })), h('div.so-fld', { key: 'u' }, h('div.lb', '幾個人能用'), chips(USES, f.uses, (x) => { f.uses = x; s.redraw(); }, { label: '幾個人能用' })), h('div.so-fld', { key: 'd' }, h('div.lb', '多久有效'), chips(DAYS, f.hours, (x) => { f.hours = x; s.redraw(); }, { label: '多久有效' }))],
    foot: btn('做好了', stage.run(async () => { const o = { hours: f.hours, title: f.title }; if (f.uses) o.uses = f.uses; const r = await rpc('join_new', { p_room: g.id, p_opts: o }), l = r.links.find((x) => x.code === r.code); s.close(); openLetter(stage, g.id, l); }), { kind: 'main', block: true }) });
}

export async function openDoors(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    let links = null, lost = null, asked = false; v.title('加入方式');
    const load = async () => { if (!g.d || !(g.may('invite') || g.may('review'))) return; asked = true; try { const r = await rpc('joins', { p_room: room }); links = r.links; lost = null; } catch (e) { lost = e; if (!links) { v.redraw(); return; } throw e; } v.redraw(); };
    v.on(watch(['group'], load, { first: true }).stop); v.onShow(() => load().catch(() => {}));
    const set = (p) => g.put(rpc('group_set', { p_room: room, p_patch: p }));
    let q = null; const keep = stage.run(async () => { if (q != null && q.trim() !== g.d.question) { await set({ question: q.trim() }); stage.toast(q.trim() ? '問題換好了' : '不問問題了'); } q = null; v.redraw(); });
    return (d) => {
      const can = g.may('review'), make = g.may('invite'), live = (links || []).filter((l) => l.live), old = (links || []).filter((l) => !l.live), none = links && !links.length;
      if (!asked && (can || make)) load().catch(() => {});   // 第一次開的時候還不知道自己有什麼權限
      v.foot(make ? btn('做一張邀請函', () => newLink(stage, g), { kind: 'main', block: true, icon: 'mail' }) : null);
      return [can && d.count.asks > 0 && h('section.gr-sec', { key: 'asks' }, list(row({ icon: 'user-check', tone: 't3', title: '等你審核', badge: d.count.asks, onclick: () => openAsks(stage, room) }))),
        can ? h('section.gr-sec', { key: 'gate' }, h('div.so-list', switchRow({ title: '先審核再進來', sub: '有人申請會通知你', on: d.review, onchange: (x) => set({ review: x }) })),
          d.review && h('div.gr-ask', { key: 'q' }, field('申請時要回答', input({ value: q ?? d.question, max: 60, placeholder: '例如 你是怎麼知道這裡的？', oninput: (t) => { q = t; v.redraw(); }, onenter: keep })), q != null && q.trim() !== d.question && btn('存起來', keep, { small: true, kind: 'soft', key: 'k' })),
          d.review && !d.count.asks && h('button.gr-link', { key: 'done', onclick: () => openAsks(stage, room) }, '看審核過的人')) : d.review && h('p.so-note.gr-pad', { key: 'why' }, '這個群要審核，被邀請的人會先等管理的人同意。'),
        none && !can ? empty({ key: 'none', icon: 'mail', title: '還沒有邀請函', text: '做一張傳給朋友，掃一下就能' + (d.review ? '申請加入。' : '進來。') }) : (can || make) && section('邀請函', { key: 'links' }, lost ? broken(lost, load) : !links ? waiting() : none ? h('p.gr-none', '還沒有邀請函') : h('div.gr-mails', [...live, ...old].map((l) => h('button', { key: l.code, class: !l.live && 'off', onclick: () => openLetter(stage, room, l) }, h('i.t1', { 'aria-hidden': 'true' }), h('span.x', h('b.so-clip', l.title ? h('span', { 'data-no-hans': '' }, l.title) : name(l.code)), h('small', !l.mine && [name(l.by), '做的，'], state(l))), icon('chevron-right', 16))))),
        g.may('ban') && h('section.gr-sec', { key: 'bans' }, list(row({ icon: 'user-x', tone: 't7', title: '黑名單', value: d.count.bans ? d.count.bans + ' 個人' : '', onclick: () => openBans(stage, room) })))];
    };
  });
}

/** 一張邀請函：撕線底下是二維碼。傳給朋友、複製、存成圖片，或停用 */
export async function openLetter(stage, room, l) {
  await style(); await qrReady().catch(() => {});
  return page(stage, room, (v, g) => {
    v.title('邀請函'); const url = joinLink(l.code), d0 = () => ({ ...g.d, n: g.d.members.length }), by = () => (l.mine ? nameOf(g.who(g.d.me.id)) : l.by);
    const pass = stage.run(() => shareCard(stage, { t: 'room', id: g.d.id, code: l.code }, '[群聊邀請] ' + g.d.name, { title: '傳給誰' }));
    const link = stage.run(async () => { if (await copy(url)) stage.toast('連結複製好了'); else stage.toast('沒有複製成功，把上面的邀請碼念給朋友也可以'); });
    const out = stage.run(async () => { if (navigator.share) { try { await navigator.share({ title: g.d.name, text: by() + ' 邀請你加入「' + g.d.name + '」', url }); return; } catch (e) { if (e.name === 'AbortError') return; } } await link(); });
    const image = stage.run(async () => { const el = v.inner.querySelector('.gr-letter'), blob = await snap(el, { scale: 3, bg: true }); await save(blob, g.d.name + ' 邀請函.png', 'image/png'); });
    const stop = stage.run(async () => { if (!(await stage.confirm({ title: '停用這張邀請函', text: '已經傳出去的也打不開了。', ok: '停用', danger: true }))) return; await rpc('join_drop', { p_code: l.code }); v.close(); stage.toast('停用了'); });
    return () => {
      const live = l.live;
      v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [live && { icon: 'copy', label: '複製連結', run: link }, live && { icon: 'image', label: '存成圖片', run: image }, live && '-', { icon: 'ban', label: '停用', bad: true, run: stop }])));
      v.foot(live ? [h('span.fit', iconBtn('share', '用別的方式分享', out, { class: 'gr-side' })), btn('傳給朋友', pass, { kind: 'main' })] : null);
      return [h('div.gr-desk', { key: 'desk' }, letter(d0(), by(), { under: [h('div.t', h('p', live ? '掃一下就到' : '這張已經不能用了'), h('b', name(l.code)), h('small', state(l))), live && window.qrcode && qr(url, { label: '加入「' + g.d.name + '」的二維碼' }), !live && seal('失效', 't7')] })),
        l.title && h('p.so-note.gr-mid', { key: 't', 'data-no-hans': '' }, l.title)];
    };
  });
}

/** 等著進來的人：一張一張的回函。同意、婉拒，或婉拒之後不讓他再申請 */
export async function openAsks(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    let r = null, lost = null; v.title('等待審核');
    const load = async () => { try { r = await rpc('join_list', { p_room: room }); lost = null; } catch (e) { lost = e; if (!r) { v.redraw(); return; } throw e; } v.redraw(); };
    v.on(watch(['group'], load, { first: true }).stop);
    const decide = (q, ok, ban = false) => stage.run(async () => { const x = await rpc('join_decide', { p_id: q.id, p_ok: ok, p_ban: ban }); r = x; v.redraw(); stage.toast(x.late ? '別的人先處理了' : ok ? nameOf(q.person) + ' 進來了' : ban ? '不會再收到對方的申請' : '婉拒了'); g.load().catch(() => {}); });
    return () => {
      if (!r) return lost ? broken(lost, load) : waiting();
      if (!r.waiting.length && !r.done.length) return empty({ icon: 'user-check', title: '沒有人在等', text: g.d.review ? '' : '現在不用審核，拿到邀請函就能進來。' });
      return [r.waiting.length > 0 ? h('div.gr-slips', { key: 'wait' }, r.waiting.map((q) => h('article.gr-reply.t1', { key: q.id },
        h('header', h('button.p', { onclick: () => go(stage, q.person.friend ? 'friend' : 'person', { id: q.person.id, person: q.person }) }, avatar(q.person, 44), h('span', h('b.so-clip', name(nameOf(q.person))), h('small.so-clip', q.by ? [name(q.by), q.link ? ' 的邀請函' : ' 邀請的'] : '自己申請', '，', time.ago(q.at)))), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [g.may('ban') && { icon: 'user-x', label: '婉拒，之後也不收', bad: true, run: decide(q, false, true) }, { icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { kind: 'user', ref: q.person.id, user: q.person.id, name: nameOf(q.person) }) }]))),
        q.answer && h('div.a', r.question && h('small', { 'data-no-hans': '' }, r.question), h('p', { 'data-no-hans': '' }, q.answer)), h('footer', btn('婉拒', decide(q, false), { small: true, kind: 'text' }), btn('通過', decide(q, true), { small: true, kind: 'soft' })))))
        : h('p.gr-none.top', { key: 'none' }, '現在沒有人在等'),
      r.done.length > 0 && section('審核過的', { key: 'done' }, list(r.done.map((q) => row({ key: q.id, person: q.person, size: 36, class: 'gr-low', title: name(nameOf(q.person)), sub: [name(q.by), q.ok ? ' 通過' : ' 婉拒', '，', time.stamp(q.at)] }))))];
    };
  });
}

export async function openBans(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    let l = null, lost = null; v.title('黑名單');
    const load = async () => { try { l = (await rpc('bans', { p_room: room })).people; lost = null; } catch (e) { lost = e; if (!l) { v.redraw(); return; } throw e; } v.redraw(); };
    v.on(watch(['group'], load, { first: true }).stop);
    const free = (p) => stage.run(async () => { await rpc('unban', { p_room: room, p_user: p.id }); l = l.filter((x) => x !== p); v.redraw(); stage.toast(nameOf(p) + ' 可以再加入了'); g.load().catch(() => {}); });
    return () => (!l ? (lost ? broken(lost, load) : waiting()) : !l.length ? empty({ icon: 'user-x', title: '沒有人在黑名單', text: '移出成員的時候，可以順便加進來。' }) : list(l.map((p) => row({ key: p.id, person: p, title: name(p.nickname), sub: [name(p.by), '，', time.date(p.at)], end: btn('解除', free(p), { small: true }) }))));
  });
}
