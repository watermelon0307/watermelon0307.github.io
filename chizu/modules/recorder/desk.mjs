// 錄音的檯面：沒在錄時是一顆大鍵；錄音中整個畫面都是它。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { useBare, usePane } from '../../core/router.mjs';
import { canListen, canSpeak, speak, speaking, stopSpeak } from '../../core/speech.mjs';
import { Btn, EditText, Icon, IconBtn, Input, Seg, confirm, copyText, cx, isTouch, menu, toast, useHotkey, loadCSS } from '../../core/ui.mjs';
import { clock } from '../media/logic.mjs';
import { useWhere } from '../voice/where.mjs';
import { punctuate } from '../voice/tidy.mjs';
import { asking, awake, begin, canRecord, cancel, dropMark, draft, editMark, finish, hold, lines, live, locked, mark, room, tick } from './engine.mjs';
import { roomText } from './sound.mjs';
import { LiveWave } from './wave.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SAY = '等一下的談話我想錄下來，方便之後整理重點，可以嗎？';
export const textOn = () => canListen() && settings.get('recorder.text', !isTouch);
/** 開始錄，錯了用白話講。按鍵、小工具、指令都走這裡 */
export async function start(others = settings.peek('recorder.others', false)) { try { return await begin({ others, ear: canListen() && settings.peek('recorder.text', !isTouch) }); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } }
/** 停下來並存好，回到剛錄的那一段 */
export async function stop(go) { const o = await finish(); if (o) go(`#/recorder/${o.id}`); return o; }

/** 有其他人在場時，先問一聲。這句話點了可以改 */
function Ask() {
  const [say, setSay] = settings.use('recorder.say', SAY), on = speaking.value?.id === 'rec-say', aloud = () => (on ? stopSpeak() : speak(say, { id: 'rec-say' }).catch((e) => toast(e.message, { tone: 'warn' })));
  return html`<div class="rec-ask"><${EditText} value=${say} onSave=${(v) => setSay(v.trim() || SAY)} label="開始前說的話" multiline />${canSpeak() ? html`<${IconBtn} n=${on ? 'square' : 'volume-2'} label=${on ? '停' : '唸給大家聽'} onClick=${aloud} />` : html`<${IconBtn} n="copy" label="複製這句話" onClick=${async () => { if (await copyText(say)) toast('複製好了'); }} />`}</div>`;
}
/** 還沒開始：選有沒有別人，按下去就錄 */
export function Desk({ hero }) {
  const [others, setOthers] = settings.use('recorder.others', false), ok = canRecord(), busy = asking.value;
  if (!ok) return html`<div class="rec-desk"><p class="rec-cant">這個瀏覽器不能錄音。用新版的 Safari、Chrome 或 Firefox 打開就可以。</p></div>`;
  return html`<div class=${cx('rec-desk', hero && 'is-hero')}><${Seg} label="誰在場" value=${others ? 'y' : 'n'} onChange=${(v) => setOthers(v === 'y')} options=${[{ v: 'n', label: '只有我', icon: 'user' }, { v: 'y', label: '有其他人', icon: 'users' }]} />${others && html`<${Ask} />`}
    <button type="button" class="rec-key" aria-label="開始錄音" disabled=${busy} onClick=${() => start(others)}><${Icon} n="mic" /></button><p class="rec-hint">${busy ? '等你允許使用麥克風' : others ? '大家同意了再按' : roomText(room.value) || '按一下開始'}</p></div>`;
}

const STATE = { on: '錄音中', held: '暫停了', cut: '收音被打斷', saving: '正在存' };
/** 錄音中 */
export function Taping() {
  useBare(true); const l = live.value, pane = usePane(), t = tick.value, where = useWhere(), [grown, setGrown] = useState(null), saving = l?.state === 'saving'; useEffect(() => { document.title = `● ${clock(t)} 錄音中`; }, [t]); useEffect(() => { const was = document.title; return () => { document.title = was; }; }, []);
  const note = () => { const m = mark(); if (m) setGrown(m.id); navigator.vibrate?.(12); }; useHotkey('m', note); useHotkey('space', (e) => { e?.preventDefault?.(); hold(); }); if (!l) return null;
  const said = punctuate([...lines.value.slice(-3), { t: 1e9, text: '' }]).map((x) => x.text).join(''), more = [{ label: '重新開始', icon: 'rotate-ccw', run: async () => { if (await confirm({ title: '丟掉重錄？', text: `這 ${clock(tick.peek())} 不會留下來。`, ok: '丟掉', danger: true })) { const o = l.others; await cancel(); start(o); } } }, { label: '丟掉這段', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: '丟掉這段錄音？', text: '不會放進垃圾桶，找不回來。', ok: '丟掉', danger: true })) cancel(); } }];
  return html`<section class=${cx('rec-tape', 'is-' + l.state)} aria-label="錄音中"><header><span class="rec-state" role="status"><i class="rec-dot" />${STATE[l.state]}</span><span class="sp" /><${IconBtn} n="lock" label="鎖定畫面" onClick=${() => { locked.value = true; }} /><${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, more)} /></header>
    ${l.others && html`<p class="rec-tell"><${Icon} n="users" /><b>正在錄音</b><span>有人不想錄，就按暫停。</span></p>`}
    <div class="rec-main"><p class="rec-time num" aria-hidden="true">${clock(t)}</p><p class="rec-under">${l.state === 'cut' ? '別的 App 正在用麥克風，回來就會接著錄。' : l.state === 'held' ? '按「繼續」接著錄，會接在同一段。' : roomText(room.value) || '邊錄邊存在這台裝置'}${isTouch && l.state === 'on' && html`<br />${awake.value ? '螢幕會一直亮著，不要切到別的 App' : '螢幕暗掉手機會停止收音，先把自動鎖定關掉'}`}</p><${LiveWave} />
      ${l.ear && html`<p class="rec-said">${said || draft.value ? html`${said} <span>${draft.value}</span>` : html`<span>開始說話，文字會出現在這裡。${where.short}</span>`}</p>`}</div>
    <ol class="rec-marks" aria-label="標記">${[...l.marks].reverse().map((m) => html`<li key=${m.id}><span class="num">${clock(m.t)}</span><${Input} value=${m.text} placeholder="補一句話" aria-label=${`${clock(m.t)} 的標記`} onInput=${(v) => editMark(m.id, v)} onEnter=${(e) => e?.target?.blur?.()} />${grown === m.id || !isTouch ? html`<${IconBtn} n="x" size="s" label="拿掉這個標記" onClick=${() => dropMark(m.id)} />` : null}</li>`)}</ol>
    <footer><button type="button" class="rec-side" disabled=${saving} onClick=${hold}><i><${Icon} n=${l.state === 'on' ? 'pause' : 'play'} /></i>${l.state === 'on' ? '暫停' : '繼續'}</button><button type="button" class="rec-key is-stop" aria-label="停下來並存好" disabled=${saving} onClick=${() => stop(pane.go)}><${Icon} n=${saving ? 'loader-circle' : 'square'} fill=${!saving} /></button><button type="button" class="rec-side" disabled=${saving} onClick=${note}><i><${Icon} n="flag" /></i>標記</button></footer></section>`;
}
