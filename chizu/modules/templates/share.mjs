// 模板檔的匯出與匯入。匯入一定先看過內容再放進來；檔案裡的東西都已經整理過，不會執行任何程式。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { sheet, toast, pickFiles, download, Btn, Check, Note, Icon, loadCSS } from '../../core/ui.mjs';
import { readFile, writeFile, typeOf, MAX_FILE } from './format.mjs';
import { filesOf, adoptFiles } from './kinds.mjs';
import { Look } from './look.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const trouble = (e) => toast(e.message || String(e), { tone: 'bad' });
const nameOf = (t) => t.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || '模板';
/** 存成檔案，用到的圖片一起放進去 */
export async function exportItems(list) {
  const text = writeFile(list, await filesOf(list.map((t) => t.body))); if (text.length > MAX_FILE) throw new Error('裡面的圖片太大了，超過 12 MB。把大張的照片拿掉再匯出。');
  download(text, `${nameOf(list.length === 1 ? list[0].title : `${list.length}份模板`)}.chizu-template.json`, 'application/json'); toast(list.length === 1 ? '匯出了，裡面沒有你的帳號和金鑰' : `匯出 ${list.length} 份`, { tone: 'ok' });
}
const risky = (t) => (t.type === 'flow' ? '放進來是關著的，打開前先看過步驟' : t.type === 'agent' ? '放進來先只給他看的權限' : t.type === 'app' && t.body.spec.automations?.length ? '附的自動化是關著的' : '');
function Bring({ got, close }) {
  const [off, setOff] = useState(() => new Set()), [busy, setBusy] = useState(false), pick = got.list.filter((_, i) => !off.has(i));
  const save = async () => { setBusy(true); try { const list = await adoptFiles(pick, got.files), made = store.tx(`匯入 ${list.length} 份模板`, () => list.map((t) => store.create('template', { ...t, files: {}, from: 'file' }))); close(made); toast(made.length === 1 ? `「${made[0].title}」放進來了` : `放進來 ${made.length} 份模板`, { undo: true, tone: 'ok' }); go(made.length === 1 ? '#/templates/' + made[0].id : '#/templates?t=mine'); } catch (e) { trouble(e); setBusy(false); } };
  return html`<div class="tp-bring"><ul>${got.list.map((t, i) => html`<li key=${i}><span class="tp-frame"><${Look} t=${t} /></span><div><b>${t.title}</b><small>${typeOf(t.type).name}${t.vars.length ? `・要填 ${t.vars.length} 格` : ''}</small>${t.desc && html`<p>${t.desc}</p>`}${risky(t) && html`<p class="is-tip"><${Icon} n="info" size=${15} />${risky(t)}</p>`}</div>${got.list.length > 1 && html`<${Check} on=${!off.has(i)} label=${`放進「${t.title}」`} onChange=${() => setOff((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; })} />`}</li>`)}</ul>
    ${got.skipped.length > 0 && html`<${Note} tone="warn">有 ${got.skipped.length} 份讀不出來：${got.skipped.map((s) => `${s.title}（${s.why}）`).join('、')}</${Note}>`}<footer class="cz-btns"><${Btn} onClick=${() => close()}>不要</${Btn}><${Btn} kind="primary" busy=${busy} disabled=${!pick.length} onClick=${save}>放進我的模板</${Btn}></footer></div>`;
}
/** 讀一個檔案。不是模板檔就告訴人該去哪裡開 */
export async function bring(file) {
  if (file.size > MAX_FILE) throw new Error('這個檔案太大了，模板最多 12 MB'); const got = readFile(await file.text());
  return sheet(({ close }) => html`<${Bring} got=${got} close=${close} />`, { title: got.list.length === 1 ? '匯入模板' : `匯入 ${got.list.length} 份模板`, size: 'm' }).done;
}
export async function openImport() { const [f] = await pickFiles({ accept: '.json' }); if (!f) return; try { await bring(f); } catch (e) { if (e.other) toast(`${e.message}，它是別種芝芝檔案`, { tone: 'bad', action: { label: '用商店打開', run: () => import('../store/install.mjs').then((m) => m.openFile(f)) } }); else trouble(e); } }
