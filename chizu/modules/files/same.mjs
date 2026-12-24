// 重複與相似：一組一組並排看，選要留的那一個，其他的併過去（引用一起改），多的放進垃圾桶。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf, kindInfo } from '../../core/registry.mjs';
import { Page, Btn, Icon, Seg, Empty, Progress, lightbox, confirm, dialog, toast, cx } from '../../core/ui.mjs';
import { fmtDate } from '../../core/time.mjs';
import { load, loaded, allRows, rowOf, withJob } from './data.mjs';
import { mergeInto, mergePlan } from './merge.mjs';
import { scanSame, scanLike, likeThis } from './scan.mjs';
import { bestOf } from './hash.mjs';
import { sizeText } from './types.mjs';
import { Thumb } from './thumbs.mjs';

// 使用者說過「不是同一張」的記起來。記的是長相算出來的號碼，不是檔案 id，免得被當成有人在用
const mark = (g) => { let n = 5381; for (const c of g.map((r) => r.look).sort().join('')) n = ((n * 33) ^ c.charCodeAt(0)) >>> 0; return n.toString(36); };
const extra = (g, keep) => g.filter((r) => r.id !== keep).reduce((n, r) => n + r.size, 0);
const nameOf = (o) => `${kindInfo(o.kind).name}「${titleOf(o)}」`;
const usedIn = (r) => (r.owners.length ? `用在「${titleOf(store.peek(r.owners[0].id))}」${r.owners.length > 1 ? `等 ${r.owners.length} 處` : ''}` : '沒有內容在用');
/** 要換掉別的內容在用的圖，先列清楚哪一筆會變成哪一張 → 'all' 換｜'free' 只收沒人用的｜undefined 取消 */
const askSwap = (p) => dialog(({ close }) => html`<div class="cz-ask"><h3>${p.swaps.length} 個地方會換成另一張圖</h3><p>這幾張只是很像，不是同一張。換了以後，下面這些內容看到的就是右邊那張。</p>
  <ul class="fx-swap">${p.swaps.map(({ r, o }) => html`<li key=${r.id + o.id}><${Thumb} r=${r} /><${Icon} n="arrow-right" /><${Thumb} r=${p.keep} /><span><b>${nameOf(o)}</b><small>${r.name} 換成 ${p.keep.name}</small></span></li>`)}</ul>${p.held.length > 0 && html`<p>${heldText(p.held)}</p>`}
  <footer><${Btn} onClick=${() => close()}>取消</${Btn}>${p.same.length + p.loose.length > 0 && html`<${Btn} onClick=${() => close('free')}>只收沒人用的</${Btn}>`}<${Btn} kind="primary" onClick=${() => close('all')}>換成同一張</${Btn}></footer></div>`, { size: 'm' }).done;
const heldText = (held) => `${held.map(({ r, by }) => `「${r.name}」是${nameOf(by[0])}的原檔`).slice(0, 2).join('，')}${held.length > 2 ? `，還有 ${held.length - 2} 張也是` : ''}，會留著。`;
/** 併進 keep。會動到別的內容的先問 → 做了什麼，或 null（取消、沒有能收的） */
async function mergeAsk(keep, drops) {
  const p = await mergePlan(keep, drops), how = p?.swaps.length ? await askSwap(p) : 'free'; if (!p || !how) return null;
  const r = await mergeInto(keep, drops, { swap: how === 'all' }); if (!r.bin.length) { toast(r.held.length ? heldText(r.held) : '沒有能收掉的', { icon: 'info' }); return null; } return r;
}
export async function freeNow(bin, size) { if (!await confirm({ title: '現在就空出來？', text: `會永久刪掉 ${bin.length} 個檔案，空出 ${sizeText(size)}，沒辦法再復原。`, ok: '永久刪除', danger: true })) return; const { purge } = await import('../trash/purge.mjs'); await purge(bin); toast(`空出 ${sizeText(size)}`, { icon: 'check' }); }

