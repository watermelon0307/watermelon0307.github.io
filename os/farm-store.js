/* 小小田園 PIXEL FARM · 存檔（window.FarmStore）
 *
 * 存在這台裝置的 localStorage：
 *   warmth.farm.v1.index        [{ id, name, farmName, type, day, gold, at }]   存檔清單
 *   warmth.farm.v1.w.<id>       世界快照（FarmSim.serialize）
 *   warmth.farm.v1.b.<id>       前一天早上的備份（今天的存檔壞掉時可以退回去）
 *   warmth.farm.v1.set          { sfx, music, last }
 * 存不進去（空間滿了）會回 false，畫面要告訴玩家，不會假裝存好了。
 */
(function () {
  'use strict';
  var P = 'warmth.farm.v1.';
  function get(k) { try { var v = localStorage.getItem(P + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(P + k); else localStorage.setItem(P + k, typeof v === 'string' ? v : JSON.stringify(v)); return true; } catch (e) { try { console.warn('[小小田園] 存檔失敗：' + (e && e.name)); } catch (e2) { /* 略過 */ } return false; } }
  function raw(k) { try { return localStorage.getItem(P + k); } catch (e) { return null; } }
  function list() { var a = get('index'); return Array.isArray(a) ? a.filter(function (x) { return x && x.id; }).sort(function (p, q) { return (q.at || 0) - (p.at || 0); }) : []; }
  function newId() { return 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function save(state, opt) {
    if (!state.id) state.id = newId();
    var S = window.FarmSim, str = S.serialize(state);
    if (opt && opt.backup) { var old = raw('w.' + state.id); if (old) set('b.' + state.id, old); }
    if (!set('w.' + state.id, str)) return false;
    var idx = list().filter(function (x) { return x.id !== state.id; });
    idx.unshift({ id: state.id, name: state.name, farmName: state.farmName, type: state.type, day: state.day, gold: state.gold, at: Date.now() });
    set('index', idx);
    return true;
  }
  function load(id, backup) { var str = raw((backup ? 'b.' : 'w.') + id); if (!str) return null; try { var s = window.FarmSim.parse(str); s.id = id; return s; } catch (e) { return null; } }
  function remove(id) { set('w.' + id, null); set('b.' + id, null); set('index', list().filter(function (x) { return x.id !== id; })); }
  function settings() { var s = get('set') || {}; return { sfx: s.sfx !== false, music: s.music !== false, last: s.last || '' }; }
  function setSettings(p) { var s = settings(); Object.keys(p).forEach(function (k) { s[k] = p[k]; }); set('set', s); return s; }
  window.FarmStore = { list: list, save: save, load: load, remove: remove, hasBackup: function (id) { return !!raw('b.' + id); }, settings: settings, setSettings: setSettings };
})();
