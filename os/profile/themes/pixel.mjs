// 像素遊戲：掌機畫面停在「你遇見了這個人」的那一格。上面是體力條，中間是人像視窗與選單，底下是對話框。
// 字、人像、夜景都是真的像素格（一格＝2 px，整數倍放大）；照片會自動變成像素畫，沒有照片就換一隻霧靈站在那裡。
import { h, css } from '../../social/kit.mjs';
import { widthOf } from '../render.mjs';
import { pxText, pxPhoto, pxPix } from '../pxkit.mjs';
import { secs, at } from '../theme-kit.mjs';
import { Pix, hex, lch, toLch, seeded, sprite } from '../../mini/pix.mjs';
await css(import.meta.url, './pixel.css');

const U = 2, HEAD = sprite(['kk..kk.', 'kaakaak', 'kabaaak', 'kaaaaak', '.kaaak.', '..kak..', '...k...'], { k: hex('#1a1626'), a: hex('#e8606b'), b: hex('#ffd9d6') });
const OFF = HEAD.tint((c) => (c === hex('#1a1626') ? c : hex('#4a4560')));
const hue = (acc) => toLch(hex(acc))[2], css6 = (c) => '#' + [c & 255, c >> 8 & 255, c >> 16 & 255].map((v) => v.toString(16).padStart(2, '0')).join('');
/** 夜景：抖色的天空、月亮、兩層山、一間亮著燈的小屋。顏色從主色算 */
function scene(acc, seed) {
  const W = 220, H = 293, p = new Pix(W, H), a = hue(acc), rnd = seeded(seed), sky = [.2, .245, .3, .37, .46, .56].map((l, i) => lch(l, .07 + i * .008, a + (i - 2) * 7)), B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < H; y++) { const v = Math.min(4.999, y / 176 * 5), k = Math.floor(v); for (let x = 0; x < W; x++) p.d[y * W + x] = v - k > (B[(y % 4) * 4 + x % 4] + .5) / 16 ? sky[k + 1] : sky[k]; }
  const star = lch(.93, .03, 95); for (let i = 0; i < 46; i++) { const x = rnd() * W, y = rnd() * 104; p.set(x, y, star); if (i % 9 === 0) { p.set(x - 1, y, sky[4]).set(x + 1, y, sky[4]).set(x, y - 1, sky[4]).set(x, y + 1, sky[4]); } }
  const mx = 158, my = 34; for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) if (x * x + y * y < 104 && (x - 5) ** 2 + (y + 3) ** 2 > 84) p.set(mx + x, my + y, star);
  const hill = (base, amp, col, f) => { for (let x = 0; x < W; x++) { const y = Math.round(base + Math.sin(x / f) * amp + Math.sin(x / (f * .37) + 2) * amp * .35); for (let j = y; j < H; j++) p.d[j * W + x] = col; } };
  hill(138, 9, lch(.31, .06, a + 6), 26); hill(158, 6, lch(.23, .05, a), 19); hill(172, 3, lch(.17, .035, a - 6), 40);
  const dark = lch(.12, .03, a), warm = lch(.86, .13, 82); p.rect(24, 153, 17, 14, dark); for (let i = 0; i < 6; i++) p.rect(22 + i * 1.8, 152 - i, 21 - i * 3.6, 1, dark); p.rect(28, 157, 4, 4, warm).rect(36, 157, 2, 4, warm);
  return p;
}
const cursor = () => pxPix(sprite(['a....', 'aa...', 'aaa..', 'aaaa.', 'aaa..', 'aa...', 'a....'], { a: 0xFFFFFFFF }), U, 'cur', 'cur');
/** 體力條：從「屬性」拿前兩項；沒有就是滿的五顆心 */
const hud = (p) => { const l = (p.list('stats').length ? p.list('stats') : p.list('bars')).slice(0, 2); return h('div.px-hud', { key: 'hud' }, h('span.hearts', [0, 1, 2, 3, 4].map((i) => pxPix(!l.length || i < Math.max(1, Math.round((+l[0].v || 0) / 20)) ? HEAD : OFF, U, '', 'h' + i))), l[1] && h('span.gauge', h('i', { style: { transform: 'scaleX(' + Math.round(Math.max(0, Math.min(100, +l[1].v || 0)) / 10) / 10 + ')' } }))); };

export default {
  accent: '#6E7FC9', papers: ['#1B1830', '#1B1830'],
  base(card) { const acc = /^#[0-9a-f]{6}$/i.test(card.look?.accent || '') ? card.look.accent : this.accent; return [pxPix(scene(acc, 'n'), U, 'px-bg', 'sc' + acc)]; },
  build(card, p) {
    const line = p.v('line'), id = at(p), tags = p.list('tags').slice(0, 4), n = widthOf(p.name), size = n <= 5 ? 17 : n <= 9 ? 14 : 12, bg = p.bg ? pxPhoto(p.st && import('../../social/media.mjs').then((m) => m.mediaURL(p.bg)), 110, { hh: 147, unit: 4, levels: 6, key: 'bg' + p.bg, cls: 'px-bg' }) : null; if (bg) p.hold(bg.wait);
    let body; if (p.hasFace && card.look?.frame) body = h('div.fr', { key: 'fr' }, p.portrait()); else if (p.hasFace) { const x = pxPhoto(p.faceURL(), 64, { hh: 80, unit: U, key: 'face' + (p.v('avatar')?.img || String(card.owner?.avatar || '').length) }); p.hold(x.wait); body = x.el; } else body = h('span.mist', { key: 'mist', keep: true, ref: (el) => { if (el.dataset.on) return; el.dataset.on = 1; const w = import('../../mini/pet-draw.mjs').then((m) => el.append(pxPix(m.petBust({ sp: 'mist', coat: 0, stage: 2 }, 'happy'), U * 2))); p.hold(w); } });
    const said = line || '……你好。', big = widthOf(said) <= 19, words = pxText(said, { size: big ? 14 : 12, color: '#ffffff', unit: U, wide: 146, lines: big ? 2 : 3, lead: 1.42 });
    return {
      cover: [
        bg ? bg.el : this.base(card), hud(p),
        h('div.px-mid', { key: 'mid' }, h('div.px-win.face', { data: { k: 'avatar' } }, body), tags.length > 0 && h('div.px-win.menu', { data: { k: 'tags' } }, tags.map((x, i) => { const t = pxText(x.t, { size: 12, color: i ? '#c9c6e2' : '#ffffff', unit: U, wide: 60 }); return x.n && p.live ? h('button', { key: i, onclick: () => p.flip('tags', i) }, !i && cursor(), t) : h('span', { key: i }, !i && cursor(), t); }))),
        h('div.px-win.talk', { key: 'talk' }, h('b.who', { data: { k: 'name' } }, pxText(p.name, { size, color: '#1b1830', unit: U, wide: 134, weight: 700 })), h('p', { data: { k: 'line' } }, words), h('i.next', pxPix(sprite(['aaaaaaa', '.aaaaa.', '..aaa..', '...a...'], { a: 0xFFFFFFFF }), U, '', 'nx'))),
        p.pop('tags')
      ],
      inside: [id && h('p.px-id', { key: 'id', data: { k: 'at' } }, pxText(id, { size: 12, color: '#c9c6e2', unit: U, wide: 158 })), secs(p, (b) => pxText(b.title, { size: 13, color: '#ffffff', unit: U, wide: 150 }))]
    };
  }
};
