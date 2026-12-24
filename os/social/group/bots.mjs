// 機器人：照規則說話，不用 AI。歡迎詞、每天固定時間說一次、聽到關鍵字就回一句。這裡看到的樣子就是聊天室裡的樣子。
import { h, icon, btn, row, list, section, field, input, area, chips, toggle, waiting, broken, name, nameOf, time } from '../kit.mjs';
import { rpc, uuid, watch } from '../net.mjs';
import { style, page, LOBBY } from './core.mjs';

const WEEK = [1, 2, 3, 4, 5, 6, 0], DAY = '日一二三四五六', two = (n) => String(n).padStart(2, '0');
const clock = (m) => two(Math.floor(m / 60)) + ':' + two(m % 60);
const GAPS = [[0, '每次都回'], [60, '隔 1 分鐘'], [600, '隔 10 分鐘'], [3600, '隔 1 小時'], [86400, '隔 1 天']];
/** 機器人說的一句話：左邊一條線、上面寫「機器人」，跟人說的話不會搞混 */
export const botSlip = (text, o = {}) => h('div.gr-bot', { key: o.key, class: o.off && 'off' }, h('small', icon('bot', 14), o.label || '機器人'), h('p', { 'data-no-hans': '' }, text));

/** 還沒有的時候先給一個例子看：線是虛的，按下去就開始寫 */
const eg = (onclick, label, when, text) => h('button.gr-tapbot', { onclick, 'aria-label': label + '，' + when + '，' + text }, h('div.gr-bot.eg', h('small', when), h('p', text)));

export async function openBots(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    let r = null, lost = null; v.title('機器人');
    const load = async () => { try { r = await rpc('bots', { p_room: room }); lost = null; } catch (e) { lost = e; if (!r) { v.redraw(); return; } throw e; } v.redraw(); };
    v.on(watch(['group'], load, { first: true }).stop); v.onShow(() => load().catch(() => {}));
    const live = (b) => async (x) => { r = await rpc('bot_save', { p_room: room, p_id: b.id, p_data: { live: x } }); v.redraw(); };
    const hello = () => editWelcome(stage, room, r.welcome);
    return (d) => {
      if (!r) return lost ? broken(lost, load) : waiting();
      const timers = r.rules.filter((b) => b.kind === 'timer').sort((a, b) => a.mins - b.mins), replies = r.rules.filter((b) => b.kind === 'reply'), place = (id) => (id ? d.channels.find((c) => c.id === id)?.name || LOBBY : LOBBY), newest = d.members.filter((m) => !m.me).at(-1) || d.members[0];
      return [section('有人進來的時候', { key: 'hi', more: { label: r.welcome ? '改' : '寫歡迎詞', onclick: hello } }, r.welcome ? h('button.gr-tapbot', { onclick: hello, 'aria-label': '改歡迎詞' }, botSlip(r.welcome.replaceAll('{名字}', nameOf(newest)))) : eg(hello, '寫歡迎詞', '例如', '歡迎 ' + nameOf(newest) + '，先看一下公告。')),
        section('固定時間', { key: 'time', more: timers.length < 10 && { label: '加一則', onclick: () => editTimer(stage, room) } }, timers.length ? h('div.gr-table', timers.map((b) => h('div.r', { key: b.id, class: !b.live && 'off' }, h('button.c', { onclick: () => editTimer(stage, room, b) }, h('b.h', clock(b.mins)), h('span.x', h('span.w', { 'aria-label': b.days.length ? '星期' + WEEK.filter((n) => b.days.includes(n)).map((n) => DAY[n]).join('、') : '每天' }, WEEK.map((n) => h('i', { key: 'd' + n, class: (!b.days.length || b.days.includes(n)) && 'on' }, DAY[n]))), h('span.s.so-clip2', { 'data-no-hans': '' }, b.say), h('small', d.channels.length > 0 && ['在', name(place(b.channel)), b.live && b.next && '，'], b.live && b.next && '下一次 ' + time.at(b.next)))), toggle(b.live, live(b), clock(b.mins) + ' 的公告')))) : eg(() => editTimer(stage, room), '加一則', '例如 每天 08:00', '今天的進度寫了嗎？')),
        section('聽到關鍵字', { key: 'word', more: replies.length < 30 && { label: '加一條', onclick: () => editReply(stage, room) } }, replies.length ? h('div.gr-pairs', replies.map((b) => h('div.r', { key: b.id, class: !b.live && 'off' }, h('button.c', { onclick: () => editReply(stage, room, b) }, h('span.k', b.words.map((w, i) => h('q', { key: 'k' + i, 'data-no-hans': '' }, w)), b.exact && h('small', '整句一樣才算')), h('span.a.so-clip3', { 'data-no-hans': '' }, b.say)), toggle(b.live, live(b), b.words[0] + ' 的自動回覆')))) : eg(() => editReply(stage, room), '加一條', '例如 有人說「群規」', '群規貼在公告最上面。'))];
    };
  });
}

