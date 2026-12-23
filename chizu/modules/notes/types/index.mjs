// 十八種筆記的入口：剛建立時放什麼、哪幾種有自己的版面、怎麼互相轉換。
import { html } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { today, nowISO, timeOf } from '../../../core/time.mjs';
import { dialog, toast, Btn } from '../../../core/ui.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { mdToBlocks } from '../../../fmt/md.mjs';
import { typeOf, noteFields, nameOf, fileBlock } from '../data.mjs';
import { convertFields, canRestore, restoreFields, boardFrom } from './convert.mjs';

// 內容不是一整篇文字的：自己畫標題下面整塊
export const bodies = {
  markdown: () => import('./markdown.mjs'), ink: () => import('./ink.mjs'), sticky: () => import('./sticky.mjs'), list: () => import('./list.mjs'), voice: () => import('./voice.mjs'), image: () => import('./image.mjs'), video: () => import('./video.mjs'),
  code: () => import('./code.mjs'), mindmap: () => import('./mindmap.mjs'), sheet: () => import('./sheet.mjs'), lesson: () => import('./lesson.mjs'), canvas: () => import('./canvas.mjs')
};
// 還是一篇文字，只在標題下多一條的
export const strips = { meeting: () => import('./meeting.mjs'), reading: () => import('./reading.mjs'), journal: () => import('./journal.mjs'), creative: () => import('./creative.mjs'), smart: () => import('./smart.mjs') };

