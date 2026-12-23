// 連線出錯時給人看的說法：發生什麼事（message）、接下來怎麼做（steps）、可以直接複製的設定（copy）。
// code 是固定的代號，流程的錯誤診斷、畫面的狀態都用它判斷，不要拿訊息的字去比對：
//   url 網址不對　unreachable 連不到　cors 對方沒開放網頁連線　mixed 網頁不能連 http　auth 帳密或金鑰錯　expired 授權過期　forbidden 權限不夠
//   notfound 找不到　conflict 被別人改過　rate 太頻繁　quota 空間或大小超過　bad 內容不被接受　server 對方故障　timeout 逾時　offline 沒有網路
//   stopped 使用者停止　setup 還沒設定好　denied 你沒有允許　unsupported 這個瀏覽器做不到　format 回來的東西看不懂　missing 連線不見了　tool 對方的工具回報失敗
import { secrets } from '../core/secrets.mjs';

// 句子裡會放進服務的名稱，可能是中文也可能是英文：兩邊都是中文時，中間不留空格
export const snug = (s) => String(s ?? '').replace(/([\u3000-\u9fff\uff00-\uffef]) (?=[\u3000-\u9fff\uff00-\uffef])/g, '$1');

export class ConnectError extends Error {
  constructor(message, { code = 'server', status = 0, steps = [], retryAfter = null, detail = '', copy = null, found = null, open = '' } = {}) {
    super(snug(message));
    this.name = 'ConnectError';
    Object.assign(this, { code, status, steps: steps.map(snug), retryAfter, detail: secrets.redact(detail), copy, found, open });   // open：要去哪一頁設定才會好
  }
}
export const fail = (code, message, more = {}) => new ConnectError(message, { code, ...more });

// 再試一次有機會成功的；其他的再試也一樣，要人去處理
export const canRetry = (e) => ['rate', 'server', 'timeout', 'offline', 'unreachable'].includes(e?.code);

const wait = (s) => (s >= 90 ? `${Math.ceil(s / 60)} 分鐘` : `${Math.ceil(s)} 秒`);
// 各種狀態碼的白話。name 是服務的名字
const STATUS = {
  400: (n) => ['bad', `${n} 不接受這次送出的內容`, ['照下面的原始訊息檢查欄位', '欄位都對的話，可能是服務改版了']],
  401: (n) => ['auth', `${n} 說帳號密碼或金鑰不對`, ['重新複製一次，前後不要多出空白', '金鑰可能已經過期或被撤銷，重新產生一組再貼上']],
  402: (n) => ['quota', `${n} 要付費方案才能用這個功能`, ['到服務那邊確認你的方案']],
  403: (n) => ['forbidden', `登入成功，但 ${n} 不讓這組金鑰做這件事`, ['到服務那邊看這組金鑰勾了哪些權限', '補上權限後不用重新連接，再試一次就好']],
  404: (n) => ['notfound', `在 ${n} 找不到這個位置`, ['檢查名稱或路徑有沒有打錯', '也可能是東西已經刪掉，或這組金鑰看不到它']],
  405: (n) => ['url', `這個網址不是 ${n} 的介面`, ['網址可能少了一段，照設定步驟再對一次']],
  408: (n) => ['timeout', `${n} 太久沒有回應`, ['等一下再試']],
  409: (n) => ['conflict', `${n} 那邊的內容已經變了`, ['先重新讀取，再改一次']],
  413: (n) => ['quota', `檔案超過 ${n} 的大小限制`, ['換小一點的檔案，或到伺服器放寬上限']],
  415: (n) => ['bad', `${n} 不收這種格式`, []],
  423: (n) => ['conflict', `${n} 上的檔案正被別的程式鎖住`, ['關掉正在開這個檔案的程式，再試一次']],
  429: (n, w) => ['rate', w ? `${n} 說太頻繁了，${wait(w)}後才能再試` : `${n} 說太頻繁了`, ['等一下再試，或把執行間隔拉長']],
  500: (n, w, s) => ['server', `${n} 的伺服器現在有狀況（${s}）`, ['不是你的設定問題，過幾分鐘再試']],
  507: (n) => ['quota', `${n} 的空間滿了`, ['清出空間，或換一個存放位置']]
};
STATUS[410] = STATUS[404]; STATUS[412] = STATUS[409]; STATUS[422] = STATUS[400]; STATUS[501] = STATUS[405]; STATUS[504] = STATUS[524] = STATUS[408];

// 對方回了錯誤狀態碼 → ConnectError。hints 讓各服務換成更準的說法：{ 404: { message, steps, code } } 或函式
export function fromStatus(status, { name = '對方', detail = '', retryAfter = null, hints = {} } = {}) {
  const base = STATUS[status] || STATUS[status >= 500 ? 500 : 400];
  const [code, message, steps] = base(name, retryAfter, status);
  const own = typeof hints[status] === 'function' ? hints[status](detail) : hints[status];
  return new ConnectError(own?.message || message, { code: own?.code || code, steps: own?.steps || steps, status, retryAfter, detail, copy: own?.copy });
}

// 從錯誤回應裡挑出對方寫的那一句話；整頁 HTML 沒有參考價值，不要
export function detailOf(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  if (s[0] === '{' || s[0] === '[') {
    try {
      const j = JSON.parse(s), pick = (o) => (typeof o === 'string' ? o : o?.message || o?.error_description || o?.description || o?.error_summary || o?.detail || o?.msg || (o?.error && pick(o.error)) || (Array.isArray(o?.errors) && pick(o.errors[0])) || '');
      const extra = Array.isArray(j?.errors) && j.message ? j.errors.map((x) => (typeof x === 'string' ? x : x.message || [x.field, x.code].filter(Boolean).join(' '))).filter(Boolean).join('、') : '';
      return [pick(j), extra].filter(Boolean).join('：').slice(0, 300);
    } catch { return ''; }
  }
  const xml = /<(?:\w+:)?message[^>]*>([^<]+)</i.exec(s);
  if (xml) return xml[1].trim().slice(0, 300);
  return /<html|<!doctype/i.test(s) ? '' : s.slice(0, 200);
}
// Retry-After 可能是秒數，也可能是日期
export function retryAfterOf(headers, now = Date.now()) {
  const v = headers?.get?.('retry-after');
  if (!v) return null;
  const s = /^\d+(\.\d+)?$/.test(v) ? +v : (Date.parse(v) - now) / 1000;
  return Number.isFinite(s) ? Math.max(1, Math.ceil(s)) : null;
}
