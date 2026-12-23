// 頻道：像一本目錄。管得到的人在這裡開、改、拖著換順序（拖過分類標題就換分類）；其他人點了就進去。
import { h, icon, btn, iconBtn, row, list, field, input, chips, segmented, section, empty, name, time } from '../kit.mjs';
import { rpc, uuid } from '../net.mjs';
import { chat } from '../person.mjs';
import { style, page, grip, moved, LOBBY } from './core.mjs';

/** 分類依第一次出現的順序；沒有分類的排最前面 */
const shelf = (l) => { const cats = [...new Set(l.map((c) => c.cat))].sort((a, b) => (a !== '') - (b !== '')); return cats.flatMap((cat) => [...(cat ? [{ cat }] : []), ...l.filter((c) => c.cat === cat)]); };

export async function openChannels(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    v.title('頻道');
    const place = async (from, to) => {   // 位置裡包含分類標題：上面最近的標題就是新的分類
      const had = g.d.channels, next = moved(shelf(had), from, to); let cat = ''; const out = [];
      for (const x of next) if (x.id) out.push({ ...x, cat }); else cat = x.cat;
      g.d.channels = out; v.redraw.now();
      try { await g.put(rpc('channel_order', { p_room: g.id, p_list: out.map((c) => ({ id: c.id, cat: c.cat })) })); } catch (e) { g.d.channels = had; v.redraw(); stage.fail(e); }
    };
    const who = (d, c) => (c.open ? '' : c.roles.map((x) => d.roles.find((r) => r.id === x)?.name).filter(Boolean).join('、') || '只有管頻道的人');
    return (d) => {
      const can = g.may('channel'), l = shelf(d.channels), full = d.channels.length >= 40;
      v.foot(can && d.channels.length && !full ? btn('開一個頻道', () => editChannel(stage, room), { kind: 'main', block: true, icon: 'plus' }) : null);
      if (!d.channels.length) return empty({ icon: 'hash', title: '還沒有頻道', text: '話題多了，就一個話題一個地方。', action: can && { label: '開一個頻道', onclick: () => editChannel(stage, room) } });
      return [h('div.gr-index', { key: 'index' }, h('button.c', { key: 'lobby', onclick: () => chat(d.id) }, icon('door', 18), h('span.x', h('b', LOBBY)), h('span.v', d.lobby?.last ? time.stamp(d.lobby.at) : '')),
        h('div.l', { key: 'l' }, l.map((c) => (c.id ? h('div.r', { key: c.id, 'data-row': '' }, h('button.c', { onclick: () => (can ? editChannel(stage, room, c) : chat(c.id)) }, icon(c.kind === 'news' ? 'megaphone' : c.open ? 'hash' : 'lock', 18), h('span.x', h('b', name(c.name)), (c.about || !c.open) && h('small.so-clip', { 'data-no-hans': '' }, !c.open && h('i', who(d, c)), c.about)), !can && h('span.v', c.last ? time.stamp(c.at) : '')), can && l.length > 1 && grip(c.name, place))
          : h('h3', { key: 'cat' + c.cat, 'data-row': '', 'data-no-hans': '' }, c.cat))))),
      full && h('p.so-note.gr-pad', { key: 'full' }, '一個群最多 40 個頻道。')];
    };
  });
}

