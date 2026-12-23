// 桌寵現在的身體：芝芝自己、自己的圖片，或 3D 模型。房間和桌面用同一個元件，看到的才會一樣。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { bodyNow } from './pet.mjs';
import { Frames, useHere } from './own.mjs';

let model = null;
function Solid(p) {
  const [M, set] = useState(() => model), [err, fail] = useState('');
  useEffect(() => { if (M) return; let live = true; import('./model.mjs').then((m) => { model = m.Model; if (live) set(() => m.Model); }, () => live && fail('3D 還沒準備好')); return () => { live = false; }; }, []);
  return M ? html`<${M} ...${p} />` : html`<span class="mp-wait" style=${{ width: p.size + 'px', height: p.size + 'px' }}>${err}</span>`;
}
// 每戳一下就彈一次：樣式要拿掉再加回去，動畫才會重播
function useHop(n) { const [on, set] = useState(false); useEffect(() => { if (!n) return; set(true); const t = setTimeout(() => set(false), 460); return () => clearTimeout(t); }, [n]); return on; }
// flip＝往左走。芝芝和圖片直接左右翻，3D 是真的轉身
export function Body({ state = 'idle', size = 112, flip = false, still = false, body: own = bodyNow(), look, poke = 0 }) {
  const hop = useHop(poke), body = useHere(own) ? own : null;                         // 檔案不在這台裝置：先由芝芝代班
  if (body?.form === '3d') return html`<${Solid} key=${body.id} body=${body} state=${state} size=${size} flip=${flip} still=${still} />`;
  const turn = body ? flip !== (body.faces === 'l') : flip;
  return html`<span class=${'mp-flat' + (turn ? ' is-flip' : '')}>${body ? html`<${Frames} body=${body} state=${state} size=${size} still=${still} />` : html`<${Chizu} state=${state} size=${size} ...${look} animated=${!still} label="" class=${hop ? 'is-poke' : ''} />`}</span>`;
}
