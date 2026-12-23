// 文字整理、比對兩段文字、Markdown 預覽。
import { html, useState, useMemo, useRef } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Input, Toggle, sheet, toast, download, cx } from '../../../core/ui.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { runTool, tools } from '../../../core/registry.mjs';
import { diffLines, diffWords } from '../../../text/diff.mjs';
import { mdToBlocks } from '../../../fmt/md.mjs';
import { blocksToHtml } from '../../../fmt/html.mjs';
import { escapeHtml } from '../../../fmt/chars.mjs';
import { Two, Pane, Code, CopyBtn, Bad, useKept, openText, copy } from '../parts.mjs';
import { ACTIONS, countText, replaceAll } from '../logic/cases.mjs';

// ---------- 文字整理 ----------
function Replacer({ text, apply, close }) {
  const [pairs, setPairs] = useKept('text.pairs', [{ from: '', to: '' }]), [regex, setRegex] = useState(false), [caseless, setCaseless] = useState(false);
  const result = useMemo(() => { try { return replaceAll(text, pairs, { regex, caseless }); } catch { return { error: '樣式寫錯了，檢查一下括號。' }; } }, [text, pairs, regex, caseless]), put = (i, patch) => setPairs(pairs.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  return html`<div class="tb-form"><ul class="tb-pairs">${pairs.map((p, i) => html`<li key=${i}><${Input} value=${p.from} onInput=${(from) => put(i, { from })} placeholder="找這個" aria-label="找這個" auto=${i === 0} /><${Icon} n="arrow-right" /><${Input} value=${p.to} onInput=${(to) => put(i, { to })} placeholder="換成（空白就是刪掉）" aria-label="換成" /><${IconBtn} n="x" size="s" label="拿掉這一組" disabled=${pairs.length < 2} onClick=${() => setPairs(pairs.filter((_, k) => k !== i))} /></li>`)}</ul>
    <${Btn} size="s" kind="plain" icon="plus" onClick=${() => setPairs([...pairs, { from: '', to: '' }])}>再加一組</${Btn}><label class="tb-tog"><span>不分大小寫</span><${Toggle} on=${caseless} label="不分大小寫" onChange=${setCaseless} /></label><label class="tb-tog"><span>用正規表示式</span><${Toggle} on=${regex} label="用正規表示式" onChange=${setRegex} /></label>
    ${result.error && html`<${Bad}>${result.error}</${Bad}>`}<${Btn} kind="primary" block disabled=${!result.count} onClick=${() => { apply(result.text, `換了 ${result.count} 個`); close(); }}>${result.count ? `換掉 ${result.count} 個` : '沒有找到'}</${Btn}></div>`;
}
export function Text() {
  const [text, setText] = useKept('text.text', ''), [past, setPast] = useKept('text.past', []), n = useMemo(() => countText(text), [text]), area = useRef();
  // 有選一段就只改那一段
  const change = (fn, note) => {
    const el = area.current, a = el?.selectionStart ?? 0, b = el?.selectionEnd ?? 0, part = b > a, before = part ? text.slice(a, b) : text, after = typeof fn === 'function' ? fn(before) : fn;
    if (after === before) return toast('本來就是這樣，沒有東西要改', { ms: 1600 });
    setPast([...past, text].slice(-30)); setText(part && typeof fn === 'function' ? text.slice(0, a) + after + text.slice(b) : after); if (note) toast(note, { ms: 1600 });
    if (part) setTimeout(() => { el.focus(); el.setSelectionRange(a, a + after.length); });
  };
  const undo = () => { setText(past.at(-1)); setPast(past.slice(0, -1)); };
  return html`<div class="tb-text"><${Pane} actions=${html`<${IconBtn} n="undo-2" label="回到上一步" disabled=${!past.length} onClick=${undo} /><${Btn} size="s" kind="plain" icon="folder-open" onClick=${() => openText('.txt,.md,.csv,.srt,.log,text/*', (f) => { setPast([...past, text].slice(-30)); setText(f.text); })}>開檔案</${Btn}><${CopyBtn} text=${text} /><${IconBtn} n="download" label="存成檔案" disabled=${!text} onClick=${() => download(text, '文字.txt', 'text/plain;charset=utf-8')} />`} title=${text ? `${n.words.toLocaleString()} 字` : '文字'}>
      <${Code} plain areaRef=${area} rows=${14} value=${text} onInput=${setText} label="要整理的文字" placeholder="貼上文字。選起一段的話，只會改那一段。" />
      <p class="tb-count">${[[n.chars, '字元'], [n.noSpace, '不含空白'], [n.lines, '行'], [n.paragraphs, '段'], [n.minutes, '分鐘讀完']].map(([v, k]) => html`<span key=${k}><b>${v.toLocaleString()}</b> ${k}</span>`)}</p></${Pane}>
    <div class="tb-acts">${ACTIONS.map((g) => html`<section key=${g.group}><h3>${g.group}</h3><div>${g.items.map((a) => html`<button type="button" key=${a.id} disabled=${!text} onMouseDown=${(e) => e.preventDefault()} onClick=${() => change(a.run)}>${a.label}</button>`)}${g.group === '整理' && html`<button type="button" class="is-more" disabled=${!text} onClick=${() => sheet(({ close }) => html`<${Replacer} text=${text} close=${close} apply=${(t, note) => { setPast([...past, text].slice(-30)); setText(t); toast(note); }} />`, { title: '批次取代', size: 'm' })}>批次取代…</button>`}</div></section>`)}</div></div>`;
}

// ---------- 比對 ----------
export function Diff() {
  const [a, setA] = useKept('diff.a', ''), [b, setB] = useKept('diff.b', ''), [way, setWay] = useKept('diff.way', 'words'), ready = a && b;
  const parts = useMemo(() => (ready ? (way === 'lines' ? diffLines(a, b) : diffWords(a, b)) : []), [a, b, way]), add = parts.filter((p) => p.op === 'add').length, del = parts.filter((p) => p.op === 'del').length;
  return html`<${Two}><${Pane} title="原本" actions=${html`<${Btn} size="s" kind="plain" icon="folder-open" onClick=${() => openText('', (f) => setA(f.text))}>開檔案</${Btn}>`}><${Code} plain rows=${9} value=${a} onInput=${setA} label="原本的文字" placeholder="貼上舊的" /></${Pane}><${Pane} title="改過" actions=${html`<${IconBtn} n="arrow-left-right" label="左右對調" disabled=${!a && !b} onClick=${() => { setA(b); setB(a); }} /><${Btn} size="s" kind="plain" icon="folder-open" onClick=${() => openText('', (f) => setB(f.text))}>開檔案</${Btn}>`}><${Code} plain rows=${9} value=${b} onInput=${setB} label="改過的文字" placeholder="貼上新的" /></${Pane}></${Two}>
    ${ready ? html`<section class="tb-diff"><header>${add || del ? html`<span class="is-add">加了 ${add} 處</span><span class="is-del">拿掉 ${del} 處</span>` : html`<span>兩段一模一樣</span>`}<span class="sp" /><${Seg} size="s" label="怎麼比" value=${way} onChange=${setWay} options=${[{ v: 'words', label: '逐字' }, { v: 'lines', label: '整行' }]} /></header><div class=${cx('tb-diff-b', way === 'lines' && 'is-lines')}>${parts.map((p, i) => (p.op === 'same' ? html`<span key=${i}>${p.text}</span>` : p.op === 'add' ? html`<ins key=${i}>${p.text}</ins>` : html`<del key=${i}>${p.text}</del>`))}</div></section>` : html`<p class="tb-hint">兩邊都貼上，下面就會標出哪裡不一樣。</p>`}`;
}

// ---------- Markdown ----------
const FIRST = '# 週末小旅行\n\n去**宜蘭**住一晚，帶簡單的東西就好。\n\n- [x] 訂房\n- [ ] 查火車時刻\n- [ ] 帶雨傘\n\n| 時間 | 去哪裡 |\n| --- | --- |\n| 10:00 | 羅東車站 |\n| 15:00 | 海邊 |\n\n> 下雨就改去泡溫泉。';
export function Markdown() {
  const pane = usePane(), [text, setText] = useKept('markdown.text', ''), note = useMemo(() => { const d = mdToBlocks(text); return { title: d.title || '', blocks: d.blocks || d }; }, [text]), out = useMemo(() => (note.title ? `<h1>${escapeHtml(note.title)}</h1>` : '') + blocksToHtml({ title: '', blocks: note.blocks }), [note]), title = () => note.title || /^#+\s+(.+)$/m.exec(text)?.[1] || '筆記';
  const save = async () => { try { const open = tools.has('create_note') ? (await runTool('create_note', { title: title(), markdown: text }, { source: 'user' })).open : '#/notes/' + store.create('note', { title: title(), blocks: note.blocks }, { label: '存成筆記' }).id; toast('存成筆記了', { action: { label: '打開', run: () => pane.go(open) } }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const print = async () => { const { printHTML } = await import('../../../fmt/print.mjs'); printHTML(blocksToHtml(note, { standalone: true, theme: 'light', print: true }), title()).catch((e) => toast(e.message, { tone: 'bad' })); };
  return html`<${Two}><${Pane} title="Markdown" actions=${html`<${Btn} size="s" kind="plain" icon="folder-open" onClick=${() => openText('.md,.markdown,.txt', (f) => setText(f.text))}>開檔案</${Btn}>${!text && html`<${Btn} size="s" kind="plain" onClick=${() => setText(FIRST)}>放一份範例</${Btn}>`}<${CopyBtn} text=${text} />`}><${Code} rows=${20} value=${text} onInput=${setText} label="Markdown" placeholder="# 標題、**粗體**、- 清單" /></${Pane}>
    <${Pane} title="看起來" actions=${html`<${Btn} size="s" kind="plain" icon="notebook-pen" disabled=${!text.trim()} onClick=${save}>存成筆記</${Btn}><${IconBtn} n="code-xml" label="複製 HTML" disabled=${!text} onClick=${() => copy(out, 'HTML 複製好了')} /><${IconBtn} n="printer" label="列印" disabled=${!text} onClick=${print} />`}><div class="cz-md tb-md" dangerouslySetInnerHTML=${{ __html: out }} /></${Pane}></${Two}>`;
}
