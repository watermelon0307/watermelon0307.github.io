// 專注換到的葉幣：每 10 分鐘 1 片。和 yard.mjs 分開，計時一開機就要用，不必先載入那些圖。
import { earn, takeBack } from '../../core/leaf.mjs';

const key = (s) => 'focus:' + s.id;
export const leafFor = (min) => Math.min(18, Math.floor(min / 10));
/** 記一筆專注時一起給；改了長度就重算 */
export function reward(s, again) { if (again) takeBack(key(s)); const n = leafFor(s.minutes); if (n) earn(key(s), n, s.title || '專注', 'focus'); }
export const unreward = (s) => s && takeBack(key(s));
