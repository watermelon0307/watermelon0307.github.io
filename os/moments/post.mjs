// 看一則動態：全文、大圖、留下的東西、全部的留言。
//   openMoment(stage, { id })            通知、聊天裡的卡片、分享連結都開這裡；看不到就說看不到，不說原因
//   openMoment(stage, { id, comment })   從互動來的：把那一則留言標出來；{ say: true } 直接開始寫
import { h, area, avatar, copy, empty, broken, icon, iconBtn, nameOf, name, time, waiting, css } from '../social/kit.mjs';
import { pid, prefs, watch } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { entry, gifts, words } from './entry.mjs';
import * as S from './store.mjs';

export async function openMoment(stage, { id, comment, say } = {}) {
  await css(import.meta.url, './moments.css');
  return stage.push((v) => {
    const KEY = 'draft:said', kept = prefs.peek(KEY); let miss = null, to = null, text = kept?.id === id ? kept.text : '', noted = !!text, key = S.uuid(), lit = comment, asked = !!say, end = false;
    const ear = watch(['moment'], () => S.load(id)), item = entry(stage, id, { mode: 'solo', reply: () => pen()?.focus() }), main = h('div.mo-main', { key: 'main' }, item.el), pen = () => v.el.querySelector('.mo-say textarea');
    const keep = (wait) => { if (!text.trim() && !noted) return; noted = !!text.trim(); prefs.set(KEY, noted ? { id, text } : null, wait); };

    // ---------- 留言 ----------
    const answer = (c) => { to = c.who === pid() ? null : c; foot(); pen()?.focus(); };
    const drop = (c) => S.unsay(id, c.id).then(() => stage.toast('刪掉了', { action: { label: '復原', run: () => S.unsay(id, c.id, true).catch((e) => stage.fail(e)) } }), (e) => stage.fail(e));
    const menu = (c, p) => (e) => stage.menu(e.currentTarget, [
      p.pal && p.talk && c.who !== pid() && { icon: 'reply', label: '回覆', run: () => answer(c) }, { icon: 'copy', label: '複製', run: () => copy(c.text).then((ok) => stage.toast(ok ? '複製好了' : '複製不了，請長按選取')) },
      c.who !== pid() && { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'comment', ref: c.id, user: c.who, name: nameOf(S.person(c.who)) }) }, (c.who === pid() || p.author === pid()) && { icon: 'trash', label: '刪除', bad: true, run: () => drop(c) }]);
    const one = (c, p) => {
      const a = S.person(c.who), can = p.pal && p.talk && c.who !== pid();
      return h('li.mo-c', { key: c.id, id: 'c-' + c.id, class: lit === c.id && 'lit' }, h('button.f', { 'aria-label': nameOf(a) + '的名片', onclick: () => go(stage, 'person', { id: c.who }) }, avatar(a, 34)),
        h('div.x', h('p.t', name(nameOf(a), { class: 'n' }), c.to && h('span', '回覆 ', name(nameOf(S.person(c.to)))), h('time', { datetime: c.at }, time.ago(c.at))), h('p.w', { onclick: can ? (e) => { if (!e.target.closest('a') && !String(getSelection())) answer(c); } : undefined, 'data-no-hans': '' }, words(stage, c.text))), iconBtn('more', '更多', menu(c, p), { class: 'mo-dots' }));
    };
    const talk = (p) => {
      const ask = p.kind === 'ask', left = p.talks - p.said.length;
      return h('section.mo-talk', { key: 'talk', 'aria-label': ask ? '回答' : '留言' }, p.reacts.length > 0 && h('div.mo-all', { key: 'all' }, gifts(p, { size: 26, all: true })),
        left > 0 && h('button.mo-more', { key: 'up', onclick: stage.run(() => S.earlier(id)) }, '更早的 ' + left + ' 則'),
        p.said.length > 0 ? h('ol', { key: 'ol' }, p.said.map((c) => one(c, p))) : p.pal && p.talk && !p.reacts.length && h('p.mo-hush', { key: 'no' }, ask ? '還沒有人回答。' : '還沒有人留言。'));
    };
    const send = stage.run(async () => {
      const t = text.trim(); if (!t) return; await S.say(id, key, t, to?.id); if (!v.alive) return;
      text = ''; to = null; key = S.uuid(); keep(0); end = true; foot(); v.redraw();
    });
    const foot = () => {
      const p = S.post(id); if (!p || !p.pal || p.state) { v.foot(); return; }
      if (!p.talk) { v.foot(h('p.mo-hush.off', { key: 'off' }, '作者關閉了留言')); return; }
      v.foot(h('div.mo-say', { key: 'say' }, to && h('p.to', { key: 'to' }, h('span', '回覆 ', name(nameOf(S.person(to.who)))), iconBtn('x', '不回覆這一則', () => { to = null; foot(); })),
        h('div', { key: 'row' }, area({ key: 'pen', value: text, max: 500, rows: 1, tall: 140, label: p.kind === 'ask' ? '寫回答' : '寫留言', placeholder: p.kind === 'ask' ? '寫下你的回答' : '說點什麼', oninput: (t) => { const had = !!text.trim(); text = t; keep(1200); if (had !== !!t.trim()) foot(); } }), iconBtn('send', '送出', send, { disabled: !text.trim(), class: 'go' }))));
      if (asked) { asked = false; requestAnimationFrame(() => pen()?.focus()); }
    };

    v.title('動態'); v.el.classList.add('mo-solo');
    v.draw(() => {
      const p = S.post(id); if (p) return [main, talk(p)];
      return miss ? (miss.code === 'LINK_NOT_FOUND' ? empty({ icon: 'eye-off', title: '看不到這則動態', text: '可能已經刪掉，或是沒有開放給你看。' }) : broken(miss, () => { miss = null; v.redraw(); load(); })) : waiting();
    });
    const load = async () => { try { await S.load(id); miss = null; } catch (e) { miss = e; if (S.post(id)) { if (e.code !== 'NET') stage.fail(e); return; } } if (v.alive) { v.redraw.now(); foot(); find(); } };
    /** 從互動點進來：捲到那一則留言，亮一下 */
    const find = () => { const el = lit && v.el.querySelector('#c-' + CSS.escape(lit)); if (el) { el.scrollIntoView({ block: 'center' }); setTimeout(() => { lit = null; if (v.alive) v.redraw(); }, 2400); } };
    v.on(S.on((what, x) => { if (x !== id || !v.alive) return; if (what === 'post') { item.redraw.now(); v.redraw.now(); foot(); if (end) { end = false; v.el.querySelector('.mo-talk ol')?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } } if (what === 'gone') { miss = Object.assign(new Error('gone'), { code: 'LINK_NOT_FOUND' }); v.foot(); v.redraw(); } }));
    v.on(ear).on(() => item.stop()).on(() => keep(0)); foot(); load();
  });
}
