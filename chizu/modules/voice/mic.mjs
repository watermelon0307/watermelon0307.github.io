// 誰在用麥克風。一次只有一個能用：錄音、聽寫開始時，喚醒詞要先讓開，用完再接著聽。
import { signal } from '../../core/lib.mjs';
export const micUser = signal(null);                                               // null | 'recorder' | 'dictate' | 'captions' | 'command'
export const takeMic = (who) => { micUser.value = who; return () => { if (micUser.peek() === who) micUser.value = null; }; };
