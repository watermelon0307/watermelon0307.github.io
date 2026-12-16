// 本機用 Chromium SwiftShader 由暖光場景重建光照資料，需支援 Float16Array。
// node tools/perf-test/w3d-light.mjs --write 重新產生資料檔，省略 --write 只做比對。
import { localBrowser } from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';

// --persona 改為調香室的 RoomEnvironment。
const perfume = process.argv.includes('--persona');
const asset = perfume ? 'w3d-perfume.bin' : 'w3d-warm-room.bin';
const file = new URL('../../os/' + asset, import.meta.url);
const { browser, page, base, srv } = await localBrowser({ width: 480, height: 256 },
  ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']);
try {
  const chunks = [];
  await page.route(base + '/bake', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(base + '/bake');
  await page.exposeFunction('addFace', data => { chunks.push(Buffer.from(data, 'base64')); });
  await page.exposeFunction('checkSource', sizes => {
    assert.deepEqual(sizes, [256, 128, 64, 32, 16, 8]);
    const raw = Buffer.concat(chunks);
    // 同色頻道差分，再做無損壓縮。原資料保留 16 位浮點數的所有位元。
    for (let i = raw.length - 2; i >= 8; i -= 2) {
      raw.writeUInt16LE((raw.readUInt16LE(i) - raw.readUInt16LE(i - 8)) & 65535, i);
    }
    if (process.argv.includes('--write')) writeFileSync(file, gzipSync(raw, { level: 9 }));
    const packed = readFileSync(file);
    assert.ok(raw.equals(gunzipSync(packed)), '光照資料與本機產生的貼圖不同');
    console.log('lighting', sizes, raw.length, packed.length);
  });
  const result = await page.evaluate(async ({ perfume, asset }) => {
    const { default: W } = await import('/os/w3d.js'), T = W.T;
    const r = new T.WebGLRenderer({ preserveDrawingBuffer: true });
    r.setSize(480, 256);
    r.toneMapping = T.ACESFilmicToneMapping;
    const gl = r.getContext();
    const { loadLight, lightTexture } = await import('/os/w3d-light.js');
    function original() {
      if (!perfume) return W.env('warm-room', r, { size: 128 });
      const pm = new T.PMREMGenerator(r), room = new T.RoomEnvironment();
      try {
        const rt = pm.fromScene(room, .04);
        rt.texture.userData.rt = rt;
        return rt.texture;
      } finally { pm.dispose(); room.dispose(); }
    }
    const live = original();
    if (live.type !== T.HalfFloatType || !live.isPMREMTexture) throw Error('Unexpected environment format');
    const sizes = live.mipmaps.map(m => m.width);
    for (const [level, n] of sizes.entries()) {
      for (let face = 0; face < 6; face++) {
        r.setRenderTarget(live.userData.rt, face, level);
        const values = new Float32Array(n * n * 4);
        gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, values);
        if (gl.getError() !== gl.NO_ERROR || !values.every(Number.isFinite) || !values.some(x => x > 0)) {
          throw Error('Readback failed');
        }
        const data = new Uint8Array(new Float16Array(values).buffer);
        let binary = '';
        for (let i = 0; i < data.length; i += 16384) binary += String.fromCharCode(...data.subarray(i, i + 16384));
        await window.addFace(btoa(binary));
      }
    }
    r.setRenderTarget(null);
    await window.checkSource(sizes);

    // 比對六種粗糙度下的實際像素，也能抓出反射方向、LOD 或色彩空間不同。
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 480 / 256, .05, 100);
    cam.position.z = 9;
    for (let i = 0; i < 6; i++) {
      const orb = new T.Mesh(new T.SphereGeometry(.93, 36, 18),
        new T.MeshStandardMaterial({ metalness: 1, roughness: i / 5 }));
      orb.position.set((i - 2.5) * 1.96, 0, 0);
      scene.add(orb);
    }
    function draw(tex) {
      const pixels = new Uint8Array(480 * 256 * 4);
      scene.environment = tex;
      r.render(scene, cam);
      gl.readPixels(0, 0, 480, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== gl.NO_ERROR) throw Error('GL error');
      return pixels;
    }
    const expected = draw(live);
    if (perfume) live.userData.rt.dispose();
    else W.env.release(r);
    let baked;
    if (perfume) baked = lightTexture(T, await loadLight('/os/' + asset));
    else {
      await W.env.prepareRoom();
      baked = W.env('warm-room', r, { size: 128 });
    }
    r.initTexture(baked);
    const actual = draw(baked);
    const report = { baked: !!baked.userData.w3dBaked, channels: actual.length,
      lit: expected.filter((p, i) => i % 4 !== 3 && p > 20).length,
      changed: actual.filter((v, i) => v !== expected[i]).length };
    if (perfume) {
      baked.dispose();
      const { perfumeFallback } = await import('/os/w3d-light.js');
      const fallback = lightTexture(T, await perfumeFallback());
      const rendered = draw(fallback);
      report.fallbackChanged = rendered.filter((v, i) => v !== expected[i]).length;
      fallback.dispose();
    }
    else W.env.release(r);
    W.assets.dispose();
    r.dispose();
    return report;
  }, { perfume, asset });
  console.log(result);
  if (perfume) assert.equal(result.fallbackChanged, 0);
  assert.ok(result.baked && result.lit > 5000 && result.changed === 0);

  // 檔案損壞時仍走原先即時計算的路徑。
  await page.route('**/' + asset, route => route.fulfill({ body: 'bad gzip' }));
  assert.ok(await page.evaluate(async ({ perfume, asset }) => {
    if (perfume) {
      const { loadLight } = await import('/os/w3d-light.js');
      return !await loadLight('/os/' + asset);
    }
    const { default: W } = await import('/os/w3d.js');
    const r = new W.T.WebGLRenderer();
    await W.env.prepareRoom();
    const live = W.env('warm-room', r, { size: 128 });
    W.env.release(r);
    r.dispose();
    return !live.userData.w3dBaked && !!live.userData.rt;
  }, { perfume, asset }));
  console.log('✓', asset, '拒絕損壞的光照資料');
} finally {
  await browser.close();
  srv.close();
}
