// 身分組與權限：每個身分一頁，勾選可以做的事，也能「照這個身分看」整個群會長什麼樣子。
//   openRoles(stage, { room })
// 一定要成立的事：不能給出自己沒有的權限、只有群主能動管理員那一級，由伺服器擋；這裡先把動不了的開關變灰。
import { h, icon, btn, iconBtn, row, list, section, field, input, switchRow, empty, waiting, broken, avatar, name, nameOf } from './kit.mjs';
import { rpc } from './net.mjs';
import { bind } from './group.mjs';
import { RIGHTS, dot, may, person, mine, rolesOf } from './group-kit.mjs';
import { chanIcon } from './group-chan.mjs';

const SEEDS = [['owner', '群主', 5], ['admin', '管理員', 1], ['host', '主持人', 3], ['maker', '創作者', 6], ['member', '成員', null]];
export function openRoles(stage, { room } = {}) {
  return stage.push((v) => {
    v.title('身分組');
    const B = bind(v, stage, room, (G) => {
      const boss = may(G, 'manage'), roles = G.roles.length ? G.roles : SEEDS.map(([kind, label, tone]) => ({ id: kind, kind, name: label, tone })), count = (r) => (r.kind === 'owner' ? 1 : r.kind === 'member' ? G.members.length : G.members.filter((m) => m.roles?.includes(r.id)).length);
      v.right(boss && iconBtn('plus', '新增身分組', stage.run(async () => { const t = await stage.ask({ title: '新增身分組', max: 12, placeholder: '例：翻譯組', allowEmpty: false, raw: true }); if (!t) return; const r = await rpc('role_save', { p_room: G.id, p_patch: { name: t } }); await B.load(); if (r.id) openRole(stage, { room: G.id, id: r.id }); })));
      return h('div.so-list', { key: 'roles' }, roles.map((r) => row({ key: r.id, lead: h('span.gr-lead', dot(r.tone)), title: name(r.name), value: count(r) ? count(r) + ' 位' : '沒有人', onclick: () => openRole(stage, { room: G.id, id: r.id, kind: r.kind }) })));
    });
  });
}

