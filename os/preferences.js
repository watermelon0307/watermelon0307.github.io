// 設定、短信、來電與主動聯繫共用。讀寫當前身分的現有儲存鍵，避免把整頁舊狀態寫回。
(function install(root) {
  'use strict';
  if (root.YWPreferences) return;
  // A child whose own script failed can use this same implementation.
  // Resolve storage, requests and events in that child, never in the shell.
  function sameProfile(child) {
    try {
      const here=window.YWIdn, there=child.YWIdn;
      return child!==window && child.parent===window && child.location.origin===location.origin &&
        here?.isCurrent?.() && there?.isCurrent?.() && here.account===there.account && here.scope===there.scope;
    } catch { return false; }
  }
  function recover(child) {
    if (root!==window || !sameProfile(child)) return false;
    if (!child.YWPreferences) install(child);
    return true;
  }
  function storage() {
    if (root!==window && !sameProfile(root)) throw Error('使用者已切換');
    return root.localStorage;
  }
  const key = 'warmth.settings', lowKey = 'warmth.lowpower';
  function latest() {
    const raw = storage().getItem(key);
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
      storage().setItem(key,raw);
      const stored = storage().getItem(key) === raw;
      // A settings page in another window raises 'storage'. An in-shell
      // privacy change must remove local previews in this window too.
      if (stored && (patch.preview === 'name' || patch.notify === false)) {
        try { root.dispatchEvent(new root.Event('yw:notify-privacy')); } catch {}
      }
      return stored;
    } catch (_) { return false; }
  }
  // 延用既有鍵，避免舊版與不同入口同時保存兩份偏好。
  const keys=Object.freeze({
    send:'warmth.chat.sendKey', layout:'warmth.chat.look.style',
    character:'warmth.chat.look.character.', desktops:'warmth.local.desktops.'
  });
  function value(k, fallback) {
    try { return storage().getItem(k) ?? fallback; } catch (_) { return fallback; }
  }
  function write(k, next) {
    try {
      if (next === null) storage().removeItem(k);
      else storage().setItem(k,next);
      return storage().getItem(k) === next;
    } catch (_) { return false; }
  }
  function low() { return value(lowKey,'')==='1'; }
  function setLow(on) { return write(lowKey,on?'1':null); }
  const chat=Object.freeze({
    keys,
    modifier:()=>value(keys.send,'enter')==='mod',
    setModifier:on=>write(keys.send,on?'mod':'enter'),
    layout:()=>value(keys.layout,'warmth'),
    setLayout:id=>write(keys.layout,id==='warmth'?null:id),
    theme:id=>id ? value(keys.character+id,'') : '',
    setTheme:(id,code)=>!!id && write(keys.character+id,code || null)
  });
  // 靈動島造型：沒設＝跟著主題；'classic'＝經典黑；其他＝固定那一款（代號由 os/island-skins.js 檢查）
  const islandKey='warmth.island.skin';
  const island=Object.freeze({
    key:islandKey,
    skin:()=>value(islandKey,''),
    setSkin:id=>write(islandKey,id || null)
  });
  function desktopNames(uid,names) {
    const defaults=['桌面 1','桌面 2'];
    const legacy='warmth.desktops.names.v1';
    const k=uid ? keys.desktops+encodeURIComponent(uid) : legacy;
    const valid=arr=>Array.isArray(arr) && arr.length===2 && new Set(arr).size===2 &&
      arr.every(x=>typeof x==='string' && x.trim() && x.length<=32);
    if (names) return valid(names) && write(k,JSON.stringify(names));
    try {
      const arr=JSON.parse(value(k,'null'));
      if(valid(arr))return arr;
      // 舊版只保存改過的桌面。沿用裝置預設值，新名稱按帳號隔離。
      const from=uid ? JSON.parse(value(legacy,'null')) : arr;
      if(!Array.isArray(from))return defaults;
      const initial=defaults.map((name,i)=>typeof from[i]==='string' && from[i].trim() ? from[i].trim().slice(0,32) : name);
      return valid(initial) ? initial : defaults;
    } catch (_) { return defaults; }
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
  let version = 0, presenceVersion = 0, pending;
  const current = () => (root===window || sameProfile(root)) && (root.WOS.isCurrentProfile?.() ?? root.YWIdn?.isCurrent?.()) !== false;
  function owner() { return root.WOS.draftOwner(); }
  async function proactive(body, view) {
    if (!current()) return {stale:true};
    const account = owner();
    if (pending) {
      if (body) throw Error('另一項設定正在儲存');
      await pending.catch(()=>{});
      if (!current() || account !== owner()) return {stale:true};
    }
    // The identity switch and the count badge have different response
    // shapes. Neither read should invalidate the other. Writes still
    // invalidate both views, including an old profile's in-flight read.
    const status = view === 'presence';
    if (body) { ++version; ++presenceVersion; }
    else if (status) ++presenceVersion;
    else ++version;
    const turn = status ? presenceVersion : version;
    const stale = () => !current() || account !== owner() || turn !== (status ? presenceVersion : version);
    const path = view === 'presence' ? '/api/proactive?view=presence' :
      !body && view === 'count' ? '/api/proactive?view=count' : '/api/proactive';
    const request = root.WOS.api(path, body ? {method:'PUT',body} : {});
    if (body) pending = request;
    try {
      const data = await request;
      if (stale()) return {stale:true};
      if (!data || (typeof body?.aiChats === 'boolean' && data.aiChats !== body.aiChats)) throw Error('未確認私下聊天設定');
      const cached = typeof data.aiChats !== 'boolean' || save({priv:data.aiChats});
      return {data,cached};
    } catch (error) {
      if (stale()) return {stale:true};
      throw error;
    } finally { if (pending === request) pending = null; }
  }
  // 「我的」的在線／隱身＝「誰可以主動找你」的總開關（/api/proactive 的 mode）。
  // 恢復使用者的聯絡範圍。舊版偏好不能取代目前存檔。
  const MODES = ['all','chatted'];
  async function online(on, current) {
    if (on === undefined) return proactive();
    if (typeof on !== 'boolean') throw Error('請確認聯絡設定');
    const account = owner();
    const state = await proactive(null,'presence');
    if (state.stale || account !== owner()) return {stale:true};
    const {mode:before,previous,paused} = state.data;
    if (paused || !['none',...MODES].includes(before) ||
        (previous !== null && !MODES.includes(previous)) || (current && current !== before))
      return {stale:true};
    if (on === (before !== 'none')) return state;
    const legacy = on && !previous ? latest().onlinePrev : null;
    const mode = on ? (previous || (legacy == null || legacy === 'all' ? 'all' : 'chatted')) : 'none';
    const result = await proactive({mode,before,previous},'presence');
    if (!on && !result.stale && result.data?.mode === 'none') save({onlinePrev:before});
    return result;
  }
  root.YWPreferences = Object.freeze({recover,read,save,low,setLow,chat,island,desktopNames,notifications,quiet,migrateMessages,proactive,online});
})(window);
