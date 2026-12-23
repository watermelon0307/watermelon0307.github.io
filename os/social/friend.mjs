// 好友頁：一張明信片寫著你們的關係，下面是要記得的日子和一路走來的事。怎麼顯示、誰看得到誰，收在右上角的設定裡。
import { h, svg, icon, btn, iconBtn, avatar, avatars, row, list, section, switchRow, field, input, area, segmented, chips, waiting, broken, name, nameOf, tone, time } from './kit.mjs';
import { rpc, me, minor, uid, watch, prefs } from './net.mjs';
import { faces } from './media.mjs';
import { shareCard, contacts } from './share.mjs';
import { apply, chat, copyHandle, MOODS, moodText } from './person.mjs';
import { go } from './go.mjs';
import { style, stamp, book, keep, change, askRemark, pickTags, pickFolder, folderPath, label, metText, seenText, when, farText, byName } from './people.mjs';

const recent = new Map();   // 這次開過的好友頁：再打開先畫上次的樣子，不用等
const recall = (k, v) => { recent.delete(k); recent.set(k, v); if (recent.size > 30) recent.delete(recent.keys().next().value); return v; };
const LINE = { friend: () => '成為好友', nick: (x) => '說好叫「' + x.title + '」' };
const FROM = { memory: () => '共同記憶', album: (x) => '相冊，' + x.n + ' 張', capsule: (x) => (x.open ? '時間膠囊打開了' : '埋下時間膠囊，' + time.date(x.opens) + '打開'), travel: () => '旅行', trail: () => '足跡' };
const REMIND = [[-1, '不提醒'], [0, '當天'], [1, '前一天'], [3, '前三天'], [7, '前七天']];
const NAMES = ['生日', '第一次見面', '在一起', '結婚', '一起出發的日子'];

/** 郵戳：兩圈，中間是成為好友的那一天；右邊拖出四條波浪線，蓋過郵票 */
const postmark = (d) => svg('svg.pe-mark', { viewBox: '0 0 168 64', 'aria-hidden': 'true', 'data-so': '' }, svg('circle', { cx: 32, cy: 32, r: 30 }), svg('circle', { cx: 32, cy: 32, r: 23 }),
  svg('text', { x: 32, y: 29 }, String(d.getFullYear())), svg('text', { x: 32, y: 43 }, (d.getMonth() + 1) + '.' + d.getDate()),
  [17, 27, 37, 47].map((y) => svg('path', { d: 'M64 ' + y + 'q6.5 -6 13 0t13 0t13 0t13 0t13 0t13 0t13 0' })));
