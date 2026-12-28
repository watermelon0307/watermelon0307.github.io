/* WARMTH OS 桌寵入口。未啟用、尚未領養或桌面還沒顯示，不載入畫布、角色或狀態引擎。 */
(() => {
  'use strict';
  if (window.WarmthPet) return;
  let desktop, pending, attempt = 0, retry = false;
  let parked = false, left = false, enabled = false, stopwatch = false;
  const busy = new Map();
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
  }
  function foreground() {
    return enabled && !left && !parked && !document.hidden && window.WarmthOS?.visible &&
      !document.documentElement.classList.contains('wos-legacy');
  }
  function script(file, key) {
    if (window[key]) return Promise.resolve(true);
    return new Promise(resolve => {
      const el = document.createElement('script');
      el.src = new URL('os/pet-' + file + '.js', document.baseURI).href;
      el.onload = () => resolve(!!window[key]);
      el.onerror = () => { el.remove(); resolve(false); };
      document.head.appendChild(el);
    });
  }
  async function load() {
    // props 需要 rig，anims 需要 props。畫布、造型與存檔互相獨立。
    const hash = attempt ? '#retry-' + attempt : '';
    const [view, anims, look, store] = await Promise.all([
      import('./pet-desktop.mjs' + hash).catch(() => { attempt++; return null; }),
      script('rig', 'PetRig').then(ok => ok && script('props', 'PetProps')).then(ok => ok && script('anims', 'PetAnims')),
      script('look', 'PetLook'), script('store', 'PetStore')
    ]);
    pending = null;
    if (!foreground() || window.YWIdn?.isCurrent?.() === false) return;
    if (!view || !anims || !look || !store) {
      if (retry) refresh();
      return;
    }
    desktop = view.create({foreground, busy});
    desktop.signal('stopwatch', stopwatch);
    desktop.refresh();
  }
  function refresh() {
    if (left) return;
    const data = read('warmth.pet2');
    enabled = data?.v === 2 && Array.isArray(data.pets) && data.pets.length > 0 && read('warmth.fx')?.pet !== false;
    if (!foreground()) { desktop?.suspend(!enabled); return; }
    if (desktop) { desktop.refresh(); return; }
    if (pending) { retry = true; return; }
    retry = false;
    pending = load();
  }
  function start() {
    window.addEventListener('storage', e => {
      if (!e.key || e.key === 'warmth.fx' || (e.key === 'warmth.pet2' && (!desktop || !enabled))) refresh();
    });
    window.addEventListener('wos:shell-visible', () => queueMicrotask(refresh));
    window.addEventListener('pagehide', () => { parked = true; desktop?.suspend(); });
    window.addEventListener('pageshow', () => { if (parked) { parked = false; refresh(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden) desktop?.suspend(); else refresh(); });
    document.addEventListener('yw:owner-leaving', () => {
      left = true; enabled = false; busy.clear(); desktop?.suspend(true);
    });
    window.addEventListener('online', () => { if (enabled && !desktop) refresh(); });
    refresh();
  }
  window.WarmthPet = Object.freeze({
    reload: refresh,
    busy(key, on, label) {
      if (!key || left) return;
      if (on) busy.set(String(key), String(label || '')); else busy.delete(String(key));
      desktop?.kick();
    },
    signal(name, value) {
      if (name === 'stopwatch') { stopwatch = !!value; desktop?.signal(name, value); }
    },
    earn(src, note) { return enabled && desktop ? desktop.earn(src, note) : 0; },
    get state() { return desktop?.state || []; },
    get visible() { return !!desktop?.visible; },
    open() { desktop?.open(); }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
