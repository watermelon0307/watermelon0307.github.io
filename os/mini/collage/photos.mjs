// 挑照片的面板：這個聊天室的相冊、別的小程式裡的照片、聊天裡傳過的，或手機裡的。拼貼、共同週報、回憶冊共用。
//   const list = await choosePhotos(app, { max: 9, title: '挑照片', ok: '放上去' });   // 取消＝[]
//   list：[{ b: 檔案編號, w, h, at: 拍的時間（毫秒）, by: 誰放的, cap: 圖說 }]，照點的順序
import { h, icon, btn, pic, empty, waiting, broken, segmented, css, time } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { blobURL, putBlob, dropBlob, pick, shrink } from '../../social/media.mjs';
import { others } from './sources.mjs';

css(import.meta.url, './photos.css');
const SIZE = { side: 1600, bytes: 660000 };
const names = new Map();   // 檔案編號 → 讀好的圖：同一張在畫面、縮圖、輸出之間不用重讀
/** 檔案編號 → 讀好、可以畫的圖 */
export function photoImg(id) {
  const hit = names.get(id); if (hit) { names.delete(id); names.set(id, hit); return hit; }
  const p = blobURL(id).then((u) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('這張圖讀不出來')); im.src = u; })); p.catch(() => names.delete(id));
  names.set(id, p); if (names.size > 60) names.delete(names.keys().next().value); return p;
}