const leaf = (t) => { const d = new Date(t); return h('span.pe-leaf', { 'aria-hidden': 'true' }, h('i', d.getMonth() + 1 + ' 月'), h('b', String(d.getDate()))); };
const short = (t) => { const d = new Date(t); return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日'; };
/** 滿幾年。生日就說幾歲 */
const only = () => h('span.pe-only', icon('lock', 12), h('span.so-sr', '只有你看得到'));   // 每一筆都寫一句太吵，用一個小鎖
const yearsText = (d) => (d.w.years < 1 ? '' : /生日|誕辰/.test(d.title) ? d.w.years + ' 歲' : '滿 ' + d.w.years + ' 年');

/** 語音、視訊本來就在聊天室裡：先進去那一間，等它準備好再按它自己的通話鈕（要不要撥，那一頁還會問） */
function dial(room, video) {
  chat(room); const until = Date.now() + 9000;
  const ready = () => { try { const X = (window.WarmthLinkExt ? window : window.top.document.querySelector('.wos-win.top iframe')?.contentWindow)?.WarmthLinkExt; return X?.S.chat?.id === room && X.S.chat.info ? X : null; } catch { return null; } };
  const ring = () => { const X = ready(); if (X) X.call(video ? 'call-video' : 'call-voice'); else if (Date.now() < until) setTimeout(ring, 180); };
  setTimeout(ring, 180);
}

export async function openFriend(stage, { id } = {}) {
  await style();
  return stage.push((v) => {
    const key = uid() + id, seed = book()?.friends.find((x) => x.id === id), had = recent.get(key);
    let f = had?.f || (seed && { ...seed, state: 'friend' }), line = had?.line || null, more = !!had?.more, error = null, lost = null, turn = 0, all = false, child = null;
    const paint = () => { v.redraw(); child?.redraw(); };
    const save = () => recall(key, { f, line, more });

    // ---------- 讀 ----------
    const older = (a, b) => a.at < b.at || (a.at === b.at && a.id < b.id);
    const loadLine = async () => {
      try {
        const r = await rpc('timeline', { p_friend: id }), last = r.items.at(-1);
        line = [...r.items, ...(r.more && line ? line.filter((x) => older(x, last)) : [])]; more = r.more && (line.length > r.items.length ? more : true); lost = null;   // 已經往下翻過的不要收回去
      } catch (e) { if (!line) lost = e; }
      save(); if (v.alive) paint();
    };
    const load = async () => {
      const t = turn; let r;
      try { r = await rpc('friend', { p_friend: id, p_known: await faces.known() }); } catch (e) { error = e; if (v.alive) paint(); return; }
      if (!v.alive) return; if (t !== turn) return load();   // 讀到一半剛好改了設定：這份是舊的，重讀
      error = null;
      if (r.state !== 'friend') { recent.delete(key); keep(id, null); child?.close(); child = null; }
      if (r.state !== 'friend' && r.state !== 'gone') { await go(stage, 'person', { id, stay: true }); stage.pop(v); return; }
      await faces.fill([r]); f = r.state === f?.state ? Object.assign(f, r) : r;
      if (r.state === 'friend') { save(); if (!book()) await contacts().catch(() => {}); loadLine(); }
      if (v.alive) paint();
    };
    const live = watch(['list', 'mood'], load, { live: 60000 }); v.on(live.stop); v.onShow(() => { live.now(); child = null; });
    const set = async (to) => { turn++; try { await change(f, to, paint); } finally { turn++; } };

    // ---------- 共同暱稱 ----------
    const nick = async (p_action, p_nick = '') => { const r = await rpc('pair_nick', { p_friend: id, p_action, p_nick }); Object.assign(f, { nick: r.nick, want: r.want, want_mine: r.mine }); keep(id, { nick: r.nick }); paint(); loadLine(); };
    const askNick = stage.run(async () => { const t = await stage.ask({ title: '共同暱稱', value: f.want_mine ? f.want : f.nick, max: 20, placeholder: '例如 夜貓子', hint: '對方同意之後，兩邊都會用這個名字。', ok: '問問看' }); if (t && t !== f.nick) await nick('offer', t); });
    const tapNick = (e) => (f.nick || f.want_mine ? stage.menu(e.currentTarget, [{ icon: 'pencil', label: '換一個', run: askNick },
      f.want_mine && { icon: 'undo', label: '收回提議', run: () => nick('decline').catch((x) => stage.fail(x)) },
      f.nick && { icon: 'x', label: '不用這個名字了', bad: true, run: async () => { if (await stage.confirm({ title: '拿掉「' + f.nick + '」', text: '兩邊都會變回原本的名字。', ok: '拿掉', danger: true })) await nick('clear').catch((x) => stage.fail(x)); } }].filter(Boolean)) : askNick(e));

    // ---------- 日子 ----------
    const near = () => {
      const s = time.dayKey(f.since), base = { id: 'since', title: '成為好友', day: s, yearly: true, auto: true, shared: true, state: 'ok' }, w = when(base);
      if (w.years < 1) { const next = time.fromKey(+s.slice(0, 4) + 1 + s.slice(4)) || time.fromKey(+s.slice(0, 4) + 1 + '-02-28'); Object.assign(w, { next, gap: time.dayGap(next), years: 1 }); }
      const days = (f.days || []).filter((d) => d.kind === 'day' && (d.state === 'ok' || d.mine)).map((d) => ({ ...d, w: when(d) }));
      return [...days, { ...base, w }].sort((a, b) => (a.w.gap < 0) - (b.w.gap < 0) || Math.abs(a.w.gap) - Math.abs(b.w.gap));
    };
    const answer = (d, ok) => stage.run(async () => { await rpc('day', { p_friend: id, p_action: ok ? 'accept' : 'drop', p_id: d.id }); if (ok) d.state = 'ok'; else f.days = f.days.filter((x) => x !== d); paint(); loadLine(); });
    const write = async (d, kind) => { if (await editDay(stage, f, d, kind, load)) await load(); };

    // ---------- 畫面 ----------
    const people = (ids) => { const b = new Map((book()?.friends || []).map((x) => [x.id, x])); return ids.map((x) => b.get(x)).filter(Boolean).sort(byName); };
    const peek = (title, rows) => { const s = stage.sheet({ title, body: () => h('div.so-list.flat', rows((run) => () => { s.close(); run(); })) }); };
    const commons = () => peek('共同好友', (then) => people(f.common).map((p) => row({ key: p.id, person: p, title: name(nameOf(p)), chevron: true, onclick: then(() => go(stage, 'friend', { id: p.id })) })));
    const groups = () => peek('一起在的群', (then) => f.groups.map((g) => row({ key: g.id, person: { id: g.id, nickname: g.name }, group: true, title: name(g.name), sub: g.n + ' 位成員', chevron: true, onclick: then(() => chat(g.id)) })));

    const header = () => h('header.pe-head', { key: 'head' },
      h('button.av', { 'aria-label': '個人主頁', onclick: () => go(stage, 'home', { user: id }) }, avatar(f, 88)),
      h('div.t', h('h2', name(nameOf(f))), nameOf(f) !== f.nickname && h('p', '暱稱 ', name(f.nickname)),
        f.handle && h('button.id', { onclick: () => copyHandle(stage, f.handle), 'aria-label': '複製虹信號 ' + f.handle }, h('span.so-clip', '虹信號 ', name(f.handle)), icon('copy', 14)),
        h('p.on', { class: f.online && 'now' }, [f.hidden && '隱藏中', seenText(f)].filter(Boolean).join('，'))),
      f.sign && h('p.sg', { 'data-no-hans': '' }, f.sign), f.mood && h('p.md', icon(MOODS[f.mood.key]?.[0] || 'smile', 17), h('span', moodText(f.mood))));
    const card = () => {
      const n = 1 - time.dayGap(f.since), next = f.days && near().find((d) => d.w.gap >= 0), pals = f.common ? people(f.common) : null, met = metText(f.source);
      return h('section.pe-card', { key: 'card', class: tone(id), 'aria-label': '你們的關係' },
        h('div.msg', h('p', '成為好友的第'), h('p.n', h('b', String(n)), '天'), h('p.dt', time.fullDate(f.since)), met && h('p.so-clip2', met),
          h('button.nk', { onclick: tapNick, class: !f.nick && !f.want_mine && 'none' }, f.nick || f.want_mine ? [h('b.so-clip2', { 'data-no-hans': '' }, f.nick || f.want), f.want_mine && h('small', f.nick ? '想換成「' + f.want + '」' : '等對方同意')] : '取個共同暱稱')),
        h('div.adr', h('div.stamps', stamp({ ...me(), id: me()?.id || 'me' }), stamp(f), postmark(new Date(f.since))),
          next && h('button.ln', { key: 'next', onclick: () => v.inner.querySelector('.pe-days')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, h('span.so-clip', next.auto ? '認識' + yearsText(next) : next.title), h('b', farText(next.w))),
          pals && (pals.length ? h('button.ln', { key: 'pals', onclick: commons, 'aria-label': '共同好友 ' + pals.length + ' 位' }, h('span', '共同好友'), h('span.v', avatars(pals.slice(0, 3), 28, 3), h('b', String(pals.length)))) : h('p.ln', { key: 'pals' }, h('span', '共同好友'), h('span', '還沒有'))),
          f.groups && (f.groups.length ? h('button.ln', { key: 'groups', onclick: groups, 'aria-label': '一起在的群 ' + f.groups.length + ' 個' }, h('span.so-clip', f.groups.length === 1 ? f.groups[0].name : '一起在的群'), f.groups.length > 1 ? h('b', String(f.groups.length)) : icon('chevron-right', 15)) : h('p.ln', { key: 'groups' }, h('span', '一起在的群'), h('span', '還沒有')))));
    };
    const slip = (k, node, yes, no, words = ['好', '不用']) => h('div.pe-slip', { key: k, class: tone(id) }, node, h('div.b', btn(words[1], no, { small: true, kind: 'text' }), btn(words[0], yes, { small: true, kind: 'soft' })));
    const wants = () => [f.want && !f.want_mine && slip('want', h('p', name(nameOf(f)), ' 想用一個共同暱稱', h('b', { 'data-no-hans': '' }, f.want)), stage.run(() => nick('accept')), stage.run(() => nick('decline'))),
      (f.days || []).filter((d) => d.state === 'wait' && !d.mine).map((d) => slip(d.id, [leaf(time.fromKey(d.day)), h('p', name(nameOf(f)), ' 想和你一起記得', h('b', { 'data-no-hans': '' }, d.title), h('small', d.yearly ? '每年 ' + short(time.fromKey(d.day)) : time.fullDate(time.fromKey(d.day))))], answer(d, true), answer(d, false)))];
    const dayRow = (d) => {
      const sub = [d.state === 'wait' ? '等對方同意' : yearsText(d) || (d.yearly ? '每年' : time.fullDate(d.w.next)), !d.shared && only()];
      const kids = [leaf(d.w.next), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, d.title), h('small', sub)), h('span.far', { class: d.w.gap === 0 && 'now' }, farText(d.w))];
      return d.auto ? h('div.pe-day', { key: d.id }, kids) : h('button.pe-day', { key: d.id, onclick: stage.run(() => write(d)) }, kids);
    };
    const days = () => { const l = near(), n = all ? l.length : 4; return section('紀念日', { key: 'days', class: 'pe-days', more: { label: '加一個', onclick: stage.run(() => write(null, 'day')) } }, h('div.pe-lines', l.slice(0, n).map(dayRow), l.length > n && h('button.pe-more', { key: 'more', onclick: () => { all = true; v.redraw(); } }, '全部 ' + l.length + ' 個'))); };

    const openItem = (x) => window.WOS.go('Mini.html#room=' + f.room + '&app=' + x.k + '&item=' + x.item);
    const entry = (x) => {
      const from = FROM[x.k]?.(x), own = f.days?.find((d) => d.id === x.id), tap = x.item ? () => openItem(x) : own ? stage.run(() => write(own)) : null;
      const kids = [h('time', short(x.day ? time.fromKey(x.day) : x.at), x.shared === false && only()), h('b', { 'data-no-hans': x.item || own ? '' : null }, LINE[x.k]?.(x) || x.title), x.body && h('p.so-clip3', { 'data-no-hans': '' }, x.body), (from || (x.k === 'friend' && metText(f.source))) && h('small', from || metText(f.source))];
      return tap ? h('button.e', { key: x.k + x.id, onclick: tap }, kids) : h('div.e', { key: x.k + x.id }, kids);
    };
    const history = () => {
      const years = []; for (const x of line || []) { const y = new Date(x.day ? time.fromKey(x.day) : x.at).getFullYear(); if (years.at(-1)?.y !== y) years.push({ y, l: [] }); years.at(-1).l.push(x); }
      return section('時間軸', { key: 'line', class: 'pe-history', more: { label: '寫一筆', onclick: stage.run(() => write(null, 'event')) } },
        lost ? h('p.pe-lost', '時間軸沒有載入', h('button', { onclick: loadLine }, '再試一次')) : years.map(({ y, l }) => h('div.pe-year', { key: y }, h('h3', String(y)), h('div.l', l.map(entry)))),
        more && h('button.pe-more', { key: 'older', onclick: stage.run(async () => { const x = line.at(-1), r = await rpc('timeline', { p_friend: id, p_before: { at: x.at, id: x.id } }); line = [...line, ...r.items]; more = r.more; save(); v.redraw(); }) }, '更早的'));
    };

    // ---------- 對方不再是好友 ----------
    const again = stage.run(async () => {
      const r = await apply(stage, { id, nickname: f.nickname }); if (!r) return;
      if (r.state === 'friend') { stage.toast('你們又是好友了'); live.now(); } else if (r.state === 'pending_out') { f.asked = true; v.redraw(); } else stage.toast('對方現在不收好友申請');
    });
    const undo = stage.run(async () => { const q = (await rpc('requests')).outgoing.find((x) => x.to.id === id && x.kind === 'add' && x.status !== 'accepted'); if (q) await rpc('request_cancel', { p_id: q.id }); f.asked = false; v.redraw(); stage.toast('申請收回了'); });
    const wipe = async () => { if (!(await stage.confirm({ title: '刪除聊天記錄', text: '只刪你這邊的，刪掉就找不回來。', ok: '刪除', danger: true }))) return; try { await rpc('unfriend', { p_friend: id }); v.close(); } catch (e) { stage.fail(e); } };
    /** 跟「還不是好友」的名片同一張明信片：郵戳沒了，我的郵票也要重貼 */
    const gone = () => {
      const [title, text] = f.asks ? ['有新的申請', '對方想再加你為好友。'] : f.asked ? ['申請送出了', '等對方回覆。'] : ['不再是好友', '以前的聊天還在，只是不能再傳。'];
      v.right(); v.foot(f.asks ? btn('看申請', () => go(stage, 'requests'), { kind: 'main' }) : f.asked ? btn('收回申請', undo) : btn('再加一次好友', again, { kind: 'main', icon: 'user-plus' }));
      return [h('header.pe-head', { key: 'head' }, h('button.av', { 'aria-label': '個人主頁', onclick: () => go(stage, 'home', { user: id }) }, avatar(f, 88)), h('div.t', h('h2', name(f.nickname)))),
        h('section.pe-card.blank', { key: 'card', class: tone(id), 'aria-label': title }, h('div.msg', h('h3', title), h('p', text)),
          h('div.adr', h('div.stamps', f.asked && !f.asks ? stamp({ ...me(), id: me()?.id || 'me' }) : h('span.pe-slot', { 'aria-hidden': 'true' }), stamp(f)),
            f.room && h('button.ln', { key: 'old', onclick: () => chat(f.room) }, h('span', '以前的聊天'), icon('chevron-right', 15)), f.room && h('button.ln', { key: 'wipe', onclick: wipe }, h('span', '刪除聊天記錄'), icon('chevron-right', 15))))];
    };

    v.draw(() => {
      v.title(f ? nameOf(f) : '好友');
      if (!f) { v.foot(); return error ? broken(error, load) : waiting(); }
      if (f.state === 'gone') return gone();
      v.right(iconBtn('star', f.starred ? '取消星標' : '星標', stage.run(() => set({ starred: !f.starred })), { on: f.starred, fill: f.starred }), iconBtn('more', '設定', () => { child = settings(stage, f, { set, paint, close: () => v.close() }); }));
      v.foot(!minor() && [iconBtn('phone', '語音通話', () => dial(f.room, false), { class: 'fit' }), iconBtn('video', '視訊通話', () => dial(f.room, true), { class: 'fit' })], btn('傳訊息', stage.run(async () => chat(f.room || (await rpc('direct', { p_friend: id })).room)), { kind: 'main', icon: 'message' }));
      return [header(), h('nav.pe-ways', { key: 'ways' }, h('button', { onclick: () => go(stage, 'home', { user: id }) }, icon('house', 18), '個人主頁'), h('button', { onclick: () => go(stage, 'feed', { user: id }) }, icon('images', 18), '動態')),
        card(), wants(), f.days && h('div.pe-cols', { key: 'cols' }, days(), history())];
    });
    // 名字已經大大地寫在頁首，捲過去之後才出現在頂列
    v.el.classList.add('big'); v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 96), { passive: true });
    live.now();
  });
}

