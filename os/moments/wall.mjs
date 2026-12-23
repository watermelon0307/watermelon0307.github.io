// 一個人的動態、我的收藏、過期的限時：同一種清單。openWall(stage, { user, kept, past })
import { h, btn, avatar, icon, iconBtn, name, nameOf, empty, waiting, broken, time } from '../social/kit.mjs';
import { rpc, maybe } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { body, inside } from './body.mjs';

export function openWall(stage, { user, kept = false, past = false } = {}) {
  const me = user === D.meId() || past;
  return stage.push((v) => {
    let ids = null, lost = [], next = null, err = null, busy = false;
    let mail = false; if (!me && !kept) maybe(rpc('box_of', { p_user: user }), null).then((b) => { mail = !!b?.live; if (mail && v.alive) head(); }, () => {});
    const load = async (more) => { if (busy) return; busy = true; try { const r = kept ? await D.kept(more ? next : null) : past ? await D.old(more ? next : null) : await D.of(user, more ? next : null); const got = r.list.filter((m) => !m.lost); lost.push(...r.list.filter((m) => m.lost)); if (past) { ids = [...(more ? ids : []), ...got]; } else ids = [...(more ? ids : []), ...got.map((m) => m.id)]; next = r.next ?? null; err = null; } catch (e) { err = e; } busy = false; if (v.alive) { head(); v.redraw(); } };
    const head = () => { v.title(kept ? '我的收藏' : past ? '過期的限時動態' : me ? '我的動態' : [name(nameOf(D.who(user))), '的動態']); v.right(me && !past ? iconBtn('timer', '過期的限時動態', () => openWall(stage, { past: true })) : mail ? iconBtn('mail', '匿名投稿', () => go(stage, 'anon', { user })) : null); }; head();
    const one = (m) => h('article.mw-one', { key: m.id }, h('header', kept && avatar(D.who(m.by), 32, { plain: true }), h('div', kept && h('b', name(nameOf(D.who(m.by)))), h('time', time.at(m.at))), past ? null : m.pinned && icon('pin')),
      m.text && !inside(m) && h('button.mw-text', { onclick: () => !past && go(stage, 'moment', { id: m.id }) }, m.text), body(m, { view: (l, i) => stage.viewer(l, i), act: past ? null : (fn) => Promise.resolve().then(() => fn(stage)).catch((e) => stage.fail(e)), open: () => go(stage, 'moment', { id: m.id }) }),
      !past && h('button.mw-foot', { 'aria-label': '查看動態', onclick: () => go(stage, 'moment', { id: m.id }) }, m.likes.length > 0 && h('span', icon('heart'), String(m.likes.length)), m.comments.length > 0 && h('span', icon('message'), String(m.comments.length)), !m.likes.length && !m.comments.length && h('span', '留言')));
    v.draw(() => { if (!ids) return err ? broken(err, () => load()) : waiting(); const L = past ? ids : ids.map((id) => D.row(id)).filter((m) => m && (!kept || m.kept));
      return [!L.length && !lost.length ? empty({ icon: kept ? 'bookmark' : 'image', title: kept ? '還沒有收藏' : '還沒有動態' }) : h('div.mw', L.map(one)), lost.length > 0 && h('div.mw-lost', h('span', lost.length + ' 則已看不到'), h('button.so-tb', { onclick: stage.run(async () => { for (const x of lost.splice(0)) await D.keepIt(x.id, false); v.redraw(); }) }, '移除')), next && h('div', { style: { padding: '4px var(--pad) 24px' } }, btn('載入更多', stage.run(() => load(true)), { block: true }))]; });
    load(); v.on(D.on(() => ids && v.redraw()));
  });
}
