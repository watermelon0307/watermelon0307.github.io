// 傳話遊戲・塗鴉小圖庫（os/dp-doodle.js）的對照表：每個部件畫一格（neat 畫風、標上中文名），再畫一些組合題目（crayon、messy），存成 PNG。
// 跑法：PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/drawparty-test/doodle-sheet.mjs [--out 資料夾] [--only id,id] [--prompts 題目,題目]
import { fileURLToPath } from 'node:url';
import { resolve, sep, join } from 'node:path';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const outDir = arg('--out', join(tmpdir(), 'dp-doodle-sheet'));
const only = (arg('--only', '') || '').split(',').filter(Boolean);
const custom = (arg('--prompts', '') || '').split(/[,，]/).map(s => s.trim()).filter(Boolean);
await mkdir(outDir, { recursive: true });

// 組合題目（關係、場景、表情、數量、顏色）
const PROMPTS = [
  '戴帽子的貓', '狗和貓在沙發上', '下雨天撐傘的女孩', '生氣的熊', '月亮下的狼', '吃蛋糕', '開車的狗', '騎腳踏車的熊',
  '夢到蛋糕的小狗', '三隻小豬', '盒子裡的貓', '樹上的貓', '夜晚的貓頭鷹', '在海邊游泳的鴨子', '草地上睡覺的兔子', '唱歌的小鳥',
  '貓追老鼠', '愛上公主的青蛙', '太空裡的火箭', '下雪天的雪人', '拿著氣球的大象', '紅色的蘋果和香蕉', '跑步的人', '會飛的豬'
];
// 第二張：只有關係詞、拿著／戴著、好幾個放一起、節慶與運動
const PROMPTS2 = [
  '擁抱', '貓和狗是好朋友', '機器人和恐龍打架', '小貓釣魚', '放風箏', '彈鋼琴', '戴口罩的醫生', '戴圍巾的雪人',
  '一籃水果', '放天燈', '打電動', '盒子裡的貓和狗', '星空下的貓', '老鼠偷起司', '拉小提琴的熊', '戴耳機的貓',
  '溜滑板的狗', '跳傘', '下棋', '好辣', '萬聖節的南瓜', '生日蛋糕', '打籃球', '神秘的咒語'
];
const STYLES = ['crayon', 'messy'];
const HARNESS = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><style>html,body{margin:0;background:#FBF6EC}</style></head><body>
<script src="/os/brush-engine.js"></script><script src="/os/dp-canvas.js"></script><script src="/os/dp-shapes.js"></script><script src="/os/dp-doodle.js"></script></body></html>`;

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
await ctx.route('**/*', async route => {
  const u = new URL(route.request().url());
  if (u.hostname !== 'dp.test') return route.abort();
  if (u.pathname === '/h.html') return route.fulfill({ body: HARNESS, contentType: 'text/html; charset=utf-8' });
  const path = resolve(root, '.' + decodeURIComponent(u.pathname));
  if (!path.startsWith(resolve(root) + sep)) return route.abort();
  try { await readFile(path); return await route.fulfill({ path }); } catch { return route.fulfill({ status: 404, body: '' }); }
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.error('pageerror:', e.message); });
await page.goto('http://dp.test/h.html');
await page.waitForFunction(() => window.DPCanvas && window.WarmthBrush && window.DPShapes && window.DPDoodle);

/** 在頁面裡把一批格子畫成一張大圖，回傳 PNG 的 dataURL */
async function sheet(cells, cols, cw, chh) {
  return page.evaluate(({ cells, cols, cw, chh }) => {
    const lab = 22, rows = Math.ceil(cells.length / cols), cv = document.createElement('canvas');
    cv.width = cols * cw; cv.height = rows * (chh + lab);
    const g = cv.getContext('2d');
    g.fillStyle = '#E9E1D2'; g.fillRect(0, 0, cv.width, cv.height);
    cells.forEach((c, i) => {
      const x = (i % cols) * cw, y = Math.floor(i / cols) * (chh + lab);
      let shapes;
      if (c.comp) {
        const comp = DPDoodle.COMPONENTS.find(k => k.id === c.comp);
        let s = 1; const R = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
        shapes = comp.draw({ x: 4, y: 4, w: 92, h: 67 }, R, {});
      } else shapes = DPDoodle.compose(c.prompt, { seed: c.seed || 1 }).shapes;
      const d = DPShapes.toDraw(shapes, c.style || 'neat'), img = DPCanvas.render(d, cw - 6, chh - 4);
      g.drawImage(img, x + 3, y + lab);
      g.fillStyle = '#2B2B33'; g.font = '15px "WenQuanYi Zen Hei", sans-serif'; g.textBaseline = 'top';
      g.fillText(c.label, x + 6, y + 3);
    });
    return cv.toDataURL('image/png');
  }, { cells, cols, cw, chh });
}
async function save(name, url) {
  const file = join(outDir, name);
  await writeFile(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log('寫好', file);
  return file;
}

const comps = await page.evaluate(() => DPDoodle.COMPONENTS.map(c => ({ id: c.id, zh: c.zh, cat: c.cat })));
const list = only.length ? comps.filter(c => only.includes(c.id)) : custom.length ? [] : comps;
const per = 42, files = [];
for (let i = 0; i < list.length; i += per) {
  const cells = list.slice(i, i + per).map(c => ({ comp: c.id, label: c.zh + ' ' + c.id, style: 'neat' }));
  files.push(await save('components-' + String(i / per + 1).padStart(2, '0') + '.png', await sheet(cells, 6, 220, 165)));
}
async function promptSheet(name, ps) {
  const cells = ps.map((p, i) => ({ prompt: p, style: STYLES[i % 2], seed: i + 3, label: p }));
  const info = await page.evaluate(ps => ps.map((p, i) => { const r = DPDoodle.compose(p, { seed: i + 3 }); return p + ' → ' + r.match + ' [' + r.used.join(',') + ']'; }), ps);
  info.forEach(l => console.log(' ', l));
  files.push(await save(name, await sheet(cells, 4, 330, 248)));
}
if (custom.length) await promptSheet('prompts-custom.png', custom);
else if (!only.length) { await promptSheet('prompts.png', PROMPTS); await promptSheet('prompts-2.png', PROMPTS2); }
console.log(DPDoodle_count(), '個部件；錯誤', errors.length);
function DPDoodle_count() { return list.length; }
await browser.close();
if (errors.length) process.exit(1);
