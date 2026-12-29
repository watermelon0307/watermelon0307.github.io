// Editors keep their existing device/profile keys and v1 payloads. Track the
// exact snapshot read by this editor. A stale render must not clear a newer
// draft in another editor. Never use a failed read as permission to replace it.
(function (root) {
  'use strict';
  root.WarmthStudioDraft = function (key, valid, alert) {
    const owner = root.WOS?.draftOwner?.();
    const current = () => (!root.WOS || (WOS.isCurrentProfile() && owner === WOS.draftOwner()));
    let snapshot, issue = '';
    function warn(message) {
      if (message !== issue) alert(message);
      issue = message;
      return false;
    }
    const conflict = () => warn('另一個視窗有不同的草稿。這裡的修改只留在此視窗，尚未覆寫。');
    const unavailable = () => warn('草稿還沒存好，請先保留這個視窗。可用空間恢復後，回來時會再試。');
    function read() {
      if (!current()) return null;
      try {
        const raw = localStorage.getItem(key);
        const data = raw === null ? null : JSON.parse(raw);
        if (raw !== null && !valid(data)) return null;
        snapshot = raw;
        return data;
      } catch { return null; }
    }
    function write(data) {
      if (!current()) return false;
      try {
        const raw = localStorage.getItem(key);
        if (raw !== snapshot && !(raw === null && snapshot === undefined)) {
          if (data) return conflict();
          issue = ''; // applied or discarded our own changes, leave the other draft alone
          return true;
        }
        const next = data ? JSON.stringify(data) : null;
        if (next !== raw) {
          if (next === null) localStorage.removeItem(key);
          else localStorage.setItem(key, next);
        }
        snapshot = next;
        issue = '';
        return true;
      } catch { return unavailable(); }
    }
    function watch(dirty, flush) {
      const check = e => {
        if (e.key !== key || !current() || !dirty()) return;
        try { if (localStorage.getItem(key) !== snapshot) conflict(); }
        catch { unavailable(); }
      };
      const retry = show => {
        if (!current()) return;
        flush();
        if (show && issue) alert(issue);
      };
      const onHide = () => retry(false);
      const onFocus = () => retry(true);
      const unbind = root.WOS?.onVisibility?.(retry);
      root.addEventListener('storage', check);
      root.addEventListener('pagehide', onHide);
      root.addEventListener('wos:discard', onHide);
      root.addEventListener('focus', onFocus);
      return () => {
        unbind?.();
        root.removeEventListener('storage', check);
        root.removeEventListener('pagehide', onHide);
        root.removeEventListener('wos:discard', onHide);
        root.removeEventListener('focus', onFocus);
      };
    }
    return { read, write, watch, current, failed: () => !!issue };
  };
})(window);
