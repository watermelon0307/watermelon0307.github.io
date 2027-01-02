/* 我的 → 桌面與捷徑：挑捷徑（和主畫面「＋」同一個挑選格）、主畫面頂端兩顆按鈕、應用排列、恢復預設
   改排版一律交給開著的主畫面（Home 的 deskApply／deskReset），畫面和存檔才會是同一份。 */
import { T as D, picker, packTip, count, button, el } from '../desk/picker.mjs';

/** 主畫面一直在最底層，從外殼找得到；單獨開這一頁就沒有 */
function home(ctx) {
  try {
    for (const f of ctx.H.host().document.querySelectorAll('iframe')) if (/\/Home\.dc\.html/.test(f.src)) {
      const w = f.contentWindow, I = w && w.WOS && w.WOS.instance && w.WOS.instance();
      if (I && I.deskApply) return I;
    }
  } catch (e) { /* 單獨開這一頁 */ }
  ctx.W.toast(ctx.T('me.shell'));
  return null;
}
export function arrange(ctx) {
  const I = home(ctx);
  if (!I) return;
  ctx.W.host.home();
  setTimeout(() => I.setState({ edit: true }), 420);   // 等回到主畫面的轉場走完，才看得到圖示開始晃
}
function undo(ctx, instance, was) {
  if (home(ctx) !== instance) return;
  if (instance.deskUndo(was) === false) ctx.W.toast(D('changed'));
  sync();
}
/** 確認寫在列的下面，不另外跳視窗 */
export function reset(ctx, row) {
  const old = row.parentNode.querySelector('.me-ask');
  if (old) { old.remove(); return; }
  const box = el('div', 'me-ask'), act = el('div', 'me-act');
  act.append(button('me-btn', D('cancel'), () => box.remove()), button('me-btn p', D('reset.go'), () => {
    const I = home(ctx);
    box.remove();
    if (!I) return;
    const was = I.deskReset();
    sync();
    if (I._deskProblem) return ctx.W.toast(I.deskMessage());
    ctx.snack(D('reset.done'), D('undo'), () => undo(ctx, I, was));
  }));
  box.append(el('p', '', D('reset.ask')), act);
  row.after(box);
  act.lastChild.focus({ preventScroll: true });
  box.scrollIntoView({ block: 'nearest' });
}

let sync = () => {};
export function mount(host, ctx) {
  const { W, H, T } = ctx, M = window.WarmthDesk;
  const card = el('section', 'gc me-desk'), foot = el('footer', 'dk-foot'), note = el('span', 'dk-n');
  card.append(el('h3', '', T('me.d.pick')), el('p', '', T('me.d.tip')));
  const go = button('wk-btn', D('apply'), () => {
    const I = home(ctx);
    if (!I) return;
    const [add, del] = pick.diff(), was = I.deskApply(add, del);
    if (was===false) { note.textContent=I.deskFullText(); return; }
    sync();
    if (I._deskProblem) return W.toast(I.deskMessage());
    ctx.snack(D('done'), D('undo'), () => undo(ctx, I, was));
  });
  const quiet = { W: { toast() {} }, H, T };
  const on = () => { const I = home(quiet); return M.ids(I ? I.state : M.stored() || { L: { pages: [], dock: [] }, F: {}, lib: [] }); };
  const pick = picker(card, on(), (add, del) => { note.textContent = count(add, del); go.disabled = !(add.length + del.length); });
  packTip(pick.box);
  note.textContent = count([], []); go.disabled = true;
  foot.append(note, go); card.append(foot);
  sync = () => pick.sync(on());

  // 宅邸、主題地圖：主畫面頂端兩顆，可以關掉（home-library.js 讀 warmth.home.top）
  const tops = el('div', 'gc'), KEY = 'warmth.home.top';
  for (const [k, id] of [['manor', 'sc_manor'], ['atlas', 'sc_atlas']]) {
    const row = H.line('top-' + k, (M.item(id) || {}).d || 'M4 11l8-7 8 7v9H4z', T('me.d.' + k), T('me.d.top'), null, { box: 1, end: '' });
    row.append(H.knob(T('me.d.' + k), (H.json(KEY) || {})[k] !== 0, (v) => {
      try { localStorage.setItem(KEY, JSON.stringify(Object.assign(H.json(KEY) || {}, { [k]: v ? 1 : 0 }))); return true; } catch (e) { W.toast(T('me.r.nosave')); return false; }
    }));
    tops.append(row);
  }
  host.append(card, tops);
  return {
    show() { const [a, d] = pick.diff(); if (!(a.length + d.length)) sync(); }   // 選到一半離開再回來：不清掉
  };
}
