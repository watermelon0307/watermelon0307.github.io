// 共同日程：掛在牆上的月曆。一個月一張紙，寫一句話就是一個活動，每個人回覆能不能到。
//   calendar/days.mjs   日期、重複、農曆、一句話變成活動（不碰畫面）   calendar/ics.mjs  手機行事曆的檔案
//   calendar/event.mjs  一個活動：撕下來的那一頁、圈有空的日子、新增與修改
//   calendar/more.mjs   一整年、顯示哪些、生日與紀念日、匯入匯出、每個月的照片
// 內容：event 活動（標記 join 能不能到、free 有空的時段；state 'find' 還在找時間、'canceled' 取消了）
//       day 自己的生日與紀念日（只有本人能改）　cover 某個月的照片（slot '2027-01'）
import { h, svg, icon, iconBtn, avatars, btn, css, paint, pic, time } from '../social/kit.mjs';
import { rpc, maybe, prefs } from '../social/net.mjs';
import { blobURL } from '../social/media.mjs';
import { times, lanes, almanac, lunar, ganzhi, plus, gap, speak, next } from './calendar/days.mjs';
import { openEvent, editEvent, answer, pack, put, said, sign, ring, hue, WORD } from './calendar/event.mjs';
import { openYear, openShow, openDays, importFile, exportFile, coverMenu } from './calendar/more.mjs';

const iso = (t) => new Date(t).toISOString();
const dow = (k) => new Date(Date.parse(k)).getUTCDay(), wday = (k) => '星期' + '日一二三四五六'[dow(k)], md = (k) => +k.slice(5, 7) + ' 月 ' + +k.slice(8) + ' 日';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

class Cal {
  constructor(app) {
    this.app = app; this.s = app.store; this.subs = new Set(); this.memo = new Map(); this.sheets = new Map(); this.far = { plans: [], days: [], mine: [] };
    this.show = Object.assign({ lunar: true, days: true, plans: true, mine: false }, prefs.peek('mini.calendar'));
    this.sel = null; this.month = this.today.slice(0, 7);
    app.on(this.s.on(() => this.memo.clear()));   // 比畫面早登記：重畫的時候算的一定是新的
  }
  get today() { return time.dayKey(this.s.now()); }
  changed() { this.memo.clear(); this.subs.forEach((f) => f()); }
  may(x) { return x.author === this.app.me || this.app.lead; }
  /** 問了哪些人；離開的人不算 */
  asked(x) { const who = x.data.who; return this.app.room.people.filter((p) => !who || who.includes(p.id)); }
  /** 看某一天（切到那個月） */
  go(k) { this.sel = k === this.today ? null : k; this.month = k.slice(0, 7); this.changed(); }
  almanac(k) { let a = this.sheets.get(k); if (!a) { if (this.sheets.size > 900) this.sheets.clear(); this.sheets.set(k, a = almanac(k)); } return a; }

