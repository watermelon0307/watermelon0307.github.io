// 桌寵現在的身體：芝芝自己、自己的圖片，或 Live2D、3D 模型。房間和桌面用同一個元件，看到的才會一樣。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { bodyNow } from './pet.mjs';
import { Frames, useHere } from './own.mjs';

const have = {}, HOW = { '3d': () => import('./model.mjs').then((m) => m.Model), live2d: () => import('./live.mjs').then((m) => m.Live) };
function Solid(p) {
  const kind = p.body.form, [M, set] = useState(() => have[kind]), [err, fail] = useState(''), weak = useWeak();
  useEffect(() => { if (M) return; let live = true; HOW[kind]().then((m) => { have[kind] = m; if (live) set(() => m); }, () => live && fail(`${kind === '3d' ? '3D' : 'Live2D'} 還沒準備好`)); return () => { live = false; }; }, []);
  return M ? html`<${M} ...${p} still=${p.still || weak} />` : html`<span class="mp-wait" style=${{ width: p.size + 'px', height: p.size + 'px' }}>${err}</span>`;
}
// 快沒電又沒插電：模型停在一個姿勢，省電（只有 Chrome 系的瀏覽器看得到電量）
function useWeak() {
  const [v, set] = useState(false); useEffect(() => { let live = true, b = null; const look = () => live && set(!b.charging && b.level <= 0.2); navigator.getBattery?.().then((x) => { if (!live) return; b = x; look(); b.addEventListener('levelchange', look); b.addEventListener('chargingchange', look); }, () => {}); return () => { live = false; b?.removeEventListener('levelchange', look); b?.removeEventListener('chargingchange', look); }; }, []);
  return v;
}
// 每戳一下就彈一次：樣式要拿掉再加回去，動畫才會重播
function useHop(n) { const [on, set] = useState(false); useEffect(() => { if (!n) return; set(true); const t = setTimeout(() => set(false), 460); return () => clearTimeout(t); }, [n]); return on; }
// flip＝往左走。芝芝和圖片直接左右翻，3D 是真的轉身，Live2D 是看向那一邊
export function Body({ state = 'idle', size = 112, flip = false, still = false, body: own = bodyNow(), look, poke = 0 }) {
  const hop = useHop(poke), body = useHere(own) ? own : null;                         // 檔案不在這台裝置：先由芝芝代班
  if (HOW[body?.form]) return html`<${Solid} key=${body.id} body=${body} state=${state} size=${size} flip=${flip} still=${still} poke=${poke} />`;
  const turn = body ? flip !== (body.faces === 'l') : flip;
  return html`<span class=${'mp-flat' + (turn ? ' is-flip' : '')}>${body ? html`<${Frames} body=${body} state=${state} size=${size} still=${still} />` : html`<${Chizu} state=${state} size=${size} ...${look} animated=${!still} label="" class=${hop ? 'is-poke' : ''} />`}</span>`;
}
