// 物件 id：<kind>_<ulid>（依時間可排序）；區塊 id：b_ 加 8 碼
const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
let last = 0, tail = [];
export function ulid(now = Date.now()) {
  if (now <= last) { now = last; for (let i = 15; i >= 0; i--) { if (++tail[i] < 32) break; tail[i] = 0; } } else { last = now; tail = [...rnd(16)].map((b) => b & 31); }
  let t = '', n = now; for (let i = 0; i < 10; i++) { t = A[n % 32] + t; n = Math.floor(n / 32); }
  return t + tail.map((v) => A[v]).join('');
}
export const newId = (kind) => `${kind}_${ulid()}`;
export const blockId = () => 'b_' + [...rnd(8)].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
export const shortId = (n = 6) => [...rnd(n)].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');
export const kindOf = (id) => String(id || '').split('_')[0];
