// getContext() 可能排在其他畫面的著色器編譯後面。只在背景開臨時畫布，
// 讓主畫面在等待顯示卡時仍然可以操作。真正繪製場景的畫布由 stage 持有。
const KEY = 'warmth.3d.gpu';

function inspect(canvas) {
  let gl;
  try {
    gl = canvas.getContext('webgl2');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
    const soft = /swiftshader|llvmpipe|software|softpipe|basic render/i.test(renderer);
    return { ok: true, renderer, soft, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0 };
  } catch { return null; }
  finally { try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} }
}

// 主頁與 Worker 共用同一份偵測邏輯。某些瀏覽器只有一般 canvas 支援 WebGL2。
if (typeof window === 'undefined' && typeof self !== 'undefined') {
  self.postMessage(typeof OffscreenCanvas === 'function' ? inspect(new OffscreenCanvas(1, 1)) : null);
}

function backgroundProbe() {
  if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  return new Promise(resolve => {
    let worker, timer;
    function finish(result) {
      clearTimeout(timer);
      worker?.terminate();
      resolve(result);
    }
    try {
      worker = new Worker(import.meta.url, { type: 'module', name: 'WarmthGPU' });
      worker.onmessage = e => finish(e.data);
      worker.onmessageerror = () => finish(null);
      worker.onerror = e => { e.preventDefault(); finish(null); };
      timer = setTimeout(() => finish(null), 15000);
    } catch { finish(null); }
  });
}

export async function detectGPU() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved?.ok === true && typeof saved.renderer === 'string') {
      return { ok: true, renderer: saved.renderer, soft: !!saved.soft, maxTex: +saved.maxTex || 0 };
    }
  } catch {}
  const gpu = await backgroundProbe() || inspect(document.createElement('canvas'));
  if (!gpu) return { ok: false, renderer: '', soft: false, maxTex: 0 };
  try { sessionStorage.setItem(KEY, JSON.stringify(gpu)); } catch {}
  return gpu;
}
