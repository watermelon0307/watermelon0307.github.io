// 匯出、匯入一套桌寵：外觀、個性、自訂動作，圖片角色連圖一起帶走。3D 模型不放進檔案，作者的授權通常不讓人轉傳。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { HAT_NAMES, OUTFIT_NAMES, COAT_NAMES, STATE_NAMES } from '../../mascot/svg.mjs';
import { SIZES, NATURES, sizeNow, natureNow, bodyNow, acts, put } from './pet.mjs';

const toData = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('圖片讀不出來')); r.readAsDataURL(b); }), text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
export async function packPet(name = '我的芝芝') {
  const b = bodyNow(), pic = b?.form === 'pic' ? b : null, parts = {}; for (const [k, p] of Object.entries(pic?.parts || {})) { const f = await blobs.blob(p.blob); if (f) parts[k] = { ...p, blob: undefined, data: await toData(f) }; }
  return { chizu: 'pet', v: 1, name, look: settings.peek('mascot.look', {}), size: sizeNow(), nature: natureNow(), acts: acts().map(({ title, say, steps, auto }) => ({ title, say, steps, auto })), ...(pic && { body: { title: pic.title, fps: pic.fps, faces: pic.faces, parts } }) };
}
const DATA = /^data:image\/(png|gif|webp|jpeg|apng);base64,/, whole = (v, a, b, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const readAct = (a) => { const steps = (Array.isArray(a?.steps) ? a.steps : []).filter((s) => STATE_NAMES[s?.state]).slice(0, 12).map((s) => ({ state: s.state, sec: whole(s.sec, 1, 60, 3) })); return steps.length ? { title: text(a.title, 12) || '動作', say: text(a.say, 20), auto: a.auto !== false, steps } : null; };
const readPart = (p) => (typeof p?.data === 'string' && DATA.test(p.data) ? { kind: p.kind === 'sheet' ? 'sheet' : 'img', w: whole(p.w, 1, 4096, 1), h: whole(p.h, 1, 4096, 1), ...(p.kind === 'sheet' && { cols: whole(p.cols, 1, 120, 1), rows: whole(p.rows, 1, 120, 1), n: whole(p.n, 1, 120, 1) }), data: p.data } : null);
// 別人的檔案：只拿認得的欄位，其餘不理
export function readPet(source) {
  let j; try { j = typeof source === 'string' ? JSON.parse(source) : source; } catch { throw new Error('讀不懂這個檔案。要選從芝芝的房間匯出的 .json。'); } if (j?.chizu !== 'pet') throw new Error('這不是桌寵檔。要選從芝芝的房間匯出的 .json。');
  const known = (names, v) => (typeof v === 'string' && names[v] ? v : undefined), l = j.look || {}, parts = Object.fromEntries(['idle', 'walk', 'rest', 'happy'].map((k) => [k, readPart(j.body?.parts?.[k])]).filter(([, p]) => p));
  return { name: text(j.name, 16) || '別人的芝芝', look: Object.fromEntries(Object.entries({ hat: known(HAT_NAMES, l.hat), outfit: known(OUTFIT_NAMES, l.outfit), coat: known(COAT_NAMES, l.coat) }).filter(([, v]) => v)), size: SIZES[j.size] ? j.size : 'm', nature: NATURES.some((n) => n.v === j.nature) ? j.nature : 'walk', acts: (Array.isArray(j.acts) ? j.acts : []).slice(0, 30).map(readAct).filter(Boolean), body: Object.keys(parts).length ? { title: text(j.body.title, 16) || '桌寵', fps: whole(j.body.fps, 2, 30, 10), faces: j.body.faces === 'l' ? 'l' : 'r', parts } : null };
}
// 套用：存成一套搭配，換上去；同名又同內容的動作不重複加
export async function applyPet(p) {
  const parts = {}; for (const [k, { data, ...rest }] of Object.entries(p.body?.parts || {})) parts[k] = { ...rest, blob: await blobs.put(await (await fetch(data)).blob(), { name: 'pet' }) };
  const have = new Set(acts().map((a) => a.title + JSON.stringify(a.steps))); let made = null;
  store.tx(`匯入桌寵「${p.name}」`, () => {
    const b = p.body ? store.create('mascot', { type: 'body', form: 'pic', ...p.body, parts }) : null; p.acts.filter((a) => !have.has(a.title + JSON.stringify(a.steps))).forEach((a) => store.create('mascot', { type: 'act', ...a }));
    made = store.create('mascot', { type: 'set', title: p.name, look: p.look, size: p.size, nature: p.nature, body: b?.id || null });
  });
  put('look', p.look); put('size', p.size); put('nature', p.nature); put('body', made.body); return made;
}
