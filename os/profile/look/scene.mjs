// 一小段真的聊天：裝扮、主題工坊、主題卡片共用的預覽。氣泡和背景跟聊天室用同一份程式，看到什麼，聊天裡就是什麼。
//   const s = scene({ me, peer }); s.wear(裝扮); s.mode('chat'|'face'|'enter'|'pixel'); s.enter()；放進畫面的是 s.el
import { h, avatar, icon, nameOf } from '../../social/kit.mjs';
import { dress, preset, tint } from './bubbles.mjs';
import { backdrop } from './papers.mjs';
import { entrance, play } from './enters.mjs';
import { wornBy } from './frames.mjs';
import { pixel } from '../looks.mjs';

/** 對話：[誰（0 對方、1 我）, 說什麼]。主題卡片依編號挑一段，一整頁才不會都是同一句 */
export const LINES = [
  [[0, '你到哪裡了'], [1, '剛過橋，有人在賣烤地瓜，我買兩個回去'], [0, '好，水我先燒上']],
  [[0, '這本看完了嗎'], [1, '還剩最後一章，捨不得翻'], [0, '那先別告訴我']],
  [[0, '窗戶外面有月亮'], [1, '看到了，跟你那邊是同一個'], [0, '拍一張給我']],
  [[0, '明天要早起'], [1, '我六點叫你，早餐吃蛋餅'], [0, '加起司']],
  [[0, '雨好像停了'], [1, '那出門走走，順便去還書'], [0, '樓下等你']],
  [[0, '這首一直重播'], [1, '副歌進來那一下很好'], [0, '再聽一次']]
];
export const PEER = { nickname: '朋友' }, PLAIN = preset('plain');
const pick = (seed) => { let n = 0; for (const c of String(seed || '')) n = (n * 31 + c.charCodeAt(0)) >>> 0; return LINES[n % LINES.length]; };
const wear = (el, who, look, size) => { const f = look.frame; if (f?.m || f?.src) el.append(wornBy(who, f, size, { src: f.src })); return el; };

/** 一則：頭像＋氣泡 */
const line = (who, mine, text, cfg, look, size) => h('div.lo-msg', { class: mine && 'me' }, wear(avatar(who, size, { plain: true }), who, look, size), h('span.lo-bub', { ref: (el) => dress(el, cfg || PLAIN, { mine, seal: [...nameOf(who)].at(-1) }) }, text));
/** 小小一張不會動的（主題卡片、分享封面）。z：照真的大小畫好之後縮成幾倍；day：不管現在是不是晚上，都畫白天的樣子 */
export function still(look, { me, seed, lines = 3, size = 36, z = .5, day = false } = {}) {
  const el = tint(h('div.lo-still', { class: day && 'day', style: { '--z': z }, 'aria-hidden': 'true', 'data-audit': 'off' }, backdrop(look.bg, { z, day }), h('div.lo-sc-r', pick(seed).slice(0, lines).map(([who, text]) => line(who ? me : PEER, !!who, text, who ? look.bubble : look.them, who ? look : {}, size)))), look.acc);
  if (day) for (const n of [el, ...el.querySelectorAll('.sk-b')]) for (const [nite, noon] of [['--skn-', '--sk-'], ['--acn-', '--ac-']]) for (const k of ['bg', 'ink', 'line', 'soft', 'btn', 'acc']) { const c = n.style.getPropertyValue(noon + k); if (c) n.style.setProperty(nite + k, c); }
  return el;
}

/** 預覽有多大：0 手機、1 iPad 直的、2 iPad 橫的（左邊整片都是） */
const turn = matchMedia('(orientation: landscape)'), room = () => (!document.documentElement.classList.contains('wos-wide') ? 0 : turn.matches ? 2 : 1);
export function scene({ me, peer = PEER, long = false } = {}) {
  let look = {}, now = 'chat', walk = null, stuck = ''; const bgd = backdrop(null), front = h('div.lo-sc-in'), door = h('div.lo-sc-e'), type = h('div.lo-sc-t', { hidden: true, 'aria-hidden': 'true' }, h('span', '說點什麼'), h('i', icon('arrow-up'))), el = h('div.lo-sc', { data: { mode: now } }, bgd, front, door, type);
  const replay = () => { door.replaceChildren(); if (look.enter) play(door, look.enter, nameOf(me), 3000); };
  const draw = () => {
    const mine = nameOf(me), big = room(), face = [108, 132, 176][big], chat = () => h('div.lo-sc-r', { key: 'chat' }, (big > 1 && !long ? [...LINES[4], ...LINES[2], ...LINES[0]] : long ? [...LINES[4].slice(big ? 0 : 1), ...LINES[0]] : LINES[0]).map(([who, text]) => line(who ? me : peer, !!who, text, who ? look.bubble : look.them, who ? look : {}, 36)));
    walk?.stop(); walk = null; let view;
    if (now === 'face') view = [h('div.lo-sc-f', wear(avatar(me, face, { plain: true }), me, look, face)), h('div.lo-sc-r', line(me, false, '這樣好看嗎', look.bubble, look, 40))];   // 別人看到的我：頭像在左邊
    else if (now === 'pixel') { walk = look.pixel ? pixel(look.pixel, { scale: [4, 5, 8][big], play: 620, label: mine + '的像素小人' }) : null; view = h('div.lo-sc-p', walk, h('i')); }
    else if (now === 'enter') view = [look.enter ? h('div.lo-sc-d', entrance(look.enter, mine, { still: true })) : h('p.lo-sc-n', '不特別打招呼'), h('div.lo-sc-r', line(peer, false, LINES[4][2][1], look.them, {}, 36), line(me, true, LINES[4][1][1], look.bubble, look, 36))];
    else if (now === 'stk') view = h('div.lo-sc-r', line(peer, false, '猜我買了什麼', look.them, {}, 36), h('div.lo-msg.me', wear(avatar(me, 36, { plain: true }), me, look, 36), stuck ? h('img.lo-stk', { alt: '', src: stuck }) : h('span.lo-stk.none')));
    else view = chat();
    front.replaceChildren(...[].concat(view)); bgd.wear(look.bg || null); tint(el, look.acc);
  };
  const flip = () => { if (el.isConnected) draw(); else turn.removeEventListener('change', flip); }; turn.addEventListener('change', flip);
  return {
    el, front, get walker() { return walk; },
    wear(next, { quiet } = {}) { const said = JSON.stringify(look.enter) !== JSON.stringify(next.enter); look = next; draw(); if (now === 'enter' && said && !quiet) replay(); else if (now !== 'enter') door.replaceChildren(); return this; },
    mode(m) { if (m === now) return; now = m; el.dataset.mode = m; door.replaceChildren(); draw(); if (m === 'enter') replay(); },
    /** 挑主色的時候才放輸入列：送出鈕就是主色 */
    bar(on) { type.hidden = !on; el.classList.toggle('typing', on); },
    /** 表情包分頁：把這一張放進對話裡看 */
    stick(src) { if (stuck === src) return; stuck = src; if (now === 'stk') draw(); }, enter: replay
  };
}
