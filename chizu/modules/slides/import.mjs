// 匯入：.pptx 可以照原本的位置放，或只拿內容重新排；Markdown、文字、Word 當大綱排成投影片。
import { html, useState } from '../../core/lib.mjs';
import { sheet, toast, Btn, Options, Note, Field, pickFiles, loadCSS } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { mimeOf } from '../../fmt/media.mjs';
import { createDeck, insertSlides, deckOf } from './deck.mjs';
import { textToDraft, draftToSlides } from './outline.mjs';
import { storePicture } from './pics.mjs';
import { LookPicker } from './new.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const nameOf = (f) => (f.name || '').replace(/\.[^.]+$/, '').trim(), MAX = 300e6;
/** 文字檔 → 可以當大綱的文字 */
export async function readText(file) {
  if (/\.docx$/i.test(file.name)) { const [{ docxToBlocks }, { blocksToMd }] = await Promise.all([import('../../fmt/docx.mjs'), import('../../fmt/md.mjs')]), r = docxToBlocks(new Uint8Array(await file.arrayBuffer())); return (r.title ? `# ${r.title}\n\n` : '') + blocksToMd(r.blocks); }
  if (file.size > 5e6) throw new Error('這個檔案太大了，不像是大綱'); const t = await file.text(); if (/\u0000/.test(t.slice(0, 4000))) throw new Error('這不是文字檔。可以用 .pptx、.md、.txt 或 .docx'); return t;
}
/** 讀 .pptx，把裡面的圖存好 */
async function readDeck(file) {
  if (file.size > MAX) throw new Error('這個檔案超過 300 MB，太大了。先在 PowerPoint 裡壓縮圖片再試'); const { readPptx } = await import('./pptx-read.mjs'), read = readPptx(new Uint8Array(await file.arrayBuffer())), pics = new Map(), seen = new Set(read.slides.flatMap((s) => s.shapes.filter((e) => e.k === 'img').map((e) => e.path))); let bad = 0;
  for (const p of seen) { try { const name = p.split('/').pop(); pics.set(p, await storePicture(new File([read.media(p)], name, { type: mimeOf(name) }))); } catch { bad++; } } if (bad) read.warns.push(`${bad} 張圖打不開，沒有帶進來`); return { read, pics };
}
const HOW = [{ v: 'keep', label: '照原本的位置', icon: 'copy', sub: '樣子最像，每樣東西都能搬' }, { v: 'arrange', label: '重新排版', icon: 'magic-wand', sub: '只拿字和圖，換上新主題' }];
function Choose({ read, name, onDone, adding }) {
  const [how, set] = useState('keep'), [theme, setTheme] = useState('cream');
  return html`<div class="sl-ex"><p>${name}，${read.slides.length} 張</p><${Field} label="怎麼放進來"><${Options} cols=${2} value=${how} onChange=${set} options=${HOW} /></${Field}>${how === 'arrange' && !adding && html`<${Field} label="主題"><${LookPicker} value=${theme} ratio=${read.ratio} title=${name} onPick=${setTheme} /></${Field}>`}${read.warns.length > 0 && html`<${Note} icon="info"><b>有些東西不一樣了</b>${read.warns.map((w) => html`<br />${w}`)}</${Note}>`}<${Btn} kind="primary" size="l" block onClick=${() => onDone(how, theme)}>${adding ? '加進來' : '匯入'}</${Btn}></div>`;
}
async function askPptx(file, adding) {
  const wait = toast('正在讀檔案…', { ms: 60000 }); let got; try { got = await readDeck(file); } finally { wait(); } const { read, pics } = got, name = nameOf(file) || read.title || '匯入的簡報', { toSlides } = await import('./pptx-deck.mjs');
  const picked = await sheet(({ close }) => html`<${Choose} read=${read} name=${name} adding=${adding} onDone=${(how, theme) => close({ how, theme })} />`, { title: adding ? '加入投影片' : '匯入簡報', size: 'm' }).done; if (!picked?.how) return null; return { read, name, theme: picked.theme, how: picked.how, slides: toSlides(read, picked.how, pics) };
}
/** 打開一個檔案變成新的簡報 */
export async function openFile(file) {
  try {
    let o; if (/\.pptx?$|\.potx$|\.key$/i.test(file.name)) { const r = await askPptx(file); if (!r) return null; o = createDeck({ title: r.name, slides: r.slides, ratio: r.read.ratio, trans: r.read.trans === 'none' ? 'none' : r.read.trans, look: r.how === 'keep' ? { theme: 'cream', bg: r.read.bg, ...(r.read.accent ? { accent: r.read.accent } : {}) } : { theme: r.theme }, ...(r.how === 'keep' ? { no: r.read.nums } : {}), ...(r.read.foot ? { foot: r.read.foot } : {}) }, { label: '匯入簡報' }); }
    else { const d = textToDraft(await readText(file)), title = d.title || nameOf(file); if (!d.draft.length) throw new Error('裡面沒有找到可以排的文字'); o = createDeck({ title, slides: draftToSlides({ ...d, title }, { look: { theme: 'cream' } }) }, { label: '匯入簡報' }); }
    go('#/slides/' + o.id); toast(`匯入好了，${o.slides.length} 張`, { undo: true }); return o;
  } catch (e) { console.warn(e); toast(e.message || '這個檔案打不開', { tone: 'bad' }); return null; }
}
/** 把另一個檔案的投影片加進這一份 */
export async function addFromFile(id, at) {
  const [f] = await pickFiles({ accept: '.pptx,.md,.markdown,.txt,.docx' }); if (!f) return;
  try { let list; if (/\.pptx?$|\.key$/i.test(f.name)) { const r = await askPptx(f, true); if (!r) return; list = r.slides; } else { const o = deckOf(id); list = draftToSlides({ ...textToDraft(await readText(f)), title: '' }, { ratio: o.ratio, look: o.look, cover: false }); } if (!list.length) throw new Error('裡面沒有找到可以排的文字'); insertSlides(id, list, at); toast(`加了 ${list.length} 張`, { undo: true }); } catch (e) { console.warn(e); toast(e.message || '這個檔案打不開', { tone: 'bad' }); }
}
