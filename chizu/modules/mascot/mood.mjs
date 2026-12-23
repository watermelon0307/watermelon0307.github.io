// 使用者現在在做什麼 → 芝芝該擺什麼姿勢。提醒、對話、流程直接看各自的 signal；專注和播放由那兩個功能用 mascot/doing.mjs 說一聲，沒說也會自己看有沒有聲音在播。
import { useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { alerts } from '../../core/remind.mjs';
import { isOn as moduleOn } from '../../core/registry.mjs';
import { doing, moment, cheer } from '../../mascot/doing.mjs';
import { pickState } from './brain.mjs';
import { whenNow } from './pet.mjs';

const RUN = new Set(['running', 'retrying']), WAIT = new Set(['waiting', 'approval', 'paused']), cut = (s, n = 12) => ([...String(s || '')].length > n ? [...s].slice(0, n).join('') + '…' : s || '');
// 只有真的從「還沒好」變成「完成」才算；復原、從別的分頁同步來的都不算
export const finished = (e) => (e.type !== 'change' || e.source === 'undo' ? null : e.changes.find((c) => c.after?.kind === 'task' && c.after.status === 'done' && c.before && c.before.status !== 'done' && !c.after.sample)?.after || null);
const loud = () => navigator.mediaSession?.playbackState === 'playing' || [...document.querySelectorAll('audio,video')].some((m) => !m.paused && !m.ended && !m.muted && m.readyState > 2);

function useSound(on) {
  const [v, set] = useState(false); useEffect(() => { if (!on) return; const look = () => { if (!document.hidden) set(loud()); }, t = setInterval(look, 2500); look(); return () => { clearInterval(t); set(false); }; }, [on]);
  return v;
}
// 流程在跑、在等，還是剛跑完（剛跑完只反應一次）
function useFlow(on) {
  const [mod, set] = useState(null), [seen] = useState(() => new Map()); useEffect(() => { if (!on || !moduleOn('flow')) return; let live = true; const t = setTimeout(() => import('../../flow/engine/launch.mjs').then((m) => live && set(() => m), () => {}), 1500); return () => { live = false; clearTimeout(t); }; }, [on]);
  const runs = mod ? [...mod.live.value.values()].map((s) => s.value) : [], key = runs.map((r) => r.id + r.status).join();
  useEffect(() => { for (const r of runs) { const was = seen.get(r.id); seen.set(r.id, r.status); if (!RUN.has(was) && !WAIT.has(was)) continue; if (r.status === 'done') cheer('done', { from: 'flow', say: `「${cut(r.name)}」跑完了` }); else if (r.status === 'failed') cheer('fail', { from: 'flow', say: `「${cut(r.name)}」停住了`, ms: 6000 }); } }, [key]);
  return runs.some((r) => RUN.has(r.status)) ? 'run' : runs.some((r) => WAIT.has(r.status)) ? 'wait' : null;
}
function useThinking(on) {
  const [mod, set] = useState(null); useEffect(() => { if (!on) return; let live = true; const t = setTimeout(() => import('../chat/session.mjs').then((m) => live && set(() => m), () => {}), 1200); return () => { live = false; clearTimeout(t); }; }, [on]);
  return !!mod?.current.value?.busy.value;
}
export function useMood() {
  const when = whenNow(), sound = useSound(when.music), flow = useFlow(when.flow), thinking = useThinking(when.think), d = doing.value, m = moment.value, a = alerts.value[0];
  useEffect(() => store.on((e) => { const t = finished(e); if (t) cheer('happy', { from: 'done', say: `完成「${cut(t.title)}」` }); }), []);
  const s = pickState({ moment: m, alert: !!a, thinking: thinking || d.think, flow: d.flow === 'wait' ? 'wait' : d.flow ? 'run' : flow, focus: d.focus, music: d.music || sound, when });
  return { ...s, at: m?.at || 0, burst: s.why === 'moment' && m.state === 'happy' && m.from === 'done', say: s.why === 'moment' ? m.say : s.why === 'remind' ? cut(a.title, 18) : '' };
}
