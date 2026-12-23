// 收件箱：左邊是丟進來的東西，右邊一次整理一則。手機上點一則就進到整理的畫面，整理完自動換下一則。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs, useBlobUrl } from '../../core/blobs.mjs';
import { runTool, tools } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo, fmtRelDay, dateOf, today, addDays, atISO, startOfWeek, timeOf, hasTime } from '../../core/time.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Duo, Btn, IconBtn, Icon, Seg, Empty, Img, ObjChip, menu, toast, confirm, lightbox, sheet, pickFiles, useTalk, useAsync, useNow, useDebounced, useFileDrop, usePress, useHotkey, copyText, download, cx, isPhone } from '../../core/ui.mjs';
import { waiting, later, sorted, headOf, textOf, hostOf, suggest, briefOf, duplicatesOf, mergeItems, putBack, drop, convert, FROM } from './sort.mjs';
import { Plan, start, ready } from './plan.mjs';

const GLYPH = { text: 'note', link: 'link', image: 'image', voice: 'microphone', file: 'file', mail: 'envelope-simple', chat: 'chat-circle', qr: 'qr-code' };
export const audioOf = (f) => f.mime?.startsWith('audio/'), imageOf = (f) => f.mime?.startsWith('image/'), videoOf = (f) => f.mime?.startsWith('video/');

// ---------- 丟進來 ----------
export function Composer({ text0 = '', url = '', auto }) {
  const [v, set] = useState(text0 || settings.peek('inbox.draft', '')), [files, setFiles] = useState([]), [from, setFrom] = useState(url), box = useRef(), ta = useRef(), sending = useRef(false), talk = useTalk({ value: v, set, who: 'inbox' }), mic = talk.on;
  useEffect(() => { settings.set('inbox.draft', v || undefined); const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 220) + 'px'; } }, [v]);
  useEffect(() => { if (auto) ta.current?.focus(); }, []);
  const add = async (list) => { for (const f of list) { const id = await blobs.put(f, { name: f.name }); setFiles((l) => [...l, { id, name: f.name, mime: f.type, size: f.size }]); } };
  useFileDrop(box, (d) => { if (d.files.length) add(d.files); else if (d.text || d.url) set((t) => (t ? t + '\n' : '') + (d.text || d.url)); });
  const save = async (e) => { e?.preventDefault(); if (sending.current || (!v.trim() && !files.length)) return; sending.current = true; try { await runTool('add_inbox', { text: await talk.done(), files, url: from, from: mic ? 'voice' : 'manual' }, { source: 'user' }); set(''); setFiles([]); setFrom(''); ta.current?.focus(); } catch (err) { toast(err.message, { tone: 'bad' }); } sending.current = false; };
  const paste = async () => {
    try { const list = await navigator.clipboard.read(); let got = 0; for (const it of list) { const im = it.types.find((t) => t.startsWith('image/')); if (im) { await add([new File([await it.getType(im)], '剪貼簿圖片.png', { type: im })]); got++; } else if (it.types.includes('text/plain')) { const t = await (await it.getType('text/plain')).text(); if (t.trim()) { set((o) => (o ? o + '\n' : '') + t.trim()); got++; } } } if (!got) toast('剪貼簿裡沒有文字或圖片'); }
    catch { try { const t = await navigator.clipboard.readText(); if (t.trim()) set((o) => (o ? o + '\n' : '') + t.trim()); else toast('剪貼簿是空的'); } catch { toast('瀏覽器不讓網頁直接讀剪貼簿。點一下輸入框，自己貼上就可以。'); } }
    ta.current?.focus();
  };
  return html`<form class="ib-comp" ref=${box} onSubmit=${save}><textarea ref=${ta} rows="1" value=${v} placeholder=${mic ? '我在聽…' : '想到什麼就先丟進來'} aria-label="丟進收件箱的內容" enterkeyhint="enter" onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} onKeyDown=${(e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (!e.shiftKey && !isPhone.value))) save(e); }} />
    ${from && html`<div class="ib-fs"><span title=${from}><${Icon} n="link" /><small>${hostOf(from)}</small><${IconBtn} n="x" size="s" label="不留網址" onClick=${() => setFrom('')} /></span></div>`}
    ${files.length > 0 && html`<div class="ib-fs">${files.map((f) => html`<span key=${f.id}>${imageOf(f) ? html`<${Img} id=${f.id} />` : html`<${Icon} n="file" />`}<small>${f.name}</small><${IconBtn} n="x" size="s" label=${'移除 ' + f.name} onClick=${() => { setFiles((l) => l.filter((x) => x.id !== f.id)); blobs.remove(f.id); }} /></span>`)}</div>`}
    <footer><${IconBtn} n="image" size="s" label="圖片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }))} /><${IconBtn} n="paperclip" size="s" label="檔案" onClick=${async () => add(await pickFiles({ multiple: true }))} /><${IconBtn} n="clipboard" size="s" label="貼上剪貼簿" onClick=${paste} />${talk.can && html`<${IconBtn} n="microphone" size="s" label=${mic ? '停止聽寫' : '用說的'} class=${mic ? 'is-live' : ''} on=${mic || undefined} onClick=${talk.toggle} />`}<span class="sp" />${(v.trim() || files.length > 0) && html`<${Btn} size="s" type="submit">放進去</${Btn}>`}</footer></form>`;
}

