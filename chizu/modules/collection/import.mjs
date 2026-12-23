// 把別的網站的紀錄搬進來。先看一眼對不對，按了才放；重複的不會再收一次，放完可以一步復原。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Icon, Options, cx, pickFiles, sheet, toast, useFileDrop } from '../../core/ui.mjs';
import { useRef } from '../../core/lib.mjs';
import { Foot } from '../home/life/kit.mjs';
import { readExport, textOfFile } from './csv.mjs';
import { add, itemsOf, sameTitle, shelfOf, shelves } from './data.mjs';
import { styleOf, scoreText } from './score.mjs';

export const importSheet = (part) => sheet(({ close }) => html`<${Import} part=${part} close=${close} />`, { title: '從別的地方搬過來', icon: 'import', size: 'm' }).done;
const HOW = [['豆瓣', '用匯出工具存成 CSV'], ['Goodreads', 'My Books 的 Export Library'], ['Letterboxd', '設定裡的 Data，解壓縮後選 diary 或 ratings'], ['MyAnimeList', '匯出的 .xml 或 .xml.gz'], ['自己的表格', '第一列要有「名稱」']];
function Import({ part, close }) {
  const box = useRef(), [got, set] = useState(null), [err, setErr] = useState(''), [kind, setKind] = useState(part || null), [busy, setBusy] = useState(false);
  const read = async (files) => { const f = files?.[0]; if (!f) return; setErr(''); try { const r = readExport(f.name, await textOfFile(f)); set(r); setKind(r.part || part || 'book'); } catch (e) { set(null); setErr(e.message); } }; useFileDrop(box, (d) => read(d.files));
  if (!got) return html`<div class="cl-imp" ref=${box}><button type="button" class="cl-dropin" onClick=${async () => read(await pickFiles({ accept: '.csv,.tsv,.txt,.xml,.gz,text/csv,text/xml' }))}><${Icon} n="file-up" size=${26} /><b>選匯出的檔案</b><small>也可以直接拖進來。檔案只在你的裝置裡讀。</small></button>${err && html`<p class="cz-err" role="alert">${err}</p>`}<dl>${HOW.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></div>`;
  const s = shelfOf(kind), have = itemsOf(kind), fresh = got.rows.filter((r) => !have.some((h) => sameTitle(h.title, r.title) && (!r.year || !h.year || r.year === h.year))), dup = got.rows.length - fresh.length;
  const run = async () => { setBusy(true); await new Promise((r) => setTimeout(r, 30)); try { store.tx(`搬進 ${fresh.length} 件`, () => fresh.forEach((r) => add(kind, r))); close(true); toast(`搬進 ${fresh.length} 件${s.name}`, { undo: true, tone: 'ok' }); } catch (e) { setErr(e.message); setBusy(false); } };
  return html`<div class="cl-imp"><p class="cl-imp-h"><b>${got.name}</b><span>${got.rows.length} 件${dup ? `，其中 ${dup} 件已經有了` : ''}</span><${Btn} size="s" kind="plain" onClick=${() => set(null)}>換檔案</${Btn}></p><${Options} label="放到哪一架" cols=${4} value=${kind} onChange=${setKind} options=${shelves({ hidden: true }).map((k) => ({ v: k.id, label: k.name, icon: k.icon }))} />
    <div class="cl-imp-l">${fresh.slice(0, 60).map((r, i) => html`<div key=${i}><b>${r.title}</b><small>${[r.creator, r.year].filter(Boolean).join('・')}</small><span class=${cx('is-' + r.state)}>${s.words[r.state]}</span><em>${scoreText(r.score, styleOf(s) === 'none' ? 'stars' : styleOf(s))}</em></div>`)}${fresh.length > 60 && html`<p>還有 ${fresh.length - 60} 件</p>`}${!fresh.length && html`<p>這些都已經在架上了。</p>`}</div>${err && html`<p class="cz-err" role="alert">${err}</p>`}<${Foot} ok=${fresh.length ? `搬進 ${fresh.length} 件` : '好'} busy=${busy} onOk=${fresh.length ? run : () => close(true)} /></div>`;
}
