// 查找聊天記錄。找到的照日期排成索引，點了就回到那一則前後的對話；不打字的時候可以翻月曆，挑一天跳過去。
//   openSearch(stage, { room, query, type })      不給 room 就找全部的聊天，照聊天室分組
// 要找的字會送到伺服器比對，用完就丟、不留記錄；「最近找過」只留在這台裝置。
import { h, icon, iconBtn, btn, field, input, name, nameOf, pic, empty, waiting, broken, time } from './kit.mjs';
import { rpc, cache, pid } from './net.mjs';
import { faces } from './media.mjs';
import { style, SORTS, prose, glow, gist, ext, bytes, messagePic, toMessage } from './chatkit.mjs';

const recent = () => cache('finds'), SPANS = [['', '不限日期'], ['week', '最近一週'], ['month', '最近一個月'], ['year', '今年'], ['own', '自己選日期']];
const midnight = (days = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return d; };

export async function openSearch(stage, { room, query = '', type = 'all' } = {}) {
  await style(); const text = await prose();
  return stage.push((v) => {
    let q = query, from = null, span = '', since = null, until = null, turn = 0, timer = 0, busy = false, error = null, res = null, writing = false;
    const people = new Map(), words = () => q.trim().replace(/\s+/g, ' ').slice(0, 80), any = () => !!words() || type !== 'all' || !!from || !!span;
    const opts = () => ({ type, ...(from && { from }), ...(since && { since: since.toISOString() }), ...(until && { until: until.toISOString() }) });

    // ---------- 找 ----------
    const run = async (more) => {
      const mine = ++turn; error = null; if (!any()) { res = null; busy = false; v.redraw(); return; } busy = true; if (!more && res) res.old = true; v.redraw();
      try {
        let r, tries = 0, at = more ? (room ? res.next : res.after) : null, list = more ? (room ? res.hits : res.rooms) : [];
        do {   // 大的聊天室一次只看一段：什麼都還沒找到就自己再往前幾段
          r = await rpc('seek', { p_room: room || null, p_query: words(), p_opts: room || !at ? opts() : { ...opts(), after: at }, p_before: room ? at : null }); if (mine !== turn || !v.alive) return;
          at = room ? r.next : r.after; list = [...list, ...(room ? r.hits : r.rooms)];
        } while (!list.length && at && ++tries < 4);
        res = room ? { hits: list, next: at, q: words() } : { rooms: list, after: at, q: words() };
      } catch (e) { if (mine !== turn || !v.alive) return; error = res && !res.old ? null : e; if (!error) stage.fail(e); }
      busy = false; v.redraw();
    };
    const soon = () => { clearTimeout(timer); timer = setTimeout(run, 320); if (!any()) run(); };
    const keep = () => { const w = words(); if (w) recent().set([w, ...(recent().get() || []).filter((x) => x !== w)].slice(0, 8)); };
    const use = (w) => { q = w; box.querySelector('input').value = w; bar(); run(); };
    const go = (hit, r = room) => { keep(); toMessage(r, hit.id); };

    // ---------- 上面那一條 ----------
    const box = h('div.so-find.ch-q'); v.head.insertBefore(box, v.r); v.el.classList.add('ch-finding');
    const field_ = h('input#lk-q', { type: 'search', value: q, placeholder: room ? '找這裡說過的話' : '找所有聊天', 'aria-label': '要找的字', maxlength: 80, enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      oncompositionstart: () => { writing = true; }, oncompositionend: (e) => { writing = false; q = e.currentTarget.value; bar(); soon(); }, oninput: (e) => { q = e.currentTarget.value; bar(); if (!writing) soon(); },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); clearTimeout(timer); e.currentTarget.blur(); keep(); run(); } } });
    const wipe = h('button.so-ib', { 'aria-label': '清除', onclick: () => { use(''); field_.focus(); } }, icon('circle-x', 18)); box.append(icon('search'), field_, wipe);
    const bar = () => { wipe.hidden = !q; };
    const menu = (label, on, items) => h('button', { key: label[0], class: on && 'on', 'aria-haspopup': 'menu', onclick: (e) => stage.menu(e.currentTarget, items()) }, h('span.so-clip', label[1]), icon('chevron-down', 14));
    const who = () => (from === pid() ? '我說的' : from ? nameOf(people.get(from)) + '說的' : '誰說的');
    const pickWho = async () => { const all = [...people.values()], id = await stage.choose({ title: '誰說的', value: from || '', items: [{ id: '', title: '所有人' }, ...all.map((p) => ({ id: p.id, person: p, title: p.id === pid() ? '我' : name(nameOf(p)) }))] }); if (id != null && v.alive) { from = id || null; run(); } };
    const pickSpan = async (k) => {
      if (k !== 'own') { span = k; since = k === 'week' ? midnight(-6) : k === 'month' ? midnight(-29) : k === 'year' ? new Date(new Date().getFullYear(), 0, 1) : null; until = null; run(); return; }
      let a = since ? time.dayKey(since) : '', b = until ? time.dayKey(+until - 1) : ''; const day = (label, value, set) => field(label, input({ type: 'date', value, label, onchange: set, oninput: set }));
      const s = stage.sheet({ title: '哪一段時間', body: () => h('div.ch-span', day('從', a, (x) => { a = x; }), day('到', b, (x) => { b = x; })), foot: [btn('就找這一段', () => s.close(true), { kind: 'main' })] });
      if ((await s.done) !== true || !v.alive || (!a && !b)) return; if (a && b && a > b) [a, b] = [b, a];
      span = 'own'; since = a ? new Date(time.fromKey(a)) : null; until = b ? new Date(time.fromKey(b) + 864e5 + 36e5) : null; if (until) until.setHours(0, 0, 0, 0); run();
    };
    const spanName = () => (span === 'own' ? [since && time.date(since), until && time.date(+until - 1)].filter(Boolean).join('到') + (until ? '' : '之後') : SPANS.find(([k]) => k === span)[1]);
    const filters = () => h('div.ch-filter', { key: 'f', role: 'group', 'aria-label': '縮小範圍' },
      menu(['t', type === 'all' ? '種類' : SORTS[type][0]], type !== 'all', () => [['all', ['全部', 'layers']], ...Object.entries(SORTS)].map(([k, x]) => ({ icon: x[1], label: x[0], on: k === type, run: () => { type = k; run(); } }))),
      room && people.size > 0 && h('button', { key: 'w', class: from && 'on', 'aria-haspopup': 'dialog', onclick: pickWho }, h('span.so-clip', who()), icon('chevron-down', 14)),
      menu(['s', span ? spanName() : '日期'], !!span, () => SPANS.map(([k, label]) => ({ label, on: k === span, run: () => pickSpan(k) }))));

    // ---------- 找到的 ----------
    const clean = (x) => (x.kind === 'text' || x.kind === 'bot' ? text.plain(x.text, 180) : x.text);
    const date = (t) => { const d = new Date(t), y = d.getFullYear(); return time.dayGap(t) === 0 ? time.clock(t) : [y !== new Date().getFullYear() && h('small', y), d.getMonth() + 1 + '/' + d.getDate()]; };
    const hit = (x, r, lead) => {
      const file = x.kind === 'asset' && x.sort !== 'image';
      return h('button.hit', { key: x.id, data: { a: 'jump', id: x.id }, onclick: (e) => { e.stopPropagation(); go(x, r); } }, h('time', lead), h('span.x', h('small', name(x.by), file && x.size && h('span', bytes(x.size))),
        file ? h('span.t.f', h('b', ext(x.name)), h('span.so-clip2', { 'data-no-hans': '' }, glow(x.name || '', res.q))) : x.sort === 'image' ? pic(() => messagePic(x), { key: 'p' + x.id, class: 'th', ratio: 1.3 }) : h('span.t.so-clip3', { 'data-no-hans': '' }, ['voice', 'card', 'activity'].includes(x.kind) && icon(SORTS[x.sort]?.[1] || 'layers', 15), x.kind === 'text' || x.kind === 'bot' ? glow(clean(x), res.q) : x.kind === 'voice' || x.kind === 'card' ? glow(x.text, res.q) : gist(x.kind, x.text, { query: res.q }))));
    };
    const byDay = (hits) => { const out = []; for (const x of hits) { const k = time.dayKey(x.at); if (out.at(-1)?.k !== k) out.push({ k, t: x.at, all: [] }); out.at(-1).all.push(x); } return out; };
    const shots = (hits) => { const out = []; for (const x of hits) { const k = time.dayKey(x.at).slice(0, 7); if (out.at(-1)?.k !== k) out.push({ k, all: [] }); out.at(-1).all.push(x); }
      const see = (x) => stage.viewer(hits.map((y) => ({ src: () => messagePic(y), text: y.by + '，' + time.at(y.at), y })), hits.indexOf(x), { actions: [{ icon: 'arrow-up-right', label: '在聊天裡看', run: (img) => go(img.y) }] });
      return out.map((g) => h('section', { key: g.k }, h('h2', +g.k.slice(5) + ' 月', +g.k.slice(0, 4) !== new Date().getFullYear() && h('small', g.k.slice(0, 4) + ' 年')), h('div.ch-shots', g.all.map((x) => pic(() => messagePic(x), { key: x.id, ratio: 1, alt: x.by + ' ' + time.stamp(x.at) + ' 的圖片', onclick: () => see(x) }))))); };
    const found = () => {
      const more = room ? res.next : res.after, none = !(room ? res.hits : res.rooms).length;
      return h('div#lk-sr.ch-hits', { key: 'sr', class: res.old && 'old', 'aria-busy': busy },
        none ? !busy && empty({ small: true, title: more ? '這一段沒有' : words() ? ['沒有找到「', name(words()), '」'] : '沒有符合的', text: more ? '' : '換個說法，或放寬上面的範圍。' })
          : !room ? res.rooms.map((r) => h('section', { key: r.room }, h('h2', name(r.name), r.more && h('button', { onclick: () => openSearch(stage, { room: r.room, query: q, type }) }, '在這裡找更多')), r.hits.map((x) => hit(x, r.room, date(x.at)))))
            : type === 'image' ? shots(res.hits)
              : byDay(res.hits).map((g) => h('section', { key: g.k }, h('h2', time.date(g.t), h('small', time.weekday(g.t))), g.all.map((x) => hit(x, room, time.clock(x.at))))),
        more && h('button.ch-more', { key: 'more', disabled: busy, onclick: () => run(true) }, busy ? '往前找…' : room ? '繼續找更早的' : '找其他的聊天'),
        room && !more && !busy && words() && h('button.ch-more', { key: 'all', onclick: () => { keep(); openSearch(stage, { query: q, type }); } }, '到所有聊天裡找'));
    };

    // ---------- 還沒打字的時候：最近找過的、月曆 ----------
    const now = new Date(), days = new Map(); let y = now.getFullYear(), m = now.getMonth(), first = null;
    const month = async (dy) => {
      const d = new Date(y, m + dy, 1); y = d.getFullYear(); m = d.getMonth(); v.redraw(); const key = y + '-' + m; if (days.has(key)) return;
      const n = new Date(y, m + 1, 0).getDate(), marks = Array.from({ length: n + 1 }, (_, i) => new Date(y, m, i + 1).toISOString()); days.set(key, null);
      try { const r = await rpc('talk_days', { p_room: room, p_marks: marks }); days.set(key, new Set(r.days.map((i) => i + 1))); first = r.first ? new Date(r.first) : new Date(); } catch (e) { days.delete(key); if (e.code !== 'MISSING') stage.fail(e); } if (v.alive) v.redraw();
    };
    const jumpDay = async (day) => { const r = await rpc('around', { p_room: room, p_at: new Date(y, m, day).toISOString(), p_limit: 10 }); if (v.alive) toMessage(room, r.target); };
    const calendar = () => {
      const has = days.get(y + '-' + m), n = new Date(y, m + 1, 0).getDate(), lead = (new Date(y, m, 1).getDay() + 6) % 7, today = time.dayKey(), early = first && (y < first.getFullYear() || (y === first.getFullYear() && m <= first.getMonth())), late = y === now.getFullYear() && m === now.getMonth();
      return h('section.ch-cal', { key: 'cal' }, h('header', h('h2', h('b', m + 1), ' 月', y !== now.getFullYear() && h('small', y)), iconBtn('chevron-left', '上個月', () => month(-1), { disabled: !!early }), iconBtn('chevron-right', '下個月', () => month(1), { disabled: late })),
        h('div.g', { role: 'group', 'aria-label': '有聊天的日子' }, [...'一二三四五六日'].map((x) => h('i', { key: x, 'aria-hidden': 'true' }, x)), Array.from({ length: lead }, (_, i) => h('span', { key: 'e' + i })),
          Array.from({ length: n }, (_, i) => { const d = i + 1, on = has?.has(d), key = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return on ? h('button', { key, class: key === today && 'now', 'aria-label': '跳到 ' + (m + 1) + ' 月 ' + d + ' 日', onclick: stage.run(() => jumpDay(d)) }, d) : h('span', { key, class: key === today && 'now' }, d); })));
    };
    const start = () => { const all = recent().get() || []; return h('div.ch-start', { key: 'start' }, all.length > 0 && h('section.ch-old', { key: 'old' }, h('header', h('h2', '最近找過'), h('button', { onclick: () => { recent().drop(); v.redraw.now(); } }, '清掉')), all.map((w) => h('button.w', { key: w, 'data-no-hans': '', onclick: () => use(w) }, h('span.so-clip', w), icon('arrow-up-right', 16)))), room ? calendar() : !all.length && empty({ icon: 'search', title: '找說過的話', text: '人名、檔名、約好的時間都找得到。' })); };

    v.title(room ? '查找聊天記錄' : '搜尋聊天'); bar();
    v.draw(() => [filters(), error ? broken(error, () => run()) : !any() ? start() : res ? found() : waiting('找找看…')]);
    if (room) {
      month(0); const X = window.WarmthLinkExt, got = X?.S.chat?.id === room && X.S.chat.info ? Promise.resolve(X.S.chat.info) : rpc('room', { p_room: room });
      got.then(async (r) => { const all = (r.members || []).map((p) => ({ ...p, remark: p.remark || (r.peer?.id === p.id ? r.peer.remark : '') })); await faces.fill(all).catch(() => {}); all.sort((a, b) => (b.id === pid()) - (a.id === pid())); for (const p of all) people.set(p.id, p); if (v.alive) { v.redraw(); if (r.kind === 'group') box.querySelector('input').placeholder = '在「' + (r.name || '群聊') + '」裡找'; } }).catch(() => {});
    }
    if (any()) run(); else if (!('ontouchstart' in window)) requestAnimationFrame(() => v.alive && field_.focus({ preventScroll: true }));
    v.on(() => { clearTimeout(timer); turn++; });
  });
}
