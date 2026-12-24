// 芝芝的對話面板：桌面停在右邊、手機是整頁浮層、#/chat 是全頁。三處同一段對話。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf, tools, commandList } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { providers, pickProvider, localOnly } from '../../ai/providers.mjs';
import { personaList, personaOf } from '../../ai/personas.mjs';
import { place } from '../../ai/context.mjs';
import { Icon, IconBtn, Btn, Chip, Img, ObjChip, Row, menu, sheet, toast, pickFiles, pickObject, useTalk, useFileDrop, cx, isPhone, isTouch } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { current, session, newChat, openChat, setPersona, keepId } from './session.mjs';
import { Message } from './message.mjs';
import { PickBar, saveNote, noteChoices } from './pick.mjs';

export function ChatPanel({ onClose, full, dock }) {
  current.value; const s = session(), msgs = s.messages.value, busy = s.busy.value, asked = busy ? msgs.at(-1)?.parts?.find((p) => p.t === 'ask' && !p.done) : null, who = personaOf(s.persona.value), box = useRef(), stick = useRef(true), drop = useRef(), comp = useRef(), [picks, setPicks] = useState(null);
  useEffect(() => { keepId(); }, [msgs.length]); useEffect(() => { setPicks(null); }, [s]);
  const flip = (id) => setPicks((l) => { const n = new Set(l); if (!n.delete(id)) n.add(id); return n; }), more = (e) => menu(e, [{ label: '選取訊息', icon: 'check-square', run: () => setPicks(new Set()) }, ...noteChoices(() => s.messages.peek(), { chatId: s.id }, '整段')]);
  useLayoutEffect(() => { const el = box.current; if (el && stick.current) el.scrollTop = el.scrollHeight; }, [msgs]);
  useFileDrop(drop, ({ files }) => files.length && comp.current?.add(files));
  const via = pickProvider('chat'), at = place.value;
  return html`<section class=${cx('ch', full && 'is-full', dock && 'is-dock')} ref=${drop} aria-label="和芝芝對話"><header class="ch-h"><button type="button" class="ch-who" onClick=${(e) => whoMenu(e, s)}><${Face} mood=${busy ? 'work' : 'idle'} size=${34} persona=${who} /><span><b>${who.title}<${Icon} n="caret-down" /></b><small>${via ? (localOnly() ? '純本機・' : '') + via.name : '離線規則'}</small></span></button><span class="sp" /><${IconBtn} n="clock-counter-clockwise" label="之前的對話" onClick=${(e) => history(e)} /><${IconBtn} n="note-pencil" label="開新對話" onClick=${() => newChat()} />${msgs.length > 0 && !busy && html`<${IconBtn} n="dots-three" label="更多" onClick=${more} />`}${onClose && html`<${IconBtn} n="x" label="關閉" onClick=${onClose} />`}</header>
    <div class="ch-b cz-scroll" ref=${box} onScroll=${(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }} aria-live="polite" aria-busy=${busy}>${msgs.length ? msgs.map((m, i) => html`<${Message} key=${m.id} m=${m} s=${s} last=${i === msgs.length - 1} onPick=${(id) => setPicks(new Set([id]))} pick=${picks && { on: picks.has(m.id), flip }} />`) : html`<${Hello} who=${who} s=${s} at=${at} via=${via} />`}</div>
    ${picks ? html`<${PickBar} msgs=${msgs} picks=${picks} onPicks=${setPicks} chatId=${s.id} />` : html`<${Composer} s=${s} busy=${busy} asked=${asked} api=${comp} at=${at} onSend=${() => { stick.current = true; }} />`}</section>`;
}
function Hello({ who, s, at, via }) {
  const here = (at?.ids || []).map((i) => store.get(i)).filter(Boolean)[0];
  return html`<div class="ch-hello"><${Face} mood="idle" size=${64} persona=${who} /><h3>${who.id === 'chizu' ? '想做什麼，直接說' : who.title}</h3><p>${who.id === 'chizu' ? '記東西、排時間、找資料、整理筆記，都可以交給我。要改動或刪除之前，我會先給你看。' : who.greeting || who.desc}</p>${here && html`<div class="ch-here"><small>現在打開的是「${titleOf(here)}」</small><div class="cz-chips">${['摘要重點', '找出待辦', '改寫得更清楚'].map((t) => html`<${Chip} key=${t} onClick=${() => s.send(`把「${titleOf(here)}」${t}`, { refs: [here.id] })}>${t}</${Chip}>`)}</div></div>`}<div class="ch-tips">${(who.tips || []).map((t) => html`<button type="button" key=${t} onClick=${() => s.send(t)}>${t}</button>`)}</div>${!via && html`<p class="ch-note">目前用離線規則：新增筆記、待辦、日程和搜尋都可以，複雜的請求需要<button type="button" class="cz-link" onClick=${() => go('#/agents/models')}>接上模型</button>。</p>`}</div>`;
}
const whoMenu = (e, s) => menu(e, [...personaList().map((p) => ({ label: p.title, icon: p.icon, hint: p.desc, checked: s.persona.peek() === p.id, run: () => setPersona(p.id) })), '-', { label: '管理助手', icon: 'users-three', run: () => go('#/agents') }], { title: '跟誰說', width: 300 });
function history(e) {
  sheet(({ close }) => html`<${History} close=${close} />`, { title: '之前的對話', size: 'm' });
}
export function History({ close, onOpen }) {
  const list = [...store.all('chat')].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), cur = current.value?.id; const open = (id) => { openChat(id); onOpen?.(id); close?.(); };
  return list.length ? html`<div class="cz-list">${list.map((c) => html`<${Row} key=${c.id} icon=${personaOf(c.persona).icon} title=${c.title} sub=${`${personaOf(c.persona).title}・${fmtAgo(c.updatedAt)}`} on=${c.id === cur} onClick=${() => open(c.id)} end=${html`<${IconBtn} n="trash" size="s" label="刪除這段對話" onClick=${() => { store.remove(c.id, { label: '刪除對話' }); if (c.id === cur) newChat(); toast('對話已刪除', { undo: true }); }} />`} />`)}</div>` : html`<p class="cz-dim cz-pad">還沒有對話紀錄。</p>`;
}

