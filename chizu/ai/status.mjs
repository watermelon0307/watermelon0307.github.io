// 芝芝現在忙不忙、有沒有還沒看到的回覆。外殼的按鈕只看這裡，不必先把整套對話載進來。
import { signal } from '../core/lib.mjs';
export const working = signal(0);                                                  // 正在回的有幾段
export const watching = signal(0);                                                 // 對話畫面開著幾個
export const unread = signal(false);                                               // 收起來之後才回好的
