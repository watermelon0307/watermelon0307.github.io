// 互動：誰留下東西、留言、回覆、提到我。打開就算看過；這次才看到的排在前面。
import { h, avatar, broken, empty, waiting, name, nameOf, pic, time, css } from '../social/kit.mjs';
import { rpc, watch } from '../social/net.mjs';
import { faces, mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { thing, THINGS } from './react.mjs';
import * as S from './store.mjs';

const WORD = { comment: '留言', reply: '回覆你', mention: '提到你' };

export async function openNotes(stage) {
  await css(import.meta.url, './moments.css');
  return stage.push((v) => {
    let list = null, next = null, miss = null, busy = false; const fresh = new Set();
    v.title('互動'); v.el.classList.add('mo-notes');
    async function read(before) {
      if (busy) return; busy = true;
      try {
        const r = await rpc('moment_notes', { p_before: before || null, p_known: await faces.known() }); await S.take({ people: r.people }); if (!v.alive) return;
        for (const x of r.list) if (x.fresh) fresh.add(x.id);   // 讀過一次伺服器就當作看過了，這一頁自己記得哪些是新的
        list = before ? [...list, ...r.list.filter((x) => !list.some((y) => y.id === x.id))] : r.list; next = r.next || null; miss = null; S.seen('notes');
      } catch (e) { if (!v.alive) return; miss = e; if (list) stage.fail(e); } finally { busy = false; }
      v.redraw(); eye.unobserve(tail); if (next && !miss) eye.observe(tail);
    }
    const tail = h('div', { key: 'tail', style: { height: '1px' } }), eye = new IntersectionObserver((es) => { if (next && es.some((x) => x.isIntersecting)) read(next); }, { root: v.body, rootMargin: '0px 0px 800px' });
    const thumb = (m) => (m.pic ? pic(() => mediaURL(m.pic), { key: m.pic, class: 'm' }) : h('span.m.w', { 'data-no-hans': '' }, m.text || { voice: '語音', video: '影片', photo: '照片', mood: '心情', poll: '投票' }[m.kind] || '動態'));
    const line = (x) => {
      const p = S.person(x.who);
      return h('button.mo-note', { key: x.id, onclick: () => go(stage, 'moment', { id: x.moment.id, comment: x.comment }) }, h('span.f', avatar(p, 44), x.react && thing(x.react, 24)),
        h('span.x', h('span.t', name(nameOf(p), { class: 'n' }), x.react ? '留下' + THINGS[x.react][1] : WORD[x.kind]), x.text && h('span.q', { 'data-no-hans': '' }, x.text), h('time', { datetime: x.at }, time.ago(x.at))), thumb(x.moment));
    };
    const part = (title, some) => some.length > 0 && h('section', { key: title }, h('h2.mo-cut', title), some.map(line));
    v.draw(() => {
      if (!list) return miss ? broken(miss, () => read()) : waiting();
      if (!list.length) return empty({ icon: 'bell', title: '還沒有互動', text: '有人留言、回應或提到你，會出現在這裡。' });
      const news = list.filter((x) => fresh.has(x.id)); return [part('新的', news), part(news.length ? '之前' : '最近', list.filter((x) => !fresh.has(x.id))), tail];
    });
    read(); v.on(watch(['moment'], async () => { if (!list || v.body.scrollTop < 40) await read(); })).on(() => eye.disconnect());
  });
}
