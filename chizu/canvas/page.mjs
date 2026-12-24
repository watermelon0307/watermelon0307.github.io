// 整頁就是一張畫布的畫面用（createSurface 的 page）：沒有別的東西在用鍵盤的時候，按鍵算這張畫布的。
// 剛打開時焦點還在整頁上，不接過來的話，Ctrl+A 會選到側欄和標題的字，Delete、方向鍵也沒有反應。
import { paneNow } from '../core/router.mjs';
import { hasLayer } from '../core/ui.mjs';

/** 分割畫面時只算現在用的那一格；有選單、對話框開著的時候不算 */
export const pageKeys = (host) => () => { const cell = host.closest('.sh-cell'); return !hasLayer() && host.getClientRects().length > 0 && (!cell || cell.dataset.pane === paneNow.peek()); };
