// 圖片、聲音、影片、備份與還原點：在真的瀏覽器裡做，檢查做出來的檔案。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

const make = async () => {
  const F = await import('/chizu/flow/nodes/files.mjs'), M = await import('/chizu/flow/nodes/media.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), blobOf = async (c, type = 'image/png') => new Promise((ok) => c.toBlob(ok, type));
  const paint = (w = 400, h = 200) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.fillStyle = '#c03020'; g.fillRect(0, 0, w * 0.75, h); g.fillStyle = '#2040c0'; g.fillRect(w * 0.75, 0, w, h); return c; }, sizeOf = async (id) => { const b = await blobs.get(id), i = await createImageBitmap(b.blob || b); return [i.width, i.height]; };
  Object.assign(window, { F, M, blobs, blobOf, paint, sizeOf, bytes: async (id) => { const b = await blobs.get(id); return new Uint8Array(await (b.blob || b).arrayBuffer()); } });
};
const lab = (fn) => withLab(async (page) => { await page.evaluate(make); await fn(page); });

test('圖片：改尺寸、轉檔、壓縮、灰階、取色，原圖不動，撤銷會刪掉新的', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const f = await F.saveFile(await blobOf(paint()), '照片.png'), go = (p) => T.run('image.process', { file: f.id, ...p }), small = await go({ op: 'resize', width: 100 }), jpg = await go({ op: 'convert', format: 'webp' }), gray = await go({ op: 'gray' }), light = await go({ op: 'compress', maxKB: 20 }), pal = await go({ op: 'palette' }); const g = await createImageBitmap((await blobs.get(gray.file.id)).blob || await blobs.get(gray.file.id)), c = Object.assign(document.createElement('canvas'), { width: 4, height: 4 }); c.getContext('2d').drawImage(g, 0, 0, 4, 4); const px = [...c.getContext('2d').getImageData(0, 0, 1, 1).data];
    const back = await T.undo('image.process', small), gone = !(await blobs.get(small.file.id)); const txt = await F.saveFile(new Blob(['x'], { type: 'text/plain' }), 'a.txt'); return { small: await sizeOf(jpg.file.id), dims: small.text, orig: await sizeOf(f.id), name: jpg.file.name, mime: jpg.file.mime, px, light: light.file.size, colors: pal.colors, back, gone, bad: await T.fail('image.process', { file: txt.id, op: 'gray' }), none: await T.fail('image.process', { op: 'gray' }), say: await T.preview('image.process', { file: f.id, op: 'resize', width: 100 }) };
  });
  assert.deepEqual(r.orig, [400, 200]); assert.match(r.mime, /webp/); assert.match(r.name, /照片.*\.webp/); assert.ok(Math.abs(r.px[0] - r.px[1]) < 3 && Math.abs(r.px[1] - r.px[2]) < 3, '真的變灰'); assert.ok(r.light > 0 && r.light <= 20480); assert.equal(r.colors.length >= 2, true); assert.match(r.colors[0].hex, /^#[0-9A-F]{6}$/i); assert.ok(Math.abs(parseInt(r.colors[0].hex.slice(1, 3), 16) - 0xc0) < 12, JSON.stringify(r.colors)); assert.ok(r.colors[0].share > r.colors[1].share); assert.ok(r.gone); assert.match(r.bad.message, /圖片/); assert.ok(r.none); assert.match(r.say, /原/);
}));

