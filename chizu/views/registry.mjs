// 有哪些視圖。要加新的只要 defineView；用到的時候才載入那個檔案。
//   options：設定面板要問什麼。{ id, name, type:'field'|'seg'|'toggle', kinds?（欄位的大類）, types?（欄位型別）, options?, def?, top? }　top＝存在 view 上，其餘存在 view.opts
//   use：工具列要不要出現　show 欄位　group 分組　sort 排序　　fill：自己捲動、撐滿高度
const views = new Map();
export function defineView(v) { views.set(v.type, { options: [], use: ['show', 'group', 'sort'], ...v }); return v; }
export const viewTypes = () => [...views.values()];
export const viewInfo = (type) => views.get(type) || views.get('table');

const field = (id, name, more) => ({ id, name, type: 'field', top: true, ...more }), seg = (id, name, options, def) => ({ id, name, type: 'seg', options: options.map(([v, label]) => ({ v, label })), def }), on = (id, name, def = false) => ({ id, name, type: 'toggle', def });
const DATE = { kinds: ['date'] }, PIC = { types: ['image', 'file'], none: '不放圖' }, COLOR = field('color', '用什麼上色', { types: ['select', 'status', 'multi', 'tags'], none: '不上色' }), SIZE = seg('size', '卡片大小', [['s', '小'], ['m', '中'], ['l', '大']], 'm'), ZOOM = seg('zoom', '看多長', [['day', '日'], ['week', '週'], ['month', '月'], ['quarter', '季'], ['year', '年']], 'week');
const GROUPABLE = { types: ['status', 'select', 'multi', 'tags', 'person', 'relation', 'check', 'date', 'rating'] };
[
  { type: 'table', name: '表格', icon: 'table-2', desc: '一列一筆，直接在格子裡改', fill: true, options: [seg('row', '列高', [['s', '矮'], ['m', '一般'], ['l', '高']], 'm'), on('grid', '直的格線', true)], load: () => import('./table.mjs') },
  { type: 'list', name: '清單', icon: 'list', desc: '只看標題和幾個重點', options: [on('sub', '欄位放在第二行')], load: () => import('./list.mjs') },
  { type: 'board', name: '看板', icon: 'square-kanban', desc: '照狀態分欄，拖著卡片走', fill: true, needs: ['group'], options: [field('group', '照什麼分欄', GROUPABLE), field('lane', '再分成幾排', { ...GROUPABLE, none: '不分', top: false }), field('cover', '封面', PIC), COLOR, SIZE], load: () => import('./board.mjs') },
  { type: 'gallery', name: '畫廊', icon: 'layout-grid', desc: '有封面的卡片，一樣大', options: [field('cover', '封面', PIC), SIZE, seg('fit', '圖片', [['cover', '填滿'], ['contain', '完整']], 'cover')], load: () => import('./gallery.mjs') },
  { type: 'masonry', name: '瀑布流', icon: 'layout-panel-top', desc: '圖片照原本的比例往下排', options: [field('cover', '圖片', PIC), SIZE], load: () => import('./gallery.mjs').then((m) => ({ default: m.Masonry })) },
  { type: 'calendar', name: '日曆', icon: 'calendar-days', desc: '看哪一天有什麼，拖著改日期', fill: true, needs: ['date'], use: ['show'], options: [field('date', '用哪個日期', DATE), COLOR, on('week', '一次看一週')], load: () => import('./calendar.mjs') },
  { type: 'timeline', name: '時間軸', icon: 'chart-no-axes-gantt', desc: '同一組排在一起，看先後與重疊', fill: true, needs: ['date'], use: ['group', 'sort'], options: [field('date', '用哪個日期', DATE), COLOR, ZOOM], load: () => import('./timeline.mjs') },
  { type: 'gantt', name: '甘特圖', icon: 'chart-gantt', desc: '一項一列，看進度和誰要等誰', fill: true, needs: ['date'], use: ['sort'], options: [field('date', '用哪個日期', DATE), field('after', '要等什麼先完成', { types: ['relation'], none: '不畫連線', top: false }), field('parent', '屬於哪一項', { types: ['relation'], none: '不分層', top: false }), field('progress', '進度', { kinds: ['number'], none: '不顯示', top: false }), COLOR, ZOOM], load: () => import('./timeline.mjs').then((m) => ({ default: m.Gantt })) },
  { type: 'matrix', name: '矩陣', icon: 'grid-2x2', desc: '兩個條件交叉看，例如重要和緊急', fill: true, needs: ['x', 'y'], use: ['show', 'sort'], options: [field('x', '左右看什麼', GROUPABLE), field('y', '上下看什麼', GROUPABLE)], load: () => import('./matrix.mjs') },
  { type: 'canvas', name: '畫布', icon: 'frame', desc: '卡片隨意擺，位置會記住', fill: true, use: ['show'], options: [COLOR], load: () => import('./board-canvas.mjs') },
  { type: 'mindmap', name: '心智圖', icon: 'network', desc: '從中心長出分支', fill: true, use: ['group', 'sort'], options: [field('parent', '屬於哪一項', { types: ['relation'], none: '照分組', top: false })], load: () => import('./maps.mjs').then((m) => ({ default: m.Mind })) },
  { type: 'graph', name: '關係圖', icon: 'waypoints', desc: '看誰連到誰', fill: true, use: [], options: [COLOR, on('links', '也看不在這裡的東西')], load: () => import('./maps.mjs').then((m) => ({ default: m.Graph })) },
  { type: 'dashboard', name: '儀表板', icon: 'chart-pie', desc: '數字和圖表，自己排', use: [], options: [], load: () => import('./dashboard.mjs') },
  { type: 'tree', name: '階層樹', icon: 'list-tree', desc: '一層一層收合', use: ['show', 'group', 'sort'], options: [field('parent', '屬於哪一項', { types: ['relation'], none: '照分組', top: false })], load: () => import('./tree.mjs') },
  { type: 'tags', name: '標籤', icon: 'tags', desc: '從標籤挑，幾個條件一起看', use: ['show', 'sort'], options: [field('tag', '用哪個欄位', { types: ['tags', 'multi', 'select', 'status'], top: false })], load: () => import('./tags.mjs') },
  { type: 'map', name: '地圖', icon: 'map', desc: '有地點的資料放上地圖', fill: true, needs: ['at'], use: ['show'], options: [field('at', '用哪個地點', { types: ['location'] }), COLOR], load: () => import('./map.mjs') }
].forEach(defineView);
// 每一種「需要」的說明，和缺的時候該加哪一種欄位
export const NEEDS = { date: { type: 'date', text: '要有一個日期欄位，才知道放在哪一天。' }, group: { type: 'status', text: '要選一個欄位來分欄，例如狀態。' }, x: { type: 'check', text: '要選兩個欄位交叉著看。' }, y: { type: 'check', text: '要選兩個欄位交叉著看。' }, at: { type: 'location', text: '要有一個地點欄位，才知道放在哪裡。' } };
