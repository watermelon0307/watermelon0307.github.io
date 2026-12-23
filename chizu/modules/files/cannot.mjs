// 看不了內容的時候：說明是什麼、為什麼、可以怎麼辦。
import { html } from '../../core/lib.mjs';
import { Icon, useAsync } from '../../core/ui.mjs';
import { typeInfo } from './types.mjs';

export const Cannot = ({ icon = 'file', title, text, children }) => html`<div class="fx-no"><${Icon} n=${icon} size=${32} /><b>${title}</b>${text && html`<p>${text}</p>`}${children}</div>`;
const WHY = {
  fbx: 'FBX 是封閉的格式，網頁讀不了。在 Blender 匯出成 GLB，就能在這裡轉著看。', blend: '.blend 只有 Blender 打得開。匯出成 GLB 就能在這裡轉著看。', max: '只有 3ds Max 打得開。匯出成 GLB 就能在這裡看。', doc: '這是舊版 Word 的格式。用 Word 另存成 .docx，這裡就看得到。', xls: '這是舊版 Excel 的格式。用 Excel 另存成 .xlsx，這裡就看得到。', ppt: '這是舊版 PowerPoint 的格式。另存成 .pptx，這裡就看得到文字。',
  rar: 'RAR 這種壓縮格式網頁解不開。用電腦解開後改用 zip。', '7z': '7z 這種壓縮格式網頁解不開。用電腦解開後改用 zip。', ai: 'Illustrator 的檔案網頁讀不了。另存成 PDF 或 SVG 就看得到。', clip: 'Clip Studio 的檔案網頁讀不了。匯出成 PSD 就看得到圖層與預覽。', procreate: 'Procreate 的檔案網頁讀不了。從 Procreate 分享成 PSD 或 PNG 就看得到。', mobi: '這種電子書格式網頁讀不了，換成 EPUB 就能看。', azw3: '這種電子書格式網頁讀不了，換成 EPUB 就能看。'
};
/** FBX 與 .blend 至少看得出是哪一版存的 */
async function madeBy(blob, ext) {
  const b = new Uint8Array(await blob.slice(0, 32).arrayBuffer()), t = String.fromCharCode(...b); if (ext === 'fbx') { if (!t.startsWith('Kaydara FBX Binary')) return 'FBX（文字格式）'; const v = b[23] | (b[24] << 8) | (b[25] << 16); return `FBX ${Math.floor(v / 1000)}.${Math.floor((v % 1000) / 100)}`; }
  if (ext === 'blend') { const m = /^BLENDER[-_][vV](\d)(\d{2})/.exec(t); return m ? `Blender ${m[1]}.${+m[2]} 存的` : 'Blender 的檔案（有壓縮，看不出版本）'; } return '';
}
export function InfoView({ blob, r }) { const t = typeInfo(r.type), [by] = useAsync(() => madeBy(blob, r.ext), [r.id]); return html`<${Cannot} icon=${t.icon} title=${by || (r.ext ? `${r.ext.toUpperCase()} ${t.name}` : '不知道是什麼檔案')} text=${WHY[r.ext] || '這裡看不了它的內容，可以存出去用別的程式打開。'} />`; }
