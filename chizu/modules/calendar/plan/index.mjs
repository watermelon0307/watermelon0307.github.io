// 排程的面板。用到哪一個才載入哪一個：free 找空檔（也用來重新安排、分享空檔）｜split 拆進行程｜backward 從截止日往回排｜rearrange 臨時有事｜batch 批量改期｜capacity 每天多滿
import { toast } from '../../../core/ui.mjs';
const AT = { free: () => import('./free.mjs'), split: () => import('./split.mjs'), backward: () => import('./backward.mjs'), rearrange: () => import('./rearrange.mjs'), batch: () => import('./batch.mjs'), capacity: () => import('./capacity.mjs') };
export async function openPlan(kind = 'free', args = {}) { const load = AT[kind]; if (!load) return undefined; try { const m = await load(); return await m[kind](args); } catch (e) { console.error('排程面板打不開', kind, e); toast(navigator.onLine === false ? '這一頁還沒有存在裝置上，連上網路再試一次。' : `打不開：${e.message}`, { tone: 'bad' }); return undefined; } }
