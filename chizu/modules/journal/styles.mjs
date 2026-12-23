// 八種風格。每一種有自己的紙、字、墨色、膠帶、印章和相框；版型在 layouts/，一種風格一個檔。
// 這裡的顏色是「印在紙上的顏色」，不跟著介面主題或日夜變。
import { settings } from '../../core/settings.mjs';
import { ensureFont, userFonts, fontOf } from '../../core/fonts.mjs';

const TC = "'Noto Sans TC','PingFang TC','Noto Sans CJK TC','Microsoft JhengHei',sans-serif", HAND = "'Iansui','Noto Sans TC','PingFang TC',sans-serif", ROUND = "'Huninn','Noto Sans TC','PingFang TC',sans-serif", SONG = "'Songti TC','Noto Serif TC','Noto Serif CJK TC','Source Han Serif TC',serif";
// 紙上可以用的字。en：英數字的長相，zh：遇到中文時接哪一套（core/fonts.mjs 的 id）
export const FACES = [
  { id: 'hand', name: '芫荽手寫', zh: 'hand', stack: HAND },
  { id: 'round', name: '粉圓', zh: 'round', stack: "'JN Quicksand'," + ROUND },
  { id: 'noto', name: '黑體', zh: 'noto', stack: "'Inter'," + TC },
  { id: 'light', name: '細黑', zh: 'noto', weight: 300, stack: "'JN Jost'," + TC },
  { id: 'serif', name: '明體', zh: null, stack: "'JN Cormorant'," + SONG },
  { id: 'grot', name: 'Inter 粗', zh: 'noto', weight: 700, stack: "'Inter'," + TC, en: true },
  { id: 'hair', name: 'Inter 細', zh: 'noto', weight: 200, stack: "'Inter'," + TC, en: true },
  { id: 'thin', name: 'Jost 細', zh: 'noto', weight: 200, stack: "'JN Jost'," + TC, en: true },
  { id: 'quick', name: 'Quicksand', zh: 'round', stack: "'JN Quicksand'," + ROUND, en: true },
  { id: 'cormi', name: 'Cormorant 斜', zh: null, italic: true, stack: "'JN Cormorant'," + SONG, en: true },
  { id: 'script', name: 'Caveat', zh: 'hand', stack: "'JN Caveat'," + HAND, en: true },
  { id: 'mono', name: 'DM Mono', zh: 'noto', weight: 300, stack: "'JN DM Mono'," + TC, en: true },
  { id: 'type', name: '打字機', zh: null, stack: "'JN Elite'," + SONG, en: true }
];
/** 字體 id → 畫字需要的東西。user:… 是字體庫裡自己放的 */
export function faceOf(id) { const f = FACES.find((x) => x.id === id); if (f) return f; const u = userFonts.value.find((x) => x.id === id); return u ? { id, name: u.name, stack: u.stack + ',' + HAND, zh: 'hand' } : FACES[0]; }
export const faceList = () => [...FACES, ...userFonts.value.map((u) => ({ id: u.id, name: u.name, stack: u.stack, own: true }))];
/** 自己寫的字用哪一套：設定裡選過就用那一套，沒選過跟著風格 */
export const penFace = (style) => settings.get('journal.font', null) || styleOf(style).pen;
// 字體庫裡自己放的字，要真的讀過檔案才畫得出來
const ownFont = (id) => import('../fonts/library.mjs').then((m) => { const f = m.families().find((x) => x.id === id); return f && m.loadFamily(f); }).catch(() => {});
/** 把一頁會用到的中文字體叫進來（英文的在 style.css，瀏覽器用到才下載） */
export const wakeFonts = (ids) => Promise.all([...new Set(ids.map((id) => (String(id).startsWith('user:') ? id : faceOf(id).zh)).filter(Boolean))].map((id) => (id.startsWith('user:') ? ownFont(id) : ensureFont(id))));
export { fontOf };