/** 開或改一個頻道。最上面那一條就是聊天室裡會看到的樣子 */
export async function editChannel(stage, room, seed) {
  await style();
  const f = seed ? { id: seed.id, name: seed.name, kind: seed.kind, about: seed.about, cat: seed.cat, open: seed.open, roles: [...seed.roles] } : { id: uuid(), name: '', kind: 'text', about: '', cat: '', open: true, roles: [] }, was = JSON.stringify(f);
  return page(stage, room, (v, g) => {
    let err = '', busy = false; const dirty = () => JSON.stringify(f) !== was, extra = new Set(f.cat ? [f.cat] : []);
    v.title(seed ? '改頻道' : '新的頻道'); v.right(seed && iconBtn('message', '進去這個頻道', () => chat(seed.id)));
    v.guard(async () => (dirty() && !busy ? stage.confirm({ title: seed ? '還沒存' : '還沒建立', text: '改過的內容不會留下來。', ok: '不要了', cancel: '繼續寫', danger: true }) : true));
    const save = stage.run(async () => {
      if (!f.name.trim()) { err = '幫頻道取個名字。'; v.redraw.now(); v.inner.querySelector('.gr-form input')?.focus(); return; }
      await g.put(rpc('channel_save', { p_room: g.id, p_id: f.id, p_data: { name: f.name, kind: f.kind, about: f.about, cat: f.cat, open: f.open, roles: f.open ? [] : f.roles } })); busy = true; v.close(f.id);
    });
    const drop = stage.run(async () => { if (!(await stage.confirm({ title: '刪掉「' + seed.name + '」', text: '裡面說過的話會一起刪掉，找不回來。', ok: '刪掉', danger: true }))) return; await g.put(rpc('channel_drop', { p_id: seed.id })); busy = true; v.close(); stage.toast('頻道刪掉了'); });
    const cat = stage.run(async () => { const t = await stage.ask({ title: '新的分類', max: 16, placeholder: '例如 作品', ok: '用這個', allowEmpty: false }); if (t) { extra.add(t); f.cat = t; v.redraw(); } });
    return (d) => {
      const cats = [...new Set([...d.channels.map((c) => c.cat).filter(Boolean), ...extra])], others = d.channels.filter((c) => c.id !== f.id), at = seed ? d.channels.findIndex((c) => c.id === f.id) : others.length, near = [{ id: 'l', name: LOBBY }, ...others.slice(0, Math.max(0, at)).slice(-1), { id: 'me', name: f.name.trim() || '新頻道', kind: f.kind, me: true }, ...others.slice(Math.max(0, at)).slice(0, 2)];
      v.foot(btn(seed ? '存起來' : '建立', save, { kind: 'main', block: true, disabled: !!seed && !dirty() }));
      return [h('div.gr-strip.show', { key: 'show', 'aria-hidden': 'true' }, h('div.t', near.map((c) => h('span.c', { key: c.id, class: c.me && 'on' }, c.kind === 'news' && icon('megaphone', 14), name(c.name))))),
        h('section.gr-form', { key: 'form' }, field('名字', input({ value: f.name, max: 20, placeholder: '例如 讀書筆記', oninput: (t) => { f.name = t; err = ''; v.redraw(); } }), { error: err }),
          field('在這裡聊什麼', input({ value: f.about, max: 60, placeholder: '選填', oninput: (t) => { f.about = t; v.redraw(); } })),
          h('div.so-fld', { key: 'kind' }, h('div.lb', '誰可以說話'), segmented([['text', '看得到的人'], ['news', '發公告的人']], f.kind, (x) => { f.kind = x; v.redraw(); }, { name: 'gr-kind', label: '誰可以說話' })),
          h('div.so-fld', { key: 'cat' }, h('div.lb', '放在哪個分類'), chips([['', '不分類'], ...cats.map((c) => [c, c]), ['+', '新的分類', 'plus']], f.cat, (x) => { if (x === '+') cat(); else { f.cat = x; v.redraw(); } }, { label: '分類' })),
          h('div.so-fld', { key: 'open' }, h('div.lb', '誰看得到'), segmented([[true, '每個人'], [false, '指定身分組']], f.open, (x) => { f.open = x; v.redraw(); }, { name: 'gr-open', label: '誰看得到' }))),
        !f.open && section('', { key: 'roles', tight: true, note: '群主和管頻道的人一定看得到。' }, d.roles.length ? list(d.roles.map((r) => row({ key: r.id, lead: h('i.gr-dot', { class: 't' + r.tone }), title: h('span', { 'data-no-hans': '' }, r.name), checked: f.roles.includes(r.id), square: true, onclick: () => { f.roles = f.roles.includes(r.id) ? f.roles.filter((x) => x !== r.id) : [...f.roles, r.id]; v.redraw(); } }))) : h('p.gr-none', '這個群還沒有身分組')),
        seed && h('section.gr-sec', { key: 'drop' }, list(row({ title: '刪掉頻道', bad: true, onclick: drop })))];
    };
  });
}
