/* 聯機好友 · 測試用的假後端（放在記憶體裡）
   跟 supabase/migrations/20270104_warmth_link.sql 同一份約定：函式名字、參數、回傳的形狀、錯誤代碼與主要規則
   （是不是成員、是不是好友、封鎖、群主才能做的事、撤回 2 分鐘、紅包每人領一次、上限）。只給 tools/link-test/link.e2e.mjs 用：
   測試把瀏覽器打到 …/rest/v1/rpc/warmth_link_* 的請求接過來，交給 FakeLink.http()，幾個瀏覽器共用同一個，所以真的互相看得到對方的訊息。
   真正的規則以 SQL 為準（node tools/link-test/link.sql.test.mjs 在真的 PostgreSQL 上測）；
   PgLink 是同一個介面、但把每次呼叫交給真的 PostgreSQL（LINK_E2E_PG=1 時 e2e 用它，介面就真的跟 SQL 對過一遍）。 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

const ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const IMG = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/;
class E extends Error { constructor(code, msg) { super(code + ': ' + msg); this.code = code; } }
const line = (s, n) => String(s == null ? '' : s).replace(/[\x01-\x1F\x7F]+/g, ' ').trim().slice(0, n);
const bytes = (s) => Buffer.byteLength(String(s), 'utf8');
function img(v, max, what) {
  if (v == null || v === '') return null;
  if (bytes(v) > max) throw new E('LINK_TOO_BIG', what + '太大了（上限 ' + max / 1024 + ' KB）');
  if (!IMG.test(v)) throw new E('LINK_BAD', what + '的格式不對');
  return v;
}
const int = (o, k, lo, hi) => { const n = o && o[k]; return typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const codeIn = (s) => String(s == null ? '' : s).replace(/[^0-9A-Za-z]/g, '').toUpperCase();
const CODE = /^[2-9A-HJ-NP-Z]{8}$/;

export class FakeLink {
  constructor() {
    this.now = () => Date.now();   // 測試可以換掉，把時間往後撥
    this.deployed = true;          // false＝後端還沒套用（每支函式都回 404）
    this.profiles = new Map();     // pid → { id, uid, code, nickname, avatar, at }
    this.byUid = new Map();
    this.requests = [];            // { id, from, to, note, status, at }
    this.friends = new Map();      // 'a|b' → { remark, at }
    this.blocks = new Set();       // 'a|b'
    this.rooms = new Map();        // id → { id, kind, name, avatar, notice, owner, a, b, rev, last, at, members: Map(pid → m), guests: Map(pid → g), msgs: [] }
    this.packets = new Map();
    this.rate = [];
    this.seq = 0; this.reqSeq = 0; this.pkSeq = 0; this.joinSeq = 0;
    this.calls = [];               // [uid, 函式名]：測試用來數呼叫
  }

  /* ---------- 小工具 ---------- */
  me(uid) { if (!uid) throw new E('LINK_AUTH', '請先登入雲端帳號'); const p = this.byUid.get(uid); if (!p) throw new E('LINK_NO_PROFILE', '還沒有聯機名片，請先打開「聯機好友」'); return p.id; }
  name(pid) { const p = this.profiles.get(pid); return p ? p.nickname : '已離開的朋友'; }
  pj(pid) { const p = this.profiles.get(pid); return p ? { id: p.id, nickname: p.nickname, avatar: p.avatar } : { id: pid, nickname: '已離開的朋友', avatar: null, gone: true }; }
  isFriend(a, b) { return this.friends.has(a + '|' + b); }
  isBlocked(a, b) { return this.blocks.has(a + '|' + b) || this.blocks.has(b + '|' + a); }
  newCode() { for (;;) { let s = ''; for (let i = 0; i < 8; i++) s += ALPHA[Math.floor(Math.random() * 32)]; if (![...this.profiles.values()].some((p) => p.code === s)) return s; } }
  hit(me, what, max, ms, msg) { const t = this.now(); if (this.rate.filter((r) => r.me === me && r.what === what && r.at > t - ms).length >= max) throw new E('LINK_RATE', msg); this.rate.push({ me, what, at: t }); }
  member(room, me) { const r = this.rooms.get(room); const m = r && r.members.get(me); if (!m) throw new E('LINK_FORBIDDEN', '你不在這個聊天裡'); return [r, m]; }
  post(r, sender, kind, body, meta, cid, sum) {
    const m = { id: ++this.seq, room: r.id, sender, kind, body, meta: meta || {}, cid: cid || null, at: this.now(), recalled: false };
    r.msgs.push(m); r.last = { id: m.id, kind, text: String(sum || '').slice(0, 80), sender, at: m.at };
    return m;
  }
  sys(r, actor, text, meta, bump) { this.post(r, actor, 'system', text.slice(0, 200), meta || {}, null, text); if (bump !== false) r.rev++; }
  mj(m) { return { id: m.id, room: m.room, sender: m.sender, kind: m.kind, body: m.recalled ? '' : m.body, meta: m.recalled ? {} : m.meta, at: new Date(m.at).toISOString(), recalled: m.recalled, cid: m.cid }; }
  directRoom(a, b) {
    const lo = a < b ? a : b, hi = a < b ? b : a;
    let r = [...this.rooms.values()].find((x) => x.kind === 'direct' && x.a === lo && x.b === hi);
    if (!r) { r = { id: randomUUID(), kind: 'direct', name: '', avatar: null, notice: '', owner: null, a: lo, b: hi, rev: 1, last: null, at: this.now(), members: new Map(), guests: new Map(), msgs: [] }; this.rooms.set(r.id, r); }
    const last = r.last ? r.last.id : 0;
    for (const u of [a, b]) if (!r.members.has(u)) r.members.set(u, { nick: '', muted: false, pinned: false, read: last, cleared: last, joined: ++this.joinSeq });
    return r;
  }
  dropDirect(me, other) {
    const lo = me < other ? me : other, hi = me < other ? other : me;
    const r = [...this.rooms.values()].find((x) => x.kind === 'direct' && x.a === lo && x.b === hi);
    if (!r) return;
    r.members.delete(me); r.guests.delete(me);
    if (!r.members.size) this.rooms.delete(r.id); else r.rev++;
  }
  befriend(a, b) {
    const cnt = (x) => [...this.friends.keys()].filter((k) => k.startsWith(x + '|')).length;
    if (cnt(a) >= 200) throw new E('LINK_LIMIT', '好友已經滿了（上限 200 位）');
    if (cnt(b) >= 200) throw new E('LINK_LIMIT', '對方的好友已經滿了');
    if (!this.friends.has(a + '|' + b)) this.friends.set(a + '|' + b, { remark: '', at: this.now() });
    if (!this.friends.has(b + '|' + a)) this.friends.set(b + '|' + a, { remark: '', at: this.now() });
    this.requests.forEach((q) => { if (q.status === 'pending' && ((q.from === a && q.to === b) || (q.from === b && q.to === a))) q.status = 'accepted'; });
    const r = this.directRoom(a, b);
    this.sys(r, null, '你們已經是聯機好友了，打個招呼吧');
    return r.id;
  }
  unread(r, me, from) { return Math.min(100, r.msgs.filter((m) => m.id > from && m.kind !== 'system' && m.sender !== me && !this.blocks.has(me + '|' + m.sender)).length); }
  invitable(me, ids) {
    const out = [...new Set((ids || []).filter((x) => x && x !== me))];
    for (const u of out) if (!this.isFriend(me, u) || this.isBlocked(me, u)) throw new E('LINK_NOT_FRIEND', '只能邀請自己的聯機好友');
    return out;
  }
  split(total, count, mode) {
    const out = [];
    if (mode === 'even') { const base = Math.floor(total / count); for (let i = 1; i <= count; i++) out.push(base + (i <= total % count ? 1 : 0)); return out; }
    let remain = total;
    for (let i = 1; i < count; i++) { const mx = Math.max(1, Math.floor(remain / (count - i + 1) * 2)); let v = 1 + Math.floor(Math.random() * mx); v = Math.min(Math.max(v, 1), remain - (count - i)); out.push(v); remain -= v; }
    out.push(remain); return out;
  }
  packetJ(pk, me) {
    return { id: pk.id, kind: pk.kind, room: pk.room, sender: pk.sender, sender_name: this.name(pk.sender), to: pk.to, mode: pk.mode, amount: pk.total, count: pk.count, claimed: pk.claims.length,
      claimed_amount: pk.claims.reduce((s, c) => s + c.amount, 0), note: pk.note, at: new Date(pk.at).toISOString(), expires_at: new Date(pk.expires).toISOString(), expired: pk.refunded || pk.expires <= this.now(), refunded: pk.refunded,
      mine: (pk.claims.find((c) => c.id === me) || { amount: null }).amount, claims: pk.claims.map((c) => ({ id: c.id, name: this.name(c.id), amount: c.amount, at: new Date(c.at).toISOString() })) };
  }

  /* ---------- 對外的函式（名字＝warmth_link_ 後面那一段） ---------- */
  fn_hello(uid, a) {
    if (!uid) throw new E('LINK_AUTH', '請先登入雲端帳號');
    let p = this.byUid.get(uid);
    if (!p) {
      let av = null; try { av = img(a.p_avatar, 204800, '頭像'); } catch (e) { av = null; }
      p = { id: randomUUID(), uid, code: this.newCode(), nickname: line(a.p_nick, 24) || '旅人', avatar: av, at: this.now() };
      this.profiles.set(p.id, p); this.byUid.set(uid, p);
    }
    return { id: p.id, code: p.code, nickname: p.nickname, avatar: p.avatar, created_at: new Date(p.at).toISOString() };
  }
  fn_profile_set(uid, a) {
    const p = this.profiles.get(this.me(uid));
    if (a.p_nick != null) { const v = line(a.p_nick, 24); if (!v) throw new E('LINK_BAD', '暱稱不能空白'); p.nickname = v; }
    if (a.p_avatar != null) p.avatar = img(a.p_avatar, 204800, '頭像');
    return { id: p.id, code: p.code, nickname: p.nickname, avatar: p.avatar, created_at: new Date(p.at).toISOString() };
  }
  fn_code_reset(uid) { const me = this.me(uid); this.hit(me, 'code', 3, 864e5, '好友碼一天最多換 3 次'); const p = this.profiles.get(me); p.code = this.newCode(); return { code: p.code }; }
  fn_find(uid, a) {
    const me = this.me(uid), v = codeIn(a.p_code);
    if (!CODE.test(v)) throw new E('LINK_BAD', '好友碼是 8 個字（英文和數字，沒有 0、1、I、O）');
    this.hit(me, 'find', 40, 6e5, '查得太頻繁了，等十分鐘再試');
    const r = [...this.profiles.values()].find((p) => p.code === v);
    if (!r || this.blocks.has(r.id + '|' + me)) return { found: false };
    let st = 'none';
    if (r.id === me) st = 'self'; else if (this.isFriend(me, r.id)) st = 'friend'; else if (this.blocks.has(me + '|' + r.id)) st = 'blocked';
    else if (this.requests.some((q) => q.from === me && q.to === r.id && q.status === 'pending')) st = 'pending_out';
    else if (this.requests.some((q) => q.from === r.id && q.to === me && q.status === 'pending')) st = 'pending_in';
    return { found: true, code: r.code, nickname: r.nickname, avatar: r.avatar, state: st };
  }
  fn_request(uid, a) {
    const me = this.me(uid), v = codeIn(a.p_code), note = line(a.p_note, 60);
    if (!CODE.test(v)) throw new E('LINK_BAD', '好友碼是 8 個字（英文和數字，沒有 0、1、I、O）');
    this.hit(me, 'find', 40, 6e5, '查得太頻繁了，等十分鐘再試');
    const t = [...this.profiles.values()].find((p) => p.code === v);
    if (!t) return { state: 'not_found' };
    if (t.id === me) throw new E('LINK_BAD', '這是你自己的好友碼');
    if (this.isFriend(me, t.id)) throw new E('LINK_ALREADY', '你們已經是聯機好友了');
    if (this.blocks.has(me + '|' + t.id)) throw new E('LINK_BLOCKED', '你封鎖了對方，要先解除封鎖才能加好友');
    if (this.requests.some((q) => q.from === me && q.to === t.id && q.status === 'pending')) return { state: 'pending_out' };
    this.hit(me, 'request', 20, 864e5, '今天的好友申請已經送滿 20 個了，明天再試');
    if (this.blocks.has(t.id + '|' + me)) return { state: 'pending_out' };
    if (this.requests.some((q) => q.from === t.id && q.to === me && q.status === 'pending')) return { state: 'friend', room: this.befriend(me, t.id) };
    this.requests.push({ id: ++this.reqSeq, from: me, to: t.id, note, status: 'pending', at: this.now() });
    return { state: 'pending_out' };
  }
  fn_requests(uid) {
    const me = this.me(uid), iso = (t) => new Date(t).toISOString();
    return {
      incoming: this.requests.filter((q) => q.to === me && q.status === 'pending' && !this.isBlocked(me, q.from)).sort((x, y) => y.id - x.id).slice(0, 50).map((q) => ({ id: q.id, from: this.pj(q.from), note: q.note, at: iso(q.at) })),
      outgoing: this.requests.filter((q) => q.from === me && ['pending', 'declined', 'accepted'].includes(q.status)).sort((x, y) => y.id - x.id).slice(0, 50).map((q) => { const p = this.pj(q.to); return { id: q.id, to: { nickname: p.nickname, avatar: p.avatar }, note: q.note, status: q.status === 'declined' ? 'pending' : q.status, at: iso(q.at) }; })
    };
  }
  fn_respond(uid, a) {
    const me = this.me(uid), q = this.requests.find((x) => x.id === a.p_id && x.to === me);
    if (!q) throw new E('LINK_NOT_FOUND', '找不到這個好友申請');
    if (q.status !== 'pending') throw new E('LINK_ALREADY', '這個申請已經處理過了');
    if (!a.p_accept) { q.status = 'declined'; return { state: 'declined' }; }
    if (this.isBlocked(me, q.from)) throw new E('LINK_BLOCKED', '你們之間有封鎖，不能加好友');
    return { state: 'friend', room: this.befriend(me, q.from), friend: this.pj(q.from) };
  }
  fn_request_cancel(uid, a) { const me = this.me(uid); let n = 0; this.requests.forEach((q) => { if (q.id === a.p_id && q.from === me && ['pending', 'declined'].includes(q.status)) { q.status = 'canceled'; n++; } }); return { canceled: n }; }
  fn_friends(uid) {
    const me = this.me(uid), out = [];
    for (const [k, f] of this.friends) {
      const [u, o] = k.split('|'); if (u !== me) continue;
      const p = this.profiles.get(o); if (!p) continue;
      const lo = me < o ? me : o, hi = me < o ? o : me, r = [...this.rooms.values()].find((x) => x.kind === 'direct' && x.a === lo && x.b === hi);
      out.push({ id: p.id, nickname: p.nickname, avatar: p.avatar, remark: f.remark, since: new Date(f.at).toISOString(), room: r ? r.id : null });
    }
    out.sort((x, y) => (x.remark || x.nickname).localeCompare(y.remark || y.nickname));
    return { friends: out };
  }
  fn_remark(uid, a) { const me = this.me(uid), f = this.friends.get(me + '|' + a.p_friend); if (!f) throw new E('LINK_NOT_FRIEND', '你們不是聯機好友'); f.remark = line(a.p_remark, 24); return { remark: f.remark }; }
  fn_unfriend(uid, a) { const me = this.me(uid), had = this.friends.delete(me + '|' + a.p_friend); this.friends.delete(a.p_friend + '|' + me); this.dropDirect(me, a.p_friend); return { removed: had }; }
  fn_block(uid, a) {
    const me = this.me(uid), u = a.p_user;
    if (!u || u === me) throw new E('LINK_BAD', '不能封鎖自己');
    const known = this.profiles.has(u) && (this.isFriend(me, u) || [...this.rooms.values()].some((r) => (r.members.has(me) && r.members.has(u)) || (r.kind === 'direct' && [r.a, r.b].includes(me) && [r.a, r.b].includes(u))) || this.requests.some((q) => q.from === u && q.to === me));
    if (!known) throw new E('LINK_NOT_FOUND', '找不到這個人');
    this.blocks.add(me + '|' + u); this.friends.delete(me + '|' + u); this.friends.delete(u + '|' + me);
    this.requests.forEach((q) => { if (q.status === 'pending' && ((q.from === me && q.to === u) || (q.from === u && q.to === me))) q.status = 'canceled'; });
    this.dropDirect(me, u);
    return { blocked: true };
  }
  fn_unblock(uid, a) { const me = this.me(uid); return { unblocked: this.blocks.delete(me + '|' + a.p_user) }; }
  fn_blocks(uid) { const me = this.me(uid); return { blocks: [...this.blocks].filter((k) => k.startsWith(me + '|')).map((k) => ({ ...this.pj(k.split('|')[1]), at: new Date(this.now()).toISOString() })) }; }
  fn_direct(uid, a) {
    const me = this.me(uid);
    if (!this.isFriend(me, a.p_friend)) throw new E('LINK_NOT_FRIEND', '你們不是聯機好友');
    if (this.isBlocked(me, a.p_friend)) throw new E('LINK_BLOCKED', '你們之間有封鎖，不能聊天');
    return { room: this.directRoom(me, a.p_friend).id };
  }
  fn_group_create(uid, a) {
    const me = this.me(uid), ids = this.invitable(me, a.p_ids);
    if (ids.length < 1) throw new E('LINK_BAD', '至少選一位好友');
    if (ids.length + 1 > 50) throw new E('LINK_LIMIT', '一個群最多 50 人');
    if ([...this.rooms.values()].filter((r) => r.kind === 'group' && r.owner === me).length >= 100) throw new E('LINK_LIMIT', '你建立的群已經到上限（100 個）');
    const name = line(a.p_name, 30) || [me, ...ids].map((x) => this.name(x)).sort().join('、').slice(0, 26) || '聯機群聊';
    const r = { id: randomUUID(), kind: 'group', name, avatar: null, notice: '', owner: me, a: null, b: null, rev: 1, last: null, at: this.now(), members: new Map(), guests: new Map(), msgs: [] };
    this.rooms.set(r.id, r);
    for (const u of [me, ...ids]) r.members.set(u, { nick: '', muted: false, pinned: false, read: 0, cleared: 0, joined: ++this.joinSeq });
    this.sys(r, me, this.name(me) + ' 建立了群聊');
    return { room: r.id };
  }
  fn_rooms(uid) {
    const me = this.me(uid), out = [];
    for (const r of this.rooms.values()) {
      const m = r.members.get(me); if (!m) continue;
      const peer = r.kind === 'direct' ? (r.a === me ? r.b : r.a) : null, L = r.last;
      const rm = (u) => (this.friends.get(me + '|' + u) || { remark: '' }).remark;
      out.push({ id: r.id, kind: r.kind, rev: r.rev, name: r.kind === 'group' ? r.name : '', avatar: r.kind === 'group' ? r.avatar : null, n: r.members.size, owner: r.kind === 'group' && r.owner === me,
        muted: m.muted, pinned: m.pinned, unread: this.unread(r, me, Math.max(m.read, m.cleared)),
        last: L && L.id > m.cleared ? { id: L.id, kind: L.kind, text: L.text, at: new Date(L.at).toISOString(), mine: L.sender === me,
          by: r.kind === 'group' && L.kind !== 'system' && L.sender && L.sender !== me ? (rm(L.sender) || (r.members.get(L.sender) || { nick: '' }).nick || this.name(L.sender)) : '' } : null,
        at: new Date(L ? L.at : r.at).toISOString(), _t: L ? L.at : r.at, _n: L ? L.id : 0,
        peer: peer ? { ...this.pj(peer), remark: rm(peer), friend: this.isFriend(me, peer) } : null });
    }
    out.sort((x, y) => (y.pinned - x.pinned) || (y._t - x._t) || (y._n - x._n)); out.forEach((x) => { delete x._t; delete x._n; });   // 同一毫秒的兩則照編號（資料庫的時間到微秒，不會同時）
    return { rooms: out };
  }
  fixOwner(r) {
    if (r.kind !== 'group' || (r.owner && r.members.has(r.owner))) return;
    const nx = [...r.members.entries()].sort((x, y) => x[1].joined - y[1].joined)[0];
    if (!nx) { this.rooms.delete(r.id); return; }
    r.owner = nx[0]; r.rev++;
  }
  fn_room(uid, a) {
    const me = this.me(uid), [r, mem] = this.member(a.p_room, me);
    this.fixOwner(r);
    const rm = (u) => (this.friends.get(me + '|' + u) || { remark: '' }).remark, peer = r.kind === 'direct' ? (r.a === me ? r.b : r.a) : null;
    const members = [...r.members.entries()].sort((x, y) => ((y[0] === r.owner) - (x[0] === r.owner)) || (x[1].joined - y[1].joined)).map(([u, m]) => ({ ...this.pj(u), nick: m.nick, joined_at: new Date(r.at).toISOString(), me: u === me, owner: u === r.owner, friend: this.isFriend(me, u), blocked: this.blocks.has(me + '|' + u), remark: rm(u) }));
    return { id: r.id, kind: r.kind, rev: r.rev, name: r.name, avatar: r.avatar, notice: r.notice, owner: r.owner, created_at: new Date(r.at).toISOString(), last_id: r.last ? r.last.id : 0,
      me: { id: me, nick: mem.nick, muted: mem.muted, pinned: mem.pinned, owner: r.owner === me }, members,
      guests: [...r.guests.entries()].map(([o, g]) => ({ owner: o, key: g.key, name: g.name, avatar: g.avatar, mine: o === me })),
      peer: peer ? { ...this.pj(peer), remark: rm(peer), friend: this.isFriend(me, peer) } : null };
  }
  fn_room_update(uid, a) {
    const me = this.me(uid), [r, mem] = this.member(a.p_room, me), p = a.p_patch || {};
    if ('name' in p || 'avatar' in p || 'notice' in p) {
      if (r.kind !== 'group') throw new E('LINK_BAD', '私聊沒有這些設定');
      if (r.owner !== me) throw new E('LINK_FORBIDDEN', '只有群主可以改群名、群頭像和群公告');
      if ('name' in p) { const v = line(p.name, 30); if (!v) throw new E('LINK_BAD', '群名不能空白'); if (v !== r.name) { r.name = v; this.sys(r, me, this.name(me) + ' 把群名改成「' + v + '」'); } }
      if ('avatar' in p) { r.avatar = img(p.avatar, 204800, '群頭像'); r.rev++; }
      if ('notice' in p) { const v = String(p.notice == null ? '' : p.notice).trim().slice(0, 500); if (v !== r.notice) { r.notice = v; this.sys(r, me, this.name(me) + (v ? ' 更新了群公告' : ' 清除了群公告'), { notice: true }); } }
    }
    if ('nick' in p) { if (r.kind !== 'group') throw new E('LINK_BAD', '私聊沒有群暱稱'); mem.nick = line(p.nick, 24); r.rev++; }
    if ('muted' in p) mem.muted = !!p.muted;
    if ('pinned' in p) mem.pinned = !!p.pinned;
    return this.fn_room(uid, { p_room: r.id });
  }
  fn_invite(uid, a) {
    const me = this.me(uid), [r] = this.member(a.p_room, me);
    if (r.kind !== 'group') throw new E('LINK_BAD', '私聊不能邀請別人，請發起群聊');
    const ids = this.invitable(me, a.p_ids).filter((u) => !r.members.has(u));
    if (!ids.length) return { added: 0 };
    if (r.members.size + ids.length > 50) throw new E('LINK_LIMIT', '一個群最多 50 人');
    const last = r.last ? r.last.id : 0;
    for (const u of ids) r.members.set(u, { nick: '', muted: false, pinned: false, read: last, cleared: last, joined: ++this.joinSeq });
    this.sys(r, me, this.name(me) + ' 邀請 ' + ids.map((u) => this.name(u)).sort().join('、') + ' 加入群聊');
    return { added: ids.length };
  }
  fn_remove(uid, a) {
    const me = this.me(uid), [r] = this.member(a.p_room, me);
    if (r.kind !== 'group') throw new E('LINK_BAD', '私聊不能移出成員');
    if (r.owner !== me) throw new E('LINK_FORBIDDEN', '只有群主可以移出成員');
    if (a.p_user === me) throw new E('LINK_BAD', '群主不能移出自己，請用「退出群聊」');
    if (!r.members.delete(a.p_user)) throw new E('LINK_NOT_FOUND', '這個人不在群裡');
    r.guests.delete(a.p_user);
    this.sys(r, me, this.name(a.p_user) + ' 被移出了群聊');
    return { removed: true };
  }
  fn_leave(uid, a) {
    const me = this.me(uid), [r] = this.member(a.p_room, me);
    if (r.kind !== 'group') throw new E('LINK_BAD', '私聊不能退出；不想再聊可以刪除好友');
    r.members.delete(me); r.guests.delete(me);
    const nx = [...r.members.entries()].sort((x, y) => x[1].joined - y[1].joined)[0];
    if (!nx) { this.rooms.delete(r.id); return { left: true, deleted: true }; }
    if (r.owner === me) { r.owner = nx[0]; this.sys(r, me, this.name(me) + ' 退出了群聊，' + this.name(nx[0]) + ' 成為新的群主'); } else this.sys(r, me, this.name(me) + ' 退出了群聊');
    return { left: true, deleted: false };
  }
  fn_owner_set(uid, a) {
    const me = this.me(uid), [r] = this.member(a.p_room, me);
    if (r.kind !== 'group' || r.owner !== me) throw new E('LINK_FORBIDDEN', '只有群主可以轉讓群主');
    if (a.p_user === me) return { owner: me };
    if (!r.members.has(a.p_user)) throw new E('LINK_NOT_FOUND', '這個人不在群裡');
    r.owner = a.p_user; this.sys(r, me, this.name(a.p_user) + ' 成為新的群主');
    return { owner: a.p_user };
  }
  fn_guest_set(uid, a) {
    const me = this.me(uid), [r] = this.member(a.p_room, me), nm = line(a.p_name, 24);
    if (!nm) throw new E('LINK_BAD', '角色要有名字');
    const av = img(a.p_avatar, 102400, '角色頭像'), old = r.guests.get(me);
    r.guests.set(me, { key: String(a.p_key || '').slice(0, 40), name: nm, avatar: av, lastAt: old ? old.lastAt : 0 });
    if (!old || old.name !== nm) this.sys(r, me, this.name(me) + ' 帶了角色「' + nm + '」進來', { guest: true }); else r.rev++;
    return { ok: true };
  }
  fn_guest_remove(uid, a) {
    const me = this.me(uid), [r] = this.member(a.p_room, me), who = a.p_owner || me;
    if (who !== me && r.owner !== me) throw new E('LINK_FORBIDDEN', '只有帶角色來的人或群主可以請角色離開');
    const g = r.guests.get(who); if (!g) return { removed: false };
    r.guests.delete(who); this.sys(r, me, '角色「' + g.name + '」離開了', { guest: true });
    return { removed: true };
  }
  fn_send(uid, a) {
    const me = this.me(uid), [r, mem] = this.member(a.p_room, me), k = String(a.p_kind || '').trim().toLowerCase(), meta = a.p_meta || {};
    const cid = String(a.p_client_id || '').trim().slice(0, 64) || null;
    let body = String(a.p_body == null ? '' : a.p_body), o = {}, sm = '', pk = null;
    if (cid) { for (const x of this.rooms.values()) { const old = x.msgs.find((m) => m.sender === me && m.cid === cid); if (old) return this.mj(old); } }
    if (typeof meta !== 'object' || Array.isArray(meta)) throw new E('LINK_BAD', '訊息格式不對');
    const peer = r.kind === 'direct' ? (r.a === me ? r.b : r.a) : null;
    if (peer) {
      if (this.isBlocked(me, peer)) throw new E('LINK_BLOCKED', '你們之間有封鎖，不能傳訊息');
      if (!this.isFriend(me, peer)) throw new E('LINK_NOT_FRIEND', '你們已經不是聯機好友，不能再傳訊息');
    }
    const t = this.now(); let recent = 0;
    for (const x of this.rooms.values()) recent += x.msgs.filter((m) => m.sender === me && m.kind !== 'system' && m.at > t - 6e4).length;
    if (recent >= 30) throw new E('LINK_RATE', '傳得太快了，休息一下再傳（每分鐘最多 30 則）');
    const len = (s) => Array.from(s).length;
    if (k === 'text') {
      body = body.trim(); if (!body) throw new E('LINK_BAD', '訊息是空的'); if (len(body) > 2000) throw new E('LINK_TOO_BIG', '訊息太長了（上限 2000 字）'); sm = body;
    } else if (k === 'voice') {
      body = body.trim(); if (!body) throw new E('LINK_BAD', '語音是空的'); if (len(body) > 500) throw new E('LINK_TOO_BIG', '語音太長了（上限 500 字）');
      o = { dur: int(meta, 'dur', 1, 120) || Math.min(60, Math.max(1, Math.floor(len(body) / 4))) }; sm = '[語音] ' + body;
    } else if (k === 'sticker') {
      const nm = line(meta.name, 40);
      if (meta.img) o = { name: nm, img: img(meta.img, 102400, '表情') }; else if (/^[A-Za-z0-9_.:-]{1,60}$/.test(meta.id || '')) o = { name: nm, id: meta.id }; else throw new E('LINK_BAD', '表情的格式不對');
      body = ''; sm = '[表情]' + (nm ? ' ' + nm : '');
    } else if (k === 'image') {
      const v = img(meta.img, 409600, '圖片'); if (!v) throw new E('LINK_BAD', '沒有圖片');
      o = { img: v, w: int(meta, 'w', 1, 8000) || 0, h: int(meta, 'h', 1, 8000) || 0 }; body = ''; sm = '[圖片]';
    } else if (k === 'bot') {
      const g = r.guests.get(me); if (!g) throw new E('LINK_FORBIDDEN', '你沒有帶角色進這個聊天');
      if (g.lastAt && g.lastAt > t - 6000) throw new E('LINK_RATE', '角色說得太快了');
      body = body.trim(); if (!body) throw new E('LINK_BAD', '訊息是空的'); if (len(body) > 2000) throw new E('LINK_TOO_BIG', '訊息太長了（上限 2000 字）');
      g.lastAt = t; o = { name: g.name, key: g.key }; sm = g.name + '：' + body;
    } else if (k === 'redpacket' || k === 'transfer') {
      const amt = int(meta, 'amount', 1, 2000000); if (amt == null) throw new E('LINK_BAD', '金額要在 0.1 到 200000 之間');
      const note = line(meta.note, 40); let cnt = 1, md = 'even', to = null;
      if (k === 'transfer') {
        if (peer) to = peer; else { to = typeof meta.to === 'string' ? meta.to : null; if (!to || to === me || !r.members.has(to)) throw new E('LINK_BAD', '請選一位群成員當收款人'); }
      } else {
        md = meta.mode === 'even' ? 'even' : 'luck';
        if (!peer) { cnt = int(meta, 'count', 1, 50) || 0; if (cnt < 1 || cnt > r.members.size) throw new E('LINK_BAD', '紅包個數要在 1 到群人數（' + r.members.size + '）之間'); }
        if (amt < cnt) throw new E('LINK_BAD', '金額太少，每個紅包至少 0.1');
      }
      pk = { id: ++this.pkSeq, room: r.id, sender: me, kind: k, to, mode: md, total: amt, count: cnt, shares: this.split(amt, cnt, md), claims: [], note, at: t, expires: t + 864e5, refunded: false };
      this.packets.set(pk.id, pk);
      o = { packet: pk.id, amount: amt, count: cnt, mode: md, note, ...(to ? { to, to_name: this.name(to) } : {}) };
      body = note; sm = (k === 'transfer' ? '[轉帳]' : '[紅包]') + (note ? ' ' + note : '');
    } else throw new E('LINK_BAD', '不支援的訊息種類');
    const m = this.post(r, me, k, body, o, cid, sm);
    mem.read = m.id;
    return this.mj(m);
  }
  fn_messages(uid, a) {
    const me = this.me(uid), [r, mem] = this.member(a.p_room, me), lim = Math.min(Math.max(a.p_limit == null ? 50 : a.p_limit, 1), 100);
    const vis = r.msgs.filter((m) => m.id > mem.cleared && (m.kind === 'system' || !this.blocks.has(me + '|' + m.sender)));
    let list, more;
    if (a.p_after != null) { list = vis.filter((m) => m.id > a.p_after); more = list.length > lim; list = list.slice(0, lim); }
    else { list = vis.filter((m) => a.p_before == null || m.id < a.p_before); more = list.length > lim; list = list.slice(-lim); }
    let seen = 0; if (r.kind === 'direct') { for (const [u, m] of r.members) if (u !== me) seen = m.read; }
    return { messages: list.map((m) => this.mj(m)), more, rev: r.rev, last_id: r.last ? r.last.id : 0, seen, read: mem.read };
  }
  fn_read(uid, a) { const me = this.me(uid), [r, mem] = this.member(a.p_room, me), last = r.last ? r.last.id : 0; mem.read = Math.max(mem.read, Math.min(a.p_upto == null ? last : a.p_upto, last)); return { read: mem.read }; }
  fn_recall(uid, a) {
    const me = this.me(uid); let m = null, r = null;
    for (const x of this.rooms.values()) { const f = x.msgs.find((y) => y.id === a.p_id && y.sender === me); if (f) { m = f; r = x; } }
    if (!m) throw new E('LINK_NOT_FOUND', '找不到這則訊息');
    this.member(r.id, me);
    if (!['text', 'voice', 'sticker', 'image', 'bot'].includes(m.kind)) throw new E('LINK_BAD', '這種訊息不能撤回');
    if (m.recalled) return { recalled: true };
    if (m.at < this.now() - 12e4) throw new E('LINK_TOO_LATE', '超過 2 分鐘，不能撤回了');
    m.recalled = true; m.body = ''; m.meta = {};
    this.sys(r, me, this.name(me) + ' 撤回了一則訊息', { recall: m.id }, false);
    return { recalled: true };
  }
  fn_clear(uid, a) { const me = this.me(uid), [r, mem] = this.member(a.p_room, me), last = r.last ? r.last.id : 0; mem.cleared = last; mem.read = Math.max(mem.read, last); return { cleared: last }; }
  fn_packet(uid, a) { const me = this.me(uid), pk = this.packets.get(a.p_id); if (!pk) throw new E('LINK_FORBIDDEN', '你不在這個聊天裡'); this.member(pk.room, me); return this.packetJ(pk, me); }
  fn_packet_claim(uid, a) {
    const me = this.me(uid), pk = this.packets.get(a.p_id); if (!pk) throw new E('LINK_FORBIDDEN', '你不在這個聊天裡');
    const [r] = this.member(pk.room, me), mine = pk.claims.find((c) => c.id === me);
    if (mine) return { amount: mine.amount, fresh: false, packet: this.packetJ(pk, me) };
    if (pk.kind === 'transfer' && pk.to !== me) throw new E('LINK_FORBIDDEN', '這筆轉帳不是給你的');
    if (pk.kind === 'redpacket' && r.kind === 'direct' && pk.sender === me) throw new E('LINK_FORBIDDEN', '這是你發給對方的紅包，等對方領取');
    if (pk.refunded || pk.expires <= this.now()) throw new E('LINK_EXPIRED', '超過 24 小時，已經過期了');
    if (pk.claims.length >= pk.count) throw new E('LINK_GONE', '手慢了，已經被領完了');
    const v = pk.shares[pk.claims.length]; pk.claims.push({ id: me, amount: v, at: this.now() });
    this.sys(r, me, pk.kind === 'transfer' ? this.name(me) + ' 收下了 ' + this.name(pk.sender) + ' 的轉帳' : this.name(me) + ' 領取了 ' + this.name(pk.sender) + ' 的紅包', { packet: pk.id }, false);
    return { amount: v, fresh: true, packet: this.packetJ(pk, me) };
  }
  fn_packet_refund(uid) {
    const me = this.me(uid); let total = 0; const ids = [];
    for (const pk of this.packets.values()) if (pk.sender === me && !pk.refunded && pk.expires <= this.now()) { pk.refunded = true; const left = pk.total - pk.claims.reduce((s, c) => s + c.amount, 0); if (left > 0) { total += left; ids.push(pk.id); } }
    return { amount: total, packets: ids };
  }
  fn_badge(uid) {
    if (!uid) throw new E('LINK_AUTH', '請先登入雲端帳號');
    const p = this.byUid.get(uid); if (!p) return { unread: 0, requests: 0 };
    let u = 0; for (const r of this.rooms.values()) { const m = r.members.get(p.id); if (m && !m.muted) u += this.unread(r, p.id, Math.max(m.read, m.cleared)); }
    return { unread: u, requests: this.requests.filter((q) => q.to === p.id && q.status === 'pending' && !this.isBlocked(p.id, q.from)).length };
  }

  /** 像 PostgREST 一樣回 { status, body }：成功 200＋JSON；函式裡 raise → 400＋{ code: 'P0001', message }；沒有這支函式 → 404 */
  http(uid, name, args) {
    this.calls.push([uid, name]);
    const f = this['fn_' + name];
    if (!this.deployed || typeof f !== 'function') return { status: 404, body: { code: 'PGRST202', details: null, hint: null, message: 'Could not find the function public.warmth_link_' + name + ' in the schema cache' } };
    try { return { status: 200, body: f.call(this, uid, args || {}) }; }
    catch (e) { if (e instanceof E) return { status: 400, body: { code: 'P0001', details: null, hint: null, message: e.message } }; throw e; }
  }
}

