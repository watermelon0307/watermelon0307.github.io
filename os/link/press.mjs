// 長按（或右鍵、Enter）一則訊息：上面一排表情，下面一格一格的動作。
// 動作由 os/link.js 的 messageActions 和 X.menu(({ C, m, push }) => push('書籤', () => …)) 給，這裡只管畫與鍵盤：
//   { label, run, icon, valid, resolveTarget, hidden, disabled, danger, confirm, confirmLabel, children }，跟 os/context-menu.js 同一份約定。
// 圖示與先後照 LOOK；表裡沒有的排在危險的動作前面。名字超過五個字的放在格子下面，一行一個。
import { h, icon } from '../social/kit.mjs';

const LOOK = [
  ['引用', 'reply'], ['複製', 'copy'], ['複製成純文字', 'copy'], ['看全文', 'book-open'], ['改這條公式', 'sigma'], ['轉發', 'forward'], ['多選', 'list-checks'],
  ['收藏', 'star'], ['書籤', 'bookmark'], ['取消書籤', 'bookmark'], ['提醒', 'bell'], ['翻譯', 'languages'], ['回覆串', 'messages'],
  ['編輯', 'edit'], ['置頂', 'pin'], ['取消置頂', 'pin-off'], ['設為公告', 'megaphone'], ['長截圖', 'scan-line'], ['更正稱呼與口吻', 'wand'], ['加到我的表情包', 'sticker'],
  ['撤回', 'undo'], ['刪除', 'trash'], ['檢舉', 'flag']
], RANK = new Map(LOOK.map(([k], i) => [k, i])), LAST = RANK.get('撤回') - .5, RED = new Set(['撤回', '刪除', '檢舉']);
const rank = (a) => RANK.get(a.label) ?? (a.danger ? LAST + .2 : LAST), glyph = (a) => (/^[a-z-]+$/.test(a.icon || '') ? a.icon : LOOK.find(([k]) => k === a.label)?.[1] || 'sparkles');
let live = null;

