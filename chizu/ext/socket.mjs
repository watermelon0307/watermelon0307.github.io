// 和電腦上的 chizu-mcp 說話。只連 127.0.0.1；配對用一次性的數字互相證明，之後每次連線都用 HMAC 挑戰，不把鑰匙送出去。
// 鑰匙存成不能匯出的 CryptoKey，匯出檔和日誌裡都不會有。
//   link（signal：{ state:'off'|'wait'|'on'|'bad', text }）｜pairSocket({ port, code, grants })｜startSocket() stopSocket()｜socketInfo()
import { signal } from '../core/lib.mjs';
import { db } from '../core/db.mjs';
import { settings } from '../core/settings.mjs';
import { addClient, clientOf, dropClient, serve } from './bridge.mjs';

const KEY = 'api.socket', enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), bytes = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16))), rnd = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const keyOf = (raw) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']), sign = async (k, text) => hex(await crypto.subtle.sign('HMAC', k, enc.encode(text))), same = async (k, text, mac) => crypto.subtle.verify('HMAC', k, bytes(String(mac || '')), enc.encode(text));
export const link = signal({ state: 'off', text: '' }), socketInfo = () => settings.get(KEY, null);
let ws = null, timer = 0, tries = 0;
const urlOf = (port) => { const p = +port; if (!Number.isInteger(p) || p < 1024 || p > 65535) throw new Error('連接埠是 1024 到 65535 的數字'); return `ws://127.0.0.1:${p}/chizu`; };
function dial(port) { return new Promise((ok, no) => { let s; try { s = new WebSocket(urlOf(port)); } catch (e) { return no(new Error(e.name === 'SecurityError' ? '這個瀏覽器不讓網頁連到電腦上的程式，換 Chrome、Edge 或 Firefox 試試' : e.message)); } const t = setTimeout(() => { s.close(); no(new Error('連不到，確認終端機裡的程式還開著')); }, 6000); s.onopen = () => { clearTimeout(t); ok(s); }; s.onerror = () => { clearTimeout(t); no(new Error('連不到。確認終端機裡的程式還開著、連接埠一樣；Safari 不支援，瀏覽器問「區域網路」時要選允許')); }; }); }
const next = (s) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('對方太久沒有回應')), 8000); s.onmessage = (e) => { clearTimeout(t); let m; try { m = JSON.parse(e.data); } catch { return no(new Error('對方說的話看不懂')); } if (m.type === 'no') no(Object.assign(new Error(m.error || '對方拒絕了'), { code: m.code })); else ok(m); }; s.onclose = () => { clearTimeout(t); no(new Error('對方把連線關掉了')); }; }), say = (s, m) => s.send(JSON.stringify(m));

export async function pairSocket({ port, code, grants }) {
  const digits = String(code).replace(/\D/g, ''); if (digits.length !== 8) throw new Error('數字是八位'); const s = await dial(port);
  try {
    const k = await keyOf(enc.encode(digits)), n = rnd(), wait = next(s); say(s, { type: 'pair', nonce: n, mac: await sign(k, 'web|' + n) }); const r = await wait; if (r.type !== 'paired' || !(await same(k, `mcp|${n}|${r.id}|${r.key}`, r.mac))) throw new Error('對方沒有證明它知道這組數字，先不要連'); const key = await keyOf(bytes(r.key)), old = settings.peek(KEY); if (old) dropClient(old.id);
    await db.kvSet('api-key:' + r.id, key); addClient({ id: r.id, name: r.name || '電腦上的程式', via: 'socket', origin: '127.0.0.1:' + port, grants }); settings.set(KEY, { id: r.id, port: +port, on: true });
  } finally { s.close(); } tries = 0; return startSocket();
}
async function open(info) {
  const s = await dial(info.port), key = await db.kvGet('api-key:' + info.id); if (!key) throw Object.assign(new Error('這台裝置的鑰匙不見了，要重新配對'), { code: 'pair' });
  const n = rnd(); let wait = next(s); say(s, { type: 'hello', id: info.id, nonce: n }); const c = await wait; if (c.type !== 'challenge' || !(await same(key, 'mcp|' + n, c.mac))) { s.close(); throw Object.assign(new Error('那個連接埠上的不是配對過的程式，沒有連'), { code: 'pair' }); }
  wait = next(s); say(s, { type: 'auth', mac: await sign(key, 'web|' + c.nonce) }); await wait; return s;
}
export async function startSocket() {
  const info = settings.peek(KEY); clearTimeout(timer); if (!info?.on || (ws && ws.readyState < 2)) return link.peek().state === 'on'; if (!clientOf(info.id)) { link.value = { state: 'bad', text: '要重新配對' }; return false; } link.value = { state: 'wait', text: '連線中' };
  try {
    ws = await open(info); tries = 0; link.value = { state: 'on', text: '連上了' }; const mine = ws, reply = (m) => { if (mine.readyState === 1) say(mine, m); };
    mine.onmessage = async (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.type !== 'call') return; try { reply({ type: 'reply', id: m.id, value: await serve({ id: info.id }, m.method, m.params, (event) => reply({ type: 'event', event })) }); } catch (x) { reply({ type: 'reply', id: m.id, error: String(x?.message || x) }); } };
    mine.onclose = () => { if (ws === mine) { ws = null; again(); } }; return true;
  } catch (e) { ws = null; if (e.code === 'pair' || e.code === 'unknown') { link.value = { state: 'bad', text: e.message }; return false; } link.value = { state: 'wait', text: e.message }; again(); return false; }
}
// 對方沒開就慢慢再試，不要一直敲；分頁在背景時停下來
function again() { const info = settings.peek(KEY); if (!info?.on) { link.value = { state: 'off', text: '' }; return; } if (link.peek().state === 'on') link.value = { state: 'wait', text: '斷線了，會自己再連' }; clearTimeout(timer); timer = setTimeout(() => (document.hidden ? again() : startSocket()), Math.min(60000, 3000 * 2 ** Math.min(5, tries++))); }
export function stopSocket() { clearTimeout(timer); const s = ws; ws = null; s?.close(); settings.set(KEY, (i) => (i ? { ...i, on: false } : null)); link.value = { state: 'off', text: '' }; }
export function resumeSocket() { settings.set(KEY, (i) => (i ? { ...i, on: true } : null)); tries = 0; return startSocket(); }
export function forgetSocket() { const i = settings.peek(KEY); stopSocket(); if (i) { dropClient(i.id); db.kvSet('api-key:' + i.id, null).catch(() => {}); } settings.set(KEY, null); }
