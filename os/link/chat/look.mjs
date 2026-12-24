// 訊息上多出來的東西：引用的那一句（誰說的、說了什麼、小圖）、「3 則回覆」、書籤的緞帶、翻譯。
// 都是訊息本來就帶著的資料，不會為了一則訊息另外去問伺服器；只有這幾樣變了，那一則才重做。
// 只有一則回覆時不寫回覆數：那一則自己就引用著原文，兩則以上才算聊起來了（長按還是打得開回覆串）。
import { h, icon, pic, name } from '../../social/kit.mjs';
import { gist, messagePic, sticker } from '../../social/chatkit.mjs';
import { ribbon } from '../../social/bookmarks.mjs';
import { TONGUES } from './translate.mjs';

export default function (X, K) {
  const { S } = X, who = (m) => (m.kind === 'bot' ? m.meta?.name || m.name || '角色' : S.chat?.mem[m.sender] ? X.memName(m.sender) : m.name || '群友');
  const loaded = (C, id) => (id ? C.msgs.find((m) => m.id === id) || C.isle?.msgs.find((m) => m.id === id) : null);
  /** 引用的內容。src：載入過的訊息，或伺服器附的那一句 { id, kind, text, name } */
  function line(src) {
    const t = src.meta || {}, shot = src.kind === 'image' || (src.kind === 'asset' && /^(image\/|$)/.test(t.mime || '') && /^\[圖片\]|^$/.test(src.text || ''));
    const said = src.text != null ? gist(src.kind, src.text) : src.kind === 'sticker' ? sticker(t.id) || '表情' : ['text', 'bot'].includes(src.kind) ? (X.plain ? X.plain(src.body, 80) : X.summary(src)) : src.kind === 'voice' ? [icon('mic', 13), ' ', src.body] : src.kind === 'card' ? t.card?.title || src.body : X.summary(src);
    return [h('span.x', name(who(src), { class: 'so-clip' }), !(shot && src.kind === 'image') && h('span.so-clip2', { 'data-no-hans': '' }, said)), shot && pic(() => messagePic({ id: src.id, kind: src.kind, meta: t }), { key: 'q' + src.id, class: 'th', ratio: 1 })];
  }

  X.salt((m, C) => (C.ch?.on ? (m.n || '') + ',' + (C.ch.marks[m.id] ?? '') + ',' + (C.ch.tr[m.id]?.v || '') : ''));
  X.look((node, m, C) => {
    if (!C.ch?.on || m.kind === 'system') return; const id = m.reply || (m.pending && m.meta?.reply), q = id && [...node.querySelectorAll('.lk-quote[data-a="jump"]')].find((x) => +x.dataset.id === id && !x.classList.contains('lk-directed'));
    if (q) {
      const src = loaded(C, id), from = src && !src.recalled ? src : src ? null : m.ref, prev = C.msgs[(m.id ? C.msgs.indexOf(m) : C.msgs.length) - 1]; q.classList.add('ch-ref');
      if (prev && (prev.id === id || prev.reply === id)) q.classList.add('again');   // 上一則就是原文，或上一則也在回它：留一行就好
      if (from) { q.replaceChildren(...line(from).filter(Boolean)); q.setAttribute('aria-label', '看引用的那一則，' + who(from)); } else if (src || m.ref === null) { q.textContent = '原訊息看不到了'; q.dataset.a = 'noop'; q.disabled = true; }
    }
    const col = node.querySelector('.lk-col'), bub = node.querySelector('.lk-col > [data-menu]'), tail = col?.querySelector(':scope > .lk-st');
    if (m.n > 1) col.insertBefore(h('button.ch-n', { 'data-a': 'ch-thread', data: { id: m.id }, 'aria-label': '看 ' + m.n + ' 則回覆' }, icon('messages', 14), (m.n > 99 ? '99+' : m.n) + ' 則回覆'), tail);
    const ink = C.ch.marks[m.id]; if (ink != null && bub) { bub.classList.add('ch-marked'); bub.append(ribbon(ink)); }
    const tr = C.ch.tr[m.id]; if (tr?.on && bub) bub.append(h('span.ch-tr', { role: 'note', 'aria-label': '翻譯' }, tr.busy ? h('span.w', '翻譯中…') : [h('span', { 'data-no-hans': '', lang: tr.to }, tr.text), h('button.tl', { 'data-a': 'ch-tongue', data: { id: m.id } }, TONGUES[tr.to], icon('chevron-down', 13))]));
    if (m.meta?.silent && X.isMine(m)) col.append(h('small.lk-st.ch-hush', icon('bell-off', 12), '沒有提醒對方'));
    K.pick.dress(node, m);
  });

  // ---------- 正在引用的那一條 ----------
  // link.js 每次都把整條寫成一行字，寫完換成一樣的樣子。跳回最新之後引用的那一則不在載入的範圍裡，改由這裡記著，不會不見
  const bar = () => {
    const C = S.chat, el = C?.dom?.reply; if (!el || !C.ch?.on) return; const m = C.reply ? C.msgs.find((x) => x.id === C.reply && !x.recalled) : null; if (m) C.ch.quote = null; const src = m || C.ch.quote; if (!src) return;
    if (!el.hidden && el.querySelector('.ch-rq') && el.__of === src.id) return;
    el.__of = src.id; el.hidden = false; el.replaceChildren(h('span.so-sr', '引用 · ' + X.summary({ body: '', ...src })), h('span.ch-rq', { 'aria-hidden': 'true' }, line(src)), icon('x', 18));
  };
  X.on('composer', (C) => { new MutationObserver(bar).observe(C.dom.reply, { childList: true, attributes: true, attributeFilter: ['hidden'] }); bar(); });
  X.act('cancel-reply', () => { const C = S.chat; if (!C) return; C.reply = null; if (C.ch) C.ch.quote = null; X.paintReply(C); });
  X.before((C, out) => { const q = C.ch?.quote; if (!q || C.reply) return; out.meta.reply = q.id; C.ch.quote = null; C.dom.reply.hidden = true; });
  K.quote = { bar, keep(C, msgs) { if (!C.reply || msgs.some((m) => m.id === C.reply)) return; const m = C.msgs.find((x) => x.id === C.reply); if (!m || !C.ch) return; C.ch.quote = m; C.reply = null; bar(); } };

  // ---------- 回覆數：有人回就先加一，等一下再跟伺服器對 ----------
  const due = new Set(); let timer = 0;
  X.on('added', (added) => { const C = S.chat; if (!C?.ch?.on) return; for (const m of added) { if (!m.thread) continue; const root = loaded(C, m.thread); if (root) { root.n = (root.n || 0) + 1; due.add(root.id); } } if (!due.size) return; clearTimeout(timer); timer = setTimeout(() => count(C), 1500); });
  async function count(C) {
    const ids = [...due].slice(0, 100); due.clear(); if (S.chat !== C) return;
    try { const d = await X.L.rpc('changes', { p_room: C.id, p_ids: ids }); if (S.chat !== C) return; let moved = false; for (const id of ids) { const m = loaded(C, id); if (m && d[id] && (d[id].n || 0) !== (m.n || 0)) { m.n = d[id].n || 0; moved = true; } } if (moved) X.paintList(); } catch { /* 差一則而已，下一次有變動時會再對 */ }
  }
}
