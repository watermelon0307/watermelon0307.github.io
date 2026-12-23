// 小型復原紀錄：使用端沒有自己的復原系統時，開 history:true 就能用；有的話不需要這個檔。
import { invert } from './model.mjs';

export function createHistory({ limit = 200 } = {}) {
  let past = [], future = [];
  return {
    push(patches, label = '') { past.push({ patches, label }); if (past.length > limit) past.shift(); future = []; },
    // 回傳要套用的 patches，沒有可復原的就 null
    undo() { const step = past.pop(); if (!step) return null; future.push(step); return { patches: invert(step.patches), label: step.label }; },
    redo() { const step = future.pop(); if (!step) return null; past.push(step); return { patches: step.patches, label: step.label }; },
    clear() { past = []; future = []; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    get undoLabel() { return past[past.length - 1]?.label || ''; },
    get redoLabel() { return future[future.length - 1]?.label || ''; }
  };
}
