// 翻一段文字：左邊原文、右邊譯文，像翻開的對照本。能不連網就直接翻，要用模型才按「翻譯」。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tools } from '../../core/registry.mjs';
import { canListen, listen } from '../../core/speech.mjs';
import { Btn, IconBtn, Icon, Seg, Skeleton, menu, popover, pickFiles, toast, copyText, useAsync, useFileDrop, cx } from '../../core/ui.mjs';
import { isRTL, langOf, nameOfLang, readingOf } from './langs.mjs';
import { TONES, chooseWay, readImage, waysFor } from './engine.mjs';
import { now, put, run, look, stop, swap, sourceOf, targetOf } from './state.mjs';
import { Shell, LangPick, Closed, SpeakBtn, addWord, bySource, isWordy, wordOf } from './parts.mjs';

const copy = async (t) => toast(await copyText(t) ? '複製好了' : '這個瀏覽器不讓網頁複製，請自己選起來', { ms: 1400 }), big = (t) => (t.length > 420 ? 'is-long' : t.length > 90 ? 'is-mid' : '');
function Gloss({ words, lang, s }) {
  const tap = (e, w) => popover(e.currentTarget, ({ close }) => html`<div class="tr-word"><b>${w.o}</b>${w.r && html`<small>${w.r}</small>`}<p>${w.t}</p><div><${SpeakBtn} text=${w.o} lang=${lang} id=${'w' + w.o} /><${IconBtn} n="copy" label="複製" onClick=${() => { copy(w.o); close(); }} />${tools.has('add_word') && html`<${Btn} size="s" icon="book-a" onClick=${() => { addWord({ word: w.o, meaning: w.t, reading: w.r, lang }); close(); }}>加進詞庫</${Btn}>`}</div></div>`, { width: 230 });
  return html`<div class="tr-gloss" lang=${lang}>${words.map((w, i) => html`<button type="button" key=${i} onClick=${(e) => tap(e, w)}><small>${w.r}</small><b>${w.o}</b><span>${w.t}</span></button>`)}</div>`;
}
function More({ s }) {
  const { out, more } = s; if (!out || out.part || out.by?.way === 'same' || out.by?.way === 'table') return null; const lang = more?.side === 'source' ? out.from : out.to;
  if (!more) return html`<div class="tr-more is-ask"><${Btn} icon="book-open" onClick=${look}>看讀音、逐字對照和別種說法</${Btn}></div>`;
  if (more.busy) return html`<div class="tr-more" aria-busy="true"><h2>逐字對照</h2><${Skeleton} lines=${2} /></div>`; if (more.error) return html`<div class="tr-more"><p class="tr-hint">${more.error}　<button type="button" onClick=${look}>再試一次</button></p></div>`;
  return html`<div class="tr-more">${more.words.length > 0 && html`<section><h2>逐字對照</h2><${Gloss} words=${more.words} lang=${lang} s=${s} /></section>`}${more.others.length > 0 && html`<section><h2>也可以這樣說</h2><ul>${more.others.map((o) => html`<li key=${o.t}><button type="button" title="換成這個說法" onClick=${() => put({ out: { ...out, text: o.t }, more: { ...more, others: [{ t: out.text, when: '剛剛的說法' }, ...more.others.filter((x) => x !== o)] } })}><b lang=${out.to}>${o.t}</b>${o.when && html`<small>${o.when}</small>`}</button><${IconBtn} n="copy" size="s" label="複製" onClick=${() => copy(o.t)} /></li>`)}</ul></section>`}</div>`;
}
function Mic({ lang, onText }) {
  const live = useRef(null), [on, setOn] = useState(false); useEffect(() => () => live.current?.stop(), []); if (!canListen()) return null;
  const tap = async () => { if (on) return live.current?.stop(); const before = now.peek().text; try { setOn(true); live.current = await listen({ lang, who: 'translate', onText: (t) => onText((before ? before + ' ' : '') + t) }); await live.current.done; } catch (e) { toast(e.message, { tone: 'warn' }); } finally { setOn(false); live.current = null; } };
  return html`<${IconBtn} n=${on ? 'square' : 'mic'} label=${on ? '停止聽寫' : '用說的'} on=${on} onClick=${tap} />`;
}
export default function Text() {
  const s = now.value, src = sourceOf(s), to = targetOf(s, src), box = useRef(), area = useRef(), [reading, setReading] = useState(false), out = s.out, done = out && !out.part;
  const [ways] = useAsync(() => (s.text.trim() ? waysFor(src, to) : Promise.resolve([])), [src, to, !!s.text.trim()]), pick = ways && chooseWay(ways, { prefer: s.way || settings.get('translate.way', 'auto'), tone: s.tone }), live = !!pick && pick.way !== 'model' && !pick.needs, saved = done && store.all('phrase').find((p) => p.title === s.text.trim() && p.to === out.to);
  // 不連網、不花錢的翻法邊打邊翻；要用模型的等按下去
  useEffect(() => { if (!live || !s.text.trim() || (done && out.src === s.text)) return; const t = setTimeout(run, 420); return () => clearTimeout(t); }, [s.text, src, to, live, s.tone]);
  const type = (text) => put({ text, ...(live && text.trim() ? {} : { out: null }), more: null, error: null }), change = (p) => { const had = !!now.peek().out; put({ ...p, more: null, error: null, out: null }); if (had && !live) run(); };
  const photo = async (files) => { const f = files?.[0]; if (!f) return; if (!f.type.startsWith('image/')) { if (/\.(md|txt|srt|vtt|csv|tsv|docx|markdown)$/i.test(f.name)) return import('./doc.mjs').then((m) => m.openFile(f)); return toast('這裡只收圖片和文件', { tone: 'warn' }); } setReading(true); put({ photo: URL.createObjectURL(f) }); try { const text = await readImage(f); if (!text.trim()) toast('這張圖裡沒有看到字', { tone: 'warn' }); else { put({ text: text.trim(), from: 'auto', out: null, more: null }); run(); } } catch (e) { toast(e.message, { tone: 'warn', ...(e.code === 'none' && { action: { label: '設定模型', run: () => import('../../core/router.mjs').then((m) => m.go('#/agents/models')) } }) }); put({ photo: null }); } setReading(false); };
  useFileDrop(box, ({ files, text }) => { if (files.length) photo(files); else if (text) type(text); });
  const star = () => { if (saved) { store.remove(saved.id, { label: '拿掉收藏' }); return toast('拿掉收藏了', { ms: 1400 }); } store.create('phrase', { title: s.text.trim(), result: out.text, from: out.from, to: out.to, reading: s.more?.reading || '' }, { label: '收藏翻譯' }); toast('收藏好了', { ms: 1400 }); };
  const paths = (e) => menu(e, [{ label: '自動', checked: !s.way, run: () => { put({ way: '' }); run(); } }, ...(ways || []).map((w) => ({ label: w.way === 'model' ? w.name : bySource(w).replace('，沒有連網', '（不連網）'), checked: s.way === w.way, run: () => { put({ way: w.way }); run(); } }))], { title: '誰來翻' });
  const sourceReading = s.more?.side === 'source' && s.more.reading || readingOf(s.text, src), resultReading = done && (s.more?.side === 'result' && s.more.reading || readingOf(out.text, out.to)), hasModel = ways?.some((w) => w.way === 'model');
  return html`<${Shell} tab=""><div class="tr-text" ref=${box}>
    <div class="tr-bar"><${LangPick} label="原文的語言" auto value=${s.from} found=${src} onChange=${(from) => change({ from })} /><${IconBtn} n="arrow-left-right" label="對調" onClick=${() => { stop(); swap(); if (now.peek().text.trim()) run(); }} /><${LangPick} label="翻成" value=${to} onChange=${(v) => change({ to: v })} /></div>
    <div class="tr-book"><section>${s.photo && html`<figure class="tr-photo"><img src=${s.photo} alt="要翻的照片" />${reading && html`<figcaption>讀照片裡的字…</figcaption>`}<${IconBtn} n="x" size="s" label="拿掉照片" onClick=${() => put({ photo: null })} /></figure>`}
        <textarea ref=${area} class=${big(s.text)} value=${s.text} lang=${src || undefined} dir="auto" aria-label="原文" placeholder="打字、貼上，或拍一張照片" onInput=${(e) => type(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); } }} />
        ${sourceReading && html`<p class="tr-read">${sourceReading}</p>`}<footer><${Mic} lang=${langOf(s.from === 'auto' ? src || 'zh-Hant' : s.from)?.speech} onText=${type} /><${IconBtn} n="camera" label="翻照片裡的字" onClick=${async () => photo(await pickFiles({ accept: 'image/*' }))} /><${SpeakBtn} text=${s.text.trim()} lang=${src} id="tr-src" /><span class="sp" />${s.text && html`<${IconBtn} n="x" label="清空" onClick=${() => { stop(); put({ text: '', out: null, more: null, error: null, photo: null }); area.current?.focus(); }} />`}</footer></section>
      <section class="is-out" aria-live="polite" aria-busy=${s.busy}>${s.error?.code === 'none' || (ways && s.text.trim() && !pick) ? html`<${Closed} from=${src} to=${to} />` : s.error ? html`<div class="tr-closed"><b>這次沒有翻成</b><p>${s.error.message}</p></div>` : out?.text ? html`<div class=${cx('tr-said', big(out.text))} lang=${out.to} dir=${isRTL(out.to) ? 'rtl' : 'auto'}>${out.text}</div>` : html`<div class="tr-said is-empty">${s.busy ? (s.loading > 0 && s.loading < 1 ? `第一次用，下載語言包 ${Math.round(s.loading * 100)}%` : '翻譯中…') : nameOfLang(to)}</div>`}
        ${resultReading && html`<p class="tr-read">${resultReading}</p>`}${done && html`<footer><${SpeakBtn} text=${out.text} lang=${out.to} id="tr-out" /><${IconBtn} n="copy" label="複製譯文" onClick=${() => copy(out.text)} /><${IconBtn} n="star" label=${saved ? '拿掉收藏' : '收藏'} on=${!!saved} onClick=${star} />${tools.has('add_word') && isWordy(wordOf({ ...out, text: s.text, result: out.text }).word) && out.by.way !== 'same' && html`<${IconBtn} n="book-a" label="加進詞庫" onClick=${() => addWord({ ...wordOf({ ...out, text: s.text, result: out.text }), reading: s.more?.reading || '' })} />`}</footer>`}</section></div>
    <div class="tr-under"><${Seg} size="s" label="語氣" value=${s.tone} options=${TONES} onChange=${(tone) => { put({ tone, out: null, more: null }); if (s.text.trim() && hasModel) run(); else if (tone && !hasModel) toast('語氣要接上模型才會換', { tone: 'warn' }); }} />
      ${done && out.by.way !== 'same' && html`<button type="button" class="tr-by" onClick=${paths}>${bySource(out.by)}${out.coins > 0 ? `・${out.coins} 虹幣` : ''}<${Icon} n="chevron-down" /></button>`}${out?.by?.way === 'same' && html`<span class="tr-hint">原文就是${nameOfLang(to)}，沒有改。</span>`}<span class="sp" />${pick && !live && (done ? html`<${IconBtn} n="rotate-cw" label="再翻一次" onClick=${run} />` : html`<${Btn} kind="primary" icon=${s.busy ? 'square' : 'translate'} disabled=${!s.text.trim()} onClick=${s.busy ? stop : run}>${s.busy ? '停' : '翻譯'}</${Btn}>`)}</div>
    ${out?.missed?.length > 0 && html`<p class="tr-hint">固定譯名「${out.missed.map((t) => t.to).join('」「')}」這次沒有用上，檢查一下。</p>`}<${More} s=${s} /></div></${Shell}>`;
}
