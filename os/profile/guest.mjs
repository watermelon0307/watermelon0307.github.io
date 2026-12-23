// 留言板：openBoard(stage, { who, mine, done })。主人可以刪任何一則、回一句；留言的人可以收回自己的。
import { h, btn, iconBtn, area, empty, waiting, broken, nameOf, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { faces } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { guestNote } from './homekit.mjs';
await css(import.meta.url, './home.css');

export function openBoard(stage, { who, mine, done } = {}) {
  return stage.push((v) => {
    let l = null, r = {}, err = null, text = '', key = 0; v.title('留言板', { sub: mine ? '' : nameOf(who) });
    const load = async (add) => { try { r = await rpc('wall', { p_user: who.id, p_before: add ? l.at(-1).id : null }); await faces.fill(r.l.map((g) => g.who)); l = add ? [...l, ...r.l] : r.l; err = null; } catch (e) { err = e; } if (v.alive) { v.redraw(); foot(); } };
    const send = stage.run(async () => { const t = text.trim(); if (!t) return; const g = await rpc('wall_say', { p_user: who.id, p_text: t }); text = ''; key++; await faces.fill([g.who]); l = [g, ...l]; v.redraw(); foot(); v.body.scrollTop = 0; done?.(); });
    const foot = () => v.foot(r.can && h('div.gb-say', { key: 'say' + key }, area({ value: text, max: 200, rows: 1, tall: 120, placeholder: '留一句話', label: '留言', oninput: (t) => { text = t; } }), btn('送出', send, { kind: 'main', class: 'fit' })));
    const drop = async (g) => { if (!(await stage.confirm({ title: g.mine ? '收回留言？' : '刪除留言？', text: '刪除後無法復原。', ok: g.mine ? '收回' : '刪除', danger: true }))) return; await rpc('wall_drop', { p_id: g.id }); l = l.filter((x) => x !== g); v.redraw(); done?.(); };
    const back = async (g) => { const t = await stage.ask({ title: '回覆留言', value: g.back, max: 200, multi: true, ok: '儲存' }); if (t == null) return; Object.assign(g, await rpc('wall_back', { p_id: g.id, p_text: t }), { who: g.who }); v.redraw(); done?.(); };
    const menu = (g) => (e) => stage.menu(e.currentTarget, [r.mine && { icon: 'message', label: g.back ? '改回覆' : '回覆', run: () => back(g).catch((x) => stage.fail(x)) }, !g.mine && { icon: 'user', label: '看主頁', run: () => go(stage, 'home', { user: g.who.id }) }, !g.mine && { icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { user: g.who.id, kind: 'guest', ref: String(g.id), name: nameOf(g.who) }) }, (r.mine || g.mine) && { icon: 'trash', label: g.mine ? '收回' : '刪除', bad: true, run: () => drop(g).catch((x) => stage.fail(x)) }]);
    v.draw(() => {
      if (!l) return err ? broken(err, () => load()) : waiting(); if (r.shut) return empty({ icon: 'message', title: '留言板已關閉' });
      if (!l.length) return empty({ icon: 'message', title: '還沒有留言', text: r.can ? '' : '僅好友可留言' });
      return [h('ul.hm-notes', { key: 'l' }, l.map((g) => guestNote(g, {}, { end: iconBtn('more', '更多', menu(g)) }))), r.more && h('div.wk-more', { key: 'm' }, btn('更多', stage.run(() => load(true))))];
    }); load();
  });
}
