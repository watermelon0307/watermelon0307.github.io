// 旅行手帳的最後兩折：照片（一天一組的沖印照片）和打包清單。
// 照片用共同相冊那一套排隊上傳（album-photos.mjs）：定位資訊不會跟著上去；拍攝那天剛好在旅程裡就自動歸到那天。
import { h, icon, btn, iconBtn, chips, field, input, avatars, time } from '../social/kit.mjs';
import { save } from '../social/media.mjs';
import { marks, myMark } from './store.mjs';
import { photo, pickPhotos } from './album-photos.mjs';
import { pickPeople } from './parts.mjs';

// ---------- 照片 ----------
const order = (a, b) => (a.data.at || a.made) - (b.data.at || b.made);
export function photoPage(t) {
  const { s } = t, all = s.list('photo', { parent: t.id, sort: order }), days = new Map(), inside = new Set(t.days);
  for (const x of all) { const k = inside.has(x.data.day) ? x.data.day : ''; if (!days.has(k)) days.set(k, []); days.get(k).push(x); }
  const keys = [...days.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a < b ? -1 : 1));
  const print = (x, list) => { const img = h('img', { alt: x.body || '' }); t.eye.put(img, x.data.blob); return h('button.tv-print', { key: x.id, onclick: () => viewPhoto(t, x.id, list), 'aria-label': '看照片' + (x.body ? '：' + x.body : '') }, h('span', { style: { aspectRatio: (x.data.w || 4) + ' / ' + (x.data.h || 3) } }, img), x.body && h('small', { 'data-no-hans': '' }, x.body)); };
  // 兩欄：每張放進目前比較短的那一欄
  const cols = (list) => { const c = [[], []], tall = [0, 0]; for (const x of list) { const i = tall[1] < tall[0] ? 1 : 0; c[i].push(x); tall[i] += (x.data.h || 3) / (x.data.w || 4) + (x.body ? .2 : .06); } return h('div.tv-cols', c.map((k, i) => h('div', { key: i }, k.map((x) => print(x, all))))); };
  return h('div.tv-photos', { key: 'photos' }, h('header.tv-ph', h('h2', '照片'), all.length ? h('small', all.length + ' 張') : null),
    all.length ? keys.map((k) => h('section', { key: 'd' + k }, h('h3', k ? t.label(k) : keys.length > 1 ? '其他' : '', k && t.trip.data.days?.[k] ? h('small', { 'data-no-hans': '' }, t.trip.data.days[k]) : null), cols(days.get(k))))
      : h('div', { key: 'zero' }, h('div.tv-corner', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), h('p.tv-empty', '還沒有照片')));
}
export async function addPhotos(t) {
  const { app, s } = t, got = await pickPhotos(app, { title: '放照片', max: 12, ok: '放進手帳' }); if (!got?.length) return;
  const days = new Set(t.days), had = new Set(s.list('photo', { parent: t.id }).map((x) => x.data.blob)), list = got.filter((p) => !had.has(p.id));
  if (!list.length) { app.toast('這幾張已經在手帳裡'); return; }
  const now = days.has(t.at) ? t.at : null;
  await s.many(list.map((p) => { const k = p.at ? time.dayKey(p.at) : ''; return { kind: 'photo', patch: { parent: t.id, body: (p.text || '').slice(0, 200), data: { blob: p.id, w: p.w, h: p.h, at: p.at || Date.now(), day: days.has(k) ? k : now } } }; }));
  app.toast('放進 ' + list.length + ' 張');
}
export function viewPhoto(t, id, list) {
  const { app, s } = t, all = (list || s.list('photo', { parent: t.id, sort: order })).filter((x) => s.get(x.id)), i = Math.max(0, all.findIndex((x) => x.id === id)); if (!all.length) return;
  const own = (x) => app.lead || x.author === app.me, now = (n) => s.get(all[n].id);
  const menu = async (_, n, l) => {
    const x = now(n); l.close(); if (!x) return;   // 面板在看圖的底下，先收起來
    const r = await app.stage.choose({ title: '照片', items: [own(x) && { id: 'text', icon: 'pencil', title: x.body ? '改說明' : '寫說明' }, own(x) && t.days.length > 0 && { id: 'day', icon: 'calendar', title: '哪一天', sub: x.data.day ? t.label(x.data.day) : '' }, { id: 'cover', icon: 'book-open', title: '當封面' }, own(x) && { id: 'drop', icon: 'trash', title: '從手帳拿掉', bad: true }].filter(Boolean) });
    if (r === 'text') { const v = await app.stage.ask({ title: '說明', value: x.body, placeholder: '輸入說明', max: 200, multi: true }); if (v !== null) { s.save(x.id, { body: v }).catch(t.fail); viewPhoto(t, x.id); } }
    else if (r === 'day') { const d = await app.stage.choose({ title: '哪一天', value: x.data.day || 'none', items: [...t.days.map((k) => ({ id: k, icon: 'calendar', title: t.label(k), sub: t.trip.data.days?.[k] || '' })), { id: 'none', icon: 'images', title: '其他' }] }); if (d) s.save(x.id, { data: { day: d === 'none' ? null : d } }).catch(t.fail); }
    else if (r === 'cover') { s.save(t.id, { data: { cover: x.data.blob } }, { force: true }).then(() => app.toast('換好封面了'), t.fail); }
    else if (r === 'drop') { s.drop(x.id).then(() => app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(t.fail) } }), t.fail); }
  };
  app.stage.viewer(all.map((x) => ({ src: () => photo(x.data.blob), text: x.body })), i, { actions: [{ icon: 'download', label: '存到手機', run: app.run(async (m) => save(await (await fetch(await m.src())).blob(), (t.trip?.title || '旅行') + '.jpg', 'image/jpeg')) }, !t.lock && { icon: 'more', label: '更多', run: menu }].filter(Boolean) });
}

