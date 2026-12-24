// 簡繁對照表在瀏覽器裡是用到才下載的：載好前後，foldText 收出來的字不一樣。先算好存著的索引要跟著重算，不然載好之後一個詞都對不上。
import { foldText } from '../../../core/find.mjs';
const PROBE = '費龍麵ＡＢ';
export const folded = (make) => { let mark = null, kept; return () => { const now = foldText(PROBE); if (now !== mark) { mark = now; kept = make(); } return kept; }; };
