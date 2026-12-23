// 截圖工具：node tools/chizu-test/shot.mjs --path '/chizu/#/today' --sizes phone,desktop [--dark] [--both] [--dsf 2] [--wait 600] [--full] [--steps steps.mjs] --out <資料夾> --name today
// steps.mjs：export default async (page, { size, dark, shot }) => { …操作…; await shot('打開選單'); }
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withBrowser, overflow } from './browser.mjs';

const a = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''); const v = process.argv[i + 1]; if (v === undefined || v.startsWith('--')) a[k] = true; else { a[k] = v; i++; } }
const out = resolve(a.out || 'shots'); mkdirSync(out, { recursive: true });
const steps = a.steps ? (await import(pathToFileURL(resolve(a.steps)).href)).default : null;
const sizes = String(a.sizes || 'phone,desktop').split(','), tones = a.both ? [false, true] : [!!a.dark];
let bad = 0;
await withBrowser(async ({ open }) => {
  await Promise.all(sizes.flatMap((size) => tones.map(async (dark) => {
    const page = await open({ size, dark, path: a.path || '/chizu/', dsf: +a.dsf || 1 });
    await page.waitForTimeout(+a.wait || 700);
    const base = `${a.name || 'shot'}-${size}${dark ? '-dark' : ''}`;
    const shot = async (tag = '') => { const f = `${out}/${base}${tag ? '-' + tag : ''}.png`; await page.screenshot({ path: f, fullPage: !!a.full }); console.log('截圖 ' + f); };
    if (steps) await steps(page, { size, dark, shot }); else await shot();
    const over = await overflow(page);
    if (page.errors.length || over.length) { bad++; console.log(`✗ ${base}`, ...page.errors.slice(0, 8).map((e) => '\n   ' + e), ...over.map((o) => '\n   左右超出：' + o)); } else console.log(`✓ ${base} 沒有錯誤、沒有左右超出`);
    await page.context().close();
  })));
});
process.exit(bad ? 1 : 0);
