// 心智圖元件：看、改、拖、收合、換結構與造型、匯出。存的是縮排大綱（見 outline.mjs），所以筆記裡就是一段看得懂的文字。
//
//   import { MindMap, outlineToTree, treeToOutline, mindToSvg } from '…/graph/mind.mjs';
//   html`<${MindMap} value=${大綱文字} onChange=${(文字) => 存起來} options=${{ structure: 'both', look: 'soft' }} handle=${ref} />`
//   元件會填滿外層容器，外層要有高度（建議至少 320px）。樣式檔（graph.css）會自己載入。
//
//   value　大綱文字，或根節點物件 { id?, text, children, color?, icon?, note?, link?, done?, side?, collapsed? }。給什麼就回什麼
//   onChange(next, { tree, outline })　每次改完就叫（打字是離開那個節點才算一次）。沒有接回 value 也能用，元件自己記得
//   options（全部可省略）：
//     structure 'both' 左右|'right'|'left'|'org' 組織圖|'up'|'radial' 放射|'fishbone' 魚骨|'timeline' 時間軸　　look 'soft' 柔色|'card' 卡片|'line' 底線|'bubble' 湯圓|'hand' 手寫|'box' 方格
//     tones 'branch' 每個分支一色|'one' 只用一色　　spacing 0.7–1.8　　textScale 字的倍率　　wheel 'pan'|'zoom'（按住 ⌘／Ctrl 或觸控板捏合一定是縮放）
//     embed 嵌在長頁面裡：滾輪與直向滑動留給頁面，工具列選到節點才出現　　tools:false 不要工具列
//   onOptions(patch)　使用者換了結構、造型…　　readOnly　只能看、收合、點連結　　title　匯出的檔名（預設用中心主題）　　label　給螢幕報讀的名稱
//   onLink(link, node)　點連結；不給的話網址會開新分頁，[[筆記]] 要靠呼叫端打開　　children 疊在圖上面
//   handle（useRef() 或函式）拿到的方法見下面 makeApi。離開頁面前叫一次 handle.current.commit()，正在打的字才會存進去（元件被拿掉時會自己叫）。
//
//   按鍵：Tab 子節點、Enter 同層、Shift+Enter 插在前面、F2 或直接打字修改、Shift+Tab 升一層、Alt+方向鍵 搬動、空白鍵 收合、Delete 刪除、⌘Z 復原、⌘C／⌘X／⌘V 用大綱文字複製貼上
//   手機：點一下選到，再點一下改字；長按拿起來搬，長按不動是選單
import { html, useEffect, useLayoutEffect, useRef, useState, useId } from '../core/lib.mjs';
import { Icon, cls, useStyles, useOptions, giveHandle } from './base.mjs';
import { MindEditor } from './mind-editor.mjs';
import { MindStage } from './mind-stage.mjs';
import { outlineToTree, treeToOutline } from './outline.mjs';
import { find, count, plain } from './mind-ops.mjs';
import { buildMap, newMemo, still } from './mind-draw.mjs';
import { readTheme, needHand } from './theme.mjs';
import { css } from './color.mjs';
import { SvgPen, download, fileName, loadIcons } from './pen.mjs';
import { Tool, Item, Panel, StructurePanel, LookPanel, StylePanel, NotePanel, OutlineBox, MOD, ALT } from './mind-tools.mjs';
export { outlineToTree, treeToOutline } from './outline.mjs';
export { LOOKS, STRUCTURE_NAME } from './mind-draw.mjs';

const DEFAULTS = { structure: 'both', look: 'soft', tones: 'branch', spacing: 1, textScale: 1, wheel: 'pan' };
const read = (value, prev) => (value && typeof value === 'object' ? withIds(value) : outlineToTree(value ?? '', { prev }));
function withIds(n, used = { i: 0, seen: new Set() }) { let id = n.id; if (id === undefined || used.seen.has(id)) do id = 'k' + used.i++; while (used.seen.has(id)); used.seen.add(id); return { ...n, id, text: String(n.text ?? ''), children: (n.children || []).map((k) => withIds(k, used)) }; }

