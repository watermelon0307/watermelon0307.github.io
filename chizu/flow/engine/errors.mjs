// 各處丟出來的錯誤（節點、連線、模型、工具、沙盒、瀏覽器）收成同一種樣子。重試、診斷、畫面都只看 code，不去比對訊息的字。
import { secrets } from '../../core/secrets.mjs';
import { Denied } from '../../core/registry.mjs';

/** 引擎自己的錯誤。code 見 KINDS。 */
export class FlowError extends Error {
  constructor(message, code = 'input', more = {}) { super(message); this.name = 'FlowError'; this.code = code; Object.assign(this, more); }
}
export const stopError = (text = '已經停止') => new FlowError(text, 'stopped');

// 代號 → 診斷頁的大類
export const KINDS = {
  offline: 'network', unreachable: 'network', cors: 'network', mixed: 'network', dns: 'network', timeout: 'network',
  auth: 'auth', expired: 'auth', login: 'auth', forbidden: 'auth',
  notfound: 'notfound', model: 'notfound', rate: 'rate', server: 'server',
  format: 'format', bad: 'format', empty: 'format', conflict: 'format',
  setup: 'setup', missing: 'setup', none: 'setup', permission: 'setup', ruled: 'setup', denied: 'setup', input: 'setup', expr: 'setup', invalid: 'setup', url: 'setup', unsupported: 'setup', refusal: 'setup', localonly: 'setup',
  budget: 'cost', quota: 'cost', emergency: 'stopped', ended: 'stopped', unknown: 'unknown', code: 'code', storage: 'storage', limit: 'limit', stopped: 'stopped', tool: 'other', internal: 'other'
};
export const kindOf = (code) => KINDS[code] || 'other';

// 各模組自己的說法換成共同的代號
const SAME = { net: 'unreachable', network: 'unreachable', abort: 'stopped', AbortError: 'stopped', TimeoutError: 'timeout', notFound: 'notfound', not_found: 'notfound', offlineOnly: 'localonly', noAI: 'none', ai: 'none', syntax: 'code', runtime: 'code', sandbox: 'code' };
const BY_STATUS = { 400: 'bad', 401: 'auth', 402: 'quota', 403: 'forbidden', 404: 'notfound', 405: 'url', 408: 'timeout', 409: 'conflict', 410: 'notfound', 412: 'conflict', 413: 'quota', 415: 'bad', 422: 'bad', 429: 'rate', 504: 'timeout', 507: 'quota', 524: 'timeout' };
const codeOfStatus = (s) => BY_STATUS[s] || (s >= 500 ? 'server' : s >= 400 ? 'bad' : null);
const offline = () => globalThis.navigator?.onLine === false;

const FETCH_FAILED = /failed to fetch|networkerror|load failed|network request failed|err_(?:internet|name_not|connection)/i, NOT_JSON = /in JSON|JSON\.parse|not valid JSON|JSON Parse error|Unexpected (?:token|end of)/i;
function codeOf(e, status) {
  if (e instanceof Denied) return 'denied';
  if (typeof e.code === 'string' && e.code) { const c = SAME[e.code] || e.code; if (KINDS[c]) return c; }
  if (SAME[e.name]) return SAME[e.name];
  if (status) return codeOfStatus(status);
  if (e.name === 'QuotaExceededError') return 'storage';
  const text = String(e.message || e);
  if (FETCH_FAILED.test(text)) return offline() ? 'offline' : 'unreachable';
  if (e instanceof SyntaxError && NOT_JSON.test(text)) return 'format';
  return e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError ? 'internal' : typeof e.code === 'string' && e.code ? 'tool' : 'input';
}
// 瀏覽器自己的英文訊息換成白話；別人寫好的中文訊息原樣保留
const PLAIN = {
  offline: '現在沒有網路，連不出去。', unreachable: '連不到對方。可能是網址不對、對方沒有開，或不允許網頁直接連線。', timeout: '等太久沒有回應，先停下來了。', format: '收到的內容不是看得懂的 JSON。', storage: '這台裝置給芝芝的空間滿了，存不進去。', stopped: '已經停止。'
};
const chinese = (s) => /[\u4e00-\u9fff]/.test(s);

/** 任何錯誤 → { message, code, status, … }，可以直接存進執行紀錄。 */
export function readError(e) {
  if (e?.isRead) return e;
  e = e instanceof Error || (e && typeof e === 'object') ? e : new Error(String(e ?? '出了一點問題'));
  const status = Number(e.status) || (typeof e.code === 'number' && e.code >= 400 ? e.code : 0) || 0;
  let code = codeOf(e, status); if (code === 'unreachable' && offline()) code = 'offline';
  const own = String(e.message || '').trim(), message = own && chinese(own) ? own : PLAIN[code] || (code === 'internal' ? `這一步執行時出了錯（${own.slice(0, 160)}）` : own || '這一步沒有成功。');
  const out = { isRead: true, message: secrets.redact(message), code }; if (status) out.status = status;
  const wait = Number(e.retryAfter ?? e.retry); if (wait > 0) out.retryAfter = wait;
  for (const k of ['field', 'ref', 'expr', 'line', 'column', 'perms', 'connection', 'service', 'host', 'next', 'copy']) if (e[k] !== undefined && e[k] !== null) out[k] = e[k];
  if (Array.isArray(e.steps) && e.steps.length) out.steps = e.steps.map(String).slice(0, 5);
  const detail = typeof e.detail === 'string' ? e.detail : message !== own ? own : ''; if (detail) out.detail = secrets.redact(detail).slice(0, 600);
  return out;
}
/** 錯誤要存進紀錄時的樣子（拿掉內部記號） */
export const errorRecord = ({ isRead, ...e }) => e;

// 再試一次有機會成功的。設定錯、權限不夠、找不到這些，重試也一樣，只會浪費時間和費用
const AGAIN = new Set(['rate', 'server', 'timeout', 'unreachable', 'empty']);
export const canRetry = (err) => AGAIN.has(err.code);
/** 對外的動作失敗時，能不能確定「沒有送出去」。不能確定的不可以自動重做。 */
const UNSURE = new Set(['timeout', 'unreachable', 'server', 'internal']);
export const isUnsure = (err) => UNSURE.has(err.code);
/** 第 n 次重試前等多久（秒）：每次加倍，最多 5 分鐘；對方有說要等多久就照做。 */
export function backoff(err, n, first = 5) { const own = Math.min(300, Math.max(0, first) * 2 ** (n - 1)); return err.retryAfter ? Math.min(3600, Math.max(own, err.retryAfter)) : own; }
