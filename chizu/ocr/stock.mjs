// 讀圖用的檔案（辨識核心與各種語言）：第一次用到才下載，存在這台裝置，之後離線也能用。畫面與背景工作都從這裡拿。
const AT = new URL('../vendor/tesseract/', import.meta.url),
  BOX = 'chizu-ocr',
  EDITION = '7';
const SIZE = {
  'core-simd-lstm.wasm': 2857601,
  'core-lstm.wasm': 2855361,
  'chi_tra.gz': 1656239,
  'chi_sim.gz': 1718768,
  'eng.gz': 2952873,
  'jpn.gz': 2030256,
  'kor.gz': 1572336,
};
export const LANGS = [
  ['chi_tra', '繁體中文'],
  ['chi_sim', '簡體中文'],
  ['eng', '英文'],
  ['jpn', '日文'],
  ['kor', '韓文'],
].map(([id, name]) => ({ id, name, bytes: SIZE[id + '.gz'] }));

// 舊一點的 iPhone、iPad（16.4 之前）沒有這組加速指令，要換另一份核心
const FAST = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]);
export const coreName = () => {
  try {
    return WebAssembly.validate(FAST) ? 'core-simd-lstm' : 'core-lstm';
  } catch {
    return 'core-lstm';
  }
};
export const canCompute = () => typeof WebAssembly === 'object' && typeof Worker === 'function';

const keyOf = (name) => `${new URL(name, AT).href}?v=${EDITION}`;
const box = async () => {
  try {
    return await caches.open(BOX);
  } catch {
    return null;
  }
}; // 無痕模式可能不給存
const oops = (message, code) => Object.assign(new Error(message), { code });
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

export async function have(name) {
  const c = await box();
  return !!(c && (await c.match(keyOf(name))));
}
/** 拿一個檔案（有存過就不下載）→ Uint8Array。onStep(0–1) */
export async function take(name, { onStep = () => {}, signal } = {}) {
  const key = keyOf(name),
    c = await box(),
    old = await c?.match(key).catch(() => null);
  if (old) {
    onStep(1);
    return new Uint8Array(await old.arrayBuffer());
  }
  let res;
  try {
    res = await fetch(key, { cache: 'no-store', signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw oops(
      `第一次讀圖要先下載辨識用的檔案（${mb(SIZE[name] || 3e6)}），現在連不上網路。連上網再試一次，之後離線也能用。`,
      'offline',
    );
  }
  if (!res.ok) throw oops(`辨識用的檔案下載失敗（${res.status}）。過一會兒再試一次。`, 'download');
  const bytes = await drain(res, SIZE[name], onStep);
  if (SIZE[name] && bytes.length < SIZE[name] * 0.9) throw oops('辨識用的檔案沒有下載完整，再試一次。', 'download');
  try {
    await c?.put(key, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }));
  } catch {
    /* 空間不夠就不存，這次照樣能用 */
  }
  onStep(1);
  return bytes;
}
async function drain(res, total, onStep) {
  if (!res.body?.getReader || !total) return new Uint8Array(await res.arrayBuffer());
  const r = res.body.getReader(),
    parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    onStep(Math.min(0.99, n / total));
  }
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
/** 某種語言的資料，解壓好的 */
export async function model(lang, opts) {
  const bytes = await take(lang + '.gz', opts);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes; // 有的伺服器會先幫忙解壓
  if (typeof DecompressionStream === 'function')
    return new Uint8Array(
      await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    );
  const umd = await import('../../vendor/fflate/fflate.umd.js');
  return (umd.default || globalThis.fflate).gunzipSync(bytes);
}
export async function forget(lang) {
  const c = await box();
  await c?.delete(keyOf(lang + '.gz'));
}
