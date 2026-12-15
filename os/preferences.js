// 設定、短信、來電與主動聯繫共用。讀寫當前身分的現有儲存鍵，避免把整頁舊狀態寫回。
(function (root) {
  'use strict';
  if (root.YWPreferences) return;
  const key = 'warmth.settings', lowKey = 'warmth.lowpower';
  function latest() {
    const raw = localStorage.getItem(key);
    if (raw === null) return {};
    const obj = JSON.parse(raw);
    if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw Error('設定格式不正確');
    return obj;
  }
  function read() {
    try { return latest(); }
    catch (_) { return { notify:false, preview:'name' }; }
  }
  function save(patch, missingOnly = false) {
    try {
      const data = latest();
      let changed = false;
      for (const [field,value] of Object.entries(patch)) {
        if (['__proto__','constructor','prototype','low'].includes(field) || value === undefined) continue;
        if ((missingOnly && Object.hasOwn(data,field)) || data[field] === value) continue;
        data[field] = value;
        changed = true;
      }
      if (!changed) return true;
      const raw = JSON.stringify(data);
      localStorage.setItem(key,raw);
      return localStorage.getItem(key) === raw;
    } catch (_) { return false; }
  }
  function low() {
    try { return localStorage.getItem(lowKey) === '1'; } catch (_) { return false; }
  }
  function setLow(on) {
    try {
      if (on) localStorage.setItem(lowKey,'1');
      else localStorage.removeItem(lowKey);
      return localStorage.getItem(lowKey) === (on ? '1' : null);
    } catch (_) { return false; }
  }
  function minutes(s, fallback) {
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(s || ''));
    return m && +m[1]<24 ? +m[1]*60 + +m[2] : fallback;
  }
  function notifications() {
    const s = read(), from = minutes(s.dndFrom,1380), to = minutes(s.dndTo,480);
    const fmt = n => String(Math.floor(n / 60)).padStart(2,'0') + ':' + String(n%60).padStart(2,'0');
    return { notify:s.notify !== false, preview:s.preview === 'name' ? 'name' : 'full',
      dnd:s.dnd !== false, from, to, fromTxt:fmt(from), toTxt:fmt(to) };
  }
  function quiet(n = notifications(), date = new Date()) {
    if (!n.notify || !n.dnd || n.from === n.to) return false;
    const t = date.getHours()*60 + date.getMinutes();
    return n.from < n.to ? t >= n.from && t < n.to : t >= n.from || t < n.to;
  }
  function migrateMessages(cfg) {
    if (!cfg) return;
    const patch = {}, data = read();
    if (!Object.hasOwn(data,'dnd')) {
      const hour = (v,d) => Number.isInteger(+v) && +v >= 0 && +v < 24 ? +v : d;
      const start = hour(cfg.qs,23), end = hour(cfg.qe,8);
      if (cfg.quiet === false || start !== 23 || end !== 8) {
        patch.dnd = cfg.quiet !== false;
        if (start !== end) {
          patch.dndFrom = String(start).padStart(2,'0') + ':00';
          patch.dndTo = String(end).padStart(2,'0') + ':00';
        }
      }
    }
    if (cfg.preview === false) patch.preview = 'name';
    if ((cfg.low || cfg.rm) && !low() && !setLow(true)) return false;
    return save(patch,true);
  }
  // 只接受後端回覆的 aiChats。尚未完成的讀取不能取代後來的寫入。
  let version = 0, pending;
  function owner() { return root.WOS.draftOwner(); }
  async function proactive(body) {
    const account = owner();
    if (pending) {
      if (body) throw Error('另一項設定正在儲存');
      await pending.catch(()=>{});
      if (account !== owner()) throw Error('帳號已變更');
    }
    const turn = ++version;
    const request = root.WOS.api('/api/proactive', body ? {method:'PUT',body} : {});
    if (body) pending = request;
    try {
      const data = await request;
      if (account !== owner() || turn !== version) return {stale:true};
      if (!data || (typeof body?.aiChats === 'boolean' && data.aiChats !== body.aiChats)) throw Error('未確認私下聊天設定');
      const cached = typeof data.aiChats !== 'boolean' || save({priv:data.aiChats});
      return {data,cached};
    } finally { if (pending === request) pending = null; }
  }
  root.YWPreferences = Object.freeze({read,save,low,setLow,notifications,quiet,migrateMessages,proactive});
})(window);
