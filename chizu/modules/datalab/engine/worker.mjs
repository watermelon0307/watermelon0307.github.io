// 在背景算。每一則 { id, do, args } 回一則 { id, data } 或 { id, error }。
import { Engine } from './engine.mjs';
const engine = new Engine();
onmessage = async ({ data: { id, do: what, args } }) => { try { postMessage({ id, data: await engine[what](args || {}) }); } catch (e) { if (!/[\u4e00-\u9fff]/.test(e?.message)) console.error(e); postMessage({ id, error: /[\u4e00-\u9fff]/.test(e?.message) ? e.message : '這一步沒有算成功，換個方式再試一次。' }); } };
