// 從《餘溫》的記帳帶過來：只讀不改。使用者按了才讀，先給他看有多少，再決定要不要帶。
import { blobs } from '../../core/blobs.mjs';
import { toDate } from '../../core/time.mjs';

const DB = 'warmth-ledger',
  KEEP = 'warmth.ledger.fallback',
  CAT = {
    food: '餐飲',
    transit: '交通',
    home: '居家',
    shopping: '購物',
    leisure: '娛樂',
    health: '醫療',
    study: '學習',
    wear: '服飾',
    gift: '禮物',
    other: '其他',
    salary: '薪水',
    bonus: '獎金',
    invest: '投資',
    income: '其他收入'
  };
// 沒有這個資料庫時不能順手建一個出來：升級事件代表它不存在，直接放棄
function open() {
  return new Promise((ok) => {
    let made = false,
      rq;
    try {
      rq = indexedDB.open(DB);
    } catch {
      return ok(null);
    }
    rq.onupgradeneeded = () => {
      made = true;
      rq.transaction.abort();
    };
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = (e) => {
      e.preventDefault?.();
      if (made)
        try {
          indexedDB.deleteDatabase(DB);
        } catch {
          /* 本來就沒有 */
        }
      ok(null);
    };
    rq.onblocked = () => ok(null);
  });
}
const all = (db, name) =>
  new Promise((ok) => {
    if (!db.objectStoreNames.contains(name)) return ok([]);
    const rq = db.transaction(name).objectStore(name).getAll();
    rq.onsuccess = () => ok(rq.result || []);
    rq.onerror = () => ok([]);
  });
const day = (at) => {
  const d = toDate(new Date(Number(at) || Date.parse(at)));
  return Number.isNaN(+d) ? null : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** → { items:[草稿], budget, photos, accounts }；餘溫裡沒有記過帳回 null */
export async function readWarmth() {
  let tx = [],
    acc = [],
    goals = [],
    meta = {};
  const db = await open();
  if (db) {
    try {
      [tx, acc, goals] = await Promise.all(['tx', 'accounts', 'goals'].map((n) => all(db, n)));
      meta = Object.fromEntries((await all(db, 'meta')).map((m) => [m.k, m.v]));
    } finally {
      db.close();
    }
  }
  if (!tx.length)
    try {
      const o = JSON.parse(localStorage.getItem(KEEP) || 'null');
      if (o) {
        tx = o.tx || [];
        acc = o.accounts || [];
        goals = o.goals || [];
        meta = { settings: o.settings, budget: o.budget };
      }
    } catch {
      /* 壞掉的備份就當沒有 */
    }
  const real = tx.filter((t) => !t.demo && Number(t.amount) > 0),
    nameOf = (id) => acc.find((a) => a.id === id)?.name || '',
    goalOf = (id) => goals.find((g) => g.id === id)?.name || '存錢',
    cur = /^[A-Z]{3}$/.test(meta.settings?.currency || '') ? meta.settings.currency : 'TWD';
  if (!real.length) return null;
  const items = real
    .map((t) => {
      const type = { income: 'in', transfer: 'transfer', saving: 'transfer' }[t.type] || 'out',
        category = type === 'transfer' ? null : CAT[t.cat] || (type === 'in' ? '其他收入' : '其他');
      return {
        type,
        amount: Number(t.amount),
        currency: cur,
        category,
        title: String(t.item || t.note || (t.type === 'saving' ? `存進「${goalOf(t.goal)}」` : type === 'transfer' ? '轉帳' : category)).slice(0, 120),
        note: t.item ? String(t.note || '') : '',
        date: day(t.at),
        account: nameOf(t.account),
        toAccount: t.type === 'saving' ? goalOf(t.goal) : nameOf(t.toAccount),
        photo: t.photo || null,
        importKey: 'warmth:' + t.id
      };
    })
    .filter((x) => x.date);
  const b =
    meta.budget && !meta.budget.demo
      ? {
          total: Number(meta.budget.total) || 0,
          cats: Object.fromEntries(
            Object.entries(meta.budget.cats || {})
              .map(([k, v]) => [CAT[k] || k, Number(v) || 0])
              .filter(([, v]) => v > 0)
          )
        }
      : null;
  return {
    items,
    budget: b && (b.total || Object.keys(b.cats).length) ? b : null,
    photos: items.filter((i) => i.photo).length,
    accounts: acc.filter((a) => !a.demo).length
  };
}
/** 收據照片存成這邊的檔案；讀不到的就略過 */
export async function warmthPhotos(ids) {
  const db = await open();
  if (!db) return new Map();
  const out = new Map();
  try {
    const rows = await all(db, 'photos');
    for (const p of rows)
      if (ids.has(p.id) && /^data:image\//.test(p.data || '')) {
        const b = await (await fetch(p.data)).blob();
        out.set(p.id, { id: await blobs.put(b, { name: '收據.jpg' }), name: '收據.jpg', mime: b.type, size: b.size });
      }
  } finally {
    db.close();
  }
  return out;
}
