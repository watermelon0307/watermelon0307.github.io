// 節點種類的設定：內建的幾種加上使用端給的 nodeTypes，沒寫的欄位用預設值補齊。
import { SHAPES, shapeName, LANE_HEAD } from './shapes.mjs';

const firstLine = (v) => String(v ?? '').split('\n').find((l) => l.trim())?.trim().slice(0, 60) || '';
const shapeLabel = (node) => SHAPES.find((s) => s.name === shapeName(node.data.shape))?.label.replace(/（.*/, '') || '形狀';

/** 每一種節點可以設定：
 *  label 種類名稱（報讀、替代文字用）　title(node) 標題
 *  minW minH maxW maxH　　resize 'both'|'x'|'none'　ratio 預設鎖比例　rotate 可不可以轉
 *  container 底下能放東西（true 或 (node)=>boolean）　accept(node, child) 收不收這個節點
 *  w h 沒指定大小時的寬高（要看內容決定就給 size(node) → { w, h }）
 *  connect 能不能拉連線　obstacle 轉折連線要不要繞開它　editable 雙擊進編輯（否則呼叫 onOpen）
 *  shapeOf(node) → { shape, opts } 外形（連線接點、點選範圍）　hollow(node) 沒填色、中間要能點穿
 *  render(node, el, ctx) 畫 DOM　draw(node, painter, ctx) 匯出　lod(node, theme) 遠看的樣子　scale(node, k) 整組縮放時字級怎麼變 */
const DEFAULTS = {
  label: '節點', minW: 40, minH: 28, maxW: Infinity, maxH: Infinity, resize: 'both', ratio: false, rotate: true,
  container: false, connect: true, obstacle: true, editable: false, liveResize: false, zoomAware: false
};

// 沒指定大小時每種形狀的預設寬高
const SHAPE_SIZE = { rect: [160, 96], round: [160, 96], pill: [150, 56], ellipse: [120, 120], diamond: [150, 110], triangle: [130, 112], parallelogram: [170, 90], hexagon: [150, 100], cylinder: [110, 130], document: [140, 110], cloud: [180, 116], star: [130, 124], lane: [300, 460], class: [200, 150], actor: [72, 130], folder: [180, 120] };
function shapeSize(node) {
  const [w, h] = SHAPE_SIZE[shapeName(node.data.shape)], lane = laneOpts(node);
  if (!lane) return { w, h };
  return lane.dir === 'row' ? { w: 640, h: 180 * lane.heads } : { w: w * lane.heads, h };
}

const scaleFont = (fallback) => (node, k) => ({ 'style.fontSize': Math.max(4, Math.round((node.style.fontSize || fallback) * k * 10) / 10) });

export const BUILTIN = {
  text: { label: '文字', w: 160, h: 24, title: (n) => firstLine(n.data.text) || '空白文字', minW: 24, minH: 18, resize: 'x', editable: true, liveResize: true, connect: true, scale: scaleFont(16), textLike: true },
  sticky: { label: '便利貼', w: 180, h: 180, title: (n) => firstLine(n.data.text) || '空白便利貼', minW: 60, minH: 60, editable: true, liveResize: true, scale: (n, k) => (n.style.fontSize ? scaleFont(16)(n, k) : null) },
  shape: {
    label: '形狀', size: shapeSize, title: (n) => { const t = firstLine(n.data.text); return shapeLabel(n) + (t ? '：' + t : ''); }, minW: 16, minH: 16, editable: true, liveResize: true, scale: scaleFont(14),
    container: (n) => n.data.shape === 'lane', obstacle: (n) => n.data.shape !== 'lane',
    shapeOf: (n) => ({ shape: shapeName(n.data.shape), opts: laneOpts(n) }), hollow: (n) => n.style.fill === 'none' || n.style.fill === 'transparent',
    // 泳道只有標題那條可以抓著拖，中間要留給裡面的節點
    grip: (n, b) => (n.data.shape !== 'lane' ? null : n.data.dir === 'row' ? { x: 0, y: 0, w: LANE_HEAD, h: b.h } : { x: 0, y: 0, w: b.w, h: LANE_HEAD })
  },
  image: { label: '圖片', w: 320, h: 240, title: (n) => firstLine(n.data.alt) || '圖片', minW: 16, minH: 16, ratio: true, zoomAware: true },
  ink: { label: '手繪筆畫', title: () => '手繪筆畫', minW: 2, minH: 2, connect: false, obstacle: false, ink: true },
  path: { label: '路徑', title: () => '路徑', minW: 2, minH: 2, connect: false, obstacle: false, editable: true, liveResize: true, hollow: (n) => !n.style.fill || n.style.fill === 'none' },
  frame: { label: '外框', w: 640, h: 420, title: (n) => firstLine(n.data.title) || '外框', minW: 80, minH: 60, container: true, obstacle: false, rotate: false, editable: true, grip: (n, b) => ({ x: 0, y: 0, w: b.w, h: 34 }) },
  group: { label: '群組', title: (n) => firstLine(n.data.title) || '群組', connect: false, obstacle: false }
};

export function laneOpts(node) {
  if (node.data.shape !== 'lane') return undefined;
  return { dir: node.data.dir === 'row' ? 'row' : 'col', heads: Math.max(1, String(node.data.text || '').split('\n').filter((l) => l.trim()).length) };
}

export function createTypes(custom = {}) {
  const cache = new Map();
  return (type) => {
    let t = cache.get(type);
    if (!t) {
      const built = BUILTIN[type], own = custom[type] || (built ? null : custom['*']);
      t = { ...DEFAULTS, ...built, ...own, name: type, built: !!built, own: own || null };
      const title = own?.title || built?.title;
      t.title = (node) => { try { return String((title ? title(node) : node.data?.title ?? node.data?.text ?? '') || '').slice(0, 120) || t.label; } catch { return t.label; } };
      cache.set(type, t);
    }
    return t;
  };
}
export const isContainer = (type, node) => (typeof type.container === 'function' ? !!type.container(node) : !!type.container);
export const isObstacle = (type, node) => (typeof type.obstacle === 'function' ? !!type.obstacle(node) : type.obstacle !== false);
