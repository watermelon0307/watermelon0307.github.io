/* 只發布本頁已內建的介面實驗。測試資格只決定顯示，不可作為 API 授權。 */
(function (W) {
  'use strict';
  const definitions = {
    remaining: {
      title: '只看未試項目', versions: ['隱藏已勾選的項目，保留試用進度。'],
      issue: '要取消勾選，請先關閉這個篩選。'
    },
    finder: {
      title: '內測清單快搜', versions: ['依標題尋找試用項目和已知問題。', '同時搜尋清單的標題與說明文字。'],
      issue: '只比對連續文字，暫時無法辨識同義詞。'
    }
  };
  const names = { development: '開發', test: '測試', beta: 'Beta', production: '正式' };
  const listeners = new Set();
  const own = (o, k) => o && Object.prototype.hasOwnProperty.call(o, k);
  const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const ids = Object.keys(definitions);
  const policyURL = new URL('experiment-policy.json', document.currentScript.src);
  let env = '', key = '', release = {}, status = '正在確認測試資格…';
  let temporaryOff = false, outstanding;
  function read() {
    if (!key) return {};
    try {
      const raw = W.localStorage.getItem(key);
      if (raw === null) return {};
      const flags = JSON.parse(raw);
      if (object(flags) && Object.keys(flags).every(k => ids.includes(k) && typeof flags[k] === 'boolean')) return flags;
    } catch (e) { /* 損毀或未授權，保留原始資料，僅允許還原 */ }
    return null;
  }
  function snapshot() {
    const flags = read();
    const message = status || (!flags ? '無法讀取實驗設定，已使用原版。' :
      temporaryOff ? '這次開啟已停用實驗，未能儲存變更。' : '');
    const items = ids.map(id => {
      const d = definitions[id];
      const version = release[id] || 0;
      const eligible = !message && version > 0;
      return { id, title: d.title, issue: d.issue, version,
        note: d.versions[(version || 1) - 1], eligible, on: eligible && flags[id] === true };
    });
    return { environment: names[env] || '', items, message, canReset: !!key && (temporaryOff || !flags || ids.some(id => flags[id])) };
  }
  function notify() {
    const state = snapshot();
    for (const fn of listeners) fn(state);
  }
  function apply(policy) {
    // 網路失敗仍能自行刪除上次已核對環境的選擇。
    release = {};
    status = '無法確認發布版本，暫時使用原版。';
    if (policy?.schema !== 1 || !object(policy.hosts) || !object(policy.releases)) return;
    const host = W.location.hostname;
    const tier = own(policy.hosts, host) && policy.hosts[host];
    if (typeof tier !== 'string' || !own(names, tier)) {
      env = ''; key = ''; status = '這個站點尚未開放測試。'; return;
    }
    env = tier;
    key = 'warmth.local.experiments.v1.' + env;
    if (policy.enabled === false) { status = '實驗功能已暫停，現正使用原版。'; return; }
    const versions = policy.releases[env];
    if (policy.enabled !== true || !object(versions)) return;
    for (const id of ids) {
      const v = versions[id];
      if (Number.isInteger(v) && v >= 1 && v <= definitions[id].versions.length) release[id] = v;
    }
    status = '';
  }
  async function fetchRelease() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let data;
    try {
      const res = await W.fetch(policyURL, { mode: 'same-origin', credentials: 'omit', redirect: 'error',
        cache: 'no-store', signal: controller.signal });
      if (res.ok) data = await res.json();
    } catch (e) { /* 未取得新發布狀態時不啟用實驗 */ }
    finally { clearTimeout(timeout); }
    apply(data);
    notify();
  }
  function refresh() {
    if (!outstanding) outstanding = fetchRelease().finally(() => { outstanding = null; });
    return outstanding;
  }
  function set(id, on) {
    if (typeof on !== 'boolean' || !snapshot().items.some(x => x.id === id && x.eligible)) return false;
    const flags = read();
    if (!flags) return false;
    try {
      flags[id] = on;
      W.localStorage.setItem(key, JSON.stringify(flags));
      temporaryOff = false;
    } catch (e) { temporaryOff = true; }
    notify();
    return !temporaryOff;
  }
  function reset() {
    if (!key) return false;
    try { W.localStorage.removeItem(key); temporaryOff = false; }
    catch (e) { temporaryOff = true; }
    notify();
    return !temporaryOff;
  }
  function subscribe(fn) {
    listeners.add(fn);
    fn(snapshot());
    return () => listeners.delete(fn);
  }
  W.WarmthExperiments = Object.freeze({ snapshot, set, reset, subscribe, refresh });
  W.addEventListener('storage', e => { if (e.key === key || e.key === null) { temporaryOff = false; notify(); } });
  W.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  refresh();
})(window);
