// 從別的地方加入：圖片、文件、信件、QR、模板、芝芝裡的筆記和待辦。讀到的都先交回面板，看過再建立。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { Icon, Btn, Note, Area, Spinner, pickFiles, pickObject } from '../../../core/ui.mjs';
import { go } from '../../../core/router.mjs';
import { readFile, readMail, readPassage, fromObject, askAI, ACCEPT } from './read-file.mjs';
import { templateMenu } from './form.mjs';
import { blankForm } from './draft.mjs';

const WAYS = [['photo', '圖片', '課表、海報', 'image'], ['file', '文件', 'PDF、Word', 'file-text'], ['mail', '信件', '貼上或 .eml', 'mail'], ['qr', '掃 QR', '活動海報', 'qr-code'], ['template', '模板', '會議、考試…', 'layout-template'], ['object', '筆記、待辦', '從芝芝裡選', 'notebook-text']];
export function Ways({ base, files, onFound, onForm, close }) {
  const [st, set] = useState({}), [text, setText] = useState('');
  const read = async (label, fn) => { set({ busy: label }); try { const r = await fn(); if (!r) return set({}); if (!r.forms.length) throw Object.assign(new Error(`「${r.name}」裡沒有找到日期。`), { paste: true }); set({}); onFound(r); } catch (e) { if (e.text) setText(e.text); set({ error: e.message, paste: e.paste, setup: e.setup, mail: st.mail, ask: e.ask && { file: e.ask, name: e.name } }); } };
  const many = (list) => read(list.length > 1 ? `正在讀 ${list.length} 個檔案` : `正在讀「${list[0].name || '圖片'}」`, async () => { const all = []; for (const f of list) all.push(await readFile(f, base)); return { name: all.length > 1 ? `${all.length} 個檔案` : all[0].name, forms: all.flatMap((r) => r.forms), text: all.map((r) => r.text || '').join('\n') }; });
  useEffect(() => { if (files?.length) many(files); }, [files]);
  const pick = async (e, id) => {
    const a = e.currentTarget; if (id === 'photo' || id === 'file') { const l = await pickFiles({ accept: ACCEPT[id], multiple: true }); if (l.length) many(l); return; }
    if (id === 'mail') return set({ mail: true, paste: true }); if (id === 'template') return templateMenu(a, blankForm(base), onForm);
    if (id === 'qr') { const { openExtra } = await import('../open.mjs'); const r = await openExtra('scan', { ...base, pick: true }); if (r?.forms) onFound(r); return; }
    const o = await pickObject(a, { title: '從哪一個加入', kinds: ['task', 'note', 'capture', 'sticky', 'project', 'goal'] }); if (o) read(`正在讀「${o.title || '內容'}」`, () => fromObject(o, base));
  };
  if (st.busy) return html`<div class="cm-wait" role="status"><${Spinner} /><span>${st.busy}</span></div>`;
  if (st.paste) return html`<section class="cm-paste">${st.error && html`<${Note} tone="warn" action=${st.setup ? html`<${Btn} size="s" onClick=${() => { close?.(); go('#/settings/ai'); }}>接上模型</${Btn}>` : st.ask && html`<${Btn} size="s" icon="sparkles" onClick=${() => read('請芝芝看圖', () => askAI(st.ask, base))}>請芝芝看圖</${Btn}>`}>${st.error}</${Note}>`}
    <${Area} auto rows=${5} max=${280} value=${text} placeholder=${st.mail ? '把信的內容整封貼在這裡' : '把文字貼在這裡：公告、課表、聊天紀錄都可以'} aria-label="要讀的文字" onInput=${setText} />
    <div class="cm-two">${st.mail ? html`<${Btn} icon="paperclip" onClick=${async () => { const l = await pickFiles({ accept: ACCEPT.mail, multiple: true }); if (l.length) many(l); }}>選 .eml 檔</${Btn}>` : html`<${Btn} onClick=${() => set({})}>回上一步</${Btn}>`}<${Btn} icon="search" disabled=${!text.trim()} onClick=${() => read('正在找日期', () => (st.mail ? readMail(text, base) : readPassage(text, base)))}>找出日程</${Btn}></div></section>`;
  return html`<section class="cm-ways"><h4>從別的地方加入</h4>${st.error && html`<${Note} tone="warn">${st.error}</${Note}>`}<div class="cz-opts">${WAYS.map(([id, label, sub, icon]) => html`<button type="button" key=${id} onClick=${(e) => pick(e, id)}><${Icon} n=${icon} /><span>${label}<small>${sub}</small></span></button>`)}</div></section>`;
}
