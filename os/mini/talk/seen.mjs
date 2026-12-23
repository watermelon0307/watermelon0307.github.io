// 哪一話看到什麼時候。跟著帳號走，換一台裝置也不會又全部變成新的。
import { prefs } from '../../social/net.mjs';
export class Seen {
  constructor(app) { this.app = app; this.key = 'talk:seen:' + app.room.id; this.v = prefs.peek(this.key, {}) || {}; app.on(prefs.on(this.key, () => { this.v = prefs.peek(this.key, {}) || {}; })); }
  at(t, u) { return (this.v[t.id]?.[u] || 0) * 1000; }
  /** 這一話有幾則還沒看過的（別人寫的、已經看得到的） */
  fresh(t, u, g) { const s = this.at(t, u), me = this.app.me; let n = 0; for (const x of g?.open || []) if (x.author !== me && x.made > s) n++; return n; }
  all(t, view) { let n = 0; for (const [u, g] of view.units) n += this.fresh(t, u, g); return n; }
  put(t, u, now) {
    const s = Math.ceil(now / 1000), v = { ...this.v, [t.id]: { ...this.v[t.id], [u]: s } };
    for (const k in v) if (!this.app.store.get(k)) delete v[k];   // 已經刪掉的討論不用再記
    if (JSON.stringify(v).length > 28000) { const old = Object.entries(v).flatMap(([id, m]) => Object.entries(m).map(([k, at]) => [at, id, k])).sort((a, b) => a[0] - b[0]); for (const [, id, k] of old.slice(0, old.length >> 2)) delete v[id][k]; }
    this.v = v; prefs.set(this.key, v, 1500);
  }
}
