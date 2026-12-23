// 共同週報：每週一份。各自勾要放的、寫一句話 → 都交稿了 → 排成一張小報。
//
// 資料（app.store）：
//   week 一週：id 由聊天室和週一的日期算出來（兩個人同時開也只會有一份）；slot＝週一 'YYYY-MM-DD'；title 報名；data { from, to }；state 'done'＝出刊
//   part 一份稿（parent＝week，每人一份）：沒出刊之前，別人只看得到「交了」，看不到內容（伺服器擋）
// 還沒交的草稿只留在這台裝置：cache 'weekly.<聊天室>'。沒有勾的東西不會送出去，也不會提到。
import { h, svg, css, btn, avatar, empty, section, list, row, field, area, icon, waiting, broken, time, name } from '../social/kit.mjs';
import { rpc, cache } from '../social/net.mjs';
import { save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { go } from '../social/go.mjs';
import { locked, lockBar } from './parts.mjs';
import { see } from './album-photos.mjs';
import { KINDS, W, dates, label, paper } from './weekly-paper.mjs';
await css(import.meta.url, './album.css');

const PHOTOS = 9;
export const monday = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return time.dayKey(d.getTime()); };
const plus = (key, n) => { const d = new Date(time.fromKey(key)); d.setDate(d.getDate() + n); return time.dayKey(d.getTime()); };
const short = (key) => { const [, m, d] = key.split('-'); return +m + '.' + +d; }, span = (key) => short(key) + ' – ' + short(plus(key, 6));
/** 同一個聊天室、同一週，誰算都是同一個編號 */
async function idOf(room, key) { const u = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('weekly|' + room + '|' + key))).slice(0, 16); u[6] = u[6] & 15 | 64; u[8] = u[8] & 63 | 128; const s = [...u].map((x) => x.toString(16).padStart(2, '0')).join(''); return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join('-'); }
const weekOf = (app, key) => app.store.list('week').find((w) => w.slot === key), partsOf = (app, w) => (w ? app.store.list('part', { parent: w.id }) : []), mine = (app, w) => partsOf(app, w).find((p) => p.author === app.me), done = (app) => app.store.list('week', { sort: (a, b) => (a.slot < b.slot ? 1 : -1) }).filter((w) => w.state === 'done');
const numberOf = (app, w) => done(app).filter((x) => x.slot <= w.slot).length || 1, names = (app) => Object.fromEntries(app.room.people.map((p) => [p.id, app.room.nameOf(p.id)]));
const issue = (app, w) => ({ week: w, parts: partsOf(app, w).filter((p) => !p.sealed).sort((a, b) => a.made - b.made), no: numberOf(app, w), names: names(app) });

