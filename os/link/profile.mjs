// 聊天裡的自我介紹卡與問卷：傳出來的就是那張名片的封面，點了看整張；交換名片直接在這裡回一張。登記方式見 ext.mjs。
import { h, icon, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { purposeName, nameOn } from '../profile/fields.mjs';
await css(import.meta.url, './profile.css');

export default function (X) {
  const seen = new Map();   // 名片編號:版本 → 拿到的卡。同一張在聊天裡出現好幾次只問一次
  const get = (m) => { const c = m.meta.card, k = c.id + ':' + c.rev + ':' + (m.id || ''); if (!seen.has(k)) { const p = rpc('card', { p_id: c.id, p_msg: +m.id || null }); p.catch(() => seen.delete(k)); seen.set(k, p); if (seen.size > 80) seen.delete(seen.keys().next().value); } return seen.get(k); };
  const open = (key, o) => X.over.open((stage) => go(stage, key, o));
  const forget = (id) => { for (const k of [...seen.keys()]) if (k.startsWith(id + ':')) seen.delete(k); };

  X.card('card:profile', (m, C) => {
    const c = m.meta.card, mine = m.pending || X.isMine(m);
    const face = h('span.lpc-face', { style: { '--pa': /^#[0-9a-f]{6}$/i.test(c.look?.accent || '') ? c.look.accent : null } }, h('b', { 'data-no-hans': '' }, c.name));
    const swap = c.swap && h('span.lpc-swap', c.back ? '回贈名片' : c.note || '想交換名片'), acts = h('span.lpc-acts', { hidden: true });
    const box = h('div.lpc-card', { 'data-menu': '1' }, h('button.lpc-open', { 'aria-label': c.name + '的自我介紹卡', onclick: () => open('card', { id: c.id, msg: +m.id || null }) }, face, h('span.lpc-t', h('b.so-clip', c.title || purposeName(c)), !c.title ? null : h('small', '自我介紹卡'))), swap, acts);
    const fill = () => m.id && get(m).then(async (r) => {
      if (r.gone) { box.classList.add('gone'); face.replaceChildren(h('small', '已收回')); return; }
      const { renderCard } = await import('../profile/render.mjs'), el = renderCard(r, { size: 'thumb', width: 198, now: true }); await el.ready(); face.replaceChildren(el); face.classList.add('ok');
      if (c.swap && !c.back && !mine && r.swap?.dir === 'in' && r.swap.id === c.swap) {
        acts.hidden = false; acts.replaceChildren(h('button', { onclick: () => X.over.open(async (stage) => { stage.push((v) => { v.title('交換名片'); v.draw(() => null); }, null, { instant: true }); const { answer } = await import('../profile/swap.mjs'); const x = await answer(stage, { id: c.swap }); if (x) { forget(c.id); acts.hidden = true; } X.over.close(); if (x) C.watcher?.now?.(); }) }, icon('repeat', 16), '回一張'));
      }
    }, () => {});
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fill(); } }, { rootMargin: '300px' }); io.observe(box);
    return box;
  });
  X.card('card:asks', (m) => {
    const c = m.meta.card;
    return h('button.lpc-asks', { 'data-menu': '1', 'aria-label': '問卷「' + c.title + '」', onclick: () => open('asks', { id: c.id, msg: +m.id || null }) }, h('small', '自介問卷・' + c.n + ' 題'), h('b', c.title), h('span.q', c.first), h('span.go', '填寫問卷', icon('chevron-right', 15)));
  });
  X.tool?.({ id: 'mycard', label: '自介卡', icon: 'id-card', page: 2, order: 10, run: async (b, C) => { X.setPanel(''); send(C); } });
  /** 選一張我的名片傳進這個聊天室；＋面板的「名片」也可以叫這一支 */
  const send = X.sendProfile = (C) => X.over.open(async (stage) => {
    stage.push((v) => { v.title('自我介紹卡'); v.draw(() => null); }, null, { instant: true });
    const { pickMine } = await import('../profile/swap.mjs'), p = await pickMine(stage, { title: '傳哪一張', ok: '傳送' });
    if (stage.views.length < 2) X.over.close();
    if (p) X.queue('card', '[自介卡] ' + nameOn(p.card), { card: { t: 'profile', id: p.card.id, name: nameOn(p.card), title: p.card.title, purpose: p.card.purpose, rev: p.card.rev, look: { accent: p.card.look?.accent } } });
  });
}