// ---------- 清單 ----------
function Slip({ o, on, dup, picked, onPick, onOpen, brief, now }) {
  const im = (o.files || []).find(imageOf), head = headOf(o), rest = textOf(o).replace(head, '').trim().split('\n')[0] || (o.url && o.content ? hostOf(o.url) : ''), glyph = o.type !== 'text' && o.type !== 'image' && GLYPH[o.type];
  const press = usePress((e) => slipMenu(e, o), () => (onPick ? onPick() : onOpen()));
  return html`<button type="button" class=${cx('ib-i', on && 'is-on', picked && 'is-pick', onPick && 'is-picking')} aria-current=${on ? 'true' : undefined} aria-pressed=${onPick ? !!picked : undefined} ...${press}>${onPick && html`<i class=${cx('ib-ck', picked && 'is-on')} aria-hidden="true">${picked && html`<${Icon} n="check" />`}</i>`}<span><b>${o.title || !o.url || o.content ? head : hostOf(o.url)}</b>${rest && html`<small>${rest}</small>`}<em>${glyph && html`<${Icon} n=${glyph} />`}${brief && html`<i>${brief}</i>`}${dup && html`<i class="is-dup">重複</i>`}<time>${o.remindAt ? fmtRelDay(dateOf(o.remindAt)) : fmtAgo(o.createdAt, now)}</time></em></span>${im && html`<${Img} id=${im.id} class="ib-th" />`}</button>`;
}
function slipMenu(e, o) {
  return menu(e, [
    { label: '先標起來', icon: 'push-pin', checked: o.pinned, run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選' }) },
    { label: '晚點再看', icon: 'clock', sub: laters().map(([l, at]) => ({ label: l, run: () => toLater(o, at) })) },
    { label: '複製文字', icon: 'copy', run: async () => { if (await copyText([textOf(o), o.url].filter(Boolean).join('\n'))) toast('已複製'); } }, '-',
    { label: '丟掉', icon: 'trash', danger: true, run: () => toast('已丟掉', { undo: drop([o.id]), icon: 'trash' }) }
  ], { title: headOf(o) });
}
export const laters = () => { const h = new Date().getHours(), sat = addDays(startOfWeek(today()), 5); return [h < 18 && ['今天晚上', atISO(today(), '20:00')], ['明天早上', atISO(addDays(today(), 1), '09:00')], sat > today() && ['這週末', atISO(sat, '10:00')], ['下週一', atISO(addDays(startOfWeek(today()), 7), '09:00')]].filter(Boolean); };
const toLater = async (o, until) => { const r = await convert(o, { to: 'later', until }); toast(r.message, { undo: r.undo, icon: 'clock' }); };

// ---------- 附件 ----------
export function Files({ list, onRemove }) {
  const im = list.filter(imageOf), other = list.filter((f) => !imageOf(f)); if (!list.length) return null;
  return html`<div class="ib-att">${im.length > 0 && html`<div class=${cx('ib-ims', im.length === 1 && 'is-one')}>${im.map((f, i) => html`<button type="button" key=${f.id} aria-label=${'放大 ' + (f.name || '圖片')} onClick=${() => lightbox(im.map((x) => ({ blobId: x.id, caption: x.name })), i)}><${Img} id=${f.id} alt=${f.name || ''} /></button>`)}</div>`}${other.map((f) => html`<${OtherFile} key=${f.id} f=${f} />`)}</div>`;
}
function OtherFile({ f }) {
  const u = useBlobUrl(f.id); if (audioOf(f)) return html`<audio controls src=${u} aria-label=${f.name || '錄音'} />`; if (videoOf(f)) return html`<video controls playsinline src=${u} aria-label=${f.name || '影片'} />`;
  return html`<button type="button" class="ib-file" onClick=${async () => download(await blobs.get(f.id), f.name || '檔案')}><${Icon} n="file" /><span><b>${f.name || '檔案'}</b><small>${f.size ? `${f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1e3)) + ' KB'}` : ''}</small></span><${Icon} n="download-simple" /></button>`;
}

