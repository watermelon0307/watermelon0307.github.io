// 同步一個地點。一次跑完：收進這台的改動 → 拿別台的 → 疊起來、寫回 → 放上去並核對 → 附件 → 需要時做一份新的底稿。
// 每一步都先記在這台裝置（state）才動手，所以隨時斷掉都能接著做，重跑也不會重複。
//   local   { list, get, put(原樣放進來), destroy, flush, removed()→明確刪掉的 id, blobIdsIn, blob:{ get, has, put } }
//   state   { load()→{ meta, rows:Map, files:Map }, save({ meta, rows, files, drop }), clear }
//   rules   { wants(物件), maxFile }
import { diff, fold, order, mergeObject, same, contentOf } from './delta.mjs';
import { RepoError } from './repo.mjs';
import { sha256, utf8, gzip, steadyId } from './bytes.mjs';

const HOUR = 3600000, DAY = 24 * HOUR, PART = 1.5e6, MARK_DAYS = 90, GONE_DAYS = 180, GAP_DAYS = 14;
const BAD = new Set(['notfound', 'broken']), HALF_DAYS = 3;                              // 放到一半的完整一份：兩天內接著放，三天後當成沒用的清掉
const code = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
const sigOf = (o) => `${o.updatedAt}|${o.version}|${o.rev ?? ''}`;
const editsOf = (o) => (typeof o.version === 'string' ? o.rev : o.version) || 0;
const covers = (vector, c) => (vector[c.d] || 0) >= c.n;
const newer = (a, b) => (b ? b.at - a.at || (a.id < b.id ? 1 : -1) : -1);
const iso = (ms) => { const d = new Date(ms), off = -d.getTimezoneOffset(), a = Math.abs(off), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off < 0 ? '-' : '+'}${p(Math.floor(a / 60))}:${p(a % 60)}`; };

export class Engine {
  constructor({ repo, local, state, rules, name = '這台裝置', report = () => {}, now = Date.now, canDelete = false }) {
    Object.assign(this, { repo, local, state, rules: { wants: () => true, maxFile: 50e6, ...rules }, name, report, now, canDelete, out: { pushed: 0, pulled: 0, conflicts: 0, up: 0, down: 0, skipped: 0, waiting: 0 } });
  }
  async load() { const { meta, rows, files } = await this.state.load(); this.rows = rows; this.files = files; this.meta = meta || { repo: null, dev: code(8), tag: null, next: null, seq: 0, sent: 0, clock: 0, vector: {}, base: null, heads: {}, pending: [], since: { files: 0, bytes: 0 }, points: [], mine: [], bytes: 0 }; this.touched = new Set(); this.moved = new Set(); }
  async save() { const rows = [...this.touched], files = [...this.moved]; this.touched = new Set(); this.moved = new Set(); await this.state.save({ meta: this.meta, rows: rows.map((id) => this.rows.get(id)).filter(Boolean), files: files.map((id) => this.files.get(id)), drop: rows.filter((id) => !this.rows.has(id)) }); }
  tick(seen = 0) { this.meta.clock = Math.max(this.now(), this.meta.clock + 1, seen + 1); return this.meta.clock; }
  touch(row) { this.touched.add(row.id); return row; }
  // 這一筆要不要進出。只留在這台的，在這台永久刪除之後也記得（row.only），不會又被別台放回來
  here(id) { return this.local.get(id) || (this.rows.get(id)?.only ? { id, onlyHere: true } : null); }
  wants(o) { return this.rules.wants(o, (id) => this.here(id)); }
  stays(o) { return !!this.rules.stays?.(o, (id) => this.here(id)); }

  /** point：這次要留一份可以回去的還原點 */
  async run(opts) { try { return await this.once(opts); } catch (e) { if (e.code !== 'twin') throw e; return this.once(opts); } }
  async once({ point = false } = {}) {
    await this.load(); await this.meet(); this.report({ text: '看看有什麼改過', at: 0.05 });
    const heads = await this.repo.heads();
    if (this.meta.base) await this.commit(); else if (!heads.length) await this.seed();          // 第一次加入時先拿別台的再比，一樣的就不用放
    await this.pull(heads); await this.commit(); await this.push(); await this.carry();
    if (this.wantsBase(point)) await this.makeBase();
    if (this.canDelete) await this.tidy();
    this.meta.lastAt = this.now(); await this.save(); return this.out;
  }
  // 確認這裡放的還是原本那一份：整個不見的時候不自動重放，先讓人知道
  async meet() {
    const card = this.card = await this.repo.card();
    if (!card) throw new RepoError(this.meta.repo ? '這個地點裡，原本的備份不見了' : '這裡還沒有芝芝的備份', this.meta.repo ? 'gone' : 'empty', ['可能是資料夾被移走、改名，或磁碟沒有接上', '確定是真的不見了，再重新放一份']);
    if (card.lock && !this.repo.box) throw new RepoError('這裡的內容有加密，要先輸入通關密語', 'locked');
    if (this.meta.repo && this.meta.repo !== card.id) { await this.state.clear(); await this.load(); }      // 換了一份：重新認識，兩邊合在一起
    this.meta.repo = card.id;
  }

  // ── 收進這台的改動 ──
  async commit() {
    const list = this.local.list(), here = new Set(), changes = [], files = [], lostHere = [];
    for (const o of list) {
      here.add(o.id); const row = this.rows.get(o.id);
      if (this.stays(o)) { if (row && !row.only) Object.assign(this.touch(row), { only: true }, row.held ? null : { held: true, l: row.s }); continue; }      // 先停在這裡，之後說要一起同步就從這裡接
      if (!this.wants(o) || row?.held || row?.sig === sigOf(o)) continue;
      if (!row && o.sample && (editsOf(o) <= 1 || o.deletedAt)) continue;            // 沒動過的範例不用帶著走
      const d = row?.s ? diff(row.s, o) : { new: true, set: contentful(o) };
      if (!d) { row.sig = sigOf(o); this.touch(row); continue; }
      changes.push({ id: o.id, kind: o.kind, u: o.updatedAt, v: typeof o.version === 'string' ? o.rev : o.version, ...d });
    }
    const removed = await this.local.removed();
    for (const row of this.rows.values()) {
      if (!row.s || here.has(row.id) || row.held || !this.wants(row.s)) continue;
      if (removed.has(row.id)) changes.push({ id: row.id, kind: row.s.kind, u: iso(this.now()), kill: true });
      else lostHere.push(row.s);                        // 沒有刪除紀錄卻不見了：這台的資料庫壞過，補回來，不能當成刪除
    }
    if (lostHere.length) { this.local.put(lostHere); this.out.healed = (this.out.healed || 0) + lostHere.length; }
    if (!changes.length) return;
    for (const c of changes) if (c.set) for (const id of this.local.blobIdsIn(c.set)) { const f = await this.fileOf(id); if (f) files.push(f); }
    await this.local.flush();                                                         // 這台先存好，才記「已經收進去」；反過來的話，當掉會把舊的當成新的
    const seen = { ...this.meta.vector };
    for (const part of slices(changes)) {
      const n = ++this.meta.seq, at = this.tick(), ids = new Set(part.flatMap((c) => (c.set ? [...this.local.blobIdsIn(c.set)] : [])));
      this.meta.pending.push({ type: 'chizu.changes', version: 1, device: this.meta.dev, seq: n, at, seen, changes: part, files: files.filter((f) => ids.has(f.id)) });
      part.forEach((c, i) => { const row = this.rows.get(c.id) || { id: c.id, kind: c.kind, b: null, c: [], s: null }; this.rows.set(c.id, this.touch(row)); this.add(row, { ...c, d: this.meta.dev, n, at, i, k: seen }); const r = fold(row); row.s = r.s; row.lost = r.lost; const o = this.local.get(c.id); if (o && row.s && !diff(row.s, o)) row.sig = sigOf(o); });
      this.meta.vector[this.meta.dev] = n;
    }
    this.out.pushed += changes.length; await this.save();
  }
  add(row, c) { if (row.c.some((x) => x.d === c.d && x.n === c.n && x.i === c.i)) return false; row.c.push(c); row.c.sort(order); return true; }

  // ── 拿別台的改動 ──
  async pull(list) {
    const { meta, repo } = this, mine = await repo.name(meta.dev), bases = [];
    for (const h of list) {
      const old = meta.heads[h.name]; if (old && h.etag && old.etag === h.etag) continue;
      // 一張小卡壞了，不要讓大家都停住：自己的重放一張，別台的先用上次看到的
      let head; try { head = await repo.readJson(repo.headAt(h.name)); } catch (e) { if (!BAD.has(e.code)) throw e; if (h.name === mine) this.asked = true; continue; }
      if (h.name === mine) {
        // 整台複製到另一台（換機、還原系統備份）時，兩台會用同一個代號：每次放都換暗號，看到不是自己寫的就知道
        if (head.tag !== meta.tag && head.tag !== meta.next) { await this.rename(); throw new RepoError('這台裝置的代號和另一台一樣', 'twin'); }
        meta.sent = Math.max(meta.sent, head.seq); meta.pending = meta.pending.filter((p) => p.seq > head.seq);
      } else this.tick(head.at);
      meta.heads[h.name] = { etag: h.etag, dev: head.device, name: head.name, seq: head.seq, at: head.at, base: head.base, late: head.late || [], want: head.want || null, bad: head.bad || null }; if (head.base) bases.push(head.base);
    }
    if (meta.heads[mine] && !list.some((h) => h.name === mine)) this.asked = true;         // 自己的卡片不見了：重放一份完整的
    if (!meta.base && !list.length) return;
    const before = new Map(); await this.catchUp(bases, before);
    if (!meta.base && this.out.broken) throw new RepoError('放在這裡的內容讀不出來', 'broken', ['在還有內容的那台裝置打開芝芝，到「檢查備份能不能還原」檢查一次，再按「從這台補上去」']);
    if (!meta.base) throw new RepoError('另一台還在放第一份，等它放完再試', 'wait', ['讓另一台的芝芝開著，直到它顯示已備份']);
    // 別台說它少了我放的東西，或是讀不出我這一份：重放一份完整的
    if (Object.values(meta.heads).some((h) => { const n = h.want?.[meta.dev] || 0; return h.dev !== meta.dev && ((n > (meta.base.vector[meta.dev] || 0) && n <= meta.sent) || (h.bad && h.bad === meta.base.id)); })) this.asked = true;
    // 依序讀每台還沒看過的變更檔；某一台少了一個就先停在那裡，不影響其他台
    const got = [], todo = Object.values(meta.heads).flatMap((h) => Array.from({ length: Math.max(0, Math.min(h.seq, h.dev === meta.dev ? meta.sent : h.seq) - (meta.vector[h.dev] || 0)) }, (_, i) => [h.dev, (meta.vector[h.dev] || 0) + i + 1])), stuck = new Set();
    for (const [i, [dev, n]] of todo.entries()) {
      if (stuck.has(dev)) continue; this.report({ text: '讀別台的改動', at: 0.1 + 0.3 * (i / todo.length) });
      try { got.push(await repo.readJson(await repo.changeAt(dev, n))); meta.vector[dev] = n; } catch (e) { if (e.code !== 'notfound' && e.code !== 'broken') throw e; this.missed(dev, n, stuck); }
    }
    if (!this.out.gap) meta.want = null; else if (this.out.broken && meta.want.bad !== this.out.broken) Object.assign(meta.want, { bad: this.out.broken, told: false });
    for (const f of got.sort((a, b) => a.at - b.at)) {
      this.tick(f.at); meta.since.files++;
      f.changes.forEach((c, i) => { const row = this.rows.get(c.id) || { id: c.id, kind: c.kind, b: null, c: [], s: null }; this.rows.set(c.id, row); if (!before.has(c.id)) before.set(c.id, row.held ? row.l : row.s); this.add(row, { ...c, d: f.device, n: f.seq, at: f.at, i, k: f.seen }); });
      for (const x of f.files || []) this.know(x);
    }
    for (const h of Object.values(meta.heads)) for (const id of h.late || []) { const f = this.files.get(id); if (f?.big && !f.have) { delete f.big; f.up = true; this.moved.add(id); } }       // 原本太大沒放，後來補上的附件
    for (const row of this.rows.values()) if (row.held && !before.has(row.id) && this.wants(row.s || row.l || row)) before.set(row.id, row.l || null);       // 又勾回來的，接著上次的地方
    if (before.size) await this.apply(before); else await this.save();
    this.out.pulled += got.reduce((n, f) => n + f.changes.length, 0);
  }
  // 換到最新的底稿。那一份讀不出來也不要卡住：本來就有的照舊用自己的，並重放一份完整的；第一次加入的往前找一份讀得出來的，再接上後來的改動
  async catchUp(bases, before) {
    const { meta, repo } = this, tried = new Set(), attempt = async (b) => { tried.add(b.id); try { await this.adopt(b, before); return true; } catch (e) { if (!BAD.has(e.code)) throw e; this.asked = true; this.out.broken ||= b.id; return false; } };
    for (const b of [meta.base, ...bases].filter(Boolean).sort(newer)) if (b.id === meta.base?.id || (!tried.has(b.id) && (await attempt(b)))) return;
    for (const id of (await repo.points()).filter((x) => pointTime(x) && !tried.has(x)).sort().reverse()) if (await attempt({ id })) return;
  }
  // 少了別台的一個檔案：先停在那裡，請那一台補一份完整的；等了兩個星期還沒有，就跳過它
  missed(dev, n, stuck) {
    const { meta } = this, old = meta.want; if (old?.dev !== dev || old.seq !== n) meta.want = { dev, seq: n, at: this.now(), told: false };
    else if (this.now() - old.at > GAP_DAYS * DAY) { meta.vector[dev] = n; meta.want = null; meta.skips = { ...meta.skips, [dev]: n }; }
    if (meta.want) { stuck.add(dev); this.out.gap = { device: Object.values(meta.heads).find((h) => h.dev === dev)?.name || '', seq: n }; }
  }
  // 換一個新的代號；還沒放上去的改動改掛在新代號下
  async rename() {
    const { meta } = this, old = meta.dev, next = code(8), sent = meta.pending.length ? meta.pending[0].seq - 1 : meta.vector[old] || 0, map = new Map(meta.pending.map((p, i) => [p.seq, i + 1])), mine = (c) => c.d === old && map.has(c.n);
    for (const row of this.rows.values()) if (row.c.some(mine)) { row.c = row.c.map((c) => (mine(c) ? { ...c, d: next, n: map.get(c.n) } : c)).sort(order); this.touch(row); }
    meta.pending = meta.pending.map((p, i) => ({ ...p, device: next, seq: i + 1, seen: { ...p.seen, [old]: Math.min(p.seen[old] || 0, sent) } }));
    meta.vector = { ...meta.vector, [old]: sent, ...(meta.pending.length ? { [next]: meta.pending.length } : {}) }; Object.assign(meta, { dev: next, tag: null, next: null, seq: meta.pending.length, sent: 0, mine: [], points: [], heads: {} }); delete meta.making; await this.save();
  }
  /** 換成比較新的那份底稿。自己算得出來就不用下載 */
  async adopt(base, before) {
    const { meta, repo, rows } = this, index = await repo.readJson(repo.baseAt(base.id, 0)), v = index.vector, root = index.root || index.id;
    // 做那一份的裝置跳過了一個讀不到的改動，而這台看過：少掉的不是有人刪的，也要列出來讓人選
    const short = Object.entries(index.skips || {}).some(([d, n]) => (meta.vector[d] || 0) >= n && (meta.skips?.[d] || 0) < n);
    const kin = meta.base?.root === root && !short, set = () => { meta.base = { id: base.id, at: index.at, vector: v, root, size: index.size }; meta.since = { files: 0, bytes: 0 }; meta.skips = index.skips || null; };
    // 不是同一份長出來的（兩台同時第一次放）：這台記得的不算共同的上一版，不一樣的要列出來讓人選
    const keep = (row, s) => { if (!before.has(row.id)) before.set(row.id, !kin ? null : row.held ? row.l : s); };
    if (meta.base && index.prev === meta.base.id && Object.entries(v).every(([d, n]) => (meta.vector[d] || 0) >= n)) {
      const next = [...rows.values()].map((row) => { const r = fold({ ...row, c: row.c.filter((c) => covers(v, c)) }); return { row, b: r.s, dk: r.dk, ek: r.ek, c: row.c.filter((c) => !covers(v, c)) }; });
      if (digestOf(next.map((x) => x.b)) === index.digest) { for (const x of next) { const { row } = x; if (!row.c.length && !x.c.length) continue; keep(row, row.s); Object.assign(this.touch(row), { b: x.b, c: x.c, dk: x.dk, ek: x.ek }); } set(); return; }
    }
    const objects = new Map(), files = [];
    for (const [i, p] of index.parts.entries()) { this.report({ text: '讀底稿', at: 0.05 + 0.2 * (i / index.parts.length) }); const j = await repo.readJson(repo.baseAt(base.id, p.name)); if (j.type === 'chizu.backup') j.objects.forEach((o) => objects.set(o.id, o)); if (j.type === 'chizu.files') files.push(...j.files); }
    const mine = new Set(meta.pending.map((p) => p.seq)), own = (c) => c.d === meta.dev && mine.has(c.n);
    for (const id of new Set([...rows.keys(), ...objects.keys()])) {
      const row = rows.get(id) || { id, b: null, c: [], s: null }, o = objects.get(id) || null, left = row.c.filter(own);
      keep(row, row.s);
      // 底稿裡沒有、也沒有寫是刪掉的：只有這台有。忘掉它，接下來會當成新的放上去
      if (!o && !index.gone[id]) { if (left.length) Object.assign(this.touch(row), { b: null, c: left }); else { rows.delete(id); this.touched.add(id); before.delete(id); } continue; }
      rows.set(id, Object.assign(this.touch(row), { kind: o?.kind || row.kind || id.split('_')[0], b: o, c: left, dk: markOf(index.gone[id] || index.dels?.[id]), ek: markOf(index.edits?.[id]) }));
    }
    files.forEach((f) => this.know(f)); set(); meta.vector = { ...v, ...(mine.size ? { [meta.dev]: Math.max(v[meta.dev] || 0, ...mine) } : {}) }; this.tick(index.at);
  }
  // 疊出最後的樣子，寫回這台。同一段程式裡讀現在的、合併、寫回，中間插不進使用者的修改
  async apply(before) {
    const puts = [], kills = [], clashes = [], big = before.size > 30 && before.size > this.rows.size * 0.2;
    for (const id of before.keys()) { const row = this.rows.get(id); if (!row) continue; this.touch(row); const r = fold(row); Object.assign(row, { s: r.s, lost: r.lost }); clashes.push(...r.clashes.map((c) => ({ ...c, id, kind: row.kind }))); }
    if (big) await this.local.beforeBig?.(before.size);
    for (const [id, was] of before) {
      const row = this.rows.get(id); if (!row) continue; const next = row.s, cur = this.local.get(id);
      if (!this.wants(next || was || cur || row)) { if (!row.held) { row.held = true; row.l = was; } continue; }
      delete row.held; delete row.l; delete row.only;
      if (!next) { if (cur && was && !row.lost && !diff(was, cur)) kills.push(id); if (row.lost || (cur && !was)) row.sig = null; continue; }
      if (!cur) { puts.push(next); row.sig = sigOf(next); continue; }
      const mineToo = was ? diff(was, cur) : diff(next, cur);
      if (!mineToo) { if (!diff(cur, next)) { row.sig = sigOf(cur); continue; } const o = { ...next, ...bump(cur, next) }; puts.push(o); row.sig = sigOf(o); continue; }
      const found = [], late = was || (cur.updatedAt || '') >= (next.updatedAt || ''), merged = late ? mergeObject(was, next, cur, found) : mergeObject(was, cur, next, found), o = { ...merged, id, kind: cur.kind, ...bump(cur, next) }; puts.push(o); row.sig = null;
      const here = { d: this.meta.dev, u: cur.updatedAt }; clashes.push(...found.map((c) => { const there = this.author(row, c.path); return { ...c, id, kind: cur.kind, from: late ? there : here, to: late ? here : there }; }));
    }
    if (puts.length) this.local.put(puts);
    const cards = clashes.filter((c) => c.kind !== 'conflict').map((c) => this.clashCard(c)).filter((o) => !this.rows.has(o.id) && !this.local.get(o.id));
    if (cards.length) this.local.put([...new Map(cards.map((o) => [o.id, o])).values()]);
    this.out.conflicts += cards.length; if (kills.length) await this.local.destroy(kills);
    await this.local.flush(); await this.save();
  }
  /** 那一欄最後是別台的誰改的 */
  author(row, path) { const key = path.split('.')[0], others = [...row.c].reverse().filter((c) => c.d !== this.meta.dev), c = others.find((x) => (x.set && key in x.set) || x.gone?.includes(key)) || others[0] || (row.ek && row.ek.d !== this.meta.dev ? row.ek : null); return c ? { d: c.d, u: c.u || row.s?.updatedAt || null } : { d: null }; }
  // 衝突也是一筆資料：會跟著同步，在哪一台處理好，另一台就跟著消失
  clashCard({ id, kind, path, was, a, b, both, from, to }) {
    const o = this.rows.get(id)?.s || this.local.get(id), who = (c) => (!c || !c.d ? '' : c.d === this.meta.dev ? this.name : Object.values(this.meta.heads).find((h) => h.dev === c.d)?.name || ''), at = to?.u || from?.u || iso(this.now());
    return { id: steadyId('conflict', JSON.stringify([id, path, a ?? null, b ?? null])), kind: 'conflict', title: o?.title || '', objectId: id, objectKind: kind, path, was: was ?? null, a: { value: a ?? null, device: who(from), at: from?.u || null }, b: { value: b ?? null, device: who(to), at: to?.u || null }, both: !!both, tags: [], links: [], props: {}, spaceId: o?.spaceId ?? null, ...(o?.secret ? { secret: true } : {}), createdAt: at, updatedAt: at, deletedAt: null, version: 1, source: 'sync' };
  }

  // ── 放上去 ──
  headCard() { const { meta } = this; return { type: 'chizu.device', version: 1, device: meta.dev, tag: meta.next, name: this.name, seq: meta.sent, at: meta.clock, base: meta.base, seen: meta.vector, ...(meta.want ? { want: { [meta.want.dev]: meta.want.seq } } : {}), ...(meta.want?.bad ? { bad: meta.want.bad } : {}), ...(meta.late?.length ? { late: meta.late } : {}) }; }
  async sendHead(before = []) {
    const { meta, repo } = this, name = await repo.name(meta.dev), path = repo.headAt(name); meta.next = code(12); await this.save();
    const card = { path, data: await repo.pack(this.headCard(), path) }; await repo.send([...before, card], '芝芝同步'); meta.tag = meta.next; if (meta.want) meta.want.told = true;
    meta.heads[name] = { etag: card.etag || null, dev: meta.dev, name: this.name, seq: meta.sent, at: meta.clock, base: meta.base, late: [] };
  }
  async push() {
    const { meta, repo } = this; if (!meta.base) return;
    if (!meta.pending.length) { if (meta.want && !meta.want.told) { await this.sendHead(); await this.save(); } return; }
    const list = []; for (const p of meta.pending) { const path = await repo.changeAt(meta.dev, p.seq); list.push({ path, data: await repo.pack(p, path) }); }
    this.report({ text: `放上 ${meta.pending.reduce((n, p) => n + p.changes.length, 0)} 項改動`, at: 0.5 });
    // 一次最多十個檔，中途斷掉時前面放好的不用重來
    while (list.length) {
      const now = list.splice(0, 10), sent = meta.pending.slice(0, now.length); meta.sent = sent.at(-1).seq;
      await this.sendHead(now); meta.pending = meta.pending.slice(now.length); const bytes = now.reduce((n, f) => n + f.data.length, 0);
      meta.since = { files: meta.since.files + now.length, bytes: meta.since.bytes + bytes }; meta.bytes += bytes; meta.mine.push(...sent.map((p) => ({ n: p.seq, at: p.at }))); await this.save();
    }
  }

  // ── 附件 ──
  async fileOf(id) {
    const old = this.files.get(id); if (old) return pickFile(old);
    const b = await this.local.blob.get(id); if (!b?.blob) return null;
    const f = { id, hash: await sha256(b.blob), name: b.name, mime: b.mime, size: b.size, at: b.at, have: true, up: false, ...(b.size > this.rules.maxFile ? { big: true } : {}) };
    this.files.set(id, f); this.moved.add(id); return pickFile(f);
  }
  know(f) { const old = this.files.get(f.id); if (!old) this.files.set(f.id, { ...pickFile(f), have: false, up: !f.big }); else if (!old.up && !f.big) return; this.moved.add(f.id); }
  async carry() {
    const { repo, local, meta } = this, up = [], down = [], late = [];
    for (const f of this.files.values()) { if (!f.have && (await local.blob.has(f.id))) { f.have = true; this.moved.add(f.id); } if (f.have && !f.up) { if (f.size > this.rules.maxFile) { if (!f.big) { f.big = true; this.moved.add(f.id); } this.out.skipped++; continue; } if (f.big) { late.push(f.id); delete f.big; } up.push(f); } else if (!f.have && !f.big) down.push(f); }
    if (down.length) { const here = new Set(local.list().flatMap((o) => [...local.blobIdsIn(o)])), all = down.splice(0); for (const f of all) if (!here.has(f.id)) continue; else if (f.size > this.rules.maxFile) this.out.skipped++; else down.push(f); }      // 這台用不到的不用拿
    const sum = (l) => l.reduce((n, f) => n + f.size, 0), all = sum(up) + sum(down) || 1; let done = 0; const step = (f, say) => { done += f.size; this.report({ text: say, at: 0.6 + 0.3 * (done / all) }); };
    const sendOne = async (group) => {
      const list = []; for (const f of group) { const b = await local.blob.get(f.id); if (!b?.blob) { f.have = false; this.moved.add(f.id); continue; } const path = await repo.fileAt(f.hash); list.push({ f, path, data: await repo.sealFile(b.blob, path), blobId: f.id }); }
      await repo.send(list, `芝芝同步：${list.length} 個附件`, { onDone: (x) => { x.f.up = true; this.moved.add(x.f.id); this.out.up++; this.meta.bytes += x.data.size ?? x.data.length; step(x.f, '放上附件'); } }); await this.save();
    };
    if (repo.batch) for (const g of slices(up, 20e6, (f) => f.size)) await sendOne(g); else await pool(up, 3, async (f) => { await repo.ensure(await repo.fileAt(f.hash)); await sendOne([f]); });
    await pool(down, 3, async (f) => {
      const path = await repo.fileAt(f.hash); let bytes; try { bytes = await repo.openFile(await repo.read(path), path); } catch (e) { if (e.code !== 'notfound' && e.code !== 'broken') throw e; this.out.waiting++; return; }    // 另一台還沒放完，下次再拿
      if ((await sha256(bytes)) !== f.hash) { this.out.waiting++; return; }
      await local.blob.put(new Blob([bytes], { type: f.mime }), f); f.have = true; this.moved.add(f.id); this.out.down++; step(f, '拿回附件'); if (this.moved.size > 20) await this.save();
    });
    if (late.length) { meta.late = [...new Set([...(meta.late || []), ...late])].slice(-300); if (meta.base) await this.sendHead(); }
    await this.save();
  }

  // ── 底稿：全部內容現在的樣子，也是可以回去的還原點 ──
  async seed() {
    const list = this.local.list().filter((o) => this.wants(o) && !(o.sample && (editsOf(o) <= 1 || o.deletedAt)));
    for (const o of list) { this.rows.set(o.id, this.touch({ id: o.id, kind: o.kind, b: o, c: [], s: o, sig: sigOf(o) })); for (const id of this.local.blobIdsIn(o)) await this.fileOf(id); }
    this.tick(); this.out.pushed += list.length; await this.local.flush(); await this.save();
  }
  wantsBase(point) {
    const { base, since } = this.meta; if (!base) return true; if (this.out.gap) return false;           // 自己都沒收齊，不能說這是完整的一份
    if (this.asked) return true; if (!since.files) return false; const age = this.now() - base.at;
    return age > 20 * HOUR || since.files > 150 || since.bytes > 4e6 || (point && (age > HOUR || (base.size || 0) < 3e6));
  }
  async makeBase() {
    const { meta, repo } = this; if (meta.making && this.now() - pointTime(meta.making.id) > 2 * DAY) delete meta.making; if (!meta.base) { if (meta.pending.length) { meta.sent = meta.seq; meta.pending = []; } }              // 第一份：全部都在底稿裡，不用另外放變更檔
    const at = this.tick(), list = [...this.rows.values()].map((row) => ({ row, r: row.c.length ? fold(row) : { s: row.s, dk: row.dk, ek: row.ek } })), live = list.filter((x) => x.r.s).sort((a, b) => (a.row.id < b.row.id ? -1 : 1)), old = at - MARK_DAYS * DAY;
    const making = meta.making ||= { id: `${iso(at).slice(0, 19).replace(/[-:]/g, '')}-${code(6)}`, done: {} }, parts = [], marks = (k, keep) => Object.fromEntries(list.filter((x) => x.r[k] && keep(x)).map((x) => [x.row.id, [x.r[k].d, x.r[k].n, x.r[k].i, x.r[k].at || at]]));
    const kinds = [...new Set(live.map((x) => x.r.s.kind))].sort(), content = kinds.flatMap((kind) => slices(live.filter((x) => x.r.s.kind === kind).map((x) => x.r.s)).map((objects) => ({ type: 'chizu.backup', version: 1, kind, objects })));
    const files = []; for (const f of this.files.values()) files.push({ ...pickFile(f), path: await repo.fileAt(f.hash) }); if (files.length) content.push({ type: 'chizu.files', version: 1, files });
    for (const [i, part] of content.entries()) {
      const name = String(i + 1), hash = await sha256(gzip(utf8(JSON.stringify(part)))), path = repo.baseAt(making.id, name); this.report({ text: '放上完整的一份', at: 0.6 + 0.3 * (i / content.length) });
      if (making.done[name]?.hash !== hash) { const data = await repo.pack(part, path); await repo.send([{ path, data }], '芝芝同步：完整的一份'); making.done[name] = { hash, size: data.length }; await this.save(); }
      parts.push({ name, kind: part.kind || 'files', n: (part.objects || part.files).length, hash, size: making.done[name].size });
    }
    const vector = { ...meta.vector, ...(meta.sent ? { [meta.dev]: meta.sent } : {}) }, size = parts.reduce((n, p) => n + p.size, 0), root = meta.base?.root || making.id, index = { type: 'chizu.base', version: 1, id: making.id, root, prev: meta.base?.id || null, device: this.name, at, vector, ...(meta.skips ? { skips: meta.skips } : {}), count: live.filter((x) => !x.r.s.deletedAt).length, kinds: Object.fromEntries(kinds.map((k) => [k, live.filter((x) => x.r.s.kind === k && !x.r.s.deletedAt).length])), files: files.length, size, parts, digest: digestOf(live.map((x) => x.r.s)), gone: marks('dk', (x) => !x.r.s && (x.r.dk.at || at) > at - GONE_DAYS * DAY), dels: marks('dk', (x) => x.r.s), edits: marks('ek', (x) => x.r.s && (x.r.ek.at || at) > old) };
    const path = repo.baseAt(making.id, 0), data = await repo.pack(index, path); meta.base = { id: index.id, at, vector, root, size }; delete meta.making;
    await this.sendHead([{ path, data }]);                                             // 目錄最後才放：看得到目錄，內容就一定齊了
    for (const { row, r } of list) if (row.c.length || row.b !== r.s) Object.assign(this.touch(row), { b: r.s, c: [], dk: r.dk, ek: r.ek, s: r.s });
    meta.vector = { ...vector }; meta.since = { files: 0, bytes: 0 }; meta.bytes += size; meta.points.push({ id: index.id, at, size, parts: parts.length }); this.out.point = index.id; await this.save();
  }

  // ── 整理：還原點最近七天每份都留，兩個月內每週留一份，之後每月一份。規則固定，哪一台來做結果都一樣；變更檔只刪自己的 ──
  async tidy() {
    const { meta, repo } = this, now = this.now(); if (!meta.base || now - (meta.tidyAt || 0) < DAY) return; meta.tidyAt = now;
    const slot = (p) => { const age = (now - p.at) / DAY; return age < 7 ? p.id : age < 60 ? 'w' + Math.floor(p.at / (7 * DAY)) : 'm' + iso(p.at).slice(0, 7); }, best = new Map(), points = (await repo.points()).map((id) => ({ id, at: pointTime(id) })).filter((p) => p.at).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    for (const p of points) best.set(slot(p), p); const keep = new Set([...best.values()].map((p) => p.id).concat(meta.base.id, Object.values(meta.heads).map((h) => h.base?.id))), drop = points.filter((p) => !keep.has(p.id)).map((p) => p.id);
    // 放到一半就沒有下文的也清掉。Google 雲端硬碟的空資料夾刪不掉，清過的記起來，不用每天再看
    const whole = new Set(points.map((p) => p.id)), swept = new Set(meta.swept), half = (await repo.list(repo.at('底稿'))).filter((f) => f.dir && !whole.has(f.name) && !swept.has(f.name) && pointTime(f.name) && now - pointTime(f.name) > HALF_DAYS * DAY).map((f) => f.name);
    const old = meta.mine.filter((x) => x.n <= (meta.base.vector[meta.dev] || 0) && now - x.at > 14 * DAY).slice(0, 200), changes = []; for (const x of old) changes.push(await repo.changeAt(meta.dev, x.n));
    await repo.dropBases([...drop, ...half], changes); meta.swept = [...swept, ...drop, ...half].slice(-400);
    meta.points = meta.points.filter((p) => keep.has(p.id)); meta.mine = meta.mine.filter((x) => !old.includes(x));
  }
}
/** 還原點的編號前面就是時間：20260501T080000-xxxxxx */
export function pointTime(id) { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)-/.exec(id); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; }
const markOf = (m) => (m ? { d: m[0], n: m[1], i: m[2], at: m[3] } : null);
const pickFile = ({ id, hash, name, mime, size, at, big }) => ({ id, hash, name, mime, size, at, ...(big ? { big } : {}) });
const contentful = (o) => { const { updatedAt, syncStatus, ...rest } = o; if (typeof rest.version !== 'string') delete rest.version; delete rest.rev; return rest; };
const bump = (cur, next) => (typeof cur.version === 'string' ? { rev: Math.max(cur.rev || 0, next.rev || 0) + 1 } : { version: Math.max(cur.version || 1, next.version || 1) + 1 });
export function digestOf(objects) { const l = objects.filter(Boolean).map((o) => steadyId('', o.id + contentOf(o))).sort(); return steadyId('', l.join('')).slice(1); }
/** 切成一段一段，一段大約 1.5 MB */
export function slices(list, max = PART, size = (x) => JSON.stringify(x).length) { const out = []; let now = [], n = 0; for (const x of list) { const k = size(x); if (now.length && n + k > max) { out.push(now); now = []; n = 0; } now.push(x); n += k; } if (now.length) out.push(now); return out; }
export async function pool(list, n, fn) { const todo = list.slice(); let bad = null; await Promise.all(Array.from({ length: Math.min(n, todo.length) }, async () => { while (todo.length && !bad) { try { await fn(todo.shift()); } catch (e) { bad ||= e; } } })); if (bad) throw bad; }
export { iso, same };