const head = (content) => newBlock('heading', { level: 2, content }), para = (content = '', x = {}) => newBlock('paragraph', { content, ...x });
const linesOf = (t) => String(t || '').replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
const strip = (l) => l.trim().replace(/^(?:[-*+•・]|\d+[.)、]|\[[ xX]?\]|[-*]\s*\[[ xX]\])\s*/, '');
const URL_RE = /https?:\/\/[^\s<>"」）]+/;
const MAKE = {
  markdown: ({ title, text }) => ({ markdown: text || '', blocks: mdToBlocks(text || '', { title }).blocks }),
  list: ({ text }) => ({ blocks: linesOf(text).map((l) => newBlock('checkbox', { content: strip(l), checked: /^\s*[-*]?\s*\[[xX]\]/.test(l) })) }),
  code: async ({ text }) => { const { guessLang } = await import('../../../editor/blocks/tokens.mjs'); return { blocks: [newBlock('code', { lang: text ? guessLang(text) || 'js' : settings.peek('notes.type.lang', 'js'), content: text || '' })] }; },
  mindmap: ({ title, text }) => { const l = String(text || '').replace(/\t/g, '  ').split('\n').filter((x) => x.trim()); return { ...(!title && l[0] && { title: l[0].trim() }), blocks: [newBlock('mindmap', { content: l.length > 1 && /^\S/.test(l[0]) && l.slice(1).every((x) => /^\s/.test(x)) ? l.join('\n') : [title || (l.length > 1 ? '中心' : l[0]) || '中心', ...(l.length > 1 || (title && l.length) ? l.map((x) => '  ' + x) : [])].join('\n') })] }; },
  sheet: async ({ text }) => { const { detectTable } = await import('../../../calc/data.mjs'), t = text && detectTable(text); return { blocks: [newBlock('table', { rows: t ? t.rows.map((r) => r.map(String)) : [['項目', '數量', '備註'], ...(text ? linesOf(text).map((l) => [l.trim(), '', '']) : [['', '', ''], ['', '', ''], ['', '', '']])], header: true })] }; },
  lesson: ({ title, text }) => ({ info: { date: today() }, blocks: [...(text ? mdToBlocks(text, { title }).blocks : [para()]), newBlock('bullet', { zone: 'cue' }), para('', { zone: 'sum' })] }),
  meeting: ({ title, text }) => ({ info: { date: today(), start: timeOf(nowISO()).slice(0, 3) + '00' }, blocks: [head('要談的'), ...(text ? mdToBlocks(text, { title }).blocks : [newBlock('bullet')]), head('決定了什麼'), newBlock('bullet'), head('接下來誰做什麼'), newBlock('checkbox')] }),
  reading: ({ title, text }) => ({ info: { book: title || '', status: 'reading' }, blocks: text ? mdToBlocks(text, { title }).blocks : [para()] }),
  journal: ({ title, text }) => ({ info: { date: today() }, blocks: text ? mdToBlocks(text, { title }).blocks : [para()] }),
  video: ({ text }) => { const url = URL_RE.exec(text || '')?.[0], rest = (text || '').replace(url || '', '').trim(); return { blocks: [...(url ? [newBlock('video', { url })] : []), ...(rest ? mdToBlocks(rest).blocks : [para()])] }; },
  canvas: ({ text }) => ({ canvas: boardFrom(linesOf(text).map((t) => para(t)), '') }),
  ink: ({ text }) => ({ blocks: [...linesOf(text).map((t) => para(t)), newBlock('ink', { strokes: [], h: 1018, paper: settings.peek('notes.type.paper', 'line') })] }),
  creative: ({ title, text }) => ({ blocks: text ? mdToBlocks(text, { title }).blocks : [para()] }), smart: ({ title, text }) => (text ? { blocks: mdToBlocks(text, { title }).blocks } : {}),
  sticky: ({ text }) => ({ color: settings.peek('notes.type.sticky', '#FFD66B'), blocks: text ? linesOf(text).map((l) => para(l)) : [para()] })
};
/** 建立表單按「建立」時：這一種一開始要放什麼。回 null＝照一般的方式把字變成段落 */
export async function starter(type, { title = '', text = '', files = [] } = {}) {
  const make = MAKE[type], f = files.filter(Boolean); if (!make && !f.length) return null;
  const out = make ? await make({ title, text }) : { blocks: text ? mdToBlocks(text, { title }).blocks : [] };
  // 語音、圖片、影片：檔案就是主角，放在文字前面
  if (f.length) { const some = f.map(fileBlock); out.blocks = ['voice', 'image', 'video'].includes(type) ? [...some, ...(out.blocks || []).filter((b) => b.content || b.type !== 'paragraph')] : [...(out.blocks || []), ...some]; }
  return { ...out, title: out.title || title };
}

/** 換成別種筆記。內容會照那一種重排，原本的樣子留著；換回來沒改過就是原樣，改過的話問要哪一份 */
export async function convertNote(id, type, { ask = true } = {}) {
  const note = store.peek(id), to = typeOf(type); if (!note || note.type === to.id) return note || null;
  if (note.sealed) throw new Error(`「${nameOf(note)}」上了鎖，先打開才能換。`);
  let how = 'new';
  if (ask) {
    const old = canRestore(note, to.id);
    how = await dialog(({ close }) => html`<div class="cz-ask"><h3>換成${to.full || to.name}？</h3><p>${old ? '這則以前是這一種，那時候的內容還留著。之後又改過，要用哪一份？' : '內容會照新的樣子重排，原本的版面留著，隨時可以換回來。'}</p><footer>${old ? html`<${Btn} onClick=${() => close('old')}>用以前那份</${Btn}><${Btn} kind="primary" onClick=${() => close('new')}>用現在的內容</${Btn}>` : html`<${Btn} onClick=${() => close()}>先不要</${Btn}><${Btn} kind="primary" onClick=${() => close('new')}>換過去</${Btn}>`}</footer></div>`).done;
    if (!how) return null;
  }
  await snapshot(id, '換種類前', { label: `原本是${typeOf(note.type).full || typeOf(note.type).name}`, force: true });
  const { back, ...f } = how === 'old' ? restoreFields(store.peek(id), to.id) : convertFields(store.peek(id), to.id), n = store.update(id, { ...f, ...noteFields({ blocks: f.blocks }) }, { label: `換成${to.full || to.name}` });
  if (ask) toast(back ? '換回來了，和原本一樣' : `換成${to.full || to.name}了`, { undo: true }); return n;
}