// ---------- 整理一則 ----------
function Desk({ item, dups, onNext, wrap }) {
  const pane = usePane(), [text, setText] = useState(item.content), s = useSuggest(item), [plan, setPlan] = useState(null), mine = useRef(false), [busy, setBusy] = useState(false), [step, setStep] = useState(''), [again, setAgain] = useState(false);
  useEffect(() => { if (s && !mine.current) setPlan(start(item, s)); }, [s]);
  const save = useDebounced((t) => store.update(item.id, { content: t }, { label: '修改收件箱', merge: 'inbox:' + item.id }), 350);
  usePlace({ title: `收件箱：${headOf(item)}`, ids: [item.id], text: () => textOf(item) });
  const change = (p) => { mine.current = true; setPlan((o) => ({ ...o, ...p })); };
  const go = async () => { if (busy || !plan || !ready(plan)) return; setBusy(true); try { const r = await convert(store.peek(item.id), plan), o = r.ids?.length === 1 && store.peek(r.ids[0]); toast(r.message, { undo: r.undo, icon: 'check-circle' }); onNext(o); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  const trash = () => { toast('已丟掉', { undo: drop([item.id]), icon: 'trash' }); onNext(); };
  useHotkey('mod+enter', go, { allowInput: true }); useHotkey('alt+arrowdown', () => onNext(null, 1), { allowInput: true }); useHotkey('alt+arrowup', () => onNext(null, -1), { allowInput: true }); useHotkey('delete', trash); useHotkey('backspace', trash);
  // 先在這台裝置上讀，圖不會離開裝置；按「請芝芝再看一次」才會交給模型
  const read = async (mode = 'local') => {
    setBusy('read'); setStep(''); const pics = item.files.filter(imageOf).slice(0, 4), got = []; let bad = null;
    try { const { readText } = await import('../../ocr/index.mjs'); for (const [i, f] of pics.entries()) try { const r = await readText(f.id, { mode, onProgress: (k, say) => setStep(`${pics.length > 1 ? `第 ${i + 1} 張：` : ''}${say || '讀字'}`) }); if (r.text) got.push(r.text); } catch (e) { bad = e; } } catch (e) { bad = e; }
    if (got.length) { mine.current = false; store.update(item.id, { ocr: got.join('\n\n') }, { label: '讀出圖片文字' }); setAgain(mode === 'local'); } else toast(bad?.message || '圖裡沒有讀到文字', { tone: bad ? 'bad' : undefined });
    setBusy(false); setStep('');
  };
  const think = async () => { setBusy('ai'); try { const { propose } = await import('./sort.mjs'), r = await propose([store.peek(item.id)], { ai: true }); mine.current = true; setPlan({ ...start(item, r.rows[0].plan), by: 'ai' }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const other = dups?.map((i) => store.peek(i)).filter((o) => o && !o.deletedAt), hasImage = item.files?.some(imageOf), done = item.state === 'done';
  const bar = html`<${Btn} kind="plain" icon="trash" class="ib-del" onClick=${trash}>丟掉</${Btn}><span class="sp" />${!done && html`<${Btn} kind="plain" onClick=${() => onNext(null, 1)}>跳過</${Btn}><${Btn} kind="primary" busy=${busy === true} disabled=${!plan || !ready(plan)} onClick=${go}>${plan ? verb(plan) : '整理'}</${Btn}>`}`;
  return wrap(html`<div class="ib-desk-b">
    <p class="ib-meta"><${Icon} n=${GLYPH[item.type] || 'note'} />${FROM[item.from] || '收進來的'}・${fmtAgo(item.createdAt)}${item.url && html`<a href=${item.url} target="_blank" rel="noopener noreferrer"><${Icon} n="arrow-square-out" />${hostOf(item.url)}</a>`}</p>
    ${item.title && html`<h2>${item.title}</h2>`}
    <${Grow} value=${text} placeholder=${item.files?.length || item.url ? '補一句說明（可以不寫）' : '內容'} onInput=${(t) => { setText(t); save(t); }} />
    <${Files} list=${item.files || []} />
    ${item.ocr && html`<details class="ib-ocr" open=${again}><summary>圖裡的文字</summary><p>${item.ocr}</p></details>`}${hasImage && !item.ocr && html`<${Btn} size="s" kind="plain" icon="scan" busy=${busy === 'read'} class="ib-read" onClick=${() => read()}>${busy === 'read' && step ? step : '讀出圖裡的文字'}</${Btn}>`}${hasImage && item.ocr && again && aiReady('vision') && html`<${Btn} size="s" kind="plain" icon="sparkle" busy=${busy === 'read'} class="ib-read" onClick=${() => read('ai')}>讀錯了，請芝芝再看一次</${Btn}>`}
    ${other?.length > 0 && html`<p class="ib-same"><${Icon} n="copy" /><span>和${fmtAgo(other[0].createdAt)}收的「${headOf(other[0]).slice(0, 24)}」很像</span><${Btn} size="s" kind="plain" onClick=${async () => { const id = mergeItems([item.id, ...other.map((o) => o.id)]); toast('已合併成一則', { undo: true }); if (id !== item.id) pane.go('#/inbox/' + id, { replace: true }); }}>合併</${Btn}></p>`}
    ${done ? html`<section class="ib-to"><h3>已經變成</h3><div class="ib-became">${(item.doneTo || []).map((id) => html`<${ObjChip} key=${id} id=${id} />`)}</div><${Btn} icon="arrow-counter-clockwise" onClick=${() => { putBack(item.id); toast('已放回收件箱', { undo: true }); }}>放回收件箱</${Btn}></section>`
      : plan && html`<${Plan} item=${item} plan=${plan} base=${s} onChange=${change} why=${plan.by === 'ai' ? '芝芝看過的' : s?.why} action=${aiReady('extract') && html`<${Btn} size="s" kind="plain" icon="sparkle" busy=${busy === 'ai'} onClick=${think}>請芝芝看</${Btn}>`} />`}
  </div>`, bar);
}
const verb = (p) => ({ task: '變成待辦', event: '排進日曆', split: `拆成 ${p.drafts.filter((d) => !d.off).length} 件`, note: '存成筆記', sticky: '貼成便利貼', append: '接到筆記後面', later: '晚點再看' }[p.to] || (p.to.startsWith('tool:') ? tools.get(p.to.slice(5))?.inbox?.verb || '收好' : '收好'));
function useSuggest(item) { const [s, set] = useState(null); useEffect(() => { let live = true; suggest(item).then((r) => live && set(r), (e) => { console.warn('收件箱建議出錯', e); if (live) set({ to: 'note', why: '', title: headOf(item), tags: [], drafts: [] }); }); return () => { live = false; }; }, [item.id, item.version]); return s; }
function Grow({ value, ...p }) { const r = useRef(); useEffect(() => { const el = r.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }, [value]); return html`<textarea ref=${r} class="ib-text" rows="1" value=${value} aria-label="內容" ...${p} onInput=${(e) => p.onInput(e.target.value)} />`; }

// ---------- 頁面 ----------
export default function Inbox({ path, query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', now = useNow(60000), id = path[0], tab = query?.t || 'wait', [picks, setPicks] = useState(null);
  if (id === 'dump') return html`<${Lazy} of="Dump" />`; if (id === 'all') return html`<${Lazy} of="SortAll" />`;
  const wait = waiting(), soon = later(), old = tab === 'done' ? sorted() : null, list = tab === 'later' ? soon : tab === 'done' ? old : wait;
  const [dups] = useAsync(() => (tab === 'wait' ? duplicatesOf(store.where('inbox', (o) => o.state === 'new', { archived: false })) : new Map()), [wait.length, tab]);
  const open = id && store.get(id), cur = open && !open.deletedAt ? open : !narrow && !picks ? list[0] : null, [briefs] = useAsync(async () => new Map(await Promise.all(wait.slice(0, 40).map(async (o) => [o.id, briefOf(await suggest(o))]))), [wait.map((o) => o.id + o.version).join()]);
  const url = (o, t = tab) => '#/inbox' + (o ? '/' + o.id : '') + (t !== 'wait' ? '?t=' + t : '');
  const next = (_, step) => { const i = list.findIndex((o) => o.id === cur?.id), rest = list.filter((o) => o.id !== cur?.id), o = step ? list[(i + step + list.length) % list.length] : rest[Math.min(Math.max(i, 0), rest.length - 1)]; if (step && list.length < 2) return pane.go('#/inbox', { replace: true }); pane.go(url(o), { replace: true }); };
  const batch = async (to) => { const items = list.filter((o) => picks.has(o.id)); if (!items.length) return; const { applyAll } = await import('./sort.mjs'); const rows = await Promise.all(items.map(async (item) => { const s = await suggest(item); return { item, plan: to === 'auto' ? s : to === 'drop' ? { to } : { ...start(item, s), to, drafts: to === 'task' ? (s.to === 'task' ? s.drafts : []) : [] } }; })); const r = await applyAll(rows); setPicks(null); toast(r.message, { undo: r.undo, icon: 'check-circle' }); };
  const tabs = html`<${Seg} label="收件箱" value=${tab} onChange=${(t) => { setPicks(null); pane.go(url(null, t), { replace: true }); }} options=${[{ v: 'wait', label: '待整理', count: wait.length || undefined }, { v: 'later', label: '晚點再看', count: soon.length || undefined }, { v: 'done', label: '整理過' }]} />`;
  const more = () => [
    { label: '選好幾則', icon: 'check-square', run: () => setPicks(new Set()), disabled: !list.length }, wait.length > 1 && { label: '合併重複的', icon: 'copy', disabled: !dups?.size, run: () => { const seen = new Set(); let n = 0; store.tx('合併重複的內容', () => { for (const [a, l] of dups) if (!seen.has(a)) { [a, ...l].forEach((x) => seen.add(x)); mergeItems([a, ...l]); n++; } }); toast(`合併了 ${n} 組`, { undo: true }); } }, '-',
    { label: '收集的方法', icon: 'question', run: () => sheet(() => html`<${Lazy} of="Ways" />`, { title: '怎麼丟進來', size: 'm' }) },
    tab === 'done' && old.length > 0 && { label: '清掉整理過的', icon: 'broom', run: async () => { if (await confirm({ title: `清掉 ${old.length} 則整理過的？`, text: '變成的待辦、日程和筆記都會留著，只清掉這裡的原稿。', ok: '清掉' })) toast('清掉了', { undo: drop(old.map((o) => o.id)) }); } }
  ].filter(Boolean);
  const side = html`<${Page} title="收件箱" class="ib" actions=${html`<${IconBtn} n="brain" label="腦袋清空" onClick=${() => pane.go('#/inbox/dump')} />`} more=${more} tabs=${tabs}
    foot=${picks ? html`<div class="ib-pick"><b>選了 ${picks.size} 則</b><span class="sp" /><${Btn} size="s" kind="plain" onClick=${() => setPicks(null)}>取消</${Btn}><${Btn} size="s" iconEnd="caret-down" disabled=${!picks.size} onClick=${(e) => menu(e.currentTarget, [{ label: '照建議整理', icon: 'magic-wand', run: () => batch('auto') }, { label: '都變成待辦', icon: 'check-circle', run: () => batch('task') }, { label: '都存成筆記', icon: 'note', run: () => batch('note') }, '-', { label: '都丟掉', icon: 'trash', danger: true, run: () => batch('drop') }])}>整理</${Btn}></div>` : tab === 'wait' && wait.length > 1 ? html`<${Btn} block kind=${narrow ? 'primary' : 'soft'} icon="magic-wand" onClick=${() => pane.go('#/inbox/all')}>一次整理 ${wait.length} 則</${Btn}>` : null}>
    ${tab === 'wait' && !picks && html`<${Composer} key=${[query?.url, query?.add].join()} text0=${[query?.title, query?.add].filter(Boolean).join('\n')} url=${query?.url || ''} auto=${!!query?.add || !!query?.url} />`}
    ${list.length ? html`<div class="ib-l">${list.slice(0, 200).map((o) => html`<${Slip} key=${o.id} o=${o} now=${now} on=${!narrow && !picks && cur?.id === o.id} brief=${tab === 'wait' && briefs?.get(o.id)} dup=${dups?.has(o.id)} picked=${picks?.has(o.id)} onPick=${picks && (() => setPicks((s) => { const n = new Set(s); if (!n.delete(o.id)) n.add(o.id); return n; }))} onOpen=${() => pane.go(url(o), { replace: !narrow && !!id })} />`)}</div>`
      : html`<${Empty} icon="tray" title=${{ wait: old?.length || store.count('inbox') ? '都整理好了' : '這裡是空的', later: '沒有放著晚點看的', done: '還沒有整理過的' }[tab]} text=${tab === 'wait' ? '想到什麼就先丟進來，不用想分類。' : undefined} action=${tab === 'wait' && html`<${Btn} icon="brain" onClick=${() => pane.go('#/inbox/dump')}>腦袋清空</${Btn}>`} />`}
  </${Page}>`;
  const one = (o) => (narrow
    ? (body, bar) => html`<${Page} class="ib ib-one" title=${html`<span class="ib-pos">${list.length > 1 ? `${Math.max(1, list.findIndex((x) => x.id === o.id) + 1)} / ${list.length}` : ''}</span>`} back=${() => pane.go(url(null), { replace: true })} actions=${html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => slipMenu(e.currentTarget, o)} />`} foot=${bar}>${body}</${Page}>`
    : (body, bar) => html`<div class="ib-desk"><div class="ib-desk-s">${body}</div><footer class="ib-bar">${bar}</footer></div>`);
  const desk = cur && html`<${Desk} key=${cur.id} item=${cur} dups=${dups?.get(cur.id)} onNext=${next} wrap=${one(cur)} />`;
  if (narrow) return desk || side;
  return html`<${Duo} id="inbox" width=${372} list=${side} open=${!!cur} detail=${desk || html`<div class="ib-none"><${Empty} icon="tray" title=${list.length ? '選一則來整理' : '都整理好了'} text=${list.length ? '' : '丟進來的東西會先放在這裡。'} /></div>`} />`;
}
function Lazy({ of }) { const [m] = useAsync(() => import('./more.mjs'), []); return m ? html`<${m[of]} />` : null; }
