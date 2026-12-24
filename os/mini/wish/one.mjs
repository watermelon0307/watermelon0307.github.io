// 一個願望：左邊是那張短冊，右邊是誰想做、哪一天、在哪裡。想做就蓋章；說好了就定日子；做到了就寫進集章帖。
import { h, icon, btn, iconBtn, textBtn, field, input, area, chips, switchRow, list, empty, name, copy, time } from '../../social/kit.mjs';
import { MiniStore, marks, myMark } from '../store.mjs';
import { CATS, TAGS, catOf, tagText, mark, setType, tall, chop, agreed, dice, longDay } from './art.mjs';
import { frozen } from '../album/shot.mjs';
import { finish, donePage } from './book.mjs';
import { keep } from '../merge.mjs';

export { frozen };
/** 現在還在這裡、想做這件事的人 */
export const wants = (app, x) => { const who = new Set(marks(x, 'want').map((m) => m.p)); return app.room.people.filter((p) => who.has(p.id)); };
export const everyone = (app, x) => app.room.people.length > 1 && wants(app, x).length >= app.room.people.length;
const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const site = (t) => { const u = String(t || '').trim(); if (!u) return ''; try { const x = new URL(/^https?:\/\//i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') ? x.href.slice(0, 900) : null; } catch { return null; } };
const maps = (place) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
const out = (u) => { if (/^https?:\/\//i.test(u)) window.open(u, '_blank', 'noopener'); };
const BIG = [[33, 1, 9], [27, 2, 11], [21, 3, 14], [17, 4, 17]];

export function openWish(app, id) {
  const s = app.store, days = new MiniStore(app.room.id, 'calendar'); let stamped = false;
  return app.page((v) => {
    v.el.classList.add('wish-view', 'wish-one'); v.title('願望');
    // 日子定好之後，在共同日程那邊改了，這裡跟著改；那邊刪了，這裡就不再連過去
    const event = () => days.get(s.get(id)?.data.event), check = async () => {
      const x = s.get(id), e = x?.data.event; if (!e || x.state === 'done') return; try { await days.refresh([e]); } catch { return; } const d = days.get(e)?.data; v.redraw(); if (!d || frozen(app)) return;
      const day = d.allDay ? String(d.start).slice(0, 10) : time.dayKey(d.start), t = d.allDay ? '' : time.clock(d.start); if (day !== x.data.day || t !== (x.data.time || '')) s.save(id, { due: time.fromInput(day + 'T' + (t || '00:00')), data: { day, time: t || null } }).catch(() => {});
    }; check();
    const want = async (on) => { const x = s.get(id); stamped = on; try { await s.mark(id, 'want', on); if (on && everyone(app, s.get(id)) && !everyone(app, x)) app.toast('說好了'); } catch (e) { stamped = false; app.stage.fail(e); } };
    const menu = (x) => [!frozen(app) && { icon: 'pencil', label: '改內容', run: () => edit(app, x) }, !frozen(app) && myMark(x, 'want') && x.state !== 'done' && { icon: 'x', label: '先不想了', sub: '拿掉自己的章，短冊還在', run: () => want(false) }, !frozen(app) && x.data.day && x.state !== 'done' && { icon: 'calendar', label: '不定日子了', run: () => clearDay(app, days, x) }, { icon: 'send', label: '發到聊天', run: () => app.share(x).catch((e) => app.stage.fail(e)) },
      !frozen(app) && x.state === 'done' && { icon: 'undo', label: '其實還沒做到', sub: '放回牆上，照片和寫的話都留著', run: () => s.save(id, { state: '' }).catch((e) => app.stage.fail(e)) }, !frozen(app) && (x.author === app.me || app.lead) && { icon: 'trash', label: '刪掉', bad: true, run: () => { v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }), (e) => app.stage.fail(e)); } }];
    v.draw(() => {
      const x = s.get(id); if (!x) { v.right(); v.foot(); return empty({ icon: 'star', title: '這個願望拿下來了', text: '刪的人 30 天內可以復原。', action: { label: '看其他的', kind: 'ghost', onclick: () => v.close() } }); }
      v.right(iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, menu(x)))); v.el.classList.toggle('is-done', x.state === 'done'); if (x.state === 'done') return donePage(app, v, x);
      const mine = !!myMark(x, 'want'), all = everyone(app, x), type = setType(x.title, BIG), c = catOf(x.data.cat), yes = wants(app, x), at = new Map(marks(x, 'want').map((m) => [m.p, m.at])), others = app.room.people.length > 12, link = host(x.data.url), e = event();
      if (frozen(app)) v.foot(); else v.foot(!mine ? [btn('做到了', () => finish(app, x), { class: 'fit' }), btn('我也想', () => want(true), { kind: 'main', icon: 'stamp' })] : !x.data.day ? [btn('做到了', () => finish(app, x), { class: 'fit' }), btn('定一天', () => setDay(app, days, x), { kind: 'main', icon: 'calendar' })] : [btn('改日子', () => setDay(app, days, x), { class: 'fit' }), btn('做到了', () => finish(app, x), { kind: 'main', icon: 'stamp' })]);
      const fact = (label, ...kids) => h('div.f', { key: label }, h('dt', label), h('dd', kids));
      return h('div.wish-sheet', { key: 'one' },
        h('div.wish-hang', { key: 'hang', class: c.tone, style: { '--turn': (dice(id, 5) - .5) * 1.2 + 'deg' } }, h('i.st'), h('div.wish-paper', { style: { minHeight: Math.min(430, Math.max(300, 150 + type.long * type.size * 1.14)) + 'px' } }, h('i.hole'), mark(c.id), tall(type), h('span.sg', all ? agreed({ size: 32, fresh: stamped }) : yes.slice(0, 3).map((p) => chop(app.room.nameOf(p.id), { size: 32, turn: dice(id + p.id) * 24 - 12, fresh: stamped && p.id === app.me })), !all && yes.length > 3 ? h('small', '＋' + (yes.length - 3)) : null))),
        h('dl.wish-facts', { key: 'facts' },
          fact('想做的人', (others ? yes : app.room.people).map((p) => h('p.who', { key: p.id }, chop(app.room.nameOf(p.id), { size: 26, off: !at.has(p.id), turn: dice(id + p.id) * 24 - 12 }), h('span', name(who(app, p.id))), at.has(p.id) ? null : h('small', p.id === app.me ? '還沒蓋章' : '還沒'))), others ? h('p.who', h('small', '還差 ' + (app.room.people.length - yes.length) + ' 個人')) : null),
          x.data.day ? fact('哪一天', h('p', longDay(x.data.day, x.data.time)), e ? textBtn('看共同日程', () => app.open('calendar', e.id)) : null) : null,
          x.data.place ? fact('在哪裡', h('button.tx', { onclick: (ev) => app.stage.menu(ev.currentTarget, [{ icon: 'map-pin', label: '用地圖打開', run: () => out(maps(x.data.place)) }, { icon: 'copy', label: '複製', run: () => copy(x.data.place).then((ok) => ok && app.toast('複製好了')) }]), 'data-no-hans': '' }, x.data.place, icon('map-pin', 14))) : null,
          link ? fact('連結', h('button.tx', { onclick: () => out(x.data.url) }, link, icon('external-link', 14))) : null,
          x.body ? fact('備註', h('p.bd', { 'data-no-hans': '' }, x.body)) : null,
          tagText(x).length ? fact('適合', h('p', tagText(x).join('、'))) : null,
          !frozen(app) && (!x.body || !x.data.place) ? h('div.f', { key: 'more' }, textBtn(x.body ? '加上地點' : x.data.place ? '加一句備註' : '加上地點和備註', () => edit(app, x))) : null,
          h('p.by', name(who(app, x.author)), '掛上去的，', time.date(x.made))));
    });
  });
}

