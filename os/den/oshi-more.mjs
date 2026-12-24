// 推角的四個分頁：紀念日、推角歷史、相冊、同好標籤。
import { h, icon, iconBtn, btn, row, list, section, empty, field, input, chips, switchRow, time, segmented } from '../social/kit.mjs';
import { den, home, people, person, cpName, colorOf, fanName, FANS, art, photo, plate, nothing, ghost, ship, strip } from './made.mjs';
import { daysOf, upcoming, leftSay, sayDay, toCalendar, offCalendar } from './oshi-days.mjs';
import { openOne } from './oshi.mjs';
import { mediaURL } from '../social/media.mjs';

// ---------- 紀念日 ----------
export function openDays(stage) {
  return stage.push((v) => {
    v.title('紀念日').right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'cake', label: '帶入角色生日', run: async () => (await import('./oshi-edit.mjs')).fillBirths(stage, people()) }, { icon: 'calendar-plus', label: '全部加入行事曆', run: () => putAll(upcoming()) }])));
    const putAll = async (l) => { const some = l.filter((d) => d.p.cal[d.id]?.d !== d.date); if (!some.length) { stage.toast('已經都在行事曆裡了'); return; } if (!(await stage.confirm({ title: '加入行事曆', text: some.length + ' 個日子會寫進你的行事曆，每年提醒。', ok: '加入' }))) return; try { stage.toast('已加入 ' + (await toCalendar(some)) + ' 個日子'); } catch (e) { stage.fail(e); } };
    v.draw(() => {
      const all = upcoming(); if (!all.length) return nothing({ art: ghost(['M24 34h72v62H24zM24 50h72M40 26v14M80 26v14', 'M60 88c-12-8-14-18-7-20 4-1 7 4 7 4s3-5 7-4c7 2 5 12-7 20z']), title: '還沒有紀念日', action: { label: '帶入角色生日', onclick: async () => (await import('./oshi-edit.mjs')).fillBirths(stage, people()) } });
      const top = all.filter((d) => d.left === all[0].left).slice(0, 3), rest = all.filter((d) => !top.includes(d)), months = new Map(); for (const d of rest) { const m = monthOf(d.at); if (!months.has(m)) months.set(m, []); months.get(m).push(d); }
      return [h('div.od-top', { key: 'top', style: { '--c': colorOf(top[0].p) } }, h('b.n', top[0].left === 0 ? '今天' : String(top[0].left)), top[0].left > 0 && h('span', '天後'), top.map((d) => h('button', { key: d.p.id + d.id, onclick: () => dayMenu(stage, d) }, h('i', plate(d.p, { flat: true })), h('span', h('b', { 'data-no-hans': '' }, cpName(d.p)), h('small', d.t + '・' + sayDay(d.date) + (d.years > 0 ? '・滿 ' + d.years + ' 年' : '')))))),
        [...months].map(([m, l]) => section(m, { key: m }, h('div.od-list', l.map((d) => h('button', { key: d.p.id + d.id, onclick: () => dayMenu(stage, d) }, h('time', String(d.at.getDate())), h('i', plate(d.p, { flat: true })), h('span', h('b', { 'data-no-hans': '' }, cpName(d.p)), h('small', d.t + (d.years > 0 ? '・滿 ' + d.years + ' 年' : ''))), h('em', leftSay(d.left)), d.p.cal[d.id] ? icon('calendar-check', 17) : null)))))];
    });
    v.on(den.on(() => v.redraw()));
  });
}
const monthOf = (d) => (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月';
export async function dayMenu(stage, d) {
  const inCal = d.p.cal[d.id]?.d === d.date, own = !['birth', 'since'].includes(d.id), k = await stage.choose({ title: cpName(d.p) + ' ' + d.t, items: [{ id: 'cal', icon: inCal ? 'calendar' : 'calendar-plus', title: inCal ? '從行事曆拿掉' : '加入行事曆' }, { id: 'edit', icon: 'pencil', title: '編輯' }, { id: 'who', icon: 'heart', title: '看這一位' }, own && { id: 'drop', icon: 'trash', title: '刪除', bad: true }] });
  try {
    if (k === 'cal') { if (inCal) { await offCalendar(d.p, d.id); stage.toast('已從行事曆拿掉'); } else { await toCalendar([d]); stage.toast('已加入行事曆'); } }
    if (k === 'edit') own ? addDay(stage, person(d.p.id), d.id) : (await import('./oshi-edit.mjs')).openEdit(stage, { id: d.p.id });
    if (k === 'who') openOne(stage, { id: d.p.id }); if (k === 'drop') { if (inCal) await offCalendar(d.p, d.id); const p = person(d.p.id); await den.put({ id: p.id, 'x.days': p.days.filter((x) => x.id !== d.id) }); }
  } catch (e) { stage.fail(e); }
}
/** 活動日、出道日、第一次見到他…自己加的日子 */
export async function addDay(stage, p, id) {
  const old = p.days.find((x) => x.id === id), d = { n: old?.n || '', d: old?.d || time.dayKey(), y: old?.y ?? true }; let bad = '';
  const s = stage.sheet({ title: old ? '編輯日子' : '新增日子', focus: !old, body: () => [field('名稱', input({ value: d.n, max: 20, raw: true, placeholder: '出道日、活動日', oninput: (t) => { d.n = t; bad = ''; } }), { error: bad }), field('日期', input({ type: 'date', value: d.d, onchange: (t) => { d.d = t; } })), h('div.so-list.flat', { key: 'y' }, switchRow({ title: '每年重複', on: d.y, onchange: (x) => { d.y = x; } }))],
    foot: btn('儲存', async () => { if (!d.n.trim()) { bad = '輸入名稱'; s.redraw(); return; } if (!d.d) { stage.toast('選一個日期'); return; } s.close('ok'); }, { kind: 'main', block: true }) });
  if ((await s.done) !== 'ok') return; const one = { id: old?.id || 'd' + Date.now().toString(36), n: d.n.trim(), d: d.d, y: d.y }, now = person(p.id);
  await den.put({ id: p.id, 'x.days': old ? now.days.map((x) => (x.id === old.id ? one : x)) : [...now.days, one].slice(-30) }); if (now.cal[one.id]) toCalendar(daysOf(person(p.id)).filter((x) => x.id === one.id)).catch(() => {});
}

// ---------- 推角歷史 ----------
const yearOf = (d) => +String(d).slice(0, 4) + ((+String(d).slice(5, 7) || 1) - 1) / 12;
/** 一位的起迄與轉折：入坑 → 淡了／畢業 */
function span(p) { const h0 = [...p.hist].sort((a, b) => (a.d < b.d ? -1 : 1)), from = [p.since, h0[0]?.d].filter(Boolean).sort()[0]; if (!from) return null; const out = ['fade', 'out', 'done'].includes(p.state) ? h0.filter((x) => ['fade', 'out', 'done'].includes(x.s)).at(-1)?.d || '' : ''; return { p, a: yearOf(from), b: out ? yearOf(out) : null, from, out }; }
export function openHistory(stage) {
  return stage.push((v) => {
    v.title('推角歷史').right(iconBtn('plus', '記一筆', () => note(stage)));
    v.draw(() => {
      const spans = people().filter((p) => p.state !== 'want').map(span).filter(Boolean).sort((a, b) => a.a - b.a); if (!spans.length) return nothing({ art: ghost(['M20 96V30M20 96h80', 'M20 78c18 0 16-22 34-22s14-20 46-26', 'M20 88c26 0 30-14 80-14']), title: '還沒有入坑日期', text: '填上入坑日就會畫出來', action: { label: '新增推角', onclick: async () => (await import('./oshi-edit.mjs')).openEdit(stage) } });
      const now = new Date().getFullYear() + (new Date().getMonth() + 1) / 12, y0 = Math.floor(Math.min(...spans.map((s) => s.a))), all = now - y0 || 1, at = (y) => (y - y0) / all * 100, step = all > 14 ? 4 : all > 7 ? 2 : 1, ticks = []; for (let y = y0; y === y0 || at(y) < 94; y += step) ticks.push(y);
      // 名字不能超出畫面：靠左開始的往右寫，靠右開始的往左寫，貼到邊就停
      const tag = (x) => (x > 56 ? { right: `max(0px, calc(${100 - x}% - 2.6em))`, maxWidth: `min(100%, calc(${x}% + 2.6em))` } : { left: x + '%', maxWidth: 100 - x + '%' });
      const ev = people().flatMap((p) => { const l = p.hist.map((x, i) => ({ p, i, ...x })); if (p.since && !l.some((x) => x.d.slice(0, 7) === p.since.slice(0, 7))) l.push({ p, d: p.since, s: 'join' }); return l; }).sort((a, b) => (a.d < b.d ? 1 : -1)), years = new Map(); for (const e of ev) { const y = e.d.slice(0, 4); if (!years.has(y)) years.set(y, []); years.get(y).push(e); }
      return [
        h('div.oh-river', { key: 'river' }, h('div.ax', ticks.map((y) => h('i', { key: y, style: { left: at(y) + '%' } }, h('span', step > 1 || all > 5 ? "'" + String(y).slice(2) : String(y))))), spans.map((s) => h('button', { key: s.p.id, onclick: () => openOne(stage, { id: s.p.id }), 'aria-label': cpName(s.p) + '，' + s.from.slice(0, 7) + ' 到 ' + (s.out ? s.out.slice(0, 7) : '現在') }, h('span', { class: [s.p.state === 'in' && 'in', s.b == null && 'on'], style: { '--c': colorOf(s.p), left: at(s.a) + '%', width: Math.max(2, at(s.b ?? now) - at(s.a)) + '%' } }), h('b', { 'data-no-hans': '', style: tag(at(s.a)) }, cpName(s.p))))),
        [...years].map(([y, l]) => h('section.oh-year', { key: y }, h('h2', y), h('ol', l.map((e, i) => h('li', { key: e.p.id + e.d + i }, h('button', { onclick: () => (e.i != null ? past(stage, e) : openOne(stage, { id: e.p.id })) }, h('i', plate(e.p, { flat: true })), h('span', h('b', { 'data-no-hans': '' }, cpName(e.p)), h('small', { 'data-no-hans': '' }, e.t || (e.s === 'join' ? '入坑' : e.s === 'in' ? '成為本命' : e.s === 'doing' ? '開始推' : fanName(e.s)))), h('time', +e.d.slice(5, 7) + ' 月')))))))
      ];
    });
    v.on(den.on(() => v.redraw()));
  });
}
async function past(stage, e) { const k = await stage.choose({ title: cpName(e.p), items: [{ id: 'who', icon: 'heart', title: '看這一位' }, { id: 'edit', icon: 'pencil', title: '編輯這一筆' }, { id: 'drop', icon: 'trash', title: '刪除這一筆', bad: true }] }), p = person(e.p.id); if (k === 'who') openOne(stage, { id: e.p.id }); if (k === 'edit') note(stage, e); if (k === 'drop') den.put({ id: p.id, 'x.hist': p.hist.filter((_, i) => i !== e.i) }); }
/** 補一筆以前的：哪一年推誰 */
async function note(stage, e) {
  const l = people(); if (!l.length) { stage.toast('先新增一位推角'); return; } const d = { id: e?.p.id || l[0].id, d: (e?.d || time.dayKey()).slice(0, 7), s: e?.s || 'doing', t: e?.t || '' };
  const s = stage.sheet({ title: e ? '編輯這一筆' : '記一筆', body: () => [h('div.so-fld', { key: 'who' }, h('label', '推角'), chips(l.slice(0, 40).map((p) => [p.id, cpName(p)]), d.id, (x) => { if (!e) { d.id = x; s.redraw(); } }, { line: true, label: '推角' })), field('年月', input({ type: 'month', value: d.d, onchange: (t) => { d.d = t; } })), h('div.so-fld', { key: 's' }, h('label', '那時候'), chips(FANS, d.s, (x) => { d.s = x; s.redraw(); }, { label: '狀態' })), field('一句話', input({ value: d.t, max: 60, raw: true, placeholder: '選填', oninput: (t) => { d.t = t; } }))], foot: btn('儲存', () => s.close('ok'), { kind: 'main', block: true }) });
  if ((await s.done) !== 'ok' || !d.d) return; const p = person(d.id), one = { d: d.d + '-01', s: d.s, ...(d.t.trim() ? { t: d.t.trim() } : {}) };
  await den.put({ id: p.id, 'x.hist': (e ? p.hist.map((x, i) => (i === e.i ? one : x)) : [...p.hist, one]).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-60) });
}

