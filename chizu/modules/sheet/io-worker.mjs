// 在背景讀大檔案。結果轉成一段文字傳回去：傳幾十萬格的物件很慢，傳一段字很快。
import { fromCSV, fromXLSX } from '../../calc/sheet.mjs';
onmessage = ({ data: { name, bytes } }) => {
  try {
    const excel = /\.xlsx$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b), { warnings, sheets, names } = excel ? fromXLSX(bytes) : fromCSV(bytes, { name: name.replace(/\.[^.]+$/, '').slice(0, 31).replace(/[[\]:*?/\\]/g, ' ') || '工作表 1', maxRows: 200000, ...(/\.tsv$/i.test(name) ? { delimiter: '\t' } : {}) });
    postMessage({ book: JSON.stringify({ sheets, ...(names ? { names } : {}) }), warnings: warnings || [], kind: excel ? 'xlsx' : 'csv' });
  } catch (e) { postMessage({ error: e?.name === 'ImportError' || e?.name === 'SheetError' ? e.message : '這個檔案沒有讀成功。確認它可以用別的程式打開，再試一次。' }); }
};
