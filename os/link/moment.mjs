// 聊天裡的動態卡片：名字、一句話、一張小圖都是伺服器查的；點了在聊天上面打開那一則。
import { h, css, name } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';
await css(import.meta.url, './moment.css');
const KIND = { image: '照片', video: '影片', voice: '語音', music: '音樂', mood: '心情', game: '遊戲成績', oc: '原創角色', progress: '創作進度', article: '文章', poll: '投票', ask: '問答', anon: '匿名提問', joint: '共同動態', year: '年度回顧' };
export default function (X) {
  X.card('card:moment', (m) => {
    const c = m.meta.card || {}, who = c.name || ''; if (!who) return h('div.lm-card', { 'data-menu': '1' }, h('span.t', h('b', String(m.body || '').replace(/^\[動態\]\s*/, '') || '動態')));
    const pic = c.pic && h('span.p', h('img', { alt: '', ref: (el) => { if (el.__on) return; el.__on = 1; mediaURL(c.pic).then((u) => { el.src = u; }, () => el.parentNode?.remove()); } }));
    return h('button.lm-card', { 'data-menu': '1', class: c.type === 'article' && 'wide', 'aria-label': who + '的動態', onclick: () => { if (!m.id) return; X.setPanel(''); X.over.open((stage) => go(stage, 'moment', { id: c.id, msg: m.id })); } },
      pic, h('span.t', h('b', c.line || name(who)), h('small', name(who))), h('span.end', KIND[c.type] || '動態'));
  });
}
