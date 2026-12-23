// 回到以前：選一個時間點或一個備份檔 → 先看會放回什麼 → 選好才放。放之前會先在這台留一個還原點。
import { html, useState, useEffect, useAsync, useMemo } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf, kindInfo, iconOf } from '../../core/registry.mjs';
import { Page, Section, List, Row, Btn, Icon, Check, Note, Empty, Spinner, Progress, Skeleton, Field, Input, pickFiles, sheet, toast, prompt, useMore, loadCSS } from '../../core/ui.mjs';
import { fmtDate, hm, toDate, dateOf } from '../../core/time.mjs';
import { restorePoints, openPoint, openFile, compare, restore, sizeText } from '../../sync/index.mjs';
import { when } from './look.mjs';
import { labelOf } from './values.mjs';
import { Oops } from './bits.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
let opened = null;                                         // 從檔案打開的那一份，換頁回來還在；重新整理就要再選一次
// 不對就留在原地說哪裡不對，不用重來
function Pass({ label, ok, open, close }) {
  const [pass, set] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = async () => { if (!pass || busy) return; setBusy(true); setError(''); try { close(await open(pass)); } catch (e) { setError(e.message); setBusy(false); } };
  return html`<div class="cz-form"><${Field} label=${label} error=${error}><${Input} type="password" value=${pass} onInput=${set} onEnter=${run} auto aria-label=${label} /></${Field}><${Btn} kind="primary" block busy=${busy} disabled=${!pass} onClick=${run}>${ok}</${Btn}></div>`;
}
/** 打開一個備份檔，需要密語就問 → 份或 null */
export async function openBackup(file) { try { return await openFile(file); } catch (e) { if (e.code !== 'locked') throw e; return (await sheet(({ close }) => html`<${Pass} label="匯出時設的通關密語" ok="打開" open=${(password) => openFile(file, { password })} close=${close} />`, { title: '這個檔案有加密', sub: file.name, size: 's' }).done) || null; } }
export async function openFrom(pane, file) { const pack = await openBackup(file); if (pack) { opened = pack; pane.go('#/sync/restore/file/' + Date.now().toString(36)); } }

