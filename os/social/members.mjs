// 群聊好友：先挑一個群，再從名冊裡找還不認識的人。對方關掉「群裡可以加我」的，就只看得到名字。
import { h, btn, avatar, finder, section, empty, waiting, broken, name } from './kit.mjs';
import { rpc, watch, cache, fresh } from './net.mjs';
import { faces } from './media.mjs';
import { apply, chat } from './person.mjs';
import { go } from './go.mjs';
import { follow, prints } from './groups.mjs';
import { style, byName } from './people.mjs';

export async function openMembers(stage, o = {}) { await style(); return o?.room ? roster(stage, o.room) : choose(stage); }

function choose(stage) {
  return stage.push((v) => {
    const s = follow(v);
    v.draw(() => {
      v.title('從哪個群找', { big: true });
      if (!s.data) return s.error ? broken(s.error, s.load) : waiting();
      if (!s.data.groups.length) return empty({ icon: 'users', title: '還沒有群聊', text: '進了群，裡面的人就會列在這裡。' });
      return prints(s.data, s.data.groups, { key: 'all', tap: (g) => roster(stage, g.id) });
    });
    s.now();
  });
}

const STATE = { friend: '好友', self: '你', pending_out: '已送出', blocked: '已封鎖' };
function roster(stage, room) {
  return stage.push((v) => {
    const box = cache('roster:' + room, 600000); let data = box.get() || null, error = null, q = '';
    const load = () => fresh(box, async () => { const r = await rpc('roster', { p_room: room, p_known: await faces.known() }); await faces.fill(r.people); return r; }, (d) => { data = d; error = null; if (v.alive) v.redraw(); }).catch((e) => { error = e; if (v.alive) v.redraw(); });
    const live = watch(['list', 'room'], load, { live: 60000 }); v.on(live.stop); v.onShow(live.now);
    const call = (p) => p.remark || p.nick || p.nickname;
    const add = async (p) => {
      const r = await apply(stage, { id: p.id, nickname: p.nickname }).catch((e) => stage.fail(e)); if (!r) return;
      if (r.state === 'not_found') { stage.toast('對方現在不收好友申請'); live.now(); return; }
      p.state = r.state; box.set(data); v.redraw(); live.now();
      if (r.state === 'friend') stage.toast('你們是好友了', { action: { label: '傳訊息', run: () => chat(r.room) } }); else stage.toast('申請送出了');
    };
    const open = (p) => (p.state === 'self' ? go(stage, 'home', { user: p.id }) : go(stage, p.state === 'friend' ? 'friend' : 'person', { id: p.id }));
    const line = (p) => { const sub = [p.owner && '群主', call(p) !== p.nickname && p.nickname].filter(Boolean).join('，'); return h('div.pe-seat', { key: p.id },
      h('button.pe-who', { class: sub && 'two', onclick: () => open(p) }, avatar({ ...p, nickname: call(p) }, 44), h('span.x', h('b', h('span.so-clip', name(call(p)))), sub && h('small', h('span.so-clip', name(sub))))),
      p.state === 'pending_in' ? btn('回覆', () => open(p), { small: true, kind: 'soft', label: '回覆 ' + call(p) + ' 的申請' }) : p.state === 'none' && p.add ? btn('加好友', () => add(p), { small: true, kind: 'soft', label: '加 ' + call(p) + ' 為好友' }) : STATE[p.state] ? h('i', STATE[p.state]) : null); };
    v.draw(() => {
      const people = data?.people || [], known = people.filter((p) => p.state === 'friend').length;
      v.title(data?.room.name || '群成員', { big: true, sub: data ? people.length + ' 位' + (known ? '，認識 ' + known + ' 位' : '') : null });
      if (!data) return error ? broken(error, load) : waiting();
      const key = q.trim().toLowerCase(), hit = people.filter((p) => !key || [p.remark, p.nick, p.nickname, p.handle].some((t) => String(t || '').toLowerCase().includes(key)));
      const sort = (l) => [...l].sort((a, b) => (b.state === 'pending_in') - (a.state === 'pending_in') || (a.state === 'blocked') - (b.state === 'blocked') || b.add - a.add || byName({ nickname: call(a) }, { nickname: call(b) }));
      const other = sort(hit.filter((p) => !['friend', 'self'].includes(p.state))), pals = sort(hit.filter((p) => ['friend', 'self'].includes(p.state)));
      return [people.length > 8 && finder({ value: q, placeholder: '搜尋', label: '搜尋成員', oninput: (t) => { q = t; v.redraw(); } }),
        key && !hit.length && h('p.so-note.pe-quietly', { key: 'miss' }, '這個群裡沒有「' + q.trim().slice(0, 12) + '」'),
        !key && !other.length && h('p.pe-all', { key: 'all' }, '這個群裡的人你都認識了。'),
        other.length > 0 && section('還不認識', { key: 'other', class: 'pe-roll' }, h('div.pe-seats', other.map(line))), pals.length > 0 && section('認識的', { key: 'pals', class: 'pe-roll' }, h('div.pe-seats', pals.map(line)))];
    });
    live.now();
  });
}
