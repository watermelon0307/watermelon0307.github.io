// 設定頁裡的「筆記」
import { usePane } from '../../core/router.mjs';
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Section, List, Field, Select, Seg, Btn, pickObject } from '../../core/ui.mjs';
import { nameOf } from './data.mjs';
import { openImport, openExport } from './files.mjs';

const S = (k, d) => settings.get(k, d), set = (k, d) => (v) => settings.set(k, v === d ? undefined : v);
export default function NotesSettings() {
  const pane=usePane();
  const kind = S('notes.daily', 'blank'), from = S('notes.dailyFrom', null), src = from && store.get(from);
  return html`<${Section} title="寫的時候"><${List}>
    <${Field} row label="字的大小"><${Seg} size="s" label="字的大小" value=${S('notes.size', 'm')} onChange=${set('notes.size', 'm')} options=${[{ v: 's', label: '小' }, { v: 'm', label: '中' }, { v: 'l', label: '大' }]} /></${Field}>
    <${Field} row label="一行多寬" hint="電腦和平板上，太寬的一行讀起來會累。"><${Seg} size="s" label="一行多寬" value=${S('notes.width', 'm')} onChange=${set('notes.width', 'm')} options=${[{ v: 's', label: '窄' }, { v: 'm', label: '剛好' }, { v: 'l', label: '滿版' }]} /></${Field}>
  </${List}></${Section}>
  <${Section} title="每日筆記"><${List}>
    <${Field} row label="新的一天，一打開先放" hint=${kind === 'note' ? (src ? `每天從「${nameOf(src)}」複製一份。` : '選一篇當範本。') : undefined}><${Select} size="s" label="每日筆記的開頭" value=${kind} onChange=${set('notes.daily', 'blank')} options=${[{ v: 'blank', label: '空白' }, { v: 'three', label: '三件好事' }, { v: 'plan', label: '計畫和回顧' }, { v: 'note', label: '自己的一篇' }]} /></${Field}>
    ${kind === 'note' && html`<${Field} row label="照哪一篇"><button type="button" class="cz-sel sz-s" onClick=${async (e) => { const x = await pickObject(e.currentTarget, { kinds: ['note'], title: '選一篇當範本' }); if (x) settings.set('notes.dailyFrom', typeof x === 'string' ? x : x.id); }}><span>${src ? nameOf(src) : '選一篇'}</span></button></${Field}>`}
  </${List}></${Section}>
  <${Section} title="搬進來、帶出去"><${List}>
    <${Field} row label="筆記對照" hint="Obsidian、WebDAV、Memos 和 Flomo。先預覽變更，確認後再同步。"><${Btn} size="s" onClick=${()=>pane.go('#/agents/exchange')}>管理</${Btn}></${Field}>
    <${Field} row label="匯入" hint="Markdown、Word、網頁、純文字，還有 Obsidian、Notion 匯出的壓縮檔。資料夾、連結、圖片都會接好。"><${Btn} size="s" icon="file-up" onClick=${() => openImport()}>選檔案</${Btn}></${Field}>
    <${Field} row label="全部匯出" hint="一包 Markdown 和附件，Obsidian 直接打得開。"><${Btn} size="s" icon="download" disabled=${!store.count('note')} onClick=${() => openExport(store.all('note').map((n) => n.id), '筆記')}>匯出</${Btn}></${Field}>
  </${List}></${Section}>`;
}