export function MindMap(props) {
  const { value, readOnly = false, handle, label, children } = props, styled = useStyles(), root = useRef(null), canvas = useRef(null), input = useRef(null), stage = useRef(null), sent = useRef(value), latest = useRef(props), gone = useRef(false), id = useId(); latest.current = props;
  const [options, change] = useOptions(DEFAULTS, props.options, props.onOptions), [ui, setUi] = useState({ select: null, editing: null, panel: null, at: null, outline: false, turn: 0, note: '' }), patch = (p) => setUi((u) => ({ ...u, ...p }));

  useLayoutEffect(() => {
    const refresh = () => setUi((u) => ({ ...u, turn: u.turn + 1 })), ed = new MindEditor(read(value), {
      onChange: (tree) => { if (gone.current) { queueMicrotask(() => emit(tree)); return; } stage.current?.refresh(); emit(tree); refresh(); },   // 元件被拿掉時存的最後一次：等外面那一輪重繪結束再通知
      onView: () => { stage.current?.refresh(); refresh(); }, onSelect: (select) => { patch({ select }); stage.current?.wake(); }
    }, { readOnly });
    const s = stage.current = new MindStage(root.current, canvas.current, input.current, ed, {
      edit: (editing) => patch({ editing, ...(editing && s.touch ? { panel: null } : null) }), menu: (p, on) => { const r = root.current.getBoundingClientRect(); patch({ panel: on ? 'more' : 'blank', at: p.touch ? null : { x: p.clientX - r.left, y: p.clientY - r.top } }); },
      link: () => openLink(), note: () => patch({ panel: 'note', at: null }), theme: refresh, keyboard: () => refresh()
    });
    s.set(options); refresh(); const drop = giveHandle(handle, makeApi(s, ed, save));
    return () => { gone.current = true; s.commit(); drop(); s.destroy(); stage.current = null; };
  }, []);
  const emit = (tree) => { const p = latest.current; if (p.readOnly) return; const outline = treeToOutline(tree), next = p.value && typeof p.value === 'object' ? tree : outline; sent.current = next; p.onChange?.(next, { tree, outline }); };
  const ed = () => stage.current.editor, s = stage.current, node = s && ui.select ? s.editor.node : null, theme = s?.theme;

  // 外面換了內容（別的裝置改的、切換筆記）。自己剛送出去的不算
  useLayoutEffect(() => {
    if (value === sent.current) return; sent.current = value; const now = ed(), next = read(value, now.tree); if (treeToOutline(next) === treeToOutline(now.tree)) return;
    const other = next.id !== now.tree.id || next.text !== now.tree.text; now.load(next); if (s.editing && !find(next, s.editing.id)) s.stopEdit(); s.refresh(); if (other) s.home(0); patch({ select: now.select });
  }, [value]);
  useLayoutEffect(() => { ed().readOnly = readOnly; stage.current.set(options); }, [options, readOnly]);
  useLayoutEffect(() => { dock(root.current, stage.current); }, [styled, ui.select, ui.editing, ui.outline, options.embed, options.tools]);
  useLayoutEffect(() => { const el = ui.panel && root.current.querySelector('.mm-panel:not(.is-menu)'); if (!el) return; const r = root.current.getBoundingClientRect(), b = el.getBoundingClientRect(); stage.current.dodge({ x: b.left - r.left, y: r.height - el.offsetHeight - (r.bottom - b.bottom), w: b.width, h: el.offsetHeight }); }, [ui.panel, ui.select]);
  useEffect(() => { if (!ui.note) return; const t = setTimeout(() => patch({ note: '' }), 2600); return () => clearTimeout(t); }, [ui.note]);

  // ---------- 動作 ----------
  // 這幾個會被第一次畫面時建立的把手記住，所以一律向 stage.current 拿，不用上面的 s
  const say = (note) => patch({ note }), back = () => { const now = stage.current; if (!now) return; if (!now.touch) now.ready_(); else root.current.focus({ preventScroll: true }); };
  const close = (keyboard) => { patch({ panel: null, at: null }); if (keyboard === true) back(); }, toggle = (panel) => { s.commit(); patch({ panel: ui.panel === panel ? null : panel, at: null }); };
  const grow = (make) => { s.commit(true); const next = make(); if (s.touch) close(); if (next) s.edit(next, { fresh: true }); };
  const act = {
    child: () => grow(() => ed().child()), sibling: (where) => grow(() => ed().sibling(where)), edit: () => { if (s.touch) close(); s.edit(ed().select); },
    remove: () => { ed().remove(); patch({ panel: null, at: null }); stage.current.reveal(ed().select); back(); }, step: (fn) => { s.commit(); if (fn(ed()) !== false) s.reveal(ed().select); }, fold: () => { s.fold(); close(); }, done: () => { ed().toggleDone(); close(); },
    undo: () => { s.commit(); if (ed().undo()) s.reveal(ed().select); }, redo: () => { s.commit(); if (ed().redo()) s.reveal(ed().select); },
    copy: async () => { const t = ed().copy(); close(); try { await navigator.clipboard.writeText(t); say('複製好了，貼到哪裡都是大綱'); } catch { say(`瀏覽器不讓網頁寫剪貼簿，請按 ${MOD}C`); } },
    paste: async () => { close(); try { const t = await navigator.clipboard.readText(); const hit = ed().paste(t); if (hit) s.reveal(hit); else say('剪貼簿裡沒有文字'); } catch { say(`瀏覽器不讓網頁讀剪貼簿，請按 ${MOD}V`); } }
  };
  function openLink() { const n = ed().node, to = n?.link; if (!to) return; const own = latest.current.onLink; if (own) own(to, n); else if (/^(https?:|mailto:|tel:)/i.test(to)) window.open(to, '_blank', 'noopener,noreferrer'); else say('這個連結要在筆記裡才打得開'); }
  async function save(kind) {
    const s = stage.current; s.commit(); close(); const name = latest.current.title || plain(s.editor.tree.text);
    try {
      if (kind === 'png') download(await s.toPNG(), fileName(name, 'png', '心智圖'), 'image/png'); else if (kind === 'svg') download(await s.toSVG({ title: name }), fileName(name, 'svg', '心智圖'), 'image/svg+xml'); else download(treeToOutline(s.editor.tree) + '\n', fileName(name, 'md', '心智圖'), 'text/markdown;charset=utf-8');
      say('存好了'); return true;
    } catch (e) { say(e?.message || '存不起來，請再試一次'); return false; }
  }
  const down = (e) => keys(e, s, act, root.current, ui.panel, close);
  const clip = (e) => { const s = stage.current; if (!s || s.editing || !s.editor.select || !idle(e, s, root.current)) return; if (e.type === 'paste') { const t = e.clipboardData?.getData('text/plain'); e.preventDefault(); const hit = t && ed().paste(t); if (hit) s.reveal(hit); return; } if (e.type === 'cut' && readOnly) return; e.preventDefault(); if (!e.clipboardData || e.type.startsWith('before')) return; e.clipboardData.setData('text/plain', ed().copy()); if (e.type === 'cut') act.remove(); };
  useEffect(() => { const el = root.current, all = ['copy', 'cut', 'paste', 'beforecopy', 'beforecut']; all.forEach((t) => el.addEventListener(t, clip)); return () => all.forEach((t) => el.removeEventListener(t, clip)); });

  const bar = options.tools !== false && (!options.embed || node || ui.panel || ui.outline), blank = s && !s.editor.tree.children.length, at = node && find(s.editor.tree, node.id), kids = node?.children?.length || 0, isRoot = !!node && s.editor.isRoot;
  return html`<div ref=${root} class=${cls('mm', options.embed && 'is-embed', ui.editing && 'is-typing', readOnly && 'is-read')} style="position:relative;overflow:hidden;width:100%;height:100%" tabindex="0" role="application" aria-label=${label || '心智圖'} aria-describedby=${id + 'd'} onKeyDown=${down}>
    <canvas ref=${canvas} style=${`position:absolute;inset:0;width:100%;height:100%;touch-action:${options.embed ? 'pan-y' : 'none'}`} aria-hidden="true"></canvas>
    <textarea ref=${input} class="mm-edit" tabindex="-1" rows="1" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label=${node ? `「${plain(node.text) || '空白'}」` : '心智圖'} readonly=${readOnly}></textarea>
    <p id=${id + 'd'} class="gx-sr">方向鍵移動，Tab 新增子節點，Enter 新增同層，直接打字修改，空白鍵收合，Delete 刪除，Alt 加方向鍵搬動，Esc 取消選取。取消選取後 Tab 會離開心智圖。</p>
    <p class="gx-sr" role="status">${ui.note || (node ? describe(at) : '')}</p>
    ${styled && s && html`
      ${blank && !ui.editing && !readOnly && html`<p class="mm-hint">先幫中心主題取個名字，再按「分支」長出第一個想法。</p>`}
      ${options.tools !== false && !ui.outline && html`<div class="mm-side" role="group" aria-label="畫面"><button type="button" class="gx-btn is-wide" title="放大" aria-label="放大" onClick=${() => s.zoomBy(1.3)}><${Icon} name="plus" /></button><button type="button" class="gx-btn is-wide" title="縮小" aria-label="縮小" onClick=${() => s.zoomBy(1 / 1.3)}><${Icon} name="minus" /></button><button type="button" class="gx-btn" title="看全部" aria-label="看全部" onClick=${() => s.whole()}><${Icon} name="corners-out" /></button></div>`}
      ${options.tools !== false && !readOnly && !ui.outline && bar && html`<div class="mm-undo" role="group" aria-label="復原"><button type="button" class="gx-btn" title="復原" aria-label="復原" disabled=${!s.editor.canUndo} onMouseDown=${(e) => e.preventDefault()} onClick=${act.undo}><${Icon} name="arrow-u-up-left" /></button><button type="button" class="gx-btn" title="重做" aria-label="重做" disabled=${!s.editor.canRedo} onMouseDown=${(e) => e.preventDefault()} onClick=${act.redo}><${Icon} name="arrow-u-up-right" /></button></div>`}
      ${bar && !ui.outline && html`<div class=${cls('mm-bar', (node || ui.editing) && 'has-node')} role="toolbar" aria-label="心智圖工具">
        ${readOnly ? '' : ui.editing && s.touch ? html`<${Tool} icon="check" label="完成" onClick=${() => { s.commit(); }} /><${Tool} icon="arrow-elbow-down-right" label="子節點" onClick=${act.child} /><${Tool} icon="arrow-down" label="同層" disabled=${isRoot} onClick=${() => act.sibling()} /><${Tool} icon="text-outdent" label="升一層" disabled=${!at || at.depth < 2} onClick=${() => type(s, (e) => e.outdent())} /><${Tool} icon="text-indent" label="降一層" disabled=${!at?.index} onClick=${() => type(s, (e) => e.indent())} />`
        : html`<div class="mm-node">${node ? html`<${Tool} icon="arrow-elbow-down-right" label=${isRoot ? '分支' : '子節點'} title="新增子節點（Tab）" onClick=${act.child} /><${Tool} icon="arrow-down" label="同層" title="新增同層（Enter）" disabled=${isRoot} onClick=${() => act.sibling()} /><${Tool} icon="pencil" label="改字" title="改字（F2 或直接打字）" onClick=${act.edit} /><${Tool} icon="palette" label="樣式" on=${ui.panel === 'style'} onClick=${() => toggle('style')} /><${Tool} icon="dots-three" label="更多" on=${ui.panel === 'more'} onClick=${() => toggle('more')} />` : html`<${Tool} icon="plus" label="分支" title="在中心主題新增分支" onClick=${act.child} />`}</div>`}
        ${!(ui.editing && s.touch) && html`<div class="mm-view"><${Tool} icon="network" label="結構" on=${ui.panel === 'structure'} onClick=${() => toggle('structure')} /><${Tool} icon="paintbrush" label="造型" on=${ui.panel === 'look'} onClick=${() => toggle('look')} /><${Tool} icon="list-tree" label="大綱" onClick=${() => { s.commit(); patch({ outline: true, panel: null }); }} /><${Tool} icon="share" label="匯出" on=${ui.panel === 'export'} onClick=${() => toggle('export')} /></div>`}
      </div>`}
      ${ui.panel === 'structure' && html`<${StructurePanel} options=${options} onChange=${change} onClose=${close} />`}
      ${ui.panel === 'look' && html`<${LookPanel} options=${options} theme=${theme} onChange=${change} onClose=${close} />`}
      ${ui.panel === 'style' && node && html`<${StylePanel} key=${node.id} node=${node} theme=${theme} onSet=${(p, merge) => ed().set(p, node.id, merge && `${merge}:${node.id}`)} onClose=${close} />`}
      ${(ui.panel === 'note' || ui.panel === 'link') && node && html`<${NotePanel} key=${node.id} node=${node} focus=${ui.panel} readOnly=${readOnly} onSet=${(p, merge) => ed().set(p, node.id, `${merge}:${node.id}`)} onOpen=${openLink} onClose=${close} />`}
      ${ui.panel === 'more' && node && !readOnly && html`<${Panel} title="更多" menu grid at=${ui.at} onClose=${close}>
        <${Item} icon="sticky-note" label=${node.note ? '看備註' : '加備註'} onClick=${() => patch({ panel: 'note', at: null })} /><${Item} icon="link" label=${node.link ? '改連結' : '加連結'} onClick=${() => patch({ panel: 'link', at: null })} />
        ${node.done === undefined ? html`<${Item} icon="square-check" label="變成待辦" hint=${`${MOD}Enter`} onClick=${act.done} />` : html`<${Item} icon="square-check" label=${node.done ? '還沒完成' : '完成了'} hint=${`${MOD}Enter`} onClick=${act.done} /><${Item} icon="x" label="不要勾選框" onClick=${() => { ed().set({ done: undefined }); close(); }} />`}
        ${!isRoot && kids > 0 && html`<${Item} icon=${node.collapsed ? 'caret-double-right' : 'caret-double-left'} label=${node.collapsed ? '展開' : '收合'} hint="空白鍵" onClick=${act.fold} />`}
        ${!isRoot && html`<hr /><${Item} icon="arrow-up" label="往前移" hint=${`${ALT}↑`} disabled=${!at.index} onClick=${() => act.step((e) => e.shift(-1))} /><${Item} icon="arrow-down" label="往後移" hint=${`${ALT}↓`} disabled=${at.index >= at.parent.children.length - 1} onClick=${() => act.step((e) => e.shift(1))} /><${Item} icon="text-outdent" label="升一層" hint="Shift Tab" disabled=${at.depth < 2} onClick=${() => act.step((e) => e.outdent())} /><${Item} icon="text-indent" label="降一層" disabled=${!at.index} onClick=${() => act.step((e) => e.indent())} />`}
        <hr /><${Item} icon="copy" label="複製成大綱" hint=${`${MOD}C`} onClick=${act.copy} /><${Item} icon="clipboard" label="貼在底下" hint=${`${MOD}V`} onClick=${act.paste} />
        ${!isRoot && html`<${Item} icon="copy" label="再做一份" hint=${`${MOD}D`} onClick=${() => { const c = ed().duplicate(); close(); if (c) s.reveal(c); }} /><${Item} icon="trash-2" label="刪除" danger hint="Delete" onClick=${act.remove} />`}
      <//>`}
      ${ui.panel === 'blank' && html`<${Panel} title="心智圖" menu at=${ui.at} onClose=${close}><${Item} icon="corners-out" label="看全部" onClick=${() => { s.whole(); close(); }} /><${Item} icon="caret-double-left" label="只看主要分支" onClick=${() => { ed().foldTo(1); s.home(); close(); }} /><${Item} icon="caret-double-right" label="全部展開" onClick=${() => { ed().foldTo(Infinity); s.home(); close(); }} /><//>`}
      ${ui.panel === 'export' && html`<${Panel} title="匯出" menu onClose=${close}><${Item} icon="image" label="圖片（PNG）" onClick=${() => save('png')} /><${Item} icon="spline" label="向量圖（SVG）" onClick=${() => save('svg')} /><${Item} icon="file-text" label="大綱文字（Markdown）" onClick=${() => save('md')} /><//>`}
      ${ui.outline && html`<${OutlineBox} text=${treeToOutline(s.editor.tree)} readOnly=${readOnly} onInput=${(t) => ed().apply(outlineToTree(t, { prev: ed().tree }), null, { merge: 'outline' })} onClose=${() => { patch({ outline: false }); s.home(0); back(); }} />`}
      ${ui.note && html`<p class="mm-note">${ui.note}</p>`}`}
    ${children}
  </div>`;
}
// 打字中改層級：字先存，改完繼續打，鍵盤不收
function type(s, fn) { const id = s.editing?.id; s.commit(true); fn(s.editor); if (id && s.map.at.has(id)) s.edit(id); }
const describe = ({ node, parent, depth, index }) => [plain(node.text) || '空白', depth ? `第 ${depth} 層，第 ${index + 1} 個，共 ${parent.children.length} 個` : '中心主題', node.children.length ? `${count(node) - 1} 個在底下${node.collapsed ? '，收起來了' : ''}` : '', node.done === undefined ? '' : node.done ? '已完成' : '未完成', node.note ? '有備註' : '', node.link ? '有連結' : ''].filter(Boolean).join('，');

