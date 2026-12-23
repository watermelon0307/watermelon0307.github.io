// 兩台裝置一起畫：掃一次 QR、再回掃一次就連上，之後每一筆直接傳給對方。內容不經過任何伺服器，兩台要在同一個 Wi‑Fi。
// 三個人以上、不在同一個地方，需要一台中間的伺服器，這裡做不到，畫面上會照實說。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Btn, Field, Area, Note, Spinner, Empty, sheet, toast, copyText, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { snapshot } from '../../core/versions.mjs';
import { routeOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { canPeer, hostPeer, joinPeer } from '../../sync/peer.mjs';
import { deviceName } from '../../sync/places.mjs';
import { applyPatches } from '../../canvas/surface.mjs';
import { Qr } from '../flow/qr.mjs';
import { addTransport, pair, isOpen, blobCame } from './live.mjs';
import { fitPatches } from './doc.mjs';
import { cardName } from './nodes.mjs';
import { tame } from './convert.mjs';
import { dataBlob } from './import.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const CHUNK = 12000, FULL = 1 << 20, WITH = ['title', 'mode', 'grid', 'dir', 'source', 'textStyle', 'autoLayout'];
const toURL = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });

/** 資料通道一次只能送一小段：切開送、那頭接起來；塞住了就等一下 */
function pipe(ch, got) {
  let n = 0, line = Promise.resolve(); const parts = new Map(); ch.bufferedAmountLowThreshold = FULL / 4;
  ch.onmessage = (e) => { const [id, i, count, text] = JSON.parse(e.data), p = parts.get(id) || []; p[i] = text; parts.set(id, p); if (i === count - 1) { parts.delete(id); got(JSON.parse(p.join(''))); } };
  const room = () => (ch.bufferedAmount > FULL ? new Promise((ok) => { const t = setTimeout(ok, 4000); ch.addEventListener('bufferedamountlow', () => { clearTimeout(t); ok(); }, { once: true }); }) : null);
  return { send(m) { line = line.then(async () => { const s = JSON.stringify(m), id = ++n, count = Math.max(1, Math.ceil(s.length / CHUNK)); for (let i = 0; i < count; i++) { if (ch.readyState !== 'open') return; await room(); ch.send(JSON.stringify([id, i, count, s.slice(i * CHUNK, (i + 1) * CHUNK)])); } }).catch((e) => console.warn('傳不出去', e)); } };
}
/** 通道通了之後：host 先把整張畫布送過去，接著兩邊互傳改動。只傳這一張，別的東西都碰不到 */
export function pairUp(ch, close, { host, id = null, onReady }) {
  let room = id, drop = null, over = false; const asked = new Set(), want = (v) => { const ids = [...blobIdsIn(v)].filter((x) => !asked.has(x)); ids.forEach(async (x) => { asked.add(x); if (!(await blobs.blob(x))) p.send({ t: 'want', id: x }); }); };
  const seats = new Set(), transport = { device: true, open: (r, take) => { if (r !== room) return null; const seat = { take }; seats.add(seat); return { send: (m) => p.send({ t: 'live', m }), close: () => seats.delete(seat) }; } };
  // 畫布關著也照收，直接改存著的那一份
  const keep = (patches) => { const o = store.peek(room); if (!o) return; const d = { nodes: o.doc.nodes, edges: o.doc.edges }, next = applyPatches(d, fitPatches(patches, { node: (x) => d.nodes.find((n) => n.id === x), edge: (x) => d.edges.find((e) => e.id === x) })); store.update(room, { doc: { ...o.doc, ...next }, count: next.nodes.length }, { undo: false, label: '一起畫' }); };
  const start = (name) => { drop = addTransport(transport); pair.value = { id: room, name, stop }; onReady?.(room); };
  const stop = () => { if (over) return; over = true; drop?.(); if (pair.peek()?.stop === stop) pair.value = null; close(); };
  const p = pipe(ch, async (m) => {
    if (m.t === 'live') { if (m.m.kind === 'patches') want(m.m.patches); if (seats.size) seats.forEach((s) => s.take(m.m)); else if (m.m.kind === 'patches') keep(m.m.patches); }
    else if (m.t === 'want') { if (![...blobIdsIn(store.peek(room)?.doc)].includes(m.id)) return; const b = await blobs.blob(m.id); if (b) p.send({ t: 'blob', id: m.id, data: await toURL(b) }); }
    else if (m.t === 'blob' && asked.has(m.id) && /^data:/.test(m.data)) { await blobs.put(await dataBlob(m.data), { id: m.id, name: '一起畫的圖' }); blobCame(m.id); }
    else if (m.t === 'hi') start(m.name);
    else if (m.t === 'doc' && !host) {
      // 這台本來就有同一張：以先開的那台為準，原本的留在版本裡
      room = m.id; const doc = tame(m.doc), data = { ...Object.fromEntries(WITH.filter((k) => m.with[k] !== undefined).map((k) => [k, m.with[k]])), doc, count: doc.nodes.length }, was = store.peek(room);
      if (was) { await snapshot(room, '一起畫之前', { force: true }); store.update(room, data, { undo: false, label: '一起畫' }); } else store.create('canvas', { id: room, ...data }, { label: '加入一起畫' });
      want(doc); p.send({ t: 'hi', name: deviceName() }); start(m.name);
    }
  });
  ch.addEventListener('close', () => { if (over) return; const name = pair.peek()?.name; stop(); toast(`和${name ? `「${name}」` : '另一台'}斷線了，畫好的都存在這裡`, { tone: 'warn' }); });
  if (host) { const o = store.peek(room); p.send({ t: 'doc', id: room, name: deviceName(), with: Object.fromEntries(WITH.map((k) => [k, o[k]])), doc: { nodes: o.doc.nodes.map((n) => { const t = n.type === 'ref' && store.peek(n.ref); return t ? { ...n, data: { ...n.data, name: cardName(t) } } : n; }), edges: o.doc.edges } }); }
  return stop;
}

