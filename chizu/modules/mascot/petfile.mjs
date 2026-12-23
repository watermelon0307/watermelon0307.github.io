// 讀別人給的桌寵檔。檔案不可信：只拿認得的欄位和內嵌圖片，網址、SVG、不認得的值一律不收。
import { HAT_NAMES, OUTFIT_NAMES, COAT_NAMES, STATE_NAMES } from '../../mascot/svg.mjs';
import { SIZES, NATURES } from './brain.mjs';

const text = (v, n) => [...String(v ?? '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
const DATA = /^data:image\/(png|gif|webp|jpeg|apng);base64,/, whole = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const readAct = (a) => { const steps = (Array.isArray(a?.steps) ? a.steps : []).filter((s) => STATE_NAMES[s?.state]).slice(0, 12).map((s) => ({ state: s.state, sec: whole(s.sec, 1, 60, 3) })); return steps.length ? { title: text(a.title, 12) || '動作', say: text(a.say, 20), auto: a.auto !== false, steps } : null; };
const readPart = (p) => (typeof p?.data === 'string' && DATA.test(p.data) ? { kind: p.kind === 'sheet' ? 'sheet' : 'img', w: whole(p.w, 1, 4096, 1), h: whole(p.h, 1, 4096, 1), ...(p.kind === 'sheet' && { cols: whole(p.cols, 1, 120, 1), rows: whole(p.rows, 1, 120, 1), n: whole(p.n, 1, 120, 1) }), data: p.data } : null);
// 別人的檔案：只拿認得的欄位，其餘不理
export function readPet(source) {
  let j; try { j = typeof source === 'string' ? JSON.parse(source) : source; } catch { throw new Error('讀不懂這個檔案。要選從芝芝的房間匯出的 .json。'); } if (j?.chizu !== 'pet') throw new Error('這不是桌寵檔。要選從芝芝的房間匯出的 .json。');
  const known = (names, v) => (typeof v === 'string' && names[v] ? v : undefined), l = j.look || {}, parts = Object.fromEntries(['idle', 'walk', 'rest', 'happy'].map((k) => [k, readPart(j.body?.parts?.[k])]).filter(([, p]) => p));
  return { name: text(j.name, 16) || '別人的芝芝', look: Object.fromEntries(Object.entries({ hat: known(HAT_NAMES, l.hat), outfit: known(OUTFIT_NAMES, l.outfit), coat: known(COAT_NAMES, l.coat) }).filter(([, v]) => v)), size: SIZES[j.size] ? j.size : 'm', nature: NATURES.some((n) => n.v === j.nature) ? j.nature : 'walk', acts: (Array.isArray(j.acts) ? j.acts : []).slice(0, 30).map(readAct).filter(Boolean), body: Object.keys(parts).length ? { title: text(j.body.title, 16) || '桌寵', fps: whole(j.body.fps, 2, 30, 10), faces: j.body.faces === 'l' ? 'l' : 'r', parts } : null };
}