  /** a 到 b（日期鍵，含頭尾）的每一次，照時間排好；揪團和別處的行程照設定加進來 */
  span(a, b) {
    const k = a + b; let out = this.memo.get(k); if (out) return out; out = [];
    const maybeAt = (x, t, long) => { const d = time.dayKey(t); if (d >= a && d <= b) out.push({ x, on: d, find: true, all: false, start: t, end: t + long, from: d, to: d }); };
    for (const x of this.s.list('event')) if (x.state === 'find') for (const t of x.data.slots || []) maybeAt(x, Date.parse(t), (x.data.len || 60) * 6e4); else out.push(...times(x, a, b));
    if (this.show.plans) for (const x of this.far.plans) if (x.at) out.push(...times(x, a, b)); else for (const t of x.starts) maybeAt(x, t, x.long);
    if (this.show.mine) for (const x of this.far.mine) out.push(...times(x, a, b));
    out.sort((p, q) => p.from.localeCompare(q.from) || q.all - p.all || p.start - q.start || (p.x.id < q.x.id ? -1 : 1));
    this.memo.set(k, out); return out;
  }
  /** 這一天是誰的什麼日子：[{ text 完整的, tiny 印在格子裡的 }] */
  feasts(k) {
    if (!this.show.days) return [];
    const m = k.slice(5), y = +k.slice(0, 4), leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0), hit = (d) => /\d{2}-\d{2}$/.test(d || '') && (d.slice(-5) === m || (m === '02-28' && !leap && d.slice(-5) === '02-29')), out = [];
    for (const x of this.s.list('day')) if (hit(x.data.day)) { const from = /^\d{4}/.test(x.data.day) ? +x.data.day.slice(0, 4) : 0, born = x.title === '生日', p = this.app.room.person(x.author); if (p.gone || (from && y < from)) continue; out.push({ id: x.id, cake: born, tiny: born ? '生日' : x.title.slice(0, 4), text: (x.author === this.app.me ? '我的' : this.app.room.nameOf(x.author) + '的') + x.title + (from && y > from ? (born ? '，' + (y - from) + ' 歲' : '，第 ' + (y - from) + ' 年') : '') }); }
    for (const d of this.far.days) if (d.yearly ? hit(d.day) && y >= +d.day.slice(0, 4) : d.day === k) { const n = y - +d.day.slice(0, 4); out.push({ id: d.id, cake: false, tiny: d.title.slice(0, 4), text: d.title + (d.yearly && n ? '，第 ' + n + ' 年' : '') }); }
    return out;
  }
  /** 這段時間我自己還有什麼事：這裡答應過的，和別的聊天室的 */
  clash(o) {
    const me = this.app.me, over = (q) => q.x.id !== o.x.id && !q.all && !o.all && q.start < Math.max(o.end, o.start + 6e4) && Math.max(q.end, q.start + 6e4) > o.start;
    const here = this.s.list('event').filter((x) => x.state === '').flatMap((x) => times(x, o.from, o.to)).filter((q) => over(q) && answer(q.x, me, q)?.s === 'yes');
    return [...here, ...this.far.mine.flatMap((x) => times(x, o.from, o.to)).filter(over)];
  }
  /** 別的地方的日子：揪團、兩個人的紀念日、我在別處的行程。拿不到就算了，月曆照樣能用 */
  async look() {
    const { room } = this.app, a = this.month + '-01', from = a < this.today ? a : this.today, was = JSON.stringify(this.far), soft = (p) => maybe(p, null).catch(() => undefined);
    const [plans, days, mine] = await Promise.all([
      room.direct ? null : soft(rpc('plans', { p_room: room.id, p_action: 'list', p_input: {} })),
      room.direct && room.others[0] ? soft(rpc('days', { p_friend: room.others[0].id })) : null,
      soft(rpc('mini_mine', { p_from: iso(time.fromKey(plus(from, -7))), p_to: iso(time.fromKey(plus(a > this.today ? a : this.today, 90))) }))]);
    const x = (id, kind, title, due, data, more) => ({ id, kind, title, due, body: '', author: '', state: '', marks: [], data, ...more });
    if (plans?.items) this.far.plans = plans.items.map((p) => { const at = p.chosen ? p.starts[p.chosen - 1] : null, long = p.minutes * 6e4; return x('plan:' + p.id, 'plan', p.title, at, at ? { start: iso(at), end: iso(at + long) } : {}, { at, starts: p.starts, long, sub: at ? '揪團' : p.choices ? '揪團，還在約時間' : '揪團，還沒選時間', state: at ? '' : 'find' }); });
    if (days?.days) this.far.days = days.days.filter((d) => d.kind === 'day' && d.state !== 'no');
    if (mine?.items) this.far.mine = mine.items.filter((m) => m.room !== room.id && m.answer !== 'no' && m.state !== 'find').map((m) => { const due = Date.parse(m.due), d = m.data || {}; return x('mine:' + m.id, 'mine', m.title, due, m.app === 'calendar' ? { ...d, start: d.allDay ? d.start || time.dayKey(due) : iso(due) } : { start: iso(due), end: iso(due) }, { name: m.name, app: m.app, room: m.room, item: m.id, sub: '在' + m.name }); });
    if (JSON.stringify(this.far) !== was) this.changed();
  }
  out(items) { return exportFile(this, items); }
  /** 點了揪團、別處的行程：去它住的地方 */
  leave(x, el) {
    if (x.kind === 'mine') return window.WOS?.go?.('Mini.html#room=' + x.room + '&app=' + x.app + '&item=' + x.item);
    // 在聊天裡打開的時候，揪團的面板就在旁邊；從別處進來的就回那個聊天室
    if (el?.closest('.lk-over')) return;
    window.WOS?.go?.('Link.html#room=' + this.app.room.id);
  }
}

