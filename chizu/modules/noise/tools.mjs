// 芝芝用說的操作白噪音。
import { playNoise, stopNoise, noise, mine } from './player.mjs';
import { findMix, SOUNDS } from './sounds.mjs';
import { tools } from '../../core/registry.mjs';

export async function play({ sound, mix, minutes, volume }) {
  let what = sound; if (mix?.length) { what = {}; for (const m of mix) { const f = findMix(m.sound); if (!f) throw new Error(`沒有「${m.sound}」這種聲音。有的是：${SOUNDS.map((s) => s.name).join('、')}。`); for (const k of Object.keys(f.mix)) what[k] = m.volume ?? 0.5; } }
  const n = await playNoise(what, { minutes, volume }); return { message: n.blocked ? `「${n.name}」準備好了，瀏覽器要你先點一下畫面才會出聲。` : `正在播「${n.name}」${minutes ? `，${minutes} 分鐘後慢慢停掉` : ''}。`, data: { name: n.name, mix: n.mix, minutes: minutes || null }, open: '#/noise', undo: () => stopNoise() };
}
export function stop() { const was = noise.peek(); if (!was.on) return { message: '現在沒有在播白噪音。' }; stopNoise(); return { message: `「${was.name}」關掉了。`, undo: () => playNoise(was.mix) }; }

const MIN = (t) => { const m = /(\d+|半)\s*(?:個)?\s*(分鐘|分|小時|鐘頭)/.exec(t); if (!m) return undefined; const n = m[1] === '半' ? 0.5 : +m[1]; return Math.round(/分/.test(m[2]) ? n : n * 60) || undefined; };
// 「放雨聲」「來點咖啡店的聲音，三十分鐘後停」。只說「下雨」不算，要有播放的意思，或本來就是在講聲音
export function matchPlay(text) {
  const ask = /(播放?|放(?!假|棄|到|在|進|入|鬆|心|學|寒|暑)|來點|來一點|來首|想聽|打開|開啟|開)/.test(text), about = /(白噪音|環境音|背景音|噪音|雨聲|海浪聲|的聲音)/.test(text); if (/停|關掉|關閉|不要/.test(text) && !/(後|之後)(停|關)/.test(text)) return null;
  if (!about && /(?:窗戶|窗簾|開窗|門|電扇|風扇|冷氣|暖氣|燈|電視|除濕機)/.test(text)) return null;          // 「打開窗戶通風」是真的要去開窗
  const f = findMix(text.replace(/白噪音(?!機)/, (s) => (/(播|放|開)\s*白噪音/.test(text) && text.replace(/[播放開啟打來點\s請幫我一下]/g, '').length <= 3 ? '' : s)), mine()); if (!about && !(ask && f && text.length <= 16)) return null; if (!ask && !/^.{0,4}(白噪音|雨聲|海浪聲)/.test(text)) return null;
  return { args: { ...(f && { sound: f.name }), ...(MIN(text) && { minutes: MIN(text) }) }, score: about ? 0.86 : 0.66 };
}
export const matchStop = (text) => (/(停|關|不要|安靜)/.test(text) && /(白噪音|環境音|背景音|雨聲|海浪|聲音)/.test(text) && !/(後|之後)(停|關)/.test(text) && !/提醒|通知|提示/.test(text) && tools.has('stop_noise') ? { args: {}, score: noise.peek().on ? 0.9 : 0.75 } : null);