// ── 畫面 ──
async function reader() { const own = await import('../../ocr/codes.mjs').then((m) => m.readCodes).catch(() => null); if (own) return async (c) => (await own(c)).map((x) => x.text); if ('BarcodeDetector' in globalThis) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async (c) => (await d.detect(c)).map((x) => x.rawValue); } return null; }
function Scan({ onGot }) {
  const v = useRef(), [bad, setBad] = useState(''), [text, set] = useState('');
  useEffect(() => {
    let on = true, stream, timer; const done = () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    (async () => {
      const read = await reader(); if (!on) return; if (!read) { setBad('這個瀏覽器不會讀 QR，改用貼上的'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { setBad('沒有相機可以用，改用貼上的'); return; } if (!on) { done(); return; }
      v.current.srcObject = stream; await v.current.play().catch(() => 0); const c = document.createElement('canvas');
      const look = async () => { if (!on) return; const w = v.current?.videoWidth; if (w) { c.width = w; c.height = v.current.videoHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(v.current, 0, 0); const hit = (await read(c).catch(() => [])).find((x) => /CZ1\./.test(x)); if (hit && on) { done(); onGot(hit); return; } } timer = setTimeout(look, 220); }; look();
    })(); return done;
  }, []);
  return html`${bad ? html`<${Note} icon="camera-off">${bad}</${Note}>` : html`<div class="cnv-cam"><video ref=${v} playsinline muted /></div>`}<${Field} label="或貼上那一段文字"><${Area} value=${text} onInput=${set} rows=${3} placeholder="CZ1. 開頭" aria-label="連線資料" /></${Field}><${Btn} kind="primary" block disabled=${!/CZ1\./.test(text)} onClick=${() => onGot(text)}>用這一段</${Btn}>`;
}
const Code = ({ code, label }) => html`<div class="cnv-qr"><${Qr} text=${code} label=${label} /><${Btn} kind="plain" icon="copy" onClick=${async () => toast((await copyText(code)) ? '複製好了，傳給另一台貼上' : '複製不了，改用掃的', {})}>複製成文字</${Btn}></div>`;
const Wait = ({ children }) => html`<div class="cnv-tg-w"><${Spinner} /><p>${children}</p></div>`;
function Together({ id, close }) {
  const [step, set] = useState('wait'), [code, setCode] = useState(''), [bad, setBad] = useState(null), pc = useRef(null), kept = useRef(false), live = useRef(true), host = !!id;
  const fail = (e) => { console.warn(e); if (!live.current) return; pc.current?.close(); pc.current = null; setBad(e); set('bad'); };
  const open = async () => { setBad(null); if (!host) { set('scan'); return; } set('wait'); try { pc.current = await hostPeer(); if (!live.current) { pc.current.close(); return; } setCode(pc.current.code); set('show'); } catch (e) { fail(e); } };
  useEffect(() => { open(); return () => { live.current = false; if (!kept.current) pc.current?.close(); }; }, []);
  // 連上之後這個視窗就關掉，連線要留著
  const meet = (ch) => { const it = pc.current; pairUp(ch, () => it.close(), { host, id, onReady: (room) => { kept.current = true; close(); toast(`連上了，和「${pair.peek()?.name || '另一台'}」一起畫`, { icon: 'check' }); if (!host) go(routeOf(store.peek(room))); } }); };
  const answer = async (t) => { set('link'); try { meet(await pc.current.accept(t)); } catch (e) { if (e.code === 'format') { toast(e.message, { tone: 'bad' }); set('show'); } else fail(e); } };
  const enter = async (t) => { set('wait'); try { pc.current = await joinPeer(t); setCode(pc.current.code); set('reply'); meet(await pc.current.ready); } catch (e) { fail(e); } };
  if (!canPeer()) return html`<div class="cnv-tg"><${Empty} small icon="wifi-off" title="這個瀏覽器不能直接連" text="改用匯出專案檔傳過去。" /></div>`;
  return html`<div class="cnv-tg cz-form">${{
    wait: () => html`<${Wait}>準備中</${Wait}>`, link: () => html`<${Wait}>連線中，兩台都不要關</${Wait}>`,
    show: () => html`<p><b>1　用另一台掃這個</b>另一台打開芝芝的「畫布」，按右上角的更多，選「加入另一台的畫布」。</p><${Code} code=${code} label="給另一台掃的 QR" /><p><b>2　再掃另一台出現的</b></p><${Btn} kind="primary" size="l" block icon="qr-code" onClick=${() => set('back')}>掃回覆</${Btn}><p class="cnv-hint">一次一台，兩台要在同一個 Wi‑Fi。內容直接傳，不經過伺服器。</p>`,
    back: () => html`<${Scan} onGot=${answer} />`, scan: () => html`<${Scan} onGot=${enter} />`,
    reply: () => html`<p><b>回到先開的那一台，掃這個</b>按那邊的「掃回覆」，掃到就會自己連上。</p><${Code} code=${code} label="回覆用的 QR" />`,
    bad: () => html`<${Note} tone="bad"><b>${bad?.message || '沒有連上'}</b>${(bad?.steps || []).map((t) => html`<br />${t}`)}</${Note}><${Btn} block onClick=${open}>再試一次</${Btn}>`
  }[step]()}</div>`;
}
export const shareLive = (id) => sheet(({ close }) => html`<${Together} id=${id} close=${close} />`, { title: '和另一台一起畫', size: 's' }).done;
export const joinLive = () => sheet(({ close }) => html`<${Together} close=${close} />`, { title: '加入另一台的畫布', size: 's' }).done;
export { isOpen };
