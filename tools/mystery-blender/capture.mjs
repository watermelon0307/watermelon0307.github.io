// 迷霧劇場 3D：從程式化場景擷取版面（幾何、材質、貼圖、燈光）給 Blender 用
//   node tools/mystery-blender/capture.mjs [hall manor …]     → tools/mystery-blender/.cache/<場景>.json
// 需要 playwright（chromium）。會自己開一個本機靜態伺服器。擷取時固定 6 人、三個區域、高畫質（所有擺設都在）。
import { createRequire } from 'module';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import url from 'url';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }
const HERE = path.dirname(url.fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), OUT = path.join(HERE, '.cache');
const ALL = ['hall', 'hospital', 'manor', 'rabbit', 'train', 'neon', 'school', 'snow', 'river'];
const scenes = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
fs.mkdirSync(OUT, { recursive: true });
const PORT = 8800 + Math.floor(Math.random() * 100);
const srv = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
try {
  for (const sc of scenes) {
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    await page.addInitScript(() => { window.__mys3dCapture = []; try { localStorage.setItem('warmth.3d.quality', 'high'); } catch (e) { /* */ } window.__mys3dNoDetail = true; });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    // 區域名稱影響調查區域的樣式（例如公館的「靈堂」）：第三個區域用 extra 名稱
    const extra = sc === 'manor' ? '&areas=' + encodeURIComponent('餐廳,書房,酒窖,靈堂') : '';
    await page.goto(`http://127.0.0.1:${PORT}/os/mystery-3d-demo.html?scene=${sc}&n=6${extra}`);
    await page.waitForFunction(() => window.DEMO && window.DEMO.ready, null, { timeout: 60000 });
    await page.evaluate(() => window.DEMO.ready);
    const data = await page.evaluate(() => {
      const c = window.DEMO.ctl, d = c._debug || {}, sc = c.stage.scene, lights = [], halos = [];
      sc.updateMatrixWorld(true);
      sc.traverse((o) => {
        if (o.isLight && !o.isAmbientLight) { const p = o.getWorldPosition(new o.position.constructor()); lights.push({ type: o.type, color: '#' + o.color.getHexString(), ground: o.groundColor ? '#' + o.groundColor.getHexString() : null, intensity: o.intensity, distance: o.distance || 0, pos: [p.x, p.y, p.z] }); }
        if (o.userData && o.userData.halo) { const p = o.getWorldPosition(new o.position.constructor()); halos.push({ color: '#' + o.userData.halo.c.getHexString(), size: o.userData.halo.size * o.scale.x, opacity: o.material.opacity, pos: [p.x, p.y, p.z] }); }
      });
      const rooms = {}; if (d.ROOMS) Object.values(d.ROOMS).forEach((r) => { rooms['room' + r.area.i] = { id: r.area.id, name: r.area.name, i: r.area.i, dims: r.dims, ox: r.ox, main: r.main }; });
      return { scene: window.DEMO.state.scene, theme: c.theme || null, batches: window.__mys3dCapture, lights, halos, rooms, bg: sc.background && sc.background.isColor ? '#' + sc.background.getHexString() : null };
    });
    const f = path.join(OUT, sc + '.json');
    fs.writeFileSync(f, JSON.stringify(data));
    console.log(sc, (fs.statSync(f).size / 1e6).toFixed(1) + 'MB', data.batches.map((b) => b.name + ':' + Object.keys(b.keys).length).join(' '), errs.length ? 'ERR ' + errs.join(' | ') : '');
    await page.close();
  }
} finally { await browser.close(); srv.kill(); }
