// 信箋：直行的信紙，從右邊寫到左邊，最後署名、蓋一方名章；照片印成雕版郵票貼在左上角。數字照直書的寫法用國字。
import { h } from '../../social/kit.mjs';
import { tallTitle, inked, tate, sealText, cnDate, cnNum } from './parts.mjs';
import { spaced, daysText, plain } from './words.mjs';
const said = (f) => (f.k === 'bar' ? f.v.t + '　' + cnNum(f.v.n) + (f.v.of ? '／' + cnNum(f.v.of) : '') + f.v.u : f.k === 'when' ? daysText(f.v.d) + (f.v.a === 0 && f.v.b === 24 ? '　全天' : '　' + cnNum(f.v.a) + '時至' + (f.v.b > 24 ? '凌晨' + cnNum(f.v.b - 24) : cnNum(f.v.b)) + '時') : plain(f));
const seal = (k) => { const t = sealText(k.name); return h('span.pc-le-seal', { class: 'n' + t.length, 'aria-hidden': 'true', 'data-no-hans': '' }, t.map((c) => h('i', c))); };
export default {
  id: 'letter', name: '信箋',
  sizes: [[480, 16], [480, 15], [480, 14.2], [480, 13.4], [540, 13.4], [600, 13], [660, 12.5], [720, 12]],
  tune: (f) => { const pit = Math.round(f * 1.9); return { pit, pw: Math.floor(214 / pit) * pit }; },   // 一行的寬度，和右邊放得下幾行
  inks: {
    zhu: ['朱絲', { p: '#FBF5E8', i: '#2C221B', s: '#A23A26', a: '#B8371F', r: '#DFA593' }],
    indigo: ['藍格', { p: '#F3F5F4', i: '#1C2533', s: '#2E527F', a: '#B8371F', r: '#A9BDD6' }],
    green: ['綠格', { p: '#F4F5E9', i: '#1F2A22', s: '#2C6847', a: '#B8371F', r: '#A9C7AE' }],
    pink: ['胭脂', { p: '#FBEAE8', i: '#37191F', s: '#99385A', a: '#A9284B', r: '#E3B1BB' }],
    sulfur: ['黃檗', { p: '#F2E0A8', i: '#33240F', s: '#80400F', a: '#A6301A', r: '#D2B268' }],
    grey: ['素箋', { p: '#ECEBE7', i: '#232323', s: '#5B5954', a: '#A8331F', r: '#C6C3BA' }],
    ink: ['泥金', { p: '#1F2A3C', i: '#F0E6CE', s: '#D9B871', a: '#D8553B', r: '#4F5B6E' }]
  },
  draw: (k) => { const run = k.fields.length > 7 || k.fields.some((f) => plain(f).length > 30); return [   // 寫得多就接著寫下去，不再一項一行
    h('div.pc-le-frame',
      h('div.pc-le-page.pc-tall', { 'data-fit': '', class: run && 'run' },
        k.line && h('div.pc-le-line', { 'data-part': 'line', 'aria-label': k.line, 'data-no-hans': '' }, tate(k.line)),
        k.fields.map((f) => h('div.pc-le-f', { class: 'k-' + f.k, 'data-part': 'f:' + f.i, 'aria-label': f.l + '：' + plain(f), 'data-link': f.k === 'link' ? f.v.u : null, 'data-no-hans': '' }, h('span.pc-l', tate(f.l)), tate(said(f)))),
        h('div.pc-le-date', tate(cnDate(k)))),
      h('div.pc-le-sign', h('div.pc-le-who', tallTitle(k, 'pc-le-t', [44, 20, 1]), k.alt && h('div.pc-le-alt', { 'data-part': 'alt', 'data-no-hans': '' }, k.alt)), seal(k)),
      inked(k, 'pc-le-stamp', { mode: 'line', dark: '--s', light: '--p', pitch: 1.5, mid: .56 })),
    k.code && h('div.pc-le-code', { 'data-part': 'code' }, spaced(k.code))];
  }
};
