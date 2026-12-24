// 推角圖鑑：目錄是一本書的目次，一位一頁圖版。角色、真人、自己的原創角色都在這裡，紀錄和周邊也掛在他們底下。
import { h, icon, iconBtn, textBtn, btn, empty, waiting, broken, section, finder, css } from '../social/kit.mjs';
import { rpc, uid } from '../social/net.mjs';
import { mediaURL, save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { shareCard } from '../social/share.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import { open, follow } from './goods/store.mjs';
import { grip, shift } from './goods/parts.mjs';
import { fonts } from './goods/ink.mjs';
import { editOshi, editNote } from './goods/oshiform.mjs';
import { KIND, hue, num, dayOf, soon, awayText, face, names, field, facts, cheers, quotes, contact, timeline, shelf, roleOf, print } from './goods/plate.mjs';

const look = () => css(import.meta.url, './goods.css'), group = (list) => Object.keys(KIND).map((k) => [k, list.filter((x) => x.kind === k)]).filter(([, l]) => l.length);
const days = (o) => (soon(o) ? h('em', awayText(o)) : dayOf(o) > 0 ? [h('b', num(dayOf(o))), ' 天'] : null);

// ---------- 目次 ----------
export async function openOshi(stage, o = {}) {
  o ||= {}; await look(); if (o.id) return plate(stage, o); const theirs = o.user && o.user !== uid() ? o.user : null;
  return stage.push((v) => {
    let b = null, got = null, error = null, sorting = false; v.el.classList.add('dg-page'); const rows = () => (theirs ? got?.rows : b?.oshiList), title = () => (theirs && got?.name ? got.name + '的圖鑑' : '推角圖鑑');
    const read = async () => { error = null; try { if (theirs) got = await rpc('oshi_of', { p_user: theirs }); else { const first = !b; b = await open(); if (first) follow(v, b, () => { bar(); v.redraw(); }); } } catch (e) { error = e; } if (v.alive) { bar(); v.redraw(); } };
    const add = async (kind) => { const r = await editOshi(stage, b, typeof kind === 'string' ? { kind } : {}); if (r) plate(stage, { id: r.id }); };
    const bar = () => { const n = rows()?.length || 0; v.title(title(), { big: true, sub: n ? n + ' 位' : '' }); if (theirs) return; v.right(...(sorting ? [textBtn('完成', () => { sorting = false; bar(); v.redraw(); }, { key: 'ok' })] : [iconBtn('plus', '加一位', add), n > 1 && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'sort', label: '排順序', run: () => { sorting = true; bar(); v.redraw(); } }, { icon: 'package', label: '周邊與記帳', run: () => go(stage, 'goods', {}) }]))])); };
    const move = (list, from, to) => { const mine = shift(list, from, to), rest = b.oshiList.filter((x) => x.kind !== list[0].kind), all = Object.keys(KIND).flatMap((k) => (k === list[0].kind ? mine : rest.filter((x) => x.kind === k))); b.sortOshi(all.map((x) => x.id)).catch((e) => { stage.fail(e); b.sync(); }); };
    v.title(title(), { big: true }); read();
    v.draw(() => {
      const all = rows(); if (!all) return error ? broken(error, read) : waiting(); if (!all.length) return theirs ? empty({ icon: 'heart', title: '還沒有給你看的圖版' }) : first(add); const at = new Map(all.map((x, i) => [x.id, i + 1])), sets = group(all), view = (x) => plate(stage, { id: x.id, user: theirs, list: all });
      if (sorting) return h('div.dg-sorting', { key: 'sorting' }, sets.map(([k, list]) => h('section', { key: k }, sets.length > 1 && h('h3', KIND[k]), h('div.sorts', list.map((x, i) => h('div.dg-line.dg-hue', { key: x.id, 'data-sort': i, style: hue(x) }, h('i.n', String(at.get(x.id))), face(x, { c: 's' }), h('span.x', h('b', { 'data-no-hans': '' }, x.name)), h('button.dg-grip', { 'aria-label': '移動' + x.name + '，第 ' + (i + 1) + ' 位，共 ' + list.length + ' 位', ...grip(i, list.length, (f, t) => move(list, f, t)) }, icon('grip', 18))))))));
      const [top] = all, rest = sets.map(([k, l]) => [k, l.filter((x) => x !== top)]).filter(([, l]) => l.length), heads = sets.length > 1; return h('div.dg-index', { key: 'index' }, h('button.dg-front.dg-hue', { key: top.id, style: hue(top), 'aria-label': top.name + '，第 1 頁', onclick: () => view(top) }, face(top), names(top, 236, 40), h('span.dg-foot', h('i.n', '1'), top.work && h('span', { 'data-no-hans': '' }, top.work), h('span.d', days(top)))),
        h('div.dg-lines', { key: 'lines' }, rest.map(([k, list]) => h('section', { key: k }, heads && h('h3', KIND[k]), h('div', list.map((x) => h('button.dg-line.dg-hue', { key: x.id, style: hue(x), 'aria-label': x.name + '，第 ' + at.get(x.id) + ' 頁', onclick: () => view(x) }, h('i.n', String(at.get(x.id))), face(x, { c: 's' }), h('span.x', h('span.t', h('b', { 'data-no-hans': '' }, x.name), h('i.lead'), h('span.d', days(x))), h('small', { 'data-no-hans': '' }, x.alt || x.work)))))))));
    });
  });
}
/** 還沒有人：一頁空白的圖版，點下去就開始 */
const first = (add) => h('button.dg-first.dg-hue', { key: 'first', style: hue({ hue: '#8EA5BF' }), onclick: () => add() }, h('span.dg-field', h('span.dg-no', '圖版', h('b', '1')), h('span.dg-face.tip.hole', icon('image-plus', 26), h('span', '放一張照片')), names({ name: '第一位' }, 300, 42)), h('span.say', h('b', '從第一位開始'), h('span', '名字、入坑日、一句為什麼，之後想到再補。')));

