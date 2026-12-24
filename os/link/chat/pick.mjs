// 多選：左邊一排圈圈，下面換成可以一起做的事。選的時候訊息不能打開、不能長按，返回鍵或「取消」回到平常的樣子。
import { h, icon, copy, paint } from '../../social/kit.mjs';
import { forwardEach, forwardMerged } from '../../social/chatkit.mjs';

const MOST = 100, EACH = 30;   // 合併一次最多一百則；逐條怕洗版，三十則以上就合併
export default function (X, K) {
  const { S } = X; let on = false, chosen = new Set(), top = null, bar = null;
  const list = () => S.chat?.dom?.list, rows = () => [...(list()?.querySelectorAll('.lk-msg[data-id]') || [])], order = () => [...chosen].sort((a, b) => a - b);
  function dress(node, m) {
    if (!on || !m.id) return; const yes = chosen.has(m.id); node.classList.toggle('ch-on', yes); node.setAttribute('role', 'checkbox'); node.setAttribute('aria-checked', String(yes)); node.tabIndex = 0;
  }
  const undress = (n) => { n.classList.remove('ch-on'); for (const a of ['role', 'aria-checked', 'tabindex']) n.removeAttribute(a); };
  const find = (id) => S.chat?.msgs.find((m) => m.id === id);
  function set(id, yes) {
    if (yes && !chosen.has(id) && chosen.size >= MOST) { K.float.toast('一次最多 ' + MOST + ' 則'); return false; }
    yes ? chosen.add(id) : chosen.delete(id); const n = list()?.querySelector('.lk-msg[data-id="' + id + '"]'), m = find(id); if (n && m) dress(n, m); draw(); return true;
  }
  /** 從選的第一則一路選到畫面上最新的那一則 */
  const rest = () => { const from = order()[0] || 0, all = S.chat.msgs.filter((m) => m.id >= from && !m.recalled && m.kind !== 'system'); for (const m of all) if (!chosen.has(m.id) && !set(m.id, true)) break; };
  const after = async (fn) => { try { if (await fn(order())) stop(); } catch (e) { X.fail(e); } };
  const words = (ids) => ids.map(find).filter((m) => m && ['text', 'bot', 'voice'].includes(m.kind) && m.body).map((m) => (m.kind === 'bot' ? m.meta?.name : X.memName(m.sender)) + '\n' + m.body).join('\n\n');
  const acts = () => { const C = S.chat; return [
    !C.ch.sealed && ['合併轉發', 'messages', (ids) => forwardMerged(K.float, C.id, ids)],
    !C.ch.sealed && ['逐條轉發', 'forward', async (ids) => { if (ids.length <= EACH) return forwardEach(K.float, ids); return (await K.float.confirm({ title: '太多則了', text: '逐條轉發一次最多 ' + EACH + ' 則，要不要合併成一張卡片？', ok: '合併轉發' })) && forwardMerged(K.float, C.id, ids); }],
    !C.ch.sealed && ['收藏', 'star', async (ids) => { await K.menu.save(C, ids); return true; }],
    ['複製', 'copy', async (ids) => { const t = words(ids); if (!t) { K.float.toast('選的都不是文字'); return false; } const ok = await copy(t); K.float.toast(ok ? '複製好了' : '這個瀏覽器不讓複製'); return ok; }],
    K.has('shot-pick') && ['長截圖', 'scan-line', (ids) => { stop(); X.call('shot-pick', ids); }]
  ].filter(Boolean); };
  function draw() {
    if (!on) return; const n = chosen.size;
    paint(top, h('button.c', { key: 'x', onclick: stop }, '取消'), h('b', { key: 'n', 'aria-live': 'polite' }, n ? '選了 ' + n + ' 則' : '選訊息'), h('button.c', { key: 'r', disabled: !n, onclick: rest }, '選到最新'));
    paint(bar, acts().map(([label, glyph, run]) => h('button', { key: label, disabled: !n, onclick: () => after(run) }, icon(glyph, 22), h('span', label))));
  }
  /** 左邊多一排圈，字會重新換行；捲動位置跟著補，正在看的那一則留在原地 */
  function still(fn, id) {
    const b = list(), n = b && ((id && b.querySelector('.lk-msg[data-id="' + id + '"]')) || rows().find((x) => x.getBoundingClientRect().bottom > b.getBoundingClientRect().top + 60)), y = n?.offsetTop, end = b && b.scrollHeight - b.scrollTop - b.clientHeight < 4;
    fn(); if (end) b.scrollTop = b.scrollHeight; else if (n) b.scrollTop += n.offsetTop - y;
  }
  /** 下面那一條比輸入列高多少，訊息就讓出多少：最後一則才不會被蓋住 */
  const fit = () => { const b = list(), over = bar.offsetHeight - (X.main.getBoundingClientRect().bottom - b.parentNode.getBoundingClientRect().bottom); b.style.bottom = over > 0 ? over + 'px' : ''; };
  function start(id) {
    const C = S.chat; if (!C?.ch?.on || on) return; on = K.pick.on = true; chosen = new Set(id ? [id] : []); C.dom.inp.blur(); X.setPanel('');
    top = h('div.ch-top'); bar = h('div.ch-bar', { role: 'toolbar', 'aria-label': '選好之後' }); C.dom.head.after(top); X.main.append(bar); draw();
    still(() => { X.main.classList.add('ch-picking'); fit(); for (const n of rows()) { const m = find(+n.dataset.id); if (m) dress(n, m); } }, id); list().querySelector('.ch-on')?.focus({ preventScroll: true });
  }
  function stop() {
    if (!on) return; on = K.pick.on = false; chosen = new Set(); top.remove(); bar.remove(); still(() => { X.main.classList.remove('ch-picking'); if (list()) list().style.bottom = ''; for (const n of rows()) undress(n); });
    if (S.chat) S.chat.nodes = {};   // 沒在畫面上的那幾則還帶著勾，下次重做
  }
  // 選的時候點哪裡都是選那一則：連結、圖片、卡片都不會打開
  const eat = (e) => { if (!on || !list()?.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); if (e.type !== 'click') return; const n = e.target.closest('.lk-msg[data-id]'); if (n) set(+n.dataset.id, !chosen.has(+n.dataset.id)); };
  X.main.addEventListener('click', eat, true);
  X.main.addEventListener('keydown', (e) => { if (!on) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); } else if ((e.key === ' ' || e.key === 'Enter') && list()?.contains(e.target)) { eat(e); e.target.closest('.lk-msg[data-id]')?.click(); } }, true);
  X.on('composer', () => stop()); X.on('close', () => stop());
  const back = X.over.back; X.over.back = () => { if (on && !K.float.layers.length) { stop(); return true; } return back(); };
  return { on: false, start, stop, dress };
}
