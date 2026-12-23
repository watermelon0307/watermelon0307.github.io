// API 測試用的小算式：哪些標頭是機密、存紀錄前要拿掉什麼、怎麼變成 Flow 節點。
const TOUCHY = /^(authorization|cookie|proxy-authorization)$|api[-_]?key|token|secret|password/i, HIDDEN = '（沒有記下來）';
export const hostOf = (url) => { try { const u = new URL(String(url).replace(/\{\{[^}]*\}\}/g, 'x')); return /^https?:$/.test(u.protocol) ? u.host : ''; } catch { return ''; } };
/** 標頭裡直接寫了金鑰內容（不是 {{secret:名字}}） */
export const looksSecret = (h) => TOUCHY.test(h.name.trim()) && !h.value.includes('{{secret:') && h.value.replace(/^(bearer|token|basic)\s*/i, '').trim().length > 7;
/** 要存起來或匯出的版本：金鑰內容一律不帶 */
export function withoutSecrets(req) {
  const url = String(req.url).replace(/([?&](?:api[-_]?key|key|token|access_token|secret|password)=)(?!\{\{)[^&#]+/gi, (_, k) => k + encodeURIComponent(HIDDEN));
  return { ...req, url, headers: (req.headers || []).map((h) => (looksSecret(h) ? { ...h, value: (/^(bearer|token|basic)\s/i.exec(h.value)?.[0] || '') + HIDDEN } : h)) };
}
const js = (v) => JSON.stringify(v);
/** 變成一個自訂節點：網址與內容是可以改的欄位，標頭（含金鑰的名字）寫在裡面，只准連這一個網站 */
export function flowNodeOf(req, sample = '') {
  const host = hostOf(req.url), body = !/^(GET|HEAD)$/.test(req.method), headers = Object.fromEntries((req.headers || []).filter((h) => h.name.trim()).map((h) => [h.name.trim(), h.value]));
  const fields = [{ id: 'url', label: '網址', type: 'text', default: req.url, required: true, hint: `要是 ${host} 的網址`, options: [] }, ...(body ? [{ id: 'body', label: '內容', type: 'longtext', default: req.body || '', required: false, hint: '可以放前一步的結果', options: [] }] : [])];
  const code = ['// 從 API 測試存過來的。金鑰只寫名字，執行時才去「金鑰」裡拿。', `const reply = await api.fetch(input.url, { method: ${js(req.method)}, headers: ${js(headers)}${body ? ', body: input.body' : ''} });`, 'if (reply.status >= 400) throw new Error(`對方回 ${reply.status}：${String(reply.text).slice(0, 200)}`);', 'return { data: reply.data, status: reply.status };'].join('\n');
  return { title: `${req.method} ${host}`, desc: `呼叫 ${req.url.replace(/^https?:\/\//, '').split('?')[0]}`, icon: 'send', keywords: 'API HTTP', group: 'data', timeoutSeconds: 30, fields, outputs: [{ id: 'data', name: '回應', type: 'json', sample: String(sample || '').slice(0, 2000) }, { id: 'status', name: '狀態碼', type: 'number', sample: '200' }], code, perm: [`network.request:${host}`] };
}
