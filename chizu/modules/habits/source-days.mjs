import { activityDays } from '../../core/activity-days.mjs';

// 畫面一開就能完成待辦、補寫手帳，連結的工具可能還在下載。
// 只暫存來源和日期。沒有對應習慣時，不需要先載入整套習慣功能。
let getUpdates, loading, retries = 0;
export function loadLinks() {
  if (loading) return loading;
  const url = new URL('./links.mjs', import.meta.url);
  if (retries) url.searchParams.set('retry', retries);
  loading = import(url.href).catch(error => {
    loading = null;
    // 瀏覽器可能沿用失敗的網址。等下次需要核對時再發出新請求。
    retries++;
    throw error;
  });
  return loading;
}

export function watchSourceDays(store) {
  if (getUpdates) return;
  let scheduled = false, updating;
  const schedule = () => {
    if (scheduled || !pending.size) return;
    if (!store.where('habit', h => !h.paused && !h.archived && pending.has(h.link)).length) {
      pending.clear();
      return;
    }
    scheduled = true;
    // 同一時段的改動只核對一次。上一批尚未完成或程式下載中，新的日期繼續合併。
    const delay = new Promise(done => setTimeout(done, 180));
    updating = Promise.all([updating, delay, loadLinks().catch(() => null)]).then(async ([,, links]) => {
      scheduled = false;
      if (!links) return false; // 下載失敗，保留日期供下次操作重試。
      const days = new Map(pending);
      pending.clear();
      try {
        await links.update(days);
        return true;
      } catch {
        // 重算中仍可能有新異動。合併回待辦的日期，下次依最新紀錄核對。
        for (const [key, set] of days) {
          if (!pending.has(key)) pending.set(key, set);
          else for (const day of set) pending.get(key).add(day);
        }
        return false;
      }
    });
  };
  const pending = activityDays(store, schedule);
  schedule();
  // 查詢只等待已排好的更新。即使後面還有操作，也不必一直等待。
  getUpdates = async () => {
    schedule();
    if (await updating === false && pending.size) throw new Error('習慣進度暫時無法更新，請稍後再試');
  };
}

export const pendingSourceDays = () => getUpdates?.();
