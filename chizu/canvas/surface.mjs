// 無限畫布引擎：白板、流程圖、便利貼牆、參考圖板、自動化流程、分鏡、劇情節點、邏輯圖共用。
// 節點長什麼樣由使用端決定；引擎負責座標、選取、拖曳、縮放、連線、手繪、效能。樣式在 canvas.css（使用端要自己載入）。
//
//   import { createSurface } from '../canvas/surface.mjs';
//   const s = createSurface(host, { doc, onChange: (patches, { label, inverse }) => 存檔(applyPatches(doc, patches)) });
//   s.add({ type: 'sticky', data: { text: '買牛奶' } });   s.fit();   s.destroy();
//
// host 要有固定的寬高（畫布會填滿它）。
//
// ── 文件 ──
// doc = { nodes:[Node], edges:[Edge], view:{ x, y, zoom } }      view 的 x、y 是「畫面正中央」對到的世界座標，換裝置、轉方向都看同一個地方
// Node = { id, type, x, y, w, h, rot, z, parentId?, groupId?, locked, hidden, style, data, ref? }      x、y 是沒旋轉時的左上角，永遠是世界座標（不是相對上層）
// Edge = { id, from, to, kind:'curve'|'straight'|'elbow', arrow:'none'|'end'|'both', label, color, dash, width, labelAt?, headStart?, headEnd?, over?, locked?, hidden? }
//   from／to：{ node, port? | side?, t? } 接在節點上（只給 node＝自動貼最近的邊），或 { x, y } 停在空白處
//   headStart／headEnd：none arrow open triangle diamond diamond-fill circle bar crow（UML、資料表關聯用）　dash：'dash'｜'dot'｜[長,空]　over：畫在節點上面
//
// ── 內建節點 ──（style 的顏色：變數名 'taro'、'cheese-soft'，或 '#RRGGBB'；'none' 是不填）
//   text   data.text　data.autoW（寬度跟著字）　style：fontSize color font(ui|title|hand|num|mono|serif) bold italic align opacity
//   sticky data.text　style.fill（預設 cheese-soft）　沒指定 fontSize 就自動縮放到剛好
//   shape  data.shape（見 SHAPES）data.text　style：fill stroke strokeWidth dash fontSize valign…　泳道 lane：data.dir 'col'|'row'，text 一行一條；類別 class：用一行 --- 分段
//   image  data.blobId 或 data.src、alt、gray、flipX、flipY、crop{ x, y, w, h（0–1）}、mask（形狀名）
//   ink    data.brush data.pts style：size color opacity　（筆產生，不用自己組）
//   path   data：貝茲路徑（用 pathFrom 或路徑工具產生）　style：stroke strokeWidth fill dash
//   frame  data.title　外框，裡面的節點 parentId 指向它，搬動、刪除都會一起
//   group  群組本身也是一個節點，成員的 groupId 指向它；不要自己建，用 group()
// 其他種類：給 nodeTypes 或 renderNode。都沒給的話會顯示成一張有標題的小卡片。
//
// ── 改動（patches）──
//   { op:'add', kind:'node'|'edge', id, value }　{ op:'set', kind, id, value:{ x:1, 'data.text':'新' }, prev }　{ op:'del', kind, id, prev }
//   一次操作（拖曳、打字、刪除…）結束時只呼叫一次 onChange(patches, { label, inverse })；拖曳中途不會送。null＝清掉那個欄位。
//   使用端有自己的復原系統：存 patches 和 inverse，要復原就 s.apply(inverse)（apply 不會再觸發 onChange）。沒有的話開 history:true，用 s.undo()／s.redo()。
import { Board } from './actions.mjs';
import { applyPatches, invert, newId } from './model.mjs';
import { SHORTCUTS, MIME } from './keys.mjs';
import { SHAPES } from './shapes.mjs';
import { BRUSHES } from './ink.mjs';
import { HEADS } from './edges.mjs';
import { imageSize } from './images.mjs';
import { pathFrom } from './bezier.mjs';
import { createMinimap, createZoomBar } from './minimap.mjs';

export { applyPatches, invert, newId, SHORTCUTS, MIME, SHAPES, BRUSHES, HEADS, imageSize, pathFrom };

