// UI-026 浮動控制器的入口。每一頁都會載入的只有這個小檔；真的有事情在跑，才去拿浮窗本體。
import { html, signal, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { phone } from '../../shell/state.mjs';
import { waiting, working } from './live.mjs';

export const FLOAT = [{ v: 'auto', label: '有事才出現' }, { v: 'always', label: '一直在' }, { v: 'off', label: '不要' }];
export const pinned = signal(false);                                               // 變成獨立小窗的時候，跑完也不收
export const shut = signal(false);                                                 // 按了關閉：這一輪先不出現，下一次有新的執行再出來
const LINGER = 12000;                                                              // 跑完留一下，看得到結果

export default function FloatSlot() {
  const mode = settings.get('flow.float', 'auto'), busy = working.value > 0, [Body, setBody] = useState(null), [stay, setStay] = useState(false);
  useEffect(() => { if (busy) { setStay(true); return; } shut.value = false; const t = setTimeout(() => setStay(false), LINGER); return () => clearTimeout(t); }, [busy]);
  useEffect(() => { if (waiting.value) shut.value = false; }, [waiting.value]);      // 等你確認的事不能因為關過就看不到
  const want = mode !== 'off' && !phone.value && (mode === 'always' || busy || stay || pinned.value) && !shut.value;
  useEffect(() => { if (want && !Body) import('./float-body.mjs').then((m) => setBody(() => m.default), (e) => console.warn('浮窗沒有載入', e)); }, [want]);
  return want && Body ? html`<${Body} />` : null;
}
