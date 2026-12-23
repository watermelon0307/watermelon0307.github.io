// 總開關：關掉之後，排程和事件都不會再開始新的執行；手動按的還是可以跑，所以隨時能自己處理事情。
import { settings } from '../../core/settings.mjs';
import { live, stopAll } from '../../flow/index.mjs';
import { start, ended } from './live.mjs';

export const masterOn = () => settings.get('flow.on', true) !== false;
/** 開或關全部自動化。關掉時正在跑的不會中斷，要一起停用 stopEverything() */
export async function setMaster(on) { settings.set('flow.on', !!on); if (on) await start(); return !!on; }
export const goingNow = () => [...live.peek().values()].filter((s) => !ended(s.peek())).length;
/** 緊急停止：先關總開關，再把正在跑的全部停下來。回傳停了幾個 */
export async function stopEverything() { const n = goingNow(); settings.set('flow.on', false); await stopAll(); return n; }
