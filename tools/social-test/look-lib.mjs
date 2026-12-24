// 裝扮的測試共用：現畫幾張圖（不用真人照片）、傳進個人媒體、打開裝扮和工坊、檔案選取。
import { randomUUID } from 'node:crypto';
import { launch, sleep } from './kit.mjs';
/** { a, b 頭像, cat 純色底的貓, mug 杯子, shore 直的風景, ring 透明的頭像框, stk 已經去背的小貼紙 }，全部是 data URL */
export async function pictures() {
  const b = await launch(), p = await b.newPage({ viewport: { width: 200, height: 200 } });
  const out = await p.evaluate(() => {
    const mk = (w, h, f, type = 'image/jpeg') => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL(type, .86); };
    const face = (sky, ground, coat, hair) => mk(400, 400, (g, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, sky); d.addColorStop(1, ground); g.fillStyle = d; g.fillRect(0, 0, w, h); g.fillStyle = coat; g.beginPath(); g.ellipse(200, 420, 150, 150, 0, 0, 7); g.fill(); g.fillStyle = '#e8bfa0'; g.fillRect(178, 220, 44, 70); g.beginPath(); g.ellipse(200, 180, 62, 76, 0, 0, 7); g.fill(); g.fillStyle = hair; g.beginPath(); g.moveTo(132, 200); g.bezierCurveTo(110, 70, 290, 60, 272, 200); g.bezierCurveTo(262, 140, 220, 130, 180, 142); g.bezierCurveTo(160, 150, 144, 170, 132, 200); g.fill(); });
    const cat = (g) => {
      const c = '#d08a4a', w = '#fbf1e2'; g.fillStyle = c; g.beginPath(); g.ellipse(450, 640, 210, 190, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(450, 390, 180, 150, 0, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(450 + s * 60, 280); g.lineTo(450 + s * 172, 170); g.lineTo(450 + s * 170, 350); g.fill(); }
      g.lineWidth = 46; g.lineCap = 'round'; g.strokeStyle = c; g.beginPath(); g.moveTo(640, 720); g.bezierCurveTo(800, 700, 780, 540, 720, 500); g.stroke(); g.fillStyle = w; g.beginPath(); g.ellipse(450, 690, 110, 130, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(450, 440, 80, 58, 0, 0, 7); g.fill();
      g.fillStyle = '#2a211c'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(450 + s * 72, 372, 15, 22, 0, 0, 7); g.fill(); } g.fillStyle = '#b5615a'; g.beginPath(); g.moveTo(434, 414); g.lineTo(466, 414); g.lineTo(450, 432); g.fill();
    };
    return {
      a: face('#9fc0d8', '#e6d3bd', '#33506b', '#3b2a22'), b: face('#d8c7e0', '#f0dcd2', '#8c5a62', '#1f2430'),
      cat: mk(900, 900, (g) => { g.fillStyle = '#dfe8ee'; g.fillRect(0, 0, 900, 900); cat(g); }),
      stk: mk(300, 300, (g) => { g.scale(1 / 3, 1 / 3); cat(g); }, 'image/png'),
      mug: mk(900, 900, (g) => { g.fillStyle = '#e9ede7'; g.fillRect(0, 0, 900, 900); g.fillStyle = '#4c6f86'; g.beginPath(); g.roundRect(270, 300, 320, 380, 40); g.fill(); g.lineWidth = 46; g.strokeStyle = '#4c6f86'; g.beginPath(); g.arc(600, 470, 92, -1.4, 1.4); g.stroke(); g.fillStyle = '#6d3f26'; g.beginPath(); g.ellipse(430, 312, 146, 34, 0, 0, 7); g.fill(); }),
      shore: mk(1500, 2000, (g, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); [[0, '#6f8fb4'], [.34, '#e9b98f'], [.46, '#f2dcc0'], [.47, '#7d95a6'], [1, '#2f4452']].forEach(([t, c]) => d.addColorStop(t, c)); g.fillStyle = d; g.fillRect(0, 0, w, h); g.fillStyle = '#fff1d6'; g.beginPath(); g.arc(1040, 760, 74, 0, 7); g.fill(); g.globalAlpha = .35; for (let i = 0; i < 90; i++) { const y = 960 + i * 11; g.fillRect(1040 - 40 - i * 2 + Math.sin(i * 9) * 90, y, 80 + i * 3, 4); } g.globalAlpha = 1; g.fillStyle = '#22313b'; g.beginPath(); g.moveTo(0, 1980); g.lineTo(0, 1500); g.bezierCurveTo(300, 1420, 420, 1640, 700, 1700); g.lineTo(980, 2000); g.fill(); }),
      ring: mk(240, 240, (g) => { g.strokeStyle = '#4e7a62'; g.lineWidth = 12; g.beginPath(); g.arc(120, 120, 96, 0, 7); g.stroke(); g.fillStyle = '#c9dbd2'; for (let i = 0; i < 18; i++) { const t = i / 18 * Math.PI * 2; g.save(); g.translate(120 + Math.cos(t) * 100, 120 + Math.sin(t) * 100); g.rotate(t); g.beginPath(); g.ellipse(0, 0, 7, 15, 0, 0, 7); g.fill(); g.restore(); } }, 'image/png')
    };
  });
  await p.close(); return out;
}
/** 給檔案選取用的 */
export const buffer = (u, name = 'p.jpg') => ({ name, mimeType: u.slice(5, u.indexOf(';')), buffer: Buffer.from(u.slice(u.indexOf(',') + 1), 'base64') });
/** 按下去會跳出檔案選取的那個按鈕 → 選這幾張 */
export async function choose(x, button, ...files) { const [box] = await Promise.all([x.p.waitForEvent('filechooser'), button.click()]); await box.setFiles(files); }
/** 傳一張圖進個人媒體，回傳編號 */
export async function put(x, data, info = {}) { const id = randomUUID(); await x.rpc('media_put', { p_id: id, p_data: data, p_info: info }); return id; }
/** 重新打開一頁（像第一次進來）：await visit(a, 'outfit=bubble', '.lo-tabs') → 那一頁 */
export async function visit(x, hash, sel, part = 'Profile.html') {
  const at = async () => { for (let i = 0; i < 90; i++) { const f = x.frame(part); if (f) return f; await sleep(100); } throw new Error('沒有打開 ' + part); };
  await x.nav('Settings.html'); await x.nav(part + '#' + hash); let f = await at(); await f.evaluate(() => { location.reload(); }).catch(() => {}); await sleep(350); f = await at(); await f.waitForSelector(sel, { timeout: 15000 }); await sleep(450); return f;
}
/** 最上面那一頁裡的東西 */
export const top = (f, sel) => f.locator('.so-view').last().locator(sel);
export const ok = (t) => console.log('✓ ' + t);
