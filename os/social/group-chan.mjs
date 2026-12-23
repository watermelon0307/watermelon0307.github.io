// 頻道：清單、進去哪裡、新增與設定、誰可以看與發言、排順序。
//   openChans(stage, { room, inChat, edit })   edit＝從群管理進來，點了是設定；否則點了是進去
//   openChan(stage, { room, id })              一個頻道的設定；沒有 id＝新增
//   chanRow(G, c, onclick)                     清單與聊天室抽屜共用的一列
//   enter(stage, G, c)                         進一個頻道：文字＝聊天室，論壇、語音、活動各有自己的畫面
// 誰看得到由伺服器過濾：G.chans 只會有我看得到的。沒開放的頻道不會出現在任何地方，也不會說「有一個你看不到的頻道」。
import { h, icon, btn, iconBtn, avatars, row, list, section, field, input, chips, empty, name } from './kit.mjs';
import { rpc } from './net.mjs';
import { bind } from './group.mjs';
import { CHAN, dot, may, mini, sortable } from './group-kit.mjs';

export const chanIcon = (c) => (c.chan ? CHAN[c.chan]?.[1] || 'hash' : 'message');
/** 頻道的一列：圖示、名字、鎖、未讀、語音裡有誰 */
export function chanRow(G, c, onclick, on) {
  const live = (c.live || []).map((id) => G.members.find((m) => m.id === id)).filter(Boolean);
  return h('button.gc-row', { key: c.id, class: [on && 'on', c.unread && !c.muted && 'new'], 'aria-current': on ? 'true' : undefined, onclick }, icon(chanIcon(c)), h('b', name(c.name)),
    c.locked && icon('lock', 'lock'), live.length ? avatars(live, 22, 3) : null, c.unread ? h('span.so-badge', { class: c.muted && 'quiet' }, c.unread > 99 ? '99+' : String(c.unread)) : null);
}
export async function enter(stage, G, c) {
  if (c.chan === 'forum') return (await import('./group-forum.mjs')).openForum(stage, { room: c.id });
  if (c.chan === 'voice') return (await import('./group-voice.mjs')).openVoice(stage, { room: c.id, keep: !!window.WarmthLinkExt });
  if (c.chan === 'event') return mini(G.id, 'calendar');
  return (await import('./person.mjs')).chat(c.id);
}

export function openChans(stage, { room, edit } = {}) {
  return stage.push((v) => {
    v.title(edit ? '頻道設定' : '頻道');
    const B = bind(v, stage, room, (G) => {
      const boss = may(G, 'manage');
      v.right(boss && iconBtn('plus', '新增頻道', () => openChan(stage, { room: G.id })));
      if (!G.chans.length) return empty({ icon: 'hash', title: '還沒有頻道', text: '把聊天、討論、語音分開放，各看各的。', action: boss ? { label: '新增頻道', onclick: () => openChan(stage, { room: G.id }) } : null });
      if (!edit) return [h('div.so-card.gc-card', chanRow(G, { id: G.id, name: '大廳' }, stage.run(async () => (await import('./person.mjs')).chat(G.id))), G.chans.map((c) => chanRow(G, c, stage.run(() => enter(stage, G, c)))))];
      return h('div.so-list', { role: 'group', key: 'sort', ref: sortable('.so-row', (ids) => rpc('chan_sort', { p_room: G.id, p_ids: ids }).then(B.load, (e) => { stage.fail(e); B.load(); })) },
        G.chans.map((c) => h('div.gc-edit', { key: c.id, data: { id: c.id } }, row({ icon: chanIcon(c), title: name(c.name), value: c.locked ? '部分身分' : '', chevron: false, onclick: () => openChan(stage, { room: G.id, id: c.id }) }), G.chans.length > 1 && h('span.gc-grip', { 'data-grip': '', role: 'button', tabindex: '0', 'aria-label': '拖曳排序：' + c.name }, icon('grip')))));
    });
  });
}

