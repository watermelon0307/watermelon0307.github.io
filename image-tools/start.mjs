// 舊版芝芝即使加上查詢參數也會交回同一份「掃描儀」。這一頁在它的
// 控制範圍外，沿用同源的帳號、資料和編輯器，不移除舊分頁的離線檔案。
const home = new URL('../chizu/', import.meta.url);
const query = new URLSearchParams(location.search);
const hash = location.hash.startsWith('#/') ? location.hash :
  query.get('tool') === 'stitch' ? '#/scan?tool=stitch' : '#/scan';
const local = /^(localhost|127\.)/.test(location.hostname);
const target = new URL(home);
if (local && query.has('sw')) target.search = '?sw';
target.hash = hash;

// 已經安裝支援影像工具的版本，直接使用它的離線檔案、讀字包與更新流程。
// 只有等待啟用的新版、其他應用的 worker、無回應，都不能代表目前可用。
async function installed(limit) {
  const service = navigator.serviceWorker;
  if (!service) return false;
  const registration = await Promise.race([service.getRegistration(home.href), limit]);
  if (registration === false) return false;
  // 首次使用且沒有其他快取控制時，由一般入口安裝離線版。
  if (!registration && !service.controller) return true;
  const active = registration?.active;
  if (!active || registration.scope !== home.href || active.state !== 'activated' ||
      new URL(active.scriptURL).pathname !== home.pathname + 'sw.js') return false;
  const {port1, port2} = new MessageChannel();
  try {
    return await Promise.race([limit, new Promise(resolve => {
      port1.onmessage = event => resolve(event.data === 'cz-image-tools' && registration.active === active);
      active.postMessage({type:'cz-image-tools'}, [port2]);
    })]);
  } finally { port1.close(); }
}

async function start() {
  let timer;
  const limit = new Promise(resolve => { timer = setTimeout(() => resolve(false), 650); });
  const available = await installed(limit).catch(() => false);
  clearTimeout(timer);
  if (available) {
    location.replace(target.href);
    return;
  }
  // 保留這個入口到使用者切換版本為止，重新整理也不會回到舊的佔位頁。
  history.replaceState(history.state, '', location.pathname + target.search + hash);
  // 先註冊新版工具，避免餘溫外殼或 HTTP 快取中同名的舊模組搶先註冊。
  await import('../chizu/modules/scan/module.mjs?images=1');
  await import('../chizu/shell/main.mjs?images=1');
}

start().catch(() => {
  const status = document.querySelector('#app > .le-start');
  if (!status) return;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '重新載入';
  retry.onclick = () => location.reload();
  status.dataset.failed = '';
  status.replaceChildren('無法開啟影像工具，請確認連線後再試。', retry);
});
