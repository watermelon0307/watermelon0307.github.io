// 寫一封信、裝進信封、封起來。封之前內容只在這台裝置（文字另外跟著帳號），封的時候才傳上去。
import { h, icon, btn, area, chips, time } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { putMedia, mediaURL, pickPhotos, record, voice } from '../../social/media.mjs';
import { draft, shotRow, dateBox, called, say, frozen, calm, wait } from '../keep.mjs';
import { envelope, motif, waxOf, PAPERS, WAXES, SEALS } from './art.mjs';

const YEAR = 365.25 * 864e5, sum = (s) => { let k = 5381; for (let i = 0; i < s.length; i++) k = ((k * 33) ^ s.charCodeAt(i)) >>> 0; return k + ':' + s.length; };
const addDays = (n) => time.dayKey(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + n)), addYears = (n) => { const d = new Date(); return time.dayKey(new Date(d.getFullYear() + n, d.getMonth(), Math.min(d.getDate(), new Date(d.getFullYear() + n, d.getMonth() + 1, 0).getDate()))); };
export const whomText = (app, to) => (to === 'us' ? (app.room.direct ? '我們兩個' : '大家') : to === 'me' ? '以後的自己' : called(app, to));

export function openWrite(app, g, done) {
  const D = draft('capsule:' + app.room.id); let f = { to: 'us', body: '', title: '', shots: [], voice: null, day: addDays(100), at: '20:00', wax: waxOf({ p: 'kraft', c: 'brick', s: 'moon' }) }, dirty = false, sealed = false; const keep = () => { dirty = true; D.save(f); };
  const view = app.push((v) => {
    const set = (p) => { Object.assign(f, p); keep(); v.redraw(); }; v.el.classList.add('cap', 'cap-write'); v.title('寫一封信');
    D.load().then((old) => { if (!old || !v.alive || dirty) return; const { left, at: when, ...rest } = old; void when; f = { ...f, ...rest, at: rest.time || f.at, wax: waxOf(rest.wax), shots: rest.shots || [], voice: rest.voice || null }; if (f.day <= time.dayKey()) f.day = addDays(100); if (f.to !== 'us' && f.to !== 'me' && !app.room.others.some((p) => p.id === f.to)) f.to = 'us'; v.redraw(); if (left) app.toast('有 ' + left + ' 個檔案留在另一台裝置，要重新放'); });
    v.on(() => { D.stop(); if (!sealed && dirty) app.toast('草稿留著了'); });
    const pickTo = (e) => { const L = [{ icon: 'users', label: whomText(app, 'us'), sub: app.room.direct ? '到了那天，兩個人都能打開' : '到了那天，每個人都能打開', on: f.to === 'us', run: () => set({ to: 'us' }) }, ...app.room.others.slice(0, 40).map((p) => ({ icon: 'user', label: app.room.nameOf(p.id), sub: '只有你們兩個看得到內容', on: f.to === p.id, run: () => set({ to: p.id }) })), { icon: 'hourglass', label: '以後的自己', sub: '只有你看得到內容', on: f.to === 'me', run: () => set({ to: 'me' }) }]; app.stage.menu(e.currentTarget, L); };
    const talk = app.run(async () => { const r = await record(app.stage, { max: 180, title: '錄一段話' }); if (r) set({ voice: r }); });
    const photos = app.run(async () => { const got = await pickPhotos({ max: 6, side: 1440 }); if (got.length) set({ shots: got.slice(0, 6) }); });
    const next = () => { if (!f.body.trim() && !f.shots.length && !f.voice) { app.toast('信還是空白的。'); v.el.querySelector('textarea')?.focus(); return; } openWrap(app, g, f, keep, async (id) => { sealed = true; D.clear(); if (view.alive) view.close(); await done?.(id); }); };
    v.draw(() => {
      v.foot(btn('裝進信封', next, { kind: 'main', block: true }));
      return h('div.cap-paper.write', { key: 'paper' }, h('button.cap-to', { key: 'to', onclick: pickTo, 'aria-label': '給' + whomText(app, f.to) + '，換一個人' }, h('small', '給'), h('b', { 'data-no-hans': '' }, whomText(app, f.to)), icon('chevron-down')),
        area({ key: 'body', value: f.body, max: 12000, rows: 9, tall: true, label: '信的內容', placeholder: f.to === 'me' ? '到那時候，你應該已經忘記今天了' : '寫給那一天的人', oninput: (t) => { f.body = t; keep(); } }),
        h('div.cap-with', { key: 'with' }, f.shots.length ? shotRow(app.stage, f.shots, (shots) => set({ shots }), { max: 6, url: mediaURL, label: '放照片' }) : null, f.voice ? h('div.cap-voice', { key: 'voice' }, voice(f.voice.data || (() => mediaURL(f.voice.id)), f.voice.secs, { wave: f.voice.wave, key: 'v' }), h('button.so-ib', { 'aria-label': '拿掉錄音', onclick: () => set({ voice: null }) }, icon('x'))) : null,
          !(f.shots.length && f.voice) && h('div.add', { key: 'add' }, !f.shots.length && btn('放照片', photos, { kind: 'text', icon: 'image', key: 'pic' }), !f.voice && btn('錄一段話', talk, { kind: 'text', icon: 'mic', key: 'mic' }))));
    });
    setTimeout(() => { if (v.alive && !f.body && !app.stage.layers.length) v.el.querySelector('textarea')?.focus({ preventScroll: true }); }, 380);
  }); return view;
}

