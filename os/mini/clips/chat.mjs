// 從聊天挑一則：這個聊天裡傳過的連結、照片、長一點的話，點了就剪下來，記得是誰說的。
import { h, icon, btn, empty, waiting, broken, segmented, time } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import { imageOf } from '../album/chat.mjs';
import { sniff } from './read.mjs';

const TABS = [['link', '連結'], ['photo', '照片'], ['text', '文字']], NONE = { link: '還沒有傳過連結', photo: '還沒有傳過照片', text: '還沒有長一點的話' };
const good = { link: (m) => ['text', 'bot'].includes(m.kind) && /https?:\/\//.test(m.body), photo: () => true, text: (m) => ['text', 'bot'].includes(m.kind) && !/https?:\/\//.test(m.body) && m.body.trim().length >= 8 };

export function fromChat(app, start) {
  const room = app.host.at, urls = new Map(), get = (m) => { let p = urls.get(m.id); if (!p) { urls.set(m.id, p = imageOf(room, m)); p.catch(() => urls.delete(m.id)); } return p; };
  return app.page((v) => {
    let tab = 'link', error = null, busy = false; const got = {};
    v.title('從聊天挑'); v.el.classList.add('clips-view', 'clips-chat'); v.on(() => { for (const p of urls.values()) p.then((x) => URL.revokeObjectURL(x.url), () => {}); });
    // 文字和連結混在一起：一次往前翻一百則，一則都沒有就再翻，最多連翻三次
    const read = async () => { if (busy) return; busy = true; const k = tab, g = got[k] ||= { list: [], last: null, more: true }; try { for (let i = 0, n = 0; i < 3 && !n && g.more; i++) { const r = await rpc('history', { p_room: room, p_before: g.last, p_query: k === 'link' ? 'http' : '', p_filter: k === 'photo' ? 'images' : 'all' }), ok = r.filter(good[k]); g.list.push(...ok); g.last = r.at(-1)?.id || g.last; g.more = r.length === 100; n = ok.length; } g.ready = true; error = null; } catch (e) { error = e; } busy = false; if (v.alive) { v.redraw(); if (tab !== k && !got[tab]?.ready) read(); } };
    const pick = (m) => { const x = sniff(m.body); v.close(); start({ ...x, by: x.t === 'quote' && !x.by ? m.author : x.by, msg: m.id }); }, image = app.run(async (m) => { const x = await get(m); v.close(); start({ t: 'photo', msg: m.id }, new File([x.file], 'chat.jpg', { type: x.file.type })); });
    const cell = (m) => h('button.im', { key: m.id, 'aria-label': m.author + ' ' + time.at(m.at), onclick: () => image(m) }, h('span', { keep: true, key: 'p', ref: (el) => queueMicrotask(() => { if (!el.isConnected || el.__on) return; el.__on = true; const io = new IntersectionObserver((es) => { if (!es.some((e) => e.isIntersecting)) return; io.disconnect(); get(m).then((x) => { if (el.isConnected) el.append(h('img', { src: x.url, alt: '' })); }, () => { if (el.isConnected) el.append(icon('image')); }); }, { rootMargin: '400px' }); io.observe(el); }) }));
    v.draw(() => { const g = got[tab]; return [h('div.top', { key: 'tab' }, segmented(TABS, tab, (k) => { tab = k; v.body.scrollTop = 0; v.redraw(); if (!got[k]?.ready) read(); }, { label: '挑哪一種' })),
      !g?.ready ? (error ? broken(error, read) : waiting('正在找…')) : !g.list.length ? empty({ icon: 'messages', title: NONE[tab], text: '從別的地方貼上也可以，回上一頁貼到下面。' })
        : tab === 'photo' ? h('div.pics', { key: 'pics' }, g.list.map(cell)) : h('div.clips-sheet', { key: 'said' }, g.list.map((m) => h('button.said', { key: m.id, onclick: () => pick(m) }, h('span.so-clip3', { 'data-no-hans': '' }, m.body), h('small', h('span', { 'data-no-hans': '' }, m.author), h('span', time.at(m.at)))))),
      g?.ready && g.more ? h('div.more', { key: 'more' }, btn('再往前找', app.run(read))) : null]; });
    read();
  });
}
