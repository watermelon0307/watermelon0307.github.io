// 語音測試用的假辨識、假朗讀、假翻譯：頁面打開前就換掉。真的辨識要連到瀏覽器廠商，測試裡不能用。
/** window.__ears.list 是每一次開始聽；deny 填錯誤代碼就會被擋 */
export const fakeEar = `(() => { const ears = (window.__ears = { list: [], deny: '' }); class Ear { constructor() { this.res = []; } start() { if (ears.deny) { setTimeout(() => { this.onerror?.({ error: ears.deny }); this.onend?.(); }, 20); return; } this.live = true; this.res = []; ears.list.push(this); setTimeout(() => this.onstart?.(), 0); } stop() { if (!this.live) return; setTimeout(() => { this.live = false; this.onend?.(); }, 40); } abort() { this.live = false; this.onend?.(); }
  say(t, sure) { const r = [{ transcript: t }]; r.isFinal = !!sure; const i = this.res.length && !this.res[this.res.length - 1].isFinal ? this.res.length - 1 : this.res.length; this.res[i] = r; this.onresult?.({ resultIndex: i, results: this.res }); } } window.SpeechRecognition = window.webkitSpeechRecognition = Ear; })();`;
/** window.__said 是唸過的每一段；__pace 一段唸多久（毫秒） */
export const fakeVoice = `(() => { const v = [{ name: 'Mei-Jia', lang: 'zh-TW', voiceURI: 'mei', localService: true, default: true }, { name: 'Google 國語（臺灣）', lang: 'zh-TW', voiceURI: 'g-tw', localService: false }, { name: 'Samantha', lang: 'en-US', voiceURI: 'sam', localService: true }], said = (window.__said = []), q = []; let cur = null, timer = 0; class U { constructor(t) { this.text = t; } } window.SpeechSynthesisUtterance = U; window.SpeechSynthesis = class {};
  const next = () => { cur = q.shift(); if (!cur) return; if (cur.text) said.push({ text: cur.text, rate: cur.rate, voice: cur.voice && cur.voice.voiceURI }); const u = cur; setTimeout(() => u.onstart?.({}), 0); timer = setTimeout(() => { cur = null; u.onend?.({}); next(); }, u.text ? window.__pace || 500 : 0); };
  const s = { get speaking() { return !!cur; }, get pending() { return q.length > 0; }, paused: false, getVoices: () => v, speak(u) { q.push(u); if (!cur) next(); }, cancel() { clearTimeout(timer); q.length = 0; const u = cur; cur = null; u?.onerror?.({ error: 'canceled' }); }, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {} }; Object.defineProperty(window, 'speechSynthesis', { value: s, configurable: true }); })();`;
/** 瀏覽器內建的翻譯 */
export const fakeTranslator = `window.Translator = { availability: async () => 'available', create: async () => ({ translate: async (t) => ({ 'Good morning everyone.': '大家早安。', 'The train leaves from platform three.': '列車從第三月台發車。' })[t] || '（翻譯）' + t, destroy() {} }) };`;
/** 說一句話。sure 是說完了 */
export const say = (page, text, sure = false) => page.evaluate(([t, s]) => window.__ears.list.at(-1).say(t, s), [text, sure]);
/** 辨識自己斷掉（瀏覽器常常聽一分鐘就停） */
export const hang = (page) => page.evaluate(() => window.__ears.list.at(-1).abort());
