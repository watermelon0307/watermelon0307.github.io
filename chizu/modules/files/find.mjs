// 全站搜尋裡的「檔案內容」：只列標題沒有、內文有的，不和一般結果重複。
import { go } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { load, allRows, snippet } from './data.mjs';
import { loadTexts, textOf } from './about.mjs';
import { typeInfo } from './types.mjs';

export async function findInside(q, signal) {
  await Promise.all([load(), loadTexts()]); if (signal?.aborted) return [];
  return allRows().filter((r) => !has([r.name, r.note, ...r.tags], q) && has(textOf(r.id), q)).slice(0, 8).map((r) => ({ id: r.id, icon: typeInfo(r.type).icon, title: r.name, sub: snippet(r.id, q), run: () => go('#/files/all?f=' + r.id) }));
}
