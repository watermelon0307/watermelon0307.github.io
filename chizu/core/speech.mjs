// 聽寫與朗讀。用的是瀏覽器內建的語音功能；有些瀏覽器會把聲音送到廠商的伺服器辨識，所以純本機模式下只在能離線辨識時才開。
import { signal } from './lib.mjs';
import { settings } from './settings.mjs';

const SR = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);
export const canListen = () => !!SR();
export const listening = signal(null);                                            // 正在聽的是誰（給畫面顯示錄音中的提示）
const WHY = { 'not-allowed': '沒有麥克風權限。到瀏覽器的網站設定打開麥克風，再試一次。', 'service-not-allowed': '這個瀏覽器目前不允許語音辨識。', 'no-speech': '沒有聽到聲音。', 'audio-capture': '找不到麥克風。', network: '語音辨識需要網路，現在連不上。', 'language-not-supported': '這個瀏覽器不支援這個語言的語音辨識。' };
export const LANGS = [['zh-TW', '中文（台灣）'], ['zh-CN', '中文（簡體）'], ['yue-Hant-HK', '粵語'], ['ja-JP', '日文'], ['ko-KR', '韓文'], ['en-US', '英文']];
// 這台裝置能不能不連網辨識（較新的瀏覽器才有）
// 只在電腦版 Google Chrome 問：有些用同一套核心的瀏覽器有這個函式、卻沒有接上服務，一問整個分頁就當掉
const canAskLocal = () => { const u = navigator.userAgentData; return !!u && !u.mobile && u.brands.some((b) => b.brand === 'Google Chrome'); };
export async function localReady(lang) { const S = SR(); if (!S?.available || !canAskLocal()) return false; try { return (await S.available({ langs: [lang], processLocally: true })) === 'available'; } catch { return false; } }