function Points({ only }) {
  const pane = usePane(), [data, error, again] = useAsync(() => restorePoints({ only }), [only]), [busy, setBusy] = useState(false), [bad, setBad] = useState(null), points = data?.points.filter((p) => p.at) || [], days = new Map(), [n, more] = useMore(points.length, 40); for (const p of points.slice(0, n)) { const d = dateOf(p.at); (days.get(d) || days.set(d, []).get(d)).push(p); }
  const file = async () => { const [f] = await pickFiles({ accept: '.zip,.chizu,.json' }); if (!f) return; setBusy(true); setBad(null); try { await openFrom(pane, f); } catch (e) { setBad(e); } setBusy(false); };
  const snap = async () => { const label = await prompt({ title: '留一個還原點', text: '記住這台現在的樣子，之後可以回來。', placeholder: '例如：大整理之前', ok: '留下來' }); if (label === null) return; const { createSnapshot } = await import('../../flow/nodes/backup.mjs'); await createSnapshot(label.trim() || '自己留的', { by: 'user' }); toast('留好了', { tone: 'ok' }); again(); };
  return html`<${Page} title="回到以前" class="sy" back=${() => pane.go('#/sync')} more=${[{ label: '留一個還原點', icon: 'plus', run: snap }]}>
    <div class="sy-line"><p class="sy-say">選一個時間，會先列出和現在差在哪裡。</p><${Btn} icon="folder-open" busy=${busy} onClick=${file}>打開備份檔</${Btn}></div>${bad && html`<${Oops} e=${bad} />`}${error && html`<${Oops} e=${error}><${Btn} size="s" onClick=${again}>再試一次</${Btn}></${Oops}>`}
    ${data?.errors.map((e) => html`<${Note} key=${e.place} tone="warn" icon="cloud-off"><b>「${e.name}」現在讀不到</b><p>${e.message}</p></${Note}>`)}
    ${!data && !error ? html`<${Skeleton} lines=${6} />` : data && !points.length ? html`<${Empty} icon="history" title="還沒有可以回去的時間" text="備份過之後，每一次都會留在這裡。也可以打開以前存下來的檔案。" action=${html`<${Btn} onClick=${() => pane.go('#/sync')}>去備份</${Btn}>`} />` : [...days].map(([d, l]) => html`<${Section} key=${d} title=${fmtDate(d, { week: false })}><${List}>${l.map((p) => html`<${Row} key=${p.from + p.id} icon=${p.from === 'device' ? 'smartphone' : 'cloud'} title=${`${hm(toDate(p.at))}${p.label ? `　${p.label}` : ''}`} sub=${[p.name, p.count !== undefined && `${p.count} 項`, p.bytes && sizeText(p.bytes)].filter(Boolean).join('・')} href=${`#/sync/restore/${p.from}/${p.id}`} end=${html`<${Icon} n="caret-right" class="sy-go" />`} />`)}</${List}></${Section}>`)}${more}
  </${Page}>`;
}
const Pick = ({ o, on, flip, sub }) => html`<label class="sy-pick"><${Check} on=${on} onChange=${flip} label=${`放回「${titleOf(o)}」`} /><${Icon} n=${iconOf(o)} /><span><b>${titleOf(o) || '未命名'}</b><small>${sub}</small></span></label>`;
function Group({ title, note, list, sel, setSel, sub, get = (x) => x }) {
  const ids = list.map((x) => get(x).id), n = ids.filter((i) => sel.has(i)).length, [show, more] = useMore(list.length, 60), all = () => setSel((s) => { const x = new Set(s); for (const i of ids) n === ids.length ? x.delete(i) : x.add(i); return x; }), flip = (i) => setSel((s) => { const x = new Set(s); x.has(i) ? x.delete(i) : x.add(i); return x; });
  return html`<${Section} title=${title} note=${`${list.length} 項`} action=${html`<${Btn} kind="plain" onClick=${all}>${n === ids.length ? '都不選' : '全選'}</${Btn}>`}>${note && html`<p class="sy-say">${note}</p>`}<div class="sy-picks">${list.slice(0, show).map((x) => html`<${Pick} key=${get(x).id} o=${get(x)} on=${sel.has(get(x).id)} flip=${() => flip(get(x).id)} sub=${sub(x)} />`)}</div>${more}</${Section}>`;
}
function Detail({ from, id }) {
  const pane = usePane(), [pack, setPack] = useState(null), [run, setRun] = useState(null), [error, setError] = useState(null), [sel, setSel] = useState(new Set()), [busy, setBusy] = useState(false), up = () => pane.go('#/sync/restore');
  useEffect(() => {
    let on = true; setPack(null); setError(null); (async () => {
      if (from === 'file') { if (!opened) throw Object.assign(new Error('要再選一次那個檔案'), { steps: ['重新整理之後，瀏覽器不會記得選過的檔案'] }); return opened; }
      const { points } = await restorePoints({ only: from }), p = points.find((x) => x.id === id); if (!p) throw Object.assign(new Error('找不到這個時間點'), { steps: ['可能太久以前，已經整理掉了'] }); return openPoint(p, { report: (x) => on && setRun(x) });
    })().then((x) => on && setPack(x), (e) => on && setError(e)); return () => { on = false; };
  }, [from, id]);
  const c = useMemo(() => pack && compare(pack), [pack]); useEffect(() => { if (c) setSel(new Set([...c.missing, ...c.trashed].map((o) => o.id))); }, [c]);
  if (error) return html`<${Page} title="回到以前" class="sy" back=${up}><${Oops} e=${error}><${Btn} size="s" onClick=${up}>回清單</${Btn}></${Oops}></${Page}>`;
  if (!c) return html`<${Page} title="回到以前" class="sy" back=${up}><div class="sy-wait"><${Spinner} /><p>${run?.text || '讀回內容'}</p>${run && html`<${Progress} value=${run.at || 0} label="進度" />`}</div></${Page}>`;
  const kind = (o) => kindInfo(o.kind)?.name || '', go = async () => { setBusy(true); try { const r = await restore(pack, { ids: [...sel], report: setRun }); toast(`放回 ${r.back} 項${r.changed ? `，改回 ${r.changed} 項` : ''}${r.lost?.length ? `。有 ${r.lost.length} 個附件找不到` : ''}`, { undo: r.undo, tone: r.lost?.length ? 'warn' : 'ok' }); up(); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  const nothing = !c.missing.length && !c.trashed.length && !c.changed.length;
  return html`<${Page} title=${pack.at ? when(pack.at) : pack.label} note=${pack.at ? pack.label : ''} class="sy" back=${up} foot=${nothing ? null : html`<div class="sy-foot"><${Btn} kind="primary" size="l" busy=${busy} disabled=${!sel.size} onClick=${go}>${sel.size ? `放回 ${sel.size} 項` : '選要放回的'}</${Btn}></div>`}>
    ${nothing ? html`<${Empty} icon="circle-check" title=${c.same ? '和現在一樣' : '這一份是空的'} text=${c.same ? `這一份的 ${c.same} 項，現在都還在，也沒有改過。` : '裡面沒有可以放回來的內容。'}/>` : html`<p class="sy-say">${[[c.same && `${c.same} 項和現在一樣`, c.extra.length && `${c.extra.length} 項是之後才有的，不會動`].filter(Boolean).join('，'), '放之前會先留一個還原點'].filter(Boolean).join('。')}。</p>`}
    ${pack.short && html`<${Note} tone="warn" icon="circle-alert">有一部分讀不到，這裡可能不是最新的。</${Note}>`}
    ${c.missing.length > 0 && html`<${Group} title="現在沒有了" list=${c.missing} sel=${sel} setSel=${setSel} sub=${kind} />`}${c.trashed.length > 0 && html`<${Group} title="在垃圾桶裡" list=${c.trashed} sel=${sel} setSel=${setSel} sub=${kind} />`}
    ${c.changed.length > 0 && html`<${Group} title="後來改過" note="勾起來的會改回當時的樣子。" list=${c.changed} get=${(x) => x.then} sel=${sel} setSel=${setSel} sub=${(x) => `${kind(x.then)}・${[...new Set(x.keys.map((k) => labelOf(x.then, k)))].slice(0, 3).join('、')}不一樣`} />`}
    ${pack.vaults?.length > 0 && html`<${Section} title="密碼箱"><${List}>${pack.vaults.map((v, i) => html`<${Row} key=${i} icon="key-round" title=${v.device ? `「${v.device}」的密碼箱` : '這一份裡面有密碼箱'} sub=${`${v.device ? `${when(v.at)}・` : ''}要用當時的主密碼打開`} end=${html`<${Btn} size="s" onClick=${() => askVault(v.text)}>放回</${Btn}>`} />`)}</${List}></${Section}>`}
  </${Page}>`;
}
async function askVault(text) {
  const r = await sheet(({ close }) => html`<${Pass} label="當時的主密碼" ok="放回密碼箱" open=${async (password) => (await import('../vault/io.mjs')).restoreVault(text, { password })} close=${close} />`, { title: '放回密碼箱', sub: '會和現在的合在一起', size: 's' }).done;
  if (r) toast(`密碼箱放回 ${r.added} 筆${r.updated ? `，更新 ${r.updated} 筆` : ''}${r.same ? `，${r.same} 筆本來就有` : ''}`, { tone: 'ok' });
}
export default function Restore({ path, query }) { return path[1] ? html`<${Detail} key=${path.join('/')} from=${path[0]} id=${path[1]} />` : html`<${Points} only=${query.at} />`; }
