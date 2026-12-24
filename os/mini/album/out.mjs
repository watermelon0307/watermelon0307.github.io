// 把照片拿出去：存到手機、打包成 ZIP、當成圖片發到聊天。
import { h, btn, progress, time } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { blobURL, shrink, save } from '../../social/media.mjs';

let loading = null;
/** ZIP 用 vendor/fflate，用到才載入 */
const zipper = () => (window.fflate ? Promise.resolve(window.fflate) : (loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../../vendor/fflate/fflate.umd.js', import.meta.url).href; s.onload = () => ok(window.fflate); s.onerror = () => { loading = null; no(new Error('打包的工具沒有載入，檢查網路再試一次。')); }; document.head.append(s); })));
const plain = (t) => String(t || '照片').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || '照片';
const blobOf = async (id) => (await fetch(await blobURL(id))).blob();
const ext = (b) => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[b.type] || 'jpg');
/** 花蓮三日-2026-12-14-03.jpg：檔名照拍攝時間排，存到電腦裡順序還是對的 */
const label = (title, x, i, n) => plain(title) + '-' + String(x.data.taken || '').slice(0, 10) + '-' + String(i + 1).padStart(String(n).length < 2 ? 2 : String(n).length, '0');

export async function saveOne(app, x, title) { const b = await blobOf(x.data.blob); await save(b, label(title, x, 0, 1) + '.' + ext(b), b.type); }

/** 先把照片都拿齊（看得到進度、可以停），再問要怎麼存：系統的分享面板一定要剛點完才叫得出來 */
export async function saveMany(app, list, title) {
  let got = [], stop = false, error = ''; const n = list.length;
  const files = () => got.map((g, i) => new File([g.b], label(title, g.x, i, n) + '.' + ext(g.b), { type: g.b.type }));
  const l = app.stage.sheet({ title: '存 ' + n + ' 張照片', onClose: () => { stop = true; }, body: () => (got.length < n && !error ? h('div', { style: { padding: '12px 0 20px' } }, h('p.so-lead', { style: { marginBottom: '14px' } }, '正在拿照片，' + got.length + '／' + n), progress(got.length, n, { label: '正在拿照片' })) : h('p.so-lead', error || '都拿好了，一共 ' + (got.reduce((t, g) => t + g.b.size, 0) / 1048576).toFixed(1) + ' MB。')) });
  try { for (const x of list) { if (stop) return; got.push({ x, b: await blobOf(x.data.blob) }); l.redraw(); } } catch (e) { error = e?.code === 'NET' ? '網路斷了，拿到 ' + got.length + ' 張。連上之後再試一次。' : '有照片讀不到，拿到 ' + got.length + ' 張。'; l.redraw(); }
  if (stop || !got.length) return;
  const all = files(), direct = matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: all });
  const zip = app.run(async () => {
    const F = await zipper(), out = {}; for (const f of all) out[f.name] = new Uint8Array(await f.arrayBuffer());
    out['照片清單.txt'] = new TextEncoder().encode(got.map(({ x }, i) => [all[i].name, time.fullDate(time.fromInput(x.data.taken) || x.made) + ' ' + time.clock(time.fromInput(x.data.taken) || x.made), (x.author === app.me ? app.room.nameOf(app.me) : app.room.nameOf(x.author)) + '放的', x.title].filter(Boolean).join('，')).join('\n'));
    await save(new Blob([F.zipSync(out, { level: 0 })], { type: 'application/zip' }), plain(title) + '.zip', 'application/zip'); l.close();   // 照片本來就壓過了，再壓只是浪費時間
  });
  l.foot(direct ? [btn('打包成 ZIP', zip), btn('存到手機', app.run(async () => { try { await navigator.share({ files: all }); } catch (e) { if (e?.name !== 'AbortError') throw new Error('這台裝置沒辦法一次存這麼多張，改用打包成 ZIP。'); } l.close(); }), { kind: 'main' })] : btn('下載 ZIP', zip, { kind: 'main', icon: 'download' }));
}

/** 一張圖（網址或檔案）當成一般的圖片發到聊天 */
export async function postOne(app, src) { const p = await shrink(src, { side: 1280, bytes: 400000 }); await rpc('send', { p_room: app.host.at, p_kind: 'image', p_body: '', p_meta: { img: p.data, w: p.w, h: p.h }, p_client_id: uuid() }); app.host.chat?.sent?.(); }
/** 一次最多 9 張 */
export async function post(app, list) {
  let n = 0;
  for (const x of list.slice(0, 9)) { await postOne(app, await blobURL(x.data.blob)); n++; }
  app.toast(n > 1 ? n + ' 張照片發到聊天了' : '照片發到聊天了');
}
