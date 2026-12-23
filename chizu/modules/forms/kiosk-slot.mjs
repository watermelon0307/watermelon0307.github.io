// 資訊站平常不存在；開著的時候先蓋一塊底色，再把真正的畫面載進來，才不會閃出 App 裡的東西。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
const Stage = ({ k }) => { const [K, set] = useState(null); useEffect(() => { document.documentElement.dataset.kiosk = 'on'; import('./kiosk.mjs').then((m) => set(() => m.Kiosk)); return () => { delete document.documentElement.dataset.kiosk; }; }, []); return html`<div style="position:fixed;inset:0;background:var(--bg);overflow:hidden">${K && html`<${K} k=${k} />`}</div>`; };
export default function KioskSlot() { const k = settings.get('forms.kiosk', null); return k?.id ? html`<${Stage} key=${k.id} k=${k} />` : null; }
