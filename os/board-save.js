/* One local game per club, plus a last checkpoint and the previous game.
 * Keep v1 readable. Never clear a slot to signal a failed read. */
(function () {
  'use strict';
  function decode(raw) {
    if (!raw) return null;
    try {
      const s = JSON.parse(raw), cfg = s?.cfg;
      if (s?.v !== 1 || !['local','ai','drill'].includes(cfg?.mode) || cfg.fromHist ||
          !Array.isArray(s.ucis) || !s.ucis.every(u => typeof u === 'string')) return null;
      if (cfg.mode !== 'local' && (!cfg.opp || typeof cfg.opp.name !== 'string')) return null;
      if (cfg.mode === 'drill' && !cfg.drill) return null;
      if (s.clk && ![s.clk.w,s.clk.b].every(n => Number.isFinite(n) && n >= 0)) return null;
      if (s.pending && !['1-0','0-1','1/2-1/2'].includes(s.pending.result)) return null;
      return s;
    } catch { return null; }
  }
  function identifier(data) {
    if (!data) return '';
    return typeof data.gameId === 'string' && data.gameId || 'legacy-' + (data.t0 || data.t);
  }
  function open(key, notify) {
    const owner = window.WOS?.draftOwner?.();
    const damaged = new Map();
    const statsKey = key.replace(/\.live$/, '.stats');
    let historyRaw, retired = false;
    window.WOS?.onOwnerChange?.(() => { retired = true; });
    function owned() {
      return !retired && window.WOS?.isCurrentProfile?.() !== false && window.WOS?.draftOwner?.() === owner;
    }
    function read(suffix = '') {
      if (!owned()) throw Error('owner');
      return localStorage.getItem(key + suffix);
    }
    function write(suffix, value) {
      if (!owned()) throw Error('owner');
      localStorage.setItem(key + suffix, value);
      if (read(suffix) !== value) throw Error('write');
    }
    function fail(reason) {
      notify(reason === 'owner' ? '帳號已變更，請重新開啟棋社' :
        reason === 'conflict' ? '另一個視窗更新了存檔，已保留較新的進度' :
        '無法寫入棋局，請檢查裝置儲存空間後重試', 4500);
      return false;
    }
    function history() {
      try {
        if (!owned()) return {};
        const raw = localStorage.getItem(statsKey);
        const value = raw === null ? {} : JSON.parse(raw);
        if (!value || typeof value !== 'object' || Array.isArray(value) ||
            (value.hist != null && (!Array.isArray(value.hist) || value.hist.some(x=>!x || typeof x !== 'object')))) return {};
        historyRaw = raw;
        return value;
      } catch { return {}; }
    }
    function saveHistory(value) {
      try {
        if (!owned()) return fail('owner');
        if (historyRaw === undefined) {
          notify('無法讀取原有棋譜，已保留原檔', 4500);
          return false;
        }
        const raw = JSON.stringify(value);
        if (localStorage.getItem(statsKey) !== historyRaw) return fail('conflict');
        localStorage.setItem(statsKey,raw);
        if (localStorage.getItem(statsKey) !== raw) return fail('conflict');
        historyRaw = raw;
        return true;
      } catch {
        notify('無法儲存棋譜，請檢查裝置儲存空間', 4200);
        return false;
      }
    }
    function valid(raw, suffix = '') {
      return damaged.get(suffix) === raw ? null : decode(raw);
    }
    function inspect() {
      try {
        const raw = read(), data = valid(raw);
        const checkpoint = raw != null && !data && valid(read('.checkpoint'),'.checkpoint');
        const previous = valid(read('.previous'),'.previous');
        return {data, damaged:raw != null && !data, backup:checkpoint ? '.checkpoint' :
          previous && identifier(previous) !== identifier(data) ? '.previous' : null};
      } catch { return {unavailable:true}; }
    }
    function select(backup) {
      try {
        const suffix = backup ? inspect().backup : '';
        if (suffix == null) return null;
        const raw = read(), source = suffix ? read(suffix) : raw;
        const data = valid(source,suffix);
        return data && {raw, source, suffix, data};
      } catch { return null; }
    }
    function begin(selection) {
      try {
        const raw = read();
        if (selection && (selection.raw !== raw || selection.source !== read(selection.suffix))) return fail('conflict');
        const data = selection?.data;
        return {raw, selection, id:data ? identifier(data) : window.crypto?.randomUUID?.() ||
          Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
          revision:Number.isSafeInteger(data?.revision) ? data.revision : 0};
      } catch (e) {
        if (selection || !owned()) return fail(e.message);
        // Allow a local game when the browser has disabled storage. Do not
        // adopt any save that becomes readable later without comparing it.
        notify('目前無法使用儲存空間，本局將暫時只留在這個視窗',4500);
        return {unavailable:true};
      }
    }
    function current(ticket) {
      if (!ticket) return false;
      try {
        if (ticket.unavailable) return fail('unavailable');
        if (ticket.raw !== read()) return fail('conflict');
        if (ticket.selection?.suffix && ticket.selection.source !== read(ticket.selection.suffix)) return fail('conflict');
        return true;
      }
      catch (e) { return fail(e.message); }
    }
    function save(ticket, data) {
      if (!current(ticket)) return false;
      let suffix, backup;
      try {
        const old = valid(ticket.raw);
        const same = old && identifier(old) === ticket.id;
        // Opening and immediately leaving a new board is not a replacement.
        if (ticket.raw != null && !same && !data.ucis.length) return true;
        const raw = JSON.stringify({...data,gameId:ticket.id,revision:ticket.revision+1});
        if (!decode(raw)) throw Error('write');
        if (ticket.raw != null) {
          if (!old) suffix = '.unreadable';
          else if (!same) suffix = '.previous';
          else if (old.ucis.length !== data.ucis.length) suffix = '.checkpoint';
        }
        if (suffix) {
          backup = read(suffix);
          if (!current(ticket)) return false;
          write(suffix,ticket.raw);
        }
        if (ticket.raw !== read()) return fail('conflict');
        write('',raw);
        ticket.raw = raw;
        ticket.selection = null;
        ticket.revision++;
        return true;
      } catch (e) {
        // If the main write failed, don't strand the game being recovered
        // by replacing its only backup. Never undo another tab's update.
        try {
          if (suffix && backup !== undefined && read() === ticket.raw && read(suffix) === ticket.raw) {
            if (backup == null) localStorage.removeItem(key+suffix);
            else write(suffix,backup);
          }
        } catch { /* keep the primary intact and show the write failure */ }
        return fail(e.message);
      }
    }
    function finish(ticket) {
      if (!current(ticket)) return false;
      try {
        if (identifier(decode(ticket.raw)) !== ticket.id) return true;
        for (const suffix of ['.checkpoint','.previous','']) {
          const raw = read(suffix);
          if (identifier(decode(raw)) !== ticket.id) continue;
          if (!current(ticket) || read(suffix) !== raw) return false;
          localStorage.removeItem(key + suffix);
          if (read(suffix) != null) return fail('conflict');
        }
        ticket.raw = null;
        return true;
      } catch (e) { return fail(e.message); }
    }
    function reject(selection) {
      if (selection) damaged.set(selection.suffix, selection.source);
    }
    return {inspect,select,begin,save,finish,current,reject,owned,history,saveHistory};
  }
  window.WarmthBoardSave = Object.freeze({open});
})();
