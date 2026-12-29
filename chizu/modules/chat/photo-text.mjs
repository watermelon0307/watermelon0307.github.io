import { html, useRef, useState, useLayoutEffect } from '../../core/lib.mjs';
import { me } from '../../core/account.mjs';
import { store } from '../../core/store.mjs';
import { isOn, quicks } from '../../core/registry.mjs';
import { blobs, usePreviewImage } from '../../core/blobs.mjs';
import { Btn, IconBtn, Img, copyText, sheet, toast } from '../../core/ui.mjs';
import { PrintChoice } from '../../connect/print-choice.mjs';
import { readHere } from '../../connect/photo-text.mjs';
import { current } from './session.mjs';
import { compose, changeDraft, readable } from './drafts.mjs';

// 只在明確點選時載入。辨識結果先留在校對畫面，不寫入原訊息、索引或工具紀錄。
export function openPhotoText(s, message = null) {
  if (s.temporary || current.peek() !== s) return;
  const owner = me.peek().id, draft = compose(s).data;
  const photos = message ? message.images.map(id => ({ id })) : draft.peek().imgs;
  if (!photos.length) return;
  const layer = sheet(({ close }) => html`<${PhotoText} s=${s} message=${message} owner=${owner}
    photos=${photos} close=${close} />`, { title: '圖片取字', size: 'm', cls: 'is-photo-text' });
  const end = () => layer.close();
  document.addEventListener('yw:owner-leaving', end);
  layer.done.then(() => document.removeEventListener('yw:owner-leaving', end));
}

function Original({ row }) {
  const ref = usePreviewImage(row.blob);
  return row.blob ? html`<img ref=${ref} alt="原圖" />` : html`<${Img} id=${row.id} alt="原圖" />`;
}

// 只提示可能的收據。實際金額、日期、品項與敏感資料一律用錢包既有的規則處理。
const looksPaid = text => /[0-9０-９]/.test(text) &&
  /(?:[總总合][計计額额]|[實实]付|付款|支付|退款|收款|金[額额]|發票|发票|收據|收据|合算|total|paid|receipt|refund|합계)/i.test(text.replace(/[ \t　]/g, ''));

function PhotoText({ s, photos, owner, message, close }) {
  const [page, choose] = useState(0), [lines, set] = useState(() => photos.map(() => ''));
  const [problem, warn] = useState(''), [busy, reading] = useState(false);
  const active = useRef(null), alive = useRef(true);
  const original = useRef([]), checking = useRef(null);
  const [recorded, mark] = useState({}), [reviewing, wait] = useState(false);
  const blocked = busy || reviewing;
  const draft = compose(s).data, selected = photos[page];
  const shown = me.value.id === owner && current.value === s && (!s.id || readable(store.get(s.id)));
  const valid = () => alive.current && me.peek().id === owner && current.peek() === s &&
    (!s.id || readable(store.peek(s.id))) && (message ? s.messages.peek().includes(message)
      : photos.every(row => draft.peek().imgs.includes(row)));
  const stop = () => { active.current = null; reading(false); };
  useLayoutEffect(() => () => { alive.current = false; active.current = null; checking.current?.abort(); }, []);
  useLayoutEffect(() => { if (!shown) close(); }, [shown]);
  function edit(i, text) { set(previous => previous.map((t,k) => k === i ? text : t)); }
  async function read(all) {
    if (active.current || checking.current || !valid()) return;
    const token = active.current = {}, live = () => valid() && active.current === token;
    reading(true); warn('');
    const skipped = [];
    try {
      for (let i = 0; i < photos.length; i++) {
        if (lines[i].trim() || !all && i !== page) continue;
        choose(i);
        const row = photos[i];
        const file = row.blob || await blobs.blob(row.id);
        if (!live()) return;
        const text = file && await readHere(file, live);
        if (!live()) return;
        if (text?.trim()) {
          original.current[i] = text.trim();
          edit(i, text.trim());
        }
        else skipped.push(i);
      }
      if (skipped.length) {
        choose(skipped[0]);
        warn('第 ' + skipped.map(i=>i+1).join('、') + ' 張沒有讀到完整文字，請對照原圖補上。');
      }
    } catch { if (live()) warn('辨識未完成。可以重試，或直接輸入文字。'); }
    finally { if (active.current === token) stop(); }
  }
  const filled = lines.map(t => t.trim()).filter(Boolean), text = filled.join('\n');
  const line = lines[page].trim();
  const receipt = looksPaid(line) && isOn('ledger') && quicks.get('ledger')?.review;
  async function review() {
    if (!receipt || recorded[page] || active.current || checking.current || !valid()) return;
    const ctl = checking.current = new AbortController();
    wait(true); warn('');
    try {
      const result = await receipt.open(line, {
        owner, signal: ctl.signal, receipt: { localOCR: line === original.current[page] },
        active: () => current.value === s && valid()
      });
      if (valid() && result) mark(prev => ({ ...prev, [page]: result === 'pending' ? '已存到待確認' : '已記帳' }));
    } catch (e) {
      if (valid()) warn(e instanceof TypeError ? '沒有載入錢包，請稍後再試。' : e.message || '請先核對文字。');
    } finally {
      checking.current = null;
      if (alive.current) wait(false);
    }
  }
  const apply = () => {
    if (!text || blocked || !valid()) return;
    const was = draft.peek(), used = new Set(photos.filter((_,i) => lines[i].trim()));
    const imgs = message ? was.imgs : was.imgs.filter(row => !used.has(row));
    changeDraft(s, { text: was.text ? was.text + '\n' + text : text, imgs });
    close();
  };
  if (!shown) return null;
  return html`<div class="ch-photo">
    <div class="ch-photo-original">
      ${photos.length > 1 && html`<${IconBtn} n="caret-left" label="上一張" disabled=${blocked || page === 0} onClick=${()=>{ warn(''); choose(page-1); }} />`}
      <${Original} key=${selected.id} row=${selected} />
      ${photos.length > 1 && html`<${IconBtn} n="caret-right" label="下一張" disabled=${blocked || page + 1 === photos.length} onClick=${()=>{ warn(''); choose(page+1); }} />`}
    </div>
    <div class="ch-photo-controls">
      <small aria-live="polite">${busy ? '辨識中 ' : ''}${page+1} / ${photos.length}</small>
      ${busy ? html`<${Btn} size="s" onClick=${stop}>停止</${Btn}>`
        : html`<${PrintChoice} unsupported=${html`<small>這裡無法使用裝置讀字，可直接貼上文字。</small>`}>
          <${Btn} size="s" icon="scan" disabled=${reviewing || !!line} onClick=${()=>read(false)}>辨識這張</${Btn}>
          ${photos.length > 1 && html`<${Btn} size="s" disabled=${reviewing || filled.length === photos.length} onClick=${()=>read(true)}>辨識其餘圖片</${Btn}>`}
        </${PrintChoice}>`}
    </div>
    ${problem && html`<small role="alert">${problem}</small>`}
    <textarea class="cz-scroll" aria-label="圖片文字" value=${lines[page]} readOnly=${blocked} autocomplete="off" spellcheck="false"
      rows="5" placeholder="核對文字、日期和金額，或直接貼上" onInput=${e => { warn(''); edit(page, e.target.value); }} />
    ${!busy && (recorded[page]
      ? html`<small role="status" class="ch-photo-recorded">${recorded[page]} · 第 ${page+1} 張</small>`
      : receipt && html`<${Btn} icon="receipt" size="s" disabled=${reviewing} onClick=${review}>${reviewing ? '開啟小金庫…' : '核對這張收據'}</${Btn}>`)}
    <small class="cz-dim">${message ? '文字會接在草稿後面，原訊息保持不變。' : '有文字的圖片會從草稿移除，文字按圖片順序加入。'}</small>
    <footer>
      <${Btn} kind="plain" icon="copy" disabled=${blocked || !text} onClick=${async () => {
        if (valid()) toast(await copyText(text) ? '已複製' : '無法複製，請選取文字複製。');
      }}>複製</${Btn}>
      <${Btn} kind="primary" disabled=${blocked || !text} onClick=${apply}>${message ? '放入輸入列' : '用文字取代圖片'}</${Btn}>
    </footer>
  </div>`;
}
