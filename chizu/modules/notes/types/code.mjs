// 程式碼筆記：上面寫，按一下就跑，下面看結果。JavaScript 在隔離的沙盒裡跑；網頁只看版面，不會執行裡面的程式。
import { html, useRef, useState, useEffect } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Select, menu, copyText, toast, download, useHotkey, cx } from '../../../core/ui.mjs';
import { settings } from '../../../core/settings.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { CodeArea } from '../../../editor/blocks/code.mjs';
import { LANGS, langOf, langName, langExt, guessLang } from '../../../editor/blocks/tokens.mjs';
import { useGroups, useWide, Text, blank, orEmpty } from './kit.mjs';

const HOW = { js: '執行', html: '看畫面', css: '看畫面', json: '檢查格式' };
const page = (lang, code) => (lang === 'css' ? `<style>${code}</style><h1>標題</h1><p>一段文字，<a href="#">一個連結</a>。</p><button>按鈕</button><ul><li>第一項</li><li>第二項</li></ul>` : code);
export default function Code({ note, save, apiRef, readOnly, narrow }) {
  const box = useRef(), ta = useRef(), stop = useRef(null), [out, setOut] = useState(null), [busy, setBusy] = useState(false), [words, setWords] = useState(false), notes = useRef(null);
  let main = (note.blocks || []).find((b) => b.type === 'code'); const [of, put] = useGroups(note, save, ['main', 'text'], (b) => (b === main || b.id === main?.id ? 'main' : 'text')), text = of('text'), fallback = useRef(null); useWide(box, 980);
  main ||= fallback.current ||= newBlock('code', { lang: settings.peek('notes.type.lang', 'js'), content: '' });
  const code = main.content || '', lang = langOf(main.lang), how = HOW[lang], patch = (p, info) => put('main', [{ ...main, ...p }], info);
  const run = async () => {
    if (busy) { stop.current?.abort(); return; } if (!how || !code.trim()) return; setBusy(true); setOut(null);
    try {
      if (lang === 'js') { const { runSandboxed } = await import('../../../core/sandbox.mjs'); stop.current = new AbortController(); setOut({ kind: 'run', ...(await runSandboxed(code, { timeout: 10000, signal: stop.current.signal })) }); }
      else if (lang === 'json') { const { readJson } = await import('../../../calc/data.mjs'), r = readJson(code); setOut({ kind: 'say', ok: r.ok, text: r.ok ? '格式正確' : `第 ${r.line} 行第 ${r.column} 個字附近：${r.error?.text || r.error?.message || r.error}` }); }
      else setOut({ kind: 'page', src: page(lang, code) });
    } catch (e) { setOut({ kind: 'say', ok: false, text: e.message }); }
    setBusy(false);
  };
  useHotkey('mod+enter', run, { allowInput: true });
  useEffect(() => { apiRef.current = { focus: () => ta.current?.focus() }; return () => { stop.current?.abort(); apiRef.current = null; }; }, []);
  const pick = (v) => { patch({ lang: v }, { label: '換語言' }); settings.set('notes.type.lang', v); setOut(null); };
  const more = (e) => menu(e.currentTarget, [{ label: '太長就換行', icon: 'wrap-text', checked: !!main.wrap, run: () => patch({ wrap: !main.wrap }, { label: '換行' }) }, { label: '下載成檔案', icon: 'download', disabled: !code, run: () => download(code, (note.title || 'code').replace(/[\\/:*?"<>|]/g, ' ') + '.' + langExt(lang), 'text/plain;charset=utf-8') }, out && { label: '收起結果', icon: 'x', run: () => setOut(null) }].filter(Boolean));
  return html`<div class="ntty-code" ref=${box}><header>${readOnly ? html`<b>${langName(lang)}</b>` : html`<${Select} size="s" label="語言" value=${lang} options=${LANGS.map(([v, label]) => ({ v, label }))} onChange=${pick} />`}<span />
      <${IconBtn} n="copy" label="複製" disabled=${!code} onClick=${async () => toast((await copyText(code)) ? '複製好了' : '這個瀏覽器不讓網頁複製，請自己選起來複製')} /><${IconBtn} n="ellipsis" label="更多" onClick=${more} />
      ${how && html`<${Btn} kind="primary" size="s" icon=${busy ? 'square' : 'play'} disabled=${!code.trim()} onClick=${run} title="Ctrl 或 ⌘ + Enter">${busy ? '停下來' : how}</${Btn}>`}</header>
    <div class="ntty-src"><${CodeArea} value=${code} lang=${lang} numbers wrap=${main.wrap} readOnly=${readOnly} areaRef=${ta} enter=${false} placeholder="貼上或寫下程式碼" onInput=${(content) => { const v = !code && content.includes('\n') && guessLang(content); patch({ content, ...(v && { lang: v }) }, { label: '打字', merge: 'code' + main.id }); }} /></div>
    ${out && html`<${Output} out=${out} />`}
    ${text.some((b) => !blank(b)) || words ? html`<div class="ntty-more"><${Text} note=${note} blocks=${orEmpty(text)} apiRef=${notes} readOnly=${readOnly} placeholder="這段在做什麼" onChange=${(l, i) => put('text', l, i)} /></div>` : !readOnly && html`<button type="button" class="ntty-quiet" onClick=${() => { setWords(true); setTimeout(() => notes.current?.focus(), 80); }}><${Icon} n="text" />加說明</button>`}</div>`;
}
const show = (v) => (typeof v === 'string' ? v : v === undefined ? '' : JSON.stringify(v, null, 2));
function Output({ out }) {
  if (out.kind === 'page') return html`<section class="ntty-out is-page" aria-label="畫面"><iframe sandbox="" srcdoc=${out.src} title="網頁預覽" /></section>`;
  if (out.kind === 'say') return html`<section class=${cx('ntty-out', !out.ok && 'is-bad')} role="status"><p>${out.text}</p></section>`;
  const val = show(out.value), logs = out.logs || [];
  return html`<section class=${cx('ntty-out', !out.ok && 'is-bad')} role="status" aria-label="結果"><small>${out.ok ? `跑完了，${out.ms < 1000 ? Math.round(out.ms) + ' 毫秒' : (out.ms / 1000).toFixed(1) + ' 秒'}` : `第 ${out.error.line || '?'} 行`}</small>
    ${logs.map((l, i) => html`<pre key=${i} class=${'is-' + l.level}>${l.text}</pre>`)}${out.ok ? val !== '' && html`<pre class="is-val">${val}</pre>` : html`<p>${out.error.text}</p>`}${out.ok && !logs.length && val === '' && html`<p class="is-dim">沒有輸出。用 console.log 或 return 把東西印出來。</p>`}</section>`;
}
