// 遮蔽：把金鑰、密碼、簽章從要留下來或給人看的內容裡蓋掉。純函式，全站的紀錄、匯出、錯誤訊息都用這一份。
//   ?api_key=…、&token=…、https://帳號:密碼@…、Authorization: …、"password":"…"、看起來就是金鑰的長字串
// 蓋得太多也會出事（接著跑的流程拿不回原本的內容），所以普通的參數（page、q、id）、流程與檔案的編號、文件連結都要留著；
// {{secret:名稱}} 只是名字，不是內容，也留著。
export const DOT = '••••';

// ---------- 從名字看 ----------
const plainName = (k) => String(k).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const SECRET = /(?:^|_)(?:(?:api|app|access|secret|private|subscription|license|auth|client|encryption)_?key|(?:access|refresh|id|auth|bearer|session|api|bot|csrf|xsrf|security)_?token|(?:client|app|api|consumer|webhook)_?secret|token|secret|passw(?:or)?d|pwd|passphrase|passcode|authorization|cookie|signature|sig|jwt|amz_credential)$/;
const VAGUE = /^(?:key|auth|sign|pass|session|sid|credentials?)$/, VAGUE_END = /_(?:key|auth|sign|pass|session|credentials?)$/;
// 這些參數放長長的編號很正常（文件、影片清單、下一頁），不能只因為長得像就蓋掉
const EVERYDAY = /(?:^|_)(?:ids?|cursor|hash|etag|sha|rev|commit)$|^(?:q|query|s|search|page|offset|list|v|url|u|uri|link|href|next|path|file|doc|name|title|text|content|body|message|prompt|fields?|select|filter|sort|order|type|ref|gid|sheet|folder|parent|category|tags?|state|utm_\w+)$/;

// ---------- 從內容看 ----------
const UUID = /^[0-9a-f]{8}(?:-?[0-9a-f]{4}){3}-?[0-9a-f]{12}$/i, OURS = /^[a-z]+_[0-9A-HJKMNP-TV-Z]{26}/, KNOWN = /^(?:sk|pk|rk|gh[opsur]|github_pat|xox[abeprs]|AIza|ya29|glpat|ntn|hf|npm|shpat|dop_v1|AKIA|ASIA|eyJ|SG)[-_.A-Za-z0-9]{12,}/;
/** 看起來像不像金鑰：夠長、英數混在一起、中間沒有切成一個一個的字。編號（UUID、筆記與檔案的編號）不算 */
export function looksLikeKey(v) {
  const s = String(v ?? '').trim(); if (KNOWN.test(s) || /^\d{8,10}:[\w-]{30,}$/.test(s)) return true;
  if (s.length < 20 || !/^[A-Za-z0-9_\-.~+/%]+={0,2}$/.test(s) || !/\d/.test(s) || !/[A-Za-z]/.test(s) || UUID.test(s) || OURS.test(s)) return false;
  return Math.max(...s.split(/[-_.~+/%]/).map((x) => x.length)) >= 16;
}
const isRef = (v) => v.includes('{{') || v.includes(DOT);                             // 變數或金鑰的名字；已經蓋過的
function hidden(name, value, inUrl) {
  const k = plainName(name); if (SECRET.test(k)) return true;
  if (VAGUE.test(k)) return inUrl || looksLikeKey(value); if (VAGUE_END.test(k)) return looksLikeKey(value);
  return inUrl && !EVERYDAY.test(k) && looksLikeKey(value);
}

