// 儲存成功的起司印章：乾淨的三角起司輪廓，蓋一下就退場，不擋任何操作。
import { html, useEffect, useState } from '../../../core/lib.mjs';
export function Stamp({ at }) {
  const v = at.value, [on, set] = useState(null);
  useEffect(() => { if (!v) return; set(v); const t = setTimeout(() => set(null), 1100); return () => clearTimeout(t); }, [v]);
  return on && html`<div class="fe-stamp" key=${on.t} role="status"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 18.5 23.6 7.2a1.9 1.9 0 0 1 2.2.2A7.6 7.6 0 0 1 28 13v10.6a1.9 1.9 0 0 1-1.9 1.9H5.9A1.9 1.9 0 0 1 4 23.6z" /><path d="M4 18.5h24" /></svg><b>${on.text}</b></div>`;
}
