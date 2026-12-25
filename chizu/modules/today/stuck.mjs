// 生活手帳風格：標題旁邊貼幾張貼紙（手帳裡的那一套），跟著時段換。點一下換別的，只存在這台裝置。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
const SETS = { am: ['sun', 'coffee', 'leaf'], pm: ['cloud', 'cake', 'flower'], night: ['moon', 'star', 'book'] };
let lib = null;
export function Stuck({ hour }) {
  const [L, set] = useState(lib); useEffect(() => { if (!lib) import('../journal/stickers.mjs').then((m) => { lib = m; set(() => m); }, () => {}); }, []);
  if (!L) return null;
  const all = L.STICKERS.filter((s) => !['記號'].includes(s.group) && s.id !== 'cheese'), turn = settings.get('today.stickers', 0), base = SETS[hour < 5 || hour >= 18 ? 'night' : hour < 12 ? 'am' : 'pm'];
  const three = turn ? [0, 1, 2].map((i) => all[(turn * 7 + i * 11) % all.length]) : base.map((id, i) => all.find((s) => s.id === id) || all[(i * 9) % all.length]);
  return html`<button type="button" class="td-stk" aria-label="換幾張貼紙" title="換幾張貼紙" onClick=${() => settings.set('today.stickers', (n = 0) => (n + 1) % 40)}>${three.map((s) => html`<span key=${s.id} dangerouslySetInnerHTML=${{ __html: L.stickerSVG(s.id) }} />`)}</button>`;
}