// ---------- 打包 ----------
const IDEAS = ['護照', '簽證', '機票', '現金', '信用卡', '充電器', '行動電源', '轉接頭', '網卡', '藥', '雨傘', '牙刷', '保養品', '睡衣', '外套', '相機'];
export function packPage(t) {
  const { app, s } = t, all = s.list('pack', { parent: t.id }), solo = t.crew.length < 2, ready = (x) => (x.duty ? marks(x, 'done').some((m) => m.p === x.duty) : myMark(x, 'done') != null);
  const each = all.filter((x) => !x.duty), split = all.filter((x) => x.duty).sort((a, b) => (b.duty === app.me) - (a.duty === app.me)), left = all.filter((x) => (!x.duty || x.duty === app.me) && !ready(x)).length;
  const line = (x) => { const on = ready(x), may = !t.lock && (!x.duty || x.duty === app.me), had = x.duty ? [x.duty] : marks(x, 'done').map((m) => m.p).filter((p) => p !== app.me);
    return h('div.tv-thing', { key: x.id, class: on && 'done' }, h('button.tick', { role: 'checkbox', 'aria-checked': on, 'aria-label': x.title, disabled: !may, onclick: () => s.mark(x.id, 'done', on ? null : true).catch(t.fail) }, h('span.so-check', icon('check'))),
      h('button.x', { 'data-no-hans': '', disabled: t.lock, onclick: () => thing(t, x) }, x.title), had.length > 0 && !solo && avatars(had.map((id) => app.room.person(id)), 24, 3)); };
  return h('div.tv-pack', { key: 'pack' }, h('header.tv-ph', h('h2', '打包'), all.length ? h('small', left ? '還有 ' + left + ' 樣' : '都準備好了') : null),
    all.length ? [each.length ? h('section', { key: 'e' }, split.length ? h('h3', '各自帶') : null, each.map(line)) : null, split.length ? h('section', { key: 's' }, h('h3', '分工'), split.map(line)) : null] : h('p.tv-empty', { key: 'z', style: { paddingTop: '52px' } }, '還沒列要帶什麼'));
}
/** 一口氣加好幾樣：打字、或點常用的 */
export async function addThings(t) {
  const { app, s } = t, had = () => new Set(s.list('pack', { parent: t.id }).map((x) => x.title)); let who = [], text = '';
  const put = (names) => { const have = had(), list = [...new Set(names.map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean))].filter((x) => !have.has(x)); if (!list.length) return; let pos = s.after(s.list('pack', { parent: t.id })); s.many(list.map((title) => ({ kind: 'pack', patch: { parent: t.id, title, duty: who[0] || null, pos: (pos += 1024) } }))).catch(t.fail); };
  const add = () => { put(text.split(/[、,，;；\n]/)); text = ''; l.redraw.now(); const box = l.body.querySelector('input'); if (box) { box.value = ''; box.focus(); } };
  const l = app.stage.sheet({ title: '加物品', focus: true, body: () => {
    const have = had(), rest = IDEAS.filter((x) => !have.has(x));
    return [h('div.mi-quick', { key: 'q' }, h('input', { value: text, placeholder: '輸入物品', 'aria-label': '物品', maxlength: 200, enterkeyhint: 'done', autocomplete: 'off', oninput: (e) => { text = e.currentTarget.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } }), iconBtn('plus', '加入', add)),
      t.crew.length > 1 && h('div.so-fld', { key: 'who', style: { marginTop: '18px' } }, h('div.lb', '誰帶', !who.length && h('i', '各自帶')), pickPeople(app.room, who, (v) => { who = v; l.redraw(); }, { one: true })),
      rest.length > 0 && h('div.tv-sugs', { key: 'ideas' }, chips(rest.map((x) => [x, x, 'plus']), null, (x) => { put([x]); l.redraw(); }, { label: '常用' }))];
  }, foot: [btn('好了', () => { if (text.trim()) add(); l.close(); }, { kind: 'main', block: true })] });
  await l.done;
}
function thing(t, x) {
  const { app, s } = t; let title = x.title, who = x.duty ? [x.duty] : [];
  const l = app.stage.sheet({ title: '物品', body: () => [field('名稱', input({ value: title, max: 40, oninput: (v) => { title = v; } })), t.crew.length > 1 && h('div.so-fld', { key: 'who' }, h('div.lb', '誰帶', !who.length && h('i', '各自帶')), pickPeople(app.room, who, (v) => { who = v; l.redraw(); }, { one: true }))],
    foot: [btn(null, () => { l.close(); s.drop(x.id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(t.fail) } }), t.fail); }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn('儲存', app.run(async () => { const n = title.replace(/\s+/g, ' ').trim(); if (n) await s.save(x.id, { title: n, duty: who[0] || null }); l.close(); }), { kind: 'main' })] });
}