/** 信封：寫封面、選日子、選封口 */
function openWrap(app, g, f, keep, done) {
  let days = []; const base = [[addDays(100), '100 天後'], [addYears(1), '明年今天'], [addYears(3), '三年後'], [addYears(10), '十年後']];
  return app.push((v) => {
    const set = (p) => { Object.assign(f, p); f.time = f.at; keep(); v.redraw(); }; v.el.classList.add('cap', 'cap-wrap'); v.title('裝進信封');
    // 兩個人的紀念日：在通訊錄記過的才有
    if (app.room.direct && !frozen(app)) rpc('days', { p_friend: app.room.others[0]?.id }).then((r) => { days = (r.days || []).filter((d) => d.day && !d.done).map((d) => { const y = d.yearly && time.yearly(d.day), key = y ? time.dayKey(y.next) : d.day; return [key, String(d.title || '紀念日').slice(0, 10)]; }).filter(([k]) => k > time.dayKey()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(0, 4); if (days.length && v.alive) v.redraw(); }, () => {});
    const born = app.room.info?.created_at && time.yearly(time.dayKey(Date.parse(app.room.info.created_at))), presets = () => [...base, ...(!app.room.direct && born?.days > 0 ? [[time.dayKey(born.next), '群組生日']] : []), ...days].filter(([k], i, l) => l.findIndex((x) => x[0] === k) === i);
    const opens = () => time.fromInput(f.day + 'T' + (f.at || '20:00')), left = () => time.dayGap(opens(), app.store.now());
    const ship = app.run(async () => {
      const t = opens(), now = app.store.now(); if (!t || t < now + 12e4) throw new Error('選一個還沒到的時間。'); if (t > now + 20 * YEAR - 2 * 864e5) throw new Error('最久可以放二十年。');
      const until = time.fullDate(t); if (!await app.stage.confirm({ title: '封起來？', text: until + ' ' + time.clock(t) + ' 以前，誰都打不開，你也不行。可以丟掉，但不能改。', ok: '封起來' })) return;
      for (const s of f.shots) if (!s.id) s.id = await putMedia(s.data, { name: 'letter.jpg', w: s.w, h: s.h });
      if (f.voice && !f.voice.id) f.voice.id = await putMedia(f.voice.data, { name: 'voice', secs: f.voice.secs });
      const letter = { title: f.title.replace(/\s+/g, ' ').trim() || '給' + whomText(app, f.to), body: f.body.replace(/\s+$/, ''), opens: t, data: { to: f.to === 'us' ? null : f.to, wax: f.wax, photos: f.shots.length ? f.shots.map((s) => ({ id: s.id, w: s.w, h: s.h })) : null, voice: f.voice ? { id: f.voice.id, secs: f.voice.secs, wave: (f.voice.wave || []).slice(0, 48).map((n) => Math.round(n * 100) / 100) } : null } };
      const mark = sum(JSON.stringify(letter)); if (f.mark !== mark) { f.mark = mark; f.id = uuid(); } keep();   // 斷線之後再按一次，還是同一封，不會埋成兩封
      await app.store.add('capsule', letter, f.id); if (v.alive) { await rite(app, f.wax); v.close(); } await done(f.id);
    });
    const swatch = (list, k, name, draw) => h('div.cap-pick', { key: k, class: 'k-' + k, role: 'radiogroup', 'aria-label': name }, list.map(([key, label]) => h('button', { key, role: 'radio', 'aria-checked': f.wax[k] === key, 'aria-label': label, class: k + '-' + key, onclick: () => set({ wax: { ...f.wax, [k]: key } }) }, draw(key))));
    v.draw(() => {
      const t = opens(), n = left(), far = t ? time.fullDate(t) + '　' + time.weekday(t) : '';
      v.foot(btn('封起來', ship, { kind: 'main', block: true }));
      return h('div.cap-form', h('div.cap-side', { key: 'side' },
        h('div.cap-front', { key: 'front', class: 'p-' + f.wax.p }, h('small.from', { 'data-no-hans': '' }, say`${app.room.nameOf(app.me)}寄`), h('span.stamp', { 'aria-hidden': 'true' }, motif(f.wax, app.room.nameOf(app.me)), h('b', String(Math.max(0, n)), h('i', '天'))), h('span.lines', h('textarea', { key: 'title', value: f.title, maxlength: 40, rows: 2, placeholder: '給' + whomText(app, f.to), 'aria-label': '信封上的字', 'data-no-hans': '', oninput: (e) => { f.title = e.currentTarget.value.replace(/\n/g, ''); f.time = f.at; keep(); } })), h('small.zip', { 'aria-hidden': 'true' }, [...f.day.replace(/-/g, '')].map((c, i) => h('i', { key: i, class: (i === 4 || i === 6) && 'gap' }, c)), h('span', '開')), h('small.to', { 'data-no-hans': '' }, '給' + whomText(app, f.to))),
        h('p.cap-tip', '信封上的字，聊天室裡的人都看得到。'), envelope(f.wax, { name: app.room.nameOf(app.me), class: 'back' })),
      h('div.cap-opts', { key: 'opts' }, h('h2', '哪一天打開', n > 0 && h('small', '還有 ' + n + ' 天')), chips(presets(), f.day, (day) => set({ day })), h('div.cap-when', dateBox(f.day, (day) => day && set({ day }), { label: '打開的日子', text: far, min: time.dayKey(), max: addYears(20) }), dateBox(f.at, (at) => at && set({ at }), { label: '幾點', type: 'time' })),
        h('h2', '封口'), h('div.cap-seal', { key: 'seal' }, envelope(f.wax, { name: app.room.nameOf(app.me) }), h('div', swatch(SEALS, 's', '圖案', (k) => h('span', SEALS.find((x) => x[0] === k)[1])), f.wax.s !== 'twine' && swatch(WAXES, 'c', '蠟的顏色', () => h('i')), swatch(PAPERS, 'p', '信封的紙', () => h('i')))),
        h('p.cap-tip', { key: 'warn' }, '封了就不能改。到那天之前，你也打不開。')));
    });
  });
}

/** 封起來的那一下：折三折、裝進去、蓋上、按蠟。不到一秒 */
async function rite(app, wax) {
  const slow = calm(), el = h('div.cap.cap-rite', { role: 'status', 'aria-label': '封好了' }, h('div', envelope(wax, { name: app.room.nameOf(app.me), letter: !slow, class: slow ? '' : 'rite' }))); app.stage.root.append(el);
  await wait(slow ? 500 : 1000); el.classList.add('out'); setTimeout(() => el.remove(), 260);
}
