// 五間佈置好的房間，和「把一個樣子套進房間」。第一次進來選一間，之後想換整套也從這裡。
const f = (k, x, y, r = 0, o = {}) => ({ k, x, y, r, ...o });
const make = (key, name, base, list) => ({ key, name, data: { ...base, ...Object.fromEntries(list.map((p, i) => ['f_' + i.toString(36) + key.slice(0, 2), p])) } });
export const LOOKS = [
  make('nordic', '北歐午後', { wall: { c: '#E4EAF0', p: 'panel', i: '#F6F8FA' }, floor: { c: '#DEC19A', p: 'plank', i: '#B08A62' }, trim: '#F6F2EA', glow: '#FFE3AE', sky: 'forest', light: 'auto', win: { x: 14, y: 22, r: 0 } },
    [f('georug', 28, 38, 1), f('sofa', 0, 38, 3), f('bookcase', 60, 0), f('monstera', 1, 1), f('floorlamp', 3, 22), f('roundtable', 33, 50), f('armchair', 34, 14), f('vase', 40, 57), f('petbed', 64, 62), f('photo', 46, 30, 3), f('clock', 24, 36, 3), f('garland', 46, 45, 0)]),
  make('washitsu', '和室晚風', { wall: { c: '#EFE5D0', p: 'plain', i: '#D9C6A2' }, floor: { c: '#CDC68F', p: 'tatami', i: '#657A56' }, trim: '#8A5F47', glow: '#FFDDA0', sky: 'garden', light: 'auto', win: { x: 24, y: 20, r: 0 } },
    [f('kotatsu', 32, 34), f('zabuton', 42, 17), f('zabuton', 14, 42, 0, { c: '#5F7F8E' }), f('zabuton', 68, 42, 0, { c: '#5F7F8E' }), f('zabuton', 40, 70), f('tansu', 65, 0), f('bonsai', 70, 1), f('byobu', 0, 14, 3), f('shojilamp', 2, 62), f('teaset', 42, 53), f('scroll', 5, 16, 0), f('andon', 78, 74)]),
  make('retro', '復古客廳', { wall: { c: '#F1DFC2', p: 'stripe', i: '#E6BE93' }, floor: { c: '#EBDCC4', p: 'check', i: '#A9604E' }, trim: '#8E5B43', glow: '#FFD39A', sky: 'city', light: 'auto', win: { x: 24, y: 22, r: 0 } },
    [f('roundrug', 30, 34), f('jukebox', 67, 0), f('sideboard', 0, 30, 3), f('gramophone', 0, 32, 3), f('phone', 2, 56, 3), f('leatherchair', 33, 7), f('crttv', 2, 2, 0), f('roundtable', 36, 42), f('barstool', 68, 38), f('barstool', 68, 60, 0, { c: '#4F7F78' }), f('fridge', 0, 72, 3), f('poster', 34, 32, 3), f('mirror', 56, 32, 3), f('typewriter', 41, 47)]),
  make('seaside', '海邊小屋', { wall: { c: '#DCEAF0', p: 'wave', i: '#A9CBDA' }, floor: { c: '#EADCC2', p: 'plank', i: '#C2A67E' }, trim: '#FBF7EE', glow: '#FFE7B0', sky: 'sea', light: 'auto', win: { x: 20, y: 22, r: 0 } },
    [f('hammock', 0, 36, 3), f('surfboard', 4, 1), f('lighthouse', 1, 17), f('aquarium', 59, 0), f('shelllamp', 70, 3), f('beachchair', 30, 26, 0), f('parasol', 56, 34), f('driftbench', 46, 76), f('fishnet', 48, 34, 3)]),
  make('forest', '森林樹屋', { wall: { c: '#E6E7D4', p: 'leaf', i: '#A9BC90' }, floor: { c: '#C39A6F', p: 'herring', i: '#8F6845' }, trim: '#9A6E4C', glow: '#FFD28A', sky: 'forest', light: 'auto', win: { x: 8, y: 22, r: 0 } },
    [f('mossrug', 30, 52), f('canopybed', 53, 0), f('fireplace', 0, 28, 3), f('logtable', 38, 55), f('mushstool', 20, 66), f('mushstool', 68, 62), f('treelamp', 1, 70), f('swingchair', 18, 2), f('terrarium', 45, 62), f('campstove', 2, 32, 3), f('ivy', 57, 28, 3)])
];
export const LOOK_KEYS = ['wall', 'floor', 'trim', 'glow', 'sky', 'light', 'win'];
/** 從 a 變成 b 要送的 data（多的家具給 null）。full 是整間換，否則只換牆、地板、窗外 */
export function change(a, b, full = true) { const o = {}; if (full) for (const k in a) if (k.startsWith('f_') && !(k in b)) o[k] = null; for (const k in b) if ((full && k.startsWith('f_')) || LOOK_KEYS.includes(k)) o[k] = b[k]; for (const k of LOOK_KEYS) if (full && a[k] != null && b[k] == null) o[k] = null; return o; }
/** AI 給的主題 → 房間的 data（還沒擺家具） */
export const fromTheme = (t, base = {}) => ({ wall: { c: t.wall.color, p: t.wall.pattern, i: t.wall.ink }, floor: { c: t.floor.color, p: t.floor.pattern, i: t.floor.ink }, trim: t.trim, glow: t.glow, sky: t.sky, light: base.light || 'auto', win: base.win || { x: 28, y: 21, r: 0 } });
