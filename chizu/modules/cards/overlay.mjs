// 複習畫面的入口：蓋住整個 App（側欄也收起來），所以放在最外層。每一頁都會載入的只有這個小檔。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { route } from '../../core/router.mjs';
export default function RunSlot() {
  const r = route.value, on = r.id === 'cards' && r.path[0] === 'review', [Run, set] = useState(null), key = JSON.stringify(r.query);
  useEffect(() => { if (on && !Run) import('./run.mjs').then((m) => set(() => m.default), (e) => console.warn('複習畫面沒有載入', e)); }, [on]);
  return on && Run ? html`<${Run} key=${key} query=${r.query} />` : null;
}
