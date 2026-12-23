// 會翻的語言，以及「這段是哪國話」。只看文字本身，不連網；中文會分繁簡。
import { isHansOnly, isTradOnly } from '../../text/hans.mjs';

const row = (id, name, own, speech, kw = '') => ({ id, name, own, speech, kw });
export const LANGS = [
  row('zh-Hant', '繁體中文', '繁體中文', 'zh-TW', '中文 繁中 台灣 正體 chinese traditional'), row('en', '英文', 'English', 'en-US', '英語 美語 english'), row('ja', '日文', '日本語', 'ja-JP', '日語 日本 japanese'), row('ko', '韓文', '한국어', 'ko-KR', '韓語 韓國 korean'),
  row('zh-Hans', '簡體中文', '简体中文', 'zh-CN', '簡中 大陸 chinese simplified'), row('fr', '法文', 'Français', 'fr-FR', '法語 french'), row('de', '德文', 'Deutsch', 'de-DE', '德語 german'), row('es', '西班牙文', 'Español', 'es-ES', '西語 西文 spanish'), row('it', '義大利文', 'Italiano', 'it-IT', '義語 義文 italian'), row('pt', '葡萄牙文', 'Português', 'pt-BR', '葡語 葡文 portuguese 巴西'),
  row('vi', '越南文', 'Tiếng Việt', 'vi-VN', '越語 越文 vietnamese'), row('th', '泰文', 'ไทย', 'th-TH', '泰語 thai'), row('id', '印尼文', 'Bahasa Indonesia', 'id-ID', '印尼語 indonesian'), row('ms', '馬來文', 'Bahasa Melayu', 'ms-MY', '馬來語 malay'), row('tl', '菲律賓文', 'Filipino', 'fil-PH', '他加祿 tagalog filipino'),
  row('ru', '俄文', 'Русский', 'ru-RU', '俄語 russian'), row('uk', '烏克蘭文', 'Українська', 'uk-UA', '烏克蘭語 ukrainian'), row('ar', '阿拉伯文', 'العربية', 'ar-SA', '阿拉伯語 arabic'), row('hi', '印地文', 'हिन्दी', 'hi-IN', '印地語 hindi'), row('tr', '土耳其文', 'Türkçe', 'tr-TR', '土耳其語 turkish'), row('nl', '荷蘭文', 'Nederlands', 'nl-NL', '荷蘭語 dutch'), row('pl', '波蘭文', 'Polski', 'pl-PL', '波蘭語 polish')
];
const byId = new Map(LANGS.map((l) => [l.id, l]));
export const langOf = (id) => byId.get(id) || null;
export const nameOfLang = (id) => byId.get(id)?.name || '';
export const isChinese = (id) => id === 'zh-Hant' || id === 'zh-Hans';
export const isRTL = (id) => id === 'ar';
/** 「日文」「英語」「简体」「japanese」→ 代號 */
export function readLang(text) {
  const s = String(text || '').trim().toLowerCase(); if (!s) return null; if (/^(中文|國語|华语|華語|chinese)$/.test(s)) return 'zh-Hant'; if (/^(簡體|简体|簡中|简中)/.test(s)) return 'zh-Hans'; if (/^(繁體|繁体|正體|繁中)/.test(s)) return 'zh-Hant';
  return LANGS.find((l) => l.id.toLowerCase() === s || l.name === s || l.own.toLowerCase() === s || l.kw.split(' ').includes(s))?.id || null;
}