// ---------- 寫一個日子 ----------
/** kind：day＝紀念日（每年、提醒），event＝時間軸上的一筆。存好或刪掉回傳 true；reload 是刪掉之後又按復原時用的 */
async function editDay(stage, f, d, kind = d?.kind || 'day', reload) {
  const draft = 'draft:day:' + kind + ':' + f.id, blank = { title: '', body: '', day: time.dayKey(), yearly: kind === 'day', remind: kind === 'day' ? 0 : -1, shared: false };
  const x = d ? { ...d } : { ...blank, ...(prefs.peek(draft) || {}) }, mine = !d || d.mine; let miss = '', saved = false;
  const put = (k, val) => { x[k] = val; s.redraw(); };
  const form = () => [
    field('名稱', input({ value: x.title, max: 40, placeholder: kind === 'day' ? '例如 生日' : '那天發生了什麼', oninput: (t) => { const was = !x.title; x.title = t; if (miss || was !== !t) { miss = ''; s.redraw(); } } }), { error: miss }),
    kind === 'day' && !d && !x.title && h('div.pe-gap', { key: 'names' }, chips(NAMES.map((t) => [t, t]), '', (t) => put('title', t), { line: true, label: '常用的名稱' })),
    field('日期', input({ type: 'date', value: x.day, onchange: (t) => { x.day = t; } })),
    kind === 'day' && h('div.so-fld.pe-seg', { key: 'yearly' }, segmented([[true, '每年'], [false, '只有這一次']], x.yearly, (t) => put('yearly', t), { label: '多久一次' })),
    kind === 'day' && h('div.so-fld', { key: 'remind' }, h('div.lb', '提醒'), chips(REMIND, x.remind, (t) => put('remind', t), { line: true, label: '提醒' })),
    field('多寫一點', area({ value: x.body, max: 300, rows: 1, oninput: (t) => { x.body = t; } })),
    h('div.so-fld.pe-seg', { key: 'who' }, h('div.lb', '誰看得到'), segmented([[false, '只有我'], [true, '兩個人']], x.shared, (t) => put('shared', t), { label: '誰看得到' }), x.shared && h('p.hint', '對方同意之後，兩邊都會看到。'))];
  const read = () => [h('div.pe-read', leaf(time.fromKey(x.day)), h('div', h('b', { 'data-no-hans': '' }, x.title), h('small', time.fullDate(time.fromKey(x.day)) + (x.yearly ? '，每年' : '')))), x.body && h('p.so-lead', { 'data-no-hans': '' }, x.body), h('p.so-note', name(nameOf(f)), ' 寫的，兩個人都看得到。')];
  const drop = async () => {
    if (x.shared && x.state === 'ok' && !(await stage.confirm({ title: '拿掉「' + x.title + '」', text: '兩邊都會拿掉。', ok: '拿掉', danger: true }))) return;
    await rpc('day', { p_friend: f.id, p_action: 'drop', p_id: d.id }); saved = true; s.close(true);
    if (!x.shared) stage.toast('刪掉了', { action: { label: '復原', run: () => rpc('day', { p_friend: f.id, p_action: 'save', p_data: { ...x, kind } }).then(reload).catch((e) => stage.fail(e)) } });
  };
  const store = async () => {
    if (!x.title.trim()) { miss = '要有名稱'; s.redraw(); return; } if (!x.day) { stage.toast('選一個日期'); return; }
    await rpc('day', { p_friend: f.id, p_action: 'save', p_id: d?.id ?? null, p_data: { kind, title: x.title.trim(), body: x.body.trim(), day: x.day, yearly: x.yearly, remind: x.remind, shared: x.shared } }); saved = true; s.close(true); if (!d) prefs.set(draft, null);
  };
  const s = stage.sheet({ title: d ? (mine ? '修改' : '紀念日') : kind === 'day' ? '加一個紀念日' : '寫一筆', focus: !d, body: () => (mine ? form() : read()),
    foot: () => [d && btn(mine ? '刪除' : '拿掉', stage.run(drop), { kind: 'bad', class: 'fit' }), mine && btn('存起來', stage.run(store), { kind: 'main' })].filter(Boolean),
    onClose: () => { if (!d && !saved) prefs.set(draft, x.title.trim() || x.body.trim() ? { title: x.title, body: x.body, day: x.day, yearly: x.yearly, remind: x.remind, shared: x.shared } : null); } });
  return (await s.done) === true;
}

