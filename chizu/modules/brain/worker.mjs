// 分主題要把每一則都讀過，在這裡跑，畫面不會卡。
import { buildTopics, recentThemes } from './topics.mjs';
const acts = { buildTopics, recentThemes };
addEventListener('message', ({ data: { n, act, args } }) => { try { postMessage({ n, ok: acts[act](...args) }); } catch (e) { postMessage({ n, err: String(e?.message || e) }); } });
