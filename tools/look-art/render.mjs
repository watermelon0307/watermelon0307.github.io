/* 主題桌布的產生器：node tools/look-art/render.mjs [代號,代號] [--fast 縮小倍率] [--out 資料夾]
 * 十六套主題的桌布全部是這裡的程式算出來的（walls/<代號>.glsl；要畫花葉的另外有同名 .js），沒有用到任何照片或別人的圖。
 * 每套四張：day／night × p（直 900×1948）／w（橫 1600×1144），再加兩張小圖 pv（給主題卡片）。輸出 webp，單張壓到 75KB 以內（每套四張合計 300KB 以內）。 */
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url)), arg = process.argv.slice(2), opt = (k) => { const i = arg.indexOf(k); return i < 0 ? '' : arg.splice(i, 2)[1]; };
const fast = +opt('--fast') || 1, OUT = opt('--out') || join(HERE, '../../os/art/themes'), only = opt('--only');
const all = readdirSync(join(HERE, 'walls')).filter((f) => f.endsWith('.glsl')).map((f) => f.slice(0, -5)), ids = arg[0] ? arg[0].split(',') : all;
const pw = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE || '/opt/node-tools/node_modules/playwright/index.mjs').href);
const { chromium } = pw.chromium ? pw : pw.default;
mkdirSync(OUT, { recursive: true });
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await br.newPage();
page.on('console', (m) => console.log('  ', m.text())); page.on('pageerror', (e) => console.log('錯誤', e.message));
await page.setContent('<canvas id="g"></canvas>');
const lib = readFileSync(join(HERE, 'lib.glsl'), 'utf8');
for (const id of ids) {
  const src = readFileSync(join(HERE, 'walls', id + '.glsl'), 'utf8'), js = join(HERE, 'walls', id + '.js'), draw = existsSync(js) ? readFileSync(js, 'utf8') : '';
  const aa = +(/\/\/ aa (\d)/.exec(src) || [0, 2])[1], frag = lib + src + '\nvoid main(){ vec2 f=gl_FragCoord.xy+O+J; vec2 p=(f-.5*R)/R.y; outc=vec4(scene(p,.5*R.x/R.y,1./R.y),1.); }';
  for (const [t, n] of [['day', 0], ['night', 1]]) for (const [k, w, h] of [['p', 900, 1948], ['w', 1600, 1144]]) {
    if (only && only !== t + '-' + k) continue;
    const t0 = Date.now(), W = Math.round(w / fast), H = Math.round(h / fast);
    const r = await page.evaluate(async ({ frag, draw, n, W, H, aa, wide, pv }) => {
      const T = 160, g = document.getElementById('g'); g.width = T; g.height = T;
      const gl = window.__gl || (window.__gl = g.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false }));
      if (window.__f !== frag) {
        window.__f = frag; const mk = (ty, s) => { const x = gl.createShader(ty); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
        const P = gl.createProgram(); gl.attachShader(P, mk(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID%2*4-1,gl_VertexID/2*4-1); gl_Position=vec4(p,0,1); }')); gl.attachShader(P, mk(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P)); window.__p = P;
      }
      const P = window.__p, u = (x) => gl.getUniformLocation(P, x); gl.useProgram(P); gl.viewport(0, 0, T, T); gl.uniform2f(u('R'), W, H); gl.uniform1f(u('N'), n);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), buf = new Uint8Array(T * T * 4), im = new ImageData(T, T), sum = new Float32Array(T * T * 3);
      for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
        sum.fill(0);
        for (let j = 0; j < aa * aa; j++) {
          gl.uniform2f(u('O'), x, H - y - T); gl.uniform2f(u('J'), ((j % aa) + .5) / aa - .5, (Math.floor(j / aa) + .5) / aa - .5); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          for (let i = 0, q = 0; i < buf.length; i += 4, q += 3) { sum[q] += buf[i]; sum[q + 1] += buf[i + 1]; sum[q + 2] += buf[i + 2]; }
        }
        const m = aa * aa; for (let yy = 0; yy < T; yy++) for (let xx = 0; xx < T; xx++) { const q = ((T - 1 - yy) * T + xx) * 3, d = (yy * T + xx) * 4, nz = Math.random() - .5; im.data[d] = sum[q] / m + nz; im.data[d + 1] = sum[q + 1] / m + nz; im.data[d + 2] = sum[q + 2] / m + nz; im.data[d + 3] = 255; }
        c.putImageData(im, x, y);
      }
      if (draw) new Function('c', 'W', 'H', 'n', 'wide', draw)(c, W, H, n, wide);
      const bytes = async (cv, q) => { const b = await new Promise((ok) => cv.toBlob(ok, 'image/webp', q)); return b; }, url = async (b) => { const a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
      let q = .86, b = await bytes(cv, q); while (b.size > 75000 && q > .2) { q -= .04; b = await bytes(cv, q); }
      const o = { img: await url(b), q, size: b.size };
      if (pv) { const s = document.createElement('canvas'); s.width = 240; s.height = 300; const x = s.getContext('2d'); x.imageSmoothingQuality = 'high'; const hh = W * 300 / 240; x.drawImage(cv, 0, (H - hh) * .42, W, hh, 0, 0, 240, 300); let pq = .8, pb = await bytes(s, pq); while (pb.size > 7000 && pq > .3) { pq -= .06; pb = await bytes(s, pq); } o.pv = await url(pb); }
      return o;
    }, { frag, draw, n, W, H, aa: fast > 1 ? 1 : aa, wide: k === 'w', pv: k === 'p' });
    writeFileSync(join(OUT, `${id}-${t}-${k}.webp`), Buffer.from(r.img, 'base64')); if (r.pv) writeFileSync(join(OUT, `${id}-${t}-pv.webp`), Buffer.from(r.pv, 'base64'));
    console.log(id, t, k, (r.size / 1024).toFixed(0) + 'KB', 'q' + r.q.toFixed(2), Date.now() - t0 + 'ms');
  }
}
await br.close();
