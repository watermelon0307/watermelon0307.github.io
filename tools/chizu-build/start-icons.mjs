// 從同一份 Lucide 圖庫取出小金庫、芝芝和影像工具首屏需要的圖形。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const imageTools = ['images','film-strip','monitor','rows-2','image-plus','arrow-up-down','crop','redo-2','arrow-clockwise'];
const direct = [
  'menu','camera','caret-right','caret-left','sun','calendar-dots','squares-four','user-round',
  'history','sparkles','plus','undo-2','eye-off','sliders-horizontal','x', ...imageTools
];
const icons = [
  ...imageTools,
  'menu', 'search', 'dots-three', 'caret-left', 'caret-right', 'caret-down', 'eye', 'eye-off', 'clock',
  'plus', 'scan', 'credit-card', 'arrow-right-left', 'calendar-clock', 'piggy-bank', 'repeat', 'layout-grid',
  'mic', 'square', 'pencil', 'corner-down-left', 'book-open', 'calendar-days', 'upload',
  'sparkles', 'inbox', 'history', 'notebook-pen', 'boxes', 'users', 'chart-column', 'banknote', 'landmark',
  'house', 'receipt', 'chart-pie', 'wallet', 'user-round', 'x',
  'camera', 'image', 'list-checks', 'mail', 'bell', 'messages-square', 'cloud', 'scan-line',
  // 補齊支出、收入的預設分類及轉帳表單，從桌面「記一筆」進入時不必下載整份圖庫。
  'utensils', 'cup-soda', 'shopping-basket', 'bus', 'shopping-bag', 'ticket', 'home', 'smartphone',
  'stethoscope', 'gift', 'plane', 'paw-print', 'star', 'gamepad-2', 'code', 'sprout', 'shapes',
  'briefcase', 'hand-coins', 'undo-2', 'trending-up',
  'sliders-horizontal', 'list-tree', 'calendar-blank', 'arrow-right', 'delete',
  // 芝芝啟動與備忘錄捷徑，避免為短暫出現的圖示下載整份圖庫。
  'cat', 'square-pen', 'list', 'sun', 'calendar-dots', 'squares-four'
];

export function startIcons(dir, check) {
  const sprite = readFileSync(join(dir, 'icons/sprite.svg'), 'utf8');
  const symbols = new Map(Array.from(sprite.matchAll(/<symbol id="([^"]+)"[^>]*>.*?<\/symbol>/gs), m => [m[1], m[0]]));
  // 芝芝與錢包必須共用同一段 body，範圍外的直達頁只內嵌影像工具所需的部分。
  for (const [name, list] of [['index.html', icons], ['money.html', icons], ['../image-tools/index.html', direct]]) {
    const body = list.map(id => {
      const item = symbols.get(id);
      if (!item) throw Error('找不到首頁圖示 ' + id);
      return item.replace('id="' + id + '"', 'id="cz-i-' + id + '"');
    }).join('\n');
    const path = join(dir, name), source = readFileSync(path, 'utf8');
    const area = /(<svg id="cz-start-icons"[^>]*>).*?(<\/svg>)/s;
    if (!area.test(source)) throw Error(name + ' 缺少首頁圖示區');
    const next = source.replace(area, (_, start, end) => start + '\n' + body + '\n' + end);
    if (next === source) continue;
    if (check) throw Error(name + ' 圖示過期，請執行 node tools/chizu-build/files.mjs');
    writeFileSync(path, next);
  }
}