const blank = () => h('div.wy-blank', { key: 'blank' }, svg('svg', { viewBox: '0 0 150 176', 'aria-hidden': 'true', 'data-so': '', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg('path', { d: 'M12 10h126v156H12ZM24 44h102M24 48h102M24 60h56v42H24ZM90 62h36M90 72h36M90 82h22M24 114h102M58 122v32M92 122v32M24 126h26M24 136h26M24 146h18M66 126h18M66 136h18M66 146h12M100 126h26M100 136h26M100 146h16' }), svg('path', { d: 'M46 28h58', 'stroke-width': 8 })));

function home(app) {
  app.page((v) => {
    v.title('共同週報', { sub: app.room.title }); v.right(app.more([!locked(app) && { icon: 'pencil', label: '報紙名稱', run: () => rename(app).catch((e) => app.stage.fail(e)) }])); const eye = see(v.body); v.on(eye.stop);
    const current = (key, title) => {
      const w = weekOf(app, key), my = mine(app, w), ps = partsOf(app, w), direct = app.room.direct, can = !direct && my && ps.length > 1;
      return h('section.wy-now', { key }, h('header', h('h2', title), h('span', span(key))), app.room.people.slice(0, 12).map((p) => { const got = ps.some((x) => x.author === p.id); return h('div.wy-who', { key: p.id }, avatar(p, 30), h('b.so-clip', p.id === app.me ? '我' : name(app.room.nameOf(p.id))), h('span', { class: got && 'ok' }, got ? '已交稿' : '還沒交')); }),
        locked(app) ? null : btn(my ? '改我的稿' : '寫稿', () => write(app, key), { kind: my ? '' : 'main', icon: 'pencil', key: 'w' }),
        !locked(app) && my && ps.length < app.room.people.length && btn(direct ? '提醒對方' : '提醒大家', app.run(() => app.share(w, '等你交稿：' + span(key))), { kind: direct ? 'main' : '', icon: 'bell', key: 'bell' }),   // 對方從卡片進來就是寫稿那一頁
        can && btn('出刊', app.run(async () => { await app.store.save(w.id, { state: 'done' }); read(app, w.id); }), { kind: 'main', key: 'go' }));
    };
    v.draw(() => {
      const now = monday(), last = plus(now, -7), was = weekOf(app, last), all = done(app), late = was?.state !== 'done', begun = late && partsOf(app, was).length > 0, open = [begun ? [last, '上週'] : null, weekOf(app, now)?.state !== 'done' ? [now, '這週'] : null].filter(Boolean);
      const wide = document.documentElement.classList.contains('wos-wide'), n = wide ? 3 : 2, w = ((v.inner.clientWidth || 390) - 40 - 16 * (n - 1)) / n;
      return [lockBar(app), !all.length && blank(), open.map(([key, title], i) => [i ? h('div', { key: 'gap' + key, style: { height: '26px' } }) : null, current(key, title)]),
        late && !begun && !locked(app) && [1, 2, 3].includes(new Date().getDay()) ? list(row({ title: '補寫上週', value: span(last), onclick: () => write(app, last) })) : null,
        all.length ? section('已出刊', { key: 'past' }, h('div.wy-past', { style: { gridTemplateColumns: `repeat(${n}, 1fr)` } }, all.map((x) => h('button', { key: x.id, onclick: () => read(app, x.id), 'aria-label': '第 ' + numberOf(app, x) + ' 期' }, paper(issue(app, x), { k: w / W, crop: true, eye }), h('b', '第 ' + numberOf(app, x) + ' 期'), h('small', span(x.slot)))))) : null];
    });
  });
}
async function rename(app) {
  const w = app.store.list('week', { sort: (a, b) => (a.slot < b.slot ? 1 : -1) })[0], t = await app.stage.ask({ title: '報紙名稱', value: w?.title || titleOf(app), max: 10, allowEmpty: false, check: (s) => (s ? '' : '還沒填。') }); if (!t) return;
  cache('weekly.' + app.room.id).set({ ...(cache('weekly.' + app.room.id).get() || {}), title: t }); if (w) await app.store.save(w.id, { title: t }, { force: true }); app.toast('已更新');
}
const titleOf = (app) => app.store.list('week', { sort: (a, b) => (a.slot < b.slot ? 1 : -1) })[0]?.title || cache('weekly.' + app.room.id).get()?.title || '餘溫週報';

// ---------- 寫稿 ----------
function write(app, key) {
  app.push((v) => {
    const mem = cache('weekly.' + app.room.id), drafts = () => mem.get() || {}, w0 = weekOf(app, key), old = mine(app, w0), kept = old ? { on: (old.data.items || []).map((x) => x.id), say: old.body } : drafts()[key] || { on: [], say: '' };
    let found = null, error = null, say = kept.say, busy = false; const on = new Set(kept.on), eye = see(v.body); v.on(eye.stop); v.title(key === monday() ? '這週的稿' : '上週的稿', { sub: span(key) });
    const keep = () => { if (!old) { const d = drafts(), next = { ...(d.title ? { title: d.title } : {}), [key]: { on: [...on], say } }; mem.set(next); } }, foot = () => v.foot(btn(old ? '更新' : '交稿', send, { kind: 'main', block: true, disabled: !found || !(on.size || say.trim()) }));
    const load = async () => {
      error = null; v.redraw();
      try {
        const r = await rpc('weekly_finds', { p_room: app.room.id, p_from: new Date(time.fromKey(key)).toISOString(), p_to: new Date(time.fromKey(plus(key, 7))).toISOString() }); if (!v.alive) return;
        found = r.items.filter((x) => KINDS.some(([k]) => k === x.k) && (x.k === 'photo' ? x.d?.blob : x.t || x.s)).map((x) => ({ k: x.k, id: x.id, ...(x.t || x.k !== 'photo' ? { t: String(x.t || String(x.s || '').split('\n')[0]).slice(0, 60) } : x.s ? { t: x.s.slice(0, 40) } : {}), ...(x.s && x.k !== 'photo' ? { s: x.s.slice(0, 160) } : {}), at: Date.parse(x.at), ...(x.n > 1 ? { n: x.n } : {}), ...(x.k === 'photo' ? { b: x.d.blob, w: x.d.w || 1, h: x.d.h || 1 } : {}) }));
        if (r.talk?.n) found.push({ k: 'talk', id: 'talk', t: '聊了 ' + r.talk.n + ' 則', n: r.talk.n, at: time.fromKey(key) });
        for (const x of old?.data.items || []) if (!found.some((y) => y.id === x.id)) found.push(x);   // 交過的東西後來被刪了：留著讓他自己決定要不要拿掉
        for (const id of [...on]) if (!found.some((x) => x.id === id)) on.delete(id);
      } catch (e) { error = e; }
      if (v.alive) { v.redraw(); foot(); }
    };
    async function send(e) {
      if (busy) return; busy = true; const b = e.currentTarget; b.setAttribute('aria-busy', 'true');
      try {
        const id = await idOf(app.room.id, key), body = say.trim(), items = found.filter((x) => on.has(x.id));
        if (old) await app.store.save(old.id, { body, data: { items } }, { force: true });
        else { if (!weekOf(app, key)) await app.store.add('week', { title: titleOf(app), slot: key, data: { from: key, to: plus(key, 6) } }, id); await app.store.add('part', { parent: weekOf(app, key)?.id || id, body, data: { items } }); const d = drafts(); delete d[key]; mem.set(d); await app.store.sync().catch(() => {}); }
        v.close(); const w = weekOf(app, key); if (w?.state === 'done') read(app, w.id); else app.toast(old ? '已更新' : '已交稿，等' + (app.room.direct ? app.room.nameOf(app.room.others[0]?.id) : '其他人') + '的稿');
      } catch (x) { busy = false; b.removeAttribute('aria-busy'); if (x?.code === 'LINK_ALREADY') { await app.store.sync().catch(() => {}); v.close(); } app.stage.fail(x); }
    }
    const flip = (x) => { if (on.has(x.id)) on.delete(x.id); else if (x.k === 'photo' && found.filter((y) => y.k === 'photo' && on.has(y.id)).length >= PHOTOS) { app.toast('照片最多 ' + PHOTOS + ' 張'); return; } else on.add(x.id); keep(); v.redraw(); foot(); };
    const flipAll = (xs) => { const all = xs.every((x) => on.has(x.id)); xs.forEach((x) => (all ? on.delete(x.id) : on.add(x.id))); keep(); v.redraw(); foot(); };
    v.draw(() => [
      h('div', { key: 'say', style: { padding: '6px 20px 0' } }, field('自己的一句話', area({ value: say, max: 60, rows: 2, placeholder: '這週最想記住的事', oninput: (s) => { say = s; keep(); foot(); } }))),
      error ? broken(error, load) : !found ? waiting('找這週的事…') : [KINDS.map(([k, title, , ic]) => {
        const xs = found.filter((x) => x.k === k); if (!xs.length) return null;
        if (k === 'photo') return section(title, { key: k }, h('div.wy-photos', xs.slice(-48).reverse().map((x) => { const no = on.has(x.id), im = h('img', { alt: '' }); eye.put(im, x.b); return h('button.al-c', { key: x.id, keep: true, 'aria-pressed': no, class: no && 'on', 'aria-label': '照片' + (x.t ? '：' + x.t : ''), onclick: () => flip(x) }, im, h('span.so-check', icon('check'))); })));
        return section(title, { key: k, more: xs.length > 2 ? { label: xs.every((x) => on.has(x.id)) ? '取消全選' : '全選', onclick: () => flipAll(xs) } : null }, list(xs.map((x) => row({ key: x.id, icon: ic, title: label(x), value: x.n > 1 && k !== 'talk' ? x.n + ' 次' : '', checked: on.has(x.id), chevron: false, onclick: () => flip(x) }))));
      }), !found.length ? h('p.so-note', { key: 'none', style: { textAlign: 'center', marginTop: '26px' } }, '這週還沒有共同的紀錄') : h('p.so-note', { key: 'note', style: { textAlign: 'center' } }, '沒勾選的內容，對方不會看到。')]
    ]);
    foot(); load();
  });
}

// ---------- 看一期 ----------
/** 存成圖片：寬 1560 */
async function picture(app, w) {
  const wait = [], el = paper(issue(app, w), { k: 1, big: true, wait }), box = h('div.so.co-off', { 'aria-hidden': 'true' }, el); document.body.append(box);
  try { await Promise.all(wait); return await snap(el, { scale: 2, width: W, height: el.offsetHeight, bg: '#F5F1E7' }); } finally { box.remove(); }
}
function read(app, id) {
  app.push((v) => {
    const w = () => app.store.get(id), fail = (e) => app.stage.fail(e), file = () => (w().title || '週報') + ' ' + w().slot + '.png'; let zoom = false;
    const post = async () => { const b = await picture(app, w()); go(app.stage, 'compose', { photos: [new File([b], '週報.png', { type: 'image/png' })], text: w().title + '，' + dates(w()) }); };
    const drop = async () => { const my = mine(app, w()); if (await app.stage.confirm({ title: '刪除我的稿？', text: '這一期裡你勾選的內容和你寫的話都會消失。', ok: '刪除', danger: true })) { await app.store.drop(my.id); app.toast('已刪除', { action: { label: '復原', run: () => app.store.restore(my.id).catch(fail) } }); } };
    v.title('第 ' + numberOf(app, w()) + ' 期', { sub: span(w().slot) }); v.on(app.store.on(() => v.redraw()));
    v.right(h('button.so-ib', { 'aria-label': '放大', onclick: () => { zoom = !zoom; v.redraw(); } }, icon('search')), !locked(app) && h('button.so-ib', { 'aria-label': '更多', onclick: (e) => app.stage.menu(e.currentTarget, [{ icon: 'aperture', label: '發朋友圈', run: () => post().catch(fail) }, mine(app, w()) && { icon: 'pencil', label: '改我的稿', run: () => write(app, w().slot) }, mine(app, w()) && { icon: 'trash', label: '刪除我的稿', bad: true, run: () => drop().catch(fail) }]) }, icon('more')));
    v.foot(btn('儲存圖片', app.run(async () => { await save(await picture(app, w()), file(), 'image/png'); }), { icon: 'download' }), !locked(app) && btn('傳到聊天', app.run(() => app.share(w(), w().title + ' 第 ' + numberOf(app, w()) + ' 期')), { kind: 'main', icon: 'send' }));
    v.draw(() => { if (!w()) return empty({ title: '這一期已刪除' }); const full = Math.min((v.inner.clientWidth || 390) - 24, 680); return h('div.wy-read', { class: zoom && 'zoom' }, paper(issue(app, w()), { k: (zoom ? Math.max(W * .82, full * 1.5) : full) / W, big: true })); });
  });
}

export default {
  async open(app, item) { home(app); const w = item && app.store.get(item); if (w?.state === 'done') read(app, w.id); else if (w && !mine(app, w) && !locked(app)) write(app, w.slot); else if (item && !w) app.toast('這一期已刪除'); },
  brief(app) { const key = monday(), w = weekOf(app, key), ps = partsOf(app, w); return w?.state === 'done' ? '這週出刊了' : ps.length && !mine(app, w) ? '換你交稿' : done(app).length ? done(app).length + ' 期' : ''; }
};
