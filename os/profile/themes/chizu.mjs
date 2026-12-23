// 芝芝奶油：一張乾淨的表單。深色卡片、細線外框、標籤在欄位上方；起司黃只有兩處——正在填的那一格（名字）和選中的標籤。
import { h, icon, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { PURPOSES } from '../fields.mjs';
import { secs, at } from '../theme-kit.mjs';
await css(import.meta.url, './chizu.css');

const GLYPH = { about: 'align-left', facts: 'list', traits: 'smile', now: 'clock', bars: 'sliders', like: 'heart', works: 'film', oshi: 'star', make: 'feather', oc: 'user', art: 'image', folio: 'layers', song: 'music', seek: 'users', bounds: 'shield', quote: 'quote', qa: 'message', resume: 'history', games: 'gamepad', chars: 'sparkles', talk: 'mic', links: 'link', hero: 'bookmark' };

export default {
  accent: '#F0C75E', papers: ['#1E1D1F', '#1E1D1F'], fixed: true,
  base: () => [h('div.cz-card', { key: 'c' })],
  build(card, p) {
    const face = p.portrait(), id = at(p), tags = p.tags('tags', { max: 6, pop: true }), size = fit(p.name, 246, 28, 16), status = p.v('status');
    return {
      cover: [
        p.bg && h('div.cz-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })),
        h('div.cz-card', { key: 'c', class: !tags && !status && 'few' },
          h('div.cz-head', h('div.av', { class: card.look?.frame && 'fr' }, face || h('span.none', { 'aria-hidden': 'true', 'data-no-hans': '' }, [...p.name][0])), h('div.t', h('p', PURPOSES[card.purpose]?.t || '自訂'), id && p.raw('at', 'small', id)), icon('pencil', 18)),
          h('div.cz-f.on', h('small', '名字'), h('div.box', h('b.nm', { 'data-no-hans': '', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name), p.has('roman') && widthOf(p.name) * size < 150 && p.raw('roman', 'span.ro'))),
          p.has('line') && h('div.cz-f', h('small', '一句話'), h('div.box', p.text('line', 'p.ln'))),
          tags && h('div.cz-f.tg', { class: widthOf(p.v('line')) > 17 && 'one' }, h('small', '標籤'), tags),
          !tags && !p.has('line') && h('div.cz-f', h('small', '一句話'), h('div.box.none', '還在想')),
          status && h('div.cz-foot', icon('smile', 17), h('span', { data: { k: 'status' } }, status))),
        p.pop('tags')
      ],
      inside: [secs(p, (b) => [icon(GLYPH[b.key] || 'circle', 17), h('span', b.title)])]
    };
  }
};
