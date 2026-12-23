// 一個應用一個快捷鍵。存在全站的快捷鍵設定裡，所以「設定 → 快捷鍵」也看得到、改得動。
import { html, useLayoutEffect, useRef, useState } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { Btn, Field, Kbd, dialog, showKey, toast, cx } from '../../../core/ui.mjs';

export const KEY_ID = 'genesis.app:';
const keyOf = (id) => settings.get('keys.custom', {})[KEY_ID + id] || '';

function Recorder({ app, map, close }) {
  const [combo, set] = useState(''), box = useRef(), id = KEY_ID + app.id, now = keyOf(app.id), r = combo ? map.judge(combo, id) : null;
  useLayoutEffect(() => {
    // 錄的時候先攔下來，不然按到現有的快捷鍵會真的執行
    const h = (e) => { if (e.isComposing || (e.target.closest?.('button') && ['Enter', ' '].includes(e.key))) return; const k = map.comboOf(e); if (['esc', 'tab', 'shift+tab'].includes(k)) return; e.preventDefault(); e.stopImmediatePropagation(); if (k) set(k); };
    addEventListener('keydown', h, true); box.current?.focus(); return () => removeEventListener('keydown', h, true);
  }, []);
  const save = () => { map.setKeys(id, combo); close(); toast(`${showKey(combo)} 會打開「${app.title}」`, { tone: 'ok' }); };
  return html`<div class="ge-key"><output ref=${box} tabindex="0" class=${cx(combo && 'is-on')} aria-live="polite">${combo ? showKey(combo) : `按下想用的鍵，例如 ${showKey('alt+shift+a')}`}</output><p class=${cx(r?.level === 'bad' && 'is-bad')}>${r ? r.text : now ? `現在是 ${showKey(now)}` : '還沒有快捷鍵'}</p>
    <${Btn} kind="primary" class="is-wide" disabled=${!r || r.level === 'bad'} onClick=${save}>儲存</${Btn}>${now && html`<${Btn} kind="plain" class="is-wide" onClick=${() => { map.setKeys(id, undefined); close(); }}>不用快捷鍵</${Btn}>`}</div>`;
}
export function KeyField({ app }) {
  const now = keyOf(app.id), open = async () => { const map = await import('../../settings/keymap.mjs'); dialog(({ close }) => html`<${Recorder} app=${app} map=${map} close=${close} />`, { title: '快捷鍵' }); };
  return html`<${Field} row label="快捷鍵" hint=${now ? '' : '按一個鍵就打開'}><${Btn} size="s" onClick=${open}>${now ? html`<${Kbd}>${showKey(now)}</${Kbd}>` : '設一個'}</${Btn}></${Field}>`;
}
