// 群聊好友：從共同的群聊裡找人。
//   openMembers(stage)            先選群
//   openMembers(stage, { room })  這個群的成員
// 對方關掉「群聊可以加我」時，名片會說未開放（伺服器判斷）。
import { h, row, list, section, finder, empty, waiting, broken, name } from './kit.mjs';
import { rpc, watch } from './net.mjs';
import { openPerson } from './person.mjs';
import { go } from './go.mjs';

const STEP = 50, FEW = 8;
const label = (m) => m.remark || m.nick || m.nickname;

export function openMembers(stage, { room, title } = {}) { return room ? people(stage, room, title) : groups(stage); }

function groups(stage) {
  let rooms = null, error = null, q = '';
  return stage.push((v) => {
    v.title('群聊好友');
    const load = async () => { try { rooms = (await rpc('rooms')).rooms.filter((r) => r.kind === 'group' && !r.parent); error = null; } catch (e) { if (!rooms) error = e; } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!rooms) return error ? broken(error, load) : waiting();
      if (!rooms.length) return empty({ icon: 'users', title: '還沒有群聊', action: { label: '新增好友', kind: 'ghost', onclick: () => go(stage, 'add') } });
      const key = q.trim().toLowerCase(), shown = rooms.filter((r) => !key || r.name.toLowerCase().includes(key));
      return [rooms.length > FEW && finder({ value: q, placeholder: '搜尋群聊', oninput: (t) => { q = t; v.redraw(); } }),
        shown.length ? list(shown.map((r) => row({ key: r.id, person: { id: r.id, nickname: r.name, avatar: r.avatar }, group: true, title: name(r.name || '群聊'), value: r.n + ' 人', onclick: () => people(stage, r.id, r.name) }))) : h('p.so-note', { style: { margin: '0 24px' } }, '沒有符合的群聊')];
    });
    v.on(watch(['list'], load, { first: true }).stop);
  });
}

function people(stage, room, title = '') {
  let info = null, error = null, q = '', n = STEP;
  return stage.push((v) => {
    v.title(title ? name(title) : '群聊成員');
    const load = async () => {
      try { info = await rpc('room', { p_room: room }); error = null; if (info.main) info = { ...info, name: info.main.name }; if (v.alive && info.kind === 'group') v.title(name(info.name || '群聊'), { sub: info.members.length + ' 人' }); } catch (e) { if (!info) error = e; }
      if (v.alive) v.redraw();
    };
    const one = (m) => row({ key: m.id, person: { ...m, nick: m.nick || '' }, title: name(label(m)), sub: label(m) !== m.nickname ? name(m.nickname) : '', tag: m.owner ? '群主' : '', tagTone: 'quiet', value: m.blocked ? '已封鎖' : '', chevron: !m.blocked,
      onclick: () => openPerson(stage, { id: m.id, from: { by: 'member', room, ref: info.name } }) });
    v.el.addEventListener('scroll', (e) => { const b = e.target; if (b === v.body && info && n < info.members.length && b.scrollTop + b.clientHeight > b.scrollHeight - 400) { n += STEP; v.redraw(); } }, true);
    v.draw(() => {
      if (!info) return error ? broken(error, load) : waiting();
      const key = q.trim().toLowerCase(), all = info.members.filter((m) => !m.me && (!key || [m.remark, m.nick, m.nickname].some((x) => x && x.toLowerCase().includes(key)))), some = all.filter((m) => !m.friend), old = all.filter((m) => m.friend);
      if (info.members.length < 2) return empty({ icon: 'users', title: '群裡只有你' });
      return [info.members.length > FEW && finder({ value: q, placeholder: '搜尋成員', oninput: (t) => { q = t; n = STEP; v.redraw(); } }),
        !all.length && h('p.so-note', { key: 'none', style: { margin: '0 24px' } }, '沒有符合的成員'),
        some.length > 0 && section('可添加', { key: 'new' }, list(some.slice(0, n).map(one))),
        old.length > 0 && n > some.length && section('已是好友', { key: 'old' }, list(old.slice(0, n - some.length).map(one)))];
    });
    v.on(watch(['list'], load, { first: true }).stop);
  });
}
