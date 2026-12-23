// 截圖與辨識。畫面、標註、讀圖都等用到才載；這裡只登錄工具、指令和快捷鍵。
import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';

const A = () => import('./acts.mjs');
const once = (name) => {
    let wake;
    const p = new Promise((r) => {
      wake = r;
    });
    if (typeof addEventListener === 'function') addEventListener(name, wake, { once: true });
    return { p, wake };
  },
  pinned = once('chizu:pin'),
  rolling = once('chizu:rec');

export default defineModule({
  id: 'capture',
  name: '截圖與辨識',
  en: 'Capture',
  icon: 'selection-plus',
  tint: 'sea',
  group: 'tool',
  order: 6,
  base: import.meta.url,
  desc: '截圖、錄影、文字辨識、貼圖置頂',
  keywords: '截圖 錄影 OCR 螢幕 標註 馬賽克 長截圖 壓縮 取色 色卡 貼圖',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: () => import('./late.mjs').then((m) => m.commands),
  captures: [
    {
      id: 'capture.image',
      title: '截圖',
      icon: 'monitor',
      order: 40,
      run: async ({ done }) => {
        const o = await (await A()).shoot();
        if (o) done?.();
        return o;
      },
    },
  ],
  slots: {
    overlay: { load: () => pinned.p.then(() => import('./pins.mjs')), order: 3 },
    status: { load: () => rolling.p.then(() => import('./record.mjs')).then((m) => ({ default: m.Status })), order: 1 },
  },
  onBoot() {
    if (settings.peek('capture.pins', []).length) pinned.wake();
  },
});
