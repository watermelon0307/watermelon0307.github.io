// OC 圖鑑：照世界觀分開的設定本。每一位是一張立繪，名字直排在書籤上。
//   openOc(stage, { user })            我的圖鑑（小窩頁的「OC」分頁）；給 user 是他讓我看的，唯讀
//   openOne(stage, { id })             一位；別人的給 { o, all }
//   openShared(stage, { list, items }) 從別人的書架進來
// 資料在 ocs.mjs；編輯、版本紀錄在 oc-edit.mjs。
import { h, icon, iconBtn, btn, section, empty, waiting, broken, nameOf, time, css } from '../social/kit.mjs';
import { rpc, uuid } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { photo, nameplate, ghost, nothing, inner } from './made.mjs';
import { ocs, oc, asOc } from './ocs.mjs';
import { signedIn } from './room.mjs';
await css(import.meta.url, './oc.css');
const edit = () => import('./oc-edit.mjs'), money = (n) => 'NT$ ' + Math.round(+n || 0).toLocaleString('en-US');

const art = (o, cls) => (o.cover ? h('span.oc-im', { class: cls }, photo(o.cover, { alt: o.name })) : h('span.oc-im', { class: ['np', cls] }, nameplate(o.name, null, { flat: cls === 'mini' })));
const meta = (o) => [o.age, o.race].filter(Boolean).join('・');
function book(all, tap) {
  const m = new Map(); for (const o of all) { const k = o.world || ''; if (!m.has(k)) m.set(k, []); m.get(k).push(o); }
  const groups = [...m].sort((a, b) => !a[0] - !b[0]);
  return groups.map(([w, l]) => h('section.oc-sec', { key: 'w' + w }, (groups.length > 1 || w) && h('h2.oc-w', h('span', { 'data-no-hans': '' }, w || '未分世界觀'), h('i')),
    h('div.oc-grid', l.map((o) => h('button', { key: o.id, onclick: () => tap(o), 'aria-label': o.name + (meta(o) ? '，' + meta(o) : '') }, art(o), o.cover && h('span.tab', h('b', { 'data-no-hans': '' }, o.name)), (meta(o) || o.hide) && h('small', { 'data-no-hans': '' }, o.hide && icon('eye-off', 13), meta(o)))))));
}
const bare = () => ghost(['M34 20h44l10 10v70H34z', 'M78 20v10h10', 'M61 66a13 13 0 1 0 0-26 13 13 0 0 0 0 26', 'M42 88q4-16 19-16t19 16', 'M26 28v80h54']);

export function openOc(stage, { user, id } = {}) {
  if (user) return theirs(stage, typeof user === 'string' ? { id: user } : user);
  return stage.push((v) => {
    let ready = false, err = null; v.title('OC', { big: true }); v.right(iconBtn('plus', '新增 OC', () => edit().then((m) => m.openEdit(stage))));
    const load = () => den.ready().then(() => { ready = true; err = null; if (v.alive) { v.redraw(); if (id && oc(id)) { openOne(stage, { id }); id = null; } } }, (e) => { err = e; if (v.alive) v.redraw(); });
    v.draw(() => { if (!ready || den.fresh) return err ? broken(err, load) : waiting(); const all = ocs(); return all.length ? book(all, (o) => openOne(stage, { id: o.id })) : nothing({ art: bare(), title: '把第一位帶進來', action: { label: '新增 OC', onclick: () => edit().then((m) => m.openEdit(stage)) } }); });
    v.on(den.on(() => v.redraw())); load();
  });
}
function theirs(stage, user) {
  return stage.push((v) => {
    let all = user.items ? user.items.map(asOc) : null, err = null; const nm = user.id && (user.remark || user.nickname || user.nick) ? nameOf(user) : ''; v.title(nm ? h('span', { 'data-no-hans': '' }, nm + ' 的 OC') : 'OC', { big: true });
    const load = async () => { try { err = null; const l = []; for (const f of await den.of(user.id)) if (f.raw === 'oc') { const r = await den.open({ id: f.id }); if (r) l.push(...r.items); } all = l.map(asOc); } catch (e) { err = e; } if (v.alive) v.redraw(); };
    v.draw(() => (!all ? (err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting()) : all.length ? book(all, (o) => openOne(stage, { o, all })) : empty({ icon: 'sparkles', title: '沒有給你看的 OC' }))); if (!all) load();
  });
}
export const openShared = (stage, { list: l, items }) => theirs(stage, { id: l.owner?.id, nickname: l.owner?.nick || l.owner?.nickname, items });

