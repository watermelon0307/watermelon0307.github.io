// 表單存檔：表單開著的時候別人可能也改了同一個東西。只送自己動過的欄位，兩邊改到同一欄才問要用誰的。
// 共同日程、投票、問答區的編輯都走這裡（單元測試：tools/link-test/m1.test.mjs）。
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** was 打開表單時的樣子，patch 表單現在的樣子 → 只留自己改過的欄位 */
export function edits(was, patch) {
  const out = {}, data = {}; for (const k in patch) if (k !== 'data' && !same(was[k], patch[k])) out[k] = patch[k];
  for (const k in patch.data) if (!same(was.data[k], patch.data[k])) data[k] = patch.data[k];
  return Object.keys(data).length ? { ...out, data } : out;
}
/** 從打開到現在，別人動過我也動過的欄位，而且改成不一樣的 */
export const clash = (was, now, p) => { const hit = (a, b, c) => Object.keys(c || {}).some((k) => k !== 'data' && !same(a[k], b[k]) && !same(b[k], c[k])); return hit(was, now, p) || hit(was.data, now.data, p.data); };
/** 存。撞到了就問：tell(現在的樣子) 是那一行字。回傳有沒有存好（選了用對方的也算），按掉就是 false，留在表單裡 */
export async function keep(app, was, patch, tell = (x) => (x.editor && x.editor !== app.me ? app.room.nameOf(x.editor) : '別人') + '把同一個地方改成了不一樣的內容。') {
  const s = app.store, p = edits(was, patch), now = s.get(was.id); if (!Object.keys(p).length && now) return true;
  try { if (now && clash(was, now, p)) throw Object.assign(new Error(), { code: 'CONFLICT', item: now }); await s.save(was.id, p); return true; } catch (e) {
    if (e.code !== 'CONFLICT' || !e.item) throw e;
    const w = await app.stage.choose({ title: '對方剛剛也改了', text: tell(e.item), items: [{ id: 'mine', title: '用我的' }, { id: 'theirs', title: '用對方的' }] });
    if (w === 'mine') await s.save(was.id, p, { force: true }); return !!w;
  }
}