function openRole(stage, { room, id, kind }) {
  return stage.push((v) => {
    const B = bind(v, stage, room, (G) => {
      const r = G.roles.find((x) => x.id === id || (kind && kind !== 'custom' && x.kind === kind)) || (kind && SEEDS.filter((s) => s[0] === kind).map(([k, label, tone]) => ({ id: k, kind: k, name: label, tone, seed: true }))[0]); if (!r) return empty({ title: '身分組已刪除' });
      const seedRights = { owner: RIGHTS.map((x) => x[0]), admin: RIGHTS.map((x) => x[0]), host: ['view', 'talk', 'media', 'mini', 'invite', 'ai', 'announce', 'pin', 'clean'] }[r.kind] || ['view', 'talk', 'media', 'mini', 'invite', 'ai'];
      const info = G.set.roles?.find((x) => x.id === r.id), rights = r.kind === 'owner' ? seedRights : info?.rights || seedRights, base = G.roles.length ? G.set.roles.find((x) => x.id === G.roles.find((y) => y.kind === 'member')?.id)?.rights || [] : [], owner = G.me.owner, core = G.me.core || [];
      const free = may(G, 'manage') && r.kind !== 'owner' && (owner || !rights.includes('manage')), people = r.kind === 'member' ? [] : G.members.filter((m) => (r.kind === 'owner' ? m.owner : m.roles?.includes(r.id)));
      const put = async (patch) => { await rpc('role_save', { p_room: G.id, p_role: r.id, p_patch: patch }); await B.load(); };
      v.title(name(r.name)); v.right(may(G, 'manage') && iconBtn('eye', '照這個身分看', () => openView(stage, { G, r })));
      return [
        free && list(row({ key: 'name', title: '名稱', value: name(r.name), onclick: stage.run(async () => { const t = await stage.ask({ title: '名稱', value: r.name, max: 12, allowEmpty: false, raw: true }); if (t && t !== r.name) await put({ name: t }); }) }),
          r.kind !== 'member' && h('div.gr-tones', { key: 'tone', role: 'radiogroup', 'aria-label': '顏色' }, h('b', '顏色'), h('span', [0, 1, 2, 3, 4, 5, 6, 7].map((t) => h('button', { key: t, role: 'radio', 'aria-checked': r.tone === t, 'aria-label': '顏色 ' + (t + 1), onclick: stage.run(() => put({ tone: t })) }, dot(t)))))),
        section(r.kind === 'member' ? '所有成員都可以' : '可以', { key: 'can' }, h('div.so-list', RIGHTS.filter(([k]) => r.kind !== 'member' || !['members', 'manage'].includes(k)).map(([k, label, sub]) => {
          const locked = !free || (!owner && (!core.includes(k) || k === 'manage')), from = r.kind !== 'member' && r.kind !== 'owner' && base.includes(k) && !rights.includes(k);
          return locked || from ? row({ key: k + 'x', title: label, sub, class: 'gr-fix', value: from ? '同成員' : '', end: from ? null : icon(rights.includes(k) ? 'check' : 'minus', rights.includes(k) ? 'gr-yes' : 'gr-no') })
            : switchRow({ key: k + rights.includes(k), title: label, sub, on: rights.includes(k), onchange: (on) => put({ rights: on ? [...rights, k] : rights.filter((x) => x !== k) }) });
        }))),
        r.kind !== 'member' && section('成員', { key: 'who', more: r.kind !== 'owner' && (free || may(G, 'members')) ? { label: '新增', onclick: stage.run(async () => { const m = await pick(stage, G, r); if (!m) return; await rpc('role_give', { p_room: G.id, p_user: m.id, p_roles: [...new Set([...(m.roles || []), r.id])] }); await B.load(); stage.toast('已加入「' + r.name + '」'); }) } : null },
          people.length ? h('div.so-list', people.map((m) => row({ key: m.id, person: m, title: name(nameOf(m)), chevron: false, onclick: () => person(stage, G, m.id, B.load) }))) : h('p.gr-none', '還沒有人')),
        free && r.kind === 'custom' && list(row({ key: 'drop', title: '刪除身分組', bad: true, onclick: stage.run(async () => { if (!(await stage.confirm({ title: '刪除「' + r.name + '」', text: '擁有這個身分的成員會失去它帶來的權限，無法復原。', ok: '刪除', danger: true }))) return; await rpc('role_drop', { p_room: G.id, p_role: r.id }); v.close(); stage.toast('身分組已刪除'); }) }))
      ];
    });
  });
}
const pick = async (stage, G, r) => { const id = await stage.choose({ title: '加入「' + r.name + '」', items: G.members.filter((m) => !m.owner && !(m.roles || []).includes(r.id) && (m.me || G.me.level > (m.level || 0))).map((m) => ({ id: m.id, person: m, title: name(nameOf(m)) })) }); return G.members.find((m) => m.id === id); };

/** 照這個身分看：頻道抽屜會長什麼樣子、每個頻道能做什麼 */
function openView(stage, { G, r }) {
  let d = null, error = null;
  return stage.push((v) => {
    v.title(['以「', name(r.name), '」查看']);
    const load = async () => { try { d = await rpc('role_view', { p_room: G.id, p_role: r.id }); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting();
      const see = d.chans.filter((c) => c.rights.includes('view')), not = d.chans.filter((c) => !c.rights.includes('view')), can = (x) => ['talk', 'media', 'mini', 'ai', 'pin', 'clean'].filter((k) => x.includes(k)).map((k) => ({ talk: '發言', media: '傳圖', mini: '小程式', ai: '帶 AI', pin: '置頂', clean: '管理' })[k]);
      const all = can(d.rights).length, line = (c, rights) => { const l = can(rights); let miss; return row({ key: c.id, lead: h('span.gr-lead', icon(chanIcon(c))), title: name(c.name), value: !rights.includes('talk') ? '僅查看' : l.length >= all ? '' : (miss = ['媒體與檔案', '小程式', 'AI 角色'].filter((_, i) => !rights.includes(['media', 'mini', 'ai'][i]))).length === 1 ? '不能用' + miss[0] : miss.length ? miss.length + ' 項限制' : '' }); };
      return [section('看得到', { key: 'yes' }, h('div.so-list', line({ id: G.id, name: '大廳' }, d.rights), see.map((c) => line(c, c.rights)))), not.length > 0 && section('看不到', { key: 'no' }, h('div.so-list.gr-dimmed', not.map((c) => row({ key: c.id, lead: h('span.gr-lead', icon(chanIcon(c))), title: name(c.name) }))))];
    });
    load();
  });
}
