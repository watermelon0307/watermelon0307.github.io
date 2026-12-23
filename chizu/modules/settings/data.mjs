// 資料與儲存：東西都在這台裝置上，所以要看得到佔了多少、會不會被清掉、怎麼帶走。
import { html, useState, useAsync } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { blobs } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { addSamples, removeSamples, hasSamples } from '../../core/samples.mjs';
import { Btn, Row, List, Field, Input, Skeleton, sheet, confirm, toast, download, loadCSS } from '../../core/ui.mjs';
import { today } from '../../core/time.mjs';
import { Group, Line, Jump, State, sizeText } from './parts.mjs';
import { measure, unusedFiles } from './space.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const PARTS = [['objects', '內容', 'var(--cheese)'], ['files', '附件', 'var(--sea)'], ['versions', '舊版本', 'var(--taro)'], ['points', '還原點', 'var(--matcha)'], ['runs', '執行紀錄', 'var(--strawberry)']];
const bytesIn = (m, k) => (k === 'objects' ? m.objects : m[k].bytes);
function Room({ m }) {
  if (!m) return html`<div class="st-room" data-set="space"><${Skeleton} lines=${3} /></div>`;
  const list = PARTS.map(([k, name, c]) => ({ k, name, c, n: bytesIn(m, k) })).filter((x) => x.n > 0), sum = list.reduce((n, x) => n + x.n, 0);
  return html`<div class="st-room" data-set="space"><b>${sizeText(sum).split(' ')[0]}<i>${sizeText(sum).split(' ')[1]}</i></b><p>${m.quota ? `這個瀏覽器最多讓芝芝用大約 ${sizeText(m.quota)}。` : '這個瀏覽器不告訴我們上限是多少。'}${m.used > sum * 1.5 + 5e6 ? `另外有 ${sizeText(m.used - sum)} 是離線要用的程式和字體。` : ''}</p>
    ${sum > 0 && html`<div class="st-stack" role="img" aria-label=${list.map((x) => `${x.name} ${sizeText(x.n)}`).join('、')}>${list.map((x) => html`<i key=${x.k} style=${{ '--c': x.c, flex: `${x.n} 1 0` }} />`)}</div><div class="st-legend">${list.map((x) => html`<span key=${x.k}><i style=${{ '--c': x.c }} />${x.name}<em>${sizeText(x.n)}</em></span>`)}</div>`}</div>`;
}
const showKinds = (m) => sheet(() => html`<${List}>${m.kinds.map((k) => html`<${Row} key=${k.kind} icon=${k.icon} title=${k.name} sub=${k.dead ? `${k.n} 筆，垃圾桶裡還有 ${k.dead} 筆` : `${k.n} 筆`} meta=${sizeText(k.bytes)} />`)}</${List}>`, { title: '各種資料各多少', size: 's' });

