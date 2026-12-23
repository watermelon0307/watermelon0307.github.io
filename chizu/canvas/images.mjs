// 圖片：依畫面上實際多大，挑夠用的縮圖來顯示；放大到需要時才換原圖。
// 一百張手機照片全部用原圖解開要好幾 GB 記憶體，手機瀏覽器會直接把分頁關掉。

const LEVELS = [160, 480, 1200, 2400];    // 長邊像素
const BIG_KEEP = 48;                      // 大張縮圖最多留幾張
const WORKERS = 2;                        // 同時解幾張原圖

export function safeImageUrl(v) {
  if (typeof v !== 'string' || !v) return null;
  if (/^(https?:|blob:)/i.test(v) || /^data:image\//i.test(v)) return v;
  return /^[a-z][a-z0-9+.-]*:/i.test(v) ? null : v;       // 其他協定（javascript: 之類）一律不收，相對路徑可以
}

// 讀圖片的原始尺寸（使用端放進圖片前可以先問）
export async function imageSize(source) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  try { const img = await loadImage(url); return { w: img.naturalWidth || 300, h: img.naturalHeight || 200 }; } finally { if (url !== source) URL.revokeObjectURL(url); }
}

export function loadImage(url, cors = false) {
  return new Promise((ok, no) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => ok(img);
    img.onerror = () => no(new Error('圖片讀不到'));
    img.src = url;
  });
}

const canvasBlob = (c, type, q) => new Promise((ok) => c.toBlob(ok, type, q));

