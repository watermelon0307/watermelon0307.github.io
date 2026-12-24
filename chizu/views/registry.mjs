// 視圖種類的登錄處。加一種新視圖：defineView({ type, name, icon, desc, needs, load })；load() 回傳模組，元件是 default。
// 元件收到的東西見 VIEWS.md「視圖元件」。needs 是一定要有的欄位（見 NEEDS），沒有時介面會問要不要加一個。
import { signal } from '../core/lib.mjs';

export const viewTypes = new Map();
const changed = signal(0);
export function defineView(v) { viewTypes.set(v.type, { needs: [], desc: '', ...v }); changed.value = changed.peek() + 1; return v; }
export const viewInfo = (type) => viewTypes.get(type) || viewTypes.get('table');
export const viewList = () => { changed.value; return [...viewTypes.values()]; };

// types：哪些欄位算數；make：沒有時加哪一種；set：把那個欄位放進視圖的哪個設定
export const NEEDS = {
  option: { types: ['status', 'select', 'multi', 'person', 'check', 'tags', 'date', 'relation', 'rating'], name: '狀態或選項欄位', make: 'status', set: 'group' },
  date: { types: ['date', 'daterange', 'created'], name: '日期欄位', make: 'date', set: 'date' },
  image: { types: ['image', 'file'], name: '圖片欄位', make: 'image', set: 'cover' },
  location: { types: ['location'], name: '地點欄位', make: 'location', set: 'place' },
  number: { types: ['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration'], name: '數字欄位', make: 'number', set: 'y' }
};

// solo：一次只有一筆，搜尋、篩選、排序都用不上，工具列就不放
const V = (type, name, icon, desc, file, needs, more) => defineView({ type, name, icon, desc, needs, ...more, load: () => import(`./${file || type}.mjs`) });
V('table', '表格', 'table', '像試算表，一次看很多欄位');
V('list', '清單', 'list', '一行一筆，掃得快');
V('form', '表單', 'clipboard-list', '一次填一筆，也能給別人填', 'entry', [], { solo: true });
V('board', '看板', 'kanban', '照狀態分欄，拖過去就換', null, ['option']);
V('gallery', '圖庫', 'layout-grid', '看圖找東西');
V('masonry', '瀑布流', 'gallery-vertical-end', '圖片照原本的比例排', 'gallery');
V('calendar', '日曆', 'calendar-days', '放在月曆上看', null, ['date']);
V('timeline', '時間軸', 'timeline', '照時間先後排開', null, ['date']);
V('gantt', '甘特圖', 'chart-gantt', '每件事從哪天到哪天', null, ['date']);
V('matrix', '四象限', 'grid-2x2', '重要和緊急分四格');
V('canvas', '畫布', 'frame', '自由擺放、連線');
V('mindmap', '心智圖', 'network', '從中心往外長');
V('graph', '關係圖', 'waypoints', '誰和誰有關');
V('dashboard', '儀表板', 'layout-dashboard', '數字和圖表');
V('tree', '樹狀', 'list-tree', '一層一層展開');
V('tags', '標籤雲', 'tags', '哪些標籤最常用');
V('map', '地圖', 'map', '照地點看', null, ['location']);
