// 圖示：畫面上用整組的 sprite；匯出成圖片時要真的線條，才從圖示資料拿。
import { SPRITE } from '../../core/ui.mjs';
export const spriteUse = (name) => `${SPRITE}#${name}`;
