// 試聊：真的跟這位助手（或帶著這個技能）說一次話。這裡的對話不會留下來，但工具是真的，一樣會先問你。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { Session } from '../../ai/agent.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Icon, IconBtn, Chip, Area, cx } from '../../core/ui.mjs';
import { Message } from '../chat/message.mjs';
import { Portrait, NeedModel, chatCSS } from './kit.mjs';

chatCSS();
export function TryOut({ p, tips = [], base, before = '', title = '試聊', placeholder }) {
  const fresh = () => new Session({ persona: p.id, save: false }), [s, set] = useState(fresh), [text, setText] = useState(''), box = useRef();
  const msgs = s.messages.value, busy = s.busy.value;
  useEffect(() => () => s.stop(), [s]);
  useLayoutEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs]);
  const send = (t) => { t = (t ?? text).trim(); if (!t || busy) return; setText(''); s.send(msgs.length ? t : before + t); };
  return html`<section class="ag-try" aria-label=${title}><header><h2>${title}</h2><small>不會留下紀錄</small><span class="sp" />${msgs.length > 0 && html`<${IconBtn} n="refresh-cw" size="s" label="重新開始" onClick=${() => { s.stop(); set(fresh()); }} />`}</header>
    <div class="ag-try-b ch-b" ref=${box} aria-live="polite">${msgs.length ? msgs.map((m, i) => html`<${Message} key=${m.id} m=${before && m.role === 'user' ? { ...m, text: m.text.replace(before, '') } : m} s=${s} last=${i === msgs.length - 1} />`)
      : html`<div class="ag-try-0"><${Portrait} p=${p} size=${52} />${p.greeting && html`<p>${p.greeting}</p>`}<${NeedModel} base=${base} what="試聊" />${aiReady('chat') && tips.length > 0 && html`<div class="cz-chips">${tips.map((t) => html`<${Chip} key=${t} onClick=${() => send(t)}>${t}</${Chip}>`)}</div>`}</div>`}</div>
    <footer class=${cx('ag-try-f', busy && 'is-busy')}><${Area} rows=${1} max=${140} value=${text} onInput=${setText} placeholder=${placeholder || `跟${p.title}說點什麼`} aria-label="訊息" onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); send(); } }} />
      ${busy ? html`<${IconBtn} n="square" kind="primary" label="停止" onClick=${() => s.stop()} />` : html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${!text.trim() || !aiReady('chat')} onClick=${() => send()} />`}</footer></section>`;
}