// ---------- 相冊 ----------
export async function addPics(stage, id) {
  const got = await art(stage, { multi: true, max: 12, side: 1280, bytes: 330000, fresh: true }); if (!got.length) return; const p = person(id);
  if (p.pics.length + got.length > 50) { stage.toast('一位最多放 50 張'); return; }
  await den.put({ id, 'x.pics': [...p.pics, ...got.map((i) => ({ i, d: time.dayKey() }))] }); if (got.length === 1) info(stage, id, p.pics.length); else stage.toast('放進 ' + got.length + ' 張');
}
/** 作者與出處：別人的二創一定要寫得出是誰畫的 */
async function info(stage, id, i) {
  const p = person(id), x = { ...p.pics[i] }; const s = stage.sheet({ title: '圖片資料', body: () => [segmented([['me', '自己的'], ['fan', '二創作品'], ['off', '官方圖']], x.k || 'me', (k) => { x.k = k; s.redraw(); }, { label: '種類', key: 'k', name: 'op-kind' }), h('div', { key: 'sp', style: { height: '16px' } }), x.k && x.k !== 'me' && field('作者', input({ value: x.by || '', max: 40, raw: true, placeholder: '誰的作品', oninput: (t) => { x.by = t; } })), x.k && x.k !== 'me' && field('出處', input({ value: x.src || '', max: 160, raw: true, placeholder: '網址或刊物', oninput: (t) => { x.src = t; } })), field('標題', input({ value: x.n || '', max: 40, raw: true, placeholder: '選填', oninput: (t) => { x.n = t; } })), field('日期', input({ type: 'date', value: x.d || '', onchange: (t) => { x.d = t; } }))], foot: btn('儲存', () => s.close('ok'), { kind: 'main', block: true }) });
  if ((await s.done) !== 'ok') return; const now = person(id); await den.put({ id, 'x.pics': now.pics.map((y) => (y.i === x.i ? { i: x.i, ...(x.k ? { k: x.k } : {}), ...(x.by?.trim() ? { by: x.by.trim() } : {}), ...(x.src?.trim() ? { src: x.src.trim() } : {}), ...(x.n?.trim() ? { n: x.n.trim() } : {}), ...(x.d ? { d: x.d } : {}) } : y)) });
}
const credit = (x) => [x.n, x.by && '作者 ' + x.by, x.src && '出處 ' + x.src].filter(Boolean).join('　');
export function seePic(stage, { p, i, mine }) {
  stage.viewer(p.pics.map((x) => ({ src: () => (mine ? den.imageURL(x.i) : mediaURL(x.i)), text: credit(x) })), i, { actions: mine ? [{ icon: 'pencil', label: '圖片資料', run: (_, n, l) => { l.close(); info(stage, p.id, n); } }, { icon: 'image', label: '設為主圖', run: async (_, n, l) => { l.close(); await den.put({ id: p.id, cover: p.pics[n].i }); stage.toast('已設為主圖'); } }, { icon: 'trash', label: '刪除', run: async (_, n, l) => { l.close(); const now = person(p.id), was = now.pics; await den.put({ id: p.id, 'x.pics': was.filter((y) => y.i !== p.pics[n].i) }); stage.toast('已刪除', { action: { label: '復原', run: () => den.put({ id: p.id, 'x.pics': was }) } }); } }] : [] });
}
export function openAlbum(stage) {
  return stage.push((v) => {
    const put = async () => { const l = people(), id = l.length > 1 ? await stage.choose({ title: '放進誰的相冊', items: l.map((p) => ({ id: p.id, title: cpName(p), lead: h('span.od-dot', plate(p, { flat: true })) })) }) : l[0]?.id; if (id) addPics(stage, id); };
    let who = '', kind = ''; v.title('推角相冊').right(iconBtn('image-plus', '放圖', put, { disabled: !people().length }));
    v.draw(() => {
      const l = people().filter((p) => p.pics.length); if (!l.length) return nothing({ art: ghost(['M26 30h52v64H26z', 'M40 24l50 8-9 62', 'M34 80l12-14 10 10 8-8 10 12', 'M62 46a5 5 0 1 0 .1 0']), title: '相冊還是空的', action: people().length ? { label: '放第一張', onclick: put } : null });
      const pics = l.filter((p) => !who || p.id === who).flatMap((p) => p.pics.map((x, i) => ({ p, x, i }))).filter((y) => !kind || (y.x.k || 'me') === kind).sort((a, b) => ((a.x.d || '') < (b.x.d || '') ? 1 : -1));
      const col = [[], []], hh = [0, 0]; pics.forEach((y, n) => { const r = [1.3, 1, 1.18, 1.42][n % 4], c = hh[0] <= hh[1] ? 0 : 1; col[c].push([y, r]); hh[c] += r + .1; });
      return [l.length > 1 ? strip([['', '全部'], ...l.map((p) => [p.id, cpName(p)])], who, (x) => { who = x; v.redraw(); }, { key: 'w', label: '推角' }) : null, segmented([['', '全部'], ['me', '自己的'], ['fan', '二創'], ['off', '官方']], kind, (x) => { kind = x; v.redraw(); }, { key: 'k', label: '種類', name: 'oa-k' }),
        pics.length ? h('div.oa-two', { key: 'g' }, col.map((c, n) => h('div', { key: n }, c.map(([y, r]) => h('button', { key: y.p.id + y.x.i, onclick: () => seePic(stage, { p: y.p, i: y.i, mine: true }), 'aria-label': y.x.n || cpName(y.p) }, h('span', { style: { aspectRatio: String(1 / r) } }, photo(y.x.i)), y.x.by && h('small', { 'data-no-hans': '' }, y.x.by)))))) : empty({ small: true, title: '這裡還沒有圖' })];
    });
    v.on(den.on(() => v.redraw()));
  });
}

