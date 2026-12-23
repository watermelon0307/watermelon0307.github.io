// 匯出、匯入一套桌寵：外觀、個性、自訂動作，圖片角色連圖一起帶走。Live2D、3D 模型不放進檔案，作者的授權通常不讓人轉傳。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { sizeNow, natureNow, bodyNow, acts, put } from './pet.mjs';
export { readPet } from './petfile.mjs';

const toData = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('圖片讀不出來')); r.readAsDataURL(b); });
export async function packPet(name = '我的芝芝') {
  const b = bodyNow(), pic = b?.form === 'pic' ? b : null, parts = {}; for (const [k, p] of Object.entries(pic?.parts || {})) { const f = await blobs.blob(p.blob); if (f) parts[k] = { ...p, blob: undefined, data: await toData(f) }; }
  return { chizu: 'pet', v: 1, name, look: settings.peek('mascot.look', {}), size: sizeNow(), nature: natureNow(), acts: acts().map(({ title, say, steps, auto }) => ({ title, say, steps, auto })), ...(pic && { body: { title: pic.title, fps: pic.fps, faces: pic.faces, parts } }) };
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