// ---------- 一頁圖版 ----------
async function plate(stage, o) {
  await look(); const theirs = o.user && o.user !== uid() ? o.user : null;
  return stage.push((v) => {
    let id = o.id, b = null, got = null, error = null; v.el.classList.add('dg-page', 'dg-plate');
    const own = () => b?.oshi.get(id) || null, row = () => own() || (got?.row?.id === id ? got.row : null) || o.list?.find((x) => x.id === id) || null, list = () => (theirs ? o.list : own() ? b.oshiList : o.list) || [], no = () => list().findIndex((x) => x.id === id) + 1;
    const read = async () => { error = null; const now = id; try { if (!theirs && !b) { b = await open(); follow(v, b, () => { if (own()) paintPage(); }); } if (!own()) { const r = await rpc('oshi_one', { p_id: now }); if (now === id) got = r; if (!r.mine && !o.list && r.user) rpc('oshi_of', { p_user: r.user }).then((all) => { o.list = all.rows; if (v.alive) v.redraw(); }, () => {}); } } catch (e) { if (now === id) error = e; } if (v.alive) paintPage(); };
    const paintPage = () => { const x = row(); if (x) for (const [k, c] of Object.entries(hue(x))) v.el.style.setProperty(k, c); v.title(x?.name || '圖鑑'); v.right(...(own() ? [iconBtn('pencil', '改這一頁', change), iconBtn('more', '更多', (e) => more(e.currentTarget))] : x ? [iconBtn('more', '更多', (e) => more(e.currentTarget))] : [])); v.redraw(); };
    const turn = (to) => { id = to; got = null; error = null; v.body.scrollTop = 0; v.inner.classList.remove('dg-turned'); void v.inner.offsetWidth; v.inner.classList.add('dg-turned'); paintPage(); if (!own()) read(); };
    const change = async () => { await editOshi(stage, b, { row: own() }); };
    const post = () => { const x = row(); go(stage, 'compose', { type: 'oc', card: { t: 'oshi', id: x.id } }); };
    const picture = stage.run(async () => {
      const x = row(), box = h('div.dg-press', { 'aria-hidden': 'true' }, print(x, no(), {})); v.el.append(box);
      try { await fonts(); const im = box.querySelector('img'); if (im) { im.src = await mediaURL(x.cover); await im.decode(); im.classList.add('ok'); } const file = await snap(box.firstChild, { scale: 3, width: 540, height: 720 }); if (await save(file, x.name.replace(/[\\/:*?"<>|]/g, ' ') + '.png', 'image/png')) stage.toast('存好了'); } finally { box.remove(); }
    });
    const more = (a) => { const x = row(), mine = !!own(); stage.menu(a, [{ icon: 'send', label: '傳給朋友', run: stage.run(() => shareCard(stage, { t: 'oshi', id: x.id }, x.name)) }, mine && { icon: 'megaphone', label: '發動態', run: post }, { icon: 'image', label: '存成圖片', run: picture }, ...(mine ? [{ icon: audienceIcon(x), label: '誰看得到', sub: audienceText(x), run: stage.run(async () => { const w = await pickAudience(stage, { title: '誰看得到這一頁', value: x }); if (w) await b.putOshi({ id: x.id, ...w }); }) }, x.birth && { icon: x.nudge === false ? 'bell-off' : 'bell', label: '生日提醒', on: x.nudge !== false, run: stage.run(async () => { const on = x.nudge === false; await b.putOshi({ id: x.id, nudge: on }); stage.toast(on ? '生日當天會通知你' : '不提醒了'); }) }, '-', { icon: 'trash', label: '從圖鑑拿掉', bad: true, run: stage.run(async () => { await b.drop('oshi', [x.id]); stage.toast('拿掉「' + x.name + '」了，周邊都還在', { action: { label: '復原', run: stage.run(() => b.drop('oshi', [x.id], true)) } }); if (stage.views.length < 2 && !stage.embedded) await go(stage, 'oshi', {}); v.close(); }) }] : [{ icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { kind: 'user', ref: theirs || got?.user, user: theirs || got?.user, name: got?.name }) }])].filter(Boolean)); };
    const viewer = (ids, i) => stage.viewer(ids.map((m) => ({ src: () => mediaURL(m) })), i);
    const note = (n, a) => stage.menu(a, [{ icon: 'pencil', label: '改這一筆', run: () => editNote(stage, b, { row: n, oshi: id }) }, ['show', 'event'].includes(n.kind) && { icon: 'ticket', label: '做成票根', run: stage.run(() => toTicket(stage, b, n)) }, { icon: 'trash', label: '刪掉', bad: true, run: stage.run(async () => { await b.drop('note', [n.id]); stage.toast('刪掉了', { action: { label: '復原', run: stage.run(() => b.drop('note', [n.id], true)) } }); }) }].filter(Boolean));
    v.body.addEventListener('scroll', () => v.el.classList.toggle('dg-down', v.body.scrollTop > 300), { passive: true }); paintPage(); read();
    v.draw(() => {
      const x = row(); if (!x) return error ? broken(error, read) : waiting(); const mine = !!own(), full = mine || got?.row?.id === id, notes = mine ? b.notesOf(id) : full ? got.notes : [], things = mine ? b.goodsList.filter((g) => g.oshi === id && g.state === 'own') : full ? got.goods : [], n = mine ? things.length : got?.n || 0;
      const know = (r) => { const y = r.to && (mine ? b.oshi.get(r.to) : o.list?.find((z) => z.id === r.to)); return { ...r, name: y?.name || r.name || '不在圖鑑裡的人', who: y, go: y ? () => turn(y.id) : null }; }, role = x.kind === 'oc' ? roleOf(x, (x.oc?.rel || []).map(know)) : null, l = list(), i = l.findIndex((y) => y.id === id), near = [l[i - 1], i >= 0 && l[i + 1]];
      return h('article.dg-leafs', { key: id }, field(x, no(), { onface: () => viewer([x.cover, ...(x.photos || [])], 0) }), h('div.dg-side', { key: 'side' }, facts(x), x.why && h('p.dg-why', { key: 'why', 'data-no-hans': '' }, x.why), cheers(x.cheers)), role, quotes(x.quotes), contact(x.photos, (k) => viewer(x.photos, k)),
        (mine || notes.length > 0) && section('紀錄', { key: 'notes', class: 'dg-sec', more: mine && notes.length ? { label: '記一筆', onclick: () => editNote(stage, b, { oshi: id }) } : null }, notes.length ? timeline(notes, { onpick: mine ? note : null, onphoto: viewer }) : h('button.dg-blank', { onclick: () => editNote(stage, b, { oshi: id }) }, icon('ticket', 18), h('span', '記下第一場演出、第一個活動'))),
        n > 0 && section('周邊', { key: 'goods', class: 'dg-sec wide', more: { label: n > things.length || n > 6 ? '全部 ' + n + ' 件' : '看周邊', onclick: () => go(stage, 'goods', mine ? { oshi: id } : { user: theirs || got.user, oshi: id }) } }, shelf(things.slice(0, 24), (g) => go(stage, 'goods', { id: g.id, user: mine ? undefined : theirs || got.user }), { hueOf: () => x.hue })),
        error && !full && h('p.so-note', { key: 'err' }, '紀錄和周邊沒有載到，等一下再打開。'),
        l.length > 1 && i >= 0 && h('nav.dg-near', { key: 'near', 'aria-label': '前後頁' }, near.map((y, k) => (y ? h('button', { key: k, class: k ? 'next' : 'prev', onclick: () => turn(y.id) }, h('small', '圖版 ', h('i', String(i + (k ? 2 : 0)))), h('b.so-clip', { 'data-no-hans': '' }, y.name)) : h('span', { key: k })))));
    });
  });
}
/** 一筆紀錄 → 票根簿最新的那一頁多一張票 */
async function toTicket(stage, b, n) {
  const [{ begin, editPage }, { form, spot, K }] = await Promise.all([import('./vault.mjs'), import('./goods/ticket.mjs')]), x = await form(stage, b, { f: 'concert', d: { title: n.title, place: n.place || '', date: n.day }, m: n.photos?.[0] }, { title: '做成票根' }); if (!x) return;
  const page = b.pageList.filter((p) => p.kind === 'ticket' && (p.n || 0) < 6).sort((p, q) => (p.at < q.at ? 1 : -1))[0], start = (ed) => { const s = K.sprite({ k: 'ticket', ...x }, ed.body); ed.add({ k: 'ticket', hold: 'corner', ...x, ...spot(ed.body, s.w, s.h), s: 1, r: -.02 }); }; if (page) editPage(stage, 'ticket', { id: page.id, start }); else begin(stage, 'ticket', { start });
}

// ---------- 給別的地方挑 ----------
/** 從我的圖鑑挑幾位 → [推角]，取消是 null。o：{ max, one, title, value:[id] } */
export async function pickOshi(stage, o = {}) {
  await look(); let b = null, error = null, q = ''; const sel = new Set(o.value || []), max = o.one ? 1 : o.max || 30;
  const s = stage.sheet({ title: o.title || '從圖鑑挑', full: true, body: () => { if (!b) return error ? broken(error, load) : waiting(); const all = b.oshiList; if (!all.length) return empty({ icon: 'heart', title: '圖鑑還是空的', action: { label: '加第一位', onclick: () => editOshi(stage, b).then(() => s.redraw()) } }); const t = q.trim().toLowerCase(), list = t ? all.filter((x) => (x.name + ' ' + x.alt + ' ' + x.work).toLowerCase().includes(t)) : all;
    return [all.length > 12 && finder({ value: q, placeholder: '找名字或作品', oninput: (x) => { q = x; s.redraw(); } }), h('div.dg-picks', { key: 'list' }, list.map((x) => h('button.dg-hue', { key: x.id, role: 'checkbox', 'aria-checked': sel.has(x.id), style: hue(x), onclick: () => { if (o.one) { s.close([x]); return; } if (sel.has(x.id)) sel.delete(x.id); else if (sel.size < max) sel.add(x.id); else stage.toast('最多選 ' + max + ' 位'); s.redraw(); foot(); } }, face(x), h('b.so-clip', { 'data-no-hans': '' }, x.name), sel.has(x.id) && h('i.dg-on', icon('check', 14)))))]; } });
  const foot = () => { if (!o.one) s.foot(btn('選好了' + (sel.size ? '（' + sel.size + '）' : ''), () => s.close([...sel].map((id) => b?.oshi.get(id)).filter(Boolean)), { kind: 'main', block: true, disabled: !sel.size })); }, load = () => { error = null; open().then((x) => { b = x; s.redraw(); }, (e) => { error = e; s.redraw(); }); };
  foot(); load(); const r = await s.done; return Array.isArray(r) ? r : null;
}
