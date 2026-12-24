// 長按一則訊息：那一則浮起來，上面一排表情，下面六個最常用的動作；其他的收在「更多」。
// 動作從哪來：os/link.js 的 messageExtras 與各擴充的 X.menu（push('名字', 做什麼, { id, icon })）。這裡只管排序與長相。
// 還有兩件跟選單綁在一起的事：編輯自己的訊息（直接在輸入框改）、撤回之後「重新編輯」。
import { h, icon } from '../social/kit.mjs';

export const FACES = ['👍', '❤️', '😂', '😮', '😢', '🙏'];   // 伺服器只收這六個
const TALK = ['text', 'voice', 'asset', 'image', 'sticker', 'bot', 'card'];
// 排前面的先出現；一則訊息沒有的就跳過，前六個放第一頁
const RANK = ['quote', 'ask-same', 'copy', 'forward', 'favorite', 'stk-keep', 'pick', 'recall', 'translate', 'totext', 'edit', 'remind', 'bookmark', 'thread', 'pin', 'correct'];
const rank = (x) => { const i = RANK.indexOf(x.id); return x.id === 'report' ? 99 : i < 0 ? 50 : i; };
const FIRST = 6, FACE_H = 48, GAP = 12;

export default function (X) {
  const { L, S, root, main } = X;
  let open = null;

  async function react(C, m, emoji) {
    const mine = m.reactions?.some((v) => v.mine && v.emoji === emoji);
    try { const next = await L.rpc('react', { p_id: m.id, p_emoji: mine ? null : emoji }); if (S.chat !== C) return; m.reactions = next; X.touch(m); } catch (e) { X.fail(e); }
  }
  X.react = react;

  /** 氣泡的樣子掛在外面幾層上（聊天主題、自己的氣泡、群裡每個人的顏色）：從那一則往外，一層一層照樣包起來，浮起來的那一份才會跟原來一樣 */
  function lift(node, width) {
    const copy = node.cloneNode(true); copy.removeAttribute('tabindex'); copy.style.setProperty('width', width + 'px', 'important'); let out = copy, more = false;
    for (let x = node.parentElement; x && x !== root; x = x.parentElement) {
      const top = x === main || x.classList.contains('so-view'); if (!top && !x.matches('.lk-col, .lk-msg, .cr-list, .gk-own')) continue;
      const n = h('div', { class: x.className.replace(/(^|\s)(hi|picked|in|out|lk-main|v-\S+|lkc-\S+|so-view)(?=\s|$)/g, ' ') }, out, more && h('i', { hidden: true })); more = !!x.nextElementSibling;   // 不是最後一則的，不能長出「最新一則」的裝飾
      if (x.dataset.shape) n.dataset.shape = x.dataset.shape;
      for (const k of x.style) if (k.startsWith('--')) n.style.setProperty(k, x.style.getPropertyValue(k));
      out = n; if (top) break;
    }
    return h('div.lkc-skin', out);
  }

  function present(node, items, { C, m, valid }) {
    open?.close(true);
    const row = node.closest('.lk-msg'), me = row.classList.contains('me'), all = items.filter((x) => !x.hidden).sort((a, b) => rank(a) - rank(b));
    const faces = m.id && TALK.includes(m.kind), first = all.length <= FIRST + 1 ? all : all.slice(0, FIRST), rest = all.slice(first.length);
    if (!all.length) return;
    const R = root.getBoundingClientRect(), k = R.width / root.offsetWidth || 1, W = root.offsetWidth, H = root.offsetHeight, b = node.getBoundingClientRect();
    const x = (b.left - R.left) / k, y = (b.top - R.top) / k, w = b.width / k, tall = b.height / k, width = Math.min(296, W - 24);
    const from = document.activeElement, wide = Math.ceil(w); let down = false, page = 0;   // 進位：少半個像素字就會多折一行
    const card = h('div.lkc-card'), strip = faces && h('div.lkc-faces', { role: 'group', 'aria-label': '表情回應' }, FACES.map((f) => h('button', { 'aria-label': '回應 ' + f, 'aria-pressed': !!m.reactions?.some((v) => v.mine && v.emoji === f), onclick: () => { close(); if (valid()) react(C, m, f); } }, f)));
    const up = h('div.lkc-lift', { 'aria-hidden': 'true', style: { width: wide + 'px' } }, lift(node, wide)); up.firstChild.inert = true;
    const held = h('div.lkc-held', { class: me && 'me', style: me ? { right: Math.max(12, W - x - w) + 'px' } : { left: Math.max(12, Math.min(x, W - 12 - Math.max(width, w))) + 'px' } }, strip, up, card);
    // class 與 open 屬性跟共用的快捷選單一致：外面（測試、返回鍵）認得出「選單開著」
    const el = h('div.lkc-menu.warmth-context', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '訊息選單', tabindex: '-1', style: { '--w': width + 'px' } }, h('div.lkc-dim', { onclick: () => down && close() }), held);
    el.setAttribute('open', '');

    const cell = (a) => h('button', { role: 'menuitem', class: (a.confirm || a.id === 'report') && 'bad', 'aria-label': a.label, onclick: () => (a.confirm ? ask(a) : run(a)) }, icon(a.icon || 'circle', 22), h('span', a.label));
    const run = (a) => { close(); if (a.valid && !a.valid()) { X.toast('這則訊息已經變了'); return; } a.run(a.resolveTarget?.() || node); };
    const paint = () => {
      const list = page ? rest : first;
      card.replaceChildren(h('div.lkc-acts', { role: 'menu' }, list.map(cell)),
        ...(rest.length ? [h('button.lkc-more', { 'aria-expanded': page ? 'true' : 'false', onclick: () => { page = page ? 0 : 1; paint(); place(); card.querySelector('[role=menuitem]').focus({ preventScroll: true }); } }, page ? [icon('chevron-left', 17), '返回'] : ['更多', icon('chevron-right', 17)])] : []));
    };
    /** 收不回來的動作：在同一張卡裡再問一次，預設停在取消 */
    const ask = (a) => {
      const no = h('button', { data: { confirm: 'no' }, onclick: () => { paint(); place(); } }, '取消'), yes = h('button.bad', { data: { confirm: 'ok' }, onclick: () => run(a) }, a.confirmLabel || '確定');
      card.replaceChildren(h('div.lkc-ask', { role: 'alertdialog', 'aria-label': a.label }, h('p', a.confirm), h('div', no, yes))); place(); no.focus({ preventScroll: true });
    };
    const head = faces ? FACE_H + GAP : 0; let at = null;
    const place = () => {
      const ch = card.offsetHeight, room = H - 48 - 30 - head - GAP - ch, lh = Math.max(40, Math.min(tall, room));
      up.style.height = lh + 'px'; up.classList.toggle('cut', lh < tall - 1);
      const top = Math.max(48, Math.min(y - head, H - 30 - (head + lh + GAP + ch)));
      held.style.top = top + 'px'; if (at == null) { at = y - head - top; held.style.setProperty('--from', at + 'px'); }
    };
    function close(now) {
      if (open !== api) return; open = null; main.inert = !!X.over.stage; node.style.visibility = ''; watch.abort();
      el.removeAttribute('open'); el.classList.remove('warmth-context');
      if (now) el.remove(); else { el.classList.add('out'); el.inert = true; setTimeout(() => el.remove(), 170); }
      if (from?.isConnected && root.contains(from) && from !== C.dom?.inp) from.focus({ preventScroll: true });
    }
    const api = open = { close }, watch = new AbortController();
    el.addEventListener('pointerdown', () => { down = true; }, true);
    // 手指還沒放開選單就出現了：放開那一下不算點
    el.addEventListener('click', (e) => { if (!down && e.detail > 0) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('keydown', (e) => {
      const bs = [...el.querySelectorAll('button')], i = bs.indexOf(document.activeElement), go = (n) => bs[(n + bs.length) % bs.length].focus({ preventScroll: true });
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) go(i + 1); else if (e.key === 'ArrowLeft' || e.key === 'Tab') go(i - 1);
      else if (e.key === 'ArrowDown') go(i + 3); else if (e.key === 'ArrowUp') go(i - 3); else return;
      e.preventDefault(); e.stopPropagation();
    });
    for (const ev of ['wos:hidden', 'visibilitychange']) document.addEventListener(ev, () => close(true), { signal: watch.signal });
    window.addEventListener('resize', () => close(true), { signal: watch.signal });
    paint(); root.append(el); place(); main.inert = true; node.style.visibility = 'hidden';
    (from?.matches?.(':focus-visible') && row.contains(from) ? card.querySelector('button') : el).focus({ preventScroll: true });
  }
  X.ext.present = present;
  X.onBack((look) => { if (!open) return null; if (!look) open.close(); return true; });
  X.on('close', () => open?.close(true));
  X.on('changed', () => { /* 選單開著的時候那一則被收回：動作自己會再檢查一次 */ });

  // ---------- 編輯：在輸入框裡改，不另外開面板 ----------
  function stopEdit(C) {
    if (!C.editing) return; const keep = C.beforeEdit || ''; C.editing = null; C.beforeEdit = '';
    if (C.toGuest?.ref) C.reply = C.toGuest.ref.id;   // 點名追問到一半去改別的句子：改完接回原本引用的那一句
    if (C.dom) { C.dom.inp.value = keep; X.draft(C, keep); X.grow(); } X.paintReply(C);
  }
  X.ext.edit = { stop: stopEdit };
  X.menu(({ C, m, push, valid }) => {
    if (m.kind !== 'text' || !X.isMine(m) || m.room !== C.id || m.meta?.to_guest) return;
    push('編輯', async () => {
      if (!await X.uncover(C, m)) return;
      if (!C.editing) C.beforeEdit = C.dom.inp.value;
      C.editing = m; C.reply = null; C.dom.inp.value = m.body; X.grow(); X.paintReply(C);
      C.dom.inp.focus(); try { C.dom.inp.setSelectionRange(m.body.length, m.body.length); } catch { /* 有些瀏覽器不給 */ }
    }, { id: 'edit', icon: 'pencil', valid });
  });
  X.on('quote', (C) => stopEdit(C));
  X.before((C, out) => {
    const m = C.editing; if (!m) return;
    if (out.text === m.body) { stopEdit(C); return false; }
    if (C.saving) return false; C.saving = true;
    X.manage(m.id, 'edit', out.text).then((next) => { if (S.chat !== C) return; Object.assign(m, next); X.touch(m); stopEdit(C); }, X.fail).finally(() => { C.saving = false; });
    return false;
  });

  // ---------- 撤回之後可以把那句話拿回來改（只在這次打開、兩分鐘內） ----------
  X.look((node, m, C) => {
    const said = m.kind === 'system' && C.unsaid?.get(m.meta?.recall); if (!said || Date.now() - new Date(m.at) > 12e4) return;
    node.append(h('button.lkc-redo', { onclick: () => { if (!C.dom) return; stopEdit(C); const inp = C.dom.inp; inp.value = (inp.value ? inp.value + '\n' : '') + said; X.draft(C, inp.value); X.grow(); inp.focus(); } }, '重新編輯'));
  });
}