export function openOne(stage, { id, o: given, all } = {}) {
  return stage.push((v) => {
    let whole = false; const mine = !given, get = () => (mine ? oc(id) : given), pool = () => (mine ? ocs() : all || []); v.el.classList.add('oc-one');
    const menu = (e, o) => stage.menu(e.currentTarget, [{ icon: 'history', label: '版本紀錄', run: () => edit().then((m) => m.openPasts(stage, { id })) }, { icon: 'id-card', label: '做成名片', run: stage.run(() => toCard(stage, o)) }, { icon: 'send', label: '發到朋友圈', run: () => post(stage, o) }, { icon: o.hide ? 'eye' : 'eye-off', label: o.hide ? '改成可以給別人看' : '這一位不給別人看', run: stage.run(async () => { await den.put({ id, hide: !o.hide }); stage.toast(o.hide ? '會跟著 OC 圖鑑的設定' : '只有你看得到這一位'); }) },
      '-', { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await stage.confirm({ title: '刪除「' + o.name + '」？', text: '設定、時間軸、委託和版本紀錄都會一起刪除。', ok: '刪除', danger: true })) return; const undo = await import('./ocs.mjs').then((m) => m.dropOc(id)); v.close(); stage.toast('已刪除', { action: { label: '復原', run: () => undo() } }); } }]);
    v.draw(() => {
      const o = get(); if (!o) return empty({ title: '這一位已經刪掉了' }); v.title(h('span', { 'data-no-hans': '' }, o.name)); if (mine) v.right(iconBtn('pencil', '編輯', () => edit().then((m) => m.openEdit(stage, { id }))), iconBtn('more', '更多', (e) => menu(e, get())));
      const cast = pool(), link = (r) => cast.find((x) => x.id !== o.id && (x.id === r.id || x.name === r.n)), text = (t, s) => s && section(t, { key: t, class: 'oc-t' }, h('p', { 'data-no-hans': '' }, s)), sum = o.pay.reduce((n, p) => n + (+p.p || 0), 0);
      const pics = [o.cover, ...o.pics].filter(Boolean), look = (i) => stage.viewer(pics.map((p) => ({ src: () => den.imageURL(p), text: o.name })), i);
      return [h('div.oc-top', { key: 'top' }, h(o.cover ? 'button.oc-big.md-iris' : 'span.oc-big.md-iris', o.cover ? { onclick: () => look(0), 'aria-label': '看大圖' } : {}, art(o)), h('div.oc-id', h('h2', { 'data-no-hans': '', class: [...o.name].length > 6 && 'long' }, o.name), h('dl', [['年齡', o.age], ['種族', o.race], ['世界觀', o.world]].filter((x) => x[1]).map(([k, t]) => h('div', { key: k }, h('dt', k), h('dd', { 'data-no-hans': '' }, t)))))),
        text('性格', o.nature), (o.like || o.hate) && h('div.oc-two', { key: 'lh' }, [['喜歡', o.like], ['討厭', o.hate]].filter((x) => x[1]).map(([k, t]) => h('div', { key: k }, h('h3', k), h('p', { 'data-no-hans': '' }, t)))),
        o.story && section('故事', { key: 'story', class: 'oc-story' }, h('div', { key: 'p', class: !whole && o.story.length > 320 && 'oc-fold' }, o.story.split(/\n{2,}/).map((p, i) => h('p', { key: i, 'data-no-hans': '' }, p))), !whole && o.story.length > 320 && h('button.open', { onclick: () => { whole = true; v.redraw(); } }, '看全部')), text('服裝與外觀', o.wear),
        o.rel.length > 0 && section('關係', { key: 'rel' }, h('div.oc-rel', o.rel.map((r, i) => { const x = link(r); return h(x ? 'button' : 'div', { key: i + r.n, onclick: x ? () => openOne(stage, mine ? { id: x.id } : { o: x, all: cast }) : undefined }, x ? art(x, 'mini') : h('span.oc-im.mini.np', nameplate(r.n, null, { flat: true })), h('span', h('small', { 'data-no-hans': '' }, r.k || '認識'), h('b', { 'data-no-hans': '' }, x?.name || r.n)), x && icon('chevron-right', 16)); }))),
        o.line.length > 0 && section('時間軸', { key: 'line' }, h('ol.oc-line', o.line.map((t, i) => h('li', { key: i }, h('small', { 'data-no-hans': '' }, t.d), h('p', { 'data-no-hans': '' }, t.t))))),
        o.pics.length > 0 && section('圖片', { key: 'pics' }, h('div.oc-pics', o.pics.map((p, i) => h('button', { key: p, onclick: () => look(i + (o.cover ? 1 : 0)), 'aria-label': '看圖片' }, photo(p))))),
        mine && o.pay.length > 0 && section('委託紀錄', { key: 'pay', note: '只有你看得到。' }, h('div.oc-pay', o.pay.map((p, i) => h('div', { key: i }, h('b', { 'data-no-hans': '' }, p.a || '繪師'), h('span', p.p ? money(p.p) : ''), h('small', [p.ok ? '已完成' : p.due ? time.date(time.fromKey(p.due)) + ' 交稿' : '進行中', p.use].filter(Boolean).join('・')))), o.pay.length > 1 && h('div.sum', h('b', '合計'), h('span', money(sum)))))];
    });
    if (mine) v.on(den.on(() => v.redraw()));
  });
}
const lines = (o) => [['年齡', o.age], ['種族', o.race], ['世界觀', o.world], ['喜歡', o.like], ['討厭', o.hate]].filter((x) => x[1]).map(([k, t]) => [k, [...t].slice(0, 60).join('')]);
async function post(stage, o) {
  let photos = []; if (o.cover) { try { photos = [await fetch(await den.imageURL(o.cover)).then((r) => r.blob()).then((b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }))]; } catch { /* 沒有圖也能發 */ } }
  go(stage, 'compose', { type: 'oc', photos, data: { name: [...o.name].slice(0, 30).join(''), lines: lines(o), own: true } });
}
/** 用這位的設定做一張 OC 名片；先不公開，做完直接到編輯 */
async function toCard(stage, o) {
  if (!signedIn()) { stage.toast('先登入帳號，才能做名片'); return; } const cut = (s, n) => [...String(s || '')].slice(0, n).join(''), id = uuid();
  const data = [{ k: 'name', v: cut(o.name, 24) }, o.cover && { k: 'avatar', v: { img: o.cover } }, (o.race || o.world) && { k: 'line', v: cut([o.world, meta(o)].filter(Boolean).join('・'), 40) }, (o.nature || o.story) && { k: 'about', v: cut([o.nature, o.story].filter(Boolean).join('\n'), 600) }].filter(Boolean);
  await rpc('card_save', { p_id: id, p_card: { purpose: 'oc', alias: true, title: cut(o.name, 20), look: { theme: 'araku' }, data, see: 'private' } }); go(stage, 'cardedit', { id });
}
