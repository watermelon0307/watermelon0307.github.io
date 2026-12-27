// 全站搜尋：筆記、待辦、日程、收藏、附件文字……全部進同一份索引，搜尋列、[[連結]]、相關推薦、芝芝找資料都用它。
// 索引在閒置時分批建立，之後跟著資料變動更新；不會送到外部。
import { signal } from './lib.mjs';
import { store, ready } from './store.mjs';
import { kindInfo, kinds, titleOf, canLeave } from './registry.mjs';

let index = null, building = null, revision = 0;
const dirty = new Set();
export const searchSig = signal({ ready: false, done: 0, total: 0 });
const idle = () => new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 300 }) : setTimeout(r, 16)));
// 標題自己有一欄：內文開頭那一行一樣的標題不重複放，搜尋結果下面那行才不會又寫一次標題
const docOf = (o) => { const k = kindInfo(o.kind); let text = ''; try { text = k.text(o) || ''; } catch { /* 壞掉的物件不影響其他 */ } if (o.title && (text + '\n').startsWith(o.title + '\n')) text = text.slice(o.title.length + 1); return { title: o.title || '', text: text + (o.ocr ? '\n' + o.ocr : ''), tags: o.tags || [], kind: o.kind, time: o.updatedAt }; };
const skip = (o) => !o || o.deletedAt || o.secret || !kinds.has(o.kind) || kindInfo(o.kind).noSearch;

// 建立期間也會有編輯、移入垃圾桶及其他分頁帶來的變動。快照完成後再讀一次這些項目。
// 匯入備份沒有單筆清單，讓同一批等待中的查詢共用新一輪建置。
async function build() {
  await ready;
  const { SearchIndex } = await import('../text/search.mjs');
  while (!index) {
    const version = revision, ix = new SearchIndex(), list = store.everything().filter(o => !skip(o));
    dirty.clear();
    let t = performance.now();
    for (let i = 0; i < list.length; i++) {
      ix.add(list[i].id, docOf(list[i]));
      if (performance.now() - t > 10) {
        searchSig.value = { ready: false, done: i + 1, total: list.length };
        await idle();
        if (version !== revision) break;
        t = performance.now();
      }
    }
    if (version !== revision) continue;
    sync(ix);
    index = ix;
    searchSig.value = { ready: true, done: ix.size, total: ix.size };
  }
}

export async function openSearch() {
  while (!index) await (building ||= build().finally(() => { building = null; }));
  if (dirty.size) sync(index);
  return index;
}

store.on(e => {
  if (e.type === 'import') {
    revision++;
    index = null;
    dirty.clear();
    searchSig.value = { ready: false, done: 0, total: 0 };
  } else if (index || building) {
    const ids = e.ids || (e.changes || []).map(c => c.id);
    for (const id of ids) dirty.add(id);
  }
});

function sync(ix) {
  for (const id of dirty) {
    const o = store.peek(id);
    if (skip(o)) ix.remove(id);
    else ix.add(id, docOf(o));
  }
  dirty.clear();
}

// → [{ id, object, score, hits:[{ field, from, to, snippet }] }]。forAI：關閉的類別和上鎖的不回（還沒同意的由呼叫的人去問）
export async function search(q, { kinds: only, limit = 30, forAI = false, filter } = {}) {
  q = String(q || '').trim(); if (!q) return []; while (!index) await openSearch(); if (dirty.size) sync(index);
  const out = []; for (const r of index.search(q, { kinds: only, limit: limit * 3 })) { const o = store.peek(r.id); if (!o || skip(o) || (forAI && !canLeave(o)) || (filter && !filter(o))) continue; out.push({ ...r, object: o }); if (out.length >= limit) break; }
  return out;
}
export async function similar(id, k = 6) { while (!index) await openSearch(); if (dirty.size) sync(index); return index.similar(id, k + 4).map((r) => ({ ...r, object: store.peek(r.id) })).filter((r) => r.object && !skip(r.object)).slice(0, k); }
// 只比對名稱，給 [[ 與 @ 選單用（不用等索引）
export function quickFind(q, { kinds: only, limit = 12, except } = {}) {
  const s = q.trim().toLowerCase(), out = [];
  for (const o of store.everything()) { if (skip(o) || o.id === except || (only && !only.includes(o.kind))) continue; const t = titleOf(o).toLowerCase(), i = s ? t.indexOf(s) : 0; if (i < 0) continue; out.push([i === 0 ? (t.length === s.length ? 3 : 2) : 1, o]); }
  return out.sort((a, b) => b[0] - a[0] || (a[1].updatedAt < b[1].updatedAt ? 1 : -1)).slice(0, limit).map((x) => x[1]);
}
