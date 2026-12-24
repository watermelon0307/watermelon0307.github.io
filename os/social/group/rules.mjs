// 說話的規則：全員禁言、慢速、洗版、禁用字詞。能管的人直接在這裡調，其他人看到的是現在算數的規則。
// 管理記錄也在這裡：誰在什麼時候動了什麼，一句一句寫成看得懂的話。
import { h, icon, btn, row, list, section, switchRow, input, chips, empty, waiting, broken, name, time } from '../kit.mjs';
import { rpc, watch } from '../net.mjs';
import { style, page, BASIC, secs, mins, later } from './core.mjs';
import { openBasics } from './members.mjs';

const SLOW = [0, 10, 30, 60, 300, 900, 3600];
/** 一句話講現在的狀態 */
const now = (d) => (d.quiet ? '現在全員禁言' : d.slow ? '每 ' + secs(d.slow) + '可以說一則' : d.rights.includes('talk') ? '每個人都能說話' : '有身分組的人才能說話');

export async function openRules(stage, room) {
  await style();
  return page(stage, room, (v, g) => {
    let word = '', err = ''; v.title('說話的規則');
    const set = (p) => g.put(rpc('group_set', { p_room: room, p_patch: p }));
    const slow = (n) => stage.run(async () => { const had = g.d.slow; g.d.slow = n; v.redraw(); try { await set({ slow: n }); } catch (e) { g.d.slow = had; v.redraw(); throw e; } })();
    const add = stage.run(async () => {
      const more = [...new Set(word.split(/[\s,，、]+/).map((x) => x.trim()).filter(Boolean))].filter((x) => !g.d.words.includes(x)); if (!more.length) { word = ''; v.redraw.now(); return; }
      if (g.d.words.length + more.length > 100) { err = '最多 100 個。'; v.redraw(); return; }
      await set({ words: [...g.d.words, ...more] }); word = ''; err = ''; v.redraw.now(); v.inner.querySelector('.gr-words input')?.focus({ preventScroll: true });
    });
    const cut = (w) => stage.run(async () => { const had = g.d.words; g.d.words = had.filter((x) => x !== w); v.redraw(); try { await set({ words: g.d.words }); } catch (e) { g.d.words = had; v.redraw(); throw e; } });
    return (d) => {
      const mute = g.may('mute'), edit = g.may('edit'), me = d.me, gag = me.gag;
      const can = BASIC.filter(([k]) => me.rights.includes(k)).map((r) => r[1]), not = BASIC.filter(([k]) => !me.rights.includes(k)).map((r) => r[1]);
      return [h('div.gr-now', { key: 'now' }, h('h2', gag?.why === 'mute' ? '你現在不能說話' : now(d)), gag && h('p', gag.why === 'mute' ? '還有 ' + later(g, gag.until) : gag.why === 'quiet' ? '等管理的人解除' : '')),
        mute && section('', { key: 'mute' }, list(switchRow({ title: '全員禁言', sub: '只有能禁言的人還可以說話', on: d.quiet, onchange: (x) => set({ quiet: x }) }))),
        mute && section('慢速模式', { key: 'slow', note: d.slow ? '說完一則要等 ' + secs(d.slow) + '，能禁言的人不受限。' : '' }, chips([...new Set([...SLOW, d.slow])].sort((a, b) => a - b).map((n) => [n, n ? secs(n) : '不用等']), d.slow, slow, { label: '慢速模式' })),
        edit && section('', { key: 'flood' }, list(switchRow({ title: '擋洗版', sub: '短時間連發很多則，會先停一下', on: d.flood, onchange: (x) => set({ flood: x }) }))),
        edit && section('不能說的字詞', { key: 'words' }, h('div.gr-words', h('form', { onsubmit: (e) => { e.preventDefault(); add(e); } }, input({ value: word, max: 60, placeholder: '一次加好幾個可以用空白隔開', label: '加一個字詞', enter: 'done', raw: true, oninput: (t) => { word = t; err = ''; v.redraw(); }, onenter: () => add() }), btn('加進去', add, { small: true, kind: 'soft', disabled: !word.trim() })), err && h('p.err', { role: 'alert' }, err),
          d.words.length ? h('ul', d.words.map((w) => h('li', { key: w }, h('span', { 'data-no-hans': '' }, w), h('button', { 'aria-label': '拿掉 ' + w, onclick: cut(w) }, icon('x', 15))))) : h('p.gr-none', '還沒有'))),
        g.may('role') ? section('', { key: 'basic' }, list(row({ title: '每個人都可以做的事', sub: BASIC.filter(([k]) => d.rights.includes(k)).map((r) => r[1]).join('、') || '都關著', onclick: () => openBasics(stage, room) })))
        : h('dl.gr-able', { key: 'able' }, can.length > 0 && [h('dt', '你可以'), h('dd', can.join('、'))], not.length > 0 && [h('dt', '你不能'), h('dd', not.join('、'))], !mute && d.slow > 0 && !d.quiet && [h('dt', '慢速'), h('dd', '說完一則要等 ' + secs(d.slow))], !edit && d.flood && [h('dt', '洗版'), h('dd', '短時間連發很多則，會先停一下')])];
    };
  });
}

