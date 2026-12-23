// 翻譯：先用這台裝置上的（瀏覽器 Translator，內容不出門），沒有才用雲端（要說話的人同意，由伺服器拿原文）。
//   await translate(文字, { to })                     → { text, from, by:'device' } · { same:true } · null（這台不會翻）
//   await cloud(stage, room, [訊息編號], to)          → Map(編號 → 譯文)；沒開通、沒同意、用完了是 null（已經跟使用者說過）
//   await translateMessage(stage, { room, id, text, by, to })  上面兩個接起來：裝置 → 問同意 → 雲端
import { askConsent, runAction } from './actions.mjs';

export const LANGS = [['zh-Hant', '繁體中文'], ['zh-Hans', '简体中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어']];
/** 使用者自己的語言 */
export function mine() {
  let l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch { /* 讀不到就用網頁的 */ } l ||= document.documentElement.lang || navigator.language || 'zh-Hant';
  return /^zh/i.test(l) ? (/hans|cn|sg/i.test(l) ? 'zh-Hans' : 'zh-Hant') : LANGS.some(([k]) => k === l.split('-')[0]) ? l.split('-')[0] : 'zh-Hant';
}
const code = (l) => (l === 'zh-Hans' ? 'zh' : l), base = (l) => String(l || '').split('-')[0];
/** 從字母看是哪種語言。看不出來回空字串；只用來決定「要不要翻」 */
export function guess(text) {
  const t = String(text || '').replace(/https?:\/\/\S+/g, ''), n = (re) => (t.match(re) || []).length;
  if (n(/[\u3041-\u30ff]/g)) return 'ja'; if (n(/[\uac00-\ud7a3]/g)) return 'ko'; const han = n(/[\u4e00-\u9fff]/g); if (han) return 'zh';
  if (n(/[\u0e00-\u0e7f]/g)) return 'th'; if (n(/[\u0400-\u04ff]/g)) return 'ru'; if (n(/[\u0600-\u06ff]/g)) return 'ar';
  return n(/[a-z\u00c0-\u024f]/gi) > 2 ? 'latin' : '';
}
/** 這句話要不要翻成 to */
export const needed = (text, to) => { const g = guess(text); return !!g && g !== base(to) && !(g === 'latin' && to === 'en'); };
/** 這台裝置能不能自己翻：'yes' | 'download'（第一次要下載語言包）| 'no' */
export async function device(from, to) {
  const T = self.Translator; if (!T) return 'no';
  try { const a = await soon(T.availability({ sourceLanguage: code(from), targetLanguage: code(to) }), 2500); return a === 'available' ? 'yes' : a === 'unavailable' ? 'no' : 'download'; } catch { return 'no'; }
}
// 瀏覽器的翻譯有時候會一直不回（語言包下載不到）：等一下就當作不能用，改走別的方式
const soon = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const made = new Map(); let mute = 0;
export async function translate(text, { to = mine(), download = true } = {}) {
  const T = self.Translator, D = self.LanguageDetector; if (!T || !D || Date.now() < mute) return null;
  try {
    const from = (await soon((made.get('d') || made.set('d', D.create()).get('d')).then((d) => d.detect(text)), 4000))[0]?.detectedLanguage; if (!from || from === 'und') return null;
    if (base(from) === base(to) && base(to) !== 'zh') return { same: true }; if (base(from) === 'zh' && base(to) === 'zh') return { same: true };
    const can = await device(from, to); if (can === 'no' || (can === 'download' && !download)) return null;
    const k = from + '>' + to; if (!made.has(k)) made.set(k, T.create({ sourceLanguage: from, targetLanguage: code(to) }));
    return { text: await soon(made.get(k).then((x) => x.translate(text)), 25000), from, by: 'device' };
  } catch { made.clear(); mute = Date.now() + 6e5; return null; }   // 十分鐘內不再試這台的
}
export async function cloud(stage, room, ids, to = mine()) {
  const r = await runAction(stage, 'translate', { scope: room, title: '翻譯', payload: { room, ids: ids.slice(0, 20), to } });
  return r && Array.isArray(r.data?.list) ? new Map(r.data.list.map((x) => [Number(x.id), x.text])) : null;
}
/** by＝說這句話的人。雲端只翻同意的人說的話；對方還沒同意時回 { wait:true }，由畫面決定怎麼說 */
export async function translateMessage(stage, { room, id, text, by = '', to = mine() }) {
  const r = await translate(text, { to }); if (r) return r;
  const s = await askConsent(stage, { room, feature: 'translate' }); if (!s) return null;
  if (by && !s.people.find((p) => p.id === by)?.on) return { wait: true };
  const t = (await cloud(stage, room, [id], to))?.get(Number(id)); return t ? { text: t, from: '', by: 'cloud' } : null;
}
