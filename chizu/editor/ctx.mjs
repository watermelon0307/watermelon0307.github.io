// 區塊的畫面往上找得到自己在哪個編輯器裡（唯讀時是 null）
import { createContext, useContext } from '../core/lib.mjs';
export const EdCtx = createContext(null);
export const useEditor = () => useContext(EdCtx);
// 剛加進來的區塊：畫面載好會自己接手（打開輸入框、挑檔案、畫起來）
export const opened = new Map();
export const justAdded = (id) => opened.delete(id);