/** 三種編輯都是一頁：改過沒存會先問，刪掉可以復原 */
const editor = (stage, room, { title, f, isNew, body, check, save, drop, ok }) => page(stage, room, (v, g) => {
  const was = JSON.stringify(f); let err = '', sent = false; const dirty = () => JSON.stringify(f) !== was, redo = () => { err = ''; v.redraw(); };
  v.title(title); v.guard(async () => (dirty() && !sent ? stage.confirm({ title: '還沒存', text: '改過的內容不會留下來。', ok: '不要了', cancel: '繼續寫', danger: true }) : true));
  const go = stage.run(async () => { err = check?.(f) || ''; if (err) { v.redraw.now(); return; } await save(f, g); sent = true; v.close(true); });
  return (d) => { v.foot(btn(ok || '存起來', go, { kind: 'main', block: true, disabled: !isNew && !dirty() })); return [body(f, redo, d, g), err && h('p.gr-err', { key: 'err', role: 'alert' }, err), drop && h('section.gr-sec', { key: 'drop' }, list(row({ title: '刪掉', bad: true, onclick: stage.run(async () => { await drop(f); sent = true; v.close(true); }) })))]; };
});

function editWelcome(stage, room, old) {
  return editor(stage, room, { title: '歡迎詞', f: { text: old || '' }, isNew: false, body: (f, redo, d) => {
    const put = () => { const t = stage.top.inner.querySelector('textarea'), a = t.selectionStart ?? f.text.length, b = t.selectionEnd ?? a; f.text = (f.text.slice(0, a) + '{名字}' + f.text.slice(b)).slice(0, 300); redo(); requestAnimationFrame(() => { t.focus({ preventScroll: true }); t.setSelectionRange(a + 4, a + 4); }); };
    return [h('div.gr-show.bot', { key: 'show', 'aria-hidden': 'true' }, botSlip(f.text.trim() ? f.text.trim().replaceAll('{名字}', nameOf(d.members.at(-1))) : '不會說話', { off: !f.text.trim() })), h('section.gr-form', { key: 'form' }, field('要說的話', area({ value: f.text, max: 300, rows: 4, placeholder: '歡迎 {名字}，先看一下公告', oninput: (t) => { f.text = t; redo(); } }), { hint: '清空就不會說話。' }), h('div.gr-put', { key: 'put' }, btn('放進來的人的名字', put, { small: true, icon: 'plus' })))];
  }, save: async (f, g) => { await g.put(rpc('group_set', { p_room: room, p_patch: { welcome: f.text.trim() } })); } });
}
/** 刪掉之後按復原：同一個編號再存一次就回來了 */
const dropBot = (stage, room, b) => async () => { await rpc('bot_drop', { p_id: b.id }); stage.toast('刪掉了', { action: { label: '復原', run: () => rpc('bot_save', { p_room: room, p_id: b.id, p_data: { kind: b.kind, live: b.live, say: b.say, words: b.words, exact: b.exact, gap: b.gap, days: b.days, mins: b.mins, tz: b.tz, channel: b.channel } }).catch((e) => stage.fail(e)) } }); };