// 縮小：先試瀏覽器內建的縮放解碼（不必把整張原圖攤開），不行再用 canvas 一半一半縮
async function shrink(entry, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  let bmp = null;
  if (entry.blob && globalThis.createImageBitmap) { try { bmp = await createImageBitmap(entry.blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); } catch { bmp = null; } }
  if (bmp && bmp.width === w) { ctx.drawImage(bmp, 0, 0); bmp.close?.(); return canvas; }
  bmp?.close?.();
  let src = await loadImage(entry.url), sw = src.naturalWidth, sh = src.naturalHeight;
  while (sw > w * 2) {
    const half = document.createElement('canvas');
    half.width = Math.max(1, sw >> 1); half.height = Math.max(1, sh >> 1);
    half.getContext('2d').drawImage(src, 0, 0, half.width, half.height);
    src = half; sw = half.width; sh = half.height;
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return canvas;
}

/** load(node) → Blob、網址或 Promise；沒給就用 node.data.src。onChange(鑰匙) 在有更好的圖可以換時呼叫 */
export function createImages({ load, onChange }) {
  const entries = new Map(), jobs = [];
  let running = 0, closed = false, tick = 0;

  const keyOf = (node) => (node.data.blobId ? 'b:' + node.data.blobId : node.data.src ? 's:' + node.data.src : null);

  function entryFor(node) {
    const key = keyOf(node);
    if (!key) return null;
    let e = entries.get(key);
    if (!e) { entries.set(key, (e = { key, state: 'loading', levels: new Map(), making: new Set(), used: 0 })); open(e, node); }
    e.used = ++tick;
    return e;
  }

  async function open(e, node) {
    try {
      let src = load ? await load(node) : null;
      if (src === null || src === undefined) src = node.data.src;
      if (src && typeof src === 'object' && 'url' in src) src = src.url;
      if (src instanceof Blob) e.blob = src;
      else {
        const url = safeImageUrl(src);
        if (!url) throw new Error('沒有圖片來源');
        // 抓得到內容才做得出縮圖；對方網站不准（CORS）就直接用原網址顯示
        try { const r = await fetch(url); if (r.ok) e.blob = await r.blob(); } catch { e.blob = null; }
        if (!e.blob) e.url = url;
      }
      if (e.blob) { e.url = URL.createObjectURL(e.blob); e.own = true; }
      const img = await loadImage(e.url), type = e.blob?.type || '';
      e.w = img.naturalWidth || 300; e.h = img.naturalHeight || 200;
      // 向量圖怎麼放大都清楚；動圖縮成縮圖就不會動了：都直接用原檔
      e.whole = !e.blob || /svg|gif/.test(type) || Math.max(e.w, e.h) <= LEVELS[0] * 1.25;
      e.alpha = !/jpe?g/.test(type);
      e.state = 'ready';
    } catch { e.state = 'error'; }
    if (closed) return dispose(e);
    onChange?.(e.key);
  }

  const levelFor = (e, need) => (e.whole ? 0 : LEVELS.find((l) => l >= need * 0.92 && l * 1.25 < Math.max(e.w, e.h)) || 0);   // 0＝原圖

  function make(e, level) {
    if (e.making.has(level) || e.levels.has(level)) return;
    e.making.add(level);
    const job = async () => {
      const k = level / Math.max(e.w, e.h), canvas = await shrink(e, Math.max(1, Math.round(e.w * k)), Math.max(1, Math.round(e.h * k)));
      let blob = await canvasBlob(canvas, 'image/webp', 0.86);
      // 不會輸出 webp 的瀏覽器會偷偷給 PNG，照片存成 PNG 會大十倍
      if (blob && blob.type !== 'image/webp' && !e.alpha) blob = await canvasBlob(canvas, 'image/jpeg', 0.86);
      if (!blob) throw new Error('縮圖失敗');
      const got = { url: URL.createObjectURL(blob), w: canvas.width, h: canvas.height, used: ++tick };
      if (level === LEVELS[0]) { got.img = await loadImage(got.url).catch(() => null); }
      if (closed) return URL.revokeObjectURL(got.url);
      e.levels.set(level, got);
      trimBig();
    };
    job.done = () => { e.making.delete(level); if (!closed) onChange?.(e.key); };
    jobs.push(job);
    pump();
  }
  async function pump() {
    if (running >= WORKERS || !jobs.length || closed) return;
    const job = jobs.shift();
    running++;
    try { await job(); } catch { /* 縮圖做不出來就繼續用原圖 */ }
    running--;
    job.done();
    pump();
  }
  function trimBig() {
    const big = [];
    for (const e of entries.values()) for (const [level, l] of e.levels) if (level >= 1200) big.push([l.used, e, level, l]);
    if (big.length <= BIG_KEEP) return;
    for (const [, e, level, l] of big.sort((a, b) => a[0] - b[0]).slice(0, big.length - BIG_KEEP)) { URL.revokeObjectURL(l.url); e.levels.delete(level); }
  }

  function dispose(e) { if (e.own) URL.revokeObjectURL(e.url); for (const l of e.levels.values()) URL.revokeObjectURL(l.url); }

  return {
    keyOf,
    /** 現在能用的最好的一張 → { state:'loading'|'ready'|'error', url, w, h（原圖尺寸）, level }。needPx＝畫面上長邊需要幾個實體像素 */
    use(node, needPx) {
      const e = entryFor(node);
      if (!e) return { state: 'error', why: '沒有圖片來源' };
      if (e.state !== 'ready') return { state: e.state };
      const want = levelFor(e, needPx), have = e.levels.get(want);
      if (!want) return { state: 'ready', url: e.url, w: e.w, h: e.h, level: 0 };
      if (have) { have.used = ++tick; return { state: 'ready', url: have.url, w: e.w, h: e.h, level: want }; }
      make(e, want);
      // 想要的還沒做好：先拿手邊最接近的頂著，不要整張空白
      const near = [...e.levels].sort((a, b) => b[0] - a[0])[0];
      return { state: near ? 'ready' : 'loading', url: near?.[1].url, w: e.w, h: e.h, level: near?.[0] ?? null, better: true };
    },
    // 遠看時畫在 canvas 上的小圖（沒有就先排隊做，回 null）
    thumb(node) {
      const e = entryFor(node);
      if (!e || e.state !== 'ready') return null;
      if (e.whole) { if (!e.thumb && !e.asking) { e.asking = true; loadImage(e.url).then((i) => { e.thumb = i; if (!closed) onChange?.(e.key); }, () => {}); } return e.thumb || null; }
      const l = e.levels.get(LEVELS[0]);
      if (!l) make(e, LEVELS[0]);
      return l?.img || null;
    },
    // 匯出用：夠清楚的圖；外部圖片會污染 canvas 的話回 null，讓匯出那邊畫替代的框
    async forExport(node, needPx) {
      const e = entryFor(node);
      if (!e) return null;
      for (let i = 0; e.state === 'loading' && i < 200; i++) await new Promise((r) => setTimeout(r, 50));
      if (e.state !== 'ready') return null;
      const url = levelFor(e, needPx) ? e.levels.get(levelFor(e, needPx))?.url || e.url : e.url;
      try { return { img: await loadImage(url, !e.own), blob: e.blob || null, w: e.w, h: e.h }; } catch { return null; }
    },
    sizeOf(node) { const e = entries.get(keyOf(node)); return e?.state === 'ready' ? { w: e.w, h: e.h } : null; },
    retry(node) { const e = entries.get(keyOf(node)); if (e?.state === 'error') { entries.delete(e.key); onChange?.(e.key); } },
    stats() { let thumbs = 0; for (const e of entries.values()) thumbs += e.levels.size; return { images: entries.size, thumbs, waiting: jobs.length + running }; },
    destroy() { closed = true; jobs.length = 0; for (const e of entries.values()) dispose(e); entries.clear(); }
  };
}
