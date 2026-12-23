// 夜間勿擾：這台的設定（YWPreferences）抄一份到帳號，餘溫關著時的推播才會跟著安靜。外殼開機時（news.mjs）與通知頁各叫一次。
import { prefs } from './net.mjs';
const here = () => { try { return window.YWPreferences || window.top.YWPreferences; } catch { return null; } };
export const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei'; } catch { return 'Asia/Taipei'; } };
export const local = () => here()?.notifications?.() || { notify: true, preview: 'full', dnd: false, fromTxt: '23:00', toTxt: '08:00' };
export const saveLocal = (patch) => !here() || here().save(patch);
export async function mirror() {
  const n = (await prefs.get('notify')) || {}, l = local(), want = { quiet: !!l.dnd, from: l.fromTxt, to: l.toTxt, tz: zone() };
  if (Object.entries(want).some(([k, v]) => n[k] !== v)) prefs.set('notify', { ...n, ...want });
}
