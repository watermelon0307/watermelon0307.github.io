// 首次安裝會從餘溫外殼或未控制的分頁切到芝芝，不能因此重整正在輸入的頁面。
const worker = new URL('../sw.js', import.meta.url);
const scope = new URL('./', worker).pathname;
const retryDelays = [3000, 15000];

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
  let current, retries = 0, connecting = false, offered, timer, inspectCurrent;
  let state, from, checking, done=0, interruptions=0;
  // 手動檢查和原有的每小時檢查共用同一個請求。這裡只查詢與下載，不會套用更新。
  function check() {
    if (checking) return checking;
    const r = current;
    if (host.navigator.onLine === false) return Promise.resolve('offline');
    if (!r) return Promise.resolve('failed');
    if (r.waiting || r.installing) return Promise.resolve('pending');
    const active = r.active, before = interruptions;
    checking = Promise.resolve().then(() => r.update()).then(() => {
      if (current !== r || active !== r.active || r.waiting || r.installing) return 'pending';
      // 有些瀏覽器在 update() 結束前就已回報安裝失敗。只清掉上一次的中斷提示。
      if (interruptions !== before) return 'failed';
      if (state === 'interrupted') report('ready');
      return 'unchanged';
    }, () => host.navigator.onLine === false ? 'offline' : 'failed')
      .finally(() => { checking = null; });
    return checking;
  }
  const report = (next, retry = true) => {
    if (next === 'interrupted') interruptions++;
    const autoRetry = next === 'paused' && retry && retries < retryDelays.length && !current?.active && !current?.waiting;
    if (autoRetry) scheduleRetry();
    else cancelRetry();
    state = next;
    if (current?.installing !== from) { from=current?.installing; done=0; }
    onStatus({ state, retry: state === 'paused' ? resume : null, ...(autoRetry && { autoRetry }),
      ...((state === 'ready' || state === 'interrupted') && { check }) });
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
  function cancelRetry() {
    if (timer != null) host.clearTimeout(timer);
    timer = undefined;
    host.removeEventListener('online', autoResume);
    host.removeEventListener('online', resume);
  }
  function scheduleRetry() {
    if (timer != null) return;
    if (host.navigator.onLine === false) {
      host.addEventListener('online', autoResume, {once:true});
    } else {
      timer = host.setTimeout(autoResume, retryDelays[retries]);
    }
  }
  function autoResume() { timer = undefined; return resume(true); }
  function resume(automatic) {
    if (connecting || current?.active || current?.waiting ||
        (current?.installing && current.installing.state !== 'redundant')) return;
    cancelRetry();
    if (host.navigator.onLine === false) {
      report('paused');
      // 手動要求仍有效，即使兩次自動重試都已用完。
      if (automatic !== true) {
        cancelRetry();
        host.addEventListener('online', resume, {once:true});
      }
      return;
    }
    if (automatic === true) {
      if (retries >= retryDelays.length) return;
      retries++;
    }
    return connect();
  }
  async function connect() {
    connecting = true;
    report('installing');
    let r;
    // 每次發版改動的往往只有 importScripts 載入的 files.js。
    // 使用預設 imports 時，瀏覽器可能只驗證 sw.js 而沿用未到期的舊版本清單。
    try { r = await service.register(worker, { scope, updateViaCache: 'none' }); }
    catch (e) {
      report('paused', !['SecurityError','NotAllowedError','NotSupportedError'].includes(e?.name));
      console.warn('無法準備離線使用', e);
      return;
    }
    finally { connecting = false; }
    if (!r) { report('unavailable'); return; }
    if (current !== r) {
      if (!current) host.setInterval(check, 3600000);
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
        // 影像工具直達頁可先開新版網頁，尚未由芝芝的 worker 控制。
        // 有已啟用和等待中的兩版，才需讓使用者決定何時套用。
        if (installed && r.waiting) {
          if (offered !== r.waiting) { offered = r.waiting; onWaiting(r); }
          return report('waiting');
        }
        if (installed && state === 'updating' && from?.state === 'redundant' && !r.installing)
          return report('interrupted');
        if (installed) return report(r.installing ? 'updating' : 'ready');
        if (r.waiting || r.active?.state === 'activating' || r.installing && r.installing.state !== 'redundant')
          return report('installing');
        report('paused');
      }
      r.addEventListener('updatefound', inspect);
      inspectCurrent = inspect;
    }
    // 同一個註冊物件也可能在重試前就完成安裝，或在 register 回傳前中斷。
    inspectCurrent();
  }
  return connect();
}
