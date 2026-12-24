// 從聊天加入：這個聊天裡傳過的圖片和檔案，挑幾個放進來。只列得出我看得到的，收回的、我清掉的都不會出現。
import { h, icon, btn, empty, waiting, broken, segmented, time } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { look } from './model.mjs';
import { put } from './acts.mjs';
import { mount } from './play.mjs';

const bytes = (b64) => { const bin = atob(b64.replace(/\s+/g, '')), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function fromChat(app, into) {
  const room = app.room.id, got = new Map(), had = new Set(app.store.list('version').map((x) => x.data.g?.m).filter(Boolean)), pages = { images: null, files: null }, more = {}, tail = {}, busy = {}, error = {}; let kind = 'images'; const on = new Map();
  /** 清單只說哪一則有東西，內容看到才拿 */
  const read = async (m) => {
    const x = await rpc('manage', { p_id: m.id, p_action: 'get' }); if (x?.recalled) throw new Error('這一則收回了，換一個。'); const at = Date.parse(m.at), t = new Date(at), day = (t.getMonth() + 1) + '-' + String(t.getDate()).padStart(2, '0') + ' ' + String(t.getHours()).padStart(2, '0') + String(t.getMinutes()).padStart(2, '0');
    let file; if (m.kind === 'asset') { const a = await rpc('asset', { p_id: m.id }, AbortSignal.timeout?.(120000)); file = new File([bytes(a.data)], a.name || '檔案', { type: a.mime, lastModified: at }); } else { const d = x?.meta?.img || '', i = d.indexOf(','), mime = /^data:([^;,]+)/.exec(d)?.[1]; if (i < 0 || !mime) throw new Error('這一張讀不到，可能已經收回了。'); file = new File([bytes(d.slice(i + 1))], '照片 ' + day + '.' + (EXT[mime] || 'jpg'), { type: mime, lastModified: at }); }
    return { file, from: { m: m.id, p: x?.sender || null, t: at }, url: /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? URL.createObjectURL(file) : null };
  };
  const get = (m) => { let p = got.get(m.id); if (!p) { got.set(m.id, p = read(m)); p.catch(() => got.delete(m.id)); } return p; };
  app.push((v) => {
    v.el.classList.add('files-view'); v.title('從聊天加入', { sub: app.room.title }); v.on(() => { for (const p of got.values()) p.then((x) => x.url && URL.revokeObjectURL(x.url), () => {}); });
    const load = async (k = kind) => { if (busy[k] || more[k] === false) return; busy[k] = true; try { const r = await rpc('history', { p_room: room, p_before: tail[k] ?? null, p_query: '', p_filter: k }); pages[k] = [...(pages[k] || []), ...(k === 'files' ? r.filter((m) => !/^image\//.test(m.mime || '')) : r)]; tail[k] = r.at(-1)?.id; more[k] = r.length === 100; error[k] = null; } catch (e) { error[k] = e; } busy[k] = false; if (v.alive) v.redraw(); };   // 檔案那一頁不列圖片：整批都是圖片也要能接著往前翻
    const flip = (m) => { if (on.has(m.id)) on.delete(m.id); else on.set(m.id, m); foot(); v.redraw(); };
    const foot = () => v.foot(btn(on.size ? '放進來（' + on.size + '）' : '挑好再放進來', app.run(async () => {
      const list = [...on.values()].sort((a, b) => a.id - b.id), out = []; let bad = null;
      for (const m of list) { try { const x = await get(m); x.file.from = x.from; out.push(x.file); } catch (e) { bad = e; if (e.code === 'LINK_RATE') await wait(5000); } }
      if (!out.length) throw bad; v.close(); await put(app, out, { into }); if (bad) app.toast(list.length - out.length + ' 個拿不到，其他的放進來了。');
    }), { kind: 'main', block: true, disabled: !on.size }));
    const cell = (m) => { const old = had.has(m.id), k = on.has(m.id); return h('button.files-cell', { key: m.id, class: [k && 'on', 'pick'], disabled: old, 'aria-pressed': k, 'aria-label': m.author + '在' + time.at(m.at) + '傳的圖片' + (old ? '，已經放過' : ''), onclick: () => flip(m) },
      h('span.files-th.pic', mount((el) => { const io = new IntersectionObserver((es) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect(); get(m).then((x) => el.append(h('img', { src: x.url, alt: '', class: 'ok' })), () => el.append(icon('image'))); }, { root: v.body, rootMargin: '300px' }); io.observe(el); }, { key: 'im' })), old ? h('em.old', '放過了') : h('span.so-check', { class: k && 'on' }, icon('check'))); };
    const line = (m) => { const old = had.has(m.id), k = on.has(m.id), o = look(m.filename || '檔案', m.mime || ''); return h('button.files-card', { key: m.id, class: ['pick', k && 'on'], disabled: old, 'aria-pressed': k, onclick: () => flip(m) }, h('span.so-check', { class: k && 'on' }, icon('check')), h('span.files-th.sheet', { class: o.tone, 'aria-hidden': 'true' }, h('span.leaf'), h('em', (o.ext || '檔案').slice(0, 5).toUpperCase())), h('span.t', h('b.files-name', { 'data-no-hans': '' }, h('span', m.filename || '檔案')), h('small', m.author + '，' + time.at(m.at))), h('span.r', old ? h('small', '放過了') : null)); };
    v.draw(() => {
      const l = pages[kind]; const tabs = h('div.files-seg', { key: 'seg' }, segmented([['images', '圖片'], ['files', '檔案']], kind, (k) => { kind = k; if (!pages[k]) load(k); v.redraw(); }, { name: 'files-chat', label: '找什麼' }));
      if (!l) return [tabs, error[kind] ? broken(error[kind], () => load()) : waiting('正在翻聊天紀錄…')]; if (!l.length && !more[kind]) return [tabs, empty({ icon: kind === 'images' ? 'images' : 'paperclip', title: kind === 'images' ? '聊天裡還沒有圖片' : '聊天裡還沒有檔案', text: '在聊天傳過的才會出現在這裡。', small: true })];
      const months = []; for (const m of l) { const d = new Date(m.at), k = d.getFullYear() + '-' + d.getMonth(); if (months.at(-1)?.k !== k) months.push({ k, d, list: [] }); months.at(-1).list.push(m); }
      return [tabs, months.map((g) => h('section', { key: g.k }, h('h3.files-day', (g.d.getFullYear() === new Date().getFullYear() ? '' : g.d.getFullYear() + ' 年 ') + (g.d.getMonth() + 1) + ' 月'), kind === 'images' ? h('div.files-cells', g.list.map(cell)) : h('div.files-tray.flat', h('div.files-sheets', g.list.map(line))))), more[kind] ? h('i.files-more', mount((el) => { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); load(); } }, { root: v.body, rootMargin: '800px' }); io.observe(el); }, { key: 'more' + tail[kind] })) : null, error[kind] ? h('div.files-again', { key: 'again' }, broken(error[kind], () => load())) : null];
    });
    foot(); load();
  });
}
