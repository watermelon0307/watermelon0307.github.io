// 鍵盤與剪貼簿。編輯文字時一律不搶鍵；處理了的按鍵會 preventDefault，外層 App 的快捷鍵就不會再跑一次。
import { LIVE, isMac } from './input.mjs';
import { boxPatches } from './ops.mjs';
import { plain, endPatches } from './moves.mjs';
import { centerOf, normDeg, round2 } from './geom.mjs';
import { rotateBoxes } from './select.mjs';

export const MIME = 'application/x-chizu-canvas';
const IDLE = 650;                // 方向鍵停多久，就把這一串移動算成一次操作
const TYPING = 'input:not([type=button]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]';

/** 給說明畫面用的快捷鍵清單（mod＝⌘ 或 Ctrl） */
export const SHORTCUTS = [
  { group: '檢視', items: [['space', '按住再拖曳：平移'], ['mod+0', '100%'], ['mod+=', '放大'], ['mod+-', '縮小'], ['shift+1', '看全部'], ['shift+2', '看選取的']] },
  { group: '走訪', items: [['tab', '下一個節點'], ['shift+tab', '上一個節點'], ['alt+↑ ↓ ← →', '往那個方向的節點'], ['enter', '編輯或打開'], ['shift+f10', '選單'], ['esc', '取消、離開群組、取消選取']] },
  { group: '編輯', items: [['mod+z', '復原'], ['mod+shift+z', '重做'], ['mod+c', '複製'], ['mod+x', '剪下'], ['mod+v', '貼上'], ['mod+d', '再來一份'], ['delete', '刪除'], ['mod+a', '全選']] },
  { group: '移動與大小', items: [['↑ ↓ ← →', '移動 1（按住 Shift 是 10）'], ['mod+↑ ↓ ← →', '改大小'], [',', '左轉 15 度（Shift 是 1 度）'], ['.', '右轉 15 度（Shift 是 1 度）'], ['shift+h', '左右翻轉'], ['shift+v', '上下翻轉']] },
  { group: '整理', items: [['mod+g', '群組'], ['mod+shift+g', '解散群組'], ['mod+shift+l', '鎖定或解鎖'], ['mod+]', '往上一層'], ['mod+[', '往下一層'], [']', '移到最上層'], ['[', '移到最底層'], ['alt+a', '靠左對齊'], ['alt+h', '水平置中'], ['alt+d', '靠右對齊'], ['alt+w', '靠上對齊'], ['alt+v', '垂直置中'], ['alt+s', '靠下對齊'], ['alt+shift+h', '水平等距'], ['alt+shift+v', '垂直等距'], ['alt+shift+t', '自動整理']] },
  { group: '工具', items: [['v', '選取'], ['h', '平移'], ['p', '筆'], ['e', '橡皮擦'], ['l', '套索'], ['c', '連線'], ['t', '文字'], ['n', '便利貼'], ['r', '矩形'], ['o', '圓形']] }
];