const WHO = [['view', '查看'], ['talk', '發言'], ['media', '傳圖片與檔案'], ['mini', '使用小程式'], ['ai', '帶 AI 角色']];
export function openChan(stage, { room, id } = {}) {
  let d = null, start = '';
  return stage.push((v) => {
    v.title(id ? '頻道設定' : '新增頻道');
    const init = (G) => {
      const c = id ? G.chans.find((x) => x.id === id) : null, over = (id && G.set.chans?.find((x) => x.id === id)?.over) || [], member = G.set.roles?.find((r) => G.roles.find((x) => x.id === r.id)?.kind === 'member');
      const mo = over.find((o) => o.role === member?.id) || { allow: [], deny: [] };
      d = { chan: c?.chan || 'text', name: c?.name || '', topic: c?.topic || '', tags: [...(c?.tags || [])], keep: over, open: {} };
      for (const [k] of WHO) { const shut = mo.deny.includes(k) || (member && !member.rights.includes(k) && !mo.allow.includes(k)); d.open[k] = shut ? over.filter((o) => o.role !== member?.id && o.allow.includes(k)).map((o) => o.role) : null; }
      start = JSON.stringify(d);
    };
    const B = bind(v, stage, room, (G) => {
      if (!d || (JSON.stringify(d) === start && !v.dirty)) init(G);
      const c = id && G.chans.find((x) => x.id === id); if (id && !c) return empty({ title: '頻道已刪除' });
      const put = (p) => { Object.assign(d, p); v.dirty = true; v.redraw(); }, roles = G.roles.filter((r) => r.kind !== 'owner' && r.kind !== 'member');
      v.foot(btn(id ? '儲存' : '新增', stage.run(async () => {
        const over = [{ role: 'member', deny: WHO.map((x) => x[0]).filter((k) => d.open[k]), allow: WHO.map((x) => x[0]).filter((k) => !d.open[k] && memberLacks(G, k)) }];
        const at = new Map(); for (const [k] of WHO) for (const r of d.open[k] || []) at.set(r, [...(at.get(r) || []), k]);
        for (const o of d.keep) { const e = o.allow.filter((x) => x === 'pin' || x === 'clean'); if (e.length && G.roles.find((r) => r.id === o.role)?.kind !== 'member') at.set(o.role, [...(at.get(o.role) || []), ...e]); }
        for (const [role, allow] of at) over.push({ role, allow });
        const any = over[0].deny.length || over[0].allow.length || over.length > 1 || d.keep.length;
        await rpc('chan_save', { p_room: G.id, p_id: id || null, p_patch: { ...(id ? {} : { chan: d.chan }), name: d.name, topic: d.topic, ...(d.chan === 'forum' ? { tags: d.tags } : {}), ...(any ? { over } : {}) } });
        v.ask = null; stage.toast(id ? '已儲存' : '頻道已新增'); v.close(true);
      }), { kind: 'main', block: true, disabled: !d.name.trim() }));
      v.ask = v.dirty ? () => stage.confirm({ title: '放棄變更', text: '這次的修改還沒儲存。', ok: '放棄', danger: true }) : null;
      return [
        !id && h('div.gc-kinds', { key: 'kinds', role: 'radiogroup', 'aria-label': '頻道類型' }, Object.entries(CHAN).map(([k, [label, glyph]]) => h('button', { key: k, role: 'radio', 'aria-checked': d.chan === k, onclick: () => put({ chan: k }) }, icon(glyph), h('b', label)))),
        field('名稱', input({ value: d.name, max: 20, placeholder: { text: '日常', voice: '客廳', forum: '討論區', event: '線下活動' }[d.chan], oninput: (t) => put({ name: t }) }), { key: 'name' }),
        d.chan !== 'event' && field('主題', input({ value: d.topic, max: 60, placeholder: '選填', oninput: (t) => put({ topic: t }) }), { key: 'topic' }),
        d.chan === 'forum' && section('主題分類', { key: 'tags' }, h('div', chips([...d.tags.map((t) => [t, t, 'x']), ...(d.tags.length < 10 ? [['+', '新增', 'plus']] : [])], null, stage.run(async (t) => {
          if (t !== '+') { put({ tags: d.tags.filter((x) => x !== t) }); return; }
          const n = await stage.ask({ title: '新增分類', max: 8, allowEmpty: false, check: (s) => (d.tags.includes(s) ? '已經有這個分類了。' : '') }); if (n) put({ tags: [...d.tags, n] });
        }), { off: true, label: '分類' }))),
        section('誰可以', { key: 'who' }, list(WHO.filter(([k]) => (d.chan === 'event' ? k === 'talk' : d.chan === 'voice' ? k === 'view' || k === 'talk' : d.chan === 'forum' ? k === 'view' || k === 'talk' || k === 'media' : true)).map(([k, label]) => row({ key: k, title: label, value: d.open[k] ? (d.open[k].length === 1 ? name(roles.find((r) => r.id === d.open[k][0] || r.kind === d.open[k][0])?.name || '1 個身分') : d.open[k].length ? d.open[k].length + ' 個身分' : '僅群主') : '所有成員',
          onclick: stage.run(async () => { const r = await who(stage, label, d.open[k], roles); if (r !== undefined) put({ open: { ...d.open, [k]: r } }); }) })))),
        id && list(row({ key: 'drop', title: '刪除頻道', bad: true, onclick: stage.run(async () => {
          if (!(await stage.confirm({ title: '刪除「' + c.name + '」', text: { forum: '主題與回覆都會刪除，無法復原。', voice: '正在通話的人會中斷連線。', event: '只會移除這個入口，日曆裡的活動不受影響。' }[c.chan] || '這個頻道的訊息都會刪除，無法復原。', ok: '刪除', danger: true }))) return;
          await rpc('chan_drop', { p_room: G.id, p_id: id }); v.ask = null; stage.toast('頻道已刪除'); v.close(true);
        }) }))
      ];
    });
  });
}
const memberLacks = (G, k) => { const id = G.roles.find((r) => r.kind === 'member')?.id, m = G.set.roles?.find((r) => r.id === id); return !!m && !m.rights.includes(k); };
/** 所有成員，或只有勾選的身分 */
async function who(stage, label, now, roles) {
  const seeds = roles.length ? roles : [{ id: 'admin', kind: 'admin', name: '管理員', tone: 1 }, { id: 'host', kind: 'host', name: '主持人', tone: 3 }, { id: 'maker', kind: 'maker', name: '創作者', tone: 6 }];
  let some = !!now; const on = new Set(now || seeds.filter((r) => r.kind === 'admin' || r.kind === 'host').map((r) => r.id));
  const s = stage.sheet({ title: '誰可以' + label.replace(/^(傳|使用|帶)/, '$1'), body: () => h('div.so-list.flat', row({ key: 'all', lead: h('span.gr-lead', icon('users')), title: '所有成員', checked: !some, onclick: () => { some = false; s.redraw(); } }),
    seeds.map((r) => row({ key: r.id, lead: h('span.gr-lead', dot(r.tone)), title: name(r.name), checked: some && on.has(r.id), square: true, onclick: () => { if (!some) { some = true; on.clear(); on.add(r.id); } else if (on.has(r.id)) on.delete(r.id); else on.add(r.id); s.redraw(); } }))),
    foot: [btn('確定', () => s.close(some ? [...on] : null), { kind: 'main' })] });
  return s.done;
}