test('聲音：剪一段、放大到一致、轉 WAV；影片：取影格', () => lab(async (page) => {
  const r = await page.evaluate(async () => {
    const rate = 16000, wave = Float32Array.from({ length: rate * 3 }, (_, i) => Math.sin(i / 8) * 0.1), f = await F.saveFile(M.wav([wave], rate), '錄音.wav'), cut = await T.run('audio.process', { file: f.id, op: 'trim', from: '1', to: '2', start: 1, end: 2 }), norm = await T.run('audio.process', { file: f.id, op: 'normalize' }), b = new Int16Array((await bytes(norm.file.id)).slice(44).buffer), peak = b.reduce((m, x) => Math.max(m, Math.abs(x)), 0) / 32768; const bad = await T.fail('audio.process', { file: (await F.saveFile(new Blob(['no'], { type: 'audio/mpeg' }), 'x.mp3')).id, op: 'convert' });
    let video = null; if (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) { const c = paint(160, 90), s = c.captureStream(20), type = ['video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)); if (type) { const rec = new MediaRecorder(s, { mimeType: type }), parts = []; rec.ondataavailable = (e) => parts.push(e.data); const done = new Promise((ok) => (rec.onstop = ok)); rec.start(); for (let i = 0; i < 24; i++) { c.getContext('2d').fillStyle = `hsl(${i * 15} 80% 50%)`; c.getContext('2d').fillRect(0, 0, 160, 90); await T.sleep(50); } rec.stop(); await done; const v = await F.saveFile(new Blob(parts, { type: 'video/webm' }), '片段.webm'); video = await T.run('video.process', { file: v.id, op: 'frames', everySeconds: 0.3, max: 3 }).then(async (x) => ({ count: x.count, size: await sizeOf(x.files[0].id), name: x.files[0].name }), (e) => ({ message: e.message })); } }
    return { cut: cut.seconds, norm: norm.seconds, name: cut.file.name, peak, bad, video };
  });
  assert.ok(Math.abs(r.cut - 1) < 0.05, `剪出 ${r.cut} 秒`); assert.ok(Math.abs(r.norm - 3) < 0.05); assert.ok(r.peak > 0.15 && r.peak <= 1, `原本 0.1，最大聲 ${r.peak}`); assert.match(r.name, /錄音.*\.wav/); assert.match(r.bad.message, /[\u4e00-\u9fff]/); if (r.video) { assert.equal(r.video.count, 3, JSON.stringify(r.video)); assert.deepEqual(r.video.size, [160, 90]); }
}));

test('備份：打包筆記與資料，第二次只帶改過的，私密的不放進去，還原得回來', () => lab(async (page) => {
  const down = []; page.on('download', (d) => down.push(d)); const r = await page.evaluate(async () => {
    const { store } = T, a = (await T.run('note.create', { title: '第一則', content: '# 內容\n甲' })).noteId; store.create('note', { title: '第二則' }); store.create('note', { title: '私密', secret: true }); store.create('task', { title: '待辦一' }); const go = () => T.run('backup.run', { target: 'device', incremental: true }), one = await go(), two = await go(); store.update(a, { title: '第一則改名' }); const three = await go(); store.remove(a); return { one, two, three, a, empty: await T.fail('backup.run', { target: 'conn_nothere' }) };
  });
  await page.waitForTimeout(600); const { readFileSync } = await import('node:fs'), zip = readFileSync(await down[0].path()), has = (s) => zip.includes(Buffer.from(s)); const back = await page.evaluate(async ({ data, a }) => { const u = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), x = await T.N.restoreBackup(new Blob([u])), n = T.store.peek(a); return { x: T.plain(x), there: !!n && !n.deletedAt, title: n?.title }; }, { data: zip.toString('base64'), a: r.a });
  assert.ok(r.one.files >= 3 && r.one.bytes > 0); assert.match(r.one.text, /上鎖或私密/); assert.equal(r.two.files, 0); assert.equal(r.two.skipped, r.one.files); assert.ok(r.three.files >= 1 && r.three.files < r.one.files, JSON.stringify(r.three)); assert.match(down[0].suggestedFilename(), /芝芝備份.*\.zip/); assert.ok(has('第一則.md') || has('第一則'), 'Markdown 檔名看得懂'); assert.ok(!has('私密.md')); assert.ok(back.there && back.title === '第一則', JSON.stringify(back)); assert.ok(r.empty);
}));

test('還原點：記下現在的樣子，改亂、刪掉之後回得去', () => lab(async (page) => {
  const r = await page.evaluate(async () => { const { store, N } = T, a = store.create('note', { title: '原本' }), b = store.create('task', { title: '會被刪' }), s = await T.run('snapshot.create', { label: '整理前' }); store.update(a.id, { title: '改亂了' }); store.remove(b.id); store.create('note', { title: '後來新增' }); const diff = T.plain(await N.compareSnapshot(s.snapshotId)), list = await N.listSnapshots(), got = await N.restoreSnapshot(s.snapshotId, {}); return { diff, list: list.map((x) => x.label), got, title: store.peek(a.id).title, back: !store.peek(b.id).deletedAt, kept: store.all('note').some((n) => n.title === '後來新增'), gone: await N.restoreSnapshot('snap_x', {}).then(() => null, (e) => e.message) }; });
  assert.deepEqual(r.list, ['整理前']); assert.equal(r.title, '原本'); assert.ok(r.back); assert.ok(r.kept, '後來新增的預設留著'); assert.ok(r.got.changed >= 1); assert.match(r.gone, /還原點/);
}));