// 工具列擋住的高度告訴鏡頭，置中與捲動時避開
function dock(root, s) { if (!root || !s) return; const b = root.querySelector('.mm-bar')?.getBoundingClientRect(), r = root.getBoundingClientRect(), h = b ? Math.max(0, r.bottom - b.top - (s.covered || 0)) + 4 : 0; if (Math.abs(h - (s.dock || 0)) < 2) return; s.dock = h; s.camera.inset.bottom = h; if (s.auto && s.ready) s.home(0); }

// ---------- 按鍵 ----------
const idle = (e, s, root) => e.target === root || e.target === s?.input;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function keys(e, s, act, root, panel, close) {
  // 注音、拼音選字中的 Enter、Tab、方向鍵都是輸入法的
  if (e.isComposing || e.keyCode === 229 || !s || !idle(e, s, root)) return;
  delete root.dataset.by; const ed = s.editor, mod = e.metaKey || e.ctrlKey, done = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.key === 'Escape') { if (s.cancelDrag()) done(); else if (s.editing) { s.cancel(); done(); } else if (panel) { close(true); done(); } else if (ed.select) { ed.pick(null); done(); } return; }
  if (s.editing) {
    if (e.key === 'Enter' && !e.shiftKey) { done(); if (mod) act.sibling('after'); else { s.commit(); if (!s.touch) s.ready_(); } }
    else if (e.key === 'Tab') { done(); if (s.editing.fresh && !s.editing.text.trim()) return; if (e.shiftKey) type(s, (x) => x.outdent()); else act.child(); }
    return;
  }
  if (mod && !e.altKey) { const k = e.key.toLowerCase(); if (k === 'z') { done(); if (e.shiftKey) act.redo(); else act.undo(); } else if (k === 'y') { done(); act.redo(); } else if (k === 'd' && ed.select) { done(); act.step((x) => x.duplicate()); } else if (k === 'enter' && ed.select) { done(); ed.toggleDone(); } return; }
  const dir = ARROWS[e.key];
  if (dir) { done(); if (e.altKey && ed.select && !ed.readOnly) { nudge(s, act, dir); return; } const to = s.neighbour(...dir); if (to) { ed.pick(to); s.reveal(to); if (!s.touch) s.ready_(); } return; }
  if (e.key === 'Home') { done(); ed.pick(ed.tree.id); s.reveal(ed.tree.id); return; }
  if (!ed.select || e.altKey) { if (e.key === 'Enter') { done(); ed.pick(ed.tree.id); s.reveal(ed.tree.id); if (!s.touch) s.ready_(); } return; }
  if (e.key === ' ') { done(); if (!ed.isRoot) s.fold(); return; }
  if (ed.readOnly) { if (e.key === 'Enter' && ed.node.link) { done(); s.on.link(); } return; }
  if (e.key === 'Tab') { done(); if (e.shiftKey) act.step((x) => x.outdent()); else act.child(); }
  else if (e.key === 'Enter') { done(); act.sibling(e.shiftKey ? 'before' : 'after'); } else if (e.key === 'F2') { done(); act.edit(); } else if (e.key === 'Delete' || e.key === 'Backspace') { done(); act.remove(); }
  // 焦點不在輸入框時（例如平板接鍵盤）直接打字也能開始改
  else if (e.target === root && [...e.key].length === 1) { done(); s.input.value = e.key; s.edit(ed.select, { text: e.key }); s.input.focus({ preventScroll: true }); }
}
// Alt＋方向鍵：順著排列方向是換順序，往裡往外是換層級
function nudge(s, act, [dx, dy]) {
  const i = s.map.at.get(s.editor.select), across = i.side === 'up' || i.side === 'down', along = across ? dx : dy, out = across ? dy * (i.side === 'up' ? -1 : 1) : dx * (i.side === 'left' ? -1 : 1);
  if (along) act.step((e) => e.shift(along)); else act.step((e) => (out > 0 ? e.indent() : e.outdent()));
}

