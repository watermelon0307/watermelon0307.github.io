// 劇本的格式：一行是什麼（場景、動作、角色、對白…）、按 Enter 接下去是什麼、從內容算出場景表、台詞統計與時間。純函式。
import { inlineText, newBlockId } from '../../../fmt/blocks.mjs';
import { countText } from '../count.mjs';

export const LINE = {
  's-scene': { name: '場景', ph: '內景 客廳 夜' }, 's-action': { name: '動作', ph: '看得到、聽得到的事' }, 's-char': { name: '角色', ph: '誰說話' }, 's-paren': { name: '括號', ph: '語氣或小動作' },
  's-line': { name: '對白', ph: '說了什麼' }, 's-trans': { name: '轉場', ph: '切至' }, 's-cue': { name: '音效', ph: '聽到什麼' }, 's-music': { name: '音樂', ph: '什麼音樂、淡入或淡出' },
  's-page': { name: '頁', ph: '這一頁的重點，可以不寫' }, 's-panel': { name: '格', ph: '這一格畫什麼' }, 's-cap': { name: '旁白框', ph: '旁白' }, 's-sfx': { name: '狀聲詞', ph: '碰、沙沙' }
};
export const STYLES = [
  { id: 'film', name: '影視', icon: 'clapperboard', part: '集', sub: '場景、動作、對白', lines: ['s-action', 's-char', 's-line', 's-paren', 's-trans', 's-scene'], first: 's-scene' },
  { id: 'stage', name: '舞台劇', icon: 'drama', part: '幕', sub: '場次、舞台指示、台詞', lines: ['s-action', 's-char', 's-line', 's-paren', 's-cue', 's-scene'], first: 's-scene', names: { 's-action': '舞台指示', 's-cue': '燈光音效', 's-scene': '場' }, ph: { 's-scene': '第一場 客廳', 's-cue': '燈漸暗' } },
  { id: 'comic', name: '漫畫', icon: 'book-image', part: '話', sub: '頁、格、對白', lines: ['s-panel', 's-char', 's-line', 's-cap', 's-sfx', 's-page'], first: 's-page' },
  { id: 'radio', name: '廣播劇', icon: 'radio', part: '集', sub: '音效、音樂、對白', lines: ['s-char', 's-line', 's-paren', 's-cue', 's-music', 's-scene'], first: 's-scene', ph: { 's-scene': '場景：雨夜的車站' } },
  { id: 'short', name: '短影片', icon: 'smartphone', part: '支', sub: '秒數、畫面、旁白', lines: [] }
];
export const styleOf = (id) => STYLES.find((s) => s.id === id) || STYLES[0];
export const lineName = (style, type) => styleOf(style).names?.[type] || LINE[type]?.name || '';
export const lineHint = (style, type) => styleOf(style).ph?.[type] || LINE[type]?.ph || '';
export const isLine = (type) => !!LINE[type];

// Enter：寫完一行接什麼；空的一行再按一次就換成更大的單位
const NEXT = { 's-scene': 's-action', 's-action': 's-action', 's-char': 's-line', 's-paren': 's-line', 's-line': 's-char', 's-trans': 's-scene', 's-cue': 's-action', 's-music': 's-char', 's-page': 's-panel', 's-panel': 's-char', 's-cap': 's-char', 's-sfx': 's-char' };
const EMPTY = { 's-scene': 's-action', 's-action': 's-scene', 's-char': 's-action', 's-paren': 's-line', 's-line': 's-action', 's-trans': 's-scene', 's-cue': 's-action', 's-music': 's-scene', 's-page': 's-panel', 's-panel': 's-page', 's-cap': 's-panel', 's-sfx': 's-panel' };
const PER = { comic: { empty: { 's-char': 's-panel', 's-line': 's-panel' } }, radio: { next: { 's-scene': 's-cue', 's-cue': 's-char' }, empty: { 's-char': 's-cue', 's-line': 's-cue', 's-cue': 's-scene' } } };
export function afterEnter(style, type, empty) { const way = empty ? 'empty' : 'next', to = PER[style]?.[way]?.[type] || (empty ? EMPTY : NEXT)[type]; return to || styleOf(style).lines[0]; }
export function cycle(style, type, dir = 1) { const l = styleOf(style).lines, i = l.indexOf(type); return l[(i < 0 ? 0 : i + dir + l.length) % l.length]; }

