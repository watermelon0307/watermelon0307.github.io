// 應用清單和欄位查詢只讀本機資料。範本庫、公式和設計器等確定需要再載入。
import {store} from '../../core/store.mjs';

export const apps = () => store.all('capp').sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt));
export const tablesOf = (app) => (app.tables || []).map((id) => store.get(id)).filter((c) => c && !c.deletedAt);
