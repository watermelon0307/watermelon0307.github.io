// 分享的入口。都是把內容做成檔案、圖片或 QR 交到你手上；這裡沒有雲端網址，也不會假裝有。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { sheet, loadCSS, toast } from '../../../core/ui.mjs';
import { nameOf } from '../data.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

/** 打開分享。way 可以直接到某一種：image、qr、pdf */
export async function openShare(ids, way = null) {
  const list = [].concat(ids).filter((id) => store.peek(id)); if (!list.length) { toast('先選一則筆記再分享'); return null; }
  try { const { Share } = await import('./sheet.mjs'); return sheet(({ close }) => html`<${Share} ids=${list} start=${way} close=${close} />`, { title: '分享', sub: list.length > 1 ? `${list.length} 則筆記` : nameOf(store.peek(list[0])), size: 'm' }); } catch (e) { console.error(e); toast('分享沒有載入成功，檢查一下網路再試。', { tone: 'bad' }); return null; }
}
/** 做過網站檔的資料夾：標題下面那行小字會提醒內容是不是比網站新 */
export function badge(note) { const s = settings.get('notes.share.sites', {})[note.folderId || 'all']; return s?.at && !note.sealed ? { label: note.updatedAt > s.at ? '比網站檔新' : '在網站檔裡', icon: 'globe' } : null; }