/** 新的日子：這個星期六、下個星期六最常用，先擺出來 */
export function setDay(app, days, x) {
  const s = app.store, now = s.now(), plus = (n) => { const d = new Date(now); return time.dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); }, sat = (6 - new Date(now).getDay() + 7) % 7 || 7, f = { day: x.data.day || plus(sat), time: x.data.time || '', cal: true }, had = !!x.data.event;
  const quick = [[plus(0), '今天'], [plus(1), '明天'], [plus(sat), sat === 1 ? '後面這個星期六' : '這個星期六'], [plus(sat + 7), '下個星期六']].filter(([k], i, l) => l.findIndex((o) => o[0] === k) === i);
  const l = app.stage.sheet({ title: '定一天', body: () => [
    chips(quick, f.day, (k) => { f.day = k || f.day; l.redraw(); }, { label: '常用的日子' }), h('div', { style: { height: '18px' } }), h('div.wish-when', field('日期', input({ type: 'date', value: f.day, label: '日期', key: 'day', onchange: (t) => { if (t) { f.day = t; l.redraw(); } } })), field('時間', input({ type: 'time', value: f.time, label: '時間，可以不填', key: 'time', onchange: (t) => { f.time = t; l.redraw(); } }))),
    h('p.so-note', { key: 'said', style: { margin: '10px 4px 18px' } }, longDay(f.day, f.time) || '選一天', f.time ? '' : '，還沒說幾點'), list(switchRow({ key: 'cal', title: had ? '共同日程上的也一起改' : '放進共同日程', sub: '大家可以回覆能不能到', on: f.cal, onchange: (on) => { f.cal = on; l.redraw(); } }))],
  foot: () => btn('就這天', app.run(async () => {
    const due = time.fromInput(f.day + 'T' + (f.time || '00:00')); if (!due) return void app.toast('先選一天'); let event = x.data.event || null, note = '';
    if (f.cal) { const data = { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, allDay: f.time ? null : true, start: f.time ? new Date(due).toISOString() : f.day, end: f.time ? new Date(due).toISOString() : null, place: x.data.place || null, from: 'wish', item: x.id };
      if (event) { await days.refresh([event]); if (!days.get(event)) event = null; } if (event) { try { await days.save(event, { due, data }, { force: true }); } catch (e) { if (e?.code !== 'LINK_FORBIDDEN') throw e; note = '。共同日程上那一筆是別人發起的，請他改'; } } else { const p = days.add('event', { title: x.title, due, data }); event = (await p).id; days.mark(event, 'join', { s: 'yes' }).catch(() => {}); } }
    await s.save(x.id, { due, data: { day: f.day, time: f.time || null, event } }, { force: true }); l.close(); app.toast('定好了，' + longDay(f.day, f.time) + note);
  }), { kind: 'main', block: true }) });
}
async function clearDay(app, days, x) {
  const e = x.data.event; try {
    if (e) { await days.refresh([e]).catch(() => {}); if (days.get(e) && await app.stage.confirm({ title: '共同日程上的也拿掉？', text: '活動還沒開始，大家的回覆會一起不見。', ok: '一起拿掉', cancel: '留著' })) await days.drop(e); }
    await app.store.save(x.id, { due: null, data: { day: null, time: null, event: null } });
  } catch (err) { app.stage.fail(err); }
}