// ---------- 給呼叫端用的把手 ----------
function makeApi(s, ed, save) {
  const on = (id, fn) => { if (id !== undefined && !find(ed.tree, id)) return null; s.commit(); if (id !== undefined) ed.pick(id); return fn(); };
  return {
    commit: () => s.commit(), tree: () => { s.commit(); return ed.tree; }, outline: () => { s.commit(); return treeToOutline(ed.tree); },
    undo: () => { s.commit(); return ed.undo(); }, redo: () => ed.redo(), canUndo: () => ed.canUndo, canRedo: () => ed.canRedo,
    select: (id) => { ed.pick(id ?? null); if (id) s.reveal(id); return ed.select; }, selected: () => ed.node, find: (text) => { const hits = [], q = String(text).toLowerCase(); (function go(n) { if (plain(n.text).toLowerCase().includes(q)) hits.push(n.id); n.children.forEach(go); })(ed.tree); return hits; },
    edit: (id) => on(id, () => s.edit(ed.select)), addChild: (text, parent) => on(parent, () => ed.child(text)), addSibling: (text, id) => on(id, () => ed.sibling('after', text)), remove: (id) => on(id, () => ed.remove()), set: (patch, id) => on(id, () => ed.set(patch)), move: (id, parent, index) => ed.move(id, parent, index), paste: (text, parent) => on(parent, () => ed.paste(text)),
    fold: (id, want) => ed.fold(id, want), foldTo: (level) => ed.foldTo(level),
    fit: () => s.whole(), zoomIn: () => s.zoomBy(1.3), zoomOut: () => s.zoomBy(1 / 1.3), focus: (id) => { const b = s.box(id); if (!b) return false; ed.pick(id); s.auto = false; s.fly(s.camera.center(b.x + b.w / 2, b.y + b.h / 2, Math.max(0.8, s.camera.z))); return true; },
    toPNG: (o) => s.toPNG(o), toSVG: (o) => s.toSVG(o), save,                    // save('png'|'svg'|'md') 直接下載
    screenPos: (id) => { const i = s.map?.at.get(id), q = s.pose.get(id), r = s.root.getBoundingClientRect(), c = s.camera; return i ? { x: r.left + c.sx(q.x), y: r.top + c.sy(q.y), w: i.w * c.z, h: i.h * c.z } : null; }
  };
}

// 不放元件，直接把大綱變成一張 SVG（筆記匯出、列印、縮圖）。el 用來讀目前主題的顏色，預設是整頁
export async function mindToSvg(value, { el = document.body, title = '', background = true, ...options } = {}) {
  await loadIcons(); const theme = readTheme(el), tree = read(value); if (options.look === 'hand') await needHand(theme, treeToOutline(tree));
  const s = still(buildMap(tree, { ...DEFAULTS, ...options }, theme, newMemo()), theme), pen = new SvgPen(); s.draw(pen);
  return pen.toString({ w: s.w, h: s.h, title, background: background ? css(theme.bg) : '' });
}
