import { words } from './tag-words.mjs';

// The local preference is scoped to interests. Never change the account’s
// language when a user only wants to search in another language.
export const languages = [
  ['zh-Hant', '繁體中文'],
  ['zh-Hans', '简体中文'],
  ['ja', '日本語'],
  ['en', 'English'],
];
const preference = 'warmth.angel.interest-language';
function readLanguage() {
  try {
    return (
      localStorage.getItem(preference) || window.WarmthI18n?.lang?.() || localStorage.getItem('warmth.lang')
    );
  } catch {
    return '';
  }
}
function choose(code) {
  if (/^zh-(Hans|cn|sg)/i.test(code)) return 1;
  if (/^ja\b/i.test(code)) return 2;
  if (/^en\b/i.test(code)) return 3;
  return 0;
}
let column = choose(readLanguage());
export function language() {
  return languages[column][0];
}
export function setLanguage(code) {
  if (!languages.some(([k]) => k === code)) return;
  column = choose(code);
  try {
    localStorage.setItem(preference, code);
  } catch {
    // Preferences still work in this window when storage is unavailable.
  }
}
// The Traditional Chinese labels are the keys themselves. Parse the full
// table only when another locale or the multilingual search index needs it.
let dictionary;
function rowFor(key) {
  if (!dictionary) {
    dictionary = new Map();
    for (const line of words.split('\n')) {
      const row = line.split('|');
      dictionary.set(row[0], row);
    }
  }
  return dictionary.get(key);
}
export const names = (key) => rowFor(key) || [key];
export function tr(key, n) {
  const label = column ? rowFor(key)?.[column] || key : key;
  return n === undefined ? label : label.replace('{n}', () => String(n));
}
