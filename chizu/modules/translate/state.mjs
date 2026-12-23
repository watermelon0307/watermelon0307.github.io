// 翻譯頁現在的內容。放在模組裡，切到別頁再回來還在；從搜尋、選字、芝芝帶文字過來也是改這裡。
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { detect, isChinese } from './langs.mjs';
import { explain, modelFor, translate } from './engine.mjs';

export const home = () => settings.get('translate.to', 'zh-Hant'), second = () => settings.get('translate.second', 'en');
export const now = signal({ text: '', from: 'auto', to: '', tone: '', way: '', out: null, busy: false, loading: 0, error: null, more: null, photo: null });
export const put = (p) => { now.value = { ...now.peek(), ...p }; };
/** 翻成什麼：沒有指定時，看得懂的語言翻成第二語言，其他都翻成自己的語言 */
export const targetOf = (s, src) => s.to || (src && (src === settings.peek('translate.to', 'zh-Hant') || isChinese(src) && isChinese(settings.peek('translate.to', 'zh-Hant')) && src === 'zh-Hant') ? settings.peek('translate.second', 'en') : settings.peek('translate.to', 'zh-Hant'));
export const sourceOf = (s) => (s.from === 'auto' ? detect(s.text)?.id || null : s.from);

let ctl = null, later = 0;
export function stop() { ctl?.abort(); ctl = null; put({ busy: false, loading: 0 }); }
export async function run() {
  ctl?.abort(); const mine = (ctl = new AbortController()), s = now.peek(), from = sourceOf(s), to = targetOf(s, from); clearTimeout(later); if (!s.text.trim()) return put({ out: null, busy: false, error: null, more: null });
  put({ busy: true, loading: 0, error: null, more: null });
  try {
    const out = await translate({ text: s.text, from: from || 'auto', to, tone: s.tone, way: s.way || undefined, signal: mine.signal, onLoad: (p) => ctl === mine && put({ loading: p }), onText: (text) => ctl === mine && put({ out: { text, from, to, part: true } }) }); if (ctl !== mine) return;
    put({ out: { ...out, src: s.text }, busy: false, loading: 0 }); later = setTimeout(() => remember(s.text, out), 1800); if (out.by.way !== 'same' && s.text.length <= 160 && settings.peek('translate.detail', true) && await modelFor()) look();
  } catch (e) { if (ctl !== mine || e.name === 'AbortError' || mine.signal.aborted) return; put({ busy: false, loading: 0, error: e, out: null }); }
}
/** 讀音、逐字對照、另一種說法 */
export async function look() {
  const s = now.peek(), out = s.out; if (!out?.text || out.part) return; put({ more: { busy: true } });
  try { const r = await explain({ text: s.text, result: out.text, from: out.from, to: out.to }); if (now.peek().out === out) put({ more: r }); } catch (e) { if (now.peek().out === out) put({ more: { error: e.message || '沒有拿到，再試一次。' } }); }
}
const PAST = 'translate.past';
export function remember(text, out) { if (!out?.text || out.by?.way === 'same' || text.length > 1500) return; settings.set(PAST, (l = []) => [{ text: text.trim(), result: out.text, from: out.from, to: out.to, at: new Date().toISOString() }, ...l.filter((x) => x.text !== text.trim() || x.to !== out.to)].slice(0, 40)); }
export const swap = () => { const s = now.peek(), from = sourceOf(s), to = targetOf(s, from); put({ text: s.out?.text && !s.out.part ? s.out.text : s.text, from: s.from === 'auto' && !s.out ? 'auto' : to, to: from || (to === 'en' ? 'zh-Hant' : 'en'), out: null, more: null, error: null }); };
/** 帶著文字打開翻譯頁。to 不給就自己判斷 */
export function openText({ text = '', from = 'auto', to = '', out = null } = {}) { stop(); put({ text, from, to: to || '', out, more: null, error: null, photo: null }); go('#/translate'); if (text && !out) run(); }