// ---------- 設定 ----------
function settings(stage, f, o) {
  return stage.push((v) => {
    v.title('設定', { sub: nameOf(f) });
    const set = (to) => o.set(to).then(() => v.redraw());
    const flip = (k) => (on) => set({ [k]: on });
    const memo = async () => { const t = await stage.ask({ title: '備忘', value: f.memo || '', max: 200, multi: true, placeholder: '喜歡的東西、過敏、說過的話', hint: '只有你看得到。' }); if (t != null && t !== f.memo) await set({ memo: t }); };
    const tags = async () => { const t = await pickTags(stage, f.tags); if (t) await set({ tags: t }); };
    const folder = async () => { const r = await pickFolder(stage, f.folder); if (r && r.id !== f.folder) await set({ folder: r.id }); };
    const leave = async (title, text, ok, fn, say, action) => { if (!(await stage.confirm({ title, text, ok, danger: true }))) return; await fn(); keep(f.id, null); recent.delete(uid() + f.id); v.close(); o.close(); stage.toast(say, { action }); };
    const release = { label: '解除封鎖', run: () => rpc('unblock', { p_user: f.id }).then(() => stage.toast('解除了，要重新加好友')).catch((e) => stage.fail(e)) };
    v.draw(() => {
      const b = book(), mine = (b?.tags || []).filter((t) => f.tags.includes(t.id));
      return [
        list(row({ title: '備註', value: f.remark ? name(f.remark) : '', onclick: stage.run(() => askRemark(stage, f, o.paint)), class: 'bare' }),
          row({ title: '標籤', end: mine.length ? h('span.pe-mini', mine.slice(0, 3).map((t) => label(t, { key: t.id })), mine.length > 3 && h('i', '+' + (mine.length - 3))) : null, chevron: true, onclick: stage.run(tags), class: 'bare' }),
          row({ title: '分組', value: f.folder ? folderPath(b?.folders || [], f.folder) : '', onclick: stage.run(folder), class: 'bare' }),
          row({ title: '備忘', sub: f.memo || null, wrap: true, chevron: true, onclick: stage.run(memo), class: 'bare' })),
        section(null, null, list(switchRow({ title: '星標', sub: '排在通訊錄最上面', on: f.starred, onchange: flip('starred'), class: 'bare' }),
          switchRow({ title: '特別關注', sub: '訊息和新動態另外通知，勿擾時也會', on: f.special, onchange: flip('special'), class: 'bare' }),
          switchRow({ title: '隱藏', sub: '不出現在通訊錄，也不會有訊息通知', on: f.hidden, onchange: flip('hidden'), class: 'bare' }))),
        section('動態', null, list(switchRow({ title: '讓對方看我的動態', on: f.see_me, onchange: flip('see_me'), class: 'bare' }), switchRow({ title: '看對方的動態', on: f.see_them, onchange: flip('see_them'), class: 'bare' }))),
        section('聊天', null, list(switchRow({ title: '收對方的訊息', on: f.messages, onchange: flip('messages'), class: 'bare' }), switchRow({ title: '對方可以邀我進群', on: f.invites, onchange: flip('invites'), class: 'bare' }))),
        section(null, null, list(row({ title: '推薦給朋友', onclick: () => shareCard(stage, { t: 'person', id: f.id }, '[名片] ' + f.nickname), class: 'bare' }))),
        section(null, null, list(row({ title: '檢舉', onclick: () => go(stage, 'report', { kind: 'user', ref: f.id, user: f.id, name: nameOf(f) }), class: 'bare' }),
          row({ title: '封鎖', bad: true, chevron: false, onclick: stage.run(() => leave('封鎖 ' + nameOf(f), '你們不再是好友，互相看不到、也傳不了訊息。你這邊的聊天記錄會刪掉。', '封鎖', () => rpc('block', { p_user: f.id }), '封鎖了', release)), class: 'bare' }),
          row({ title: '刪除好友', bad: true, chevron: false, onclick: stage.run(() => leave('刪除 ' + nameOf(f), '兩邊都不再是好友。共同暱稱、紀念日和你這邊的聊天記錄會一起刪掉，找不回來。', '刪除', () => rpc('unfriend', { p_friend: f.id }), '刪掉了')), class: 'bare' })))];
    });
  });
}
