// 加入群聊：加入方式、群連結與二維碼、申請與審核、禁言與黑名單；還有陌生人從連結進來看到的那一頁。
//   openEnter / openJoins / openBans / openLink(stage, { room })     管理者
//   openJoin(stage, { code })                                        從群連結、群二維碼進來
// 一定要成立的事：
// · 預設是邀請制。受保護的帳號不能開放陌生人申請，也不能從連結申請（伺服器也會擋）。
// · 從連結只看得到群名、簡介、人數與有幾位好友在裡面；看不到成員是誰、看不到訊息。
// · 拒絕申請不會通知對方。
import { h, icon, btn, iconBtn, avatar, row, list, section, field, area, input, waiting, broken, empty, name, nameOf, time } from './kit.mjs';
import { rpc, watch, minor } from './net.mjs';
import { go } from './go.mjs';
import { bind } from './group.mjs';
import { ENTER, save, person, may, until } from './group-kit.mjs';

const link = (code) => new URL('index.html?group=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;
export function openEnter(stage, { room } = {}) {
  return stage.push((v) => {
    v.title('加入方式');
    const B = bind(v, stage, room, (G) => {
      const s = G.set, set = (patch) => stage.run(async () => B.set(await save(G.id, patch)));
      const MODES = [['invite', '成員邀請好友即可加入'], ['apply', '可從群連結申請'], ['review', '邀請與申請都要審核']];
      return [
        h('div.so-list', { key: 'how', role: 'radiogroup' }, MODES.map(([k, sub]) => row({ key: k, title: ENTER[k], sub, checked: s.enter === k, disabled: k !== 'invite' && minor(), onclick: s.enter === k ? () => {} : set({ enter: k }) }))),
        minor() && h('p.gr-note', { key: 'minor' }, '受保護的帳號只能使用邀請制。'),
        s.enter !== 'invite' && list(row({ key: 'link', title: '群連結', value: '二維碼', onclick: () => openLink(stage, { room: G.id }) })),
        s.enter !== 'invite' && section('入群問題', { key: 'qs', more: s.questions.length < 3 ? { label: '新增', onclick: stage.run(async () => { const t = await stage.ask({ title: '新增問題', max: 60, allowEmpty: false, placeholder: '例：從哪裡知道這個群' }); if (t) B.set(await save(G.id, { questions: [...s.questions, t] })); }) } : null },
          s.questions.length ? h('div.so-list', s.questions.map((q, i) => row({ key: i + q, title: name(q), wrap: true, chevron: false, end: h('span.gr-quiet', icon('pencil', 17)), onclick: stage.run(async () => {
            const t = await stage.ask({ title: '編輯問題', value: q, max: 60, hint: '清空即刪除' }); if (t == null) return; B.set(await save(G.id, { questions: t ? s.questions.map((x, j) => (j === i ? t : x)) : s.questions.filter((_, j) => j !== i) })); }) }))) : h('p.gr-none', '申請時不需要回答問題'))
      ];
    });
  });
}

export function openLink(stage, { room } = {}) {
  let kit = null, bad = null;
  return stage.push((v) => {
    v.title('群連結');
    const load = () => { bad = null; import('./add.mjs').then(async (m) => { await m.qrReady(); kit = m; }).catch((e) => { bad = e; }).then(() => v.alive && v.redraw()); }; load();
    const B = bind(v, stage, room, (G) => {
      if (G.set.enter === 'invite' || !G.set.code) { v.foot(); return empty({ icon: 'link', title: '目前是邀請制', text: '改為申請制後，才能使用群連結。', action: may(G, 'members') ? { label: '設定', onclick: () => openEnter(stage, { room: G.id }) } : null }); }
      if (!kit) return bad ? broken(bad, load) : waiting();
      const url = link(G.set.code);
      if (may(G, 'members')) v.right(iconBtn('refresh', '更換連結', stage.run(async () => { if (!(await stage.confirm({ title: '更換群連結', text: '舊的連結與二維碼會立即失效。', ok: '更換', danger: true }))) return; B.set(await save(G.id, { code: 'new' })); stage.toast('群連結已更換'); })));
      v.foot(btn('存圖', stage.run(() => kit.saveCard(v.body.querySelector('.ad-card'), '群二維碼.png')), { icon: 'download' }), btn('分享', stage.run(() => kit.shareLink(stage, '加入「' + G.name + '」', url)), { icon: 'share', kind: 'main' }));
      return h('div.ad-mid', { key: 'mid' }, kit.codeCard({ id: G.id, nickname: G.name, avatar: G.avatar }, url, { sub: G.members.length + ' 位成員', end: '掃一掃，申請加入', label: '群二維碼' }));
    });
  });
}

export function openJoins(stage, { room } = {}) {
  let d = null, error = null;
  return stage.push((v) => {
    v.title('入群申請');
    const load = async () => { try { d = (await rpc('joins', { p_room: room })).items; error = null; } catch (e) { if (!d) error = e; else stage.fail(e); } if (v.alive) v.redraw(); };
    const answer = (x, ok, ban) => stage.run(async () => { const r = await rpc('join_answer', { p_id: x.id, p_ok: ok, p_ban: !!ban }); await load(); stage.toast(r.state === 'yes' ? '已加入群聊' : r.state === 'off' ? '對方已不接受這個邀請' : ban ? '已拒絕並拉黑' : '已拒絕'); });
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting();
      const wait = d.filter((x) => x.state === 'wait'), old = d.filter((x) => x.state !== 'wait');
      if (!d.length) return empty({ icon: 'user-plus', title: '沒有新的申請' });
      // 好友才點得開：還沒進群的人沒有把名片開放給管理的人，點了只會看到「對方未開放此方式」
      return [wait.map((x) => h('div.so-card.gj-one', { key: x.id },
        h(x.friend ? 'button.gr-who' : 'div.gr-who', x.friend ? { onclick: () => go(stage, 'person', { id: x.who.id, from: { by: 'member', room } }) } : null, avatar(x.who, 48), h('span', h('b', name(nameOf(x.who))), h('small', x.inviter ? [name(x.inviter.nickname), ' 邀請・', time.ago(x.at)] : '從群連結・' + time.ago(x.at))), x.friend && h('span.so-tag', '好友')),
        x.note && h('p.gj-note', { 'data-no-hans': '' }, x.note), (x.answers || []).map((q, i) => h('dl.gj-qa', { key: i }, h('dt', { 'data-no-hans': '' }, q.q), h('dd', { 'data-no-hans': '' }, q.a))),
        h('div.so-btns', btn('拒絕', answer(x, false)), btn('同意', answer(x, true), { kind: 'main' })), h('button.so-tb.gj-ban', { onclick: stage.run(async (e) => { if (await stage.confirm({ title: '拒絕並拉黑', text: ['「', name(nameOf(x.who)), '」之後不能再申請加入這個群。'], ok: '拉黑', danger: true })) await answer(x, false, true)(e); }) }, '拒絕並拉黑'))),
        old.length > 0 && section('已處理', { key: 'old' }, h('div.so-list', old.map((x) => row({ key: x.id, person: x.who, title: name(nameOf(x.who)), sub: x.done ? [name(x.done), '・', time.ago(x.done_at || x.at)] : time.ago(x.at), value: x.state === 'yes' ? '已同意' : '已拒絕' }))))];
    });
    v.on(watch(['room', 'list'], load, { first: true }).stop);
  });
}