/** @param {HTMLElement} host
 * @param {object} options
 *  doc
 *  renderNode(node, el, ctx)          自己畫節點。回傳 false＝這個交給引擎用內建的畫法；回傳函式＝拿掉節點時呼叫（清理用）。會重複呼叫，請更新 el 而不是每次重建
 *                                     ctx：{ selected, editing, zoom, box, title, theme, images, edit:{ finish(), cancel() }|null, surface }
 *  drawNode(node, painter, ctx)       匯出時怎麼畫自己的節點（畫面上的 HTML 沒辦法直接變成圖）。回傳 false＝用內建的畫法；可以是 async。painter 的用法寫在 painter.mjs 開頭
 *                                     ctx：{ w, h, title, scale, theme, load(Blob｜網址) → 給 painter.image 用的圖 }
 *  nodeTypes: { 名稱: { label, title(node), w, h, minW, minH, resize:'both'|'x'|'none', ratio, rotate, container, accept(容器, 節點), connect, obstacle, editable, zoomAware,
 *                       ports(node), render(node, el, ctx), draw(node, painter, ctx), lod(node), scale(node, k), hollow(node), shapeOf(node) } }    '*' 是其他全部
 *  ports(node) → [{ id, side:'left'|'right'|'top'|'bottom', at:0–1, kind:'in'|'out', label?, color? }]    有給接點的節點只能從接點拉線
 *  readOnly　hotkeys（單鍵工具快捷鍵，預設開）　page：()=>boolean（整頁就是這張畫布時給，焦點還沒進來也收按鍵；用 page.mjs 的 pageKeys(host)）　wheel:'pan'|'zoom'　blankDrag:'select'|'pan'（滑鼠在空白處拖）　penOnly:'auto'|true|false（用過觸控筆後，手指改成平移）
 *  grid:{ type:'dots'|'lines', size }|null　　snap:{ objects, gaps, grid, px }|false　　minZoom maxZoom（預設 0.01–8）　limit:{ x, y, w, h } 畫面中心不能離開的範圍
 *  insets:{ top, right, bottom, left }  被工具列蓋住的邊，「看全部」與置中會避開　　theme:{ '--accent-2':'…' } 只影響這張畫布的變數　　history:true 引擎自己記復原
 *  edgeDefaults:{ kind, arrow, color, width, dash }　connect:false 不出現拉線的圓點　loops:true 可以自己連自己　freeEdges 線頭可以停在空白處（沒有 ports 時預設可以）
 *  canConnect({ from, to, edge }) → true｜false｜'不能接的原因'
 *  loadImage(node) → Blob｜網址｜Promise（圖片節點要圖時）　　label 給報讀軟體的名稱
 *  ── 回呼 ──
 *  onChange(patches, { label, inverse, undo?, redo? })　onSelect(ids, { edges })　onOpen(node) 雙擊或 Enter 一個不能打字的節點　onEdit(node, 開始?)
 *  onContext({ node, edge, ids, edges, x, y, clientX, clientY }) 右鍵、長按、選單鍵　onBlank({ x, y, clientX, clientY }) 雙擊空白處　onHover(id|null)　onView(view) 鏡頭停下來時
 *  onDropExternal(dataTransfer, { x, y }, { node, clientX, clientY, from:'drop'|'paste' })
 *  onLinkDrop({ from, x, y, side, clientX, clientY }) 線拉到空白處，或點一下節點邊上的圓點（這時有 side）
 *      → 節點 id｜{ node, port? }｜{ add:{ type, w?, h?, data?, edit? }, edge? }｜null，也可以回傳 Promise（跳選單讓人挑）
 *  onTool(name, opts)　onUndo() onRedo()（沒開 history 時，按 ⌘Z 會叫這兩個） */
