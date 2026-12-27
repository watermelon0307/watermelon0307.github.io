// 按下「開始專注」：計時、環境音、要不要進沉浸畫面，一次處理。一定要在使用者按下的當下呼叫，瀏覽器才准出聲。
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { SCENES } from '../../pixel/scenes.mjs';
import {studyKey,studyInfo} from './study-room.mjs';
import { start, startSteps, next, rest, prefs, setPrefs, nameOf } from './clock.mjs';
import { playSound, playing, auto, setMix, mix } from './sound.mjs';
import { modeOf } from './acts.mjs';

/** 沉浸畫面開著嗎：false、true（看得到時間）、'deep'（不顯示時間） */
export const room = signal(false);
export const chime = () => { if (prefs().sound && !playing.peek()) { playSound(); auto.on = true; } };
export function begin(o = {}) { chime(); if (o.steps) startSteps(o.steps, o); else start(o); if (o.deep) room.value = 'deep'; }
export const again = () => { chime(); next(); };
export const breathe = (m) => rest(m);

/** 換場景；開著「跟著場景換音景」就一起換 */
export function setScene(id) { settings.set('focus.scene', id); const s=id===studyKey?studyInfo:SCENES[id]; if (s?.mix && settings.peek('focus.follow', true)) setMix(s.mix); }

// ── 自訂預設：一組場景＋計時＋音景 ──
export const presets = () => store.all('focusset').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const keepPreset = (title, o) => store.create('focusset', { title, scene: settings.peek('focus.scene', 'isle'), mix: { ...mix() }, ...o }, { label: `存成預設「${title}」` });
export function runPreset(p, { sound = true } = {}) {
  if (!p) return; settings.set('focus.scene', p.scene || 'isle'); if (p.mix) setMix(p.mix); if (sound && p.play && !playing.peek()) { playSound(); auto.on = true; }
  const t = p.taskId && store.peek(p.taskId), open = t && !t.deletedAt; begin({ ...(p.steps ? { steps: p.steps, restMin: p.restMin } : { minutes: p.minutes, restMin: p.restMin }), ...modeOf(p.mode).set, ...(!p.steps && p.minutes != null && { minutes: p.minutes }), mode: p.mode, act: p.act, auto: p.auto, of: p.of, taskId: open ? p.taskId : null, title: open ? '' : p.what || '' });
}
export const linkOf = (p) => `${location.origin}${location.pathname}#/focus?preset=${p.id}`;
export { setPrefs, nameOf, titleOf };