// ---------- 同好標籤 ----------
const LIKES = [['同擔', ['同擔歡迎', '同擔 OK', '同擔拒否']], ['CP', ['CP 皆可', '只吃自己的 CP', '不逆 CP', '不聊 CP']], ['劇透', ['劇透 OK', '先問再劇透', '劇透 NG']], ['二創', ['歡迎二創', '同人請標註', '夢向 OK', '夢向 NG']], ['交流', ['可以閒聊', '只交換周邊', '慢回']]];
/** 存在推角坑單的說明欄：給誰看跟著那份坑單走 */
const SEE = { me: '僅自己', friends: '好友', picked: '指定好友', public: '公開' };
export function openLikes(stage) {
  return stage.push((v) => {
    let on = null, L = null; v.title('同好標籤'); home('oshi').then((l) => { L = l; on = (l.note || '').split('・').filter(Boolean); v.redraw(); }); v.on(den.on(() => on && v.redraw()));
    const save = async (next) => { if (next.join('・').length > 280) { stage.toast('標籤太多了'); return; } on = next; v.redraw(); await den.putList({ id: (await home('oshi')).id, note: next.join('・') || null }); };
    const flip = (g, t) => { const has = on.includes(t); save([...on.filter((x) => (g.length ? !g.includes(x) || (g !== LIKES[0][1] && g !== LIKES[2][1] && x !== t) : x !== t)), ...(has ? [] : [t])]); };   // 同擔、劇透只能選一個，其他可以一起
    v.draw(() => {
      if (!on) return null; const known = LIKES.flatMap((x) => x[1]), own = on.filter((t) => !known.includes(t));
      return [LIKES.map(([t, g]) => h('div.so-fld', { key: t }, h('label', t), h('div.so-chips', g.map((x) => h('button.so-chip', { key: x, 'aria-pressed': on.includes(x), onclick: () => flip(g, x) }, x))))),
        h('div.so-fld', { key: 'own' }, h('label', '自訂'), h('div.so-chips', own.map((x) => h('button.so-chip', { key: x, 'aria-pressed': true, 'aria-label': '拿掉 ' + x, onclick: () => flip([], x) }, h('span', { 'data-no-hans': '' }, x), icon('x', 14))), h('button.so-chip', { key: '+', onclick: async () => { const t = await stage.ask({ title: '自訂標籤', max: 16, placeholder: '輸入標籤', allowEmpty: false, ok: '加上', check: (x) => (/・/.test(x) ? '不能用「・」' : on.includes(x) ? '已經有了' : '') }); if (t) save([...on, t]); } }, icon('plus'), '新增'))),
        on.length ? list(row({ key: 'see', icon: 'eye', title: '誰看得到', value: SEE[den.list(L.id)?.see] || '僅自己', onclick: async () => (await import('./listset.mjs')).openSee(stage, { id: L.id }) }), row({ key: 'card', icon: 'id-card', title: '放到名片', onclick: () => toCard(stage, on) })) : null];
    });
  });
}
/** 加進一張自己的名片的「標籤」欄（最多 12 個，原本的留著） */
async function toCard(stage, on) {
  const { pickMine, myCards } = await import('../profile/swap.mjs'), { rpc, cache } = await import('../social/net.mjs'); try {
    const p = await pickMine(stage, { title: '放到哪一張', ok: '放上去' }); if (!p) return; const c = p.card, data = c.data || [], had = data.find((x) => x.k === 'tags')?.v || [], next = [...had, ...on.filter((t) => !had.some((x) => x.t === t)).map((t) => ({ t: [...t].slice(0, 12).join('') }))].slice(0, 12);
    if (next.length === had.length) { stage.toast(had.length >= 12 ? '這張名片的標籤滿了' : '名片上已經有了'); return; } await rpc('card_save', { p_id: c.id, p_card: { data: data.some((x) => x.k === 'tags') ? data.map((x) => (x.k === 'tags' ? { ...x, v: next } : x)) : [...data, { k: 'tags', v: next }] } }); cache('cards', 1500000).set(null); await myCards(); stage.toast('已放到名片');
  } catch (e) { stage.fail(e); }
}
export { ship };
