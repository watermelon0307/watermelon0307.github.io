// 今日頁的小工具：最近複製的幾筆，按一下再複製一次。
import { html, useState } from '../../core/lib.mjs';
import { Empty, Icon, loadCSS } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { clips, copyClip } from './data.mjs';
import { Mark, lineOf } from './slip.mjs';

void loadCSS(new URL('./style.css', import.meta.url).href);
const ROOM = { s: 3, m: 4, l: 8 };
export default function Recent({ size }) {
  const [done, setDone] = useState(''), all = clips(), list = [...all.filter((c) => c.pinned), ...all.filter((c) => !c.pinned)].slice(0, ROOM[size] || 4);
  const copy = async (c) => { if (await copyClip(c, { quiet: true })) { setDone(c.id); setTimeout(() => setDone(''), 1400); } };
  if (!list.length) return html`<${Empty} small icon="clipboard" title="還沒有複製過東西" />`;
  return html`<div class="cb-w">${list.map((c) => html`<button type="button" key=${c.id} class="cb-l" aria-label=${`複製 ${lineOf(c)}`} onClick=${() => copy(c)}><${Mark} c=${c} /><b>${lineOf(c)}</b><small>${done === c.id ? html`<${Icon} n="check" />好了` : c.pinned ? html`<${Icon} n="pin" />` : fmtAgo(c.usedAt)}</small></button>`)}</div>`;
}