const FIXED = { BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', NumpadAdd: '=', NumpadSubtract: '-', Comma: ',', Period: '.', Space: 'space' };
const DIR = { ArrowLeft: [-1, 0, 'left'], ArrowRight: [1, 0, 'right'], ArrowUp: [0, -1, 'up'], ArrowDown: [0, 1, 'down'] };

// 用鍵的位置認字母：輸入法停在注音時 e.key 是「ㄒ」，Mac 按著 Option 會變成特殊符號
function keyName(e) {
  const c = e.code || '', letter = /^Key([A-Z])$/.exec(c), digit = /^(?:Digit|Numpad)(\d)$/.exec(c), plain1 = /^[a-z]$/i.test(e.key);
  if (digit) return digit[1];
  if (FIXED[c]) return FIXED[c];
  if (plain1 && !e.altKey) return e.key.toLowerCase();
  if (letter) return letter[1].toLowerCase();
  return e.key.length === 1 ? e.key.toLowerCase() : e.key;
}
const comboOf = (e) => [(isMac() ? e.metaKey : e.ctrlKey) && 'mod', e.altKey && 'alt', e.shiftKey && 'shift', keyName(e)].filter(Boolean).join('+');

const shape = (name) => (s) => s.setTool('shape', { shape: name });
// 工具鍵：使用端用不到的可以用 hotkeys:false 全部關掉
const TOOLS = {
  v: (s) => s.setTool('select'), h: (s) => s.setTool('hand'), p: (s) => s.setTool('pen'), e: (s) => s.setTool('eraser'), l: (s) => s.setTool('lasso'), t: (s) => s.setTool('text'),
  c: (s) => s.startConnect(), n: (s) => s.setTool('shape', { node: { type: 'sticky', edit: true } }), r: shape('rect'), o: shape('ellipse')
};
const EDITS = {
  Delete: (s) => s.remove(), Backspace: (s) => s.remove(),
  'mod+a': (s) => s.selectAll(), 'mod+d': (s) => s.duplicate(), 'mod+g': (s) => s.group(), 'mod+shift+g': (s) => s.ungroup(), 'mod+shift+l': (s) => s.lock(),
  'mod+]': (s) => s.order('forward'), 'mod+[': (s) => s.order('backward'), ']': (s) => s.order('front'), '[': (s) => s.order('back'), 'mod+shift+]': (s) => s.order('front'), 'mod+shift+[': (s) => s.order('back'),
  'alt+a': (s) => s.align('left'), 'alt+h': (s) => s.align('center'), 'alt+d': (s) => s.align('right'), 'alt+w': (s) => s.align('top'), 'alt+v': (s) => s.align('middle'), 'alt+s': (s) => s.align('bottom'),
  'alt+shift+h': (s) => s.distribute('x'), 'alt+shift+v': (s) => s.distribute('y'), 'alt+shift+t': (s) => s.tidy('grid'),
  'shift+h': (s) => s.flip('x'), 'shift+v': (s) => s.flip('y'),
  ',': (s, k) => k.turn(-15), '.': (s, k) => k.turn(15), 'shift+,': (s, k) => k.turn(-1), 'shift+.': (s, k) => k.turn(1)
};
const VIEWS = {
  space: (s) => { if (s.input.space) return; s.input.setSpace(true); },
  'mod+z': (s) => s.step('undo'), 'mod+shift+z': (s) => s.step('redo'), 'mod+y': (s) => s.step('redo'),
  'mod+0': (s) => s.zoomTo(1), 'mod+=': (s) => s.zoomStep(1), 'mod+shift+=': (s) => s.zoomStep(1), 'mod+-': (s) => s.zoomStep(-1), 'shift+1': (s) => s.fit(), 'shift+2': (s) => (s.sel.size ? s.fit([...s.sel], { maxZoom: 2 }) : s.fit()),
  Enter: (s, k) => k.enter(), F2: (s, k) => k.enter(), Escape: (s, k) => k.escape(),
  Tab: (s, k) => k.walk(1), 'shift+Tab': (s, k) => k.walk(-1),
  ContextMenu: (s, k) => k.menu(), 'shift+F10': (s, k) => k.menu()
};

export class Keys {
  constructor(s) {
    this.s = s; this.walking = false; this.nudging = null;
    const { root } = s, on = (el, name, fn, opts) => { el.addEventListener(name, fn, opts); s.off.push(() => el.removeEventListener(name, fn, opts)); };
    // Tab 走到最後一個節點時，先把焦點放到這裡，瀏覽器接著就會走到畫布外面的下一個元件
    this.end = document.createElement('span');
    this.end.tabIndex = -1; this.end.className = 'cv-end'; root.append(this.end);
    if (s.opts.page) on(document, 'keydown', this.fromPage, { capture: true });
    on(root, 'keydown', this.down); on(root, 'keyup', this.up); on(root, 'pointerdown', () => { this.walking = false; this.settle(); }, { capture: true });
    // 複製貼上要聽 document：沒有選到文字時，各家瀏覽器把事件發在不同的元素上
    for (const name of ['copy', 'cut', 'paste']) on(document, name, this[name]);
    // Safari 要先攔下 before 事件，沒有選到文字時才會真的發出 copy／paste
    for (const name of ['beforecopy', 'beforecut', 'beforepaste']) on(document, name, (e) => { if (this.mine()) e.preventDefault(); });
  }

  // 現在鍵盤是不是歸畫布管
  mine() { const a = document.activeElement, { root, edit } = this.s; return !edit && !!a && root.contains(a) && !a.closest('.cv-ui') && !a.closest(TYPING); }

  // 整頁就是這張畫布（opts.page）而焦點還沒進來：把按鍵轉給畫布。Tab 留給瀏覽器，才走得到標題和側欄
  fromPage = (e) => {
    const { s } = this, { root } = s, at = e.target, combo = comboOf(e);
    if (e.defaultPrevented || e.isComposing || s.edit || !this.loose(at, combo) || /^(Tab|Control|Shift|Alt|Meta|CapsLock|F\d+)$/.test(e.key) || !s.opts.page()) return;
    if (/^mod\+[cx]$/.test(combo) && String(getSelection())) return;                                   // 選了頁面上的字，是要複製那些字
    const back = combo === 'mod+z', again = combo === 'mod+shift+z' || combo === 'mod+y'; if ((back || again) && !s.history?.[back ? 'canUndo' : 'canRedo']) return; // 畫布自己沒有可以復原的，交給整個 App
    root.focus({ preventScroll: true, focusVisible: false }); const copy = new KeyboardEvent('keydown', e); root.dispatchEvent(copy); if (copy.defaultPrevented) { e.preventDefault(); e.stopPropagation(); }
  };
  // 焦點沒有落在任何東西上；或剛按過這一頁工具列的按鈕，按的又是按鈕用不到的鍵
  loose(at, combo) {
    const { root } = this.s; if (at === document.body || at === document.documentElement || (at.contains(root) && at !== root)) return true;
    return !!at.closest('button') && !!at.closest('[role=toolbar]')?.parentElement?.closest('.sh-cell, body')?.contains(root) && !!root.closest('.sh-cell, body') && /^(mod\+.+|Delete|Backspace)$/.test(combo);
  }

  down = (e) => {
    const { s } = this;
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.target.closest('.cv-ui')) return;
    if (s.input.gesture) return this.during(e);
    if (s.edit || e.target.closest(TYPING)) return this.whileTyping(e);
    // 節點裡的按鈕、連結自己要用的鍵
    if (e.target !== s.root && e.target.closest(LIVE) && ['Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    if (s.mode?.key(e)) { e.preventDefault(); s.invalidate(); return; }
    if (this.run(e)) e.preventDefault();
  };
  run(e) {
    const { s } = this, combo = comboOf(e);
    if (DIR[e.key]) return this.arrow(e, combo);
    const fn = VIEWS[combo] || (!s.locked && EDITS[combo]) || (s.opts.hotkeys && (!s.locked || combo === 'v' || combo === 'h') && TOOLS[combo]);
    if (!fn) return this.copyFallback(combo);
    if (e.repeat && ['mod+d', 'mod+g', 'Enter'].includes(combo)) return true;
    if (combo !== 'space') this.settle();
    return fn(s, this) !== false;
  }

  // 拖曳途中按下 Shift、Alt、⌘：手沒動也要馬上反應；Esc 取消這次操作
  during(e) {
    const { input } = this.s;
    if (e.key === 'Escape') { e.preventDefault(); input.cancel(); return; }
    if (e.key === 'Alt') e.preventDefault();               // Windows 按 Alt 會跳去選單列
    input.modifiers(e);
  }
  // 編輯中只收「結束編輯」：Esc 和 ⌘／Ctrl＋Enter 都會存下來，要反悔再按復原
  whileTyping(e) {
    const { s } = this, combo = comboOf(e);
    if (e.key !== 'Escape' && combo !== 'mod+Enter' && !(e.key === 'Tab' && s.edit?.field)) return;
    if (!s.edit) { if (e.key === 'Escape') { e.preventDefault(); s.root.focus({ preventScroll: true }); } return; }
    e.preventDefault();
    const { id } = s.edit;
    s.finishEdit(true);
    this.walking = true;
    if (s.model.get(id)) s.focusNode(id); else s.root.focus({ preventScroll: true });
    if (e.key === 'Tab') this.walk(e.shiftKey ? -1 : 1);
  }
  up = (e) => {
    if (e.key === ' ' || e.code === 'Space') this.s.input.setSpace(false);
    if (this.s.input.gesture) this.s.input.modifiers(e);
    if (DIR[e.key]) { clearTimeout(this.idle); this.idle = setTimeout(() => this.settle(), 160); }
  };

  // ——— 方向鍵 ———
  arrow(e, combo) {
    const { s } = this, [x, y, dir] = DIR[e.key], mods = combo.split('+').slice(0, -1), has = (m) => mods.includes(m);
    if (has('alt') && !has('mod')) { this.walking = true; this.settle(); return s.focusToward(dir); }
    if (has('alt')) return false;
    if (!s.sel.size && !s.edgeSel.size) { s.cam.stop(); s.cam.panBy(-x * (has('shift') ? 200 : 60), -y * (has('shift') ? 200 : 60)); s.invalidate(); return true; }
    if (has('mod')) this.grow(x, y, has('shift') ? 10 : 1); else this.nudge(x, y, has('shift') ? 10 : 1);
    return true;
  }
  nudge(x, y, k) {
    const { s } = this, grid = s.opts.snap.grid, unit = grid ? (typeof grid === 'number' ? grid : s.opts.grid?.size || 24) : 1;
    let n = this.nudging;
    if (n?.kind !== 'move') {
      this.settle();
      const ids = s.model.expand(s.movable()), loose = s.locked ? [] : [...s.edgeSel].map((id) => s.model.edge(id)).filter((e) => e && !e.locked && (!e.from.node || !e.to.node));
      if (!ids.length && !loose.length) { if (s.sel.size) s.say('這個節點鎖住了，先解鎖才能移動'); return; }
      n = this.nudging = { kind: 'move', dx: 0, dy: 0, from: new Map(ids.map((id) => [id, plain(s.model.box(id))])), loose };
      s.startLive(ids); for (const e of loose) s.liveEdges.add(e.id);
    }
    n.dx += x * unit * k; n.dy += y * unit * k;
    const by = (p) => ({ x: round2(p.x + n.dx), y: round2(p.y + n.dy) });
    n.boxes = new Map([...n.from].map(([id, b]) => [id, { ...b, ...by(b) }]));
    n.ends = new Map(n.loose.map((e) => [e.id, { ...(e.from.node ? {} : { from: by(e.from) }), ...(e.to.node ? {} : { to: by(e.to) }) }]));
    s.liveEnds = n.ends;
    this.show(n.boxes);
  }
  grow(x, y, k) {
    const { s } = this, ids = s.movable().filter((id) => s.model.get(id).type !== 'group' && s.typeOf(s.model.get(id)).resize !== 'none');
    let n = this.nudging;
    if (n?.kind !== 'size') { this.settle(); if (!ids.length) return; n = this.nudging = { kind: 'size', dx: 0, dy: 0, from: new Map(ids.map((id) => [id, plain(s.model.box(id))])) }; s.startLive(ids); }
    n.dx += x * k; n.dy += y * k;
    n.boxes = new Map([...n.from].map(([id, b]) => {
      const t = s.typeOf(s.model.get(id)), w = Math.max(Math.min(t.minW, b.w), Math.min(t.maxW, b.w + n.dx)), h = t.resize === 'x' ? b.h : Math.max(Math.min(t.minH, b.h), Math.min(t.maxH, b.h + n.dy));
      return [id, { ...b, w: t.ratio ? Math.max(w, 1) : w, h: t.ratio ? (b.h * Math.max(w, 1)) / b.w : h, ...(t.resize === 'x' ? { wrap: true } : {}) }];
    }));
    this.show(n.boxes);
  }
  show(boxes) { this.s.preview(boxes); clearTimeout(this.idle); this.idle = setTimeout(() => this.settle(), IDLE); }
  /** 把還沒送出的方向鍵移動結算成一次操作（別的操作要開始前也會先呼叫） */
  settle() {
    const n = this.nudging, { s } = this;
    if (!n) return;
    clearTimeout(this.idle); this.nudging = null;
    const patches = n.kind === 'size' ? s.scaled(n.boxes) : [...boxPatches(s.model, n.boxes), ...endPatches(n.ends)];
    s.liveEnds = null; s.endLive();
    s.commit(patches, n.kind === 'size' ? '調整大小' : '移動');
  }
  // 節點被別台裝置刪掉時：丟掉還沒送出的移動
  drop() { clearTimeout(this.idle); this.nudging = null; }
  turn(deg) {
    const { s } = this, units = s.movable();
    if (!units.length || !s.canRotate()) return false;
    const items = s.model.expand(units).map((id) => ({ id, box: plain(s.model.box(id)) })), frame = s.selectionBox();
    s.commit(boxPatches(s.model, rotateBoxes(items, centerOf(frame), deg)), '旋轉');
    if (items.length === 1) s.say(`${Math.round(normDeg(s.model.get(items[0].id).rot))} 度`);
    return true;
  }

  // ——— 走訪、編輯、離開 ———
  walk(step) {
    const { s } = this, order = s.tabOrder(), on = document.activeElement?.closest?.('.cv-node')?.dataset.id, picked = s.model.expand([...s.sel])[0], at = order.indexOf(s.focusId || on || picked);
    const next = at < 0 ? (step > 0 ? 0 : -1) : at + step;
    this.walking = true;
    if (!order.length || next >= order.length || next < 0) {
      s.focusId = null;
      if (next < 0) { if (document.activeElement === s.root) return false; s.root.focus({ preventScroll: true }); return order.length > 0 && at >= 0 ? false : true; }
      this.end.focus({ preventScroll: true });
      return false;
    }
    s.focusNode(order[next], { select: s.tool.name !== 'connect' });
    if (s.tool.name === 'connect') s.say(s.titleOf(s.model.get(order[next])));
    return true;
  }
  enter() {
    const { s } = this, { name } = s.tool, focus = s.focusId && s.model.get(s.focusId) ? s.focusId : null;
    this.walking = true;
    if (name === 'connect') { const id = focus || [...s.sel][0]; if (id) s.pickLink({ node: id }); return !!id; }
    if (name === 'text' || name === 'shape') return this.place(name);
    if (s.sel.size === 1) { s.activate([...s.sel][0]); return true; }
    if (!s.sel.size && s.edgeSel.size === 1) return s.links.editLabel([...s.edgeSel][0]);
    if (focus) { s.select([focus], { exact: true }); return true; }
    return false;
  }
  // 拿著文字或形狀工具按 Enter：放一個在畫面中間，不用滑鼠也能新增
  place(name) {
    const { s } = this, { tool } = s, raw = name === 'text' ? { type: 'text', data: { text: '', autoW: true }, style: { ...tool.style } } : tool.node || { type: 'shape', data: { shape: tool.shape || 'rect', text: '' }, style: tool.style || {} };
    s.toolDone();
    s.addNodes([raw], { edit: s.typeByName(raw.type).editable });
    return true;
  }
  escape() {
    const { s } = this;
    if (s.links.dropPending()) return true;
    if (s.linkFrom) { s.linkFrom = null; s.say('取消連線'); s.invalidate(); return true; }
    if (s.mode) { s.endMode(false); return true; }
    if (s.tool.name !== 'select') { s.setTool('select'); return true; }
    if (s.scope) { const up = s.scope; s.scope = s.model.get(up)?.groupId || null; s.select([up]); return true; }
    if (s.sel.size || s.edgeSel.size) { s.clear(); return true; }
    return false;
  }
  menu() { const { s } = this; if (!s.opts.onContext) return false; s.input.rightAt = performance.now() + 800; s.openContextByKey(); return true; }

  // ——— 剪貼簿 ———
  // 有些瀏覽器在沒選到文字時不發 copy 事件：等一下下，沒來就用自己的
  copyFallback(combo) {
    const act = { 'mod+c': 'copy', 'mod+x': 'cut' }[combo];
    if (act) { clearTimeout(this.waitCopy); this.waitCopy = setTimeout(() => { if (this.mine()) this.s[act](); }, 80); }
    return false;
  }
  copy = (e) => {
    if (!this.mine() || e.defaultPrevented) return;
    clearTimeout(this.waitCopy);
    if (this.s.copy()) this.write(e);
  };
  cut = (e) => {
    if (!this.mine() || e.defaultPrevented) return;
    clearTimeout(this.waitCopy);
    if (this.s.locked ? this.s.copy() : this.s.cut()) this.write(e);
  };
  write(e) {
    const { payload, text } = this.s.clipboard;
    e.preventDefault();
    try { e.clipboardData.setData('text/plain', text || ' '); e.clipboardData.setData(MIME, JSON.stringify(payload)); } catch { /* 寫不進系統剪貼簿，同一頁裡還是貼得上 */ }
  }
  paste = (e) => {
    const { s } = this;
    if (!this.mine() || e.defaultPrevented || s.locked) return;
    const dt = e.clipboardData, own = this.payloadIn(dt), { payload, text } = s.clipboard;
    if (own) { e.preventDefault(); s.paste(own); return; }
    // 有的瀏覽器會丟掉自訂格式：文字和剛剛複製的一樣，就當作是貼畫布的內容
    if (payload && text && !dt?.files?.length && dt?.getData('text/plain').trim() === text.trim()) { e.preventDefault(); s.paste(payload); return; }
    if (!s.opts.onDropExternal) return;
    e.preventDefault();
    const ev = s.input.last, over = ev?.type === 'mouse' && !this.walking && ev.x > 0 && ev.y > 0 && ev.x < s.cam.w && ev.y < s.cam.h, p = over ? ev.p : s.cam.toWorld(s.cam.w / 2, s.cam.h / 2), at = s.cam.toScreen(p.x, p.y);
    s.call('onDropExternal', dt, { x: p.x, y: p.y }, { node: null, clientX: s.input.rect.left + at.x, clientY: s.input.rect.top + at.y, from: 'paste' });
  };
  payloadIn(dt) {
    try { const p = JSON.parse(dt?.getData(MIME) || 'null'); return p?.kind === 'chizu/canvas' && Array.isArray(p.nodes) ? p : null; } catch { return null; }
  }
}
