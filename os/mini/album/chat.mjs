// 從聊天加入：這個聊天裡傳過的照片，挑幾張放進相冊。原本是誰、什麼時候傳的會一起記下來。
import { h, icon, btn, empty, waiting, broken, time } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { toBlob, wall } from './photo.mjs';

/** 聊天裡的一張圖 → { file, from 誰傳的, url } */
export async function imageOf(room, m) {
  const x = (await rpc('messages', { p_room: room, p_before: m.id + 1, p_limit: 1 })).messages.find((y) => y.id === m.id), a = m.kind === 'asset' && x ? await rpc('asset', { p_id: m.id }) : null, data = a ? 'data:' + a.mime + ';base64,' + a.data.replace(/\s+/g, '') : x?.meta?.img;
  if (!data) throw new Error('這張已經收回了，換一張。'); const file = toBlob(data); return { file, from: x.sender, url: URL.createObjectURL(file) };
}
/** 聊天紀錄只列得出「哪一則有圖」，圖本身捲到才一張一張拿 */
export function fromChat(app, q, album) {
  const room = app.host.at, urls = new Map(), had = new Set(app.store.list('photo', { parent: album }).map((x) => x.data.msg).filter(Boolean));
  const get = (m) => { let p = urls.get(m.id); if (!p) { urls.set(m.id, p = imageOf(room, m)); p.catch(() => urls.delete(m.id)); } return p; };
  app.push((v) => {
    let list = null, error = null, more = true, busy = false; const on = new Set();
    v.title('從聊天加入'); v.on(() => { for (const p of urls.values()) p.then((x) => URL.revokeObjectURL(x.url), () => {}); });
    const read = async () => { if (busy || !more) return; busy = true; try { const r = await rpc('history', { p_room: room, p_before: list?.length ? list[list.length - 1].id : null, p_query: '', p_filter: 'images' }); list = [...(list || []), ...r]; more = r.length === 100; error = null; } catch (e) { error = e; } busy = false; if (v.alive) v.redraw(); };
    const foot = () => v.foot(btn(on.size ? '放進來（' + on.size + '）' : '放進來', app.run(async () => {
      const pick = list.filter((m) => on.has(m.id)).reverse(), out = [];
      for (const m of pick) { const x = await get(m); out.push({ file: x.file, taken: wall(Date.parse(m.at)), msg: m.id, by: x.from }); } v.close(); q.add(album, out);
    }), { kind: 'main', block: true, disabled: !on.size }));
    const cell = (m) => { const old = had.has(m.id), k = on.has(m.id);
      return h('button.album-pick', { key: m.id, class: k && 'on', disabled: old, 'aria-pressed': k, 'aria-label': m.author + ' ' + time.at(m.at) + (old ? '，已經放過' : ''), onclick: () => { if (k) on.delete(m.id); else on.add(m.id); foot(); v.redraw(); } },
        h('span.im', { key: 'im', keep: true, ref: (el) => queueMicrotask(() => { if (!el.isConnected || el.__on) return; el.__on = true; const io = new IntersectionObserver((es) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect(); get(m).then((x) => { if (el.isConnected) el.append(h('img', { src: x.url, alt: '' })); }, () => { if (el.isConnected) el.append(icon('image')); }); }, { rootMargin: '400px' }); io.observe(el); }) }), old ? h('em', '放過了') : h('span.so-check', { class: k && 'on' }, icon('check'))); };
    v.draw(() => {
      if (!list) return error ? broken(error, read) : waiting('正在找聊天裡的照片…');
      if (!list.length) return empty({ icon: 'images', title: '聊天裡還沒有照片', text: '從手機挑也可以，回上一頁點「加照片」。' });
      const months = []; for (const m of list) { const k = time.dayKey(m.at).slice(0, 7); if (months.at(-1)?.k !== k) months.push({ k, at: m.at, list: [] }); months.at(-1).list.push(m); }
      return [months.map((g) => h('section.album-from', { key: g.k }, h('h2', new Date(g.at).getFullYear() + ' 年 ' + (new Date(g.at).getMonth() + 1) + ' 月'), h('div.g', g.list.map(cell)))), more && h('div', { style: { padding: '20px', textAlign: 'center' } }, btn('再往前找', app.run(read)))];
    });
    foot(); read();
  });
}
