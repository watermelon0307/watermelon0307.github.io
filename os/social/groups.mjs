// 群聊：我在的真人群、和角色開的 AI 群，一頁看完。右上角建立新的群。
//   openGroups(stage)      newGroup(stage, 先選好的人)
// 真人群 rpc('groups')（只列主群，頻道在群裡面看）；AI 群在這台裝置上（/api/conversations，Group.html），不經過伺服器。
import { h, btn, iconBtn, avatar, row, list, section, finder, input, field, empty, waiting, broken, name, nameOf } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, cache, watch, me, maybe } from './net.mjs';
import { contacts, pickFriends } from './share.mjs';
import { chat } from './person.mjs';
await css(import.meta.url, './friend.css');

/** 沒設頭像的群：前幾位成員拼成一格 */
function face(g, faces) {
  if (g.avatar) return avatar({ id: g.id, nickname: g.name, avatar: g.avatar }, 44, { group: true });
  const who = [...g.heads.map((p) => faces.get(p.id) || p), me()].filter(Boolean).slice(0, 4);
  return who.length < 2 ? avatar({ id: g.id, nickname: g.name }, 44, { group: true }) : h('span.fg-mix', { 'aria-hidden': 'true', class: who.length === 3 && 'odd' }, who.map((p) => avatar(p, 18)));
}
/** 選好友 → 取名 → 建立。回傳聊天室編號 */
export async function newGroup(stage, first = [], t = '') {
  const ids = await pickFriends(stage, { title: '選擇成員', value: first, max: 49, ok: '下一步' }); if (!ids?.length) return null;
  const all = (await contacts().catch(() => null))?.friends || [], who = ids.map((i) => all.find((f) => f.id === i)).filter(Boolean), auto = who.slice(0, 3).map((f) => f.nickname).join('、'); let redo = false;
  const s = stage.sheet({ title: '群聊名稱', focus: true, body: [h('div.so-avs', { style: { '--d': '40px', marginBottom: '18px' } }, who.slice(0, 7).map((p) => avatar(p, 40))), field('名稱', input({ value: t, max: 30, raw: true, placeholder: auto || '週末桌遊', oninput: (x) => { t = x; }, onenter: () => s.f?.querySelector('button').click() }))],
    foot: btn('建立群聊', stage.run(async () => { try { s.close((await rpc('group_create', { p_name: t.trim() || auto.slice(0, 30), p_ids: ids })).room); } catch (e) { if (e.code === 'LINK_NO_INVITE') { redo = true; s.close(); } throw e; } }), { kind: 'main' }) });
  const r = await s.done; return typeof r === 'string' ? r : redo ? newGroup(stage, ids, t) : null;   // 有人不開放：說了是誰，回到剛才選好的那幾位，拿掉他就好
}
/** 這台裝置上和角色開的群 */
async function aiGroups() { try { const r = await window.WOS?.api?.('/api/conversations'); return (Array.isArray(r) ? r : []).filter((c) => c.type === 'group'); } catch { return []; } }

export function openGroups(stage) {
  const box = cache('groups', 1500000); let mine = box.get(), ai = [], faces = new Map(), q = '', error = null, most = 60;
  return stage.push((v) => {
    v.title('群聊').right(iconBtn('plus', '建立群聊', stage.run(async () => { const r = await newGroup(stage); if (r) { stage.toast('群聊已建立'); chat(r); } })));
    const load = async () => {
      const old = new Map((mine || []).map((g) => [g.id, g]));
      try {
        const r = await maybe(rpc('groups', { p_known: Object.fromEntries([...old].filter(([, g]) => g.face).map(([k, g]) => [k, g.face])) }), null);
        // 伺服器還沒更新：用聊天列表湊出來，至少點得開
        mine = r ? r.groups.map((g) => ({ ...g, avatar: g.avatar || (old.get(g.id)?.face === g.face ? old.get(g.id).avatar : null) })) : (await rpc('rooms')).rooms.filter((x) => x.kind === 'group' && !x.parent).map((x) => ({ id: x.id, name: x.name, n: x.n, avatar: x.avatar, muted: x.muted, pinned: x.pinned, ai: x.ai, heads: [] }));
        box.set(mine); error = null;
      } catch (e) { error = e; }
      if (v.alive) v.redraw();
    };
    const line = (g) => row({ key: g.id, lead: face(g, faces), class: 'person', title: name(g.name || '群聊'), tag: g.owner ? '群主' : null, tagTone: 'quiet', sub: g.n + ' 位成員' + (g.ai ? '・含 AI 角色' : ''), value: g.muted ? '免打擾' : '', chevron: false, onclick: () => chat(g.id) });
    v.draw(() => {
      if (!mine) return error ? broken(error, load) : waiting();
      const key = q.trim().toLowerCase(), hit = (t) => !key || String(t).toLowerCase().includes(key), a = mine.filter((g) => hit(g.name)), b = ai.filter((g) => hit(g.title || ''));
      if (!mine.length && !ai.length) return empty({ icon: 'users', title: '還沒有群聊', action: { label: '建立群聊', onclick: stage.run(async () => { const r = await newGroup(stage); if (r) chat(r); }) } });
      return [mine.length + ai.length > 8 && finder({ value: q, placeholder: '搜尋群聊', oninput: (t) => { q = t; v.redraw(); } }),
        a.length > 0 && section(ai.length ? '好友群' : null, { key: 'a' }, list(a.slice(0, most).map(line)), a.length > most && btn('顯示更多', () => { most += 60; v.redraw(); }, { kind: 'text', block: true })),
        b.length > 0 && section('AI 群', { key: 'b' }, list(b.map((g) => row({ key: g.id, person: { id: g.id, nickname: g.title, avatar: g.avatar }, group: true, title: name(g.title || 'AI 群'), sub: ((g.characterIds || g.members || []).length || 0) + ' 位角色', chevron: false, onclick: () => { try { sessionStorage.setItem('warmth.group.open', g.id); } catch { /* 只打開列表 */ } window.WOS.go('Group.html'); } })))),
        !a.length && !b.length && h('p.so-note', { key: 'no', style: { padding: '0 24px' } }, '沒有符合的群聊')];
    });
    contacts((c) => { faces = new Map(c.friends.map((f) => [f.id, { id: f.id, nickname: nameOf(f), avatar: f.avatar }])); if (v.alive) v.redraw(); }).catch(() => {});
    aiGroups().then((x) => { ai = x; if (v.alive) v.redraw(); });
    v.on(watch('list', load, { first: true }).stop);
  });
}
