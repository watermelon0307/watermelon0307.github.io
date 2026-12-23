// 計算：一般計算器、公式筆記、換算在同一頁切換，各記各的；報價、成本、貸款這些放在「小算式」。
import { html } from '../../core/lib.mjs';
import { Lazy } from './parts.mjs';
import Pad from './pad.mjs';

const PAGES = {
  note: () => import('./note.mjs'), convert: () => import('./convert.mjs'), sums: () => import('./sums.mjs'),
  cost: () => import('./cost.mjs'), quote: () => import('./quote.mjs'), loan: () => import('./loan.mjs'), bmi: () => import('./bmi.mjs')
};
export default function Calc({ path, query }) {
  const page = path[0] || '';
  return PAGES[page] ? html`<${Lazy} key=${page} id=${page} load=${PAGES[page]} rest=${path.slice(1)} query=${query} />` : html`<${Pad} query=${query} />`;
}
