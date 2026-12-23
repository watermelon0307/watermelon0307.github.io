// 出錯時怎麼辦：接住錯誤繼續走，或把這次改過的東西改回去。
import { defineNode } from '../registry.mjs';
import { parseDep } from '../model.mjs';
import { undoRun } from '../engine/undo.mjs';
import { nowISO, clip, bullets } from './util.mjs';

const runOf = (ctx) => ctx.run?.peek?.() || ctx.run || {};
/** 接在錯誤線上的前一步，出了什麼錯。迴圈裡的 key 是 loop1[2].summary，拿最近那一次 */
export function errorsBefore(ctx) {
  const nodes = runOf(ctx).nodes || {}, out = [];
  for (const dep of ctx.node?.dependsOn || []) {
    const { id } = parseDep(dep), hit = Object.entries(nodes).filter(([k, s]) => (k === id || k.endsWith('.' + id)) && s?.error).at(-1)?.[1], e = hit?.error || ctx.scope?.[id]?.error; if (!e) continue;
    out.push({ id, name: ctx.flow?.nodes?.find((n) => n.id === id)?.name || id, message: typeof e === 'string' ? e : e.message || '沒有說明', code: e.code || '', status: e.status || null, steps: e.steps || [] });
  }
  return out;
}
defineNode({
  type: 'error.catch', name: '接住錯誤', desc: '前一步出錯時從這裡接手，不讓整條停掉', icon: 'life-buoy', group: 'error', keywords: 'catch 錯誤 例外 失敗 備援 try',
  fields: [],
  outputs: [{ id: 'message', name: '發生什麼事', type: 'text', sample: 'WebDAV 說帳號密碼或金鑰不對' }, { id: 'node', name: '哪一步', type: 'text', sample: '備份到 WebDAV' }, { id: 'code', name: '錯誤代號', type: 'text', sample: 'auth' }, { id: 'text', name: '完整說明', type: 'longtext', sample: '「備份到 WebDAV」沒有成功：WebDAV 說帳號密碼或金鑰不對' }],
  summary: () => '接在前一步的「出錯時」',
  run: async (ctx) => {
    const list = errorsBefore(ctx), e = list[0]; if (!e) return { message: '', node: '', code: '', text: '' };
    const text = list.map((x) => `「${x.name}」沒有成功：${x.message}${x.steps.length ? `\n可以試試：\n${bullets(x.steps)}` : ''}`).join('\n\n'); ctx.log?.(`接住了「${e.name}」的錯誤：${clip(e.message, 80)}`, 'warn');
    return { message: e.message, node: e.name, code: String(e.code || e.status || ''), text };
  }
});

defineNode({
  type: 'error.undo', name: '撤銷這次的變更', desc: '把這次執行建立、修改過的東西改回去', icon: 'undo-2', group: 'error', keywords: '補償 還原 復原 rollback compensation 撤銷',
  fields: [],
  outputs: [{ id: 'undone', name: '還原了幾個', type: 'number', sample: 2 }, { id: 'text', name: '說明', type: 'longtext', sample: '還原了 2 個變更：建立筆記、建立待辦' }],
  perm: 'flow.undo', level: 'update', summary: () => '已經寄出、送出的收不回來',
  preview: async () => '會把這次執行到目前為止新增或修改的東西改回去；你自己改過的不會動，已經寄出的收不回來。',
  run: async (ctx) => {
    const { undone, kept, keys } = await undoRun({ flow: ctx.flow, ...runOf(ctx) }, { ctx }), names = [...new Set(keys.map((k) => ctx.flow?.nodes?.find((n) => n.id === k.split('.').pop())?.name).filter(Boolean))];
    const text = [undone ? `還原了 ${undone} 個變更${names.length ? `：${names.join('、')}` : ''}` : '這次沒有需要還原的變更', kept.length && bullets(kept)].filter(Boolean).join('\n'); ctx.log?.(text.replace(/\n/g, '；'), kept.length ? 'warn' : 'info');
    return { undone, text, at: nowISO() };
  }
});
