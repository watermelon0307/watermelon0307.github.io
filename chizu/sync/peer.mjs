// 兩台裝置直接傳：WebRTC 的資料通道。連線資料用 QR 或一段文字交換，內容不經過任何伺服器（傳輸中一定加密）。
// 兩台都要開著、在同一個 Wi‑Fi；有些網路（公司、旅館、訪客網路）會擋，連不起來時就改用雲端或檔案。
//   怎麼同步：其中一台保管一份「存放處」，另一台透過通道讀寫它，兩邊跑的是同一套引擎。所以中途斷掉再連，會接著做；下次只傳有變的。
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { Engine } from './engine.mjs';
import { Repo, RepoError, ROOT } from './repo.mjs';
import { book, stateOf, appLocal, watchStore } from './local.mjs';
import { rulesOf, ALL } from './parts.mjs';
import { deviceName } from './places.mjs';
import { b64, unb64, bytesOf, sha256 } from './bytes.mjs';

export const canPeer = () => typeof RTCPeerConnection === 'function';
const MARK = 'CZ1.', url64 = (s) => b64(new TextEncoder().encode(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), from64 = (s) => new TextDecoder().decode(unb64(s.replace(/-/g, '+').replace(/_/g, '/')));
const pick = (sdp, re) => re.exec(sdp)?.[1]?.trim() || '';
/** 把很長的連線資料壓成一小段，QR 才掃得到。只留連得起來需要的：帳號、密碼、指紋、位址 */
export function squeeze({ type, sdp }) {
  const spots = [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (\w+)/gim)].map((m) => [m[1].replace(/\.local$/, '~'), +m[2], m[3] === 'host' ? 0 : 1]);
  return MARK + url64(JSON.stringify([type === 'offer' ? 0 : 1, pick(sdp, /^a=ice-ufrag:(.+)$/m), pick(sdp, /^a=ice-pwd:(.+)$/m), b64(Uint8Array.from(pick(sdp, /^a=fingerprint:sha-256 (.+)$/im).split(':'), (h) => parseInt(h, 16))), { actpass: 0, active: 1, passive: 2 }[pick(sdp, /^a=setup:(.+)$/m)] ?? 0, spots.slice(0, 6)]));
}
export function expand(code) {
  const raw = /CZ1\.[\w-]+/.exec(String(code || '').replace(/\s+/g, ''))?.[0]; let j; try { j = JSON.parse(from64(raw.slice(MARK.length))); } catch { throw new RepoError('這段連線資料不完整', 'format', ['整段複製，不要少了開頭的「CZ1.」', '或重新產生一次']); }
  const [answer, ufrag, pwd, print, setup, spots] = j, id = 1e9 + (parseInt(ufrag.replace(/\W/g, '').slice(0, 4), 36) || 7);
  return { type: answer ? 'answer' : 'offer', sdp: ['v=0', `o=- ${id} 2 IN IP4 127.0.0.1`, 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...spots.map(([ip, port, far], i) => `a=candidate:${i + 1} 1 udp ${2113937151 - i} ${ip.replace(/~$/, '.local')} ${port} typ ${far ? 'srflx raddr 0.0.0.0 rport 0' : 'host'} generation 0`), `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, `a=fingerprint:sha-256 ${[...unb64(print)].map((x) => x.toString(16).padStart(2, '0').toUpperCase()).join(':')}`, `a=setup:${['actpass', 'active', 'passive'][setup]}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n') };
}
const gathered = (pc) => new Promise((ok) => { if (pc.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 3000); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
const opened = (pc, ch, ms) => new Promise((ok, no) => {
  const bad = () => no(new RepoError('兩台連不起來', 'unreachable', ['確認兩台在同一個 Wi‑Fi，而且都停在這個畫面', '公司、旅館、訪客網路常常會擋，換用手機熱點試試', '還是不行就用「存成一個檔」帶過去'])), t = ms ? setTimeout(bad, ms) : 0, done = () => { clearTimeout(t); ok(ch); };
  if (ch.readyState === 'open') return done(); ch.addEventListener('open', done); pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') { clearTimeout(t); bad(); } });
});
/** 先開的這台：{ code 給另一台掃, accept(另一台的回覆) → 通道, close } */
export async function hostPeer() {
  const pc = new RTCPeerConnection({ iceServers: [] }), ch = pc.createDataChannel('chizu', { ordered: true }); await pc.setLocalDescription(await pc.createOffer()); await gathered(pc);
  return { code: squeeze(pc.localDescription), async accept(answer) { const d = expand(answer); if (d.type !== 'answer') throw new RepoError('這是另一台「先開」的連線資料，不是回覆', 'format', ['把這台的 QR 給另一台掃，再拿另一台出現的回覆']); await pc.setRemoteDescription(d); return opened(pc, ch, 25000); }, close: () => pc.close() };
}
/** 後加入的那台：{ code 回給對方, ready → 通道, close } */
export async function joinPeer(offer) {
  const d = expand(offer); if (d.type !== 'offer') throw new RepoError('這是回覆用的連線資料', 'format', ['要拿另一台按「先開」之後出現的那一段']); const pc = new RTCPeerConnection({ iceServers: [] }), got = new Promise((ok) => { pc.ondatachannel = (e) => ok(e.channel); });
  await pc.setRemoteDescription(d); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); return { code: squeeze(pc.localDescription), ready: got.then((ch) => opened(pc, ch, 0)), close: () => pc.close() };
}

// ── 通道上的一問一答 ──
const CHUNK = 16384, HIGH = 1 << 20;
export class Wire {
  constructor(ch) {
    this.ch = ch; this.line = Promise.resolve(); this.asked = new Map(); this.n = 0; this.now = null; this.on = {}; this.gone = false; ch.binaryType = 'arraybuffer'; ch.bufferedAmountLowThreshold = HIGH / 4; ch.onmessage = (e) => this.take(e.data);
    ch.onclose = ch.onerror = () => { this.gone = true; const e = new RepoError('兩台之間的連線斷了', 'unreachable', ['兩台都停在這個畫面，再連一次就會接著做']); for (const [, a] of this.asked) a.no(e); this.asked.clear(); this.onGone?.(); };
  }
  send(head, bytes = null) { return (this.line = this.line.then(async () => { if (this.gone) return; this.ch.send(JSON.stringify({ ...head, n: bytes ? bytes.length : -1 })); for (let i = 0; bytes && i < bytes.length; i += CHUNK) { if (this.ch.bufferedAmount > HIGH) await new Promise((ok) => { const go = () => { clearInterval(t); this.ch.removeEventListener('bufferedamountlow', go); ok(); }, t = setInterval(() => this.gone && go(), 500); this.ch.addEventListener('bufferedamountlow', go); }); if (this.gone) return; this.ch.send(bytes.slice(i, i + CHUNK)); } }).catch(() => {})); }
  call(m, a = {}, bytes = null) { if (this.gone) return Promise.reject(new RepoError('兩台之間的連線斷了', 'unreachable', ['再連一次就會接著做'])); const i = ++this.n; return new Promise((ok, no) => { this.asked.set(i, { ok, no }); this.send({ i, m, a }, bytes); }); }
  take(data) { if (typeof data === 'string') { const head = JSON.parse(data); this.now = { head, got: [], left: head.n }; if (head.n <= 0) this.whole(head.n < 0 ? null : new Uint8Array(0)); return; } const x = this.now; if (!x) return; x.got.push(new Uint8Array(data)); x.left -= data.byteLength; if (x.left <= 0) { const all = new Uint8Array(x.head.n); let at = 0; for (const g of x.got) { all.set(g, at); at += g.length; } this.whole(all); } }
  async whole(bytes) {
    const { head } = this.now; this.now = null; if (head.r) { const a = this.asked.get(head.i); this.asked.delete(head.i); if (!a) return; return head.e ? a.no(Object.assign(new RepoError(head.e.message, head.e.code, head.e.steps))) : a.ok(bytes ?? head.v); }
    try { const f = this.on[head.m]; if (!f) throw new RepoError('兩台的芝芝版本不一樣', 'unsupported', ['兩台都重新整理一次']); const v = await f(head.a, bytes), raw = v instanceof Uint8Array; this.send({ i: head.i, r: 1, ...(raw ? {} : { v: v ?? null }) }, raw ? v : null); } catch (e) { this.send({ i: head.i, r: 1, e: { message: e.message, code: e.code || 'error', steps: e.steps || [] } }); }
  }
}
const lost = (p) => new RepoError('找不到 ' + p, 'notfound'), given = (b, as) => (as === 'text' ? new TextDecoder().decode(b) : as === 'bytes' ? b : new Blob([b]));
const wireFiles = (w) => ({ list: (p) => w.call('list', { p }), get: async (p, { as = 'blob' } = {}) => given(await w.call('get', { p }), as), put: async (p, data) => w.call('put', { p }, await bytesOf(data)), remove: (p) => w.call('remove', { p }), mkdir: async () => {} });
/** 保管的那一台：檔案放在自己的資料庫；附件不另外存一份，直接拿原本的 */
function keptFiles(id) {
  const key = (p) => `${id}|${p}`, isFile = (p) => p.startsWith(`${ROOT}/附件/`), mine = async (p) => { const hash = p.split('/').pop(), row = (await book.range('files', `peer:${id}|`)).find(([, f]) => f.hash === hash); return row ? (await blobs.get(row[1].id))?.blob || null : null; };
  return {
    async list(p) { const pre = key(p + '/'), out = new Map(); for (const [k, v] of await book.range('peer', pre)) { const [name, more] = k.slice(pre.length).split('/'); out.set(name, more === undefined ? { name, path: `${p}/${name}`, dir: false, size: v.bytes.length, etag: v.etag } : { name, path: `${p}/${name}`, dir: true }); } if (!out.size) throw lost(p); return [...out.values()]; },
    async get(p, { as = 'blob' } = {}) { const v = await book.get('peer', key(p)); if (v) return given(v.bytes, as); const b = isFile(p) && (await mine(p)); if (b) return given(new Uint8Array(await b.arrayBuffer()), as); throw lost(p); },
    async put(p, data) { const bytes = await bytesOf(data), etag = (await sha256(bytes)).slice(0, 16); if (!(isFile(p) && (await mine(p)))) await book.set('peer', key(p), { bytes, etag }); return { path: p, etag, size: bytes.length }; },
    async remove(p) { await book.write([{ table: 'peer', del: [key(p)], clear: key(p + '/') }]); }, async mkdir() {},
    tidy: () => book.write([{ table: 'peer', clear: key(`${ROOT}/附件/`) }])
  };
}
const serve = (w, files) => Object.assign(w.on, { list: ({ p }) => files.list(p), get: ({ p }) => files.get(p, { as: 'bytes' }), put: ({ p }, bytes) => files.put(p, bytes || new Uint8Array(0)), remove: ({ p }) => files.remove(p) });

/** 連上之後：兩邊都會變成一樣。host 是先開的那一台。回傳 { name 對方, pushed, pulled, conflicts, files } */
export async function meetPeer(ch, { host, parts = ALL, secret = false, report = () => {}, onGone } = {}) {
  // 接話的要在通道一接上就掛好，不能等讀完「以前和誰傳過」：對方那一句常常先到，沒人接會被當成「版本不一樣」。要回的內容等讀好再給
  watchStore(); const w = new Wire(ch); w.onGone = onGone; let say; const met = new Promise((ok) => { say = ok; }), turns = [], waits = [], mine = (async () => ({ v: 1, name: deviceName(), known: (await book.get('kv', 'peers')) || [], fresh: 'lib_' + shortId(12) }))(); w.on.hello = (o) => { say(o); return mine; };
  w.on.turn = (o) => { const f = waits.shift(); if (f) f(o); else turns.push(o); return true; }; const turn = () => (turns.length ? Promise.resolve(turns.shift()) : new Promise((ok, no) => { waits.push(ok); const t = setInterval(() => { if (w.gone) { clearInterval(t); no(new RepoError('兩台之間的連線斷了', 'unreachable', ['再連一次就會接著做'])); } }, 400); }));
  const hello = await mine, known = hello.known, lock = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    const you = await w.call('hello', hello); await met; if (you.v !== hello.v) throw new RepoError('兩台的芝芝版本不一樣', 'unsupported', ['兩台都重新整理一次再試']);
    // 以前傳過：接著用同一份，才知道上次之後各改了什麼
    const both = known.map((k) => [k, you.known.find((y) => y.id === k.id)]).filter(([k, y]) => y && k.keep !== y.keep).sort((a, b) => (a[0].at + a[1].at < b[0].at + b[1].at ? 1 : -1))[0], id = both ? both[0].id : host ? hello.fresh : you.fresh, keep = both ? both[0].keep : host, files = keep ? keptFiles(id) : wireFiles(w); if (keep) serve(w, files);
    const all = { pushed: 0, pulled: 0, conflicts: 0, up: 0, down: 0 }, run = async (share) => { const repo = new Repo({ files }); if (keep && !(await repo.card())) await repo.create({ id, at: nowISO() }); const e = new Engine({ repo, local: appLocal, state: stateOf('peer:' + id), rules: rulesOf({ parts, secret, sealed: secret, maxFile: 500e6 }), name: deviceName(), canDelete: true, report: (x) => report({ ...x, at: share + (x.at || 0) * 0.25 }) }), out = await e.run({ point: keep }); for (const k of Object.keys(all)) all[k] += out[k] || 0; };
    // 保管的先整理好自己的 → 對方拿走並放上自己的 → 保管的收下 → 對方再拿一次合好的
    if (keep) { await run(0); await w.call('turn', { at: 1 }); report({ text: `等「${you.name}」`, at: 0.3 }); await turn(); await run(0.5); await w.call('turn', { at: 3 }); report({ text: `等「${you.name}」`, at: 0.8 }); await turn(); await files.tidy(); }
    else { report({ text: `等「${you.name}」`, at: 0.1 }); await turn(); await run(0.25); await w.call('turn', { at: 2 }); report({ text: `等「${you.name}」`, at: 0.55 }); await turn(); await run(0.75); await w.call('turn', { at: 4 }); }
    await book.set('kv', 'peers', [{ id, keep, name: you.name, at: nowISO() }, ...known.filter((k) => k.id !== id)].slice(0, 12)); await store.flush(); report({ text: '完成', at: 1 }); return { ...all, name: you.name };
  } finally { lock?.release?.().catch?.(() => {}); }
}
export const peersBefore = async () => (await book.get('kv', 'peers')) || [];
