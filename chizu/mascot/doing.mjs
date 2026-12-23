// 現在在做什麼：別的功能開始、結束時說一聲，桌面上的芝芝就會換姿勢。只有兩個 signal，沒有畫面，哪裡都能匯入。
//   setDoing('focus', true)／setDoing('focus', false)    focus 專注、music 播放、think 在想、flow 流程在跑（給 'wait' 表示在等你確認）
//   cheer('happy', { say: '完成一件', from: 'done' })      一次性的反應：happy done fail oops wave…，幾秒後自己結束
import { signal } from '../core/lib.mjs';
export const doing = signal({}), moment = signal(null);
export function setDoing(what, on = true) { if ((doing.peek()[what] || false) === (on || false)) return; doing.value = { ...doing.peek(), [what]: on || undefined }; }
let timer = 0;
// from＝這個反應屬於哪一種情況（使用者可以個別關掉）：done 完成待辦、flow 流程、remind 提醒；沒給就一定會做
export function cheer(state = 'happy', { say = '', from = '', ms = 3200 } = {}) {
  const m = { state, say, from, at: Date.now() }; moment.value = m; clearTimeout(timer);
  timer = setTimeout(() => { if (moment.peek() === m) moment.value = null; }, ms); return m;
}
export const calm = () => { clearTimeout(timer); moment.value = null; };