// ---------- 紙和鐵線 ----------
/** 上面那排雙線圈：放得下幾個就幾個（多的換到第二排，看不到），中間是掛鉤 */
const wire = () => { const side = (k) => h('span', { key: k }, Array.from({ length: 34 }, () => h('i'))); return h('div.cal-wire', { key: 'wire', 'aria-hidden': 'true', keep: true }, side('l'), svg('svg', { viewBox: '0 0 72 30', 'data-so': '' }, svg('path.cut', { d: 'M8 30a28 15 0 0 1 56 0Z' }), svg('path.hook', { d: 'M2 18H23C31 18 27.5 5.5 36 5.5S41 18 49 18H70' }), svg('circle', { cx: 36, cy: 3.6, r: 2.6 })), side('r')); };

export default {
  async open(app, item) {
    await css(import.meta.url, './calendar.css');
    const cal = new Cal(app), s = app.store, stage = app.stage; let most = 10;
    app.page((v) => {
      v.el.classList.add('cal-view', 'cal-main'); v.title('共同日程', { sub: app.room.title });
      cal.subs.add(() => v.redraw()); v.onShow(() => { cal.look(); });
      v.right(app.more(() => [
        { icon: 'users', label: '找大家都有空的時間', run: () => editEvent(cal, null, { find: true, day: cal.sel }) },
        { icon: 'cake', label: '生日與紀念日', run: () => openDays(cal) }, { icon: 'sliders', label: '月曆上顯示', run: () => openShow(cal) }].concat(coverMenu(cal), [
        { icon: 'upload', label: '從檔案匯入', sub: '手機行事曆的 .ics', run: () => importFile(cal).catch((e) => stage.fail(e)) }, { icon: 'download', label: '全部匯出', run: () => exportFile(cal).catch((e) => stage.fail(e)) }, '-'])));

      // ---- 寫一句 ----
      const hint = h('p.cal-hint', { role: 'status' }), q = h('input', { placeholder: '寫一句，例如 週六下午兩點 看展', 'aria-label': '寫一句話新增活動', maxlength: 160, enterkeyhint: 'done', autocomplete: 'off', 'data-no-hans': '', oninput: () => peek(), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } });
      const here = () => cal.sel || (cal.month === cal.today.slice(0, 7) ? cal.today : cal.month + '-01'), understood = () => speak(q.value, here(), s.now()), when = (r) => md(r.day) + ' ' + wday(r.day) + ' ' + said({ all: r.allDay, from: r.day, to: r.last, start: r.start, end: r.end });
      const peek = () => { const r = q.value.trim() && understood(); paint(hint, r && [icon('calendar-check', 15), h('span', when(r) + (r.title ? '' : '，做什麼'))]); hint.hidden = !r; }; hint.hidden = true;
      const add = async () => {
        const text = q.value.replace(/\s+/g, ' ').trim(); if (!text) { editEvent(cal, null, { day: here() }); return; }
        const r = understood(); q.value = ''; peek(); if (!r.title) { editEvent(cal, null, r); return; }
        try { const p = put(cal, pack(r)); cal.go(r.day); const x = await p; app.toast('加進 ' + md(r.day) + (r.allDay ? '' : ' ' + time.clock(r.start)), { action: { label: '發到聊天', run: () => app.share(x).catch((e) => stage.fail(e)) } }); } catch (e) { q.value ||= text; peek(); stage.fail(e); }
      };
      v.foot(h('div.cal-quick', hint, h('div.mi-quick', q, iconBtn('plus', '加進日程', add))));

      // ---- 翻頁：往後是把這張掀上去，往前是把上一張放下來 ----
      const turn = (n, to) => {
        const [y, m] = cal.month.split('-').map(Number), k = to || new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); if (k === cal.month) return;
        const fwd = k > cal.month, box = v.inner.querySelector('.cal-wall'), old = box?.querySelector('.cal-sheet'), ghost = old && !still() ? old.cloneNode(true) : null;
        cal.month = k; cal.sel = null; most = 10; v.redraw.now(); cal.look(); if (!ghost) return;
        ghost.classList.add('ghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true; ghost.style.transform = ''; const page = box.querySelector('.cal-sheet:not(.ghost)'), up = [{ transform: 'perspective(1500px) rotateX(0deg)', opacity: 1 }, { opacity: 1, offset: .55 }, { transform: 'perspective(1500px) rotateX(84deg)', opacity: 0 }];
        ghost.style.zIndex = fwd ? '2' : '0'; box.append(ghost); const run = (fwd ? ghost : page).animate(fwd ? up : [...up].reverse().map(({ offset, ...f }) => (offset ? { ...f, offset: 1 - offset } : f)), { duration: 360, easing: fwd ? 'cubic-bezier(.5,0,.75,.4)' : 'cubic-bezier(.2,.8,.2,1)' }); run.onfinish = run.oncancel = () => ghost.remove();
      };
      let hold = null;
      const swipe = {
        onpointerdown: (e) => { hold = e.isPrimary && !e.button ? { x: e.clientX, y: e.clientY, t: e.timeStamp, on: false } : null; },
        onpointermove: (e) => { if (!hold) return; const el = e.currentTarget, dx = e.clientX - hold.x, dy = e.clientY - hold.y; if (!hold.on) { if (Math.abs(dy) > 10) { hold = null; return; } if (Math.abs(dx) < 12) return; hold.on = true; try { el.setPointerCapture(e.pointerId); } catch { /* 已經放開了 */ } } hold.dx = dx; el.style.transform = `translate3d(${dx * .22}px,0,0)`; },
        onpointerup: (e) => drop(e, true), onpointercancel: (e) => drop(e, false)
      };
      const drop = (e, ok) => { const h0 = hold, el = e.currentTarget; hold = null; if (!h0?.on) return; const fast = Math.abs(h0.dx) / Math.max(1, e.timeStamp - h0.t) > .45, go = ok && (Math.abs(h0.dx) > 64 || (fast && Math.abs(h0.dx) > 24)); el.style.transform = ''; swallow = e.timeStamp; if (go) turn(h0.dx < 0 ? 1 : -1); else if (!still()) el.animate([{ transform: `translate3d(${h0.dx * .22}px,0,0)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }); };
      let swallow = -1e9;   // 剛滑完放開的那一下不算點日子

      // ---- 一個月 ----
      const choose = (k) => { if (performance.now() - swallow < 60) return; if (k.slice(0, 7) !== cal.month) { turn(0, k.slice(0, 7)); cal.sel = k; v.redraw(); return; } cal.sel = cal.sel === k ? null : k; most = 10; v.redraw(); };
      const keys = (e) => { const b = e.target.closest?.('.cal-d'); if (!b) return; const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; let k = b.dataset.k; if (n) k = plus(k, n); else if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); turn(e.key === 'PageDown' ? 1 : -1); return; } else return; e.preventDefault(); if (k.slice(0, 7) !== cal.month) turn(0, k.slice(0, 7)); cal.sel = k; v.redraw.now(); v.inner.querySelector(`.cal-sheet:not(.ghost) .cal-d[data-k="${k}"]`)?.focus({ preventScroll: true }); };
      const paper = () => {
        const [y, m] = cal.month.split('-').map(Number), grid = time.monthGrid(y, m - 1), inn = grid.filter((d) => d.in), today = cal.today, list = cal.span(grid[0].key, grid.at(-1).key).filter((o) => o.x.state !== 'canceled'), tab = cal.sel && cal.sel.slice(0, 7) === cal.month ? cal.sel : today.slice(0, 7) === cal.month ? today : inn[0].key;
        const l1 = lunar(inn[0].key), l2 = lunar(inn.at(-1).key), terms = inn.map((d) => [cal.almanac(d.key).term, d.day]).filter(([t]) => t), cover = s.list('cover', { where: (x) => x.slot === cal.month && x.data.pic })[0], rows = []; for (let i = 0; i < grid.length; i += 7) rows.push(grid.slice(i, i + 7));
        return h('div.cal-wall', { key: 'wall' }, wire(), h('section.cal-sheet', { key: 'sheet', 'aria-label': y + ' 年 ' + m + ' 月', ...swipe, onkeydown: keys },
          cover && pic(() => blobURL(cover.data.pic), { key: 'pic' + cover.data.pic, ratio: 2, class: 'cal-pic', alt: m + ' 月的照片', onclick: () => stage.viewer([{ src: () => blobURL(cover.data.pic), text: m + ' 月，' + app.room.nameOf(cover.author) + '放的' }]) }),
          h('header.cal-head', { key: 'head' },
            h('button.cal-no', { 'aria-label': y + ' 年 ' + m + ' 月，看一整年', onclick: () => openYear(cal, (k) => turn(0, k)) }, h('b', String(m)), h('span', '月')),
            h('div.cal-year4', h('b', String(y)), cal.show.lunar && l1 && h('small', ganzhi(lunar(inn[14].key).year)), cal.show.lunar && l1 && h('small', '農曆' + (l1.name === l2.name ? l1.name : l1.name + '到' + l2.name)), cal.show.lunar && terms.length > 0 && h('small', terms.map(([t, d]) => t + ' ' + d + ' 日').join('　'))),
            h('nav', iconBtn('chevron-left', '上個月', () => turn(-1)), today.slice(0, 7) !== cal.month && h('button.cal-now', { key: 'now', onclick: () => { turn(0, today.slice(0, 7)); } }, '今天'), iconBtn('chevron-right', '下個月', () => turn(1)))),
          h('div.cal-week', { key: 'week', 'aria-hidden': 'true' }, [...'日一二三四五六'].map((c, i) => h('span', { class: i === 0 ? 'red' : i === 6 && 'sat' }, c))),
          h('div.cal-grid', { key: 'grid', class: [!cal.show.lunar && 'plain'] }, rows.map((w, r) => {
            const keys_ = w.map((d) => d.key), { bars, more } = lanes(list, keys_, 3);
            return h('div.cal-row', { key: r }, w.map((d, i) => {
              const al = cal.almanac(d.key), f = cal.feasts(d.key), n = list.filter((o) => o.from <= d.key && o.to >= d.key).length, note = f.length ? f[0].tiny : cal.show.lunar ? al.day : al.name;
              return h('button.cal-d', { 'data-k': d.key, class: [!d.in && 'out', d.key === cal.sel && 'on', (al.red || i === 0) && 'red', i === 6 && !al.red && 'sat'], style: { gridColumn: i + 1 }, tabindex: d.key === tab ? 0 : -1, 'aria-pressed': d.key === cal.sel, 'aria-current': d.key === today ? 'date' : undefined, 'aria-label': md(d.key) + ' ' + wday(d.key) + (al.name ? ' ' + al.name : '') + (f.length ? '，' + f.map((x) => x.text).join('，') : '') + (n ? '，' + n + ' 個活動' : ''), onclick: () => choose(d.key) },
                h('b', String(d.day), d.key === today && ring()), d.in && note && h('small', { class: f.length ? 'feast' : al.name && 'fest' }, note));
            }), bars.map((b) => h('i.cal-bar', { key: b.o.x.id + b.o.on, class: [hue(b.o.x), b.o.find && 'find', b.o.x.kind !== 'event' && 'far', b.head && 'head', b.tail && 'tail', b.o.all || b.span > 1 ? 'full' : 'part'], style: { gridColumn: b.at + 1 + ' / span ' + b.span, gridRow: b.lane + 2 } }, (b.head || b.at === 0) && h('span', { 'data-audit': 'off', 'data-no-hans': '' }, b.o.x.title))),
            more.map((n, i) => n > 0 && h('em.cal-more', { key: 'm' + i, style: { gridColumn: i + 1 } }, '+' + n)));
          }))));
      };

      // ---- 那一天、接下來 ----
      const line = (o, k) => {
        const x = o.x, mine = x.kind !== 'event', off = x.state === 'canceled', a = mine || o.find ? null : answer(x, app.me, o), over = Math.max(o.end, o.start + 6e4) <= s.now(), asked = mine ? [] : cal.asked(x), me = asked.some((p) => p.id === app.me), yes = mine || o.find || off ? [] : asked.filter((p) => { const g = answer(x, p.id, o); return g?.s === 'yes' && !g.stale; });
        const picked = o.find && x.kind === 'event' && x.marks.some((m) => m.k === 'free' && m.p === app.me), many = o.to > o.from, nth = gap(o.from, k) + 1, at = o.all || (many && k > o.from) ? (nth > 1 ? '第 ' + nth + ' 天' : '整天') : time.clock(o.start), end = many ? (k === o.to ? (o.all ? '最後一天' : '到 ' + time.clock(o.end)) : '到 ' + (o.to.slice(0, 7) === k.slice(0, 7) ? '' : +o.to.slice(5, 7) + '/') + +o.to.slice(8) + (o.to.slice(0, 7) === k.slice(0, 7) ? ' 日' : '')) : o.all || o.end <= o.start ? '' : time.clock(o.end);
        const sub = off ? '取消了' : o.find ? x.sub || '還在找時間' : [x.sub, x.data.place, { day: '每天', week: '每週', week2: '每兩週', month: '每月', year: '每年' }[x.data.repeat]].filter(Boolean).join('，');
        return h('button.cal-line', { key: x.id + o.on + (o.find ? o.start : ''), class: [hue(x), off && 'off', over && 'over', o.find && 'find'], 'data-a': x.kind === 'plan' ? 'group-plans' : undefined, 'aria-label': (x.title || '活動') + '，' + [at, end, sub].filter(Boolean).join('，') + (yes.length ? '，' + yes.length + ' 個人能到' : '') + (!mine && me && !off && !over && !o.find ? '，' + (!a ? '我還沒回覆' : a.stale ? '時間改了，要再確認' : '我' + WORD[a.s]) : ''), onclick: (e) => { if (mine) cal.leave(x, e.currentTarget); else openEvent(cal, x.id, o.on); } },
          h('span.t', h('b', { class: !/^\d/.test(at) && 'cn' }, at), end && h('small', { class: !/^\d/.test(end) && 'cn' }, end)), h('span.x', h('i', { class: [o.find && 'find', mine && 'far'] }), h('b.so-clip2', { 'data-no-hans': '' }, x.title || '活動'), sub && h('small.so-clip', { 'data-no-hans': '' }, sub)),
          yes.length > 0 && avatars(yes, 28, 3), !mine && !off && !over && me && (o.find ? !picked && h('span.cal-ask', '圈時間') : !a ? sign('ask', 18) : a.stale ? h('span.cal-ask.bad', '時間改了') : sign(a.s, 18)), mine && icon('chevron-right', 16));
      };
      const dayHead = (k, on) => { const al = cal.almanac(k), l = al.lunar, f = cal.feasts(k); return h('header.cal-dh', { key: 'dh', class: [(al.red || dow(k) === 0) && 'red', dow(k) === 6 && !al.red && 'sat'] }, h('b', String(+k.slice(8))), h('div', h('h2', (k === cal.today ? '今天 ' : '') + wday(k)), h('p', [al.name, cal.show.lunar && l && '農曆' + l.full].filter(Boolean).join('　') || md(k))), on && h('button.so-ib', { key: 'x', 'aria-label': '收起這一天', onclick: () => { cal.sel = null; v.redraw(); } }, icon('x')), f.length > 0 && h('ul', f.map((x) => h('li', { key: x.id }, icon(x.cake ? 'cake' : 'heart', 15), h('span', { 'data-no-hans': '' }, x.text))))); };
      const byDay = (list, a) => { const days = new Map(); for (const o of list) { const k = o.from < a ? a : o.from; (days.get(k) || days.set(k, []).get(k)).push(o); } let mon = a.slice(0, 7);
        return h('ol.cal-days', { key: 'days' }, [...days].sort(([p], [q]) => p.localeCompare(q)).flatMap(([k, os]) => { const head = k.slice(0, 7) !== mon; mon = k.slice(0, 7); return [head && h('li.cal-mon', { key: mon }, +mon.slice(5) + ' 月'), h('li', { key: k }, h('button.cal-date', { class: [(cal.almanac(k).red || dow(k) === 0) && 'red', dow(k) === 6 && 'sat'], 'aria-label': md(k) + ' ' + wday(k), onclick: () => { if (k.slice(0, 7) !== cal.month) turn(0, k.slice(0, 7)); cal.sel = k; v.redraw(); v.body.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }); } }, h('b', String(+k.slice(8))), h('small', '週' + '日一二三四五六'[dow(k)])), h('div', os.map((o) => line(o, k))))]; })); };
      const agenda = () => {
        const today = cal.today, a = cal.sel || (cal.month === today.slice(0, 7) ? today : null), out = [], finds = s.list('event', { state: 'find', where: (x) => !x.data.slots?.length || x.data.slots.some((t) => Date.parse(t) > s.now() - 7 * 864e5) });
        // 還在找時間的：一張紙條，候選的日子排成一排，我圈過的有紅圈
        const slip = (x) => {
          const got = x.marks.filter((m) => m.k === 'free'), mine = got.find((m) => m.p === app.me), me = cal.asked(x).some((p) => p.id === app.me), days = [...new Set((x.data.slots || []).filter((t) => Date.parse(t) > s.now()).map((t) => time.dayKey(t)))], on = new Set((mine?.v.y || []).map((t) => time.dayKey(t * 6e4)));
          return h('button.cal-slip', { key: x.id, class: hue(x), 'aria-label': (x.title || '活動') + '，還在找時間，' + got.length + ' 個人圈了' + (me && !mine ? '，你還沒圈' : ''), onclick: () => openEvent(cal, x.id) },
            h('span.x', h('b.so-clip', { 'data-no-hans': '' }, x.title || '活動'), h('small', got.length ? got.length + ' 個人圈了' : '還沒有人圈')),
            h('span.ds', days.slice(0, 5).map((k) => h('span', { key: k, class: [(cal.almanac(k).red || dow(k) === 0) && 'red', dow(k) === 6 && 'sat'] }, h('b', String(+k.slice(8)), on.has(k) && ring()), h('small', '日一二三四五六'[dow(k)]))), days.length > 5 && h('em', '+' + (days.length - 5))), icon('chevron-right', 16));
        }, todo = finds.filter((x) => !x.marks.some((m) => m.k === 'free' && m.p === app.me) && cal.asked(x).some((p) => p.id === app.me)), done = finds.filter((x) => !todo.includes(x));
        if (todo.length) out.push(h('section.cal-asks', { key: 'finds' }, h('h2', '圈出你有空的日子'), todo.map(slip)));
        const real = (o) => !(o.find && o.x.kind === 'event');
        if (a) { const os = cal.span(a, a).filter(real); out.push(h('section.cal-day', { key: 'day' }, dayHead(a, !!cal.sel), os.length ? h('div.cal-lines', os.map((o) => line(o, a))) : h('p.cal-none', '這天沒有安排'))); }
        if (done.length) out.push(h('section.cal-asks', { key: 'found' }, h('h2', '還在找時間'), done.map(slip)));
        // 取消了的：答應過的人和發起人還看得到，劃掉，免得以為自己記錯；沒理會的就不列了
        const gone = (o) => o.x.author === app.me || ['yes', 'maybe'].includes(answer(o.x, app.me, o)?.s);
        // 一直重複的只列最近一次，不然每天的打卡會把整張清單占滿
        const from = a ? plus(a, 1) : cal.month + '-01', last = plus(new Date(Date.UTC(+cal.month.slice(0, 4), +cal.month.slice(5), 1)).toISOString().slice(0, 10), -1), seen = new Set();
        const later = cal.span(from, a ? plus(from, 365) : last).filter((o) => { if (!real(o) || (o.x.state === 'canceled' && !(a && gone(o))) || (a && o.from <= a)) return false; if (o.x.data.repeat && (a || o.x.data.repeat === 'day')) { if (seen.has(o.x.id)) return false; seen.add(o.x.id); } return true; });
        const wait = a ? later.filter((o) => o.x.kind === 'event' && o.x.state === '' && !answer(o.x, app.me, o) && cal.asked(o.x).some((p) => p.id === app.me)).length : 0;
        if (later.length) out.push(h('section.cal-later', { key: 'later' }, h('h2', h('span', a ? (a === today ? '接下來' : '之後') : +cal.month.slice(5) + ' 月的安排'), wait > 0 && h('small', wait + ' 個等你回覆')), byDay(later.slice(0, a ? most : 80), from), a && later.length > most && btn('再看幾個', () => { most += 20; v.redraw(); }, { kind: 'text', block: true })));
        else if (!a) out.push(h('section.cal-later', { key: 'later' }, h('p.cal-none', +cal.month.slice(5) + ' 月還沒有安排')));
        if (!s.list('event').length && !cal.far.plans.length) out.push(h('div.cal-first', { key: 'first' }, h('h2', '這本月曆還是空白的'), h('p', app.room.direct ? '寫下第一件兩個人要一起做的事。' : '寫下第一件大家要一起做的事。'), btn('找大家都有空的時間', () => editEvent(cal, null, { find: true }), { kind: 'soft', icon: 'users' })));
        return h('div.cal-agenda', { key: 'agenda' }, out);
      };
      v.draw(() => h('div.cal-desk', paper(), agenda()));
      // 過了午夜，紅圈要移到新的一天
      let midnight = 0; const plan = () => { clearTimeout(midnight); midnight = setTimeout(() => { v.redraw(); plan(); }, Math.min(36e5, time.fromKey(plus(cal.today, 1)) - s.now() + 500)); }; plan();
      v.on(() => clearTimeout(midnight));
      cal.look();
    });
    const x = item && s.get(item); if (x?.kind === 'event') openEvent(cal, x.id); else if (item) app.toast('那個活動已經不在了');
  },
  brief(app) { const t = app.store.now(), all = app.store.list('event', { state: '' }).map((x) => next(x, t)).filter(Boolean).sort((a, b) => a.start - b.start)[0]; return all ? (all.all ? time.day(all.start) : time.at(all.start)) + ' ' + all.x.title : ''; }
};
