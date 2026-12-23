// 在 Worker 裡跑正規表示式。停不下來時由外面的 runRegex() 直接關掉整個 Worker，畫面不會卡住。
import { testRegex } from './regex.mjs';

const answer = ({ pattern, flags, text }) => testRegex(pattern, flags, text, { allowRisky: true });
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') self.onmessage = (e) => self.postMessage(answer(e.data));
export { answer };