function editTimer(stage, room, b) {
  const f = b ? { say: b.say, mins: b.mins, days: [...b.days], channel: b.channel || '' } : { say: '', mins: 480, days: [], channel: '' };
  return editor(stage, room, { title: b ? '固定時間' : '新的固定時間', f, isNew: !b, ok: b ? '存起來' : '開始', check: (x) => (x.say.trim() ? '' : '寫下要說的話。'), drop: b && dropBot(stage, room, b),
    body: (x, redo, d) => h('section.gr-form', { key: 'form' }, h('div.gr-when', { key: 'when' }, h('input', { type: 'time', value: clock(x.mins), required: '', 'aria-label': '時間', onchange: (e) => { const m = /^(\d\d):(\d\d)/.exec(e.currentTarget.value); if (m) { x.mins = +m[1] * 60 + +m[2]; redo(); } } }),
      h('div', { role: 'group', 'aria-label': '哪幾天' }, WEEK.map((n) => { const on = !x.days.length || x.days.includes(n); return h('button', { key: 'd' + n, 'aria-pressed': on, 'aria-label': '星期' + DAY[n], onclick: () => { const all = x.days.length ? x.days : [0, 1, 2, 3, 4, 5, 6], next = on ? all.filter((y) => y !== n) : [...all, n]; if (!next.length) return; x.days = next.length === 7 ? [] : next.sort(); redo(); } }, DAY[n]); }))),
      field('要說的話', area({ value: x.say, max: 500, rows: 3, placeholder: '今天的進度寫了嗎？', oninput: (t) => { x.say = t; redo(); } })),
      d.channels.length > 0 && h('div.so-fld', { key: 'where' }, h('div.lb', '在哪裡說'), chips([['', LOBBY], ...d.channels.map((c) => [c.id, c.name])], x.channel, (y) => { x.channel = y; redo(); }, { label: '在哪裡說' }))),
    save: (x) => rpc('bot_save', { p_room: room, p_id: b?.id || (f.id ||= uuid()), p_data: { kind: 'timer', say: x.say, mins: x.mins, days: x.days, channel: x.channel || null, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei' } }) });
}
function editReply(stage, room, b) {
  const f = b ? { words: [...b.words], say: b.say, exact: b.exact, gap: b.gap } : { words: [], say: '', exact: false, gap: 60 }; let typed = f.words.join('、');
  return editor(stage, room, { title: b ? '自動回覆' : '新的自動回覆', f, isNew: !b, check: (x) => (!x.words.length ? '寫下關鍵字。' : !x.say.trim() ? '寫下要回的話。' : ''), drop: b && dropBot(stage, room, b),
    body: (x, redo) => h('section.gr-form', { key: 'form' }, field('聽到', input({ value: typed, max: 120, placeholder: '規則、群規', oninput: (t) => { typed = t; x.words = [...new Set(t.split(/[,，、\n]+/).map((y) => y.trim().slice(0, 20)).filter(Boolean))].slice(0, 10); redo(); } }), { hint: '好幾個就用頓號隔開。' }),
      field('就回', area({ value: x.say, max: 500, rows: 3, placeholder: '群規貼在公告最上面', oninput: (t) => { x.say = t; redo(); } })),
      h('div.so-fld', { key: 'exact' }, h('div.lb', '怎麼算'), chips([[false, '說到就算'], [true, '整句一樣才算']], x.exact, (y) => { x.exact = y; redo(); }, { label: '怎麼算' })),
      h('div.so-fld', { key: 'gap' }, h('div.lb', '回過之後'), chips(GAPS.some((y) => y[0] === x.gap) ? GAPS : [...GAPS, [x.gap, '隔 ' + x.gap + ' 秒']], x.gap, (y) => { x.gap = y; redo(); }, { label: '回過之後' }))),
    save: (x) => rpc('bot_save', { p_room: room, p_id: b?.id || (f.id ||= uuid()), p_data: { kind: 'reply', words: x.words, say: x.say, exact: x.exact, gap: x.gap } }) });
}
