// 學院各頁共用的小零件：分頁外框、倒數說法、一堂課的一行、讀書計時
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { go, usePane } from '../../core/router.mjs';
import { isOn, runTool, tools } from '../../core/registry.mjs';
import { canSpeak, speak, speaking, stopSpeak, voices } from '../../core/speech.mjs';
import { LANGS } from './bank/index.mjs';
import { IconBtn, Page, Seg, cx, toast, loadCSS } from '../../core/ui.mjs';
import { dateOf, diffDays, timeOf, today } from '../../core/time.mjs';
import { courseOf, isMoved, isOff, logStudy } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TABS = [{ v: '', label: '今天' }, { v: 'timetable', label: '課表' }, { v: 'lang', label: '語言' }, { v: 'exams', label: '考試' }, { v: 'read', label: '教材' }];
/** 有分頁列的主要頁面。次要的地方（作業、口語、學習檔案）收在「更多」 */
export function Frame({ tab = '', title, more = [], children, ...p }) {
  const pane = usePane(), open = (to) => () => pane.go('#/academy/' + to);
  const rest = [{ label: '自習室', icon: 'timer', run: () => startFocus({ minutes: 25 }) }, { label: '全部作業', icon: 'file-text', run: open('work') }, { label: '口語與面試', icon: 'messages-square', run: open('talk') }, { label: '學習檔案', icon: 'chart-pie', run: open('report') }];
  return html`<${Page} title=${title} class="ac" ...${p} more=${() => [...more.filter(Boolean), ...(more.filter(Boolean).length ? ['-'] : []), ...rest]} tabs=${html`<${Seg} block=${pane.size === 'narrow'} label="學院" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/academy' + (v ? '/' + v : ''))} />`}>${children}</${Page}>`;
}
export const Sub = ({ children, class: c, ...p }) => html`<${Page} back class=${cx('ac', c)} ...${p}>${children}</${Page}>`;

export const leftText = (date) => { const n = diffDays(today(), date); return n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : n > 0 ? `${n} 天後` : n === -1 ? '昨天' : `過了 ${-n} 天`; };
export const Name = ({ course }) => { const c = typeof course === 'string' ? courseOf(course) : course; return c ? html`<span class="ac-co" style=${{ '--c': c.color }}>${c.title}</span>` : null; };

