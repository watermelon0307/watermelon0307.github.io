// 一張清單：封面、前言，照順序一部一部，旁邊寫一句為什麼推薦。
// 別人的：先說你們都看過幾部，沒看過的可以一次放進想看，也可以整張收成自己的；自己的：加作品、改順序、換封面、開連結。
import { h, icon, btn, iconBtn, row, switchRow, empty, waiting, broken, css, name, nameOf, avatar, time, copy, qr } from '../social/kit.mjs';
import { rpc, uid, uuid, minor, watch } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { audienceText, audienceIcon, pickAudience } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import * as store from './lib/store.mjs';
import { kindName, stateName, progressText, verb } from './lib/base.mjs';
import { cover } from './lib/cover.mjs';
import { listCover } from './lib/listcover.mjs';
import { windowed } from './lib/win.mjs';
import { score } from './lib/bits.mjs';
import { words } from './lib/shelf.mjs';
import { pickWorks } from './lib/works.mjs';
import { adopt, adoptMany } from './lib/adopt.mjs';
import { openEditor, byName, wire } from './lib/listedit.mjs';

const seen = new Map();   // 這次看過的：再打開先畫，不用等
let lib = null; const qrReady = () => (window.qrcode ? Promise.resolve() : (lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('二維碼畫不出來')); }; document.head.append(s); })));
/** 分享連結：外殼認得 yw_open，沒登入的人會先看到登入，之後打開這一張。App 裡面沒有網址，用正式網站的 */
export const listLink = (code) => { const T = window.top, own = T.Capacitor?.isNativePlatform?.() && T.YOWEN_AUTH_CONFIG?.siteUrl; return new URL('?yw_open=' + encodeURIComponent('/link/social/list=' + code), own ? new URL(own) : new URL('../../', import.meta.url)).href; };
/** 右邊那一格：我給幾顆星、看到哪裡、還是想看 */
const stand = (w) => (w.state === 'done' ? score(w.rating) || h('span', verb(w.kind) + '過') : h('span', (w.state === 'doing' && progressText(w)) || stateName(w.state, w.kind)));

