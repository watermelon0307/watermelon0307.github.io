// 芝芝 Flow 引擎的總出口：畫面、模組、測試都只從這裡 import。介面說明見 FLOW.md 第 3 節與各檔開頭。
import './kinds.mjs';
import { linkTools } from './registry.mjs';
import { tools, toolList } from '../core/registry.mjs';

linkTools({ list: toolList, get: (name) => tools.get(name) });                      // 芝芝的每個工具自動就是一個節點

export * from './model.mjs';
export * from './registry.mjs';
export * from './expr.mjs';
export * from './runner.mjs';
export * from './runs.mjs';
export * from './triggers.mjs';
export * from './cost.mjs';
export * from './diagnose.mjs';
export * from './versions.mjs';

// 別人負責的部分：還沒寫好、或正在改到一半壞掉時，不能讓整個引擎載入不了
const optional = (path) => import(path).catch((e) => { console.warn('Flow 有一部分沒有載入：' + path, e); return null; });
await optional('./nodes/index.mjs');
const [maker, shelf] = await Promise.all([optional('./generate.mjs'), optional('./templates/index.mjs')]);
const missing = (what) => () => { throw new Error(`${what}沒有載入成功，請重新整理再試一次。`); };
export const generateFlow = maker?.generateFlow || missing('自動化生成器'), editFlow = maker?.editFlow || missing('自動化生成器'), explainFlow = maker?.explainFlow || missing('自動化生成器'), canAskAI = maker?.canAskAI || (async () => false);
export const TEMPLATES = shelf?.TEMPLATES || [], SHELVES = shelf?.SHELVES || [], templateOf = (id) => TEMPLATES.find((t) => t.id === id) || null;