// 聯機瀏覽器測試需要新版的授權範圍和歷史查詢。原始 FakeLink 繼續核對舊版 SQL。
// 此處只模擬測試會使用的 RPC。完整權限及跨工作階段競爭另由獨立 PostgreSQL 測試驗證。
export class FriendsLink extends FakeLink {
  scope(room) {
    const state=JSON.stringify([[...room.members.keys()], [...room.guests].map(([id,g])=>[id,g.key,g.name])]);
    if (room.aiState !== state) {
      room.aiState=state;
      room.epoch=randomUUID();
      for (const member of room.members.values()) member.after=null;
      room.rev++;
    }
    const members=[...room.members];
    return room.guests.size>0 && members.every(([id,m])=>m.after!=null &&
      !members.some(([other])=>this.isBlocked(id,other))) ?
      Math.max(...members.map(([,m])=>Math.max(m.after,m.cleared||0))) : null;
  }
  fn_ai(uid,a) {
    const me=this.me(uid), [room,m]=this.member(a.p_room,me);
    this.scope(room);
    if (a.p_book!=null) throw new E('LINK_BAD','這個測試沒有編輯世界書');
    if (a.p_consent && (!room.guests.size || a.p_expected!==room.epoch))
      throw new E('LINK_GONE','授權範圍已變更');
    if (a.p_consent!=null && !!a.p_consent!==(m.after!=null)) {
      m.after=a.p_consent ? room.last?.id||0 : null;
      if (!a.p_consent) room.epoch=randomUUID();
      room.rev++;
    }
    const cutoff=this.scope(room);
    if (a.p_context && (cutoff==null || !room.guests.has(me)))
      throw new E('LINK_FORBIDDEN','所有成員同意後，AI 才能讀取新對話');
    const lines=a.p_context ? room.msgs.filter(x=>x.id>cutoff && !x.recalled && ['text','bot'].includes(x.kind))
      .slice(-20).map(x=>({id:x.id,who:x.kind==='bot'?x.meta.name:this.name(x.sender),
        bot:x.kind==='bot',me:x.sender===me,text:x.body.slice(0,300)})) : [];
    return {epoch:room.epoch, consent:m.after!=null, enabled:cutoff!=null, lines, book:'',pin:null,
      guests:[...room.guests].map(([owner,g])=>({owner,name:g.name}))};
  }
  fn_send(uid,a) {
    if (a.p_kind==='bot') {
      const [room]=this.member(a.p_room,this.me(uid));
      if (this.scope(room)==null || room.epoch!==a.p_meta?.epoch)
        throw new E('LINK_FORBIDDEN','需要有效的全員授權');
    }
    return super.fn_send(uid,a);
  }
  fn_manage(uid,a) {
    if (a.p_action!=='get') throw new E('LINK_BAD','這個測試只讀取原訊息');
    const me=this.me(uid);
    for (const room of this.rooms.values()) {
      const m=room.msgs.find(x=>x.id===a.p_id);
      if (!m) continue;
      const [,member]=this.member(room.id,me);
      if (m.id<=member.cleared || m.recalled ||
          (m.kind!=='system' && this.blocks.has(me+'|'+m.sender))) break;
      return this.mj(m);
    }
    throw new E('LINK_GONE','找不到這一則訊息');
  }
  fn_history(uid,a) {
    const me=this.me(uid),[room,member]=this.member(a.p_room,me);
    const q=String(a.p_query||'').toLowerCase(),kind=a.p_filter||'all';
    if (q.length>80 || !['all','images','files'].includes(kind)) throw new E('LINK_BAD','請檢查搜尋條件');
    return room.msgs.filter(m=>m.id>member.cleared && (a.p_before==null || m.id<a.p_before) && !m.recalled &&
      (!a.p_since || m.at>=Date.parse(a.p_since)) && (!a.p_until || m.at<Date.parse(a.p_until)) &&
      (kind==='all' || kind==='images' && (m.kind==='image'||m.kind==='asset'&&m.meta.mime?.startsWith('image/')) ||
        kind==='files' && m.kind==='asset') &&
      (m.kind==='system'||!this.blocks.has(me+'|'+m.sender)) &&
      (m.body+' '+(m.meta.name||'')).toLowerCase().includes(q))
      .slice(-100).reverse().map(m=>({id:m.id,at:new Date(m.at).toISOString(),kind:m.kind,body:m.body,
        author:m.kind==='system'?'系統':m.kind==='bot'?'AI · '+m.meta.name:this.name(m.sender),
        filename:['asset','sticker'].includes(m.kind)?m.meta.name:null}));
  }
}