// 打包全部資料。上鎖和私密的也在裡面：這是帶走自己的東西，要先講清楚檔案沒有加密
export async function exportAll() { const [{ planBackup }, { zip }] = await Promise.all([import('../../flow/nodes/backup.mjs'), import('../../fmt/zip.mjs')]), plan = await planBackup({ includePrivate: true }), files = {}; for (const f of plan.files) files[f.path] = f.read ? new Uint8Array(await (await f.read()).arrayBuffer()) : f.data; const box = new Blob([zip(files)], { type: 'application/zip' }); download(box, `芝芝全部資料 ${today()}.zip`, 'application/zip'); return { n: plan.files.length, size: box.size }; }
function Wipe({ close }) {
  const [word, set] = useState(''), [busy, setBusy] = useState(''), n = store.everything().length, [got, setGot] = useState(false);
  const out = async () => { setBusy('out'); try { const r = await exportAll(); setGot(true); toast(`下載了 ${sizeText(r.size)}，裡面有 ${r.n} 個檔案`, { tone: 'ok' }); } catch (e) { toast(e.message || '沒有匯出成功。', { tone: 'bad' }); } setBusy(''); };
  const erase = async () => { setBusy('wipe'); const { wipeAll } = await import('./wipe.mjs'); await wipeAll(); };
  return html`<div class="cz-form"><p class="st-say">這台裝置上的 ${n} 筆內容、附件、版本紀錄、金鑰和設定都會刪掉，沒辦法復原。已經同步到別的地方的不會動。</p><${Btn} block icon=${got ? 'check' : 'download'} busy=${busy === 'out'} onClick=${out}>${got ? '再下載一次' : '先下載一份帶走'}</${Btn}><${Field} label="確定的話，輸入「全部刪除」" hint="下載的檔案沒有加密，放在自己信得過的地方。"><${Input} value=${word} onInput=${set} autocomplete="off" aria-label="輸入全部刪除" /></${Field}><${Btn} kind="danger" size="l" block disabled=${word.trim() !== '全部刪除'} busy=${busy === 'wipe'} onClick=${erase}>刪除全部資料</${Btn}><${Btn} kind="plain" block onClick=${() => close()}>先不要</${Btn}></div>`;
}
async function tidyFiles(again) {
  const list = await unusedFiles(); if (!list.length) return toast('沒有多出來的附件，都有人在用。');
  const size = list.reduce((n, f) => n + f.size, 0), names = list.slice(0, 5).map((f) => f.name).join('、');
  if (!(await confirm({ title: `清掉 ${list.length} 個沒有用到的附件？`, text: `一共 ${sizeText(size)}：${names}${list.length > 5 ? ' 等等' : ''}。沒有任何內容用到它們，清掉後不能復原。`, ok: '清掉', danger: true, icon: 'eraser' }))) return;
  await blobs.remove(list.map((f) => f.id)); toast(`清出 ${sizeText(size)}`, { tone: 'ok' }); again();
}
export default function Data() {
  const [m, , again] = useAsync(measure, []), [busy, set] = useState(''), kept = m?.persisted, sample = hasSamples();
  const keep = async () => { const ok = await db.persist(); settings.set('persist', ok ? 'yes' : 'no'); again(); toast(ok ? '瀏覽器答應不會自己清掉' : '瀏覽器這次沒答應。把芝芝加到主畫面、常常打開，之後會比較容易。', { tone: ok ? 'ok' : 'warn', ms: 6000 }); };
  const flip = async () => { set('sample'); try { if (sample) { await removeSamples(); toast('範例資料都移到垃圾桶了', { undo: true }); } else { await addSamples(); toast('範例資料放進來了'); } } catch (e) { toast(e.message, { tone: 'bad' }); } set(''); again(); };
  return html`<${Room} m=${m} />
    <${Group}><${Jump} id="kinds2" icon="database" title="各種資料各多少" meta=${m ? `${m.kinds.length} 種` : ''} onClick=${() => m && showKinds(m)} />
      <${Jump} icon="trash" title="垃圾桶" meta=${m ? `${m.kinds.reduce((n, k) => n + k.dead, 0)} 筆` : ''} href="#/trash" /><${Jump} icon="history" title="時光機" meta=${m ? sizeText(m.versions.bytes + m.points.bytes) : ''} href="#/history" />
      <${Jump} id="unused" icon="eraser" title="清掉沒有用到的附件" onClick=${() => tidyFiles(again)} /></${Group}>
    <${Group} title="不要弄丟"><${Line} id="persist" title="請瀏覽器不要自己清掉" sub=${kept ? '空間不夠時也不會動芝芝的資料。' : '很久沒開、或裝置空間不夠時，瀏覽器有可能清掉網站資料。'}>${kept ? html`<${State}>已經答應</${State}>` : html`<${Btn} size="s" onClick=${keep}>請它保留</${Btn}>`}</${Line}>
      <${Jump} id="sync" title="同步與備份" sub="存一份到別的地方，換手機也帶得走" href="#/sync" /></${Group}>
    <${Group} title="整理"><${Line} id="samples" title="範例資料" sub=${sample ? '清掉只會動範例，你自己的不會動。' : '放一組示範的筆記和待辦進來看看。'}><${Btn} size="s" busy=${busy === 'sample'} onClick=${flip}>${sample ? '清掉' : '放進來'}</${Btn}></${Line}>
      <${Jump} id="wipe" title="刪除全部資料" danger onClick=${() => sheet(({ close }) => html`<${Wipe} close=${close} />`, { title: '刪除全部資料', size: 's' })} /></${Group}>`;
}
