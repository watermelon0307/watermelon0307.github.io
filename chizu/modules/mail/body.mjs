// 一封信的內文。HTML 信關在不能跑程式的框裡，外部圖片先擋著；點連結先看真的會去哪裡。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Icon, Note, Skeleton, copyText, sheet, toast, useAsync } from '../../core/ui.mjs';
import { splitBody } from './rules.mjs';
import { frameDoc, isPlainish, liars, linkInfo, prepare } from './safe.mjs';
import { fileBlob } from './data.mjs';

/** 打開連結之前先看清楚 */
export function openLink(href, text) {
  const x = linkInfo(href, text); if (x.scheme === 'mailto') return import('./compose.mjs').then((m) => m.openCompose({ to: [{ name: '', email: x.host.toLowerCase() }] })); if (x.scheme === 'tel') return open(x.url, '_self');
  const web = /^https?:/i.test(x.url); return sheet(({ close }) => html`<div class="ml-link"><b>${x.host || x.url}</b>${x.path && x.path !== '/' && html`<small>${x.path}</small>`}${x.warns.map((w) => html`<${Note} key=${w} tone="warn">${w}</${Note}>`)}<footer><${Btn} icon="copy" onClick=${async () => { if (await copyText(x.url)) toast('已複製網址'); close(); }}>複製網址</${Btn}>${web && html`<${Btn} kind=${x.warns.length ? 'soft' : 'primary'} icon="arrow-square-out" onClick=${() => { open(x.url, '_blank', 'noopener,noreferrer'); close(); }}>${x.warns.length ? '還是要打開' : '打開'}</${Btn}>`}</footer></div>`, { title: '這個連結會去', size: 's', center: true });
}
const URLS = /(https?:\/\/[^\s<>「」『』（）"']+[^\s<>「」『』（）"'.,;:!?，。、；：！？)\]])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
function Linked({ text }) { const out = []; let at = 0; for (const m of text.matchAll(URLS)) { if (m.index > at) out.push(text.slice(at, m.index)); const href = m[1] || 'mailto:' + m[2]; out.push(html`<a href=${href} rel="noopener noreferrer" onClick=${(e) => { e.preventDefault(); openLink(href, m[0]); }}>${m[0]}</a>`); at = m.index + m[0].length; } return html`${out}${text.slice(at)}`; }
export function TextBody({ text }) {
  const { main, quoted, sign } = useMemo(() => splitBody(text), [text]), [all, setAll] = useState(false), rest = [sign, quoted].filter(Boolean).join('\n\n');
  return html`<div class="ml-text"><${Linked} text=${main || '（沒有內文）'} />${rest && html`<button type="button" class="ml-dots" aria-expanded=${all} aria-label=${all ? '收起引用的舊信' : '看引用的舊信'} onClick=${() => setAll(!all)}><${Icon} n="dots-three" /></button>${all && html`<blockquote><${Linked} text=${rest} /></blockquote>`}`}</div>`;
}

const cssVars = () => { const s = getComputedStyle(document.documentElement), v = (n) => s.getPropertyValue(n).trim(); return `--ink:${v('--ink')};--ink2:${v('--ink-2')};--line:${v('--line')};--link:${v('--cheese-ink')};--font:${v('--f-ui')};color-scheme:${s.colorScheme || 'light'}`; };
// WebKit 的沙盒框如果完全不給跑程式，外面掛上去的點擊也收不到；內容安全政策照樣擋掉信裡的程式
const SANDBOX = 'allow-same-origin' + ('GestureEvent' in globalThis ? ' allow-scripts' : '');
function Frame({ doc, plain }) {
  const r = useRef(), [h, setH] = useState(80);
  const ready = () => {
    const d = r.current?.contentDocument; if (!d?.body) return; const fit = () => { const n = Math.ceil(d.body.getBoundingClientRect().height); if (n) setH(Math.min(n + 2, 40000)); }; fit(); try { const ro = new ResizeObserver(fit); ro.observe(d.body); r.current.off = () => ro.disconnect(); } catch { /* 量不到就用第一次的高度 */ }
    const click = (e) => { const a = e.target.closest?.('a[href], area[href]'); if (!a) return; e.preventDefault(); const href = a.getAttribute('href') || ''; if (!href.startsWith('#')) openLink(href, a.textContent); }; d.addEventListener('click', click); d.addEventListener('auxclick', click);
  };
  useEffect(() => () => r.current?.off?.(), []);
  return html`<iframe ref=${r} class=${plain ? 'ml-frame is-plain' : 'ml-frame'} title="信件內容" sandbox=${SANDBOX} referrerpolicy="no-referrer" srcdoc=${doc} style=${{ height: h + 'px' }} onLoad=${ready} />`;
}
/** 信裡附的圖（cid）才抓，那是信的一部分，不會讓寄件人知道 */
function useCids(t, m, source) {
  const need = useMemo(() => m.files.filter((f) => f.cid && source?.includes(f.cid)), [m.files, source]), made = useRef([]), [map] = useAsync(async () => { const out = {}; for (const f of need) { try { const u = URL.createObjectURL(await fileBlob(t, m.id, f)); made.current.push(u); out[f.cid] = u; } catch { /* 沒網路就先空著 */ } } return out; }, [need.map((f) => f.cid).join()]);
  useEffect(() => () => made.current.forEach((u) => URL.revokeObjectURL(u)), []); return map;
}
function HtmlBody({ t, m, source }) {
  const [show, setShow] = useState(() => settings.peek('mail.images', 'ask') === 'always'), cids = useCids(t, m, source), plain = useMemo(() => isPlainish(source), [source]), x = useMemo(() => prepare(source, { images: show, cids: cids || {} }), [source, show, cids]), doc = useMemo(() => frameDoc(x.html, { images: show, plain, vars: plain ? cssVars() : '' }), [x, show, plain]);
  return html`${(x.remote > 0 && !show || x.trackers > 0) && html`<div class="ml-guard"><${Icon} n="shield-check" /><span>${x.trackers > 0 ? '擋下了追蹤圖，寄件人不會知道你打開過' : `有 ${x.remote} 張外部圖片沒有載入`}</span>${x.remote > 0 && !show && html`<button type="button" onClick=${() => setShow(true)}>顯示圖片</button>`}</div>`}<${Frame} doc=${doc} plain=${plain} />`;
}
/** 有 HTML 版就放 HTML，不然放文字 */
export function MailBody({ t, m }) {
  const [source, err] = useAsync(async () => { const b = m.htmlId && await blobs.blob(m.htmlId); return b ? b.text() : ''; }, [m.htmlId]);
  if (source === undefined && !err && m.htmlId) return html`<${Skeleton} lines=${4} />`; return source ? html`<${HtmlBody} t=${t} m=${m} source=${source} />` : html`<${TextBody} text=${m.text} />`;
}
/** 打開前先檢查：藏起來的字、寫的和去的不一樣的連結 */
export async function inspect(m) { const b = m.htmlId && await blobs.blob(m.htmlId); if (!b) return { hidden: '', lies: [] }; const source = await b.text(); return { hidden: prepare(source).hidden, lies: liars(source) }; }
