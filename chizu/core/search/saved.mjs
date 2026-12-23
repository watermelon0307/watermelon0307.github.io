// 最近找過、存起來的搜尋。只放在這台裝置的設定裡；設定裡可以關掉、清掉。
import { settings } from '../settings.mjs';
import { shortId } from '../id.mjs';

const MOST = 20;
/** 存起來的：[{ id, text, off:[拿掉的條件], kind }]，每次點都重新找，結果會跟著內容變 */
export const savedSearches = () => settings.get('find.saved', []);
export const isSaved = (text) => savedSearches().find((s) => s.text === text.trim());
export function saveSearch({ text, off = [], kind = '' }) { const s = { id: shortId(), text: text.trim(), off, kind }; settings.set('find.saved', (l = []) => [s, ...l.filter((x) => x.text !== s.text)].slice(0, 30)); return s; }
export const dropSearch = (id) => settings.set('find.saved', (l = []) => l.filter((x) => x.id !== id));

export const recentQueries = () => (settings.get('find.history', true) ? settings.get('find.queries', []) : []);
export function rememberQuery(text) { const t = text.trim(); if ([...t].length < 2 || t.startsWith('>') || !settings.peek('find.history', true)) return; settings.set('find.queries', (l = []) => [t, ...l.filter((x) => x !== t && !(t.startsWith(x) && t.length - x.length < 3))].slice(0, MOST)); }
export const forgetQueries = (one) => settings.set('find.queries', (l = []) => (one ? l.filter((x) => x !== one) : []));
