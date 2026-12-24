// 單一物件的版本紀錄。別的頁面用 openHistory(物件 id) 打開：列出每一版、和現在的差別、取名字、還原、另存。
import { html, useState, useEffect, signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { snapshot, dropVersion } from '../../core/versions.mjs';
import { db } from '../../core/db.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { ymd, timeOf, fmtRelDay } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { sheet, prompt, toast, menu, confirm, Btn, IconBtn, Seg, Note, Empty, Skeleton, Icon, useAsync, cx } from '../../core/ui.mjs';
import { Look, Compare } from './look.mjs';
import { compare, sayDiff } from './words.mjs';
import { bringBack, saveCopy, takeBlock, versionsByTime } from './past.mjs';
import { flushKeep, keepable } from './keep.mjs';

const changed = signal(0), dayText = (iso) => fmtRelDay(ymd(new Date(iso))), WHY = { 每天: '那天改之前', 自動: '自動留的' };
export const whyText = (v) => WHY[v.reason] || v.reason || '自動留的';
// 看某一版：差別或全文，下面兩顆按鈕。時光機的日期頁也用這一塊
export function Past({ id, data, at, exact = true, onDone, extra }) {
  const now = store.get(id), [way, setWay] = useState('diff'), [busy, set] = useState(false); if (!data) return exact ? html`<${Empty} small icon="history" title="那時候還沒有它" text="它是後來才新增的。" />` : html`<${Empty} small icon="history" title="那時候的樣子沒有留下來" text="它後來又改過，當時沒有留版本，所以找不回來。" />`;
  const back = async () => { set(true); try { await bringBack(id, data); toast(`「${titleOf(data)}」回到${at ? dayText(at) + ' ' + timeOf(at) : '之前'}的樣子了`, { undo: true }); changed.value++; onDone?.(); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); };
  const copy = () => { const o = saveCopy(data, at); toast('另存成新的一份了', { undo: true, action: routeOf(o) ? { label: '打開', run: () => go(routeOf(o)) } : undefined }); onDone?.(); };
  const same = now && compare(data, now).same;
  const take = now?.blocks && !now.sealed && !now.review ? async (row) => { if (await takeBlock(id, data, row)) { changed.value++; toast('放回來了，只換了這一段', { undo: true }); } else toast('這一段沒辦法單獨放回來，可以還原整則。', { tone: 'warn' }); } : null;
  return html`<div class="hs-past"><div class="hs-way">${extra}<${Seg} size="s" label="怎麼看" value=${way} options=${[{ v: 'diff', label: '和現在比' }, { v: 'full', label: '當時的樣子' }]} onChange=${setWay} /></div>
    ${!exact && html`<${Note}>那天沒有留下，這是最接近的一份（${at ? `${dayText(at)} ${timeOf(at)}` : '時間不明'}）。</${Note}>`}
    <div class="hs-body">${way === 'diff' ? (now ? html`<${Compare} a=${data} b=${now} take=${take} />` : html`<${Look} o=${data} />`) : html`<h3>${titleOf(data)}</h3><${Look} o=${data} />`}</div>
    <footer><${Btn} kind="primary" size="l" block busy=${busy} disabled=${same || !now} onClick=${back}>${same ? '現在就是這個樣子' : '還原成這個樣子'}</${Btn}><${Btn} kind="plain" block icon="copy-plus" onClick=${copy}>另存成新的一份</${Btn}></footer></div>`;
}
function Versions({ id }) {
  const o = store.get(id), [cur, setCur] = useState(0), [say, setSay] = useState({}), [list, , again] = useAsync(async () => { await flushKeep().catch(() => {}); return versionsByTime(id); }, [id, changed.value]);
  // 每一版後來改了什麼：一版一版算，不要一次卡住
  useEffect(() => { if (!list || !o) return; let live = true; (async () => { for (let i = 0; i < Math.min(list.length, 80) && live; i++) { const next = i ? list[i - 1].data : o, t = sayDiff(compare(list[i].data, next)); if (live) setSay((s) => ({ ...s, [list[i].key]: t })); await new Promise((ok) => setTimeout(ok)); } })(); return () => { live = false; }; }, [list, o?.updatedAt]);
  if (!o) return html`<${Empty} small icon="trash" title="它已經永久刪除了" />`; if (!list) return html`<${Skeleton} lines=${5} />`;
  const v = cur && list.find((x) => x.key === cur);
  const rename = async (x) => { const t = await prompt({ title: '這一版叫什麼', text: '取了名字的不會被自動清掉。', value: x.label, placeholder: '例如：交出去之前' }); if (t === null) return; await db.write('versions', [{ ...x, label: t.trim() }]); again(); };
  const drop = async (x) => { if (await confirm({ title: '丟掉這一版？', text: '只丟這一版，現在的內容不受影響。', ok: '丟掉', danger: true })) { await dropVersion(x.key); setCur(0); again(); } };
  if (v) return html`<div class="hs-one"><header><${IconBtn} n="arrow-left" label="回到版本清單" onClick=${() => setCur(0)} /><div><b>${v.label || `${dayText(v.at)} ${timeOf(v.at)}`}</b><small>${v.label ? `${dayText(v.at)} ${timeOf(v.at)}` : whyText(v)}</small></div><${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, [{ label: v.label ? '改名字' : '取名字', icon: 'pencil', run: () => rename(v) }, { label: '丟掉這一版', icon: 'trash', danger: true, run: () => drop(v) }])} /></header><${Past} key=${v.key} id=${id} data=${v.data} at=${v.at} onDone=${() => setCur(0)} /></div>`;
  const save = async () => { const t = await prompt({ title: '留住現在這一版', value: '', placeholder: '例如：交出去之前', ok: '留住' }); if (t === null) return; await snapshot(id, '自己留的', { label: t.trim() || '自己留的', force: true }); again(); toast('留好了'); };
  const when = (x) => `${dayText(x.at)} ${timeOf(x.at)}`, told = (x) => [x.label && when(x), !['每天', '自動', '自己留的'].includes(x.reason) && whyText(x), say[x.key] && (say[x.key] === '一樣' ? '後來沒有改' : `後來改了${say[x.key]}`)].filter(Boolean).join('，');
  return html`<div class="hs-vers">${keepable(o) ? html`<${Btn} block icon="bookmark" onClick=${save}>留住現在這一版</${Btn}>` : html`<p class="cz-dim">上鎖和密碼箱裡的內容不會自動留版本。</p>`}
    <ol class="hs-line"><li class="is-now"><i /><div><b>現在</b><small>${dayText(o.updatedAt)} ${timeOf(o.updatedAt)} 改的</small></div></li>${list.map((x) => html`<li key=${x.key} class=${cx(x.label && 'is-named')}><i /><button type="button" onClick=${() => setCur(x.key)}><span><b>${x.label || when(x)}</b><small>${told(x)}</small></span><${Icon} n="caret-right" size=${16} /></button></li>`)}</ol>
    ${!list.length && html`<p class="cz-dim">還沒有之前的版本。從現在起，每天第一次修改前會自動留一份。</p>`}</div>`;
}
/** 打開某個物件的版本紀錄。回傳 { close, done }；找不到就提示並回 null */
export function openHistory(id) {
  const o = store.peek(id); if (!o) { toast('找不到這一個，它可能已經永久刪除了。', { tone: 'warn' }); return null; }
  return sheet(() => html`<${Versions} id=${id} />`, { title: '版本紀錄', sub: titleOf(o), icon: 'history', side: true, size: 'm' });
}
