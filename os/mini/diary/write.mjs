// 寫一頁日記。畫面就是那張紙：直接寫在上面，照片用紙膠帶貼，貼紙可以拖著走。
import { h, icon, iconBtn, btn, pic, time } from '../../social/kit.mjs';
import { prefs, cache } from '../../social/net.mjs';
import { pickPhotos } from '../../social/media.mjs';
import { marks } from '../store.mjs';
import { draft, sendShots, shotSrc, called, say, wide } from '../keep.mjs';
import { Diary, swap, dayOf } from './data.mjs';
import { W, form, paper, prints } from './page.mjs';
import { FACES, SKY, STICKERS, sticker, faceOf } from './look.mjs';

const MAX = 12000, nameOf = (b, day, entry) => 'diary:' + (entry ? entry.id : b.id + (swap(b) ? ':' + day : ''));
/** 這一本（那一天）有沒有寫到一半的 */
export const hasDraft = (b, day = time.dayKey()) => prefs.peek('draft:' + nameOf(b, day)) != null;

export function openWrite(app, b, { entry = null, day = null, done } = {}) {
  const d = new Diary(app), today = d.today(), both = swap(b), e = entry?.data || {}, faceMem = cache('diary.face');
  return app.push((v) => {
    const start = { body: entry?.body || '', sky: e.sky || '', face: faceOf(e.face || faceMem.get()), shots: (e.photos || []).map((p) => ({ ...p })), stick: (e.stick || []).map((x) => ({ ...x })), day: entry ? dayOf(entry) : day || today };
    let f = { ...start }, dirty = false, sent = false, D = draft(nameOf(b, f.day, entry)); v.on(() => D.stop());
    const keep = () => { dirty = true; D.save(f); }, set = (patch) => { Object.assign(f, patch); keep(); v.redraw(); };
    v.el.classList.add('dia', 'dia-write'); v.title(entry ? '改這一頁' : f.day === today ? '寫今天的' : '補寫一頁', { sub: b.title });
    const load = () => D.load().then((old) => { if (!old || !v.alive || dirty) return; const { left, at, ...rest } = old; void at; f = { ...f, ...rest, shots: rest.shots?.length ? rest.shots : f.shots }; v.redraw(); if (left) app.toast('有 ' + left + ' 張照片留在另一台裝置，要重新貼'); }); load();

    // ---------- 天氣、字、照片、貼紙 ----------
    const pickSky = (ev) => app.stage.menu(ev.currentTarget, SKY.map(([k, label, ic]) => ({ icon: ic, label, on: f.sky === k, run: () => set({ sky: f.sky === k ? '' : k }) })));
    const pickFace = () => { const l = app.stage.sheet({ title: '用哪一種字', body: () => h('div.dia.dia-faces', FACES.map(([k, label]) => h('button', { key: k, class: 'f-' + k, 'aria-pressed': f.face === k, onclick: () => { faceMem.set(k); set({ face: k }); l.close(); } }, h('b', '今天也有好好吃飯'), h('small', label)))) }); };
    const addPhotos = app.run(async () => { const n = 6 - f.shots.length; if (n < 1) throw new Error('一頁最多貼六張。'); const got = await pickPhotos({ max: n, side: 1280 }); if (!got.length) return; set({ shots: [...f.shots, ...got.slice(0, n).map((p) => ({ ...p, t: Math.round((Math.random() * 5 - 2.5) * 10) / 10 }))] });
      requestAnimationFrame(() => { if (!v.alive) return; if (f.stick.some((s) => !s.p)) set({ stick: f.stick.map((s) => (s.p ? s : pin(s, s.y))) }); v.el.querySelector('.dia-prints')?.scrollIntoView({ block: 'center' }); }); });
    const onPhoto = (ev, i) => app.stage.menu(ev.currentTarget, [{ icon: 'rotate', label: '擺歪一點', run: () => set({ shots: f.shots.map((p, j) => (j === i ? { ...p, t: (p.t || 0) > 2 ? -3 : Math.round(((p.t || 0) + 1.5) * 10) / 10 } : p)) }) }, i > 0 && { icon: 'arrow-left', label: '往前移', run: () => { const n = [...f.shots]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; set({ shots: n }); } }, { icon: 'x', label: '拿掉', bad: true, run: () => { const shots = f.shots.filter((_, j) => j !== i); set({ shots, ...(shots.length ? {} : { stick: f.stick.map((s) => (s.p ? { ...s, y: high(s), p: 0 } : s)) }) }); } }]);
    const k = () => (v.el.querySelector('.dia-sheet')?.getBoundingClientRect().width || W) / W;
    // 貼在照片上的貼紙記「離照片那一塊多遠」，其他的記「離紙的上緣多遠」
    const ledge = () => { const a = v.el.querySelector('.dia-sheet'), c = v.el.querySelector('.dia-pics'); return a && c ? (c.getBoundingClientRect().top - a.getBoundingClientRect().top) / k() : null; };
    const high = (s) => Math.round(s.p ? s.y + (ledge() || 0) : s.y), pin = (s, y) => { const t = ledge(), on = t != null && y + 32 > t; return { ...s, y: Math.round(on ? y - t : y), p: on ? 1 : 0 }; };
    const pickSticker = () => {
      if (f.stick.length >= 12) { app.toast('一頁最多貼十二張貼紙。'); return; }
      const l = app.stage.sheet({ title: '貼哪一張', body: h('div.dia.dia-tray', STICKERS.map(([key, label]) => h('button', { key, 'aria-label': label, onclick: () => { l.close(); const box = v.el.querySelector('.dia-sheet').getBoundingClientRect(), port = v.body.getBoundingClientRect(), y = (port.top + port.height * .42 - box.top) / k(); set({ stick: [...f.stick, pin({ k: key, x: W - 96 - (f.stick.length % 3) * 30, r: Math.round(Math.random() * 24 - 12) }, Math.max(60, y))] }); } }, sticker(key, 60)))) });
    };
    const drag = (ev, i) => {
      if (ev.button) return; const el = ev.currentTarget, z = k(), s0 = f.stick[i], top0 = high(s0), base = top0 - s0.y, x0 = ev.clientX, y0 = ev.clientY, tall = el.closest('.dia-sheet').getBoundingClientRect().height / z; let to = null; try { el.setPointerCapture(ev.pointerId); } catch { /* 合成事件 */ }
      const move = (q) => { const dx = (q.clientX - x0) / z, dy = (q.clientY - y0) / z; if (!to && Math.hypot(dx, dy) < 5) return; to = { x: Math.round(Math.max(-14, Math.min(W - 50, s0.x + dx))), y: Math.round(Math.max(-10, Math.min(tall - 50, top0 + dy))) }; el.style.left = to.x + 'px'; el.style.top = to.y - base + 'px'; };
      const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); if (to) { el.__drag = performance.now(); set({ stick: f.stick.map((s, j) => (j === i ? pin({ ...s, x: to.x }, to.y) : s)) }); } };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    };
    const onSticker = (ev, i) => { if (performance.now() - (ev.currentTarget.__drag || 0) < 400) return; app.stage.menu(ev.currentTarget, [{ icon: 'rotate', label: '轉一下', run: () => set({ stick: f.stick.map((s, j) => (j === i ? { ...s, r: ((s.r || 0) + 15 + 180) % 360 - 180 } : s)) }) }, { icon: 'x', label: '撕掉', bad: true, run: () => set({ stick: f.stick.filter((_, j) => j !== i) }) }]); };
    const setDay = (t) => { if (!t || t === f.day) return; if (t > today) { app.toast('還沒到那一天。'); v.redraw(); return; } if (both && d.wrote(b, t)) { app.toast('那一天你寫過了。'); v.redraw(); return; } v.title(t === today ? '寫今天的' : '補寫一頁', { sub: b.title }); if (!both) { set({ day: t }); return; }
      D.clear(); D.stop(); D = draft(nameOf(b, t)); if (f.body.trim() || f.shots.length) { set({ day: t }); return; } f = { ...f, day: t }; dirty = false; v.redraw(); load(); };   // 還沒寫字就換日子：那一天有草稿就拿出來

    // ---------- 寫好了 ----------
    const ship = app.run(async () => {
      if (!f.body.trim() && !f.shots.length) throw new Error('至少寫一句，或貼一張照片。');
      const photos = await sendShots(app.room.id, f.shots); D.save(f);
      const data = { sky: f.sky || null, face: f.face, photos: photos.length ? photos : null, stick: f.stick.length ? f.stick.map((s) => ({ k: s.k, x: s.x, y: s.y, r: s.r || 0, ...(s.p ? { p: 1 } : {}) })) : null }, body = f.body.replace(/\s+$/, ''); let x;
      if (entry) x = await app.store.save(entry.id, { body, data: { ...data, ...(marks(app.store.get(entry.id), 'seen').length ? { edited: app.store.now() } : {}), ...(both ? {} : { day: f.day }) } });
      else x = await app.store.add('entry', { parent: b.id, body, ...(both ? { slot: f.day } : { pos: (d.sorted(b).at(-1)?.pos || 0) + 1 }), data: both ? data : { ...data, day: f.day } });
      sent = true; D.clear(); if (both && !entry) await app.store.sync().catch(() => {});   // 對方那一頁也打開了，去拿
      if (!v.alive) return; v.close(); done?.(x); if (entry) return;
      const others = d.onDay(b, f.day).filter((q) => q.author !== app.me && !q.sealed); app.toast(both ? (others.length ? say`${called(app, others[0].author)}的那一頁打開了` : '寫好了，先封起來') : d.crew(b).length < 2 ? '寫好了' : say`交給${called(app, d.turn(b).who)}了`);
    });
    v.on(() => { if (!sent && dirty) { app.stage.toastEl.classList.remove('on'); app.toast('草稿留著了'); } });
    const write = (ev) => { f.body = ev.currentTarget.value; ev.currentTarget.previousSibling.textContent = f.body + '\n'; const c = v.el.querySelector('.dia-count'); if (c) { c.textContent = f.body.length > MAX - 1500 ? f.body.length + ' / ' + MAX : ''; } keep(); };
    v.draw(() => {
      const dt = new Date(time.fromKey(f.day)), n = (t) => h('b', { class: 'f-' + f.face }, t), skyNow = SKY.find((x) => x[0] === f.sky), next = both || entry ? null : d.crew(b).length < 2 ? null : (() => { const c = b.data.order.filter((q) => d.crew(b).includes(q)), i = c.indexOf(app.me); return c[(i + 1) % c.length]; })();
      v.foot(h('div.dia-tools', { key: 'tools' }, iconBtn('type', '換一種字', pickFace), iconBtn('image-plus', '貼照片', addPhotos), iconBtn('sticker', '貼貼紙', pickSticker)), btn(next && next !== app.me ? say`交給${called(app, next)}` : '寫好了', ship, { kind: 'main' }));
      const layer = (on) => h('div.dia-stick.edit', { key: 'stick' }, f.stick.map((s, i) => (!!s.p && f.shots.length > 0) === !!on && h('button', { key: i + s.k, 'data-audit': 'off', style: { left: s.x + 'px', top: s.y + 'px', '--r': (s.r || 0) + 'deg' }, 'aria-label': '貼紙：' + (STICKERS.find((x) => x[0] === s.k)?.[1] || ''), onpointerdown: (ev) => drag(ev, i), onclick: (ev) => onSticker(ev, i) }, sticker(s.k))));
      const room = Math.min(app.stage.root.offsetWidth, wide() ? 560 : 9999) - 24;
      return h('div.dia-desk', { style: { '--k': Math.min(1.35, room / W) } }, h('div.dia-spread', paper(b.data.paper, { key: 'edit', class: ['edit', 'f-' + f.face], stick: layer(0) },
        form(f.day, f.face, '', null, { date: h('label.d', { key: 'date' }, n(dt.getMonth() + 1), '月', n(dt.getDate()), '日', h('i', time.weekday(dt)), !(entry && both) && h('input', { type: 'date', value: f.day, max: today, 'aria-label': '哪一天', onclick: (ev) => { try { ev.currentTarget.showPicker?.(); } catch { /* 自己會開 */ } }, onchange: (ev) => setDay(ev.currentTarget.value) })), sky: h('button.dia-sky', { onclick: pickSky, class: !skyNow && 'none' }, icon(skyNow?.[2] || 'cloud-sun'), skyNow?.[1] || '天氣') }),
        h('div.dia-in', { key: 'in', class: f.shots.length && 'snug' }, h('div.ghost', { 'aria-hidden': 'true' }, f.body + '\n'), h('textarea', { key: 'text', rows: 1, value: f.body, maxlength: MAX, placeholder: both ? '今天過得怎麼樣' : '寫給下一個打開的人', 'aria-label': '日記', spellcheck: 'false', 'data-no-hans': '', oninput: write })),
        prints(f.shots, (p, i) => h('button', { 'aria-label': '第 ' + (i + 1) + ' 張照片', onclick: (ev) => onPhoto(ev, i) }, pic(shotSrc(p), { key: 'x' + (p.id || p.data.length), ratio: (p.w || 4) / (p.h || 3) })), layer(1)), h('p.dia-count.so-num', { key: 'count', 'aria-live': 'polite' }))));
    });
    if (!entry && !f.body) setTimeout(() => { if (v.alive && !app.stage.layers.length) v.el.querySelector('textarea')?.focus({ preventScroll: true }); }, 380);
  });
}