export const lineOf = (type, content = '') => ({ id: newBlockId(), type, content, indent: 0 });
/** 開新的一集時先放好第一行 */
export const starter = (style) => (style === 'comic' ? [lineOf('s-page'), lineOf('s-panel')] : [lineOf(styleOf(style).first || 's-action')]);
export const newShot = (d) => ({ id: newBlockId(), sec: 3, view: '', say: '', cap: '', ...d });

/** 角色名後面的 (V.O.)、（畫外音）不算名字 */
export const whoOf = (text) => inlineText(text || '').replace(/[（(][^）)]*[）)]/g, '').replace(/[\^：:]\s*$/, '').trim();
const IN = /^(內外景|內景|外景|內|外|INT\.?\/EXT\.?|INT\.?|EXT\.?|EST\.?|I\/E\.?)[\s.．、：:]*/i, TIME = /[\s\-–—,，/／·・]*(清晨|早晨|早上|上午|中午|下午|傍晚|黃昏|晚上|深夜|凌晨|連續|同時|稍後|日|夜|晨|昏|DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|LATER|CONTINUOUS)\s*$/i;
/** 「內景 客廳 夜」→ { where:'內景', place:'客廳', time:'夜' } */
export function readScene(text) {
  let t = inlineText(text || '').replace(/^\s*(?:第[0-9零一二三四五六七八九十百]+[場景幕]|S?\d+[.、．])\s*/i, '').trim(); const a = IN.exec(t), b = TIME.exec(t);
  if (b) t = t.slice(0, b.index); const tail = /[\s]+(內外景|內景|外景|內|外)$/.exec(t); if (!a && tail) t = t.slice(0, tail.index);
  return { where: a ? a[1] : tail ? tail[1] : '', place: (a ? t.slice(a[0].length) : t).trim(), time: b ? b[1] : '' };
}
const chars = (b) => countText(inlineText(b.content || '')).bare;
// 一分鐘念多少字。動作用看的，比念台詞快
export const RATE = 230;
function secondsOf(b, n, rate) { switch (b.type) { case 's-line': case 's-cap': return n / (rate / 60); case 's-action': return n / 6; case 's-scene': return 2; case 's-cue': return n ? 3 : 0; case 's-music': return n ? 5 : 0; case 's-trans': return 1; default: return 0; } }
/** 場景表：[{ id, no, title, where, place, time, cast:[名字], lines, chars, sec }]。漫畫的一「場」是一頁 */
export function scenesOf(blocks, style = 'film', rate = RATE) {
  const cut = style === 'comic' ? 's-page' : 's-scene', out = []; let now = null, who = '';
  const open = (b) => { now = { id: b?.id || null, no: out.length + 1, title: b ? inlineText(b.content || '') : '', ...(b && cut === 's-scene' ? readScene(b.content) : { where: '', place: '', time: '' }), cast: [], lines: 0, chars: 0, sec: 0, panels: 0 }; out.push(now); };
  for (const b of blocks || []) {
    if (b.type === cut) open(b); else if (!now) { if (!(b.content || '').trim()) continue; open(null); now.id = b.id; }
    const n = chars(b); now.sec += secondsOf(b, n, rate);
    if (b.type === 's-char') { who = whoOf(b.content); if (who && !now.cast.includes(who)) now.cast.push(who); } else if (b.type === 's-line') { if (n) now.lines++; now.chars += n; } else if (b.type === 's-panel') now.panels++;
  }
  return out;
}
/** 每個角色說了多少：[{ name, lines, chars, share, scenes }]，多的在前面 */
export function castOf(blocks, style = 'film') {
  const cut = style === 'comic' ? 's-page' : 's-scene', by = new Map(); let who = '', scene = 0, all = 0;
  for (const b of blocks || []) {
    if (b.type === cut) { scene++; who = ''; } else if (b.type === 's-char') { who = whoOf(b.content); if (who) { if (!by.has(who)) by.set(who, { name: who, lines: 0, chars: 0, scenes: new Set() }); by.get(who).scenes.add(scene); } }
    else if (b.type === 's-line' && who) { const n = chars(b); if (n) { by.get(who).lines++; by.get(who).chars += n; all += n; } }
  }
  return [...by.values()].map((c) => ({ ...c, scenes: c.scenes.size, share: all ? c.chars / all : 0 })).sort((a, b) => b.chars - a.chars || b.lines - a.lines);
}
export const placesOf = (blocks) => [...new Set((blocks || []).filter((b) => b.type === 's-scene').map((b) => readScene(b.content).place).filter(Boolean))];
export const lengthOf = (blocks, rate = RATE) => (blocks || []).reduce((s, b) => s + secondsOf(b, chars(b), rate), 0);
/** 讀劇的順序：[{ id, who, note, text, kind:'line'|'say' }]，who 是空的由旁白念 */
export function speechOf(blocks) {
  const out = []; let who = '', note = '';
  for (const b of blocks || []) {
    const text = inlineText(b.content || '').trim();
    if (b.type === 's-char') { who = whoOf(b.content); note = ''; continue; }
    if (b.type === 's-paren') { note = text.replace(/^[（(]|[）)]$/g, ''); continue; }
    if (!text) continue;
    if (b.type === 's-line') { out.push({ id: b.id, who, note, text, kind: 'line' }); note = ''; } else { who = ''; out.push({ id: b.id, who: '', note: '', text, kind: 'say' }); }
  }
  return out;
}
// ── 短影片 ──
export const shotTime = (shots) => (shots || []).reduce((s, x) => s + (+x.sec || 0), 0);
/** 這個鏡頭的旁白念完要幾秒 */
export const sayTime = (shot, rate = RATE) => Math.round(countText(shot?.say || '').bare / (rate / 60) * 10) / 10;

