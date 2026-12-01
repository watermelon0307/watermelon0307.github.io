/* WARMTH 3D SPACE · 3D 縮圖：用主畫面的 renderer 把單一物件離屏畫成小圖（收藏與混搭面板用）。
   共用同一個 GL context，所以可以直接用舞台的環境貼圖；畫完就把 render target 還回去，不影響主畫面。 */
export function createThumbs({ T, stage }) {
  const SZ = 200, cache = new Map(); let rt = null, scene = null, cam = null, cv = null, busy = Promise.resolve();
  function init() {
    rt = new T.WebGLRenderTarget(SZ, SZ, { colorSpace: T.SRGBColorSpace, samples: 4 });
    scene = new T.Scene(); scene.environmentIntensity = 0.9;
    scene.add(new T.HemisphereLight('#ffffff', '#7a6a88', 1.1));
    const k = new T.DirectionalLight('#fff3df', 2.4); k.position.set(2.5, 4, 3); scene.add(k);
    const r = new T.DirectionalLight('#a8c0ff', 1.1); r.position.set(-3, 2, -2.5); scene.add(r);
    cam = new T.PerspectiveCamera(28, 1, 0.05, 80); cv = document.createElement('canvas'); cv.width = cv.height = SZ;
  }
  function shoot(obj) {
    if (!rt) init();
    const rd = stage.renderer; scene.environment = stage.scene.environment; obj.updateMatrixWorld(true); scene.add(obj);
    const b = new T.Box3().setFromObject(obj), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3());
    const rad = Math.max(s.length() * 0.5, 0.05), dist = rad / Math.sin(cam.fov * Math.PI / 360) * 1.05;
    const dir = new T.Vector3(0.62, 0.5, 0.78).normalize(); cam.position.copy(c).addScaledVector(dir, dist); cam.near = dist / 50; cam.far = dist * 6; cam.updateProjectionMatrix(); cam.lookAt(c);
    const pRT = rd.getRenderTarget(), pSh = rd.shadowMap.enabled, pCol = new T.Color(), pA = rd.getClearAlpha(); rd.getClearColor(pCol);
    rd.shadowMap.enabled = false; rd.setClearColor(0x000000, 0); rd.setRenderTarget(rt); rd.clear(); rd.render(scene, cam);
    const buf = new Uint8Array(SZ * SZ * 4); rd.readRenderTargetPixels(rt, 0, 0, SZ, SZ, buf);
    rd.setRenderTarget(pRT); rd.shadowMap.enabled = pSh; rd.setClearColor(pCol, pA); scene.remove(obj);
    const g = cv.getContext('2d'), im = g.createImageData(SZ, SZ);
    for (let y = 0; y < SZ; y++) im.data.set(buf.subarray((SZ - 1 - y) * SZ * 4, (SZ - y) * SZ * 4), y * SZ * 4);
    g.putImageData(im, 0, 0); return cv.toDataURL('image/png');
  }
  /** key：快取鍵；make：() => Promise<Object3D>。回傳 dataURL（失敗回 null）。 */
  function get(key, make) {
    if (cache.has(key)) return cache.get(key);
    const p = busy.then(async () => { try { const o = await make(); const u = shoot(o); return u; } catch (e) { console.warn('[space] thumb', key, e); return null; } });
    busy = p.then(() => new Promise((r) => setTimeout(r, 16))); cache.set(key, p); return p;
  }
  return { get };
}
