// 認識時間軸、紀念日，和它們共用的「記一筆」。
//   openLine(stage, { id, open })          整條時間軸；open＝先打開哪一筆
//   openDays(stage, { id })                和這位好友的紀念日
//   openEntry(stage, { id, kind, day, done })  新增或修改：kind 'day' 紀念日、'event' 時間軸上的一筆
// 資料在伺服器 warmth_link_days（0303）：只給自己看的，別人拿不到；「一起留下」要對方同意才算數。
import { h, icon, btn, iconBtn, row, list, section, switchRow, field, area, input, chips, waiting, broken, empty, name, nameOf, time } from './kit.mjs';
import { rpc, cache, watch, maybe } from './net.mjs';
import { sendCard } from './share.mjs';
import { lineOf, lineRows, dayN } from './bond.mjs';

const who = (id) => cache('contacts', 2500000).get()?.friends.find((x) => x.id === id) || { id };
const act = (id, action, p_id = null, p_data = {}) => rpc('day', { p_friend: id, p_action: action, p_id, p_data });
const REMIND = [[-1, '不提醒'], [0, '當天'], [1, '1 天前'], [3, '3 天前'], [7, '7 天前']];

export function openEntry(stage, { id, kind = 'event', day = null, done } = {}) {
  const isDay = (day?.kind || kind) === 'day', d = { title: day?.title || '', body: day?.body || '', day: day?.day || time.dayKey(), yearly: day ? day.yearly : isDay, remind: day ? day.remind : isDay ? 0 : -1, shared: day?.shared || false }; let bad = '';
  const s = stage.sheet({ title: day ? '編輯' : isDay ? '新增紀念日' : '記一筆', focus: !day, body: () => [
    field('標題', input({ value: d.title, max: 40, raw: true, placeholder: isDay ? '第一次見面' : '一起去看海', oninput: (t) => { d.title = t; bad = ''; } }), { error: bad }),
    field('日期', input({ type: 'date', value: d.day, onchange: (t) => { d.day = t; } })),
    field('內容', area({ value: d.body, max: 300, rows: 2, placeholder: '選填', oninput: (t) => { d.body = t; } })),
    isDay && h('div.so-fld', { key: 'remind' }, h('div.lb', '提醒'), chips(REMIND, d.remind, (x) => { d.remind = x; s.redraw(); }, { label: '提醒' })),
    h('div.fr-flat', { key: 'sw' }, isDay && switchRow({ key: 'y', title: '每年重複', on: d.yearly, onchange: (x) => { d.yearly = x; } }), switchRow({ key: 's', title: '一起留下', sub: '對方同意後共同可見', on: d.shared, onchange: (x) => { d.shared = x; } }))
  ], foot: btn('儲存', stage.run(async () => {
    if (!d.title.trim()) { bad = '輸入標題'; s.redraw(); return; } if (!d.day) { stage.toast('選擇日期'); return; }
    const r = await act(id, 'save', day?.id || null, { ...d, title: d.title.trim(), body: d.body.trim(), kind: isDay ? 'day' : 'event' }), made = r?.id || day?.id;
    // 請對方一起留下：順便傳一張卡片到聊天，對方不用自己去找
    if (d.shared && made && !(day?.shared && day.title === d.title.trim() && day.day === d.day)) { const room = who(id).room || (await rpc('direct', { p_friend: id }).catch(() => null))?.room; if (room) await sendCard(room, { t: 'day', id: made }).catch(() => {}); stage.toast('已邀請對方一起留下'); } else stage.toast('已儲存');
    s.close(true); await done?.();
  }), { kind: 'main' }) });
  return s;
}

/** 一筆自己記的（或對方邀請一起留下的） */
export function openDay(stage, { id, day, done }) {
  const p = who(id), wait = day.shared && day.state === 'wait', at = time.fromKey(day.day);
  const run = (action, text) => stage.run(async () => { await act(id, action, day.id); s.close(true); stage.toast(text); await done?.(); });
  const kill = stage.run(async () => { if (await stage.confirm({ title: '刪除這一筆？', text: day.shared && !wait ? '雙方都會看不到，無法復原。' : '刪除後無法復原。', ok: '刪除', danger: true })) { await act(id, 'drop', day.id); s.close(true); stage.toast('已刪除'); await done?.(); } });
  const s = stage.sheet({ title: name(day.title), body: [h('p.fr-date', time.fullDate(at), '，', time.weekday(at)), day.body && h('p.fr-body', { 'data-no-hans': '' }, day.body),
    h('p.so-note.so-safe', icon(day.shared ? 'users' : 'lock'), !day.shared ? '僅自己可見' : !wait ? '共同可見' : day.mine ? '待對方同意' : [name(nameOf(p)), ' 邀請你一起留下'])],
  foot: wait && !day.mine ? [btn('不用了', run('drop', '已婉拒')), btn('一起留下', run('accept', '已一起留下'), { kind: 'main' })]
    : day.mine ? [btn('刪除', kill, { kind: 'bad' }), btn('編輯', () => { s.close(); openEntry(stage, { id, day, done }); }, { kind: 'main' })] : [btn('刪除', kill, { kind: 'bad' })] });
  return s;
}

