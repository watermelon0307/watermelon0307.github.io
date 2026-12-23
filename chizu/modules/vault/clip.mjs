// 從密碼箱複製出去的東西：不進剪貼簿歷史，祕密的 30 秒後清掉。清不掉的瀏覽器就不說會清，改給一顆「清掉」。
//   copyOut(文字, '密碼', { secret: true }) → 有沒有成功　　isSecret(文字) → 是不是密碼箱剛複製出去的（給剪貼簿歷史用）
import { toast } from '../../core/ui.mjs';
const HOLD = 30000, salt = crypto.getRandomValues(new Uint32Array(2)).join('-'), marks = new Set();
let pending = null, timer = 0;                                                      // pending：{ mark, at, away }，剪貼簿裡還留著一個祕密

// 只留雜湊，不留原文；鹽每次開 App 都換
function markOf(text) { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of salt + text) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return `${b >>> 0}.${a >>> 0}`; }
export const isSecret = (text) => marks.has(markOf(String(text ?? '')));

const board = () => navigator.clipboard, granted = async (name) => { try { return (await navigator.permissions.query({ name })).state === 'granted'; } catch { return false; } };
function oldWay(text) { const t = document.createElement('textarea'); t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;opacity:0;font-size:16px'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 不給複製 */ } t.remove(); return ok; }
async function write(text) { try { await Clipboard.prototype.writeText.call(board(), text); return true; } catch { return text ? oldWay(text) : false; } }
// 30 秒內別的地方又複製了東西，就不能再清，會清錯
function guard(on) { const c = board(); if (!c) return; if (on) c.writeText = (text) => { forgetIt(); return Clipboard.prototype.writeText.call(c, text); }; else delete c.writeText; }
function forgetIt() { pending = null; clearTimeout(timer); guard(false); removeEventListener('blur', gone); removeEventListener('focus', back); document.removeEventListener('copy', forgetIt); document.removeEventListener('cut', forgetIt); }
const gone = () => { if (pending) pending.away = true; };
async function wipe() { forgetIt(); toast((await write('')) ? '剪貼簿清掉了' : '清不掉，複製別的東西蓋過去就好'); }
// 離開過畫面，剪貼簿裡可能已經是別的東西：看得到內容才自己清，看不到就問
async function late() {
  const was = pending; if (!was) return;
  if (await granted('clipboard-read')) { try { const now = markOf(await board().readText()); if (pending === was) { if (now === was.mark) await wipe(); else forgetIt(); } return; } catch { /* 讀不到就用問的 */ } }
  forgetIt(); toast('剪貼簿可能還留著剛才的密碼', { icon: 'clipboard', ms: 9000, action: { label: '清掉', run: wipe } });
}
const back = () => { if (pending && Date.now() - pending.at >= HOLD) late(); };
function due() { if (!pending) return; if (!document.hasFocus()) return; if (pending.away) late(); else wipe(); }   // 還沒回來就等回來的那一刻

// quiet：寫不進去時不跳提示，讓呼叫的人自己想別的辦法
export async function copyOut(text, label = '', { secret = false, quiet = false } = {}) {
  text = String(text ?? ''); if (!text) return false; forgetIt(); marks.add(markOf(text));
  if (!(await write(text))) { if (!quiet) toast('這個瀏覽器不讓網站複製，按住文字自己選取', { tone: 'bad' }); return false; }
  if (!secret) { toast(`已複製${label}`, { tone: 'ok', icon: 'check' }); return true; }
  const auto = await granted('clipboard-write'); pending = { mark: markOf(text), at: Date.now(), away: false }; guard(true);
  addEventListener('blur', gone); addEventListener('focus', back); document.addEventListener('copy', forgetIt); document.addEventListener('cut', forgetIt); timer = setTimeout(due, HOLD);
  if (auto) toast(`已複製${label}，留在這裡的話 30 秒後清掉`, { tone: 'ok', icon: 'check' }); else toast(`已複製${label}`, { tone: 'ok', icon: 'check', ms: 8000, action: { label: '清掉', run: wipe } });
  return true;
}
