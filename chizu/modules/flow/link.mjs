// 把一條流程放進網址：去掉可以自己算回來的部分，壓縮後轉成網址能用的字。小流程的連結可以直接貼給別人或做成 QR。
import { LIMITS } from '../../flow/model.mjs';

// 事先給壓縮器看過的常見字，小流程會短很多。改了這串，舊連結就解不開：要改就加新的代號，舊的留著
const WORDS = { a: '"output_id":"custom","mode":"stop","retries":0,"tone":"","maxCost":300,"fallback":"offline","format":"markdown","input":"{{summary.text}}\\n{{trigger.note.text}}{{trigger.file.id}}","type":"logic.foreach","type":"logic.if","params":{"conditions":{"op":"and","rules":[{"left":"{{","op":"gt","right":0}]}},"type":"data.filter","type":"http.request","type":"user.approval","type":"backup.run","params":{"target":"","incremental":true},"type":"note.append","type":"task.create","type":"weather.forecast","type":"notes.search","type":"ai.summarize","type":"tasks.get_pending","params":{"scope":"today"},"type":"calendar.get_events","params":{"range":"today"},"type":"ai.generate","params":{"prompt":"整理今日行程與待辦事項，","type":"note.create","name":"建立筆記","params":{"title":"{{current_date}}","content":"{{","tags":["type":"notification.send","name":"發送通知","params":{"title":"","body":"","channel":"app","open":"#/notes/{{note.noteId}}"}},"icon":"sun","executionMode":"approval","executionMode":"auto","timezone":"Asia/Taipei","version":"1.0.0","trigger":{"type":"repeat","every":"day","time":"07:00"},"trigger":{"type":"schedule","cron":"0 7 * * *"},"nodes":[{"id":"n1","dependsOn":["name":"description":"每天' };
export const LINK_MAX = 7000, FILE_MAX = 2 * 1024 * 1024;
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });
const zip = async () => { const m = await import('../../../vendor/fflate/fflate.umd.js'); return globalThis.fflate || m.default; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 位置、權限、預設值對方打開時都會自己算出來，不用放進網址
export function slim(json) {
  const { permissions, logging, notes, enabled, errorPolicy, limits, id, ...o } = structuredClone(json);
  if (limits && !same({ ...LIMITS, ...limits }, LIMITS)) o.limits = Object.fromEntries(Object.entries(limits).filter(([k, v]) => LIMITS[k] !== v));
  if (errorPolicy && errorPolicy !== 'stop_and_notify') o.errorPolicy = errorPolicy;
  if (o.trigger) { delete o.trigger.x; delete o.trigger.y; }
  o.nodes = (o.nodes || []).map(({ x, y, ...n }) => { if (n.parent == null) delete n.parent; if (!n.note) delete n.note; if (!n.dependsOn?.length) delete n.dependsOn; return n; });
  return o;
}
const toUrl = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromUrl = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function pack(json) { const f = await zip(); return 'a' + toUrl(f.deflateSync(enc.encode(JSON.stringify(slim(json))), { level: 9, dictionary: enc.encode(WORDS.a) })); }
/** 解不開就丟白話錯誤：連結常常在貼上時少了尾巴 */
export async function unpack(code) {
  const words = WORDS[code?.[0]], broken = () => new Error('這個連結不完整，可能貼上時少了一段。請對方再傳一次，或改用檔案。');
  if (!words) throw broken();
  const f = await zip();
  try { return JSON.parse(dec.decode(f.inflateSync(fromUrl(code.slice(1)), { dictionary: enc.encode(words), out: new Uint8Array(FILE_MAX) }))); } catch { throw broken(); }   // 給固定大小的空間：故意做得很會膨脹的內容只會被截斷
}
export const linkOf = (code) => `${location.origin}${location.pathname}#/flow/list?f=${code}`;
