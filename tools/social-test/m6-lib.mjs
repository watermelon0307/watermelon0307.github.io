// 共同相冊、願望牆、共享收藏夾的測試共用：在頁面上畫幾張照片、塞進拍攝時間，再像人一樣從系統選照片。
/** 在 JPEG 前面加一段 EXIF（只有 DateTimeOriginal），taken 寫 '2026:12:14 07:42:10' */
export function withExif(jpeg, taken) {
  const t = Buffer.alloc(8 + 18 + 18 + 20); t.write('II*\0', 0, 'latin1'); t.writeUInt32LE(8, 4);
  const entry = (at, tag, type, n, v) => { t.writeUInt16LE(tag, at); t.writeUInt16LE(type, at + 2); t.writeUInt32LE(n, at + 4); t.writeUInt32LE(v, at + 8); };
  t.writeUInt16LE(1, 8); entry(10, 0x8769, 4, 1, 26); t.writeUInt16LE(1, 26); entry(28, 0x9003, 2, 20, 44); t.write(taken + '\0', 44, 'latin1');
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]), head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}
/** 畫一張有天空、地面、一個圓和顆粒的「照片」：每個 seed 長得不一樣，檔案跟真的照片差不多大 */
export async function draw(a, seed, w = 1600, hh = 1200) {
  const url = await a.p.evaluate(([seed, w, hh]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, hh); sky.addColorStop(0, `hsl(${seed * 67 % 360} 42% 46%)`); sky.addColorStop(1, `hsl(${(seed * 67 + 40) % 360} 58% 78%)`); g.fillStyle = sky; g.fillRect(0, 0, w, hh);
    g.fillStyle = `hsl(${(seed * 101 + 120) % 360} 30% 34%)`; g.beginPath(); g.moveTo(0, hh * (.5 + seed % 4 * .08)); g.lineTo(w * .4, hh * (.42 + seed % 3 * .1)); g.lineTo(w, hh * (.55 + seed % 5 * .05)); g.lineTo(w, hh); g.lineTo(0, hh); g.fill();
    g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(w * (.2 + seed * 13 % 60 / 100), hh * .26, hh * .09, 0, 7); g.fill(); let n = seed * 7919; const r = () => (n = n * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '20,30,40'},.12)`; g.fillRect(r() * w, r() * hh, 3 + r() * 9, 2 + r() * 5); } return c.toDataURL('image/jpeg', .86);
  }, [seed, w, hh]); return Buffer.from(url.split(',')[1], 'base64');
}
export const file = (buffer, name, mimeType = 'image/jpeg') => ({ name, mimeType, buffer });
/** 按下去會跳出系統的選檔視窗：選這些檔案 */
export async function choose(a, press, files) { const wait = a.p.waitForEvent('filechooser'); await press(); await (await wait).setFiles(files); }
/** 等到這個條件成立（頁面裡的函式），最多 ms；沒等到就說是哪一件事沒發生 */
export async function until(frame, what, fn, arg, ms = 9000) { try { await frame.waitForFunction(fn, arg, { timeout: ms, polling: 120 }); } catch { throw new Error('沒有等到：' + what); } }
export function check(ok, what) { if (!ok) throw new Error('不對：' + what); console.log('  ✓ ' + what); }
/** 霧和夜各檢查一次畫面。換色調有漸變，機器忙的時候會量到一半，所以等動畫停了才量 */
export async function audits(x, what) {
  for (const t of ['mist', 'night']) {
    await x.tone(t); const f = x.frame('Mini.html'), rest = () => f.evaluate(() => Promise.race([Promise.all(document.getAnimations({ subtree: true }).map((m) => m.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]).then(() => {}));
    await rest(); await x.p.waitForTimeout(120); await rest(); const bad = await x.audit('Mini.html'); check(!bad.length, what + '，' + (t === 'mist' ? '霧' : '夜') + '檢查沒有問題' + (bad.length ? '：' + bad.join('；') : ''));
  }
  await x.tone('mist');
}
