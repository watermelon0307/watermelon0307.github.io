// 賽博霓虹：一張深色的登機證。照片在掃描框裡，中間是三個字母的代碼，底下撕線與一整條條碼；霓虹只有撕線上那一條細線。
import { h, css } from '../../social/kit.mjs';
import { fit, widthOf } from '../render.mjs';
import { PURPOSES } from '../fields.mjs';
import { dateOf, digits, barcode, secs, at, art, line } from '../theme-kit.mjs';
await css(import.meta.url, './cyber.css');

/** 三個字母的代碼：羅馬字 → 帳號 → 用途 */
const code = (card, p) => { const s = [p.v('roman'), p.v('at'), p.name].map((x) => String(x).replace(/[^a-z]/gi, '')).find((x) => x.length >= 3); return (s || { oc: 'OCX', anime: 'ANI', game: 'GMR', creator: 'CRE', daily: 'DAY' }[card.purpose] || 'WMH').slice(0, 3).toUpperCase(); };
const plane = () => art('.cy-plane', '0 0 120 24', line('M0 12H44M76 12H120', { class: 'dash' }), line('M70 12l-18-7 4 7-4 7z'));
const target = () => art('.cy-scan', '0 0 132 132', line('M1 22V1H22M110 1h21v21M131 110v21h-21M22 131H1v-21'));
const empty = () => art('.cy-none', '0 0 132 132', line('M66 14a26 26 0 0 1 26 26v8a26 26 0 0 1-52 0v-8a26 26 0 0 1 26-26zM14 126c4-28 24-40 52-40s48 12 52 40'), line('M30 30h72M26 44h80M30 58h72M22 98h88M16 112h100', { class: 'lines' }));
const ROWS = [['座位', 'mbti'], ['時段', 'hours'], ['狀態', 'status'], ['語音', 'voice'], ['回覆', 'pace'], ['職業', 'job'], ['稱呼', 'call']];

export default {
  accent: '#58D5D9', papers: ['#0F1319', '#0F1319'], fixed: true,
  base: () => [h('i.cy-cut', { key: 'cut' }, h('i')), h('div.cy-grid', { key: 'g' })],
  build(card, p) {
    const face = p.portrait(), d = dateOf(card), id = at(p), no = digits(card.id, 10), cells = ROWS.filter(([, k]) => p.has(k)).slice(0, 2), size = fit(p.name, 312, 38, 17), two = widthOf(p.name) > 18, tags = p.tags('tags', { max: 5, pop: true });
    return {
      cover: [
        p.bg && h('div.cy-bg', { key: 'bg', style: { '--dim': p.dim } }, p.shot(p.bg, { key: 'b' + p.bg })), this.base(),
        h('p.cy-top', { key: 'top' }, h('b', '登機證'), h('span', { 'data-no-hans': '' }, 'WM ' + no.slice(0, 4)), h('span.kind', PURPOSES[card.purpose]?.t || '自訂')),
        h('div.cy-route', { key: 'rt' }, h('div', h('small', '出發'), h('b', { 'data-no-hans': '' }, code(card, p))), plane(), h('div', h('small', '抵達'), h('b', { 'data-no-hans': '' }, 'YOU'))),
        h('div.cy-face', { key: 'fc', class: card.look?.frame && 'fr' }, face || empty(), target()),
        h('dl.cy-cells', { key: 'ce' }, [['日期', d ? d.t.slice(1).join('.') : '—'], ['登機門', no.slice(4, 6)], ...cells.map(([t, k]) => [t, p.v(k), k]), ...(cells.length < 2 ? [['航程', '單程'], ['行李', '不限']].slice(cells.length) : [])].map(([t, v, k]) => h('div', { key: t, data: { k } }, h('dt', t), h('dd', { 'data-no-hans': k === 'mbti' ? '' : null, class: widthOf(v) > 3.2 && 'sm' }, v)))),
        h('div.cy-name', { key: 'nm' }, h('small', '旅客'), h('b.nm', { 'data-no-hans': '', class: two && 'two', data: { k: 'name' }, style: { fontSize: size + 'px' } }, p.name)),
        h('div.cy-stub', { key: 'st', class: widthOf(p.v('line')) > 22 && 'long' }, p.text('line', 'p.ln'), tags, h('div.code', barcode(card.id, 312, 40), h('p', h('span', { 'data-no-hans': '' }, no), id && p.raw('at', 'span', id)))),
        p.pop('tags')
      ],
      inside: [secs(p, (b, i) => [h('i', { 'data-no-hans': '', 'aria-hidden': 'true' }, '>'), h('span', b.title), h('small', { 'data-no-hans': '', 'aria-hidden': 'true' }, String(i + 1).padStart(3, '0'))]), h('p.cy-end', { key: 'end', 'data-no-hans': '', 'aria-hidden': 'true' }, '_')]
    };
  }
};