export function openBans(stage, { room } = {}) {
  let d = null, error = null;
  return stage.push((v) => {
    v.title('禁言與黑名單');
    const load = async () => { try { d = await rpc('bans', { p_room: room }); error = null; } catch (e) { if (!d) error = e; else stage.fail(e); } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting();
      if (!d.mutes.length && !d.bans.length) return empty({ icon: 'mic-off', title: '沒有被限制的成員' });
      return [d.mutes.length > 0 && section('禁言中', { key: 'mutes' }, h('div.so-list', d.mutes.map((x) => row({ key: x.who.id, person: x.who, title: name(nameOf(x.who)), sub: [until(x), x.why && ['・', name(x.why)]], end: btn('解除', stage.run(async () => { await rpc('mute', { p_room: room, p_user: x.who.id, p_minutes: 0 }); await load(); stage.toast('已解除禁言'); }), { small: true }) })))),
        d.bans.length > 0 && section('黑名單', { key: 'bans' }, h('div.so-list', d.bans.map((x) => row({ key: x.who.id, person: x.who, title: name(nameOf(x.who)), sub: time.date(x.at) + '加入', end: btn('移出', stage.run(async () => { await rpc('ban_off', { p_room: room, p_user: x.who.id }); await load(); stage.toast('已移出黑名單'); }), { small: true }) }))))];
    });
    v.on(watch(['room'], load, { first: true }).stop);
  });
}

export function openJoin(stage, { code } = {}) {
  let d = null, error = null, note = '', ans = [];
  return stage.push((v) => {
    v.title('');
    const load = async () => { try { d = await rpc('join_look', { p_code: code }); error = null; if (d.state === 'in') { v.title(name(d.name)); } } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!d) { v.foot(); return error ? (error.code === 'LINK_NOT_FOUND' ? empty({ icon: 'link', title: '群連結已失效', text: '請向群裡的成員要新的連結。' }) : broken(error, load)) : waiting(); }
      const ready = (d.questions || []).every((_, i) => (ans[i] || '').trim());
      if (d.state === 'in') v.foot(btn('進入聊天', stage.run(async () => (await import('./person.mjs')).chat(d.room)), { kind: 'main', block: true }));
      else if (d.state === 'open') v.foot(btn('申請加入', stage.run(async () => { const r = await rpc('join_apply', { p_code: code, p_note: note.trim(), p_answers: (d.questions || []).map((_, i) => (ans[i] || '').trim()) }); if (r.state === 'in') return load(); await load(); stage.toast('申請已送出'); }), { kind: 'main', block: true, disabled: !ready }));
      else if (d.state === 'wait') v.foot(btn('取消申請', stage.run(async () => { await rpc('join_cancel', { p_code: code }); await load(); }), { block: true }));
      else v.foot();
      return [h('header.gj-top', { key: 'top' }, avatar({ id: code, nickname: d.name, avatar: d.avatar }, 92, { group: true }), h('h2', name(d.name)), d.state !== 'in' && h('p', d.n + ' 位成員', d.friends ? [h('i'), d.friends + ' 位好友在群裡'] : null)),
        d.about && h('p.gj-about', { key: 'about', 'data-no-hans': '' }, d.about),
        d.state === 'open' && [(d.questions || []).map((q, i) => field(name(q), area({ value: ans[i] || '', max: 200, rows: 2, raw: true, oninput: (t) => { ans[i] = t; v.redraw(); } }), { key: 'q' + i })), field('附言', input({ value: note, max: 200, raw: true, placeholder: '選填', oninput: (t) => { note = t; } }), { key: 'note' })],
        d.state === 'wait' && h('p.gj-state', { key: 'state' }, icon('hourglass'), '等待管理者審核'), d.state === 'protected' && h('p.gj-state', { key: 'state' }, icon('shield'), '受保護的帳號只能由好友邀請入群'), d.state === 'shut' && h('p.gj-state', { key: 'state' }, icon('lock'), '這個群目前不接受你的申請')];
    });
    v.on(watch(['list'], load, { first: true }).stop);
  });
}
