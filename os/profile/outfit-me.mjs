// 裝扮間用到「我」的地方：名字、頭像（沒有照片就畫名字的第一個字）。
import { me } from '../social/net.mjs';
import { okImg } from '../social/kit.mjs';
export { me };
let memo = ['', ''];
/** 我的頭像圖片網址，給頭像框的小圖用 */
export async function onLine() {
  const p = me() || {}; if (okImg(p.avatar)) return p.avatar; const t = [...(p.nickname || '我')][0]; if (memo[0] === t) return memo[1];
  const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), G = g.createLinearGradient(0, 0, 60, 160); G.addColorStop(0, '#DCE6F0'); G.addColorStop(1, '#B9C9DA'); g.fillStyle = G; g.fillRect(0, 0, 160, 160); g.fillStyle = '#3B4E68'; g.font = '600 66px "Noto Serif TC", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 80, 84);
  memo = [t, c.toDataURL('image/png')]; return memo[1];
}
