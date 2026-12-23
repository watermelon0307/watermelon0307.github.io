// 芝芝筆記助手、類型、模板、分享都在各自的資料夾，用到才載入。
// 沒有匯出的功能當作還沒有，畫面就不放那顆按鈕，不會按了沒反應。
import { useEffect, useState } from '../../core/lib.mjs';

const once = (name, load) => { let p; return () => (p ||= load().catch((e) => { p = null; console.error(`筆記的「${name}」沒有載入`, e); return {}; })); };
export const ext = {
  ai: once('助手', () => import('./ai/index.mjs')),
  types: once('類型', () => import('./types/index.mjs')),
  templates: once('模板', () => import('./templates/index.mjs')),
  share: once('分享', () => import('./share/index.mjs'))
};
/** 在元件裡用：還沒載入好之前是空物件 */
export function useExt(name) {
  const [m, set] = useState({});
  useEffect(() => { let on = true; ext[name]().then((x) => on && set(x)); return () => { on = false; }; }, []);
  return m;
}