export function createSurface(host, options = {}) {
  const b = new Board(host, options), bars = new Set(), off = (x) => { bars.add(x); return x; };
  // 內部方法名字多，對外只開這些；沒列在這裡的不保證以後還在
  const pick = (names) => Object.fromEntries(names.map((n) => [n, (...a) => b[n](...a)]));
  const api = {
    el: b.root,
    // 文件
    setDoc: (doc, opts) => b.setDoc(doc, opts),
    /** 已經定案的內容：和送出去過的 patches 完全一致。剛放下、字還沒打完的新節點不算（打完才會送 add） */
    getDoc() { b.keys.settle(); const doc = b.model.toDoc(); return b.draft ? { ...doc, nodes: doc.nodes.filter((n) => n.id !== b.draft) } : doc; },
    apply: (patches) => b.applyQuiet(patches), commit: (patches, label = '修改') => b.commit(patches, label),
    node: (id) => b.model.get(id), edge: (id) => b.model.edge(id), get problems() { return b.model.problems; },
    // 新增與修改
    add: (raw, opts) => { const many = Array.isArray(raw), ids = b.addNodes(many ? raw : [raw], opts); return many ? ids : ids[0] || null; },
    ...pick(['update', 'updateEdges', 'addEdge', 'reverseEdges', 'style', 'remove', 'duplicate', 'copy', 'cut', 'paste']),
    // 選取
    select: (ids = [], opts) => b.select([].concat(ids), opts), clear: () => b.clear(), selectAll: () => b.selectAll(),
    get selection() { return { ids: [...b.sel], edges: [...b.edgeSel], nodes: b.model.expand([...b.sel]), box: b.selectionBox() }; }, selectionRect: () => b.selectionRect(),
    // 排列
    ...pick(['group', 'ungroup', 'lock', 'hide', 'showAll', 'order', 'align', 'distribute', 'matchSize', 'tidy', 'flip', 'fixInk']), rotate: (deg) => b.keys.turn(deg),
    // 編輯
    edit: (id, opts) => b.startEdit(id, opts), endEdit: (save = true) => { if (b.mode) b.endMode(save); b.finishEdit(save); b.links.endLabel(save); }, editLabel: (id) => b.links.editLabel(id), crop: (id, opts) => b.crop(id, opts), editPath: (id) => b.editPath(id),
    get editing() { return b.edit?.id || b.mode?.id || null; }, get mode() { return b.mode?.kind || null; },
    // 工具
    setTool: (name, opts) => b.setTool(name, opts), get tool() { return { ...b.tool }; }, startConnect: (from) => b.startConnect(from),
    startDraw: (tool = 'pen', opts = {}) => (BRUSHES[tool] ? b.setTool('pen', { brush: tool, ...opts }) : b.setTool(tool, opts)),
    // 鏡頭
    get view() { return b.cam.view; }, setView(v, ms = 0) { b.fly({ ...b.cam.view, ...v }, ms); },
    zoomTo: (z, opts) => b.zoomTo(z, opts), zoomIn: () => b.zoomStep(1), zoomOut: () => b.zoomStep(-1), fit: (ids, opts) => b.fit(ids, opts), center: (target, opts) => b.center(target, opts),
    toScreen: (x, y) => b.cam.toScreen(x, y), toWorld: (x, y) => b.cam.toWorld(x, y), clientToWorld(x, y) { b.input.measure(); const { rect, k } = b.input; return b.cam.toWorld((x - rect.left) / k, (y - rect.top) / k); },
    contentBox: (ids) => b.contentBox(ids), seesContent: () => b.seesContent(),
    // 復原（history:true）
    undo: () => b.step('undo'), redo: () => b.step('redo'), get canUndo() { return !!b.history?.canUndo; }, get canRedo() { return !!b.history?.canRedo; },
    // 匯出：用到才載入
    exportPNG: async (opts) => (await import('./export.mjs')).exportPNG(b, opts), exportSVG: async (opts) => (await import('./export.mjs')).exportSVG(b, opts),
    // 小地圖與縮放列：給 parent 就放進那個元素，不給就貼在畫布角落
    minimap: (opts) => off(createMinimap(b, opts)), zoomBar: (opts) => off(createZoomBar(b, opts)),
    // 其他
    /** Map 或物件 { id: { color?, dim?, width? } }：執行進度、搜尋結果之類的暫時標示，不會存檔。dimOthers：沒列到的變淡 */
    mark(map, { dimOthers = false } = {}) { b.marks = map instanceof Map ? map : new Map(Object.entries(map || {})); b.dimOthers = dimOthers; b.stage.refresh([...b.stage.views.keys()]); b.stage.dirty(); b.invalidate(); },
    /** 節點的內容在外面變了（例如 ref 指到的物件）：請引擎重畫 */
    refresh(ids) { b.model.touch(); b.wires.reset(); if (ids) b.stage.refresh([].concat(ids)); else b.stage.refreshAll(); b.invalidate(); },
    /** 事件：view rest select change doc edit mode tool selbox resize theme → 回傳取消監聽的函式。selbox 給選取框的畫面位置，放浮動工具列用 */
    on: (name, fn) => b.on(name, fn), setOptions: (next) => b.setOptions(next), focus: () => b.root.focus({ preventScroll: true }), say: (text) => b.say(text),
    /** 量效能用：最近每一幀的腳本時間（毫秒）、畫面上有幾個 DOM 節點 */
    stats: () => ({ frames: b.frames.slice(), dom: b.stage.views.size, boxes: b.stage.boxes.length + b.stage.tops.length, inks: b.stage.inks.length, waiting: b.stage.queue.length, images: b.images.stats() }), clearStats() { b.frames.length = 0; },
    destroy() { for (const x of bars) x.destroy(); b.destroy(); }
  };
  b.api = api;
  return api;
}
