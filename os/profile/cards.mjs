// 我的名片：像一手牌攤開，左右滑著看。做新的先選用途，每一種用途有自己的版型和欄位。
//   openCards(stage, { create })   create＝用途（daily watch game oc rp cos work read blank）：直接做一張新的；true＝先選用途
import { h, icon, btn, iconBtn, css, waiting, broken, tag } from '../social/kit.mjs';
import { watch } from '../social/net.mjs';
import { audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import { cardBox } from './cards/art.mjs';
import { makeFan } from './cards/fan.mjs';
import { PURPOSES, purposeOf } from './cards/words.mjs';
import { STARTS } from './cards/starts.mjs';
import { openShare } from './cards/send.mjs';
import * as my from './cards/store.mjs';

const sample = (id) => { const s = STARTS[id], [template, ink] = PURPOSES[id].look; return { ...s, purpose: id, template, ink, at: '2026-01-01T04:00:00Z' }; };
/** 選用途：每一種用自己的版型畫一張樣張 */
const starts = (onpick, w) => h('div.pc-starts', { key: 'starts' }, Object.entries(PURPOSES).map(([id, p]) => h('button.pc-start', { key: id, onclick: () => onpick(id) }, h('span.pc-start-c', cardBox(sample(id), { w, h: w * 1.42, mini: true, class: 'pc-lift', key: 'c' })), h('b', p.name))));
const wideOf = (v) => v.el.clientWidth > 640;
/** 還沒存進去的新名片直接交給編輯頁：什麼都沒改就離開，不會多出一張空的 */
async function make(stage, purpose, o) { const { openCardEdit } = await import('./cardedit.mjs'); return openCardEdit(stage, { fresh: typeof purpose === 'string' ? my.start(purpose) : purpose, ...o }); }
function openStarts(stage) { return stage.push((v) => { v.title('新名片'); v.draw(() => starts((id) => make(stage, id, { replace: true }), wideOf(v) ? 168 : 154)); }); }

export async function openCards(stage, { create } = {}) {
  await css(import.meta.url, './cards.css');
  let d = my.peek(), error = null, at = 0;
  const view = stage.push((v) => {
    v.el.classList.add('pc-view'); const list = () => d?.cards || [], cur = () => list()[at];
    const fan = makeFan({ onturn: (i) => { at = i; v.redraw(); }, onopen: (i) => { const c = list()[i]; if (!c) plus(); else if (c.ver) go(stage, 'card', { id: c.id }); else make(stage, c); } }); v.on(fan.stop);
    const take = (x, id) => { d = x; const i = id ? list().findIndex((c) => c.id === id) : at; at = Math.max(0, Math.min(list().length - 1, i < 0 ? at : i)); fan.show(list(), at); v.redraw(); };
    const load = async () => { const id = cur()?.id; try { await my.load((x, old, e) => { error = e || null; if (v.alive) take(x, id); }); } catch (e) { error = e; if (v.alive) v.redraw(); } };
    const plus = () => { if (list().length >= (d?.max || 20)) { stage.toast('最多 ' + (d?.max || 20) + ' 張，先刪掉不用的'); return; } openStarts(stage); };
    /** 離線時做的那一張還沒有存到：先存好再往下做 */
    const sure = async () => { if (cur().ver) return; const id = cur().id; await my.catchUp(); take(my.peek(), id); if (!cur().ver) throw new Error('這張還沒存到雲端，連上網路再試一次。'); };
    const share = stage.run(async () => { await sure(); await openShare(stage, cur(), { mine: true, onchange: () => take(my.peek(), cur()?.id) }); });
    const twin = stage.run(async () => { await sure(); const c = await my.twin(cur()); take(my.peek(), c.id); stage.toast('複製好了'); });
    const first = stage.run(async () => { await sure(); await my.save(cur().id, { main: true }); take(my.peek(), cur().id); stage.toast('主頁和聊天室會先用這一張'); });
    const drop = stage.run(async () => {
      const { id, ver } = cur(), kept = my.draftOf(id); if (!ver) { my.setDraft(id, null); take(my.peek()); stage.toast('刪掉了', { action: { label: '復原', run: () => { my.setDraft(id, kept); take(my.peek(), id); } } }); return; }
      await my.drop(id); take(my.peek()); stage.toast('刪掉了', { action: { label: '復原', run: stage.run(async () => { await my.restore(id); take(my.peek(), id); }) } });
    });
    const more = (e) => stage.menu(e.currentTarget, [!cur().main && { icon: 'star', label: '設為主名片', run: first }, { icon: 'copy', label: '複製一張', run: twin, disabled: list().length >= (d.max || 20) }, '-', { icon: 'trash', label: '刪除', bad: true, run: drop }]);

    v.title('我的名片');
    v.right(iconBtn('bookmark', '名片夾', () => go(stage, 'kept')), iconBtn('plus', '新名片', () => plus()));
    v.draw(() => {
      const n = list().length, c = cur();
      v.title(n ? '我的名片' : '新名片', { sub: n > 1 && c ? at + 1 + ' / ' + n : '' });
      if (!d) { v.foot(); return error ? broken(error, load) : waiting(); }
      if (!n) { v.foot(); return [h('p.pc-lead', { key: 'lead' }, '選一種用途，之後都能改'), starts((id) => make(stage, id), wideOf(v) ? 168 : 154)]; }
      v.foot(c && [iconBtn('more', '更多', more, { class: 'fit' }), btn('編輯', () => (c.ver ? go(stage, 'cardedit', { id: c.id }) : make(stage, c)), { icon: 'edit' }), btn('分享', share, { kind: 'main', icon: 'share' })]);
      return h('div.pc-hand', { key: 'hand' }, fan.el, h('div.pc-cap', { key: 'cap' }, c ? [h('h2', purposeOf(c.purpose).name, c.main && tag('主名片')), h('p', h('span', icon(c.ver ? audienceIcon(c) : 'cloud', 15), !c.ver ? '還沒存到雲端' : c.hidden ? '檢查中，暫時收起' : audienceText(c)), c.keeps > 0 && h('span', icon('bookmark', 15), '被收藏 ' + c.keeps + ' 次'))] : [h('h2', '再做一張'), h('p', '換一種用途，換一種樣子')]));
    });
    if (d) fan.show(d.cards, 0);
    load(); my.catchUp().then(() => v.alive && take(my.peek(), cur()?.id)).catch(() => {}); v.on(watch(['home'], load).stop); v.onShow(() => { const id = cur()?.id; if (my.peek()) take(my.peek(), my.last.id || id); my.last.id = ''; load(); });
  });
  if (create) { if (PURPOSES[create]) make(stage, create); else openStarts(stage); }
  return view;
}
