// 芝芝的對話面板：桌面停在右邊、手機是整頁浮層、#/chat 是全頁。三處同一段對話。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf, tools, isOn } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { listen, canListen } from '../../core/speech.mjs';
import { providers, pickProvider, localOnly } from '../../ai/providers.mjs';
import { personaList, personaOf } from '../../ai/personas.mjs';
import { place } from '../../ai/context.mjs';
import { Icon, IconBtn, Btn, Chip, Img, ObjChip, Row, menu, sheet, toast, pickFiles, pickObject, useFileDrop, cx, isPhone, isTouch, Start } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { watching, unread } from '../../ai/status.mjs';
import { WAYS, waysHere, aiWay, setWay, callAI, showKit, wide } from '../../shell/state.mjs';
import { current, session, newChat, openChat, setPersona, keepId, ask } from './session.mjs';
import { Acts, useActs } from './acts.mjs';
import { History, useJump } from './history.mjs';
export { History };
import { Message } from './message.mjs';

// mini 小浮窗｜dock 停在右邊｜full 整頁；head 是迷你對話標題列的拖曳
export function ChatPanel({ onClose, full, dock, mini, start, head }) {
  current.value; const s = session(), msgs = s.messages.value, busy = s.busy.value, who = personaOf(s.persona.value), box = useRef(), stick = useRef(true), drop = useRef(), comp = useRef();
  useEffect(() => { keepId(); }, [msgs.length]); useEffect(() => { watching.value++; unread.value = false; return () => { watching.value--; }; }, []);
  useLayoutEffect(() => { const el = box.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [msgs]);
  useJump(s, box, stick);
  useFileDrop(drop, ({ files }) => files.length && comp.current?.add(files));
  const via = pickProvider('chat'), at = place.value, acts = useActs(!full), way = mini ? 'mini' : dock ? 'side' : 'full';
  const more = (e) => menu(e.currentTarget, [
    { label: s.temporary ? '回到一般對話' : '臨時對話', icon: 'shield-check', run: () => newChat(s.persona.peek(), !s.temporary) },
    { label: '語音對話', icon: 'headphones', run: async () => (await import('./voice.mjs')).openVoice(s) },
    { label: '芝芝的起司罐', icon: 'brain', run: () => go('#/settings/jar') },
    isOn('research')&&{label:'深度研究',icon:'flask',run:()=>go('#/research')},
    { label: '模型中心', icon: 'cpu', run: () => go('#/ai/models') },
    { label: '之前的對話', icon: 'clock-counter-clockwise', run: () => history() }, { label: '跟誰說', icon: 'users-three', sub: whoItems(s) }, '-', ...waysHere().filter((w) => w.v !== way).map((w) => ({ label: w.label, icon: w.icon, hint: w.hint, run: () => callAI(w.v) })), '-', { label: `點芝芝時開${WAYS.find((w) => w.v === way).label}`, icon: 'check', checked: aiWay() === way, run: () => setWay(way) }, dock && wide.peek() && { label: '換成小工具', icon: 'squares-four', run: () => showKit(true) }].filter(Boolean), { title: '芝芝助手', width: 264 });
  return html`<section class=${cx('ch', full && 'is-full', dock && 'is-dock', mini && 'is-mini', msgs.length > 0 && 'has-msgs')} ref=${drop} aria-label="和芝芝對話"><header class="ch-h" ...${head}>${start && html`<${Start} />`}<button type="button" class="ch-who" onClick=${(e) => menu(e, whoItems(s), { title: '跟誰說', width: 300 })}><${Face} mood=${busy ? 'work' : 'idle'} size=${mini ? 30 : 34} persona=${who} /><span><b>${who.id === 'chizu' && !full ? '芝芝助手' : who.title}<${Icon} n="caret-down" /></b><small>${via ? (localOnly() ? '純本機・' : '') + via.name : '離線規則'}</small></span></button><span class="sp" />${full ? html`<${IconBtn} n="clock-counter-clockwise" label="之前的對話" onClick=${() => history()} /><${IconBtn} n="note-pencil" label="開新對話" onClick=${() => newChat()} />` : html`${msgs.length > 0 && html`<${IconBtn} n="note-pencil" label="開新對話" onClick=${() => newChat()} />`}<${IconBtn} n="dots-three" label="更多" onClick=${more} />`}${full && html`<${IconBtn} n="dots-three" label="更多" onClick=${more} />`}${onClose && html`<${IconBtn} n="x" label="關閉" onClick=${onClose} />`}</header>
    ${s.temporary && html`<div class="ch-temp"><span>臨時對話不存紀錄、不讀寫記憶、不執行工具。模型服務仍有自己的資料政策。</span><${Btn} size="s" onClick=${() => newChat()}>結束</${Btn}></div>`}
    <div class="ch-b cz-scroll" ref=${box} onScroll=${(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }} aria-live="polite" aria-busy=${busy}>${msgs.length ? msgs.map((m, i) => html`<${Message} key=${m.id} m=${m} s=${s} last=${i === msgs.length - 1} />`) : s.temporary ? html`<div class="ch-hello"><${Face} mood="idle" size=${64} /><h3>臨時對話</h3></div>` : html`<${Hello} who=${who} s=${s} via=${via} acts=${acts} slim=${mini} />`}</div>
    ${!s.temporary && msgs.length > 0 && !busy && html`<${Acts} acts=${acts} s=${s} row />`}
    <${Composer} key=${s.temporary ? "temp" : "normal"} s=${s} busy=${busy} api=${comp} at=${at} hint=${mini || dock ? '問芝芝，或直接輸入指令……' : '跟芝芝說'} onSend=${() => { stick.current = true; }} /></section>`;
}
function Hello({ who, s, via, acts, slim }) {
  const me = who.id === 'chizu', list = !!acts && (acts.list.length > 0 || acts.shut);
  return html`<div class=${cx('ch-hello', slim && 'is-slim')}><${Face} mood="idle" size=${slim ? 48 : 64} persona=${who} /><h3>${me ? '想做什麼，直接說' : who.title}</h3>${(!slim || !list) && html`<p>${me ? '記東西、排時間、找資料、整理筆記。會改到內容的，先給你看。' : who.greeting || who.desc}</p>`}${me && list ? html`<${Acts} acts=${acts} s=${s} />` : html`<div class="ch-tips">${(who.tips || []).map((t) => html`<button type="button" key=${t} onClick=${() => s.send(t)}>${t}</button>`)}</div>`}${!via && html`<p class="ch-note">目前用離線規則，複雜的請求要<button type="button" class="cz-link" onClick=${() => go('#/ai/models')}>接上模型</button>。</p>`}</div>`;
}
const whoItems = (s) => [...personaList().map((p) => ({ label: p.title, icon: p.icon, hint: p.desc, checked: s.persona.peek() === p.id, run: () => setPersona(p.id) })), '-', { label: '管理助手', icon: 'users-three', run: () => go('#/agents/helpers') }];
function history(e) {
  sheet(({ close }) => html`<${History} close=${close} />`, { title: '之前的對話', size: 'm' });
}
function Composer({ s, busy, api, at, onSend, hint }) {
  const [text, set] = useState(s.temporary ? '' : settings.peek('ai.draft', '')), [imgs, setImgs] = useState([]), [refs, setRefs] = useState([]), [mic, setMic] = useState(null), ta = useRef(), base = useRef('');
  useLayoutEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 180) + 'px'; }, [text]);
  const [docs, documents] = useState([]), [reading, loading] = useState(false), micRef = useRef(null);
  useEffect(() => { if (!s.temporary) settings.set('ai.draft', text || undefined); }, [text]); useEffect(() => { if (!isPhone.peek()) ta.current?.focus({ preventScroll: true }); return () => micRef.current?.stop(); }, []);
  function append(doc) {
    if (!doc?.text) return;
    if (doc.text.length > 500000) throw new Error('文字超過 50 萬字，請先分段。');
    documents(l => [...l, doc]);
  }
  async function add(files) {
    if (reading || !files.length) return;
    loading(true);
    let left = 6 - imgs.length;
    try {
      for (const f of files) {
        if (f.type.startsWith('image/') || f.type.startsWith('video/')) {
          if (s.temporary) throw new Error('臨時對話不儲存圖片或影片，請改用文字附件。');
          if (!left) throw new Error('每次最多附六張圖片。');
          const pack = f.type.startsWith('video/') ? await (await import('./media.mjs')).frames(f, left) : { images: [f] };
          for (const image of pack.images) {
            const id = await blobs.put(image,{name:image.name,private:true});
            setImgs(l => [...l, id]); left--;
          }
          if (pack.note) { append(pack.note); toast('影片只擷取代表畫面，聲音請另附字幕。'); }
        } else {
          const { readFile } = await import('./files.mjs');
          append(await readFile(f, async (...args) => (await import('./media.mjs')).consent(...args)));
        }
      }
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    finally { loading(false); }
  }
  const screen = async () => {
    try { await add([await (await import('./media.mjs')).screenshot()]); }
    catch (e) { if (e.name !== 'NotAllowedError') toast(e.message, { tone: 'bad' }); }
  };
  const web = async () => { try { append(await (await import('./media.mjs')).webPage()); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  useEffect(() => { if (ask.value) { set(ask.value); ask.value = ''; ta.current?.focus({ preventScroll: true }); } }, [ask.value]); api.current = { add, focus: () => ta.current?.focus() };
  const send = () => { if (busy || reading) return; const t = text.trim(); if (!t && !imgs.length && !refs.length && !docs.length) return; mic?.stop(); set(''); setImgs([]); setRefs([]); documents([]); onSend(); s.send(t, { images: imgs, refs, files: docs }); };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && !e.shiftKey && (!isTouch.peek() || e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } else if (e.key === '@' && !text.trim().match(/\S$/)) { setTimeout(() => attach(), 0); } };
  const attach = async () => { const o = await pickObject(ta.current, { title: '附上哪一份內容' }); if (o) { setRefs((l) => [...new Set([...l, o.id])]); set((t) => t.replace(/@$/, '')); } ta.current?.focus(); };
  const talk = async () => { if (mic) { mic.stop(); return; } base.current = text ? text + ' ' : ''; try { const m = await listen({ who: 'chat', onText: (t) => set(base.current + t) }); micRef.current = m; setMic(m); await m.done; } catch (e) { toast(e.message, { tone: 'bad' }); } setMic(null); };
  const here = (at?.ids || []).filter((i) => !refs.includes(i) && store.peek(i));
  return html`<footer class="ch-f">${reading && html`<small role="status">正在讀取附件…</small>`}${docs.length > 0 && html`<div class="ch-att">${docs.map((d,i) => html`<${Chip} icon="file" onRemove=${() => documents(a => a.filter(x => x !== d))}>${d.name}</${Chip}>`)} </div>`}${(refs.length > 0 || imgs.length > 0) && html`<div class="ch-att">${refs.map((r) => html`<${ObjChip} key=${r} id=${r} onRemove=${() => setRefs((l) => l.filter((x) => x !== r))} />`)}${imgs.map((b) => html`<span class="ch-th" key=${b}><${Img} id=${b} /><${IconBtn} n="x" size="s" label="移除圖片" onClick=${() => setImgs((l) => l.filter((x) => x !== b))} /></span>`)}</div>`}
    <div class="ch-in"><${IconBtn} n="plus" label="附上東西" onClick=${(e) => menu(e, [
      !s.temporary && { label: '擷取一次分享畫面', icon: 'monitor', run: screen },
      { label: '閱讀網頁', icon: 'link', run: web },
      { label: '錄音、影片或字幕', icon: 'video', run: async () => add(await pickFiles({ accept: 'audio/*,video/*,.srt,.vtt', multiple: true })) },
      !s.temporary && { label: '圖片', icon: 'image', run: async () => add(await pickFiles({ accept: 'image/*', multiple: true })) }, { label: '檔案', icon: 'file', hint: 'PDF、Word、Excel、CSV、Markdown', run: async () => add(await pickFiles({ multiple: true })) }, { label: '筆記、待辦、日程…', icon: 'link', keys: '@', run: attach }, here.length && { label: `目前打開的「${titleOf(store.peek(here[0]))}」`, icon: 'app-window', run: () => setRefs((l) => [...l, here[0]]) }])} /><textarea ref=${ta} rows="1" value=${text} placeholder=${mic ? '我在聽…' : hint} aria-label="訊息" onInput=${(e) => set(e.target.value)} onKeyDown=${key} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />${canListen() && !busy && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${!!mic} class=${mic ? 'is-live' : ''} onClick=${talk} />`}${busy ? html`<${IconBtn} n="stop" kind="primary" label="停止" onClick=${() => s.stop()} />` : html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${reading || (!text.trim() && !imgs.length && !refs.length && !docs.length)} onClick=${send} />`}</div></footer>`;
}
