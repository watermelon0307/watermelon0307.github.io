// 從一個網址找出它是哪個上鎖空間的內容。
import { store } from '../../core/store.mjs';
import { parseHash } from '../../core/router.mjs';
import { spaces } from './space.mjs';
import { belongs } from './guard.mjs';
export const spaceFor = (hash) => { const list = parseHash(hash).path.map((x) => store.peek(x)).filter(Boolean); return spaces({ all: true }).find((s) => s.lock && list.some(belongs(s))) || null; };
