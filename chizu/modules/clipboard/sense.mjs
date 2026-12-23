// 認出剪下來的是什麼：連結、信箱、顏色、程式碼、地址、電話、數字；還有像不像密碼。純函式，猜不準就當一般文字。
export const TYPES = [
  { id: 'text', name: '文字', icon: 'align-left', tone: 'cocoa' }, { id: 'link', name: '連結', icon: 'link', tone: 'sea' }, { id: 'image', name: '圖片', icon: 'image', tone: 'matcha' }, { id: 'color', name: '顏色', icon: 'palette', tone: 'strawberry' },
  { id: 'code', name: '程式碼', icon: 'code', tone: 'taro' }, { id: 'email', name: '信箱', icon: 'at-sign', tone: 'sea' }, { id: 'phone', name: '電話', icon: 'phone', tone: 'matcha' }, { id: 'address', name: '地址', icon: 'map-pin', tone: 'caramel' }, { id: 'number', name: '數字', icon: 'hash', tone: 'caramel' }
];
const BY = new Map(TYPES.map((t) => [t.id, t]));
export const typeInfo = (id) => BY.get(id) || BY.get('text');

const LINK = /^(?:https?:\/\/|www\.)[^\s<>"「」]+$/i, EMAIL = /^(?:mailto:)?[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-z]{2,}$/i;
const COLOR = /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(?:rgb|hsl)a?\(\s*[\d.]+(?:deg|%)?(?:\s*[,\s/]\s*[\d.]+%?){2,3}\s*\)|(?:oklch|oklab|lab|lch|hwb)\([^()\n]{5,60}\))$/i;
const PHONE = /^(?:\+?886[-\s]?|0)(?:9\d{2}|\d{1,2})[-\s]?\d{3,4}[-\s]?\d{3,4}(?:\s*(?:#|分機|轉)\s*\d{1,5})?$|^\(0\d{1,2}\)\s?\d{3,4}[-\s]?\d{4}(?:\s*(?:#|分機|轉)\s*\d{1,5})?$|^\+\d{1,3}[-\s]?\(?\d{1,4}\)?(?:[-\s]?\d{2,4}){2,4}$/;
const NUMBER = /^(?:NT\$|US\$|HK\$|[$¥€£])?\s*[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:%|元|塊|萬|億|kg|km|cm|mm|m|g|°C?)?$/i;
const ADDRESS = /(?:[縣市].{1,8}[區鄉鎮市].{0,14}|^.{0,10})(?:路|街|大道|巷|村|里).{0,12}\d+(?:之\d+)?\s*號|^\d{3,6}\s?[^\n]{1,6}[縣市][^\n]*(?:路|街|段|巷|號)|^\d+[A-Z]?\s+[A-Z][\w.]*(?:\s+[\w.]+){0,4}\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Lane|Ln|Drive|Dr|Way)\b/i;
// 程式碼要有兩種以上的跡象才算，免得一句帶分號的話被當成程式
const CODE = [/[;{]\s*$/m, /^\s*(?:const|let|var|function|class|import|export|return|if|for|while|def|print|from|public|private|static|void|fn|func|package|use|SELECT|INSERT|UPDATE|CREATE|DELETE)\b/m, /=>|===|!==|&&|\|\||::|->|\+=/, /<\/?[a-z][\w-]*(?:\s[^<>]*)?>/, /^\s*(?:#include|#!\/|@\w+\(|\/\/|\/\*|--\s)/m, /[\w$.]+\([^()\n]*\)\s*[;{:]?$/m, /^(?: {2,}|\t)\S/m, /^\s*[.#]?[\w-]+\s*\{[^}]*:[^}]*\}/m, /^\s*(?:\$ |npm |git |curl |pip |cd |sudo )/m];
const isJSON = (t) => { if (!/^[[{]/.test(t) || !/[\]}]$/.test(t)) return false; try { return typeof JSON.parse(t) === 'object'; } catch { return false; } };
const PAIR = /<([a-z][\w-]*)(?:\s[^<>]*)?>[\s\S]*<\/\1>/i;   // 有開有關的標籤一定是網頁原始碼
const isCode = (t) => isJSON(t) || PAIR.test(t) || (t.length > 6 && CODE.reduce((n, re) => n + re.test(t), 0) >= 2);

export function sense(text) {
  const t = String(text || '').trim(); if (!t) return 'text'; const one = !/\n/.test(t);
  if (one) { if (LINK.test(t)) return 'link'; if (EMAIL.test(t)) return 'email'; if (COLOR.test(t)) return 'color'; if (PHONE.test(t)) return 'phone'; if (NUMBER.test(t)) return 'number'; }
  if (t.length < 120 && ADDRESS.test(t)) return 'address'; return isCode(t) ? 'code' : 'text';
}
/** 連結拆成 [網域, 後面] 給畫面用 */
export function linkParts(t) { const s = t.trim(); try { const u = new URL(/^www\./i.test(s) ? 'https://' + s : s); return [u.hostname.replace(/^www\./, ''), decodeURI(u.pathname + u.search).replace(/^\/$/, '')]; } catch { return [s, '']; } }
export const linkOf = (t) => { const s = t.trim(); return /^www\./i.test(s) ? 'https://' + s : s; };

// ── 像密碼的不留 ──
const TOKEN = /^(?:gh[pousr]_|github_pat_|glpat-|xox[abeprs]-|sk[-_]|pk[-_]|rk[-_]|AKIA|ASIA|AIza|ya29\.|EAA|shpat_|npm_|hf_|SG\.)[\w.-]{12,}$/, JWT = /^eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*$/, KEYFILE = /-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const SAID = /(?:密碼|驗證碼|通關密語|認證碼|安全碼|password|passcode|passwd|\bpwd\b|\botp\b|verification code|security code)[^\n\S]*(?:是|為|為：|is)?\s*[:：=]?\s*[A-Za-z\d][^\s，。]{3,}/i;
const luhn = (d) => { let n = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } n += x; } return n % 10 === 0; };
const AREA = 'ABCDEFGHJKLMNPQRSTUVXYWZIO'; const twID = (t) => { if (!/^[A-Z][1289]\d{8}$/i.test(t)) return false; const a = AREA.indexOf(t[0].toUpperCase()) + 10, d = [...t.slice(1)].map(Number); return (Math.floor(a / 10) + (a % 10) * 9 + d.slice(0, 8).reduce((n, x, i) => n + x * (8 - i), 0) + d[8]) % 10 === 0; };
/** 回傳為什麼像秘密（給人看的），不像就回空字串 */
export function secretLike(text) {
  const t = String(text || '').trim(); if (!t || t.length > 4000) return ''; if (KEYFILE.test(t)) return '金鑰'; if (t.length < 160 && SAID.test(t)) return '密碼或驗證碼'; if (/\s/.test(t) && !/^[\d\s-]+$/.test(t)) return '';
  if (TOKEN.test(t) || JWT.test(t)) return '金鑰'; const digits = t.replace(/[\s-]/g, ''); if (/^[3-6]\d{12,18}$/.test(digits) && luhn(digits)) return '信用卡號'; if (twID(t)) return '身分證字號';
  if (t.length < 8 || t.length > 128 || /[^\x21-\x7e]/.test(t) || sense(t) !== 'text' || /^(?:[\w-]+[./\\])+[\w-]+$|^[/~.]|^\w+:\/\//.test(t)) return '';
  if (/^[\da-f]+$/i.test(t)) return t.length >= 24 && t.length !== 40 ? '金鑰' : ''; if (/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(t)) return '';
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\w\s]/].filter((re) => re.test(t)).length, runs = (t.match(/\d+/g) || []).length;
  return (kinds >= 3 && /[!@#$%^&*?+=~|]/.test(t) && !/[()[\]{};]/.test(t)) || (kinds >= 3 && t.length >= 10 && runs >= 3) || (t.length >= 24 && kinds >= 2 && runs >= 4) ? '密碼' : '';
}
