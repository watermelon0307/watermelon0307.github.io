// 從同一份 Lucide 圖庫取出小金庫首頁和匯入中心需要的圖形。首次開啟時，圖示和按鈕同時出現。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const icons = [
  'menu', 'search', 'dots-three', 'caret-left', 'caret-right', 'caret-down', 'eye', 'eye-off', 'clock',
  'plus', 'scan', 'credit-card', 'arrow-right-left', 'calendar-clock', 'piggy-bank', 'repeat', 'layout-grid',
  'mic', 'square', 'pencil', 'corner-down-left', 'book-open', 'calendar-days', 'upload',
  'sparkles', 'inbox', 'history', 'notebook-pen', 'boxes', 'users', 'chart-column', 'banknote', 'landmark',
  'house', 'receipt', 'chart-pie', 'wallet', 'user-round', 'x',
  'camera', 'image', 'list-checks', 'mail', 'bell', 'messages-square', 'cloud', 'scan-line'
];

export function startIcons(dir, check) {
  const sprite = readFileSync(join(dir, 'icons/sprite.svg'), 'utf8');
  const symbols = new Map(Array.from(sprite.matchAll(/<symbol id="([^"]+)"[^>]*>.*?<\/symbol>/gs), m => [m[1], m[0]]));
  const body = icons.map(id => {
    const item = symbols.get(id);
    if (!item) throw Error('找不到首頁圖示 ' + id);
    return item.replace('id="' + id + '"', 'id="cz-i-' + id + '"');
  }).join('\n');
  for (const name of ['index.html', 'money.html']) {
    const path = join(dir, name), source = readFileSync(path, 'utf8');
    const area = /(<svg id="cz-start-icons"[^>]*>).*?(<\/svg>)/s;
    if (!area.test(source)) throw Error(name + ' 缺少首頁圖示區');
    const next = source.replace(area, (_, start, end) => start + '\n' + body + '\n' + end);
    if (next === source) continue;
    if (check) throw Error(name + ' 圖示過期，請執行 node tools/chizu-build/files.mjs');
    writeFileSync(path, next);
  }
}
