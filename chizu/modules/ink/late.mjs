// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { matchInk, matchInkPage, inkTo } from './words.mjs';

const S = { type: 'string' }, load = () => import('./tools.mjs'), id = { ...S, description: '手寫筆記的 id；沒給就是現在打開的那一本' };
const PAPER = { ...S, enum: ['line', 'blank', 'grid', 'dot', 'cornell', 'staff', 'plan'], description: '橫線、空白、方格、點陣、康乃爾、五線譜、一天的計畫' };
const tool = (name, title, desc, perm, properties, more = {}) => ({ name, title, desc, perm, icon: 'pen-line', params: { type: 'object', properties }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });
// 「把手寫轉成文字」「把這頁手寫變成心智圖」：哪一本由工具自己找（現在打開的，或最近寫的那一本）。
// 說了「這頁」「這本」就帶 scope；沒說的，工具看現在是不是正開著這一本，開著就是眼前這一頁
const to = (what) => (text) => { const r = inkTo(text); return r?.what === what ? { args: r.scope ? { scope: r.scope } : {}, score: 0.9 } : null; };
const SCOPE = { ...S, enum: ['page', 'book'], description: 'page＝現在看到的那一頁，book＝整本。使用者說「這頁」「整本」時才給' };

export const tools = [
  tool('create_ink_note', '開一本手寫', '開一本新的手寫筆記並打開它。可以指定紙和標題，也可以先把幾行字打在紙上。', 'create', { title: S, paper: PAPER, shape: { ...S, enum: ['a4', 'wide', 'endless'], description: '一頁一頁、橫的、無限長' }, text: { ...S, description: '先打在紙上的字，可以好幾行' } }, { match: matchInk, brief: (a) => `開一本手寫${a.title ? `「${a.title}」` : ''}` }),
  tool('add_ink_page', '手寫本加一頁', '在一本手寫筆記的最後面加空白頁。', 'create', { id, paper: PAPER, count: { type: 'integer', minimum: 1, maximum: 20 } }, { match: matchInkPage, brief: (a) => `手寫本加 ${a.count || 1} 頁` }),
  tool('ink_to_text', '手寫變成文字', '把一本手寫筆記裡的字讀出來。要有裝置的手寫辨識或看得懂圖的 AI。只讀，不改原本的手寫。', 'read', { id, page: { type: 'integer', minimum: 1, description: '第幾頁。沒給時：正開著這一本就是現在看到的那一頁，沒開著就全部' }, scope: SCOPE }, { match: to('text'), brief: (a) => (a.scope === 'book' ? '讀出整本手寫的字' : a.scope === 'page' ? '讀出這一頁手寫的字' : '讀出手寫的字') }),
  tool('ink_to_mindmap', '手寫變成心智圖', '把手寫頁上圈起來的想法和連線變成一張心智圖筆記。原本的手寫不動。', 'create', { id, page: { type: 'integer', minimum: 1, description: '第幾頁。沒給時：正開著這一本就是現在看到的那一頁，沒開著就第一頁' }, scope: SCOPE }, { icon: 'network', match: to('mindmap'), brief: (a) => (a.scope === 'page' ? '把這一頁手寫的圈圈和線變成心智圖' : '把手寫的圈圈和線變成心智圖') })
];
