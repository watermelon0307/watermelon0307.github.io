// 匯出：試算表用的 CSV，或 Anki 可以匯入的文字檔
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Options, Note, sheet, download, toast } from '../../core/ui.mjs';
import { zip } from '../../fmt/zip.mjs';
import { toCsv, toAnkiText } from './table.mjs';
import { tree } from './data.mjs';
const safe = (s) => String(s).replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60) || '卡片';
function Export({ ids, name, close }) {
  const [how, set] = useState('csv'), list = ids.map((i) => store.peek(i)).filter((c) => c && !c.deletedAt), t = tree(), deckName = (c) => t.path(c.deckId), anki = how === 'anki' ? toAnkiText(list, { deckName }) : null, media = list.some((c) => /!\[[^\]]*\]\(blob_|\[sound:blob_/.test([c.front, c.back, c.extra, c.text].join(' ')));
  const save = () => { if (how === 'csv') download('\uFEFF' + toCsv(list, { deckName }).replace(/^\uFEFF/, ''), safe(name) + '.csv', 'text/csv'); else if (anki.files.length === 1) download(anki.files[0].text, `${safe(name)}.txt`, 'text/plain'); else download(new Blob([zip(Object.fromEntries(anki.files.map((f) => [`${safe(name)}-${f.name}.txt`, new TextEncoder().encode(f.text)])))]), safe(name) + '.zip', 'application/zip'); toast('匯出好了'); close(); };
  return html`<div class="ke"><${Options} label="格式" cols=${2} value=${how} onChange=${set} options=${[{ v: 'csv', label: 'CSV', icon: 'table', sub: '試算表打得開' }, { v: 'anki', label: 'Anki 文字檔', icon: 'cards-three', sub: '在 Anki 按「匯入」' }]} />${how === 'anki' && anki.files.length > 1 && html`<p class="kc-quiet">不同題型要分開匯入，所以會包成一個壓縮檔：${anki.files.map((f) => `${f.name} ${f.count} 份`).join('、')}。</p>`}${how === 'anki' && anki.skipped > 0 && html`<${Note} tone="warn">有 ${anki.skipped} 張遮圖卡片沒辦法用文字帶走。</${Note}>`}${media && html`<${Note}>圖片和聲音不會跟著出去，要整份搬走請用設定裡的備份。</${Note}>`}<${Btn} kind="primary" size="l" block disabled=${!list.length || (anki && !anki.files.length)} onClick=${save}>匯出 ${list.length} 張</${Btn}></div>`;
}
export const openExport = (o) => sheet(({ close }) => html`<${Export} ...${o} close=${close} />`, { title: '匯出', size: 's' });
