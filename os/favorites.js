/* 餘溫 WARMTH OS · 收藏夾（收藏聊天記錄）
 *
 * 把喜歡的對話存起來，之後在「收藏夾」慢慢看。資料存在這台裝置（localStorage）。
 *   WarmthFavorites.add({ text, from:'me'|'char', charId, charName, at, note, kind?, dur?, raw? })
 *     語音訊息：kind:'voice'、dur（秒）、raw（原文，含〔輕笑〕這類聲音標記，播放時交給 /api/tts）
 *   WarmthFavorites.list({ charId? }) → [最新在前]
 *   WarmthFavorites.remove(id) / setNote(id,note) / clear() / count()
 * 聊天層（長按訊息 → 收藏）接 add() 就能把那則收進來；檢視頁 Favorites.html 讀這個 store。
 */
(function (root) {
  'use strict';
  var KEY = 'warmth.favorites.v1';
  var MAX = 500;

  var mem = null;
  function store() {
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) { /* 略過 */ }
    if (!mem) mem = { _d: {}, getItem: function (k) { return this._d[k] == null ? null : this._d[k]; }, setItem: function (k, v) { this._d[k] = String(v); } };
    return mem;
  }
  function read() { try { var a = JSON.parse(store().getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function write(a) { try { store().setItem(KEY, JSON.stringify(a.slice(0, MAX))); return true; } catch (e) { return false; } }
  function uid() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function add(rec) {
    rec = rec || {};
    var item = {
      id: uid(),
      text: String(rec.text == null ? '' : rec.text).slice(0, 4000),
      from: rec.from === 'me' ? 'me' : 'char',
      charId: rec.charId != null ? String(rec.charId) : '',
      charName: String(rec.charName || '').slice(0, 60),
      at: rec.at ? +rec.at : Date.now(),
      savedAt: Date.now(),
      note: String(rec.note || '').slice(0, 300)
    };
    if (rec.kind === 'voice') {
      item.kind = 'voice';
      item.dur = Math.max(1, Math.min(60, Math.round(+rec.dur) || Math.ceil(Array.from(item.text).length / 4) || 1));
      if (rec.raw && String(rec.raw) !== item.text) item.raw = String(rec.raw).slice(0, 4000);
    }
    if (!item.text.trim()) return null;   // 純空白不收
    var a = read();
    if (a.some(function (x) { return x.text === item.text && x.charId === item.charId && x.at === item.at; })) return null; // 同一則不重複收
    a.unshift(item); write(a);
    try { document.dispatchEvent(new CustomEvent('warmth:favorites', { detail: { action: 'add', id: item.id } })); } catch (e) { /* 略過 */ }
    return item;
  }
  function list(opts) {
    opts = opts || {}; var a = read();
    if (opts.charId != null) a = a.filter(function (x) { return x.charId === String(opts.charId); });
    return a;
  }
  function remove(id) {
    var a = read().filter(function (x) { return x.id !== id; }); write(a);
    try { document.dispatchEvent(new CustomEvent('warmth:favorites', { detail: { action: 'remove', id: id } })); } catch (e) { /* 略過 */ }
    return a;
  }
  function setNote(id, note) {
    var a = read(); a.forEach(function (x) { if (x.id === id) x.note = String(note || '').slice(0, 300); }); write(a); return a;
  }
  function clear() { write([]); try { document.dispatchEvent(new CustomEvent('warmth:favorites', { detail: { action: 'clear' } })); } catch (e) { /* 略過 */ } return []; }
  function count() { return read().length; }

  var API = { add: add, list: list, remove: remove, setNote: setNote, clear: clear, count: count, KEY: KEY };
  root.WarmthFavorites = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