// ── 變成一般的區塊：匯出、預覽、看差異用 ──
const P = (content, more) => ({ id: newBlockId(), type: 'paragraph', content, indent: 0, ...more });
/** layout：'tw'（△ 動作、角色：對白）｜'us'（角色與對白內縮，像 Final Draft） */
export function toBlocks(blocks, { style = 'film', layout = 'tw', numbers = true, shots } = {}) {
  if (style === 'short') { const rows = (shots || []).map((s, i) => [String(i + 1), (+s.sec || 0) + ' 秒', s.view || '', s.say || '', s.cap || '']); return [{ id: newBlockId(), type: 'table', content: '', indent: 0, header: true, rows: [['鏡頭', '時間', '畫面', '旁白', '字幕'], ...rows], align: [], widths: [] }]; }
  const out = []; let scene = 0, page = 0, panel = 0, who = '', note = '';
  const speak = (text) => { out.push(P(`**${who || '（沒有寫角色）'}**：${note ? `（${note}）` : ''}${text}`)); note = ''; };
  for (const b of blocks || []) {
    const t = (b.content || '').trim(), head = (level, text) => out.push({ ...P(text), id: b.id, type: 'heading', level });
    if (b.type === 's-scene') head(3, `${numbers ? `${++scene}. ` : ''}${t || '場景'}`);
    else if (b.type === 's-page') { page++; panel = 0; head(3, `第 ${page} 頁${t ? '　' + t : ''}`); }
    else if (b.type === 's-panel') out.push(P(`**第 ${++panel} 格**　${t}`));
    else if (b.type === 's-char') { who = t; note = ''; if (layout === 'us' && t) out.push(P(`**${t}**`, { align: 'center' })); }
    else if (b.type === 's-paren') { note = t.replace(/^[（(]|[）)]$/g, ''); if (layout === 'us' && t) out.push(P(`（${note}）`, { align: 'center' })); }
    else if (!t && isLine(b.type)) continue;
    else if (b.type === 's-line') { if (layout === 'us') out.push(P(t, { indent: 3 })); else speak(t); }
    else if (b.type === 's-action') out.push(P(layout === 'tw' ? `△ ${t}` : t));
    else if (b.type === 's-trans') out.push(P(t, { align: 'right' }));
    else if (b.type === 's-cue' || b.type === 's-music' || b.type === 's-sfx' || b.type === 's-cap') out.push(P(`【${lineName(style, b.type)}】${t}`));
    else out.push(b);
  }
  return out;
}
