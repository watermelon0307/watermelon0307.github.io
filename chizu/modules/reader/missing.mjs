// 檔案不在這台裝置上（只同步到資料，或這一本本來就沒有檔案）：說清楚，選一次檔案就接回來。閱讀器和 PDF 共用。
import { html } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Empty, alertBox, pickFiles } from '../../core/ui.mjs';
import { ACCEPT, attachFile, bookOf } from './data.mjs';

export function Missing({ id, home, onBack }) {
  const pick = async () => {
    const [f] = await pickFiles({ accept: bookOf(id)?.blobId && home === '#/pdf' ? '.pdf,application/pdf' : ACCEPT }); if (!f) return;
    try { const pdf = (await attachFile(id, f)) === 'pdf'; if (pdf === (home === '#/pdf')) onBack(); else go((pdf ? '#/pdf/' : '#/reader/') + id, { replace: true }); }
    catch (e) { alertBox({ title: '沒有接上', text: /[\u4e00-\u9fff]/.test(e?.message) ? e.message : '這個檔案讀不出來，可能壞了。' }); }
  };
  return html`<${Empty} icon="file-up" title=${bookOf(id)?.blobId ? '檔案不在這台裝置上' : '還沒有檔案'} text=${bookOf(id)?.blobId ? `可能還沒同步過來。再選一次檔案，${home === '#/pdf' ? '批註' : '畫線'}和讀到的地方都還在。` : '選一個 EPUB、TXT 或 PDF，就能在這裡讀。'} action=${html`<${Btn} kind="primary" icon="file-up" onClick=${pick}>選檔案</${Btn}><${Btn} kind="plain" onClick=${() => go(home)}>${home === '#/pdf' ? '回到 PDF' : '回書架'}</${Btn}>`} />`;
}
