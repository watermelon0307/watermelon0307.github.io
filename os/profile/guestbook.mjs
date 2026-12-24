// 留言板：一張一張的字條，貼在主人的紙上；主人的回覆是壓在角落的小紙條。
//   openGuestbook(stage, { user, write })      user 不給就是自己的；write：一打開就拿出一張空白的
// 誰看得到哪一張由伺服器決定：悄悄話只有主人和寫的人，收起來的只有主人。
import { h, icon, btn, iconBtn, area, switchRow, avatar, empty, waiting, broken, name, nameOf, pic, time, css } from '../social/kit.mjs';
import { rpc, pid, me, prefs, maybe, watch, uuid } from '../social/net.mjs';
import { faces, pickPhotos, putMedia, mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { PAPERS, slip, byId, lean } from './blocks.mjs';
import { accentOf } from './home/page.mjs';
import { dress } from './home.mjs';

const MAX = 200, shots = new Map();   // 還沒貼上去的照片：只放在記憶體，字才存成草稿
export async function openGuestbook(stage, o = {}) {
  await css(import.meta.url, './profile.css');
  const id = o.user || pid(), own = id === pid(), KEY = 'draft:slip:' + id; let d = null, who = new Map(), error = null, old = false, turning = false, fresh = '', blank = !!o.write, wide = false; const wait = [];
  return stage.push((v) => {
    const fix = dress(v, () => d && { id, style: d.style, accent: d.accent, open: d.open }), host = () => who.get(id) || (own ? me() : null), title = () => (own ? '我的留言板' : host() ? nameOf(host()) + '的留言板' : '留言板');
    // ---- 讀 ----
    async function load() {
      try {
        const known = await faces.known(), had = d?.notes?.length || 0, r = await maybe(rpc('guestbook', { p_user: id, p_known: known }), 'old'); if (!v.alive) return;
        if (r === 'old') { old = true; v.redraw(); return; }
        // 已經往下翻過的也一起重讀，不然收回、刪掉的還會留在畫面上
        while (r.open && r.more && r.notes.length < had && r.notes.length < 200) await next(r, known);
        await faces.fill(r.people || []); if (!v.alive) return; d = r; who = byId(r.people); error = null; v.redraw(); if (blank) { blank = false; if (d.open && d.can.write) write(); }
      } catch (e) { error = e; if (v.alive) v.redraw(); throw e; }
    }
    async function next(r, known) { const x = await rpc('guestbook', { p_user: id, p_before: r.notes.at(-1).id, p_known: known }); r.notes.push(...x.notes); r.people.push(...x.people); r.more = x.more; }
    const turn = async () => { if (turning || !d?.more) return; turning = true; const r = d; try { await next(r, await faces.known()); await faces.fill(r.people); if (d === r) who = byId(r.people); } catch (e) { stage.fail(e); } finally { turning = false; if (v.alive) v.redraw(); } };
    // ---- 主人和寫的人能做的 ----
    /** 先改畫面再送出去，不行就放回原樣 */
    const act = async (n, action, change, text) => {
      const was = JSON.stringify({ pinned: d.pinned, notes: d.notes, n: d.n }); change?.(); v.redraw();
      try { await rpc('guestbook_act', { p_id: n.id, p_action: action, ...(text != null ? { p_text: text } : {}) }); load().catch(() => {}); return true; } catch (e) { Object.assign(d, JSON.parse(was)); v.redraw(); stage.fail(e); return false; }
    };
    const out = (n) => { d.pinned = d.pinned.filter((x) => x.id !== n.id); d.notes = d.notes.filter((x) => x.id !== n.id); };
    const reply = async (n) => { const t = await stage.ask({ title: '回' + (n.by === pid() ? '自己' : nameOf(who.get(n.by))), value: n.reply || '', max: MAX, multi: true, raw: true, placeholder: n.body.slice(0, 40), ok: n.reply ? '改好了' : '貼上去', allowEmpty: !!n.reply }); if (t != null && t !== (n.reply || '')) act(n, 'reply', () => { n.reply = t; n.reply_at = new Date().toISOString(); }, t); };
    const drop = async (n) => { if (await act(n, 'delete', () => { out(n); d.n--; })) stage.toast('拿掉了', { action: { label: '復原', run: () => rpc('guestbook_act', { p_id: n.id, p_action: 'restore' }).then(() => load(), (e) => stage.fail(e)) } }); };
    const report = async (n) => { const s = await go(stage, 'report', { kind: 'guestbook', ref: n.id, user: n.by, name: nameOf(who.get(n.by)) }), r = await s?.done; if (r) load().catch(() => {}); };
    const menu = (e, n) => { const mine = n.by === pid(); stage.menu(e.currentTarget, [
      own && { icon: 'reply', label: n.reply ? '改回覆' : '回覆', run: () => reply(n) },
      own && !n.hidden && { icon: n.pin ? 'pin-off' : 'pin', label: n.pin ? '不釘了' : '釘在最上面', run: () => act(n, n.pin ? 'unpin' : 'pin', () => { out(n); if (n.pin) { n.pin = undefined; d.notes = [...d.notes, n].sort((a, b) => (a.at < b.at ? 1 : -1)); } else { n.pin = true; d.pinned.unshift(n); } }) },
      own && !n.secret && { icon: n.hidden ? 'eye' : 'eye-off', label: n.hidden ? '放回去' : '收起來', sub: n.hidden ? null : '只有你看得到', run: () => act(n, n.hidden ? 'show' : 'hide', () => { n.hidden = !n.hidden; }) }, own && '-',
      !mine && { icon: 'flag', label: '檢舉', bad: !own, run: () => report(n) }, (own || mine) && { icon: 'trash', label: '拿掉', bad: true, run: () => drop(n) }].filter(Boolean)); };
    const person = (n) => { const p = who.get(n.by); if (p && p.id !== pid()) go(stage, p.state === 'friend' ? 'friend' : 'person', { id: p.id }); };
    // ---- 寫一張 ----
    async function write() {
      const f = { body: '', paper: 0, secret: false, ...(await prefs.get(KEY, null).catch(() => null)) }; let photo = shots.get(id) || null, posted = false;
      const keep = () => prefs.set(KEY, f.body || f.secret || f.paper ? f : null, 500), ready = () => !!(f.body.trim() || photo), left = h('span.left');
      const s = stage.sheet({ title: own ? '寫一張' : '給' + nameOf(host()), focus: 'textarea', onClose: () => { if (!posted) { if (photo) shots.set(id, photo); else shots.delete(id); } }, body: () => [h('div.pf-letter', { key: 'letter', class: accentOf({ id, accent: d.accent }) },
        h('article.pf-slip.pf-blankslip', { key: 'slip', class: ['p' + f.paper, f.secret && 'secret'] }, photo && h('div.shot', { key: 'shot' }, pic(photo.data, { key: 'p', ratio: Math.max(1, Math.min(1.8, photo.w / photo.h)), alt: '要附上的照片' }), iconBtn('x', '拿掉照片', () => { photo = null; s.redraw(); foot(); })),
          area({ key: 'body', value: f.body, max: MAX, rows: 4, tall: 280, label: '留言', placeholder: own ? '寫給來的人看' : '想說什麼都可以', oninput: (t) => { const had = ready(); f.body = t; keep(); left.textContent = MAX - t.length < 40 ? '還可以寫 ' + (MAX - t.length) + ' 個字' : ''; if (had !== ready()) foot(); } }), h('footer', avatar(me(), 28), h('b', name(nameOf(me()))), left)),
        h('div.pf-papers', { key: 'papers', role: 'radiogroup', 'aria-label': '紙' }, PAPERS.map((t, i) => h('button', { key: t, role: 'radio', 'aria-checked': f.paper === i, 'aria-label': t, onclick: () => { f.paper = i; keep(); s.redraw(); } }, h('i.pf-slip', { class: 'p' + i }))))),
        (d.can.photo || !own) && h('div.so-list.flat', { key: 'opts' }, d.can.photo && h('button.pf-plus', { key: 'ph', onclick: stage.run(async () => { const [p] = await pickPhotos({ multi: false, max: 1, side: 1280, bytes: 380000 }); if (p) { photo = p; s.redraw(); foot(); } }) }, icon('image-plus', 19), photo ? '換一張照片' : '附一張照片'),
          !own && switchRow({ title: '悄悄話', sub: ['只有', name(nameOf(host())), '看得到'], on: f.secret, onchange: (x) => { f.secret = x; keep(); s.redraw(); } }))
      ] });
      const foot = () => s.foot(btn('貼上去', () => { posted = true; shots.delete(id); s.close(); send({ ...f, photo }); }, { kind: 'main', block: true, disabled: !ready() })); foot();
    }
    /** 先貼上去再送；送不出去就把字放回草稿，不會白寫 */
    async function send(f) {
      const n = { id: uuid(), by: pid(), body: f.body.trim(), paper: f.paper, at: new Date().toISOString(), secret: f.secret || undefined, wait: true }; if (!who.has(pid())) who.set(pid(), me());
      wait.unshift(n); fresh = n.id; prefs.set(KEY, null, 0); v.redraw(); v.body.scrollTo({ top: 0 });
      try {
        const photo = f.photo ? await putMedia(f.photo.data, { name: 'slip.jpg', w: f.photo.w, h: f.photo.h }) : null; await rpc('guestbook_put', { p_id: n.id, p_user: id, p_body: n.body, p_opts: { paper: f.paper, secret: !!f.secret, ...(photo ? { photo } : {}) } });
        await load().catch(() => {}); wait.splice(wait.indexOf(n), 1); if (v.alive) v.redraw();
      } catch (e) {
        wait.splice(wait.indexOf(n), 1); prefs.set(KEY, { body: f.body, paper: f.paper, secret: f.secret }, 0); if (f.photo) shots.set(id, f.photo); if (!v.alive) return; v.redraw();
        stage.toast(e.code ? e.message : '沒有貼上去，連線好了再試', { action: { label: '再試一次', run: write } });
      }
    }
    // ---- 畫 ----
    const one = (n) => h('li', { key: n.id, class: [n.id === fresh && 'new', n.wait && 'wait'] },
      slip(n, who.get(n.by), { onphoto: () => stage.viewer([{ src: () => mediaURL(n.photo), text: n.body }]), onwho: n.by === pid() ? null : () => person(n), tools: !n.wait && (own || n.by === pid() || !own) && iconBtn('more', nameOf(who.get(n.by)) + '的字條，更多', (e) => menu(e, n)) }),
      n.reply && h('div.pf-re', { key: 're', style: { '--a': lean(n.id + 're', 1.4) + 'deg' } }, h('p', { 'data-no-hans': '' }, n.reply), h('small', name(nameOf(host())), h('time', time.ago(n.reply_at)))));
    /** iPad 排兩欄：一張一張放到比較短的那一欄，高度用字數估 */
    const tall = (n) => 150 + Math.ceil(n.body.length / 13) * 27 + (n.photo ? 240 : 0) + (n.reply ? 56 + Math.ceil(n.reply.length / 12) * 25 : 0);
    const board = (all) => { if (!(wide = v.body.clientWidth >= 540)) return h('ol.pf-notes', { key: 'notes' }, all.map(one)); const cols = [[], []], sum = [0, 60]; for (const n of all) { const k = sum[0] <= sum[1] ? 0 : 1; cols[k].push(n); sum[k] += tall(n); } return h('div.pf-cols', { key: 'cols' }, cols.map((l, i) => h('ol.pf-notes', { key: 'c' + i }, l.map(one)))); };
    const none = () => (own ? empty({ icon: 'sticky-note', title: '還沒有人留字條', text: '朋友留的會貼在這裡，只有你能回。', action: { label: '分享主頁', onclick: stage.run(async () => { const r = await rpc('home', { p_user: null, p_known: await faces.known() }); await faces.fill([r.person]); (await import('./home.mjs')).openShare(stage, r); }) } })
      : h('button.pf-first', { onclick: d.can.write ? write : null, disabled: !d.can.write }, h('span.pf-slip.p0', h('i.pin'), h('span.tx', d.can.write ? '這裡還是空的，\n第一張給你寫' : '這裡還是空的'))));
    v.draw(() => {
      fix(); v.title(title(), { sub: d?.open && d.n ? d.n + ' 張字條' : null }); const ok = d?.open;
      v.right(ok && own && iconBtn('feather', '自己寫一張', write), ok && own && iconBtn('settings', '誰可以留言', () => go(stage, 'homeedit', { tray: 'who' })), ok && !own && stage.views.length < 2 && iconBtn('house', '看主頁', () => go(stage, 'home', { user: id })));
      v.foot(ok && !own && d.can.write ? btn('寫一張', write, { kind: 'main', icon: 'feather', block: true }) : null);
      if (old) return h('div.pf-pad', empty({ icon: 'hourglass', title: '留言板還沒開通', text: '伺服器更新之後就會出現。' }));
      if (!d) return h('div.pf-pad', error ? broken(error, () => load().catch(() => {})) : waiting());
      if (!ok) return h('div.pf-pad', empty({ icon: 'lock', title: '現在看不到這個留言板', text: '主人把它收起來了。' }));
      const sent = new Set(d.notes.map((n) => n.id)), all = [...d.pinned, ...wait.filter((n) => !sent.has(n.id)), ...d.notes];
      return h('div.pf-pad.pf-desk', { key: 'desk' }, error && h('p.pf-word', { key: 'off', role: 'status' }, icon('cloud-off', 18), '連不上伺服器，這是剛才看到的樣子。'), !own && !d.can.write && all.length > 0 && h('p.pf-word', { key: 'ro' }, icon('lock', 18), '現在只能看，不能留言。'),
        all.length ? board(all) : none(), d.more && h('div.pf-next', { key: 'next', ref: (el) => { const eye = new IntersectionObserver(([x]) => x.isIntersecting && turn(), { root: v.body, rootMargin: '500px' }); eye.observe(el); v.on(() => eye.disconnect()); } }, btn(turning ? '讀取中' : '看更早的', turn, { kind: 'ghost', small: true, disabled: turning })));
    });
    const eye = new ResizeObserver(() => { if (v.body.clientWidth && wide !== v.body.clientWidth >= 540) v.redraw(); }); eye.observe(v.body); v.on(() => eye.disconnect());
    const w = watch(['home'], load, { first: true }); v.on(w.stop); v.onShow(() => { load().catch(() => {}); });
  });
}
