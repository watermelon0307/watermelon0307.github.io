// 比較兩份文件：左邊原本、右邊新的。加了、刪了、改了、搬動各自看得出來，每一處都可以選要不要用新的。
import { html, useMemo, useRef, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { inlineText, RICH_TYPES } from '../../fmt/blocks.mjs';
import { BlockView } from '../../editor/index.mjs';
import { Page, Btn, IconBtn, Icon, Check, Empty, List, Row, Search, Select, Skeleton, Note, Area, sheet, toast, pickFiles, useAsync, useFileDrop, useMore, cx } from '../../core/ui.mjs';
import { pairsOf, merged, countKinds, sayKinds, folded } from './compare-rows.mjs';
import { readSource, holdFile, holdText, shelf, canCompare, nameFor, placeFor, writeBack, saveAsNote } from './source.mjs';

const isText = (b) => RICH_TYPES.has(b.type) || /^s-/.test(b.type), urlFor = (a, b) => `#/writer/compare?${new URLSearchParams({ ...(a && { a }), ...(b && { b }) })}`;
// ── 選文件 ──
function Picker({ close, not }) {
  const [q, setQ] = useState(''), [paste, setPaste] = useState(null), [err, setErr] = useState(''), [files] = useAsync(shelf, []), all = useMemo(() => [...[...store.all('chapter'), ...store.all('note'), ...store.all('manuscript')].filter((o) => canCompare(o) && o.type !== 'volume'), ...(files || [])].filter((o) => o.id !== not).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')), [files]), list = q ? all.filter((o) => has(`${nameFor(o)} ${placeFor(o)}`, q)) : all, [n, mark] = useMore(list.length, 40);
  const file = async () => { const f = (await pickFiles({ accept: '.docx,.pdf,.txt,.md,.markdown,.html,.htm' }))?.[0]; if (!f) return; try { close(await holdFile(f)); } catch (e) { setErr(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '這個檔案讀不出來。'); } };
  if (paste !== null) return html`<div class="cz-form"><${Area} auto rows=${10} label="要比的文字" value=${paste} onInput=${setPaste} placeholder="貼上文字" /><${Btn} kind="primary" size="l" block disabled=${!paste.trim()} onClick=${() => close(holdText(paste))}>用這段文字</${Btn}></div>`;
  return html`<div class="wr-pk"><div class="wr-pk-a"><${Btn} icon="file-up" onClick=${file}>選檔案</${Btn}><${Btn} icon="clipboard-paste" onClick=${() => setPaste('')}>貼上文字</${Btn}></div>${err && html`<${Note} tone="bad">${err}</${Note}>`}
    <${Search} value=${q} onInput=${setQ} placeholder="找章節、筆記或檔案櫃裡的文件" />${list.length ? html`<${List}>${list.slice(0, n).map((o) => html`<${Row} key=${o.id} icon=${{ chapter: 'file-text', note: 'notebook', manuscript: 'book-open-text', file: 'file' }[o.kind]} title=${nameFor(o)} sub=${placeFor(o)} onClick=${() => close(o.id)} />`)}</${List}>${mark}` : html`<p class="wr-quiet">${q ? `找不到「${q}」。` : '還沒有章節或筆記，可以選檔案或貼上文字。'}</p>`}</div>`;
}
const pick = (title, not) => sheet(({ close }) => html`<${Picker} close=${close} not=${not} />`, { title, size: 'm' }).done;
function Source({ side, src, onPick, onVersion, onDrop }) {
  const ref = useRef(); useFileDrop(ref, ({ files }) => files?.[0] && onDrop(files[0])); const name = side === 'a' ? '原本' : '新的';
  return html`<div class="wr-cp-s" ref=${ref}><small>${name}</small><button type="button" onClick=${onPick}>${src ? html`<b>${src.title}</b>` : html`<b class="is-none">選一份文件</b>`}<${Icon} n="caret-down" /></button>${src?.versions?.length > 0 ? html`<${Select} size="s" label="哪個版本" value=${src.version} onChange=${onVersion} options=${[{ v: '', label: '現在的' }, ...src.versions.slice(0, 40).map((v) => ({ v: v.key, label: v.label }))]} />` : src?.sub ? html`<span>${src.sub}</span>` : null}</div>`;
}
// ── 一段 ──
const Words = ({ r, side }) => (r.words?.length ? r.words.filter((w) => w.op === 'same' || w.op === side).map((w, i) => (w.op === 'same' ? w.text : side === 'add' ? html`<ins key=${i}>${w.text}</ins>` : html`<del key=${i}>${w.text}</del>`)) : inlineText((side === 'add' ? r.b : r.a).content || '') || html`<i class="is-none">（空白的一行）</i>`);
const Text = ({ b, children }) => (isText(b) ? html`<p class=${cx(b.type === 'heading' && 'is-h', b.type === 'quote' && 'is-q')}>${children || inlineText(b.content || '') || '\u00a0'}</p>` : html`<${BlockView} blocks=${[b]} compact />`);
const Cell = ({ r, side }) => { const b = side === 'add' ? r.b : r.a; return !b ? null : r.op === 'add' || r.op === 'del' || !isText(b) ? html`<${Text} b=${b} />` : html`<${Text} b=${b}><${Words} r=${r} side=${side} /></${Text}>`; };
const TAG = { add: '加上', del: '刪掉', edit: '改寫', move: '搬到這裡' };
function Change({ x, on, set, refIt }) {
  const olds = x.type === 'move' ? [] : x.rows.filter((r) => r.a), news = x.rows.filter((r) => r.b);
  return html`<div class=${cx('wr-cp-r is-' + x.type, !on && 'is-off')} ref=${refIt} data-n=${x.n}><div class=${cx('wr-cp-a', olds.length && 'has')}>${olds.map((r, i) => html`<${Cell} key=${i} r=${r} side="del" />`)}</div>
    <div class="wr-cp-m"><${Check} on=${on} label=${`第 ${x.n + 1} 處用新的`} onChange=${set} /></div><div class=${cx('wr-cp-b', news.length && 'has')}>${x.type !== 'edit' && html`<small>${TAG[x.type]}</small>`}${news.map((r, i) => html`<${Cell} key=${i} r=${r} side="add" />`)}</div></div>`;
}
function Body({ a, b }) {
  const pane = usePane(), pairs = useMemo(() => pairsOf(a.blocks, b.blocks), [a.blocks, b.blocks]), [keep, setKeep] = useState(new Set()), [open, setOpen] = useState(new Set()), box = useRef(), at = useRef(-1), kinds = countKinds(pairs), rows = folded(pairs.rows, open), [n, mark] = useMore(rows.length, 120);
  useEffect(() => { setKeep(new Set()); at.current = -1; }, [pairs]);
  const flip = (k) => { const s = new Set(keep); if (!s.delete(k)) s.add(k); setKeep(s); }, jump = (d) => { const all = [...box.current.querySelectorAll('[data-n]')]; if (!all.length) return; at.current = (at.current + d + all.length) % all.length; const el = all[at.current]; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); all.forEach((x) => x.classList.toggle('is-at', x === el)); };
  // 存回哪一份：原本那份可以改就存那份；原本是舊版本或檔案，就存到新的那份（把選「留原本」的地方放回去）
  const target = a.editable ? a : b.editable ? b : null, same = target === b ? !keep.size : keep.size === pairs.total, out = () => merged(pairs, keep, a.blocks);
  const save = async () => { await writeBack(target.id, out()); toast(`存回「${target.title}」了`, { undo: true, tone: 'ok' }); }, note = async () => { const o = await saveAsNote(`${b.title}（合併）`, out()); toast('存成筆記了', { action: { label: '打開', run: () => pane.go('#/notes/' + o.id) } }); };
  if (!pairs.total) return html`<${Empty} title="兩份一模一樣" text=${`${a.blocks.length} 段都相同。`} />`;
  return html`<div class="wr-cp-h"><p aria-live="polite"><b>${pairs.total} 處不一樣</b>${sayKinds(kinds)}</p><${IconBtn} n="arrow-up" label="上一處" onClick=${() => jump(-1)} /><${IconBtn} n="arrow-down" label="下一處" onClick=${() => jump(1)} /><${Btn} size="s" kind="plain" onClick=${() => setKeep(keep.size ? new Set() : new Set(pairs.rows.filter((x) => x.type).map((x) => x.n)))}>${keep.size ? '全部用新的' : '全部留原本'}</${Btn}></div>
    <div class="wr-cp" ref=${box}>${rows.slice(0, n).map((x, i) => (x.fold !== undefined ? html`<button key=${'f' + x.fold} type="button" class="wr-cp-f" onClick=${() => setOpen(new Set([...open, x.fold]))}><${Icon} n="unfold-vertical" />${x.count} 段一樣</button>` : x.same ? html`<div key=${'s' + i} class="wr-cp-r is-same"><div class="wr-cp-a"><${Text} b=${x.a} /></div><div class="wr-cp-m" /><div class="wr-cp-b"><${Text} b=${x.b} /></div></div>` : x.ghost ? html`<div key=${'g' + x.n} class="wr-cp-r is-ghost"><div class="wr-cp-a has"><small>搬到別的地方</small><${Text} b=${x.a} /></div><div class="wr-cp-m" /><div class="wr-cp-b" /></div>` : html`<${Change} key=${x.n} x=${x} on=${!keep.has(x.n)} set=${() => flip(x.n)} />`))}${mark}</div>
    <div class="wr-cp-z">${target && (same ? html`<p>不想要的修改，把勾拿掉就會換回原本的。</p>` : html`<${Btn} kind="primary" size="l" onClick=${save}>存回「${[...target.title].slice(0, 14).join('')}」</${Btn}>`)}<${Btn} kind=${target ? 'plain' : 'primary'} size="l" onClick=${note}>存成新的筆記</${Btn}></div>`;
}
export function ComparePage({ query = {} }) {
  const pane = usePane(), ver = (ref) => store.get(String(ref || '').split('@')[0])?.version || 0, [src, bad, , busy] = useAsync(async () => {
    let [a, b] = await Promise.all([readSource(query.a), readSource(query.b)]);
    // 只給一份：先拿它最近的舊版本來比，這是最常想看的
    if (a && !query.b && a.versions?.length && !a.version) { b = a; a = await readSource(`${a.id}@${a.versions[0].key}`); } return { a, b };
  }, [query.a, query.b, ver(query.a), ver(query.b)]), { a, b } = src || {};
  const put = (side, ref) => { if (!ref) return; const now = { a: a?.ref, b: b?.ref, [side]: ref }; pane.go(urlFor(now.a, now.b), { replace: true }); }, choose = async (side) => put(side, await pick(side === 'a' ? '原本的那一份' : '新的那一份', (side === 'a' ? b : a)?.id)), drop = async (side, f) => { try { put(side, await holdFile(f)); } catch (e) { toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '這個檔案讀不出來', { tone: 'bad' }); } }, version = (side, s) => (v) => put(side, s.id + (v ? '@' + v : ''));
  return html`<${Page} title="比較兩份文件" back wide class="wr-compare"><div class="wr-cp-top"><${Source} side="a" src=${a} onPick=${() => choose('a')} onVersion=${version('a', a)} onDrop=${(f) => drop('a', f)} /><${IconBtn} n="arrow-left-right" label="左右對調" disabled=${!a || !b} onClick=${() => pane.go(urlFor(b?.ref, a?.ref), { replace: true })} /><${Source} side="b" src=${b} onPick=${() => choose('b')} onVersion=${version('b', b)} onDrop=${(f) => drop('b', f)} /></div>
    ${bad ? html`<${Note} tone="bad">這份文件讀不出來，換一份試試。</${Note}>` : busy && !src ? html`<${Skeleton} lines=${6} />` : a && b ? html`<${Body} key=${a.ref + b.ref} a=${a} b=${b} />` : html`<${Empty} small icon="git-compare" title=${a || b ? '再選一份' : '選兩份文件'} text="章節、筆記、檔案櫃裡的 Word、PDF、文字檔都可以，也可以直接拖進來。" />`}</${Page}>`;
}