function One({ r, on, many, onKeep, onLook }) {
  return html`<div class=${cx('fx-one', on && 'is-on')}><button type="button" class="fx-one-p" aria-label=${`放大看 ${r.name}`} onClick=${onLook}><${Thumb} r=${r} big /></button><button type="button" class="fx-one-t" role="radio" aria-checked=${on} onClick=${onKeep}><span class="fx-dot">${on && html`<${Icon} n="check" />`}</span><span><b>${r.name}</b><small>${[sizeText(r.size), r.w && `${r.w} × ${r.h}`, r.at && fmtDate(r.at.slice(0, 10), { week: false })].filter(Boolean).join('・')}</small><small>${usedIn(r)}</small></span>${on && many && html`<em>留這個</em>`}</button></div>`;
}
function Group({ g, onDone, onSkip }) {
  const [keep, setKeep] = useState(bestOf(g).id), [busy, setBusy] = useState(false), look = (i) => (g[0].type === 'image' ? lightbox(g.map((r) => ({ blobId: r.id, caption: `${r.name}・${sizeText(r.size)}` })), i) : import('./viewers.mjs').then(async (m) => m.openTemp(await (await import('./data.mjs')).fileOf(g[i]))));
  const run = async () => { setBusy(true); try { const r = await mergeAsk(keep, g.filter((x) => x.id !== keep).map((x) => x.id)); if (!r) return; onDone(g); toast(`留下「${rowOf(keep)?.name}」${r.count ? `，${r.count} 個地方改用它` : ''}${r.held.length ? `。${heldText(r.held)}` : ''}`, { icon: 'check', undo: store.addUndo('合併檔案', r.undo), action: { label: '現在就空出來', run: () => freeNow(r.bin, r.size) }, ms: 9000 }); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  // 很像的只算得出沒人用的那幾張：有人在用的，收不收要看使用者
  const save = onSkip ? extra(g.filter((r) => r.id === keep || !r.owners.length), keep) : extra(g, keep);
  return html`<section class="fx-grp"><div class="fx-grp-l" role="radiogroup" aria-label="留哪一個">${g.map((r, i) => html`<${One} key=${r.id} r=${r} many on=${keep === r.id} onKeep=${() => setKeep(r.id)} onLook=${() => look(i)} />`)}</div><footer>${onSkip && html`<${Btn} size="s" kind="plain" onClick=${() => onSkip(g)}>不是同一張</${Btn}>`}<${Btn} size="s" icon="merge" busy=${busy} onClick=${run}>${onSkip ? '只留這張' : '合併成一個'}${save ? `，省 ${sizeText(save)}` : ''}</${Btn}></footer></section>`;
}
function Like({ row, onBack }) {
  const [list, setList] = useState(null), [prog, setProg] = useState(null), [sel, setSel] = useState(new Set()), pane = usePane();
  useEffect(() => { const c = new AbortController(); likeThis(row, allRows(), { signal: c.signal, step: (n, of) => setProg({ n, of }) }).then(setList, () => {}); return () => c.abort(); }, [row.id]);
  const word = (g) => (g <= 5 ? '幾乎一樣' : g <= 12 ? '很像' : '有點像'), flip = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; }), drops = [...sel], size = drops.reduce((n, id) => n + (rowOf(id)?.size || 0), 0);
  const run = async () => { const r = await mergeAsk(row.id, drops); if (!r) return; setList(list.filter((x) => !r.gone.includes(x.id))); setSel(new Set()); toast(`${r.bin.length} 張併進「${row.name}」${r.held.length ? `。${heldText(r.held)}` : ''}`, { icon: 'check', undo: store.addUndo('合併檔案', r.undo) }); };
  return html`<${Page} title="相似的圖" back=${onBack} note=${row.name} foot=${sel.size ? html`<div class="fx-foot"><span>選了 ${sel.size} 張</span><${Btn} kind="primary" onClick=${run}>併進這一張，省 ${sizeText(size)}</${Btn}></div>` : null}><div class="fx-lk"><button type="button" class="fx-lk-me" onClick=${() => pane.go('#/files/all?f=' + row.id)}><${Thumb} r=${row} big /></button>
    <div>${!list ? html`<div class="fx-scan"><p>正在一張一張比對${prog ? `（${prog.n} / ${prog.of}）` : ''}</p><${Progress} value=${prog?.n || 0} max=${prog?.of || 1} label="比對圖片" /></div>` : list.length ? html`<p class="fx-quiet fx-reading">點一下選起來，可以併進這一張。</p><div class="fx-grid">${list.map((r) => html`<div key=${r.id} class=${cx('fx-tile', sel.has(r.id) && 'is-sel')}><button type="button" aria-pressed=${sel.has(r.id)} onClick=${() => flip(r.id)}><${Thumb} r=${r} big /><b>${r.name}</b><small>${word(r.gap)}・${sizeText(r.size)}</small></button><i class="fx-pick">${sel.has(r.id) && html`<${Icon} n="check" />`}</i></div>`)}</div>` : html`<${Empty} icon="images" title="沒有相似的圖" text="檔案櫃裡沒有和它很像的。" />`}</div></div></${Page}>`;
}

export default function Same({ query = {} }) {
  const pane = usePane(), [tab, setTab] = useState(query.tab === 'like' ? 'like' : 'same'), [loose, setLoose] = useState(false), [got, setGot] = useState({}), [prog, setProg] = useState(null), ctl = useRef(null), key = tab === 'same' ? 'same' : loose ? 'loose' : 'like'; useEffect(() => { load(); return () => ctl.current?.abort(); }, []);
  const scan = () => { ctl.current?.abort(); const c = new AbortController(), o = { signal: c.signal, step: (n, of, name) => setProg({ n, of, name }) }; ctl.current = c; setProg({ n: 0, of: 0 }); (tab === 'same' ? scanSame(allRows(), o) : scanLike(allRows(), { ...o, limit: loose ? 22 : 11 })).then((l) => { if (!c.signal.aborted) { setGot((g) => ({ ...g, [key]: l })); setProg(null); } }, (e) => { if (ctl.current === c) { setProg(null); if (e.name !== 'AbortError') toast(e.message, { tone: 'bad' }); } }); };
  useEffect(() => { if (loaded.value && !query.like && !got[key]) scan(); }, [loaded.value, key, !!query.like]);
  if (query.like && loaded.value) { const r = rowOf(query.like); if (r) return html`<${Like} key=${r.id} row=${r} onBack=${() => pane.back()} />`; }
  const skip = settings.get('files.notsame', []), list = (got[key] || []).map((g) => g.map((r) => rowOf(r.id) && { ...r, ...rowOf(r.id) }).filter(Boolean)).filter((g) => g.length > 1 && (tab === 'same' || !skip.includes(mark(g)))), save = list.reduce((n, g) => n + extra(g, bestOf(g).id), 0);
  const drop = (g) => setGot((x) => Object.fromEntries(Object.entries(x).map(([k, l]) => [k, l.filter((y) => !y.some((r) => g.some((z) => z.id === r.id)))]))), no = (g) => { settings.set('files.notsame', [...skip, mark(g)].slice(-300)); toast('以後不會再列這一組'); };
  const all = async () => {
    if (!await confirm({ title: `合併 ${list.length} 組一樣的檔案`, text: `每一組留下有人在用、比較早的那一個，其他 ${list.reduce((n, g) => n + g.length - 1, 0)} 個放進垃圾桶。用到它們的地方會自動改成留下的那個。`, ok: '全部合併' })) return; const steps = [], bin = []; let size = 0;
    await withJob('合併', list.length, async ({ signal, step }) => { for (const [i, g] of list.entries()) { if (signal.aborted) break; step(i, g[0].name); const keep = bestOf(g).id, r = await mergeInto(keep, g.filter((x) => x.id !== keep).map((x) => x.id)); if (r) { steps.push(r.undo); bin.push(...r.bin); size += r.size; } } });
    const id = store.addUndo('合併一樣的檔案', () => steps.reverse().forEach((f) => f())); setGot((x) => ({ ...x, same: [] })); toast(`合併好 ${steps.length} 組`, { icon: 'check', undo: id, action: { label: '現在就空出來', run: () => freeNow(bin, size) }, ms: 9000 });
  };
  return html`<${Page} title="重複與相似" back=${pane.size !== 'wide'} note=${list.length && !prog ? `${list.length} 組` : ''} actions=${tab === 'same' && list.length > 1 && !prog && html`<${Btn} kind="primary" onClick=${all}>全部合併，省 ${sizeText(save)}</${Btn}>`} more=${[{ label: '重新掃描', icon: 'arrows-clockwise', run: scan }]}
      tabs=${html`<div class="fx-find"><${Seg} label="看哪一種" value=${tab} onChange=${setTab} options=${[{ v: 'same', label: '完全一樣' }, { v: 'like', label: '很像的圖' }]} />${tab === 'like' && html`<${Seg} size="s" label="多像才算" value=${loose} onChange=${setLoose} options=${[{ v: false, label: '嚴格' }, { v: true, label: '寬鬆' }]} />`}</div>`}>
    ${tab === 'like' && !prog && html`<p class="fx-quiet fx-hint">收據、文件、白底的圖，要幾乎一模一樣才會列出來。</p>`}
    ${prog ? html`<div class="fx-scan"><p>${tab === 'same' ? '正在比對內容' : '正在一張一張看圖'}${prog.of ? `（${prog.n} / ${prog.of}）` : ''}</p><${Progress} value=${prog.n} max=${prog.of || 1} label="掃描" /><small>${prog.name || ''}</small><${Btn} size="s" onClick=${() => { ctl.current?.abort(); setProg(null); setGot((g) => ({ ...g, [key]: g[key] || [] })); }}>停止</${Btn}></div>`
    : !got[key] ? null : list.length ? html`<div class="fx-grps">${list.map((g) => html`<${Group} key=${g.map((r) => r.id).join()} g=${g} onDone=${drop} onSkip=${tab === 'like' ? no : null} />`)}</div>` : html`<${Empty} icon=${tab === 'same' ? 'copy-check' : 'images'} title=${tab === 'same' ? '沒有重複的檔案' : '沒有很像的圖'} text=${tab === 'same' ? '每個檔案的內容都不一樣。' : loose ? '' : '換成「寬鬆」會多找一些。'} />`}</${Page}>`;
}
