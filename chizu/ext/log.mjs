// 外掛做過什麼：每一次用到芝芝的能力都記一筆，連在一起的同一件事併成一筆。只存在這台裝置。
import { signal } from '../core/lib.mjs';
import { db } from '../core/db.mjs';
import { nowISO } from '../core/time.mjs';
import { shortId } from '../core/id.mjs';

const KEEP = 600, NEAR = 10 * 60000;
export const extLog = signal([]); let loading = null, timer = 0;
export const loadLog = () => (loading ||= db.kvGet('ext-log').then((l) => { if (Array.isArray(l)) extLog.value = [...extLog.peek(), ...l].slice(0, KEEP); }, () => {}));
const save = () => { clearTimeout(timer); timer = setTimeout(() => db.kvSet('ext-log', extLog.peek()).catch(() => {}), 1200); };
/** note({ ext, name, op, what, ok, error }) */
export function note(e) {
  loadLog(); const now = nowISO(), list = extLog.peek(), i = list.findIndex((x) => x.ext === e.ext && x.op === e.op && x.ok === e.ok && x.what === e.what && Date.now() - new Date(x.at).getTime() < NEAR);
  if (i >= 0) { const hit = { ...list[i], n: list[i].n + 1, at: now }; extLog.value = [hit, ...list.slice(0, i), ...list.slice(i + 1)]; } else extLog.value = [{ id: shortId(8), n: 1, at: now, ...e }, ...list].slice(0, KEEP); save();
}
export const logOf = (extId) => extLog.value.filter((e) => e.ext === extId);
export function clearLog(extId) { extLog.value = extId ? extLog.peek().filter((e) => e.ext !== extId) : []; save(); }