// asked：芝芝正在問的問題。這時候打的就是回答
function Composer({ s, busy, asked, api, at, onSend }) {
  const [text, set] = useState(settings.peek('ai.draft', '')), [imgs, setImgs] = useState([]), [refs, setRefs] = useState([]), ta = useRef(), sending = useRef(false), talk = useTalk({ value: text, set, who: 'chat', sep: ' ' }), mic = talk.on;
  useLayoutEffect(() => { const el = ta.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 180) + 'px'; }, [text]);
  useEffect(() => { settings.set('ai.draft', text || undefined); }, [text]); useEffect(() => { if (!isPhone.peek()) ta.current?.focus({ preventScroll: true }); }, []);
  const add = async (files) => { for (const f of files) { if (f.type.startsWith('image/')) { const id = await blobs.put(f, { name: f.name }); setImgs((l) => [...l, id].slice(-6)); } else { const o = await importFile(f); if (o) setRefs((l) => [...new Set([...l, o.id])]); } } };
  api.current = { add, focus: () => ta.current?.focus() };
  const answer = async () => { if (sending.current || !text.trim()) return; sending.current = true; const t = (await talk.done()).trim(); sending.current = false; set(''); onSend(); s.reply(asked.id, t); };
  // 芝芝還在回答時又送了一句：和底部那一列一樣，先停下前一句再送，以最後一句為準。以前這裡忙的時候直接不理，按了 Enter 沒有反應也沒有提示
  const send = async () => { if (asked && !imgs.length && !refs.length) return answer(); if (sending.current || (!text.trim() && !imgs.length && !refs.length)) return; sending.current = true; const t = (await talk.done()).trim(); sending.current = false; set(''); setImgs([]); setRefs([]); onSend(); s.interrupt(t, { images: imgs, refs }); };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && !e.shiftKey && (!isTouch.peek() || e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } else if (e.key === '@' && !text.trim().match(/\S$/)) { setTimeout(() => attach(), 0); } else if (e.key === '/' && !text && prompts) { e.preventDefault(); fromPrompts(); } };
  // 提示詞庫關著時就沒有這一項
  const prompts = commandList().find((c) => c.id === 'prompts.use'), fromPrompts = () => prompts.run({ insert: (t) => { set((old) => (old.trim() ? old.trimEnd() + '\n\n' : '') + t); setTimeout(() => ta.current?.focus(), 80); } });
  const attach = async () => { const o = await pickObject(ta.current, { title: '附上哪一份內容' }); if (o) { setRefs((l) => [...new Set([...l, o.id])]); set((t) => t.replace(/@$/, '')); } ta.current?.focus(); };
  const here = (at?.ids || []).filter((i) => !refs.includes(i) && store.peek(i));
  return html`<footer class="ch-f">${(refs.length > 0 || imgs.length > 0) && html`<div class="ch-att">${refs.map((r) => html`<${ObjChip} key=${r} id=${r} onRemove=${() => setRefs((l) => l.filter((x) => x !== r))} />`)}${imgs.map((b) => html`<span class="ch-th" key=${b}><${Img} id=${b} /><${IconBtn} n="x" size="s" label="移除圖片" onClick=${() => setImgs((l) => l.filter((x) => x !== b))} /></span>`)}</div>`}
    <div class="ch-in"><${IconBtn} n="plus" label="附上東西" onClick=${(e) => menu(e, [{ label: '圖片', icon: 'image', run: async () => add(await pickFiles({ accept: 'image/*', multiple: true })) }, { label: '檔案', icon: 'file', hint: 'PDF、Word、Markdown、文字', run: async () => add(await pickFiles({ multiple: true })) }, { label: '筆記、待辦、日程…', icon: 'link', keys: '@', run: attach }, prompts && { label: '提示詞', icon: 'quotes', keys: '/', hint: '從提示詞庫挑一份，填好再送', run: fromPrompts }, here.length && { label: `目前打開的「${titleOf(store.peek(here[0]))}」`, icon: 'app-window', run: () => setRefs((l) => [...l, here[0]]) }])} /><textarea ref=${ta} rows="1" value=${text} placeholder=${mic ? '我在聽…' : asked ? '回答芝芝的問題' : '跟芝芝說'} aria-label="訊息" onInput=${(e) => set(e.target.value)} onKeyDown=${key} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />${talk.can && !busy && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${mic} class=${mic ? 'is-live' : ''} onClick=${talk.toggle} />`}${busy && !(asked && text.trim()) ? html`<${IconBtn} n="stop" kind="primary" label="停止" onClick=${() => s.stop()} />` : html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${!text.trim() && !imgs.length && !refs.length} onClick=${send} />`}</div></footer>`;
}
// 非圖片的檔案先存進檔案櫃，再讓芝芝讀它的文字
async function importFile(f) { const t = tools.get('import_file'); if (!t) { toast('要先打開「檔案」功能才能附上檔案', { tone: 'warn' }); return null; } try { const r = await t.run({ file: f }, { source: 'user' }); return store.peek(r.ids[0]); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } }
