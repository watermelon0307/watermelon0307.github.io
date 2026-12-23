// 截成圖：看著預覽挑底色，存起來、複製或分享。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { sheet, toast, download, Btn, Field, Toggle, Seg, Note, Spinner } from '../../core/ui.mjs';
import { langOf } from '../../editor/blocks/tokens.mjs';
import { BACKS, MAX, paint, toPng } from './picture.mjs';
import { keysIn, hideKeys } from './danger.mjs';
import { fileName } from './make.mjs';
import { loadStyle } from './style.mjs';

const canShare = (f) => { try { return !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
function Shot({ s, code }) {
  const [o, set] = useState(() => ({ back: 'cheese', dark: false, numbers: true, title: true, ...settings.peek('snippets.picture', {}) })), [src, setSrc] = useState(code), [pic, setPic] = useState(null), [bad, setBad] = useState(''), put = (p) => set((x) => { const n = { ...x, ...p }; settings.set('snippets.picture', n); return n; }), name = fileName({ title: s.title.replace(/\.\w+$/, '') }, 'png');
  useEffect(() => { let on = true, url = ''; setBad(''); paint({ code: src, lang: langOf(s.lang), title: o.title ? s.title : '', back: o.back, dark: o.dark, numbers: o.numbers }).then(async ({ canvas, cut }) => { const blob = await toPng(canvas); if (!on) return; url = URL.createObjectURL(blob); setPic({ url, cut, w: canvas.width, h: canvas.height, file: new File([blob], name, { type: 'image/png' }) }); }).catch((e) => on && setBad(e.message)); return () => { on = false; if (url) setTimeout(() => URL.revokeObjectURL(url), 400); }; }, [o, src]);
  const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pic.file })]); toast('複製好了，可以貼到別的 App', { icon: 'check' }); } catch { toast('這個瀏覽器不讓網頁複製圖片，請用「存成圖」', { tone: 'warn' }); } }, share = () => navigator.share({ files: [pic.file] }).catch((e) => { if (e.name !== 'AbortError') toast('沒有分享出去，請用「存成圖」', { tone: 'warn' }); });
  return html`<div class="sn-shot"><div class="sn-shot-p">${bad ? html`<p>${bad}</p>` : pic ? html`<img src=${pic.url} width=${pic.w} height=${pic.h} alt=${`「${s.title}」的程式碼圖片`} />` : html`<${Spinner} />`}</div>
    ${keysIn(src).length > 0 && html`<${Note} tone="warn" icon="key-round" action=${html`<${Btn} size="s" onClick=${() => setSrc(hideKeys(src))}>遮起來</${Btn}>`}>圖裡看得到金鑰</${Note}>`}${pic?.cut > 0 && html`<${Note}>只放得下前 ${MAX} 行，還有 ${pic.cut} 行沒畫進去。</${Note}>`}
    <${Field} label="底色"><div class="sn-backs" role="radiogroup" aria-label="底色">${BACKS.map((b) => html`<button type="button" key=${b.id} role="radio" aria-checked=${o.back === b.id} aria-label=${b.name} title=${b.name} class=${o.back === b.id ? 'is-on' : ''} onClick=${() => put({ back: b.id })}><i class=${b.color ? '' : 'is-none'} style=${{ background: b.color || undefined }} /></button>`)}</div></${Field}>
    <${Field} label="程式的底"><${Seg} block label="程式的底" value=${o.dark ? 'd' : 'l'} onChange=${(v) => put({ dark: v === 'd' })} options=${[{ v: 'l', label: '亮' }, { v: 'd', label: '暗' }]} /></${Field}><${Field} label="名稱" row><${Toggle} label="名稱" on=${o.title} onChange=${(title) => put({ title })} /></${Field}><${Field} label="行號" row><${Toggle} label="行號" on=${o.numbers} onChange=${(numbers) => put({ numbers })} /></${Field}>
    <div class="sn-shot-a"><${Btn} kind="primary" size="l" icon="download" disabled=${!pic} onClick=${() => { download(pic.file, name, 'image/png'); toast('存好了'); }}>存成圖</${Btn}><${Btn} size="l" icon="copy" disabled=${!pic} onClick=${copy}>複製</${Btn}>${pic && canShare(pic.file) && html`<${Btn} size="l" icon="share" onClick=${share}>分享</${Btn}>`}</div></div>`;
}
export async function openPicture(s, code) { await loadStyle(); return sheet(() => html`<${Shot} s=${s} code=${code} />`, { title: '截成圖', size: 'm' }); }