/** 今天的一堂課：左邊時間、中間科目的顏色、右邊教室 */
export function ClassLine({ o, now = Date.now(), onClick, href }) {
  const c = courseOf(o.event), off = isOff(o), past = new Date(o.endAt) < now, on = !off && !past && new Date(o.startAt) <= now, T = onClick ? 'button' : 'a';
  return html`<${T} type=${onClick ? 'button' : undefined} class=${cx('ac-cl', off && 'is-off', past && 'is-past', on && 'is-now')} style=${{ '--c': o.event.color || c?.color }} href=${onClick ? undefined : href || `#/academy/course/${o.event.courseId}`} onClick=${onClick}>
    <time class="num"><b>${timeOf(o.startAt)}</b><small>${timeOf(o.endAt)}</small></time><i></i><span><b>${o.event.title}</b><small>${off ? '停課' : [o.event.location, c?.teacher].filter(Boolean).join('・') || '沒有填教室'}</small></span>${on ? html`<em>上課中</em>` : isMoved(o) ? html`<em class="is-plain">調課</em>` : null}
  </${T}>`;
}
export const dayText = (o) => leftText(dateOf(o.startAt));

/** 自習室就是專注計時，由專注模組負責。它的工具收哪些欄位就給哪些；還沒有工具就打開專注頁 */
export async function startFocus({ minutes = 25, taskId, title, courseId }) {
  const t = tools.get('start_focus'), to = '#/focus?' + new URLSearchParams(Object.entries({ start: minutes, task: taskId, title }).filter(([, v]) => v)); if (!t || !isOn('focus')) return go(to);
  const all = { minutes, task: taskId, taskId, title, courseId }, known = Object.keys(t.params?.properties || {}); try { await runTool('start_focus', Object.fromEntries(Object.entries(all).filter(([k, v]) => v != null && known.includes(k))), { source: 'user' }); go('#/focus'); } catch (e) { toast(e.message, { tone: 'bad' }); }
}
/** 待在這一頁讀書的時間：切到別的分頁、五分鐘沒有動作就不算。離開時記成一筆，不到一分鐘不記 */
export function useStudyClock(info) {
  const box = useRef(info); box.current = info;
  useEffect(() => {
    let last = Date.now(), touched = last, total = 0; const alive = () => { touched = Date.now(); }, names = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    const tick = () => { const now = Date.now(); if (!document.hidden && now - touched < 300000) total += Math.min(now - last, 4000); last = now; }, save = () => { tick(); if (total >= 60000 && box.current) logStudy({ ...box.current, seconds: total / 1000 }); if (total >= 60000) total = 0; };
    const t = setInterval(tick, 1000); names.forEach((n) => addEventListener(n, alive, { passive: true, capture: true })); addEventListener('pagehide', save);
    return () => { clearInterval(t); names.forEach((n) => removeEventListener(n, alive, { capture: true })); removeEventListener('pagehide', save); save(); };
  }, []);
}

/** 生字交給詞庫；詞庫沒開就改做成卡片。回傳要給使用者看的一句話 */
export async function saveWords(list, lang) {
  if (tools.has('add_word') && isOn('lexicon')) { const r = await runTool('add_word', { words: list.map((x) => Object.fromEntries(Object.entries({ word: x.w, meaning: x.m, reading: x.r, pos: x.p, lang, example: x.ex, translation: x.exz }).filter(([, v]) => v))) }, { source: 'user' }); return r.message || `加了 ${list.length} 個字到詞庫`; }
  if (tools.has('create_cards') && isOn('cards')) { await runTool('create_cards', { deck: `單字 › ${LANGS[lang]?.name || '其他'}`, cards: list.map((x) => ({ type: 'basic', front: x.w, back: [x.r, x.m].filter(Boolean).join('\n'), extra: x.ex || '' })) }, { source: 'user' }); return `做成 ${list.length} 張卡片`; }
  throw new Error('詞庫和知識卡都關著，到「設定」的模組裡打開其中一個');
}
export async function hasVoice(lang) { if (!canSpeak()) return false; return (await voices()).some((v) => v.lang.toLowerCase().startsWith(lang)); }
/** 唸出來的按鈕：再按一次就停 */
export function Say({ text, lang, id, rate = 1, label = '唸出來', size = 'm', word }) {
  const key = 'ac-' + (id || text.slice(0, 40)), on = speaking.value?.id === key; useEffect(() => () => { if (speaking.peek()?.id === key) stopSpeak(); }, [key]);
  const run = async (e) => { e.stopPropagation(); if (on) return stopSpeak(); try { if (!(await hasVoice(lang))) toast(`這台裝置沒有裝${LANGS[lang]?.name || ''}的語音，聽起來可能不對`, { tone: 'warn' }); await speak(text, { id: key, lang: LANGS[lang]?.tts || 'zh-TW', rate }); } catch (err) { toast(err.message, { tone: 'bad' }); } };
  return word ? html`<button type="button" class=${cx('ac-slow', on && 'is-on')} onClick=${run}>${on ? '停止' : word}</button>` : html`<${IconBtn} n=${on ? 'square' : 'volume-2'} size=${size} on=${on || undefined} label=${on ? '停止' : label} onClick=${run} />`;
}
/** 聽力題：照角色輪流唸，兩個人用不同高低的聲音。這台裝置沒有這個語言的聲音就改成看文字 */
export function Dialogue({ say, lang, id, open }) {
  const key = 'ac-say-' + id, on = speaking.value?.id === key, run = useRef(0), [voice, setVoice] = useState(true), [times, setTimes] = useState(0); useEffect(() => { hasVoice(lang).then(setVoice); return () => { run.current++; if (speaking.peek()?.id === key) stopSpeak(); }; }, [key]);
  const who = [...new Set(say.map((l) => l[0]))], play = async (rate) => { const me = ++run.current; setTimes((n) => n + 1); try { for (const [w, line] of say) { if (me !== run.current) return; await speak(line, { id: key, lang: LANGS[lang].tts, rate, pitch: who.indexOf(w) % 2 ? 0.8 : 1.15 }); } } catch (e) { toast(e.message, { tone: 'bad' }); } }, stop = () => { run.current++; stopSpeak(); };
  return html`<div class="ac-say">${voice && html`<div><${IconBtn} n=${on ? 'square' : 'play'} kind="soft" label=${on ? '停止' : '播放'} onClick=${() => (on ? stop() : play(1))} /><span>${on ? '播放中' : times ? '再聽一次' : '按一下開始聽'}</span><button type="button" class="ac-slow" onClick=${() => { stop(); play(0.75); }}>慢一點</button></div>`}
    ${(open || !voice) && html`${!voice && html`<small>這台裝置沒有${LANGS[lang].name}語音，先用看的。</small>`}<dl>${say.map(([w, line], i) => html`<div key=${i}><dt>${w}</dt><dd lang=${lang}>${line}</dd></div>`)}</dl>`}</div>`;
}
