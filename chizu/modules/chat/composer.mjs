import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePreviewImage } from '../../core/blobs.mjs';
import { me } from '../../core/account.mjs';
import { prepareFiles, submit } from './attachments.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn, modules, titleOf } from '../../core/registry.mjs';
import { useDictation, canListen } from '../../core/speech.mjs';
import { IconBtn, Chip, ObjChip, menu, toast, pickFiles, pickObject, isPhone, isTouch } from '../../core/ui.mjs';
import { booting, hushAI } from '../../shell/state.mjs';
import { usePane } from '../../core/router.mjs';
import { openCapture } from '../../shell/capture.mjs';
import { commandLines } from '../../ai/writing.mjs';
import { current, ask } from './session.mjs';
import { compose, changeDraft, clearDraft, readable, timingDocument } from './drafts.mjs';

// 先在記憶體預覽，直到按下送出才寫入私有圖檔。移除附件或切換對話即釋放預覽網址。
function Preview({ image, remove, disabled }) {
  const ref = usePreviewImage(image.blob);
  return html`<span class="ch-th"><img ref=${ref} alt=${image.blob.name || '圖片預覽'} />
    <${IconBtn} n="x" size="s" label="移除圖片" disabled=${disabled} onClick=${remove} /></span>`;
}

// 第一次點「更多」時，背景模組可能還在排隊。只提前顯示已知入口，操作前仍由模組檢查開關。
export const inMenu=id=>isOn(id)||booting.peek()&&!modules.has(id)&&!settings.peek('modules.off',[]).includes(id);

