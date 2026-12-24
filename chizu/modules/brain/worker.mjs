// 分主題要把每一則都讀過、立體地圖要推來推去上百次，在這裡跑，畫面不會卡。
import { buildTopics, recentThemes } from './topics.mjs';
import { layout3 } from './space-layout.mjs';
const acts = { buildTopics, recentThemes, layout3 };
addEventListener('message', ({ data: { n, act, args } }) => { try { postMessage({ n, ok: acts[act](...args) }); } catch (e) { postMessage({ n, err: String(e?.message || e) }); } });
