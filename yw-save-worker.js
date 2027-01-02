// Same single-key record as the foreground save. Transfer only a copy of
// the exported bytes. An atomic reservation prevents an old worker from
// overwriting a later foreground save, account reset or backup restoration.
"use strict";
self.onmessage = ({data: {name, key, nonce, bytes, asBlob, receipt}}) => {
  const start = performance.now();
  const report = ok => self.postMessage({nonce, ok, ms: Math.round(performance.now() - start)});
  if (typeof name !== "string" || !name.startsWith("yuwen-html") ||
      typeof key !== "string" || !key.startsWith("sqlite:") ||
      typeof nonce !== "string" || !(bytes instanceof Uint8Array)) return report(false);
  const opening = indexedDB.open(name);
  opening.onupgradeneeded = () => opening.transaction.abort(); // never create or migrate
  opening.onerror = () => report(false);
  opening.onsuccess = () => {
    const db = opening.result;
    try {
      const tx = db.transaction("files", "readwrite");
      const store = tx.objectStore("files"), token = ["yw:pending-save", key];
      let written = false;
      tx.oncomplete = () => report(written);
      tx.onabort = () => report(false);
      const request = store.get(token);
      request.onsuccess = () => {
        if (request.result !== nonce) return;
        try {
          // The foreground selects the same format for saves and restores.
          store.put(asBlob===true ? new Blob([bytes]) : bytes,key);
          // A small completion receipt shares the reservation's existing
          // metadata slot. It is excluded from files and backups, replaced
          // on the next reservation, and cleared on foreground saves.
          if (receipt===true) store.put({saved:nonce},token);
          else store.delete(token);
          written=true;
        } catch {
          try { tx.abort(); } catch {}
        }
      };
    } catch { report(false); }
    finally { db.close(); }
  };
};
