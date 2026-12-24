// 做好的東西怎麼出去：存成圖片、傳到聊天、發到朋友圈、發一張可以點開的卡片。拼貼、共同週報、回憶冊共用。
//   outSheet(app, { title, name: '檔名', item, make: async () => 畫布, wide, more: [{ key, icon, title, sub, run: async (畫布) => … }] })
// 一打開就先把圖畫好放在上面：看到的就是等一下出去的那一張，按下去也不用再等（iPhone 的分享面板要在剛按下時叫出來）。
import { h, row, waiting, broken, css } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { save } from '../../social/media.mjs';
import { go } from '../../social/go.mjs';

css(import.meta.url, './photos.css');
const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('圖太大了，這台裝置畫不出來'))), type, q));
export const pngOf = (c) => blobOf(c, 'image/png');
/** 縮到長邊 side、檔案不超過 bytes 的 JPEG：{ data, w, h } */
export function jpegOf(c, { side = 1800, bytes = 400000 } = {}) {
  for (let s = side, i = 0; i < 9; i++, s *= .86) {
    const k = Math.min(1, s / Math.max(c.width, c.height)), w = Math.max(1, Math.round(c.width * k)), hh = Math.max(1, Math.round(c.height * k)); let o = c;
    if (k < 1) { let from = c, fw = c.width, fh = c.height; while (fw / 2 > w) { const m = document.createElement('canvas'); m.width = Math.round(fw / 2); m.height = Math.round(fh / 2); const g = m.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, m.width, m.height); from = m; fw = m.width; fh = m.height; } o = document.createElement('canvas'); o.width = w; o.height = hh; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, w, hh); }
    for (let q = .92; q >= .62; q -= .1) { const data = o.toDataURL('image/jpeg', q); if (data.length <= bytes) return { data, w, h: hh }; }
  }
  throw new Error('這張圖縮不下來，換少一點東西再試');
}
/** 傳到聊天：大家直接看得到這張圖 */
export async function toChat(app, c) { const p = jpegOf(c, { side: c.height > c.width * 2 ? 2600 : 1800 }); await rpc('send', { p_room: app.host.at, p_kind: 'image', p_body: '', p_meta: { img: p.data, w: p.w, h: p.h }, p_client_id: uuid() }); app.host.chat?.sent?.(); }
/** 帶著圖去寫動態（最多 9 張）；縮圖、上傳、草稿都交給寫動態那一頁。先 pack 再關面板，畫布收掉也不怕 */
export const pack = (cs) => [].concat(cs).slice(0, 9).map((c) => jpegOf(c, { side: 2000, bytes: 1400000 }));
export const toMoment = (app, media, text = '') => go(app.stage, 'compose', { type: 'photo', media, text });
export const fileName = (s) => (String(s || '').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 40) || '餘溫') + '.png';

export function outSheet(app, { title = '傳出去', name, item, make, card = '點了可以一起改', wide = false, more = [] }) {
  let c = null, png = null, err = null; const stage = app.stage, held = h('div.mp-shown');
  const draw = async () => { err = null; l.redraw(); try { c = await make(); if (!l.open) return; held.replaceChildren(c); c.className = wide ? 'wide' : ''; c.setAttribute('role', 'img'); c.setAttribute('aria-label', name || '圖片'); l.redraw(); await new Promise((r) => setTimeout(r, 60)); png = await pngOf(c); } catch (e) { err = e; } if (l.open) l.redraw(); };
  const done = (fn, say) => stage.run(async () => { const said = await fn(); if (said === false) return; if (say) app.toast(say); if (l.open) l.close(); });
  const l = stage.sheet({ title, onClose: () => { if (c) setTimeout(() => { c.width = c.height = 1; }, 400); }, body: () => [
    err ? broken(err, draw) : c ? held : h('div.mp-shown.wait', waiting('正在畫成圖片…')),
    err ? null : h('div', { style: { marginTop: '16px' } }, h('div.so-list.flat', [
      row({ key: 'save', icon: 'download', title: '存成圖片', sub: c ? c.width + ' × ' + c.height + '，PNG' : ' ', chevron: false, onclick: png ? done(() => save(png, fileName(name))) : null }),
      more.map((m) => row({ key: m.key, icon: m.icon, title: m.title, sub: m.sub, chevron: false, onclick: c ? done(() => m.run(c)) : null })),
      row({ key: 'chat', icon: 'image', title: '傳圖片到聊天', sub: '大家直接看得到', chevron: false, onclick: c ? done(() => toChat(app, c), '已經傳到聊天裡') : null }),
      item && row({ key: 'card', icon: 'send', title: '發一張卡片到聊天', sub: card, chevron: false, onclick: done(() => app.share(item, name)) }),
      row({ key: 'mo', icon: 'globe', title: '發到朋友圈', sub: '下一步再選誰看得到', chevron: false, onclick: c ? stage.run(async () => { const media = pack(c); l.close(); await toMoment(app, media); }) : null })
    ]))
  ] });
  draw(); return l;
}