export default function (X) {
  X.ext.press = (node, items) => {
    live?.close(); live?.remove();
    const W = window.WOS, same = () => W?.isCurrentProfile?.() !== false, owner = W?.draftOwner?.(), stop = new AbortController(), on = { signal: stop.signal };
    const box = live = W?.ui?.dialog?.('訊息選單') || document.createElement('dialog'); box.className = 'warmth-context lk-press'; box.setAttribute('aria-label', '訊息選單');
    const emo = items.find((a) => a.react), list = items.filter((a) => !a.react && !a.hidden && !a.disabled).sort((a, b) => rank(a) - rank(b));
    const place = () => {
      if (!box.open) return; const v = window.visualViewport, w = v?.width || innerWidth, t = v?.height || innerHeight, at = node.isConnected ? node.getBoundingClientRect() : { left: 8, right: w - 8, top: t / 2, bottom: t / 2 }, bw = box.offsetWidth, bh = box.offsetHeight;
      const below = at.bottom + 12, above = at.top - bh - 12, y = below + bh <= t - 12 ? below : above >= 12 ? above : Math.max(12, Math.min(t - bh - 12, at.top + 12));
      box.style.left = (v?.offsetLeft || 0) + Math.max(8, Math.min(w - bw - 8, node.closest('.lk-msg')?.classList.contains('me') ? at.right - bw : at.left)) + 'px'; box.style.top = (v?.offsetTop || 0) + y + 'px';
    };
    // 已讀、送出成功會整列換掉：能核對身分的動作重新找回那一則，找不回來就不做
    const act = (a) => {
      const target = () => (node.isConnected ? node : a.resolveTarget?.()), ok = () => { const n = target(); return n?.isConnected && !n.closest('[inert]') && same() && owner === W?.draftOwner?.() && (!a.valid || a.valid(n)); };
      const go = () => { box.close(); if (ok()) a.run(target()); else X.toast('這則訊息剛剛變了，再按一次。'); };
      if (!ok()) { box.close(); X.toast('這則訊息剛剛變了，再按一次。'); return; } if (a.children) return draw(a.children, a); if (a.confirm) return ask(a, go); go();
    };
    const cell = (a, wide) => h('button' + (wide ? '.wide' : '') + (a.danger || a.confirm || RED.has(a.label) ? '.bad' : ''), { type: 'button', role: 'menuitem', 'aria-haspopup': a.children ? 'menu' : null, onclick: () => act(a) }, icon(glyph(a)), h('span', a.label));
    function draw(rows, from) {
      const short = from ? [] : rows.filter((a) => a.label.length <= 5), long = from ? rows.filter((a) => !a.hidden && !a.disabled) : rows.filter((a) => a.label.length > 5);
      box.replaceChildren(...[!from && emo && h('div.lk-press-emo', { role: 'group', 'aria-label': '表情回應' }, emo.react.list.map((e) => h('button', { type: 'button', 'aria-pressed': emo.react.mine === e ? 'true' : 'false', 'aria-label': e, onclick: () => { box.close(); if (!emo.valid || emo.valid()) emo.react.pick(e); } }, e))),
        rows.length && h('div.lk-press-box', { role: 'menu' }, from && h('button.wide.from', { type: 'button', role: 'menuitem', onclick: () => draw(list) }, icon('chevron-left'), h('span', from.label)), short.map((a) => cell(a)), long.map((a) => cell(a, true)))].filter(Boolean));
      (box.querySelector('[role=menuitem]') || box.querySelector('button'))?.focus({ preventScroll: true }); place();
    }
    // 收不回來的動作在原地問一次；一開始停在「取消」
    function ask(a, go) {
      const no = h('button', { type: 'button', 'data-confirm': 'no', onclick: () => draw(list) }, '取消'), yes = h('button.yes', { type: 'button', 'data-confirm': 'ok', onclick: go }, a.confirmLabel || a.label);
      box.replaceChildren(h('div.lk-press-ask', { role: 'alertdialog', 'aria-label': a.label }, h('p', a.confirm), h('div', no, yes))); no.focus({ preventScroll: true }); place();
    }
    box.addEventListener('keydown', (e) => {
      const all = [...box.querySelectorAll('button')], i = all.indexOf(document.activeElement); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); box.close(); return; }
      if (!/^(Arrow(Left|Right|Up|Down)|Tab|Home|End)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation();
      const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.shiftKey, line = e.key === 'ArrowUp' || e.key === 'ArrowDown'; let j = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : i;
      if (line) { const at = all[i].getBoundingClientRect(), far = all.filter((b) => { const r = b.getBoundingClientRect(); return back ? r.bottom <= at.top + 4 : r.top >= at.bottom - 4; }); if (!far.length) return; const y = (back ? far.at(-1) : far[0]).getBoundingClientRect().top; j = all.indexOf(far.filter((b) => Math.abs(b.getBoundingClientRect().top - y) < 4).sort((p, q) => Math.abs(p.getBoundingClientRect().left - at.left) - Math.abs(q.getBoundingClientRect().left - at.left))[0]); }
      else if (e.key !== 'Home' && e.key !== 'End') j = (i + (back ? -1 : 1) + all.length) % all.length; all[j]?.focus();
    }, on);
    box.addEventListener('click', (e) => { if (e.target === box) box.close(); }, on);
    box.addEventListener('close', () => { stop.abort(); box.remove(); node.closest('.lk-msg')?.classList.remove('held'); if (live === box) { live = null; if (node.isConnected && document.activeElement === document.body) node.focus({ preventScroll: true }); } });
    for (const t of [window, window.visualViewport]) t?.addEventListener('resize', place, on); document.addEventListener('wos:hidden', () => box.close(), on); addEventListener('pagehide', () => box.close(), on);
    addEventListener('storage', (e) => { if (!e.key || /^(yowen_session|yowen_supabase_auth_v1|yw\.idn)/.test(e.key)) box.close(); }, on);
    node.closest('.lk-msg')?.classList.add('held'); document.body.append(box); box.showModal(); draw(list);
  };
}