// ---------- 管理記錄 ----------
const q = (t) => h('span', { 'data-no-hans': '' }, '「' + t + '」');
const SAY = {
  name: (d) => ['把群名改成', q(d.name)], avatar: () => '換了群頭像', intro: () => '改了介紹', words: (d) => (d.n ? '把不能說的字詞改成 ' + d.n + ' 個' : '清空了不能說的字詞'), flood: (d) => (d.on ? '打開擋洗版' : '關掉擋洗版'),
  quiet: (d) => (d.on ? '開始全員禁言' : '解除全員禁言'), slow: (d) => (d.n ? '開了慢速模式，每 ' + secs(d.n) + '一則' : '關掉慢速模式'), review: (d) => (d.on ? '改成先審核再進來' : '改成不用審核'), question: () => '換了申請時的問題', rights: () => '改了每個人都可以做的事', welcome: (d) => (d.on ? '改了歡迎詞' : '拿掉歡迎詞'),
  invite: (d, w) => ['拉', w, '進來'], join: (d) => (d.name ? ['用', name(d.name), '的邀請函進來'] : '進來了'), approve: (d, w) => ['通過了', w, '的申請'], decline: (d, w) => ['婉拒了', w, '的申請'], kick: (d, w) => ['把', w, '移出去'], ban: (d, w) => ['把', w, '加進黑名單'], unban: (d, w) => ['把', w, '從黑名單拿掉'],
  hush: (d, w) => ['讓', w, ' ' + mins(d.n) + '不能說話'], unhush: (d, w) => ['讓', w, '可以說話了'], leave: () => '離開了', owner: (d, w) => ['把群主交給', w],
  role_new: (d) => ['新增身分組', q(d.name)], role_edit: (d) => ['改了身分組', q(d.name)], role_drop: (d) => ['刪掉身分組', q(d.name)], role_order: () => '換了身分組的高低', role_give: (d, w) => (d.name ? ['讓', w, '當', q(d.name)] : ['拿掉', w, '的身分組']),
  channel_new: (d) => ['開了頻道', q(d.name)], channel_edit: (d) => ['改了頻道', q(d.name)], channel_drop: (d) => ['刪掉頻道', q(d.name)], link_new: (d) => ['做了一張邀請函', d.name && q(d.name)], link_drop: (d, w) => ['停用了', w ? [w, '的'] : '一張', '邀請函', d.name && q(d.name)],
  news_new: (d) => ['貼了公告', q(d.name)], news_edit: (d) => ['改了公告', q(d.name)], news_drop: (d) => ['撕掉公告', q(d.name)], news_back: (d) => ['把公告', q(d.name), '貼回來'],
  bot_new: (d) => [d.kind === 'timer' ? '新增定時公告' : '新增自動回覆', q(d.name)], bot_edit: (d) => [d.kind === 'timer' ? '改了定時公告' : '改了自動回覆', q(d.name)], bot_drop: (d) => [d.kind === 'timer' ? '刪掉定時公告' : '刪掉自動回覆', q(d.name)]
};

export async function openLog(stage, room) {
  await style();
  return page(stage, room, (v) => {
    let l = null, more = false, lost = null; v.title('管理記錄');
    const load = async () => { try { const r = await rpc('group_log', { p_room: room }), end = r.items.at(-1)?.id; if (l?.some((x) => x.id === end)) l = [...r.items, ...l.filter((x) => x.id < end)]; else { l = r.items; more = r.more; } lost = null; } catch (e) { lost = e; if (!l) { v.redraw(); return; } throw e; } v.redraw(); };
    v.on(watch(['group'], load, { first: true }).stop);
    const older = stage.run(async () => { const r = await rpc('group_log', { p_room: room, p_before: l.at(-1).id }); l = [...l, ...r.items]; more = r.more; v.redraw(); });
    return () => {
      if (!l) return lost ? broken(lost, load) : waiting();
      if (!l.length) return empty({ icon: 'history', title: '還沒有記錄' });
      const days = []; for (const x of l) { const k = time.dayKey(x.at); if (days.at(-1)?.k !== k) days.push({ k, at: x.at, l: [] }); days.at(-1).l.push(x); }
      return [h('div.gr-log', { key: 'log' }, days.map((x) => h('section', { key: x.k }, h('h3', time.day(x.at) + (Math.abs(time.dayGap(x.at)) < 2 ? '，' + time.date(x.at) : '')), h('ol', x.l.map((y) => h('li', { key: String(y.id) }, h('time', time.clock(y.at)), h('p', y.by ? h('b', name(y.by.name)) : '有人', ' ', SAY[y.act]?.(y.data || {}, y.who ? h('b', name(y.who.name)) : '一個人') || y.act))))))),
        more && h('button.gr-more', { key: 'more', onclick: older }, '更早的')];
    };
  });
}
