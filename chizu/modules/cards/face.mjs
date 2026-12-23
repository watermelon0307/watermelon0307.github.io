// 卡片的一面。支援 Markdown、公式、圖片、聲音、字上面的讀音，以及填空的空格。
//   <Face card side="q|a" />　　一張卡的題目或答案
//   <Rich text />　　　　　　　 任何一段寫法相同的文字　　<Tex tex block />
import { html, useState, useEffect, cloneElement } from '../../core/lib.mjs';
import { Icon, Img, mdInline, toast, cx, loadCSS } from '../../core/ui.mjs';
import { parse } from '../../core/ui/md.mjs';
import { blobs } from '../../core/blobs.mjs';
import { speak, stopSpeak, canSpeak, speaking } from '../../core/speech.mjs';
import { store } from '../../core/store.mjs';
import { clozeSide, plainText, BLANK_OPEN, BLANK_CLOSE } from './model.mjs';
import { readingBefore } from './ruby.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 特別的東西先換成一個佔位的記號，剩下的交給 Markdown，最後再換回來；這樣公式裡的底線、星號才不會被當成粗斜體
const A = '\uE010', Z = '\uE011', DOLLAR = '\uE012', BRACKET = '\uE013', MARK = /\uE010(\d+)\uE011/;
function lift(text) {
  const bag = [], put = (x) => A + (bag.push(x) - 1) + Z; let s = String(text ?? ''), m;
  s = s.replace(/```[\s\S]*?```|`[^`\n]+`/g, (x) => x.replace(/\$/g, DOLLAR).replace(/\[/g, BRACKET));
  const inner = new RegExp(`${BLANK_OPEN}([^${BLANK_OPEN}${BLANK_CLOSE}]*)${BLANK_CLOSE}`); while ((m = inner.exec(s))) s = s.slice(0, m.index) + put({ t: 'blank', text: m[1] }) + s.slice(m.index + m[0].length);
  s = s.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_, a, b) => put({ t: 'math', tex: a || b, block: true })).replace(/\\\((.+?)\\\)|\$(?=\S)([^$\n]*[^\s$\\])\$(?!\d)/g, (_, a, b) => put({ t: 'math', tex: a || b }));
  s = s.replace(/!\[([^\]]*)\]\((?:<([^>]+)>|([^)\s]+))\)/g, (_, alt, a, b) => put({ t: 'img', src: a || b, alt })).replace(/\[sound:([^\]]+)\]/g, (_, src) => put({ t: 'sound', src }));
  s = s.replace(/([\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff々〆ヶー]+)\[([^\]\n]{1,24})\](?![({])/g, (all, run, rt) => { const hit = readingBefore(run, rt); return hit ? run.slice(0, hit.skip) + put({ t: 'ruby', parts: hit.parts }) : all; }); return { s, bag };
}
const plainMark = (s) => s.replace(/\uE012/g, '$').replace(/\uE013/g, '[');
// side 決定空格的長相：題目是空的底線，答案是標起來的字
function fill(x, bag, side) {
  if (Array.isArray(x)) return x.map((y) => fill(y, bag, side)); if (typeof x !== 'string') return x?.props && typeof x.type === 'string' && x.props.children != null ? cloneElement(x, null, fill(x.props.children, bag, side)) : x;
  const out = []; let s = x, m; while ((m = MARK.exec(s))) { if (m.index) out.push(plainMark(s.slice(0, m.index))); out.push(html`<${Piece} key=${m[1]} p=${bag[+m[1]]} bag=${bag} side=${side} />`); s = s.slice(m.index + m[0].length); } if (s) out.push(plainMark(s)); return out;
}
const Line = ({ text, bag, side }) => String(text).split('\n').flatMap((l, i) => [i > 0 && html`<br key=${'b' + i} />`, ...fill(mdInline(l), bag, side)]);
function Piece({ p, bag, side }) {
  if (p.t === 'blank') return side === 'q' ? html`<span class="kf-gap" role="img" aria-label=${p.text ? `空格，提示：${plainText(p.text)}` : '空格'}>${p.text ? fill(mdInline(p.text), bag, side) : '\u3000\u3000'}</span>` : html`<mark class="kf-hit"><${Line} text=${p.text} bag=${bag} side=${side} /></mark>`;
  if (p.t === 'math') return html`<${Tex} tex=${p.tex.replace(new RegExp(MARK.source, 'g'), (_, n) => { const b = bag[+n]; return b?.t !== 'blank' ? '' : `\\boxed{${side === 'q' ? (b.text ? `\\text{${b.text}}` : '\\;?\\;') : b.text}}`; })} block=${p.block} />`;
  if (p.t === 'img') return html`<${Pic} src=${p.src} alt=${p.alt} />`; if (p.t === 'sound') return html`<${Sound} src=${p.src} />`;
  return html`<${Ruby} parts=${p.parts} />`;
}
export const Ruby = ({ parts }) => parts.map((x, i) => (x.r ? html`<ruby key=${i}>${x.t}<rp>（</rp><rt>${x.r}</rt><rp>）</rp></ruby>` : x.t));
const Block = ({ n, bag, side }) => {
  const L = (text) => html`<${Line} text=${text} bag=${bag} side=${side} />`;
  if (n.t === 'h') return html`<h4>${L(n.text)}</h4>`; if (n.t === 'hr') return html`<hr />`; if (n.t === 'q') return html`<blockquote>${n.list.map((x, i) => html`<${Block} key=${i} n=${x} bag=${bag} side=${side} />`)}</blockquote>`;
  if (n.t === 'code') return html`<pre><code>${plainMark(n.text)}</code></pre>`; if (n.t === 'ul') return html`<ul>${n.items.map((x, i) => html`<li key=${i} class=${x.num ? 'is-num' : ''} style=${{ '--in': x.in }}><i>${x.num ? x.num + '.' : ''}</i><span>${L(x.text)}</span></li>`)}</ul>`;
  if (n.t === 'tb') return html`<div class="cz-md-tb"><table><thead><tr>${n.head.map((c, i) => html`<th key=${i}>${L(c)}</th>`)}</tr></thead><tbody>${n.rows.map((r, i) => html`<tr key=${i}>${n.head.map((_, k) => html`<td key=${k}>${L(r[k] || '')}</td>`)}</tr>`)}</tbody></table></div>`;
  return html`<p>${L(n.text)}</p>`;
};
export function Rich({ text, side = 'a', class: c }) { const { s, bag } = lift(text); return html`<div class=${cx('cz-md kf-md', c)}>${parse(s).map((n, i) => html`<${Block} key=${i} n=${n} bag=${bag} side=${side} />`)}</div>`; }
// 清單裡的一行：圖片與聲音換成小圖示，其他照樣
export function RichLine({ text, side = 'a' }) { const one = String(text ?? '').replace(/!\[[^\]]*\]\((?:<[^>]+>|[^)\s]+)\)/g, '［圖］').replace(/\[sound:[^\]]+\]/g, '').replace(/\n+/g, '　').replace(/^\s*(?:#{1,6}|[-*+>])\s+/, ''), { s, bag } = lift(one); return html`<span class="kf-line">${fill(mdInline(s), bag, side)}</span>`; }

let texToMathML = null;
export function Tex({ tex, block }) {
  const [, again] = useState(0); useEffect(() => { if (!texToMathML) import('../../fmt/tex-out.mjs').then((m) => { texToMathML = m.texToMathML; again((n) => n + 1); }, () => {}); }, []);
  const out = texToMathML && (() => { try { return texToMathML(tex, { display: !!block }); } catch { return null; } })(); return out ? html`<span class=${cx('kf-tex', block && 'is-block')} dangerouslySetInnerHTML=${{ __html: out }} />` : html`<code class="is-math">${tex}</code>`;
}
const isWeb = (s) => /^https:\/\//i.test(s), isBlob = (s) => /^blob_/.test(s);
export const Pic = ({ src, alt = '' }) => (isBlob(src) ? html`<${Img} id=${src} alt=${alt} class="kf-img" draggable=${false} />` : isWeb(src) ? html`<img class="kf-img" src=${src} alt=${alt} loading="lazy" referrerpolicy="no-referrer" draggable=${false} />` : html`<span class="kf-lost"><${Icon} n="image-off" />${alt || src}</span>`);
export async function playSound(src) { try { const url = isBlob(src) ? await blobs.url(src) : isWeb(src) ? src : null; if (!url) throw 0; await new Audio(url).play(); } catch { toast('這段聲音放不出來，檔案可能不見了', { icon: 'volume-x' }); } }
const Sound = ({ src }) => html`<button type="button" class="kf-snd" aria-label="播放聲音" onClick=${(e) => { e.stopPropagation(); playSound(src); }}><${Icon} n="volume-2" /></button>`;

// ---------- 念出來 ----------
export const soundsIn = (text) => [...String(text || '').matchAll(/\[sound:([^\]]+)\]/g)].map((m) => m[1]);
export const langOfCard = (c) => c.lang || store.peek(c.deckId)?.lang || null;
// 有真人的聲音檔就放檔案，沒有才用裝置的朗讀
export async function say(text, { lang, id = 'card', quiet = false } = {}) {
  const files = soundsIn(text); if (files.length) { for (const f of files) await playSound(f); return; }
  const words = plainText(text); if (!words) return; if (!canSpeak()) { if (!quiet) toast('這個瀏覽器不會念，換一個瀏覽器試試'); return; }
  try { await speak(words, { id, ...(lang && { lang }) }); } catch (e) { if (!quiet) toast(e.message); }
}
export const Say = ({ text, lang, label = '念出來', size = 'm', id = 'card' }) => { const on = speaking.value?.id === id; return html`<button type="button" class=${cx('kf-say', 'sz-' + size, on && 'is-on')} aria-label=${on ? '停止' : label} onClick=${(e) => { e.stopPropagation(); on ? stopSpeak() : say(text, { lang, id }); }}><${Icon} n=${on ? 'square' : 'volume-2'} /></button>`; };

// ---------- 圖片遮罩 ----------
export function Masked({ card, side }) {
  return html`<figure class="kf-mask"><div><${Pic} src=${card.image} alt=${side === 'q' ? '有一塊被蓋住的圖片' : card.back || '圖片'} />${(card.masks || []).map((m) => { const me = m.id === card.ord, covered = side === 'q' ? me || card.hideAll : !me && card.hideAll; return (covered || me) && html`<i key=${m.id} class=${cx(me && 'is-me', side === 'a' && me && 'is-open')} style=${{ left: m.x * 100 + '%', top: m.y * 100 + '%', width: m.w * 100 + '%', height: m.h * 100 + '%' }}>${side === 'q' && me ? '？' : ''}</i>`; })}</div></figure>`;
}

// ---------- 一面 ----------
// 字少就大、字多就小；看得到的字數，不算語法
const sizeOf = (text) => { const n = [...plainText(text)].reduce((a, c) => a + (c.charCodeAt(0) < 0x2e80 ? 0.55 : 1), 0), lines = String(text || '').split('\n').length; return n <= 5 && lines === 1 ? 'xl' : n <= 14 && lines <= 2 ? 'l' : n <= 46 && lines <= 5 ? 'm' : 's'; };
export function sideText(c, side) { return c.type === 'cloze' ? clozeSide(c.text, c.ord, side) : side === 'q' ? c.front : c.back; }
export function Face({ card: c, side, small }) {
  if (c.type === 'mask') return html`<div class="kf">${c.front !== '圖片上遮住的是什麼？' && html`<${Rich} text=${c.front} class="is-s" />`}<${Masked} card=${c} side=${side} />${side === 'a' && c.back && html`<${Rich} text=${c.back} class="is-m" />`}</div>`;
  const text = sideText(c, side); return html`<div class="kf"><${Rich} text=${text} side=${side} class=${'is-' + (small ? 's' : sizeOf(text))} /></div>`;
}
