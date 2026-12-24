// 壓縮和加密：同步檔案、備份檔共用。密碼只在這台裝置上用來算金鑰，忘了就真的打不開。
import { SyncError } from './remotes.mjs';

const MAGIC = [0x43, 0x5a, 0x31], enc = new TextEncoder(), dec = new TextDecoder(), through = async (b, S) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(S)).arrayBuffer());
export const gz = (b) => through(b, new CompressionStream('gzip')), ungz = (b) => through(b, new DecompressionStream('gzip'));
export const b64 = (u) => btoa(String.fromCharCode(...u)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function keyFrom(pass, salt) { const m = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
export async function lock(bytes, key) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)), out = new Uint8Array(15 + c.length); out.set(MAGIC); out.set(iv, 3); out.set(c, 15); return out; }
export const isLocked = (b) => MAGIC.every((x, i) => b[i] === x);
export async function unlock(bytes, key) { try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(3, 15) }, key, bytes.slice(15))); } catch { throw new SyncError('密碼不對，打不開。', { pass: true }); } }
export const packJSON = async (v, key) => { const b = await gz(enc.encode(JSON.stringify(v))); return key ? lock(b, key) : b; };
export async function openJSON(b, key) { if (isLocked(b)) { if (!key) throw new SyncError('這裡的內容有上密碼，要先填密碼。', { pass: true }); b = await unlock(b, key); } try { return JSON.parse(dec.decode(await ungz(b))); } catch { throw new SyncError('有一個同步檔案讀不懂，可能沒有傳完。'); } }