export const STYLES = [
  {
    id: 'cream', name: '奶油起司', sub: '簡約生活', say: '大數字、細線、很多留白', paper: 'ivory', pen: 'hand', num: 'thin', small: 'light',
    ink: '#3A342E', soft: '#8D847A', line: '#D9D1C5', main: '#E7B645', tint: '#FBF0D3', deep: '#8A6A1C',
    inks: ['#3A342E', '#8D847A', '#C8932B', '#B4654A', '#5B7A6A', '#4A6480'], tapes: ['cream-plain', 'cream-line', 'kraft', 'grid-gray'], stamps: ['big', 'days', 'cheese'], frames: ['none', 'white', 'round'], cover: { mat: 'linen', color: '#EFE6D3', label: 'line' }
  },
  {
    id: 'taro', name: '芋泥起司', sub: '夢幻學習', say: '月亮、星點、淡紫水彩', paper: 'wash-taro', pen: 'round', num: 'quick', small: 'quick',
    ink: '#4A4264', soft: '#8A82A8', line: '#CFC8E6', main: '#A79AD6', tint: '#ECE7F8', deep: '#6B5DA3',
    inks: ['#4A4264', '#8A82A8', '#7B6BC0', '#C98BB0', '#5F8FB5', '#D0A03C'], tapes: ['taro-star', 'taro-dot', 'taro-wash', 'moon'], stamps: ['circle', 'star', 'gourd'], frames: ['round', 'circle', 'polaroid'], cover: { mat: 'velvet', color: '#C6BCE4', label: 'moon' }
  },
  {
    id: 'matcha', name: '抹茶起司', sub: '自然植物', say: '標本、相角、壓乾的花', paper: 'recycled', pen: 'hand', num: 'cormi', small: 'cormi',
    ink: '#3D4736', soft: '#7E8873', line: '#C9CFB9', main: '#8FA76B', tint: '#EAF0DD', deep: '#5F7540',
    inks: ['#3D4736', '#7E8873', '#6E8A48', '#A9713F', '#7A5C8A', '#B24E43'], tapes: ['leaf', 'matcha-plain', 'kraft', 'fern'], stamps: ['seal2', 'leaf', 'oval'], frames: ['corner', 'white', 'torn'], cover: { mat: 'cloth', color: '#A9B98C', label: 'tag' }
  },
  {
    id: 'berry', name: '草莓起司', sub: '粉色拼貼', say: '拍立得、撕邊、一點點亂', paper: 'milk-pink', pen: 'hand', num: 'script', small: 'script',
    ink: '#5B4044', soft: '#A47F84', line: '#EBC9CC', main: '#E58E98', tint: '#FCE6E7', deep: '#B55765',
    inks: ['#5B4044', '#A47F84', '#D4606E', '#E08C5A', '#7C9A72', '#7F78B8'], tapes: ['gingham-pink', 'heart', 'lace', 'berry-flower'], stamps: ['round', 'heart', 'paw'], frames: ['polaroid', 'torn', 'scallop'], cover: { mat: 'gingham', color: '#F2B9BF', label: 'note' }
  },
  {
    id: 'sea', name: '海鹽起司', sub: '清透日程', say: '時間、座標、藍色細格', paper: 'grid-sea', pen: 'noto', num: 'mono', small: 'mono',
    ink: '#2E4453', soft: '#7492A3', line: '#BFD6E1', main: '#6FA8C6', tint: '#E4F1F7', deep: '#3D7898',
    inks: ['#2E4453', '#7492A3', '#3D86AD', '#D0785C', '#4E9184', '#C29A3A'], tapes: ['sea-line', 'wave', 'clear', 'ruler'], stamps: ['days', 'recv', 'bar'], frames: ['none', 'film', 'round'], cover: { mat: 'smooth', color: '#BBD7E5', label: 'band' }
  },
  {
    id: 'caramel', name: '焦糖起司', sub: '復古閱讀', say: '打字機、郵戳、舊書頁', paper: 'old', pen: 'serif', num: 'type', small: 'type',
    ink: '#463326', soft: '#8F735A', line: '#D3BC9B', main: '#C48A55', tint: '#F2E3CB', deep: '#8A5528',
    inks: ['#463326', '#8F735A', '#96402F', '#2F4C6B', '#55663A', '#A9772B'], tapes: ['kraft', 'airmail', 'news', 'caramel-line'], stamps: ['due', 'post', 'seal'], frames: ['stamp', 'white', 'corner'], cover: { mat: 'leather', color: '#A06B42', label: 'plate' }
  },
  {
    id: 'swiss', name: '瑞士極簡', sub: '格線大字', say: '粗體大字、四欄格線、一點紅', paper: 'white', pen: 'noto', num: 'grot', small: 'noto',
    ink: '#191919', soft: '#74746F', line: '#CDCDC8', main: '#E2402D', tint: '#F2F1EE', deep: '#B42C1C',
    inks: ['#191919', '#74746F', '#E2402D', '#22509C', '#1E7A5A', '#D99A00'], tapes: ['swiss-red', 'swiss-ink', 'swiss-line', 'grid-gray'], stamps: ['tile', 'line', 'arrow'], frames: ['none', 'keyline', 'film'], cover: { mat: 'smooth', color: '#E2402D', label: 'poster' }
  },
  {
    id: 'glass', name: '夢幻玻璃', sub: '霧面漸層', say: '霧霧的漸層、細白線、很輕的字', paper: 'mist', pen: 'light', num: 'hair', small: 'light',
    ink: '#3F416B', soft: '#7577A3', line: '#CFD1EC', main: '#A4A9F0', tint: '#ECEDFF', deep: '#5B61B5',
    inks: ['#3F416B', '#7577A3', '#7C83E0', '#D982AE', '#4F9FB8', '#C99A4B'], tapes: ['glass', 'glass-iris', 'glass-spark', 'taro-wash'], stamps: ['halo', 'pane', 'glint'], frames: ['glass', 'round', 'circle'], cover: { mat: 'mist', color: '#CFCBF2', label: 'pane' }
  }
];
export const styleOf = (id) => STYLES.find((s) => s.id === id) || STYLES[0];