export function openLine(stage, { id, open } = {}) {
  const bonds = cache('bonds', 500000); let b = bonds.get()?.[id] || null, error = null, most = 60, first = open;
  return stage.push((v) => {
    v.title('認識時間軸').right(iconBtn('plus', '記一筆', () => openEntry(stage, { id, kind: 'event', done: load })));
    const load = async () => { try { b = await rpc('bond', { p_friend: id }); error = null; } catch (e) { error = e; } if (!v.alive) return; v.redraw(); if (first && b) { const x = lineOf(b).find((y) => y.key === first); first = null; if (x) tap(x); } };
    const tap = (x) => {
      if (x.day) { openDay(stage, { id, day: x.day, done: load }); return; }
      if (!x.go || !b.room) return;
      if (window.WarmthLinkExt?.S.chat?.id === b.room) window.WarmthLinkExt.mini(x.go[0], x.go[1]); else window.WOS.go('Mini.html#room=' + b.room + '&app=' + x.go[0] + '&item=' + x.go[1]);
    };
    v.draw(() => {
      if (!b) return error ? broken(error, load) : waiting();
      const all = lineOf(b);
      return [h('section.so-sec.fl', { key: 'line' }, lineRows(all.slice(0, most), tap), all.length > most && btn('更早的紀錄', () => { most += 60; v.redraw(); }, { key: 'more', kind: 'text', block: true })),
        all.length === 1 && h('p.so-note', { key: 'none', style: { padding: '0 24px' } }, '一起玩、寫日記、完成願望後會出現在這裡')];
    });
    v.on(watch(['list', 'mini'], load, { first: true }).stop);
  });
}

export function openDays(stage, { id } = {}) {
  let days = null, since = null, error = null; const p = who(id);
  return stage.push((v) => {
    v.title('紀念日').right(iconBtn('plus', '新增紀念日', () => openEntry(stage, { id, kind: 'day', done: load })));
    const load = async () => {
      try { const r = await rpc('days', { p_friend: id }), b = await maybe(rpc('bond', { p_friend: id }), null); days = r.days.filter((x) => x.kind === 'day'); since = b?.since || p.since || null; error = null; } catch (e) { error = e; }
      if (v.alive) v.redraw();
    };
    const when = (d) => { const y = d.yearly ? time.yearly(d.day) : null, at = y ? y.next : time.fromKey(d.day); return { at, n: time.dayGap(at), years: y?.years }; };
    const say = (n) => (n === 0 ? '今天' : n > 0 ? '還有 ' + n + ' 天' : '已過 ' + -n + ' 天');
    v.draw(() => {
      if (!days) return error ? broken(error, load) : waiting();
      const all = days.map((d) => ({ d, ...when(d) })).sort((x, y) => (x.n < 0) - (y.n < 0) || Math.abs(x.n) - Math.abs(y.n)), top = all[0]?.n >= 0 && !(all[0].d.shared && all[0].d.state === 'wait') ? all.shift() : null, met = since && time.dayKey(since);
      return [
        top && h('button.fr-near', { key: 'near', onclick: () => openDay(stage, { id, day: top.d, done: load }) }, h('b', { class: !top.n && 'now' }, top.n ? [String(top.n), h('i', '天後')] : '今天'), h('span', h('strong', name(top.d.title)), h('small', time.date(top.at) + (top.years > 0 ? '，滿 ' + top.years + ' 年' : '')))),
        all.length > 0 && section(null, { key: 'rest' }, list(all.map(({ d, n, at }) => row({ key: d.id, title: name(d.title), sub: time.date(at), value: d.shared && d.state === 'wait' ? (d.mine ? '待對方同意' : '待你同意') : say(n), onclick: () => openDay(stage, { id, day: d, done: load }) })))),
        met && !days.some((d) => d.day === met) && section(null, { key: 'met' }, list(row({ icon: 'handshake', tone: 't3', title: '成為好友的日子', sub: time.fullDate(since), end: btn('加入', stage.run(async () => { await act(id, 'save', null, { title: '成為好友', body: '', day: met, yearly: true, remind: 0, shared: false, kind: 'day' }); await load(); }), { small: true, kind: 'soft' }) }))),
        !days.length && !met && empty({ icon: 'calendar', title: '還沒有紀念日', action: { label: '新增紀念日', onclick: () => openEntry(stage, { id, kind: 'day', done: load }) } })
      ];
    });
    v.on(watch('list', load, { first: true }).stop);
  });
}
export { dayN };
