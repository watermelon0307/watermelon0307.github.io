// 只讀檔案裡需要的那一小段。影片動輒好幾 GB，整個讀進記憶體手機會直接關掉分頁。
export const oops = (message, code = 'bad', more) => Object.assign(new Error(message), { code, ...more });
export const stopped = (signal) => {
  if (signal?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError', code: 'abort' });
};

export const u8of = async (blob) => new Uint8Array(await blob.arrayBuffer());
export const readAt = async (blob, at, size) => u8of(blob.slice(at, Math.min(blob.size, at + size)));

/** 往前讀的窗：同一小塊附近的零碎讀取只真的讀一次 */
export class Window {
  constructor(blob, size = 1 << 20) {
    this.blob = blob;
    this.size = size;
    this.at = 0;
    this.data = new Uint8Array(0);
  }
  async need(at, n) {
    if (at < this.at || at + n > this.at + this.data.length) {
      this.data = await readAt(this.blob, at, Math.max(n, this.size));
      this.at = at;
    }
    const from = at - this.at;
    return this.data.subarray(from, Math.min(this.data.length, from + n));
  }
}

/** 很多小段一次讀回來。靠得近的合成一次讀，幾千條字幕也很快 */
export async function readMany(blob, list, { near = 1 << 18, signal } = {}) {
  const out = new Array(list.length),
    order = list.map((r, i) => [r.at, r.size, i]).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < order.length;) {
    stopped(signal);
    let k = i,
      end = order[i][0] + order[i][1];
    while (k + 1 < order.length && order[k + 1][0] - end < near && order[k + 1][0] + order[k + 1][1] - order[i][0] < 8e6) {
      k++;
      end = Math.max(end, order[k][0] + order[k][1]);
    }
    const base = order[i][0],
      data = await readAt(blob, base, end - base);
    for (; i <= k; i++) out[order[i][2]] = data.subarray(order[i][0] - base, order[i][0] - base + order[i][1]);
  }
  return out;
}

export const text = (bytes) => new TextDecoder().decode(bytes);
export const ascii = (bytes, at, n) => String.fromCharCode(...bytes.subarray(at, at + n));
export const joinBytes = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const COMMON = /[的是不我一有了人在你他們這那們会说]/g,
  BROKEN = /[\ufffd\ue000-\uf8ff]/g;
/** 沒有寫編碼的舊文字：先當 UTF-8，不是的話看 Big5 和簡體哪一種讀起來像中文 */
export function oldText(bytes) {
  const as = (enc, fatal) => {
    try {
      return new TextDecoder(enc, { fatal }).decode(bytes);
    } catch {
      return null;
    }
  };
  const utf8 = as('utf-8', true);
  if (utf8 !== null) return utf8;
  const odd = (s) => (s.match(BROKEN) || []).length * 5 - (s.match(COMMON) || []).length,
    big = as('big5'),
    gb = as('gb18030'),
    best = odd(big) <= odd(gb) ? big : gb;
  return western(best) ? as('windows-1252') : best;
}
/** 「Bj?rk」這種一個怪字夾在英文字母中間的，本來是西文，不是中文 */
const western = (s) => {
  const runs = s.match(/[^\x00-\x7f]+/g) || [];
  return runs.every((x) => [...x].length === 1) && /[a-z][^\x00-\x7f]|[^\x00-\x7f][a-z]/i.test(s);
};
export const round3 = (n) => Math.round(n * 1000) / 1000;