export function choosePhotos(app, { max = 9, title = '挑照片', ok = '放上去', note } = {}) {
  const stage = app.stage, room = app.host.at, picked = [], fresh = []; let tab = 'album', result = [], packs = null, packErr = null, chat = null, chatErr = null, more = true, sending = '';
  const has = (k) => picked.findIndex((p) => p.key === k);
  const flip = (p) => { const i = has(p.key); if (i >= 0) picked.splice(i, 1); else if (max === 1) picked.splice(0, 1, p); else if (picked.length >= max) { stage.toast('一次最多 ' + max + ' 張'); return; } else picked.push(p); show(); };
  const show = () => { l.redraw(); foot(); };

  // ---------- 手機 ----------
  const phone = async (camera) => {
    const files = (await pick({ multi: max > 1 && !camera, camera })).slice(0, Math.max(1, max - picked.length)); let bad = 0;
    for (const f of files) { let s; try { s = await shrink(f, SIZE); } catch { bad++; continue; } const p = { key: 'n' + fresh.length + f.name + f.size, data: s.data, w: s.w, h: s.h, at: f.lastModified || Date.now(), by: app.me }; fresh.unshift(p); if (max === 1) picked.splice(0, 1, p); else if (picked.length < max) picked.push(p); if (!l.open) return; show(); send(p); }
    if (bad) stage.toast(bad === files.length ? '照片讀不出來，換一張試試' : bad + ' 張讀不出來，先跳過了');
  };
  const send = (p) => (p.up ||= putBlob(room, p.data, '照片').then((b) => { p.b = b; if (l.open) l.redraw(); return b; }, (e) => { p.up = null; p.err = e; if (l.open) l.redraw(); throw e; })).catch(() => {});

  // ---------- 相冊與別的小程式 ----------
  const readPacks = async () => { try { packs = await others(app); packErr = null; if (!packs.some((g) => g.app === 'album') && tab === 'album' && packs.length) tab = 'other'; } catch (e) { packErr = e; } if (l.open) l.redraw(); };

  // ---------- 聊天 ----------
  const got = new Map();
  const readImg = async (m) => {
    if (m.kind === 'asset') { const a = await rpc('asset', { p_id: m.id }); return { data: 'data:' + a.mime + ';base64,' + a.data.replace(/\s+/g, '') }; }
    const x = await rpc('manage', { p_id: m.id, p_action: 'get' }); if (!x?.meta?.img) throw new Error('這張已經收回了'); return { data: x.meta.img, w: x.meta.w, h: x.meta.h };
  };
  const chatImg = (m) => { let p = got.get(m.id); if (!p) { p = readImg(m); got.set(m.id, p); p.catch(() => got.delete(m.id)); } return p; };
  const readChat = async () => { try { const r = await rpc('history', { p_room: room, p_before: chat?.length ? chat.at(-1).id : null, p_query: '', p_filter: 'images' }); chat = [...(chat || []), ...r]; more = r.length === 100; chatErr = null; } catch (e) { chatErr = e; } if (l.open) l.redraw(); };

  // ---------- 畫面 ----------
  const cell = (p, src) => { const i = has(p.key); return h('button.mp-cell', { key: p.key, class: [i >= 0 && 'on'], 'aria-pressed': i >= 0, 'aria-label': (p.cap || '照片') + (p.at ? '，' + time.date(p.at) : ''), onclick: () => flip(p) }, pic(src, { key: 'p' + p.key }), i >= 0 ? h('b.n', max === 1 ? icon('check') : String(i + 1)) : null, p.data && !p.b ? h('span.up', p.err ? '沒傳上去' : null) : null); };
  const grid = (list) => h('div.mp-grid', list);
  const packPart = () => {
    if (!packs) return packErr ? broken(packErr, readPacks) : waiting('正在找照片…'); const list = packs.filter((g) => (g.app === 'album') === (tab === 'album'));
    if (!list.length) return empty({ small: true, icon: 'images', title: tab === 'album' ? '相冊裡還沒有照片' : '別的小程式裡還沒有照片', text: tab === 'album' ? '從手機挑，或看看聊天裡傳過的。' : '旅行手帳、共同記憶裡的照片會出現在這裡。' });
    return list.map((g) => h('section.mp-pack', { key: g.id }, h('h3', { 'data-no-hans': '' }, g.name), grid((g.open ? g.list : g.list.slice(0, 12)).map((p) => cell(p, () => blobURL(p.th || p.b)))), g.list.length > 12 && !g.open ? btn('看全部 ' + g.list.length + ' 張', () => { g.open = true; l.redraw(); }, { kind: 'text', small: true }) : null));
  };
  const chatPart = () => {
    if (!chat) return chatErr ? broken(chatErr, readChat) : waiting('正在找聊天裡的照片…'); if (!chat.length) return empty({ small: true, icon: 'images', title: '聊天裡還沒有照片', text: '從手機挑也可以。' });
    return h('section.mp-pack', { key: 'chat' }, grid(chat.map((m) => cell({ key: 'c' + m.id, chat: m, at: Date.parse(m.at) }, () => chatImg(m).then((x) => x.data)))), more ? h('div', { style: { textAlign: 'center', padding: '12px 0' } }, btn('再往前找', stage.run(readChat), { kind: 'text' })) : null);
  };
  const l = stage.sheet({
    title, full: true, onClose: () => done(result), body: () => [
      h('div.so-btns', { key: 'src' }, btn('從手機挑', () => phone(), { kind: 'soft', icon: 'image-plus' }), h('button.so-btn.soft.fit', { key: 'cam', 'aria-label': '拍一張', onclick: () => phone('environment') }, icon('camera'))),
      note && h('p.so-note', { key: 'note' }, note),
      fresh.length ? h('section.mp-pack', { key: 'fresh' }, h('h3', '剛挑的'), grid(fresh.map((p) => cell(p, p.data)))) : null,
      h('div.mp-tabs', { key: 'tabs' }, segmented([['album', '相冊'], ['other', '別的小程式'], ['chat', '聊天']], tab, (t) => { tab = t; if (t === 'chat' && !chat) readChat(); l.redraw(); }, { label: '照片從哪裡來' })),
      tab === 'chat' ? chatPart() : packPart()
    ]
  });
  const foot = () => l.foot(btn(sending || (picked.length && max > 1 ? ok + '（' + picked.length + '）' : ok), stage.run(finish), { kind: 'main', disabled: !picked.length, key: 'ok' }));
  const finish = async () => {
    const out = []; let i = 0;
    for (const p of [...picked]) {
      i++; if (picked.length > 1) { sending = '正在放 ' + i + '／' + picked.length; foot(); }
      try {
        if (p.chat) { const x = await chatImg(p.chat), s = !x.w || x.data.length > 700000 ? await shrink(x.data, SIZE) : x; out.push({ b: await putBlob(room, s.data, '照片'), w: s.w, h: s.h, at: p.at, by: p.chat.sender || null }); continue; }
        if (p.data) { if (!p.b) { p.err = null; p.up ||= putBlob(room, p.data, '照片').then((b) => (p.b = b)); await p.up; if (!p.b) p.b = await putBlob(room, p.data, '照片'); } out.push({ b: p.b, w: p.w, h: p.h, at: p.at, by: p.by }); continue; }
        let { w, h: hh } = p; if (!(w > 0 && hh > 0)) { const im = await photoImg(p.b); w = im.naturalWidth; hh = im.naturalHeight; } out.push({ b: p.b, w, h: hh, at: p.at, by: p.by, cap: p.cap });
      } catch (e) { sending = ''; foot(); throw e; }
    }
    result = out; for (const p of fresh) if (p.b && !out.some((o) => o.b === p.b)) dropBlob(p.b).catch(() => {}); l.close();
  };
  let done; const back = new Promise((r) => { done = (x) => { if (!result.length) for (const p of fresh) { const drop = (b) => b && dropBlob(b).catch(() => {}); if (p.b) drop(p.b); else p.up?.then(() => drop(p.b)); } r(x); }; });
  foot(); readPacks(); return back;
}
