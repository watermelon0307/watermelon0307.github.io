// 同好：上面是真的好友（點了去好友頁），下面是自己寫的筆記。
// 筆記只存在這台裝置的 IndexedDB（anima-db.mjs 的 mates），這個檔案沒有任何一行把它送出去。
import { h, icon, iconBtn, btn, row, list, section, field, input, area, select, switchRow, finder, avatar, empty, waiting, name, nameOf, time, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { pickPhotos } from '../social/media.mjs';
import { signedIn } from './room.mjs';
import { mates, RELS } from './anima-db.mjs';
await css(import.meta.url, './nest.css');

const met = (s) => { const n = s ? -time.dayGap(time.fromKey(s)) : NaN; return Number.isFinite(n) && n >= 0 ? '認識第 ' + (n + 1) + ' 天' : ''; };
/** 筆記上的頭像：有放照片就用，沒有就是名字的第一個字 */
export function mug(m, size) { const el = avatar({ nickname: m.nick }, size); if (m.avatar) mates.pic(m.avatar).then((u) => { if (/^data:image\//.test(u)) el.replaceChildren(h('img', { src: u, alt: '' })); }); return h('span', { key: 'a' + m.id + (m.avatar || ''), keep: true, style: { display: 'block', flex: 'none' } }, el); }
const line = (m) => [m.works, m.oshi && '推 ' + m.oshi].filter(Boolean).join('・') || m.place || met(m.met);

export function openMates(stage) {
  return stage.push((v) => {
    let notes = null, friends = null, q = ''; v.title('同好', { big: true }); v.right(iconBtn('plus', '新增筆記', () => openEdit(stage)));
    const load = () => mates.all().then((l) => { notes = l; if (v.alive) v.redraw(); });
    v.draw(() => {
      if (!notes) return waiting(); const k = q.trim().toLowerCase(), hit = (...t) => !k || t.some((x) => x && String(x).toLowerCase().includes(k)), fs = (friends || []).filter((f) => hit(nameOf(f), f.nickname, f.handle)), ns = notes.filter((m) => hit(m.nick, m.works, m.oshi, m.place, ...(m.tags || []))), many = notes.length + (friends?.length || 0) > 8;
      if (!notes.length && !friends?.length) return empty({ icon: 'users', title: '記下第一位同好', action: { label: '新增筆記', onclick: () => openEdit(stage) } });
      return [many && finder({ value: q, placeholder: '搜尋同好', oninput: (t) => { q = t; v.redraw(); } }),
        fs.length > 0 && section('好友', { key: 'f' }, list(fs.slice(0, k ? 50 : 6).map((f) => row({ key: f.id, person: f, title: name(nameOf(f)), onclick: () => go(stage, 'friend', { id: f.id }) })), !k && fs.length > 6 && row({ key: 'all', icon: 'users', title: '所有好友', value: fs.length + ' 位', onclick: () => go(stage, 'contacts') }))),
        ns.length > 0 && section('我的筆記', { key: 'n', note: '只存在這台裝置，不會上傳，也沒有人看得到。' }, list(ns.map((m) => row({ key: m.id, lead: mug(m, 44), title: h('span', { 'data-no-hans': '' }, m.nick), sub: line(m), value: m.npc ? '角色' : m.rel, onclick: () => openOne(stage, { id: m.id }) })))),
        k && !fs.length && !ns.length && empty({ small: true, title: '沒有找到' }),
        !notes.length && btn('新增筆記', () => openEdit(stage), { key: 'add', kind: 'ghost', icon: 'pencil' })];
    });
    v.onShow(load); load(); if (signedIn()) import('../social/share.mjs').then((m) => m.contacts((c) => { friends = c.friends || []; if (v.alive) v.redraw(); })).catch(() => { friends = []; if (v.alive) v.redraw(); });
  });
}
export function openOne(stage, { id }) {
  return stage.push((v) => {
    let m = null; const load = () => mates.all().then((l) => { m = l.find((x) => x.id === id) || 0; if (v.alive) { v.title(m ? h('span', { 'data-no-hans': '' }, m.nick) : '同好'); v.redraw(); } });
    v.title('同好').right(iconBtn('pencil', '編輯', () => m && openEdit(stage, { m })), iconBtn('trash', '刪除', async () => { if (!m || !await stage.confirm({ title: '刪除「' + m.nick + '」？', text: '這一頁筆記會從這台裝置刪掉。', ok: '刪除', danger: true })) return; const undo = await mates.drop(id); v.close(); stage.toast('已刪除', { action: { label: '復原', run: () => undo().then(() => stage.top?.shows.forEach((f) => f())) } }); }));
    v.draw(() => (m === null ? waiting() : !m ? empty({ title: '這一頁已經刪掉了' }) : [
      h('div.nt-mate', { key: 'top' }, mug(m, 88), h('div', h('h2', { 'data-no-hans': '' }, m.nick), h('p', [m.npc ? '角色' : m.rel, met(m.met)].filter(Boolean).join('・')))),
      m.note && h('div.nt-paper', { key: 'note' }, h('small', icon('lock', 13), '只有你看得到'), h('p', { 'data-no-hans': '' }, m.note)),
      h('dl.nt-dl', { key: 'dl' }, [['在哪認識', m.place], ['認識日期', m.met && time.fullDate(time.fromKey(m.met))], ['一起的坑', m.works], ['推角', m.oshi], ['喜好與雷點', m.pref], ['標籤', (m.tags || []).join('、')]].filter((x) => x[1]).map(([k, t]) => h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, t))))
    ])); v.onShow(load); load();
  });
}
export function openEdit(stage, { m } = {}) {
  return stage.push((v) => {
    const d = { nick: '', rel: '同好', place: '', met: time.dayKey(), works: '', oshi: '', pref: '', note: '', npc: false, avatar: '', ...(m || {}), tags: (m?.tags || []).join('、') }; let dirty = false, err = ''; const set = (k) => (t) => { d[k] = t; dirty = true; };
    v.title(m ? '編輯筆記' : '新增筆記'); v.guard(async () => (dirty ? stage.confirm({ title: '放棄這次的內容？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    v.draw(() => [h('button.nt-mug', { key: 'p', onclick: stage.run(async () => { const [p] = await pickPhotos({ multi: false, side: 480, bytes: 120000, square: true }); if (p) { d.avatar = await mates.addPic(p.data); dirty = true; v.redraw(); } }), 'aria-label': '換頭像' }, mug({ ...d, id: 'e', nick: d.nick || '？' }, 80), h('i', icon('image', 15))),
      field('暱稱', input({ value: d.nick, max: 24, placeholder: '輸入暱稱', oninput: set('nick') }), { error: err }), field('關係', select(RELS.map((r) => [r, r]), d.rel, set('rel'))), field('在哪認識', input({ value: d.place, max: 40, placeholder: '場次、群組、社群', oninput: set('place') })), field('認識日期', input({ type: 'date', value: d.met, oninput: set('met') })),
      field('一起的坑', input({ value: d.works, max: 60, oninput: set('works') })), field('推角', input({ value: d.oshi, max: 60, oninput: set('oshi') })), field('喜好與雷點', input({ value: d.pref, max: 80, oninput: set('pref') })), field('標籤', input({ value: d.tags, max: 120, placeholder: '用頓號分開', oninput: set('tags') })),
      field('筆記', area({ value: d.note, max: 600, rows: 4, oninput: set('note') }), { hint: '只存在這台裝置，不會上傳。' }), list(switchRow({ title: '這是角色，不是真人', on: d.npc, onchange: set('npc') }))]);
    v.foot(btn('儲存', stage.run(async () => { if (!d.nick.trim()) { err = '輸入暱稱'; v.redraw(); return; } await mates.put({ ...d, nick: d.nick.trim(), tags: d.tags.split(/[、,，]+/).map((t) => t.trim()).filter(Boolean).slice(0, 12) }); dirty = false; v.close(); }), { kind: 'main' }));
  });
}
