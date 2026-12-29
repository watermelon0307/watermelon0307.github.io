// 本機首頁只需套用顯示限制，模型和對話指令再檢查 AI 權限。
import { settings } from './settings.mjs';
import { appAllows, planParentsAllow } from './app-access.mjs';
import { canLeave } from './registry.mjs';
import { areaOfKind, kindOff, readState } from './privacy.mjs';

const modules = { event:'calendar', calendar:'calendar', task:'tasks', habit:'habits', session:'focus', note:'notes', inbox:'inbox' };
const names = { task:'待辦', event:'日程', habit:'習慣' };

export function enabled(kind, ai = false) {
  if (settings.get('modules.off',[]).includes(modules[kind])) return false;
  return !ai || !kindOff(kind) && readState(areaOfKind(kind)) !== 'off';
}

export function requireRead(kind,ctx) {
  if (ctx?.source === 'ai' && !enabled(kind,true)) throw Error('「'+names[kind]+'」沒有開放給 AI 讀取。');
}

export function visible(item, ai = false) {
  return ai ? canLeave(item) : appAllows(item) && planParentsAllow(item);
}

// 修改前與預覽前都要檢查。確認視窗開著時，原本的權限或內容可能改變。
export function requireTarget(item,ctx) {
  if (ctx?.signal?.aborted) throw Error('已停止');
  if (ctx?.source !== 'ai') return;
  if (!item || !enabled(item.kind,true) || !visible(item,true)) throw Error('找不到可用的項目，請確認讀取權限。');
}