// 常聽錯的字：使用者自己填的「聽成什麼 → 應該是什麼」，每個能說話打字的地方都會換好。長的先換，英文要整個字才算
export function swapWords(text, list = settings.peek('voice.words', [])) {
  const words = list.filter((w) => w.from && w.from !== w.to).sort((a, b) => b.from.length - a.from.length), AZ = /[a-z0-9]/i; if (!words.length) return text;
  const to = new Map(words.map((w) => [w.from.toLowerCase(), w.to || ''])), any = new RegExp(words.map((w) => w.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
  return text.replace(any, (m, at, all) => ((AZ.test(m[0]) && AZ.test(all[at - 1] || '')) || (AZ.test(m.at(-1)) && AZ.test(all[at + m.length] || '')) ? m : to.get(m.toLowerCase()) ?? m));
}

// onText(整段文字, 是否已確定, { finals:[確定的每一段], tail:還在變的 })。回傳 { stop(), done }；done 會在結束時給最後的文字
export async function listen({ lang = settings.peek('voice.lang', 'zh-TW'), onText, onLevel, continuous = false, who = 'voice' } = {}) {
  const S = SR(); if (!S) throw new Error('這個瀏覽器沒有語音辨識。可以改用鍵盤上的麥克風聽寫，或先錄音再處理。');
  const local = await localReady(lang); if (settings.peek('ai.localOnly', false) && !local) throw new Error('目前是純本機模式，而這個瀏覽器的語音辨識要連網。可以用鍵盤的聽寫，或到設定關閉純本機模式。');
  const r = new S(); r.lang = lang; r.interimResults = true; r.continuous = continuous; if (local && 'processLocally' in r) r.processLocally = true;
  let fixed = '', tail = '', stopped = false, ended = false, ok, no; const done = new Promise((a, b) => { ok = a; no = b; }); done.catch(() => {});
  // 安卓的瀏覽器會把說過的話整串再送一次（「明天」→「明天開會」），接在後面就會重複，所以用新的蓋掉舊的
  const parts = [], again = /Android/.test(navigator.userAgent), keep = (t) => { const last = parts.at(-1); if (again && last && last.trim().length > 1 && t.trim().startsWith(last.trim())) parts[parts.length - 1] = t; else parts.push(t); };
  r.onresult = (e) => { tail = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = swapWords(e.results[i][0].transcript); if (e.results[i].isFinal) keep(t); else tail += t; } fixed = parts.join(''); onText?.(fixed + tail, !tail, { finals: [...parts], tail }); };
  r.onerror = (e) => { if (e.error === 'aborted' || (e.error === 'no-speech' && (fixed || continuous))) return; stopped = true; const x = new Error(WHY[e.error] || '語音辨識停住了，再試一次。'); x.code = e.error; no(x); };
  r.onend = () => { if (continuous && !stopped) { if (tail.trim()) { keep(tail); tail = ''; fixed = parts.join(''); } try { r.start(); return; } catch { /* 瀏覽器不讓自動重開，就結束 */ } } if (ended) return; ended = true; listening.value = null; ok((fixed + tail).trim()); };
  r.start(); listening.value = { who, at: Date.now() };
  // 有些瀏覽器叫它停也不回報結束，等一下還沒停就直接收掉，麥克風才不會一直開著
  return { stop() { stopped = true; try { r.stop(); } catch { /* 已經停了 */ } setTimeout(() => { if (ended) return; try { r.abort(); } catch { /* 已經停了 */ } r.onend(); }, 1500); }, done };
}

// ---- 朗讀 ----
export const speaking = signal(null);                                             // { id, text, at } 正在念的內容
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
export const voices = () => new Promise((ok) => { if (!canSpeak()) return ok([]); const v = speechSynthesis.getVoices(); if (v.length) return ok(v); const t = setTimeout(() => ok(speechSynthesis.getVoices()), 1200); speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); ok(speechSynthesis.getVoices()); }, { once: true }); });
const langOf = (t) => (/[\u3040-\u30ff]/.test(t) ? 'ja-JP' : /[\uac00-\ud7af]/.test(t) ? 'ko-KR' : /[\u3400-\u9fff]/.test(t) ? 'zh-TW' : 'en-US');
// 一句一句念，念到哪裡會回報（畫面可以跟著標）。純本機模式下只用裝置上的聲音
export async function speak(text, { id = 'x', lang, rate = settings.peek('voice.rate', 1), pitch = 1, voice, onPart, onEnd } = {}) {
  if (!canSpeak()) throw new Error('這個瀏覽器沒有朗讀功能。'); stopSpeak();
  const parts = [...String(text).matchAll(/[^。！？!?\n；;]+[。！？!?\n；;]*/g)].map((m) => ({ text: m[0], at: m.index })).filter((p) => p.text.trim()); if (!parts.length) return;
  const all = await voices(), only = settings.peek('ai.localOnly', false), mine = settings.peek('voice.pick', {}), run = (speaking.value = { id, at: 0 });
  for (const p of parts) {
    if (speaking.peek()?.id !== id || speaking.peek()?.stop) break; const l = lang || langOf(p.text), u = new SpeechSynthesisUtterance(p.text.trim()); u.lang = l; u.rate = rate; u.pitch = pitch;
    const pool = all.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(l.slice(0, 2)) && (!only || v.localService)); u.voice = (voice && all.find((v) => v.voiceURI === voice)) || pool.find((v) => v.voiceURI === mine[l.slice(0, 2)]) || pool.find((v) => v.lang.replace('_', '-') === l) || pool[0] || null;
    if (only && !u.voice) { speaking.value = null; throw new Error('純本機模式下，這台裝置沒有這個語言的離線聲音。'); }
    onPart?.(p); speaking.value = { id, at: p.at, len: p.text.length }; await new Promise((ok) => { u.onend = ok; u.onerror = ok; speechSynthesis.speak(u); });
  }
  if (speaking.peek()?.id === id) speaking.value = null; onEnd?.(); return run;
}
export function stopSpeak() { if (canSpeak()) speechSynthesis.cancel(); speaking.value = null; }
