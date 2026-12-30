// 芝芝的對話面板：桌面停在右邊、手機是整頁浮層、#/chat 是全頁。三處同一段對話。
import { html, computed, useEffect, useRef, useLayoutEffect, useState } from '../../core/lib.mjs';
import { tr } from '../../core/lang.mjs';
import { isOn } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { pickProvider, localOnly } from '../../ai/providers.mjs';
import { personaList, personaOf } from '../../ai/personas.mjs';
import { place } from '../../ai/context.mjs';
import { Icon, IconBtn, Btn, menu, sheet, useFileDrop, cx, toast, Start } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { watching, unread } from '../../ai/status.mjs';
import { startQuick } from '../../shell/capture.mjs';
import { booting, WAYS, waysHere, aiWay, setWay, callAI, showKit, wide } from '../../shell/state.mjs';
import { current, session, newChat, endTemporary, setPersona, keepId } from './session.mjs';
import { Acts, useActs } from './acts.mjs';
import { History } from './history.mjs';
export { History };
import { Composer, inMenu } from './composer.mjs';
import { Thread } from './thread.mjs';

// mini 小浮窗｜dock 停在右邊｜full 整頁；head 是迷你對話標題列的拖曳
export function ChatPanel({ onClose, full, dock, mini, start, head }) {
  current.value; const s = session(), msgs = s.messages.value, busy = s.busy.value, who = personaOf(s.persona.value), latest = useRef(), drop = useRef(), comp = useRef();
  useLayoutEffect(() => { keepId(); }, [s, s.id, msgs.length]); useEffect(() => { watching.value++; unread.value = false; return () => { watching.value--; }; }, []);
  useFileDrop(drop, ({ files }) => files.length && comp.current?.add(files));
  const via = pickProvider('chat'), at = place.value, acts = useActs(!full), way = mini ? 'mini' : dock ? 'side' : 'full';
  const more = (e) => menu(e.currentTarget, [
    { label: s.temporary ? '回到一般對話' : '臨時對話', icon: 'shield-check', run: () => s.temporary ? endTemporary() : newChat(s.persona.peek(), true) },
    { label: '語音對話', icon: 'headphones', run: async () => (await import('./voice.mjs')).openVoice(s) },
    { label: '芝芝的起司罐', icon: 'brain', run: () => go('#/settings/jar') },
    inMenu('voice')&&{label:'語音工作室',icon:'mic',run:()=>go('#/voice')},
    inMenu('scan')&&{label:'影像工具',icon:'scan',run:()=>go('#/scan')},
    inMenu('research')&&{label:'深度研究',icon:'flask',run:()=>go('#/research')},
    { label: '模型中心', icon: 'cpu', run: () => go('#/ai/models') },
    { label: '之前的對話', icon: 'clock-counter-clockwise', run: () => history() }, { label: '跟誰說', icon: 'users-three', sub: whoItems(s) }, '-', ...waysHere().filter((w) => w.v !== way).map((w) => ({ label: w.label, icon: w.icon, hint: w.hint, run: () => callAI(w.v) })), '-', { label: `點芝芝時開${WAYS.find((w) => w.v === way).label}`, icon: 'check', checked: aiWay() === way, run: () => setWay(way) }, dock && wide.peek() && { label: '換成小工具', icon: 'squares-four', run: () => showKit(true) }].filter(Boolean), { title: '芝芝助手', width: 264 });
  return html`<section class=${cx('ch', full && 'is-full', dock && 'is-dock', mini && 'is-mini', msgs.length > 0 && 'has-msgs')} ref=${drop} aria-label="和芝芝對話"><header class="ch-h" ...${head}>${start && html`<${Start} />`}<button type="button" class="ch-who" onClick=${(e) => menu(e, whoItems(s), { title: '跟誰說', width: 300 })}><${Face} mood=${busy ? 'work' : 'idle'} size=${mini ? 30 : 34} persona=${who} /><span><b>${who.id === 'chizu' && !full ? '芝芝助手' : who.title}<${Icon} n="caret-down" /></b><small>${via ? (localOnly() ? '純本機・' : '') + via.name : '離線規則'}</small></span></button><span class="sp" />${full ? html`<${IconBtn} n="clock-counter-clockwise" label="之前的對話" onClick=${() => history()} /><${IconBtn} n="note-pencil" label="開新對話" onClick=${() => newChat()} />` : html`${msgs.length > 0 && html`<${IconBtn} n="note-pencil" label="開新對話" onClick=${() => newChat()} />`}<${IconBtn} n="dots-three" label="更多" onClick=${more} />`}${full && html`<${IconBtn} n="dots-three" label="更多" onClick=${more} />`}${onClose && html`<${IconBtn} n="x" label="關閉" onClick=${onClose} />`}</header>
    ${s.temporary && html`<div class="ch-temp"><span>臨時對話不存紀錄、不讀寫記憶、不執行工具。模型服務仍有自己的資料政策。</span><${Btn} size="s" onClick=${endTemporary}>結束</${Btn}></div>`}
    <${Thread} key=${s} s=${s} latest=${latest}>${!msgs.length && (s.temporary ? html`<div class="ch-hello"><${Face} mood="idle" size=${64} /><h3>臨時對話</h3></div>` : html`<${Hello} who=${who} s=${s} via=${via} acts=${acts} slim=${mini} comp=${comp} full=${full} />`)}</${Thread}>
    ${!s.temporary && msgs.length > 0 && !busy && html`<${Acts} acts=${acts} s=${s} row />`}
    <${Composer} key=${s} s=${s} floating=${!full} busy=${busy} api=${comp} at=${at} hint=${mini || dock ? '問芝芝，或直接輸入指令……' : '跟芝芝說'} onSend=${() => latest.current?.()} /></section>`;
}
// 只在該工具變成可用時更新按鈕。文字指令仍要等所有工具載好才分流。
const daily = computed(() => isOn('today') && (isOn('calendar') || isOn('tasks')));
const notes = computed(() => isOn('notes'));
const wallet = computed(() => isOn('ledger'));
function WelcomeActions({ s, comp }) {
  const preparing = booting.value, [opening, setOpening] = useState(false);
  const enter = async e => {
    if (opening) return;
    const button = e.currentTarget;
    const valid = () => button.isConnected && current.peek() === s && isOn('ledger');
    setOpening(true);
    try { await startQuick('ledger', { valid }); }
    catch (e) { if (valid()) toast(e.message || '請從起司錢包開啟記帳。', { tone: 'bad' }); }
    finally { setOpening(false); }
  };
  const rows = [
    ['sun', '今天的安排', () => s.act(tr('今天有什麼事？列出日程和待辦'), [{ tool: 'daily_brief', args: {} }]), daily.value],
    ['list-checks', '整理清單', () => comp.current?.capture('list'), true],
    ['note-pencil', '寫筆記', () => comp.current?.capture('note'), notes.value],
    ['wallet', '記一筆', enter, wallet.value, opening]
  ];
  return html`<div class="ch-start" role="group" aria-label="常用操作">
    ${rows.map(([icon, title, run, ready, busy]) => (preparing || ready) && html`<button key=${title} type="button"
      disabled=${!ready || busy} aria-busy=${!ready || busy || undefined} onClick=${run}>
      <${Icon} n=${icon} />${title}
    </button>`)}
  </div>`;
}

