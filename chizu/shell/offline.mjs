// 首次下載的檔案多，慢速網路下瀏覽器可能在約五分鐘後終止 install。
// sw.js 會核對逐檔快取，重新註冊只需補齊缺少的檔案。不清除快取或強制啟用。
const scope = new URL('../', import.meta.url).pathname;
const worker = new URL('../sw.js', import.meta.url);
const grace = 330000;

export function startOffline(service, onWaiting, host = window) {
  let current, retries = 0;
  const warn = e => console.warn('離線功能沒有裝成功', e);
  const resume = () => {
    if (current.active || current.waiting || (current.installing && current.installing.state !== 'redundant')) return;
    if (host.navigator.onLine === false) {
      host.addEventListener('online', resume, { once: true });
      return;
    }
    return connect();
  };
  async function connect() {
    let r;
    try { r = await service.register(worker, { scope }); }
    catch (e) { warn(e); return; }
    if (!r) return;
    if (current !== r) {
      if (!current) host.setInterval(() => current.update().catch(() => {}), 3600000);
      current = r;
      const wait = () => {
        if (current === r && r.waiting && service.controller) onWaiting(r);
      };
      const listen = () => r.installing?.addEventListener('statechange', wait);
      r.addEventListener('updatefound', listen);
      listen();
      wait();
    }
    // 已有版本時沿用原本的更新流程，保留使用者確認和手邊尚未儲存的工作。
    if (!r.active && !r.waiting && retries < 2) {
      retries++;
      host.setTimeout(resume, grace);
    }
  }
  return connect();
}
