// 查找聊天記錄（一個聊天室）。關鍵字、種類、誰說的、哪一天；都在伺服器查，一次 30 則（warmth_link_find、warmth_link_chat_days）。
// 還沒打字的時候是一個月的月曆：顏色越深那天聊越多，按下去回到那天的第一句。訊息串裡的也找得到。
//   openSearch(stage, { room, q, people:[{id,name,avatar,me}], jump(row), old() })　q：一打開就找這個；old：伺服器還沒更新時改開舊的那一頁
import { h, icon, css, live, empty, waiting, broken, finder, chips, iconBtn, time } from './kit.mjs';
import { rpc } from './net.mjs';
import { line, thumb, look, more, goTo, isVideo, wait } from './found.mjs';

const KINDS = [['all', '全部'], ['photo', '圖片影片'], ['file', '檔案'], ['link', '連結'], ['music', '音樂'], ['voice', '語音']];
const NONE = { photo: '沒有圖片或影片', file: '沒有檔案', link: '沒有連結', music: '沒有音樂', voice: '沒有語音', all: '沒有找到' };

export async function openSearch(stage, { room, q: ask = '', people = [], jump, old } = {}) {
  await css(import.meta.url, './found.css');
  return stage.push((v) => {
    v.title('查找聊天記錄'); const person = (id) => people.find((p) => p.id === id) || { id, name: '' };
    let q = ask.slice(0, 80), kind = 'all', who = null, rows = null, more_ = false, err = null, turn = 0, busy = false;
    const now = new Date(); let y = now.getFullYear(), m = now.getMonth(), days = new Map(), cal = {}, first = null;
    const plain = () => kind === 'all' && !q.trim() && !who;
    const find = async (next) => {
      if (plain()) { rows = null; err = null; v.redraw(); return; } if (next && busy) return; const my = ++turn; busy = true; if (!next) { rows = null; v.redraw(); }
      try { const r = await rpc('find', { p_room: room, p_query: q.trim(), p_kind: kind, p_sender: who, p_before: next ? rows.at(-1).id : null, p_limit: kind === 'photo' ? 60 : 30 }); if (my !== turn) return; rows = next ? rows.concat(r.rows) : r.rows; more_ = r.more; err = null; } catch (e) { if (my !== turn) return; if (e.code === 'MISSING' && old) return old(); err = e; } finally { if (my === turn) busy = false; }
      v.redraw();
    };
    const month = async () => {
      const key = y + '-' + m; if (cal[key]) { days = cal[key]; v.redraw(); return; } days = new Map(); v.redraw();
      try { const r = await rpc('chat_days', { p_room: room, p_since: new Date(y, m, 1).toISOString(), p_until: new Date(y, m + 1, 1).toISOString(), p_shift: -new Date(y, m, 15).getTimezoneOffset() }); cal[key] = new Map(r.days.map((d) => [d.d, d])); first = r.first ? new Date(r.first) : new Date(); if (key === y + '-' + m) days = cal[key]; } catch (e) { if (e.code === 'MISSING' && old) return old(); err = e; } v.redraw();
    };
    const turnTo = (by) => { const d = new Date(y, m + by, 1); y = d.getFullYear(); m = d.getMonth(); month(); };
    const calendar = () => { const max = Math.max(1, ...[...days.values()].map((d) => d.n)), today = time.dayKey(); return h('section.fd-cal', { key: 'cal' }, h('header', h('h2', y + ' 年 ' + (m + 1) + ' 月'), iconBtn('chevron-left', '上個月', () => turnTo(-1), { disabled: first && new Date(y, m, 1) <= first }), iconBtn('chevron-right', '下個月', () => turnTo(1), { disabled: y === now.getFullYear() && m === now.getMonth() })),
      h('div.fd-days', [...'日一二三四五六'].map((d) => h('span', d)), time.monthGrid(y, m).map((c) => { const d = c.in && days.get(c.key), cls = [!c.in && 'out', c.key === today && 'today']; return d ? h('button', { class: cls, style: { '--heat': 20 + Math.round(Math.sqrt(d.n / max) * 55) + '%' }, 'aria-label': (m + 1) + ' 月 ' + c.day + ' 日，' + d.n + ' 則', onclick: () => goTo({ id: d.id, room }, jump) }, String(c.day)) : h('i', { class: cls }, String(c.day)); }))); };
    const pickWho = async () => { const id = await stage.choose({ title: '誰說的', value: who || '', items: [{ id: '', icon: 'users', title: '所有人' }, ...people.map((p) => ({ id: p.id, person: p, title: p.name }))] }); if (id == null) return; who = id || null; chosen(); find(); };
    const result = () => {
      if (kind === 'photo') { const parts = []; for (const r of rows) { const k = time.dayKey(r.at).slice(0, 7); if (parts.at(-1)?.k !== k) parts.push({ k, list: [] }); parts.at(-1).list.push(r); }
        return parts.map((p) => [h('h3.fd-head', { key: p.k }, +p.k.slice(0, 4) === now.getFullYear() ? +p.k.slice(5) + ' 月' : p.k.slice(0, 4) + ' 年 ' + +p.k.slice(5) + ' 月'), h('div.fd-wall', { key: 'w' + p.k }, p.list.map((r) => h('button', { key: r.id, 'aria-label': (isVideo(r) ? '影片' : '圖片') + '，' + r.who + '，' + time.at(r.at), onclick: () => (isVideo(r) ? goTo(r, jump) : look(stage, rows.filter((x) => !isVideo(x)), rows.filter((x) => !isVideo(x)).indexOf(r), jump)) }, thumb(r, { key: 'p' }), isVideo(r) && h('small', icon('play'), r.dur ? time.track(r.dur) : ''))))]); }
      return rows.map((r) => line(r, { q, person: person(r.sender), onclick: () => goTo(r, jump) }));
    };
    const go = wait(() => find(), 320);
    const top = h('div.fd-top'), bar = live(top, () => [finder({ value: q, placeholder: '搜尋聊天記錄', oninput: (t) => { q = t.slice(0, 80); go(); } }),
      chips(KINDS, kind, (k) => { kind = k; bar(); find(); }, { line: true, label: '種類' })]); v.head.after(top); v.on(() => bar.stop());
    const chosen = () => { v.title('查找聊天記錄', { sub: who ? person(who).name : '' }); if (people.length > 1) v.right(iconBtn('user', '誰說的', pickWho, { on: !!who })); }; chosen();
    v.draw(() => [err ? broken(err, () => { err = null; cal = {}; if (plain()) month(); else find(); }) : plain() ? calendar() : !rows ? waiting('搜尋中…') : !rows.length ? empty({ icon: 'search', title: NONE[q.trim() ? 'all' : kind] }) : [h('div', { key: 'res' }, result()), more_ && more(() => find(true))]]);
    if (q) find(); month();
  });
}
