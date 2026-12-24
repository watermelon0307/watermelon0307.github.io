// 圖的寬高：存的時候沒有記，掛上牆才量一次。量到之前先用猜的，整面牆不用空等。
import { signal } from '../../core/lib.mjs';
import { thumbUrl } from '../album/thumb.mjs';

const known = new Map(), asked = new Set(); let timer = 0;
/** 有新的量好了就加一：看展、布展的畫面拿它當依據，重新排一次 */
export const measured = signal(0);
async function measure(id) {
  const url = await thumbUrl(id); if (!url) return; const im = new Image(); im.src = url; await im.decode(); if (!im.naturalWidth || !im.naturalHeight) return;
  known.set(id, im.naturalWidth / im.naturalHeight); clearTimeout(timer); timer = setTimeout(() => { measured.value++; }, 40);          // 一次量好幾張時只重排一次
}
export function shapeOf(id, guess = 1.3) { if (known.has(id)) return known.get(id); if (!asked.has(id)) { asked.add(id); measure(id).catch(() => {}); } return guess; }
