// 整頁執行一個應用：#/genesis/app/<id>/<頁>?參數。每一頁都是一筆網址，返回鍵會一頁一頁退。
import { html, useEffect } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { usePane, useBare } from '../core/router.mjs';
import { Btn, Empty, IconBtn, menu } from '../core/ui.mjs';
import { AppRunner } from './runner.mjs';
import { specOf } from './install.mjs';

const partsOf = (path) => (Array.isArray(path) ? path : String(path || '').split('/')).filter(Boolean);
export function AppScreen({ id, path, query = {} }) {
  const pane = usePane(), app = store.get(id), spec = app && !app.deletedAt ? specOf(app) : null, [first] = partsOf(path), base = '#/genesis/app/' + id; useBare(true);
  // 網址後面是一筆資料：打開講這張表的那一頁
  const rec = first && first.startsWith('record_') ? store.get(first) : null, table = rec && Object.entries(app?.tables || {}).find(([, c]) => c === rec.collectionId)?.[0], target = table && spec?.pages.find((p) => p.of === table);
  useEffect(() => { if (!rec) return; if (target) pane.go(`${base}/${target.id}?id=${rec.id}`, { replace: true }); else import('../views/index.mjs').then((m) => { const s = m.collectionSource(rec.collectionId); if (s) m.openRecord(s, rec); pane.go(base, { replace: true }); }); }, [rec?.id, target?.id]);
  useEffect(() => { if (app) store.update(id, { openedAt: new Date().toISOString() }, { undo: false, keepTime: true }); }, [id]);
  if (!spec) return html`<div class="gn-lost"><${Empty} icon="app-window" title=${app?.deletedAt ? '這個應用在垃圾桶裡' : '找不到這個應用'} text=${app?.deletedAt ? '救回來之後，資料也會一起回來。' : '它可能已經刪掉了。'} action=${html`<${Btn} onClick=${() => (app?.deletedAt ? store.restore(id) : pane.go('#/genesis'))}>${app?.deletedAt ? '救回來' : '回到造物'}</${Btn}>`} /></div>`;
  const page = first && spec.pages.some((p) => p.id === first) ? first : spec.start && spec.pages.some((p) => p.id === spec.start) ? spec.start : spec.pages[0]?.id;
  const navigate = (to, params = {}, { replace } = {}) => { if (to === null) return pane.back ? pane.back() : pane.go(base, { replace: true }); const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])).toString(); pane.go(`${base}/${to}${q ? '?' + q : ''}`, { replace }); };
  const more = (e) => menu(e.currentTarget, [{ label: '編輯這個應用', icon: 'pencil-ruler', run: () => pane.go('#/genesis/build/' + id) }, { label: '看資料', icon: 'table', run: () => pane.go(`#/genesis/build/${id}/data`) }, { label: '發布與匯出', icon: 'share', run: () => pane.go('#/genesis/publish/' + id) }, '-', { label: '回到造物', icon: 'magic-wand', run: () => pane.go('#/genesis') }], { title: app.title });
  return html`<${AppRunner} app=${app} page=${page} params=${query} onNavigate=${navigate} class="is-screen" bar=${{ left: html`<${IconBtn} n="x" label="離開應用" onClick=${() => pane.go('#/genesis')} />`, right: html`<${IconBtn} n="dots-three" label="更多" onClick=${more} />` }} />`;
}
