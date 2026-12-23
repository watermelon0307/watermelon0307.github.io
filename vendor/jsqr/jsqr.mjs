// jsQR 1.4.0（npm jsqr，Apache-2.0，見同一個資料夾的 LICENSE）。
// 原檔 jsQR.js 一個字都沒改；它會把自己放到全域，這裡只是讓 ES module 拿得到。
import './jsQR.js';
export default globalThis.jsQR;