/** 同一個介面，但每次呼叫都交給真的 PostgreSQL（要先套用過 stub-auth.sql 與遷移；uid 要是 auth.users 裡有的 uuid） */
export class PgLink {
  constructor(db) { this.db = db; this.calls = []; this.deployed = true; }
  sql(text) { const r = spawnSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', this.db, '-At'], { input: text, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { ok: r.status === 0, out: (r.stdout || '').trim(), err: r.stderr || '' }; }
  http(uid, name, args) {
    this.calls.push([uid, name]);
    if (!this.deployed || !/^[a-z_]+$/.test(name)) return { status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.warmth_link_' + name + ' in the schema cache' } };
    const q = (s) => { let t = 'q'; while (String(s).includes('$' + t + '$')) t += 'x'; return '$' + t + '$' + s + '$' + t + '$'; };
    const lit = (v) => v == null ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : Array.isArray(v) ? 'array[' + v.map(q).join(',') + ']::uuid[]' : typeof v === 'object' ? q(JSON.stringify(v)) + '::jsonb' : q(v);
    const r = this.sql((uid ? "set request.jwt.claim.sub = '" + String(uid).replace(/[^0-9a-f-]/gi, '') + "'; " : '') + 'set role authenticated; select public.warmth_link_' + name + '(' + Object.entries(args || {}).map(([k, v]) => k.replace(/[^a-z_]/g, '') + ' => ' + lit(v)).join(', ') + ');');
    if (!r.ok) {
      const m = /ERROR:\s*(.*)/.exec(r.err), msg = m ? m[1] : r.err;
      if (/does not exist/.test(msg)) return { status: 404, body: { code: 'PGRST202', message: msg } };
      return { status: 400, body: { code: 'P0001', message: msg } };
    }
    try { return { status: 200, body: JSON.parse(r.out.split('\n').pop()) }; } catch (e) { return { status: 500, body: { message: r.out } }; }
  }
}
