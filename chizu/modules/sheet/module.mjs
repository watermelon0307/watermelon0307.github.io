// 試算表。引擎、格子畫面、圖表都等打開才載；這裡只登錄資料種類、工具和指令。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { sheetTools } from './toollist.mjs';

defineModule({
  id: 'sheet', name: '試算表', en: 'Sheets', icon: 'table', tint: 'matcha', group: 'make', order: 5, base: import.meta.url, desc: '公式、篩選、排序、資料驗證', keywords: 'Excel 表格 xlsx csv 公式 樞紐分析 記帳 spreadsheet',
  kinds: [{
    kind: 'sheet', name: '試算表', icon: 'table', color: 'matcha', route: (o) => '#/sheet/' + o.id, text: (o) => [o.title, o.excerpt].filter(Boolean).join('\n'), sub: (o) => { const z = o.size; return !z?.cells ? '空白' : `${z.rows} 列${z.sheets > 1 ? `，${z.sheets} 張工作表` : ''}`; },
    defaults: () => ({ book: { v: 1, sheets: [{ name: '工作表 1' }] }, bookText: null, look: null, excerpt: '', size: { sheets: 1, rows: 0, cells: 0 } }), embed: () => import('./embed.mjs').then((m) => m.SheetView)
  }],
  commands: [{ id: 'sheet.new', title: '新增試算表', icon: 'table', keywords: 'excel 表格 計算', run: () => import('./list.mjs').then((m) => m.newSheet()) }, { id: 'sheet.open', title: '打開 Excel 或 CSV', icon: 'file-up', keywords: 'xlsx csv 匯入 檔案', run: () => import('./list.mjs').then((m) => m.openFile()) }],
  tools: sheetTools,
  samples: async ({ create }) => { const [{ startOf }, { pack }, { Book }] = await Promise.all([import('./starts.mjs'), import('./model.mjs'), import('../../calc/sheet.mjs')]); create('sheet', { title: '這個月的花費', ...pack(new Book(startOf('ledger').make())) }); }
});
