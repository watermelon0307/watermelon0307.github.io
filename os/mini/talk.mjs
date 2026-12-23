// 作品討論室：一部作品一串，每一則記得是「看到第幾集」說的。還沒看到那裡的人，伺服器不送內容（只說第幾集），自己按「先看」才打開。
// topic 作品（標記 pass＝我看到第幾集，跟共同坑單的一起補同步；star＝關注）· ep 集數標題（slot＝第幾集）· post 發言（data：at 第幾集、re 回覆誰、t:'review' 短評、r 評分 0–100）
import { h, css, icon, btn, empty, field, input, area, time } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { star } from '../den/bits.mjs';
import { den } from '../den/store.mjs';
import { catName } from '../den/kinds.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { actor, cover, inDen, int, mini, namer, pickWork, unitOf, veil, who } from './club-kit.mjs';
await css(import.meta.url, './talk.css');

const at = (x) => x.data.at || 0, mine = (t) => myMark(t, 'pass')?.n ?? 0, nth = (t, n) => '第 ' + n + ' ' + unitOf(t.data.cat);
const stars = (r, size = 13) => h('span.dn-stars', { role: 'img', 'aria-label': r / 20 + ' 顆星' }, [0, 1, 2, 3, 4].map((i) => star(Math.max(0, Math.min(1, r / 20 - i)), size)));

export default {
  async open(app, item) {
    home(app); const s = app.store, id = typeof item === 'string' ? item : item?.id;
    if (item?.key) { const t = s.list('topic', { where: (x) => x.data.key === item.key })[0]; t ? openTopic(app, t.id) : locked(app) || start(app, item); return; }   // 從共同坑單來的
    const x = id && s.get(id); if (x) openTopic(app, x.kind === 'topic' ? id : x.parent, x.kind === 'post' ? id : null); else if (id) app.toast('這個討論已經不在了');
  },
  brief(app) { const n = app.store.list('topic').length; return n ? n + ' 個討論室' : ''; }
};