// 拉丁字母的語言長得很像：看最常出現的小字，加上那個語言才有的字母
const WORDS = {
  en: 'the and is are of to in that it you for with this have not was be on my your what how i a we they from please thanks hello good do does can will would', fr: 'le la les des est et un une je vous nous pas que qui dans pour avec ce cette sur aux du il elle bonjour merci très mais être suis', de: 'der die das und ist nicht ich sie wir ein eine mit für auf zu den dem von im wie danke guten auch sind haben es bitte', es: 'el la los las de que y en un una es no por con para se lo como está muchas gracias hola pero más buenos qué dónde',
  it: 'il lo la gli di che e è un una non per con sono ciao grazie come questo della ma molto buongiorno dove', pt: 'o os as de que e do da em um uma não para com é obrigado você está mas muito bom dia onde', vi: 'tôi bạn là của không và một có cho được này người xin chào cảm ơn ở đâu', id: 'yang dan di ini itu dengan untuk tidak saya anda ada dari ke pada adalah terima kasih apa selamat', tl: 'ang ng sa na ay mga ako ikaw hindi kumusta salamat ito po', nl: 'de het een en van ik je niet dat is met voor zijn op te dank goed hoe', tr: 've bir bu için ile değil çok ben sen merhaba teşekkür ne nasıl', pl: 'i w nie na się jest to z że do jak dziękuję dzień dobry co'
};
const SETS = Object.entries(WORDS).map(([id, w]) => [id, new Set(w.split(' '))]);
const LETTERS = [['vi', /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g, 1.2], ['es', /[ñ¿¡]/g, 3], ['de', /ß/g, 3], ['pt', /[ãõ]/g, 2], ['pl', /[ąęłńśźż]/g, 2], ['tr', /[ğışİ]/g, 2], ['fr', /[çœêèùûîïë]/g, .8], ['de', /[äöü]/g, .8], ['it', /[àèìòù]/g, .4], ['es', /[áéíóú]/g, .3], ['pt', /[áéíóúâêô]/g, .2]];
function latin(text) {
  const s = text.toLowerCase(), words = s.match(/[\p{L}\p{M}']+/gu) || [], score = {}; for (const [id, set] of SETS) score[id] = words.reduce((n, w) => n + (set.has(w) ? (w.length > 1 ? 1 : .5) : 0), 0);
  for (const [id, re, weight] of LETTERS) score[id] += (s.match(re)?.length || 0) * weight;
  const rank = Object.entries(score).sort((a, b) => b[1] - a[1]), [best, second] = rank; if (!best[1]) return { id: 'en', sure: /^[\x00-\x7f]*$/.test(s) ? .55 : .2 };
  return { id: best[0], sure: Math.min(.98, .5 + (best[1] - second[1]) / Math.max(4, words.length) * 1.4 + Math.min(.2, best[1] / 20)) };
}
/** 猜是哪一種語言。sure 是 0～1，低於 .5 代表沒把握；完全沒有字母就回 null */
export function detect(text) {
  const s = String(text || '').replace(/https?:\/\/\S+|\S+@\S+|`[^`]*`|\{\{[^}]*\}\}/g, ' ').slice(0, 4000), n = (re) => s.match(re)?.length || 0, han = n(/\p{Script=Han}/gu), kana = n(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu), hangul = n(/\p{Script=Hangul}/gu), lat = n(/\p{Script=Latin}/gu);
  const other = [['th', n(/\p{Script=Thai}/gu)], ['ar', n(/\p{Script=Arabic}/gu)], ['hi', n(/\p{Script=Devanagari}/gu)], ['ru', n(/\p{Script=Cyrillic}/gu)]].sort((a, b) => b[1] - a[1])[0], east = han + kana + hangul, words = lat / 4.5;
  if (!(east + lat + other[1])) return null;
  if (other[1] > east && other[1] > words) return other[0] === 'ru' && /[іїєґ]|(^|\s)(дякую|як|що|це|справи|будь)(?=[\s,.!?]|$)/i.test(s) ? { id: 'uk', sure: .9 } : { id: other[0], sure: .97 };
  if (east < words * .5) return latin(s); if (hangul > han + kana && hangul > 0) return { id: 'ko', sure: .97 }; if (kana > 0 && kana * 6 > han) return { id: 'ja', sure: kana > 2 ? .97 : .8 };
  let hans = 0, trad = 0; for (const c of s) { if (isHansOnly(c)) hans++; else if (isTradOnly(c)) trad++; } return { id: hans > trad ? 'zh-Hans' : 'zh-Hant', sure: hans || trad ? .95 : .7 };
}

// ── 讀音：韓文與假名照規則就能拼出來，不用問模型 ──
const LEAD = 'g kk n d tt r m b pp s ss  j jj ch k t p h'.split(' '), VOWEL = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' '), TAIL = ' k k k n n n t l k m l l l p l m p p t t ng t t k t p t'.split(' ');
LEAD[11] = '';
export function romajaOf(text) {
  const list = [...String(text)].map((c) => { const k = c.codePointAt(0) - 0xac00; return k >= 0 && k < 11172 ? { l: Math.floor(k / 588), v: Math.floor((k % 588) / 28), t: k % 28 } : c; }), LINK = { 1: 'g', 2: 'kk', 4: 'n', 7: 'd', 8: 'r', 16: 'm', 17: 'b', 19: 's', 20: 'ss', 22: 'j', 23: 'ch', 24: 'k', 25: 't', 26: 'p', 27: '' };
  let out = '', joined = false; list.forEach((x, i) => { if (typeof x === 'string') { out += x; joined = false; return; } const next = list[i + 1], carry = next && typeof next === 'object' && next.l === 11 && LINK[x.t] !== undefined, nasal = next && typeof next === 'object' && (next.l === 2 || next.l === 6); out += (joined ? '' : LEAD[x.l]) + VOWEL[x.v] + (carry ? LINK[x.t] : nasal && TAIL[x.t] === 'k' ? 'ng' : nasal && TAIL[x.t] === 'p' ? 'm' : nasal && TAIL[x.t] === 't' ? 'n' : TAIL[x.t]); joined = !!carry; }); return out;
}
const KANA = 'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn がga ぎgi ぐgu げge ごgo ざza じji ずzu ぜze ぞzo だda ぢji づzu でde どdo ばba びbi ぶbu べbe ぼbo ぱpa ぴpi ぷpu ぺpe ぽpo ゔvu ぁa ぃi ぅu ぇe ぉo'.split(' ').reduce((m, x) => m.set(x[0], x.slice(1)), new Map()), SMALL = { ゃ: 'ya', ゅ: 'yu', ょ: 'yo' };
export function romajiOf(text) {
  const s = String(text).replace(/[ァ-ヴ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)); if (/\p{Script=Han}/u.test(s)) return ''; let out = '', double = false;
  for (let i = 0; i < s.length; i++) { const c = s[i], next = s[i + 1]; if (c === 'っ') { double = true; continue; } if (c === 'ー') { out += out.at(-1) || ''; continue; } let r = KANA.get(c); if (r === undefined) { out += c; double = false; continue; } if (SMALL[next]) { r = /^(shi|chi|ji)$/.test(r) ? r.slice(0, -1) + SMALL[next].slice(1) : r.slice(0, -1) + SMALL[next]; i++; } out += (double ? (r.startsWith('ch') ? 't' : r[0]) : '') + r; double = false; }
  return out;
}
/** 不靠模型就拼得出來的讀音；沒有就回空字串 */
export const readingOf = (text, id) => (id === 'ko' && /\p{Script=Hangul}/u.test(text) ? romajaOf(text) : id === 'ja' ? romajiOf(text) : '');
