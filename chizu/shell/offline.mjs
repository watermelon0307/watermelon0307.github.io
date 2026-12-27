// 首次安裝會從餘溫外殼或未控制的分頁切到芝芝，不能因此重整正在輸入的頁面。
const worker = new URL('../sw.js', import.meta.url);
const scope = new URL('./', worker).pathname;
const grace = 330000;

export function watchController(service, changed) {
  const own = () => {
    const sw = service.controller;
    if (!sw?.scriptURL) return null;
    const url = new URL(sw.scriptURL, worker);
    return url.origin === worker.origin && url.pathname === worker.pathname ? sw : null;
  };
  let previous = own();
  service.addEventListener('controllerchange', () => {
    const before = previous;
    previous = own();
    if (previous && previous !== before) changed(!!before);
  });
}

// 安裝中斷可由使用者續傳。慢速網路若被瀏覽器中止，最多自動重試兩次。
// 只會補齊缺少的檔案，已經啟用的版本要經使用者確認才切換。
export function startOffline(service, onWaiting, host = window, onStatus = () => {}) {
  let current, retries = 0, connecting = false, offered, timer;
  let state, from, done=0;
  const report = next => {
    state = next;
    if (current?.installing !== from) { from=current?.installing; done=0; }
    onStatus({ state, retry: state === 'paused' ? resume : null });
  };
  service.addEventListener('message', event => {
    const data=event.data;
    // 只接受目前安裝中的版本。其他分頁切換或晚到的訊息不得把狀態退回下載中。
    if (data?.type!=='cz-offline-progress' || !from || event.source!==from ||
        current?.installing!==from || from.state!=='installing' ||
        (state!=='installing' && state!=='updating')) return;
    if (!Number.isSafeInteger(data.done) || !Number.isSafeInteger(data.total) ||
        data.done<=done || data.done>=data.total) return;
    done=data.done;
    onStatus({state,done,total:data.total,retry:null});
  });
  function resume() {
    if (connecting || current?.active || current?.waiting ||
        (current?.installing && current.installing.state !== 'redundant')) return;
    if (host.navigator.onLine === false) {
      report('paused');
      host.addEventListener('online', resume, { once: true });
      return;
    }
    return connect();
  }
  async function connect() {
    connecting = true;
    report('installing');
    let r;
    try { r = await service.register(worker, { scope }); }
    catch (e) { report('paused'); console.warn('無法準備離線使用', e); return; }
    finally { connecting = false; }
    if (!r) { report('unavailable'); return; }
    if (current !== r) {
      if (!current) host.setInterval(() => current.update().catch(() => {}), 3600000);
      current = r;
      const watched = new WeakSet();
      function inspect() {
        if (current !== r) return;
        // 註冊完成時可能已經進入 activating，不能只聽第一次 updatefound。
        for (const sw of [r.installing, r.waiting, r.active]) {
          if (!sw?.addEventListener || watched.has(sw)) continue;
          watched.add(sw);
          sw.addEventListener('statechange', inspect);
        }
        const installed = r.active && r.active.state !== 'redundant' && r.active.state !== 'activating';
        if (installed && r.waiting && service.controller) {
          if (offered !== r.waiting) { offered = r.waiting; onWaiting(r); }
          return report('waiting');
        }
        if (installed) return report(r.installing ? 'updating' : 'ready');
        if (r.waiting || r.active?.state === 'activating' || r.installing && r.installing.state !== 'redundant')
          return report('installing');
        report('paused');
      }
      r.addEventListener('updatefound', inspect);
      inspect();
    }
    if (!r.active && !r.waiting && retries < 2 && !timer) {
      retries++;
      timer = true;
      host.setTimeout(() => { timer = false; return resume(); }, grace);
    }
  }
  return connect();
}