export function edit(app, x) {
  const f = { title: x.title, body: x.body, cat: x.data.cat || 'other', tags: TAGS.map(([k]) => k).filter((k) => x.data.tags?.includes?.(k)), place: x.data.place || '', url: x.data.url || '' };
  const l = app.stage.sheet({ title: '改內容', body: () => [
    field('想做什麼', input({ value: f.title, max: 60, label: '想做什麼', oninput: (t) => { f.title = t; } })), h('div.so-fld', h('div.lb', '分類'), h('div.wish-cats', { role: 'radiogroup', 'aria-label': '分類' }, CATS.map((c) => h('button', { key: c.id, class: [c.tone, f.cat === c.id && 'on'], role: 'radio', 'aria-checked': f.cat === c.id, onclick: () => { f.cat = c.id; l.redraw(); } }, mark(c.id), h('span', c.label))))),
    field('在哪裡', input({ value: f.place, max: 80, placeholder: '店名、地址都可以', label: '在哪裡', oninput: (t) => { f.place = t; } })), field('連結', input({ value: f.url, max: 900, mode: 'url', placeholder: '看到的介紹、訂位的網頁', label: '連結', oninput: (t) => { f.url = t; } })), field('備註', area({ value: f.body, max: 500, rows: 2, placeholder: '誰推薦的、要先準備什麼', label: '備註', oninput: (t) => { f.body = t; } })),
    h('div.so-fld', h('div.lb', '適合'), chips(TAGS, f.tags, (t) => { f.tags = t; l.redraw(); }, { multi: true, label: '適合什麼時候' }))],
  foot: () => btn('存起來', app.run(async () => { const t = f.title.replace(/\s+/g, ' ').trim(), url = site(f.url); if (!t) return void app.toast('寫一下想做什麼'); if (url === null) return void app.toast('連結看起來不完整，再貼一次'); if (await keep(app, x, { title: t, body: f.body.trim(), data: { cat: f.cat, tags: f.tags.length ? f.tags : null, place: f.place.trim() || null, url: url || null } })) l.close(); }), { kind: 'main', block: true }) });
}
