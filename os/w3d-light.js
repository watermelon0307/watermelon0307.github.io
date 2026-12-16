// 固定場景用的六面、六層 RGBA16F。由 tools/perf-test/w3d-light.mjs 從原始場景產生。
// 網路、格式或解壓失敗時回傳空值，讓呼叫端仍可即時建立環境貼圖。
const roomLevels = [256, 128, 64, 32, 16, 8];
export async function loadLight(url) {
  if (typeof DecompressionStream !== 'function') return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return;
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    if (buffer.byteLength !== roomLevels.reduce((n, size) => n + size * size * 6 * 8, 0)) return;
    const pixels = new Uint16Array(buffer);
    // 同色頻道逐像素還原差值，保持原來的半精度位元。
    for (let i = 4; i < pixels.length; i++) pixels[i] += pixels[i - 4];
    return pixels;
  } catch { /* 弱網、離線或格式不支援時用原來的即時光照 */ }
  finally { clearTimeout(timer); }
}
export function lightTexture(T, pixels) {
  let offset = 0;
  // three.js 的 CompressedCubeTexture 佈局包含第 0 層，讓 PMREM 取到正確的最高 LOD。
  // 打包版未匯出這個類別。用相同的六面描述，GPU 直接接收已解壓的 RGBA16F。
  const faces = Array.from({ length: 6 }, () => ({ width: roomLevels[0], height: roomLevels[0], mipmaps: [] }));
  for (const size of roomLevels) for (const face of faces) {
    const start = offset;
    offset += size * size * 4;
    face.mipmaps.push({ width: size, height: size, data: pixels.subarray(start, offset) });
  }
  const tex = new T.CubeTexture(faces);
  tex.isCompressedTexture = true;
  tex.isCompressedCubeTexture = true;
  tex.format = T.RGBAFormat;
  tex.userData.w3dBaked = true;
  tex.type = T.HalfFloatType;
  tex.colorSpace = T.LinearSRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.isPMREMTexture = true;
  tex.isRenderTargetTexture = true; // 資料讀自 render target，保留它的 X 軸方向。
  tex.needsUpdate = true;
  return tex;
}

// 調香室缺少環境光檔時，軟體繪圖即時計算 PMREM 會卡住輸入數秒。
// 用可轉移的 ArrayBuffer 帶回相同六層資料，失敗就交回原本的繪製流程。
export function perfumeFallback() {
  if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || typeof Float16Array !== 'function') return;
  return new Promise(resolve => {
    let worker, timer;
    function finish(data) {
      clearTimeout(timer);
      worker?.terminate();
      resolve(data);
    }
    try {
      worker = new Worker(import.meta.url, { type: 'module', name: 'PerfumeLight' });
      worker.onmessage = ({data}) => finish(data || undefined);
      worker.onmessageerror = () => finish();
      worker.onerror = e => { e.preventDefault(); finish(); };
      timer = setTimeout(() => finish(), 20000);
    } catch { finish(); }
  });
}

async function renderPerfume() {
  const T = await import('../vendor/three/three.min.js');
  const renderer = new T.WebGLRenderer({canvas:new OffscreenCanvas(1, 1)});
  const pm = new T.PMREMGenerator(renderer), room = new T.RoomEnvironment();
  const gl = renderer.getContext();
  let rt;
  try {
    rt = pm.fromScene(room, 0.04);
    const pixels = new Float16Array(roomLevels.reduce((n, size) => n + size * size * 24, 0));
    let offset = 0;
    for (const [level, size] of roomLevels.entries()) {
      if (rt.texture.mipmaps[level]?.width !== size) return;
      const values = new Float32Array(size * size * 4);
      for (let face = 0; face < 6; face++) {
        renderer.setRenderTarget(rt, face, level);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, values);
        if (gl.getError() !== gl.NO_ERROR || !values.every(Number.isFinite) || !values.some(x => x > 0)) return;
        pixels.set(values, offset);
        offset += values.length;
      }
    }
    return new Uint16Array(pixels.buffer);
  } finally {
    rt?.dispose();
    room.dispose();
    pm.dispose();
    renderer.dispose();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
if (typeof DedicatedWorkerGlobalScope !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  renderPerfume().then(pixels => self.postMessage(pixels, pixels ? [pixels.buffer] : []),
    () => self.postMessage(null));
}
