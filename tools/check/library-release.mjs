import { setTimeout as delay } from 'node:timers/promises';

// Pages 與驗收工作同時啟動。10 分鐘工作上限內留出 checkout、Node 與結束時間。
export async function verifyRelease(markers, files, verify, {
  budget = 510_000, interval = 25_000, now = () => performance.now(), sleep = delay, warn = console.warn
} = {}) {
  const deadline = now() + budget;
  const remaining = () => Math.floor(deadline - now());
  async function missing(paths) {
    const failed = new Set(paths);
    for (let start = 0; start < paths.length && remaining() > 0; start += 4) {
      await Promise.all(paths.slice(start, start + 4).map(async path => {
        const timeout = Math.min(30_000, remaining());
        if (timeout <= 0) return;
        try {
          await verify(path, timeout);
          failed.delete(path);
        } catch (error) {
          warn(path, String(error.message || error).slice(0, 170));
        }
      }));
    }
    return [...failed];
  }

  let pending = files;
  let failed = markers;
  while (remaining() > 0) {
    failed = await missing(markers);
    if (failed.length) {
      // 曾讀到不同版本時，先前通過的檔案也必須重新驗收。
      pending = files;
    } else {
      pending = await missing(pending);
      failed = pending;
      if (!pending.length) {
        failed = await missing(markers);
        if (!failed.length && remaining() >= 0) return;
        pending = files;
      }
    }
    if (remaining() <= interval) break;
    warn('等待 Pages 同步，' + interval / 1000 + ' 秒後再驗收。');
    await sleep(interval);
  }
  throw new Error('未能在期限內核對公開版本，尚待確認 ' + (failed.length ? failed : markers).join(', '));
}
