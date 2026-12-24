// 錄音轉文字：用使用者自己加的、有語音模型的連線（OpenAI 相容的 /audio/transcriptions）。影音庫、錄音機、會議、字幕、Flow 共用。
// 連線要多填一個 audioModel（例如 whisper-1，或自己電腦上的語音服務）；ai.route.audio 指定用哪一個連線，沒指定就用第一個有填的。
import { settings } from '../core/settings.mjs';
import { secrets } from '../core/secrets.mjs';
import { providers, isLocal, localOnly, AIError } from './providers.mjs';
import { addUse, overLimit } from './limits.mjs';

const MAX = 24 * 1024 * 1024;                                                       // 多數服務一次最多 25 MB
const can = (p) => !!p?.audioModel && p.type !== 'warmth' && p.type !== 'anthropic' && !(localOnly() && !isLocal(p));
export function transcriber() { const list = providers(), want = settings.get('ai.route', {}).audio; return (want && list.find((p) => p.id === want && can(p))) || list.find(can) || null; }
/** 聲音檔 → { text, lines:[{ t, end, text }], lang }；t、end 是秒 */
export async function transcribe(blob, { name = blob.name || 'audio.webm', lang = '', prompt = '', signal } = {}) {
  const p = transcriber(); if (!p) throw new AIError('還沒有可以聽錄音的模型。到模型中心，在一個連線裡填上語音模型的名稱（例如 whisper-1）就能用。', 'none');
  if (blob.size > MAX) throw new AIError(`這個檔案有 ${Math.ceil(blob.size / 1048576)} MB，多數服務一次最多收 25 MB。先切成幾段，或只取出聲音再試。`, 'size');
  const over = !isLocal(p) && overLimit((id) => isLocal(providers().find((x) => x.id === id) || {})); if (over) throw new AIError(over.text, 'limit');
  const url = p.base.replace(/\/+$/, '') + '/audio/transcriptions', key = p.secret ? await secrets.use(p.secret, new URL(url).hostname) : '', form = new FormData(), t0 = performance.now();
  form.append('file', blob, name); form.append('model', p.audioModel); form.append('response_format', 'verbose_json'); if (lang) form.append('language', lang.split('-')[0]); if (prompt) form.append('prompt', prompt);
  let r; try { r = await fetch(url, { method: 'POST', signal, headers: key ? { Authorization: 'Bearer ' + key } : {}, body: form }); } catch (e) { if (e.name === 'AbortError') throw e; throw new AIError(`連不到 ${p.name}。可能是網路斷線，或這個服務不允許網頁直接連線`, 'net'); }
  const raw = await r.text(); let j = null; try { j = JSON.parse(raw); } catch { /* 有些服務直接回文字 */ }
  if (!r.ok) throw new AIError(r.status === 401 || r.status === 403 ? `${p.name} 說金鑰不對或沒有權限` : r.status === 404 ? `${p.name} 沒有「${p.audioModel}」這個語音模型，或不支援聽錄音` : r.status === 429 ? '太頻繁了，休息一下再試' : `${p.name} 回報：${secrets.redact(j?.error?.message || raw.slice(0, 160)) || r.status}`, r.status === 401 ? 'auth' : r.status);
  addUse(p.id, { calls: 1, ms: Math.round(performance.now() - t0) });
  const text = String(j?.text ?? (j ? '' : raw)).trim(), lines = (j?.segments || []).map((s) => ({ t: +s.start || 0, end: +s.end || 0, text: String(s.text || '').trim() })).filter((s) => s.text); return { text, lines: lines.length ? lines : text ? [{ t: 0, end: 0, text }] : [], lang: j?.language || lang };
}