function home(app) {
  const s = app.store, name = namer(app), seen = cache('talk.' + app.room.id);
  app.page((v) => {
    v.title('作品討論室', { sub: app.room.title }); v.right(app.more());
    const add = async () => { const x = await pickWork(app, { title: '討論哪一部', skip: s.list('topic').map((t) => t.data.key) }); if (x) start(app, x); };
    v.draw(() => {
      const lock = locked(app), posts = s.list('post'), by = new Map(); for (const p of posts) { if (!by.has(p.parent)) by.set(p.parent, []); by.get(p.parent).push(p); }
      const old = seen.get() || {}, rows = s.list('topic').map((t) => { const l = by.get(t.id) || [], last = l.reduce((a, b) => (!a || b.made > a.made ? b : a), null); return { t, n: l.length, last, when: last?.made || t.made, fresh: l.filter((p) => p.author !== app.me && p.made > (old[t.id] || 0)).length, fav: !!myMark(t, 'star') }; }).sort((a, b) => b.fav - a.fav || b.when - a.when);
      v.foot(lock || !rows.length ? null : btn('開討論室', add, { kind: 'main', block: true, icon: 'plus' }));
      if (!rows.length) return [lockBar(app), h('div.tk-none', { key: 'none' }, h('div', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('h2', '看到哪，聊到哪'), h('p', '沒看到的集數會先蓋住'), !lock && btn('選一部作品', add, { kind: 'main', icon: 'plus' }))];
      return [lockBar(app), h('div.tk-topics', { key: 'list' }, rows.map(({ t, n, last, fresh, fav }) => h('button.tk-topic', { key: t.id, onclick: () => openTopic(app, t.id) }, h('span.cov', { 'aria-hidden': 'true' }, cover(t)), h('span.x', h('b', h('span.so-clip', { 'data-no-hans': '' }, t.title), fav && icon('star', { class: 'fill', style: { '--i': '14px' } })),
        last ? h('span.w.so-clip2', { 'data-no-hans': '' }, last.sealed ? nth(t, at(last)) + '的內容' : last.body) : h('span.w', '還沒有人說話'),
        h('small', last && h('span.so-clip', { 'data-no-hans': '' }, name(last.author)), last && h('time', time.ago(last.made)), h('span', mine(t) ? nth(t, mine(t)) : '還沒看'), h('span.n', fresh ? h('em', fresh > 99 ? '99+' : fresh + ' 則新的') : n ? n + ' 則' : ''))))))];
    });
  });
}

/** 開一間。先問看到第幾集，才知道哪些要蓋住 */
async function start(app, x) {
  const s = app.store; await den.ready().catch(() => {}); let n = inDen(x.key)?.progress?.n || ''; const u = unitOf(x.cat);
  const l = app.stage.sheet({ title: '開討論室', body: () => [h('div.cb-work', { key: 'w' }, mini(x), h('b', { 'data-no-hans': '' }, x.title)), field('我看到第幾' + u, input({ id: 'tk-n', value: n, mode: 'numeric', max: 4, raw: true, placeholder: '0', oninput: (t) => { n = int(t); } }), { key: 'n' })],
    foot: btn('開討論室', app.run(async () => {
      let id; try { const p = s.add('topic', { title: x.title, data: { key: x.key, cat: x.cat || null } }); await p; id = p.id; } catch (e) { if (e.code !== 'LINK_ALREADY') throw e; await s.sync(); id = s.list('topic', { where: (t) => t.data.key === x.key })[0]?.id; }
      if (n) await s.mark(id, 'pass', { n: int(n) }); l.close(); openTopic(app, id);
    }), { kind: 'main', block: true }) });
}

export function openTopic(app, id, focus) {
  const s = app.store, name = namer(app), seen = cache('talk.' + app.room.id); let ep = 0, re = null, text = '', where = null, shown = 40, box = null;   // ep 0＝全部；where＝這一則標第幾集（null＝照我的進度）
  return app.page((v) => {
    const T = () => s.get(id), fail = oops(app, () => v.redraw()), act = actor(app, fail); v.title(''); v.el.classList.add('tk-view');
    const look = () => { const t = seen.get() || {}; t[id] = s.now(); seen.set(t); }; look(); v.on(look);
    const boss = (x) => x.author === app.me || app.lead;
    v.right(app.more(() => { const t = T(); if (!t || locked(app)) return []; const fav = myMark(t, 'star'); return [{ icon: 'star', label: fav ? '取消關注' : '關注', run: act(() => s.mark(id, 'star', fav ? null : true)) }, { icon: 'pencil', label: '寫短評', run: () => review(app, t, act) }, ep > 0 && { icon: 'bookmark', label: nth(t, ep) + '標題', run: () => named(t) }, boss(t) && { icon: 'trash', label: '刪除討論室', bad: true, run: remove }]; }, { share: T }));
    const remove = async () => { if (!await app.stage.confirm({ title: '刪除整個討論室？', text: '所有人的發言和集數標題會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const go = async (n) => { await s.mark(id, 'pass', { n }); await s.sync(); };
    const jump = async () => { const t = T(), r = await app.stage.ask({ title: '看到第幾' + unitOf(t.data.cat), value: String(mine(t) || ''), mode: 'numeric', max: 4, raw: true }); if (r !== null) go(int(r)).catch(fail); };
    const named = async (t) => { const old = s.list('ep', { parent: id, where: (e) => e.slot === String(ep) })[0]; if (old?.sealed) { app.toast('看到這一' + unitOf(t.data.cat) + '才能改標題'); return; } const r = await app.stage.ask({ title: nth(t, ep) + '標題', value: old?.body || '', placeholder: '輸入標題', max: 80 }); if (r === null) return; try { if (!r) old && await s.drop(old.id); else if (old) await s.save(old.id, { body: r }); else await s.add('ep', { parent: id, slot: String(ep), body: r, data: { at: ep } }); } catch (e) { fail(e); } };
    const send = act(async () => { const t = T(), body = text.trim(); if (!body) return; const n = where ?? (ep || mine(t)), keep = { text, re }; text = ''; re = null; where = null; paintBar(); box.value = ''; box.style.height = ''; try { await s.add('post', { parent: id, body, data: { at: n || null, re: keep.re || null } }); if (!keep.re) v.body.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { text = box.value = keep.text; re = keep.re; paintBar(); throw e; } });
    const mark = async () => { const t = T(), r = await app.stage.ask({ title: '看到第幾' + unitOf(t.data.cat) + '才看得到', value: String((where ?? (ep || mine(t))) || ''), placeholder: '留空就是大家都看得到', mode: 'numeric', max: 4, raw: true }); if (r !== null) { where = int(r); paintBar(); } };
    const paintBar = () => {
      const t = T(); if (!t || locked(app)) { v.foot(null); return; } const to = re && s.get(re), n = Math.max(where ?? (ep || mine(t)), to ? at(to) : 0);
      v.foot(h('div.tk-foot', { key: 'foot' }, to && h('div.tk-re', { key: 're' }, h('span.so-clip', { 'data-no-hans': '' }, '回覆 ' + name(to.author)), h('button.so-ib', { 'aria-label': '不回覆了', onclick: () => { re = null; paintBar(); } }, icon('x', 17))),
        h('div.tk-bar', { key: 'bar' }, h('button.at', { onclick: mark, 'aria-label': n ? nth(t, n) + '之後才看得到' : '大家都看得到' }, icon(n ? 'eye-off' : 'eye', 16), n ? String(n) + unitOf(t.data.cat) : '公開'), h('textarea', { key: 'in', rows: 1, maxlength: 2000, placeholder: to ? '輸入回覆' : '說點什麼', 'aria-label': '發言', value: text, ref: (el) => { box = el; }, oninput: (e) => { const el = e.currentTarget, had = !!text.trim(); text = el.value; el.style.height = 'auto'; el.style.height = Math.min(120, el.scrollHeight) + 'px'; if (had !== !!text.trim()) paintBar(); } }), h('button.so-ib.go', { 'aria-label': '送出', disabled: !text.trim(), onclick: send }, icon('arrow-up', 21)))));
    };
    v.draw(() => {
      const t = T(); if (!t) { v.foot(null); return empty({ title: '這個討論室不在了' }); }
      const lock = locked(app), my = mine(t), all = s.list('post', { parent: id }), eps = s.list('ep', { parent: id }), revs = all.filter((p) => p.data.t === 'review').sort((a, b) => b.made - a.made), talk = all.filter((p) => p.data.t !== 'review');
      const kids = new Map(); for (const p of talk) if (p.data.re) { if (!kids.has(p.data.re)) kids.set(p.data.re, []); kids.get(p.data.re).push(p); }
      const line = (p) => { const out = [], walk = (x) => { for (const k of kids.get(x) || []) { out.push(k); walk(k.id); } }; walk(p.id); return out.sort((a, b) => a.made - b.made); };
      const roots = talk.filter((p) => !p.data.re || !s.get(p.data.re)).filter((p) => !ep || at(p) === ep).sort((a, b) => b.made - a.made), pin = t.data.pin && s.get(t.data.pin);
      const top = Math.max(my + 1, ...all.map(at), ...eps.map((e) => +e.slot)), have = new Map(); for (const p of talk) if (at(p)) have.set(at(p), (have.get(at(p)) || 0) + 1); const title = ep && eps.find((e) => +e.slot === ep); paintBar();
      const go1 = (p, sub) => post(app, t, p, { sub, act, lock, name, reply: () => { re = p.id; paintBar(); box?.focus(); }, pin: () => s.save(id, { data: { pin: t.data.pin === p.id ? null : p.id } }, { force: true }).catch(fail), boss: boss(t) });
      return [lockBar(app), h('header.tk-head', { key: 'head' }, h('span.cov', { 'aria-hidden': 'true' }, cover(t)), h('div', h('h2', { 'data-no-hans': '' }, t.title), h('p', [catName(t.data.cat), all.length + ' 則'].filter(Boolean).join('・')), h('div.my', h('button', { disabled: lock, onclick: jump }, my ? ['我看到', h('b', String(my)), unitOf(t.data.cat)] : '填我的進度'), my > 0 && !lock && h('button.plus', { 'aria-label': '看完' + nth(t, my + 1), onclick: act(() => go(my + 1)) }, '看完 ' + (my + 1))))),
        revs.length ? h('div.tk-revs', { key: 'revs' }, revs.map((p) => h(p.author === app.me && !lock ? 'button.tk-rev' : 'div.tk-rev', { key: p.id, onclick: p.author === app.me && !lock ? () => review(app, t, act, p) : undefined }, p.sealed ? h('p', nth(t, at(p)) + '後的短評') : [p.data.r != null && stars(p.data.r), h('p.so-clip3', { 'data-no-hans': '' }, p.body)], h('small', { 'data-no-hans': '' }, name(p.author))))) : null,
        h('nav.tk-eps', { key: 'eps', 'aria-label': '集數' }, h('button', { 'aria-pressed': !ep, onclick: () => { ep = 0; v.redraw(); } }, '全部'), Array.from({ length: Math.min(400, top) }, (_, i) => i + 1).map((n) => h('button', { key: n, 'aria-pressed': ep === n, class: [n > my && 'far', have.has(n) && 'has'], 'aria-label': nth(t, n) + (have.has(n) ? '，' + have.get(n) + ' 則' : ''), onclick: () => { ep = ep === n ? 0 : n; where = null; v.redraw(); } }, String(n)))),
        ep > 0 && h('div.tk-ep', { key: 'ep' }, h('b', nth(t, ep)), title?.sealed ? veil(app, title, act, { unit: unitOf(t.data.cat), label: '看標題' }) : h('button', { disabled: lock, 'data-no-hans': title ? '' : undefined, onclick: () => named(t) }, title?.body || (lock ? '' : '加上標題'))),
        !ep && pin && h('div.tk-pin', { key: 'pin' }, h('small', icon('pin', 14), '釘選'), go1(pin)),
        roots.length ? h('div.tk-posts', { key: 'posts' }, roots.slice(0, shown).map((p) => { const r = line(p); return h('section', { key: p.id, 'data-id': p.id }, go1(p), r.length > 0 && h('div.subs', r.map((q) => h('div', { key: q.id, 'data-id': q.id }, go1(q, p.id))))); })) : h('p.tk-quiet', { key: 'quiet' }, ep ? '這一' + unitOf(t.data.cat) + '還沒有人說話' : '還沒有人說話'),
        roots.length > shown && btn('更早的', () => { shown += 60; v.redraw(); }, { kind: 'text', block: true, key: 'more' })];
    });
    if (focus) setTimeout(() => { shown = 400; v.redraw.now(); v.body.querySelector('[data-id="' + focus + '"]')?.scrollIntoView({ block: 'center' }); }, 380);
  });
}

function post(app, t, p, { sub, act, lock, name, reply, pin, boss }) {
  const s = app.store, own = p.author === app.me, on = myMark(p, 'like') != null, n = marks(p, 'like').length, to = sub && p.data.re !== sub && s.get(p.data.re);
  const menu = (e) => app.stage.menu(e.currentTarget, [boss && !p.data.re && { icon: 'pin', label: t.data.pin === p.id ? '取消釘選' : '釘選', run: pin }, own && { icon: 'pencil', label: '編輯', run: async () => { const r = await app.stage.ask({ title: '編輯', value: p.body, max: 2000, multi: true, allowEmpty: false }); if (r) act(() => s.save(p.id, { body: r }))(); } }, (own || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: act(async () => { await s.drop(p.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(p.id).catch((e) => app.stage.fail(e)) } }); }) }]);
  return h('article.tk-post', { key: 'p' + p.id, class: sub && 'sub' }, who(app, p.author, sub ? 28 : 36), h('div', h('header', h('b.so-clip', { 'data-no-hans': '' }, name(p.author)), at(p) > 0 && h('span', nth(t, at(p))), h('time', time.ago(p.made))),
    p.sealed ? veil(app, p, act, { unit: unitOf(t.data.cat) }) : h('p', { 'data-no-hans': '' }, to && h('em', '回 ' + name(to.author) + '　'), p.body),
    !p.sealed && h('footer', h('button', { 'aria-pressed': on, disabled: lock, 'aria-label': '喜歡', onclick: act(() => s.mark(p.id, 'like', on ? null : true)) }, icon('heart', { class: on && 'fill', style: { '--i': '16px' } }), n ? String(n) : null), !lock && h('button', { onclick: reply }, '回覆'), !lock && (own || boss || app.lead) && h('button.m', { 'aria-label': '更多', onclick: menu }, icon('more', 17)))));
}
/** 短評：分數加一段話，可以標看到第幾集 */
function review(app, t, act, old) {
  const s = app.store, prev = old || s.list('post', { parent: t.id, where: (p) => p.author === app.me && p.data.t === 'review' })[0], f = { r: prev?.data.r ?? null, body: prev?.body || '', at: prev ? prev.data.at || '' : mine(t) || '' };
  const l = app.stage.sheet({ title: '短評', body: () => [h('div.tk-rate', { key: 'r', role: 'radiogroup', 'aria-label': '評分' }, [1, 2, 3, 4, 5].map((n) => h('button', { key: n, role: 'radio', 'aria-checked': f.r === n * 20, 'aria-label': n + ' 顆星', onclick: () => { f.r = f.r === n * 20 ? null : n * 20; l.redraw(); } }, star(f.r >= n * 20 ? 1 : 0, 34)))),
    area({ id: 'tk-r', value: f.body, max: 500, rows: 3, label: '短評', placeholder: '輸入短評', oninput: (x) => { f.body = x; foot(); } }), h('div.tk-at', { key: 'at' }, h('span', '看到第'), input({ value: f.at, mode: 'numeric', max: 4, raw: true, label: '第幾' + unitOf(t.data.cat), oninput: (x) => { f.at = int(x); } }), h('span', unitOf(t.data.cat) + '才看得到'))] });
  const foot = () => l.foot(prev && btn('刪除', act(async () => { await s.drop(prev.id); l.close(); }), { kind: 'bad', class: 'fit' }), btn('儲存', act(async () => { const p = { body: f.body.trim(), data: { t: 'review', r: f.r, at: f.at || null } }; if (prev) await s.save(prev.id, p); else await s.add('post', { parent: t.id, ...p }); l.close(); }), { kind: 'main', disabled: !f.body.trim() })); foot();
}