function Hello({ who, s, via, acts, slim, comp, full }) {
  const me = who.id === 'chizu', list = !!acts && (acts.list.length > 0 || acts.shut);
  return html`<div class=${cx('ch-hello', slim && 'is-slim')}>
    <${Face} mood="idle" size=${slim ? 48 : 64} persona=${who} />
    <h3>${me ? '想做什麼，直接說' : who.title}</h3>
    ${(!slim || !list) && html`<p>${me ? '貼上清單逐項整理，確認後再儲存。' : who.greeting || who.desc}</p>`}
    ${me && full ? html`<${WelcomeActions} s=${s} comp=${comp} />`
      : me && list ? html`<${Acts} acts=${acts} s=${s} />`
      : html`<div class="ch-tips">${(who.tips || []).map(t => html`<button type="button" key=${t} onClick=${() => s.send(t)}>${t}</button>`)}</div>`}
    ${!via && html`<p class="ch-note">想聊更多，可以<button type="button" class="cz-link" onClick=${() => go('#/ai/models')}>接上模型</button></p>`}
  </div>`;
}
const whoItems = (s) => [...personaList().map((p) => ({ label: p.title, icon: p.icon, hint: p.desc, checked: s.persona.peek() === p.id, run: () => setPersona(p.id) })), '-', { label: '管理助手', icon: 'users-three', run: () => go('#/agents/helpers') }];
function history(e) {
  sheet(({ close }) => html`<${History} close=${close} />`, { title: '之前的對話', size: 'm', cls: 'is-chat-history' });
}