export function Composer({ s, busy, api, at, onSend, hint, floating }) {
  const pane=usePane();
  const draft = compose(s).data, { text, imgs, refs, docs } = draft.value;
  const [reading, loading] = useState(false), [saving, lock] = useState(false);
  const ta = useRef(), live = useRef(false), pending = useRef(false), base = useRef('');
  const owner = useRef(me.peek().id), picking = useRef(false);
  const active = () => live.current && current.peek() === s && owner.current === me.peek().id &&
    (!s.id || readable(store.peek(s.id)));
  const update = name => value => {
    if (!active() || pending.current) return;
    changeDraft(s, { [name]: typeof value === 'function' ? value(draft.peek()[name]) : value });
  };
  const set = update('text'), setImgs = update('imgs'), documents = update('docs'), setRefs = update('refs');
  const fail = e => { if (active()) toast(e.message, { tone: 'bad' }); };
  const { mic, talk, cancelDictation } = useDictation('chat', value => set(base.current + value), fail);
  useLayoutEffect(() => {
    live.current = true;
    if (!isPhone.peek()) ta.current?.focus({ preventScroll: true });
    return () => { live.current = false; };
  }, [s]);
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 180) + 'px';
  }, [text]);
  useEffect(() => {
    const incoming = ask.peek();
    if (!incoming || !active() || saving) return;
    cancelDictation();
    set(t => t ? t + '\n' + incoming : incoming);
    ask.value = '';
    ta.current?.focus({ preventScroll: true });
  }, [ask.value, saving]);

  function append(doc) {
    if (!doc?.text || !active()) return;
    if (doc.text.length > 500000) throw new Error('文字超過 50 萬字，請先分段。');
    documents(l => [...l, doc]);
  }
  async function add(files) {
    if (!active() || pending.current || picking.current || !files.length) return;
    if(!s.temporary&&files.length===1&&files[0].type.startsWith('video/')&&inMenu('scan'))return pictures('video',files[0]);
    picking.current = true;
    loading(true);
    try {
      const pack = await prepareFiles(files, s, active, 6 - draft.peek().imgs.length);
      if (!pack || !active()) return;
      const { imgs, docs } = draft.peek();
      if (imgs.length + pack.imgs.length > 6) throw new Error('每次最多附六張圖片。');
      changeDraft(s, { imgs: [...imgs, ...pack.imgs], docs: [...docs, ...pack.docs] });
      if (pack.frames) toast('影片只擷取代表畫面，聲音請另附字幕。');
    } catch (e) { fail(e); }
    finally { picking.current = false; if (active()) loading(false); }
  }
  async function pictures(mode,file){
    if(!active()||pending.current||picking.current||s.temporary)return;
    const before=draft.peek(),limit=6-before.imgs.length,reviewFirst=inMenu('scan');
    if(mode!=='screen'&&!reviewFirst)return;
    if(!limit)return toast('每次最多附六張圖片。');
    cancelDictation();
    picking.current=true;
    loading(true);
    try{
      const live=()=>active()&&!pending.current&&picking.current&&draft.peek()===before;
      let initial=file?[file]:[];
      if(mode==='screen'){
        const {screenshot}=await import('./media.mjs');
        if(!live())return;
        initial=[await screenshot(live)];
      }
      if(!live())return;
      let files=initial,stamps=[];
      if(reviewFirst){
        if(!modules.has('scan'))await import('../scan/module.mjs');
        if(!live()||!isOn('scan'))return;
        const {review}=await import('../scan/view.mjs');
        if(!live()||!isOn('scan'))return;
        const answer=await review({initial,goal:'images',active:live,limit});
        if(!live()||!answer?.pages?.length)return;
        files=answer.pages.map(p=>p.blob);
        if(answer.pages.some(p=>p.time!=null)){
          const {labelOf}=await import('../scan/model.mjs');
          stamps=answer.pages.map(p=>p.time==null?'':labelOf(p,answer.pages));
        }
      }
      if(!live()||!files.length)return;
      const pack=await prepareFiles(files,s,live,limit);
      if(!live()||!pack||reviewFirst&&!isOn('scan'))return;
      const time=timingDocument(pack.imgs,stamps);
      const docs=time?[...before.docs,time]:before.docs;
      changeDraft(s,{imgs:[...before.imgs,...pack.imgs],docs});
    }catch(e){if(!['AbortError','NotAllowedError'].includes(e.name))fail(e);}
    finally{picking.current=false;if(active())loading(false);}
  }
  const web = async () => {
    try { append(await (await import('./media.mjs')).webPage()); } catch (e) { fail(e); }
  };
  const compare = async () => {
    if (!active() || pending.current || picking.current || s.temporary || busy || docs.length !== 2) return;
    const value = draft.peek();
    picking.current = true;
    loading(true);
    cancelDictation();
    try {
      if (!modules.has('media')) await import('../media/module.mjs');
      const { sendPair } = await import('../media/transfer.mjs');
      if (!active() || draft.peek() !== value || !isOn('media') || s.busy.peek()) return;
      sendPair(pane, value.docs);
      if (floating) hushAI();
    } catch (e) { fail(e); }
    finally { picking.current = false; if (active()) loading(false); }
  };
  const send = async () => {
    if (!active() || pending.current || s.busy.peek() || picking.current) return;
    const value = draft.peek();
    cancelDictation();
    pending.current = true;
    try {
      if (value.imgs.length) lock(true);
      await submit(s, value, () => active() && draft.peek() === value, () => {
        if (draft.peek() === value) clearDraft(s);
        onSend();
      });
    } catch (e) { fail(e); }
    finally { pending.current = false; if (active()) lock(false); }
  };
  const key = e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey && (!isTouch.peek() || e.metaKey || e.ctrlKey)) {
      e.preventDefault(); send();
    } else if (e.key === '@' && !text.trim().match(/\S$/)) setTimeout(() => { if (active()) attach(); }, 0);
  };
  const attach = async () => {
    const o = await pickObject(ta.current, { title: '附上哪一份內容' });
    if (o && active()) {
      setRefs(l => [...new Set([...l, o.id])]);
      set(t => t.replace(/@$/, ''));
    }
    ta.current?.focus();
  };
  const here = (at?.ids || []).filter(i => !refs.includes(i) && store.peek(i));
  const capture = mode => {
    if (!active() || saving || reading || busy || s.temporary) return;
    if (imgs.length || docs.length || refs.length) return toast('附件仍在輸入列，請先送出或移除。');
    cancelDictation();
    openCapture({ text, list: mode === 'list', as: mode === 'note' ? 'note' : 'auto', onDraft: set });
  };
  api.current = { add, capture, focus: () => ta.current?.focus() };
  const rows = !s.temporary && !docs.length && !imgs.length && !refs.length && text.includes('\n') ? commandLines(text).length : 0;
  const waiting = busy && !s.temporary && booting.value;
  return html`<footer class="ch-f">
    ${(waiting || reading || saving) && html`<small role="status">${waiting ? '正在載入工具，可隨時停止。' : saving ? '正在儲存圖片…' : '正在讀取附件…'}</small>`}
    ${docs.length > 0 && html`<div class="ch-att">${docs.map((d,i) => html`<${Chip} icon="file" onRemove=${() => documents(a => a.filter((_,j) => j !== i))}>${d.name}</${Chip}>`)}</div>`}
    ${docs.length === 2 && !s.temporary && inMenu('media') && html`<div class="ch-arrange">
      <span>只用兩份文字附件</span><button type="button" disabled=${busy || saving || reading} class="cz-link" onClick=${compare}>比較這兩份</button>
    </div>`}
    ${(refs.length > 0 || imgs.length > 0) && html`<div class="ch-att">
      ${refs.map(r => html`<${ObjChip} key=${r} id=${r} onRemove=${() => setRefs(l => l.filter(x => x !== r))} />`)}
      ${imgs.length > 0 && html`<${Chip} icon="scan" disabled=${saving || reading || busy} onClick=${async () => {
        cancelDictation();
        try { (await import('./photo-text.mjs')).openPhotoText(s); } catch (e) { fail(e); }
      }}>圖片取字</${Chip}>`}
      ${imgs.map(b => html`<${Preview} key=${b.id} image=${b} disabled=${saving} remove=${() => setImgs(l => l.filter(x => x !== b))} />`)}
    </div>`}
    ${rows > 1 && !waiting && !busy && !saving && !reading && html`<div class="ch-arrange">
      <span>${rows} 行</span><button type="button" class="cz-link" onClick=${() => capture('list')}>分行整理</button>
    </div>`}
    <div class="ch-in">
      <${IconBtn} n="plus" label="附上東西" disabled=${saving || reading} onClick=${e => menu(e, [
        !s.temporary && inMenu('scan') && {label:'影像工具',icon:'scan',hint:'先裁切、遮蔽或選取畫面',run:()=>pictures('studio')},
        !s.temporary && { label: '擷取一次分享畫面', icon: 'monitor', run: ()=>pictures('screen') },
        { label: '閱讀網頁', icon: 'link', run: web },
        { label: '錄音、影片或字幕', icon: 'video', run: async () => add(await pickFiles({ accept: 'audio/*,video/*,.srt,.vtt', multiple: true })) },
        !s.temporary && { label: '圖片', icon: 'image', run: async () => add(await pickFiles({ accept: 'image/*', multiple: true })) },
        { label: '檔案', icon: 'file', hint: 'PDF、Word、Excel、CSV、Markdown', run: async () => add(await pickFiles({ multiple: true })) },
        { label: '筆記、待辦、日程…', icon: 'link', keys: '@', run: attach },
        here.length && { label: `目前打開的「${titleOf(store.peek(here[0]))}」`, icon: 'app-window', run: () => setRefs(l => [...l, here[0]]) }
      ])} />
      <textarea ref=${ta} rows="1" value=${text} readOnly=${saving}
        placeholder=${mic === 'waiting' ? '準備聽寫…' : mic ? '我在聽…' : hint} aria-label="訊息"
        onInput=${e => { cancelDictation(); set(e.target.value); }} onKeyDown=${key}
        onPaste=${e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />
      ${canListen() && !busy && html`<${IconBtn} n="microphone" disabled=${saving}
        label=${mic === 'waiting' ? '取消聽寫' : mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''}
        onClick=${() => { if (!mic) base.current = text ? text + ' ' : ''; talk(); }} />`}
      ${busy ? html`<${IconBtn} n="stop" kind="primary" label="停止" onClick=${() => s.stop()} />`
        : html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${saving || reading || (!text.trim() && !imgs.length && !refs.length && !docs.length)} onClick=${send} />`}
    </div>
  </footer>`;
}