// ---------- 一段文字 ----------
const PARAM = /(^|[?&#;\s"'(,])([A-Za-z0-9_.\-[\]%]{1,60})=([^&#\s"'<>\\),;]{1,8192})/g;
const RULES = [
  [/:\/\//, /(\w+:\/\/[^/\s:@]{0,200}):([^/\s@]{1,400})@/g, (all, who, pass) => (isRef(pass) ? all : `${who}:${DOT}@`)],
  [/=/, PARAM, (all, lead, name, value) => (!isRef(value) && hidden(name, value, /[?&#]/.test(lead)) ? `${lead}${name}=${DOT}` : all)],
  // 寫在網址路徑裡的：Telegram 機器人、Slack 與 Discord 的收訊網址、/key/…
  [/\/bot\d/, /\/bot\d{5,}:[\w-]{10,}/g, () => `/bot${DOT}`],
  [/hooks\.slack|webhooks\//, /(hooks\.slack\.com\/(?:services|workflows|triggers)\/|\/api\/webhooks\/\d+\/)[^\s"'?#]{8,}/g, (all, head) => head + DOT],
  [/\/(?:key|token|secret)\//i, /(\/(?:key|token|secret)\/)([^\s"'/?#]{16,})/gi, (all, head, value) => (isRef(value) ? all : head + DOT)],
  // 標頭與 JSON 的文字
  [/:/, /((?:^|[\s"'{,])["']?(?:x-)?(?:authorization|api[-_]?key|auth[-_]?token|access[-_]?token|refresh[-_]?token|client[-_]?secret|secret|password|passwd|cookie|set-cookie)["']?\s*:\s*)("(?:[^"\\]|\\.)*"|'[^']*'|[^\s"',;}][^\r\n"',;}]*)/gi, (all, head, value, at, whole) => { const q = /^["']/.test(value) ? value[0] : '', v = q ? value.slice(1, -1) : value; return !v || isRef(v) || whole.slice(Math.max(0, at - 2), at + head.length).includes('{{') || (!q && /[\u3400-\u9fff]/.test(v)) ? all : `${head}${q}${/^(?:Bearer|Basic|Token)\s/i.exec(v)?.[0] || ''}${DOT}${q}`; }],
  [/bearer|basic/i, /(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{12,}/gi, (all, kind) => `${kind} ${DOT}`],
  // 認得出是哪一家的金鑰（前面留著，看得出是哪一種）
  [/\d/, /\b(sk|pk|rk|gh[opsur]|github_pat|xox[abeprs]|AIza|ya29|glpat|ntn|secret|hf|npm|shpat|dop_v1|AKIA|ASIA|SG)([-_.A-Za-z0-9]{12,})/g, (all, head, rest) => (/\d/.test(rest) || /^[-_]/.test(rest) ? head + DOT : all)],
  [/eyJ/, /\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/g, () => `eyJ${DOT}`],
  [/\d:/, /\b\d{8,10}:[A-Za-z0-9_-]{30,}/g, () => DOT],
  // 「API key provided: …」「金鑰 … 無效」：前面說了是金鑰，後面又長得像
  [/key|token|secret|password|金鑰|密碼|權杖/i, /((?:key|token|secret|password|金鑰|密碼|權杖)[^\n\w]{0,3}[^\n]{0,20}?[\s:：=「"'(])([A-Za-z0-9][A-Za-z0-9_\-.~+/]{19,}={0,2})/gi, (all, head, value) => (looksLikeKey(value) ? head + DOT : all)]
];
/** known：這次開機用過的機密，不管長怎樣都蓋掉 */
export function hideText(text, known = []) {
  let s = text; for (const x of known) if (x.length > 5) s = s.split(x).join(DOT); if (s.length < 6) return s;
  for (const [has, find, put] of RULES) if (has.test(s)) s = s.replace(find, put); return s;
}

// ---------- 一整包資料 ----------
const HOLDS = /passw|passphrase|passcode|token|secret|api[-_]?key|authorization|cookie/i, NAME = ['name', 'key', 'k'], VALUE = ['value', 'v'];
const byName = (k, x) => typeof x === 'string' && !isRef(x) && x !== '' && (HOLDS.test(k) || hidden(k, x, false) || /(?:^|_)pass$/.test(plainName(k)));
export function hide(v, known = []) {
  if (v == null || typeof v === 'number' || typeof v === 'boolean') return v; if (typeof v === 'string') return hideText(v, known); if (Array.isArray(v)) return v.map((x) => hide(x, known));
  // 一格名稱、一格內容的（標頭、網址參數、流程變數）：看名稱決定內容要不要蓋
  const label = NAME.map((k) => v[k]).find((x) => typeof x === 'string'), pair = label && VALUE.find((k) => typeof v[k] === 'string');
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, byName(k, x) || (k === pair && !isRef(x) && x !== '' && hidden(label, x, VAGUE.test(plainName(label)) && looksLikeKey(x))) ? DOT : hide(x, known)]));
}