export async function openList(stage, params = {}) {
  await css(import.meta.url, './library.css'); const code = params.code || null, at = uid() + (params.id || code);
  return stage.push((v) => {
    let d = seen.get(at) || null, error = null, only = false, dead = false; v.el.classList.add('dl-wide');
    const win = windowed(v.body, { height: { item: 92 }, onwidth: () => v.alive && v.redraw() }); v.on(win.stop);
    const load = async () => { try { const r = await rpc('list', params.id ? { p_id: params.id, p_code: code } : { p_code: code }); if (dead) return; d = r; error = null; seen.set(at, r); if (seen.size > 20) seen.delete(seen.keys().next().value); if (r.mine) store.boot().then(() => v.alive && v.redraw(), () => {}); } catch (e) { error = e; if (/NOT_FOUND/.test(e.code || '')) { d = null; seen.delete(at); } } if (v.alive) { bar(); foot(); v.redraw(); } };
    const open = (id) => go(stage, 'list', { id }), key = () => ({ p_id: d.list.id, ...(code ? { p_code: code } : {}) });

    /* ---------- 自己的清單 ---------- */
    const put = async (items) => { await rpc('list_save', { p_id: d.list.id, p_list: { items: items.map(wire) } }); await load(); };
    const added = (n, made) => { stage.toast(n ? '加了 ' + n + ' 部' : '都已經在裡面了', n ? { action: { label: '復原', run: stage.run(() => put(d.items.filter((x) => !made.includes(x.id)))) } } : {}); };
    const addWorks = stage.run(async () => { const has = new Set(d.items.map((x) => x.work)), got = await pickWorks(stage, { title: '加作品', ok: '加進去', max: Math.max(1, 300 - d.items.length), only: (w) => !has.has(w.id) }); if (!got?.length) return; const r = await rpc('list_add', { p_id: d.list.id, p_works: got.map((w) => w.id) }); await load(); added(r.n, r.made); });
    const addNames = stage.run(async () => { const got = await byName(stage, d.items); if (!got?.length) return; await put([...d.items, ...got]); added(got.length, got.map((x) => x.id)); });
    const edit = () => { const e = openEditor(stage, d); e?.done.then((ok) => ok && load()); };
    const audience = stage.run(async () => { const r = await pickAudience(stage, { title: '誰看得到這張清單', value: d.list, sub: { me: '還是可以自己傳給朋友' } }); if (r) { await rpc('list_save', { p_id: d.list.id, p_list: r }); await load(); stage.toast('改好了'); } });
    const drop = stage.run(async () => { const id = d.list.id, t = d.list.title; dead = true; await rpc('list_drop', { p_id: id }); seen.delete(at); if (stage.views.length === 1 && !stage.embedded) await go(stage, 'library'); v.close(); stage.toast('「' + t + '」刪掉了', { action: { label: '復原', run: stage.run(async () => { await rpc('list_drop', { p_id: id, p_undo: true }); open(id); }) } }); });

    /* ---------- 分享 ---------- */
    const secret = () => d.items.filter((x) => x.hid).length;   // 設成「只有自己看得到」的那幾部
    const send = () => shareCard(stage, { t: 'list', id: d.list.id }, '', { title: '推薦給' });
    const share = stage.run(async () => {
      if (!d.mine) { await send(); return; } await qrReady().catch(() => {});
      const link = () => listLink(d.list.code), s = stage.sheet({ title: '分享清單', body: () => [
        h('div.so-list.flat', { key: 'to' }, row({ icon: 'send', tone: 't0', title: '傳給朋友', onclick: stage.run(send) }), row({ icon: 'camera', tone: 't4', title: '發動態', onclick: () => { s.close(); go(stage, 'compose', { card: { t: 'list', id: d.list.id } }); } }),
          switchRow({ icon: 'link', tone: 't2', title: '用連結分享', sub: minor() ? '保護中的帳號，只有好友打得開' : '拿到連結或代碼的人都看得到', on: !!d.list.code, onchange: stage.run(async (on) => { try { d.list.code = (await rpc('list_link', { p_id: d.list.id, p_on: on })).code; } finally { s.redraw(); } }) })),
        d.list.code ? h('div.dl-code', { key: 'code' }, window.qrcode ? qr(link(), { label: '這張清單的二維碼' }) : null, h('div', h('button', { 'aria-label': '複製代碼 ' + d.list.code, onclick: stage.run(async () => stage.toast((await copy(d.list.code)) ? '代碼複製好了' : '複製不了，請長按選取')) }, h('b', d.list.code.slice(0, 5)), h('b', d.list.code.slice(5))), btn('複製連結', stage.run(async () => stage.toast((await copy(link())) ? '連結複製好了' : '複製不了，請長按選取')), { kind: 'soft', small: true, icon: 'copy' }))) : null,
        secret() ? h('p.so-note', { key: 'hid' }, '有 ' + secret() + ' 部只有你看得到，別人打開時不會出現。') : null] });
    });
    const more = (e) => stage.menu(e.currentTarget, d.mine ? [{ icon: 'pencil', label: '編輯', run: edit }, { icon: 'feather', label: '直接寫名字加作品', run: addNames }, { icon: audienceIcon(d.list), label: '誰看得到', sub: audienceText(d.list), run: audience }, '-', { icon: 'trash', label: '刪掉', bad: true, run: drop }]
      : [{ icon: 'library', label: '看' + (d.owner?.id ? nameOf(d.owner) + '的坑單' : '他的坑單'), run: () => go(stage, 'library', { user: d.owner.id, person: d.owner }) }, '-', { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'list', ref: d.list.id, user: d.owner.id, name: nameOf(d.owner) }) }]);

    /* ---------- 別人的清單 ---------- */
    let liking = 0; const like = async () => { const on = !d.liked, turn = ++liking, was = [d.liked, d.list.likes || 0]; d.liked = on; d.list.likes = Math.max(0, was[1] + (on ? 1 : -1)); foot(); try { const r = await rpc('list_like', { ...key(), p_on: on }); if (turn === liking) { d.liked = r.liked; d.list.likes = r.likes; foot(); } } catch (x) { if (turn === liking) [d.liked, d.list.likes] = was; foot(); stage.fail(x); } };
    const keep = stage.run(async () => { const r = await rpc('list_copy', { ...key(), p_new: uuid() }); stage.toast('收進你的清單了', { action: { label: '復原', run: stage.run(async () => { await rpc('list_drop', { p_id: r.id }); }) } }); open(r.id); });
    const want = (x) => { x.have = adopt(x); v.redraw(); stage.toast('放進' + stateName('want', x.kind) + '了', { action: { label: '復原', run: stage.run(async () => { await store.drop([x.have.id]); x.have = null; v.redraw(); }) } }); };
    const wantAll = stage.run(async () => { const left = d.items.filter((x) => !x.have), r = await adoptMany(left, '清單：' + d.list.title); await load(); stage.toast('放進 ' + r.n + ' 部', { action: { label: '復原', run: stage.run(async () => { await store.undoMany(r.batch); await load(); }) } }); });
    const look = (x) => { if (d.mine) { if (x.work && store.get(x.work)) go(stage, 'work', { id: x.work }); else edit(); return; } if (x.work) { go(stage, 'work', { id: x.work, person: d.owner }); return; } if (x.have) { go(stage, 'work', { id: x.have.id }); return; }
      const s = stage.sheet({ title: x.title, body: () => h('div.dl-peek', cover(x, { size: 104 }), h('div', h('p', [kindName(x.kind), x.year, x.creator].filter(Boolean).join('　')), x.alt && h('small', { 'data-no-hans': '' }, x.alt), x.line && h('blockquote', x.line))), foot: () => [btn('放進想看', () => { s.close(); want(x); }, { kind: 'main', icon: 'plus' })] }); };

    /* ---------- 畫面 ---------- */
    const bar = () => { v.title(d?.list.title || '清單'); v.right(d && iconBtn('share', '分享', share), d && iconBtn('more', '更多', more)); };
    const foot = () => { if (!d) { v.foot(); return; } if (d.mine) v.foot(btn('編輯', edit, { class: 'fit' }), btn('加作品', addWorks, { kind: 'main', icon: 'plus' })); else v.foot(h('button.dl-like', { key: 'like', class: d.liked && 'on', 'aria-pressed': d.liked, 'aria-label': '喜歡這張清單', onclick: like }, icon('heart', { class: d.liked && 'fill' }), d.list.likes ? h('b', d.list.likes) : null), btn('收進我的清單', keep, { kind: 'main' })); };
    const top = () => { const l = d.list, n = d.items.length; return h('header.dl-lt', { key: 'top' }, h(d.mine ? 'button.dl-lt-c' : 'div.dl-lt-c', d.mine ? { 'aria-label': '編輯這張清單', onclick: edit } : {}, listCover({ ...l, n, first: d.items.slice(0, 8) }, { alt: !d.mine })), h('div.dl-lt-x', h('p.n', h('b', n), '部'), d.mine ? h('button.by', { onclick: audience, 'aria-label': '誰看得到：' + audienceText(l) }, icon(audienceIcon(l), 16), audienceText(l)) : h('button.by', { onclick: () => go(stage, 'person', { id: d.owner.id }) }, avatar(d.owner, 28), h('span.so-clip', name(nameOf(d.owner)))), h('small', time.date(l.updated) + '更新'), d.mine && l.likes ? h('small', l.likes + ' 個人喜歡') : null)); };
    const shared = () => { const n = d.items.length; if (d.mine || !n) return null; const mine = d.items.filter((x) => x.have?.state === 'done').length, both = d.items.filter((x) => x.have?.state === 'done' && x.theirs?.state === 'done').length, left = d.items.filter((x) => !x.have).length;
      return h('section.dl-ov', { key: 'ov' }, h('h2', mine === n ? '每一部你都看過了' : !mine ? '這裡面你都還沒看過' : both ? ['你們都看過 ', h('b', both), ' 部'] : ['你看過 ', h('b', mine), ' 部']), h('div.dl-tick', { role: 'img', 'aria-label': n + ' 部裡你看過 ' + mine + ' 部' }, d.items.map((x) => h('i', { key: x.id, class: x.have ? (x.have.state === 'done' ? 'on' : x.have.state === 'doing' ? 'half' : null) : null }))),
        left && left < n ? words([[false, '全部', n], [true, '還沒有的', left]], only, (x) => { only = x; v.redraw(); }, '看哪些') : null, left > 1 && (only || left === n) ? btn('這 ' + left + ' 部都放進想看', wantAll, { small: true, kind: 'soft', icon: 'plus', key: 'all' }) : null); };
    const item = (x, i) => { const have = d.mine ? store.get(x.work) : x.have; return h('div.dl-it', { key: x.id, role: 'listitem' }, h('button', { onclick: () => look(x) }, h('i.n', i + 1), cover(x, { size: 56 }), h('span.x', h('b', x.title, x.hid && icon('lock', 13)), h('small', [kindName(x.kind), x.year, x.creator].filter(Boolean).join('　')), x.line && h('span.say', x.line))), have ? h('span.r', stand(have)) : d.mine ? null : h('button.so-ib', { 'aria-label': '把《' + x.title + '》放進想看', data: { audit: 'off' }, onclick: () => want(x) }, icon('plus', 24))); };   // 疊在整列上面：按加號是加，按其他地方是打開
    v.draw(() => {
      if (!d) return !error ? waiting() : /NOT_FOUND/.test(error.code || '') ? empty({ icon: 'list', title: '找不到這張清單', text: '可能已經收起來，或只給一部分的人看。' }) : broken(error, load);
      const l = d.list, list = d.items.map((x, i) => [x, i]).filter(([x]) => !only || !x.have);
      return h('div.dl-prog', { key: 'prog' }, h('div.dl-prog-l', { key: 'l' }, top(), l.intro && h('p.dl-intro', l.intro), d.mine && l.hidden ? h('p.dl-hid', icon('lock', 14), '這張清單暫時收起來了，只有你看得到') : d.mine && secret() ? h('p.dl-hid', icon('lock', 14), '有 ' + secret() + ' 部只有你看得到') : null, d.from && h('p.dl-from', '改自' + d.from.name + '的', d.from.id ? h('button', { onclick: () => open(d.from.id) }, d.from.title) : '清單'), shared()),
        h('div.dl-prog-r', { key: 'r' }, d.items.length ? win.set(list.map(([x, i]) => ({ key: x.id, type: 'item', draw: () => item(x, i) }))) : d.mine ? h('button.dl-none-b', { key: 'none', onclick: addWorks }, h('span', '一部都還沒有'), h('small', '從坑單挑，排好順序，每部寫一句')) : h('p.dl-none', { key: 'none' }, '這張清單還沒有作品')));
    });
    bar(); foot(); load(); v.on(watch(['home'], () => (d?.mine ? load() : null), { poll: 90000 }).stop); v.on(store.on(() => v.alive && d?.mine && v.redraw())); v.onShow(() => { load(); });
  });
}
