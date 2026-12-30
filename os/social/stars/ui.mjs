import { el, div, span, small, button, icon, primary, input } from '../ui.mjs';
import { faceArt } from './portrait.mjs';
import { cottage } from './cottage.mjs';
import { tint, rooms as layouts } from './outfit.mjs';
import { symbols, coverIds, category, titleOf, planets } from './catalog.mjs';
export const note = (text) => el('p', 'st-note', text);
export const tag = (text, extra = '') => span('st-tag ' + extra, text);
export const title = (text, sub) => div('st-caption', el('h2', '', text), sub && small(sub));
export const bar = (...items) => div('st-bar', ...items);
export const card = (...items) => div('st-box', ...items);
export const grid = (...items) => div('st-grid', ...items);
export const soft = (name, fn, glyph) => button('soft', name, fn, glyph && icon(glyph, 17), name);
export const quiet = (name, fn, glyph) => button('quiet', name, fn, glyph && icon(glyph, 16), name);
export const back = (name, fn) => button('st-back', name, fn, icon('chevron-left', 18), name);
export const selected = (label, on, fn, display = label) => {
  const b = button('st-option' + (on ? ' active' : ''), label, fn, display);
  b.setAttribute('aria-pressed', String(!!on));
  return b;
};
export function check(label, on, fn) {
  const t = el('input', 'st-check');
  t.type = 'checkbox';
  t.checked = !!on;
  t.setAttribute('aria-label', label);
  t.onchange = () => fn(t.checked, t);
  return el('label', 'st-toggle', span('grow', label), t);
}
export function drop(label, values, value, fn) {
  const s = el(
    'select',
    'field',
    values.map((v) => {
      const [id, text] = Array.isArray(v) ? v : [v, v];
      const o = el('option', '', text);
      o.value = String(id);
      return o;
    }),
  );
  s.value = String(value);
  s.setAttribute('aria-label', label);
  s.onchange = () => fn(s.value);
  return s;
}
export function area(label, len, value = '') {
  const t = el('textarea', 'field st-area');
  t.maxLength = len;
  t.placeholder = label;
  t.setAttribute('aria-label', label);
  t.value = value;
  return t;
}
export const field = (label, control) => el('label', 'st-field', small(label), control);
export const fmtDate = (s) => {
  if (!s) return '';
  const date = new Date(s);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat('zh-TW', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date);
};
export const opt = (arr) => arr.map((v, i) => [i, v]);
export const stamp = (glyph, text) => span('st-stamp', icon(glyph, 15), text);
export function portrait(symbol = 0, cover = 0) {
  const art = faceArt(symbol);
  return span(
    'st-portrait ' + coverIds[tint(cover)] + (art ? ' st-illustrated' : ''),
    art || icon(symbols[symbol] || 'moon', 32),
  );
}
export function profileClass(cover) {
  return 'st-profile-look ' + coverIds[tint(cover)] + (layouts.read(cover) ? ' st-decorated' : '');
}
export function profilePicture(p) {
  return [cottage(p.cover), portrait(p.symbol, p.cover)].filter(Boolean);
}
// Artwork is bundled locally. An independent club inherits its parent’s scene.
const featured = ['music', 'daily', 'gaming', 'calm'];
const illustrated = [
  'acg',
  'film',
  'art',
  'books',
  'tech',
  'language',
  'study',
  'style',
  'food',
  'nature',
  'travel',
  'sport',
  'craft',
  'fantasy',
  'together',
  'career',
];
const extra = ['photo', 'aesthetic', 'garden', 'keepsake'];
export function landscape(p) {
  const id = p.parent || p.id;
  const hot = featured.includes(id);
  const more = extra.includes(id);
  const size = hot || more ? 2 : 4;
  const index = (hot ? featured : more ? extra : illustrated).indexOf(id);
  if (index < 0) return orb(p);
  const cover = span('st-scene' + (hot ? ' featured' : more ? ' annex' : ''));
  cover.setAttribute('aria-hidden', 'true');
  cover.dataset.planet = id;
  cover.style.setProperty('--col', ((index % size) * 100) / (size - 1) + '%');
  cover.style.setProperty('--row', (Math.floor(index / size) * 100) / (size - 1) + '%');
  cover.style.setProperty('--hue', p.hue);
  return cover;
}
export function orb(p, scale = '') {
  const art = span(
    'st-orb ' + scale,
    span('st-core', span('st-band'), span('st-band two'), span('st-spot')),
    span('st-ring'),
    span('st-satellite'),
    span('st-moon'),
  );
  art.style.setProperty('--hue', String(p.hue));
  art.setAttribute('aria-hidden', 'true');
  art.dataset.planet = p.parent || p.id;
  return art;
}
export const worldOf = (ctx, id) => {
  if (category.has(id)) return category.get(id);
  const club = ctx.api.home.clubs.find((c) => c.id === id);
  return club ? { ...category.get(club.parent), ...club } : planets[0];
};
export const tick = (t, on) => {
  t.classList.toggle('active', on);
  t.setAttribute('aria-pressed', String(on));
};
export const simpleTags = (list) =>
  div(
    'st-chips',
    list.map((id) => tag(titleOf(id))),
  );
export const nameOf = (ctx) => ctx.api.profile.alias || '匿名旅人';
export const nextTime = () => {
  const now = new Date(Date.now() + 3600000);
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const empty = (heading, body, cta) =>
  div('st-empty', icon('orbit', 28), el('b', '', heading), note(body), cta);
export function audience(ctx) {
  if (ctx.preview) return '本機示範';
  return ctx.api.home.scope === 'age' ? '適齡星友' : '雙向好友';
}
export function secured(ctx, mode = '星球交流') {
  const { api, preview, login } = ctx;
  if (!preview && api.home.eligible && !(ctx.L.protectedMode() && !api.home.protected)) return null;
  return div(
    'st-secure',
    stamp('shield-check', preview ? '登入後使用' + mode : '暫時無法使用' + mode),
    note(
      preview
        ? '你正在使用本機示範。登入後即可和雙向好友文字交流，語音另需年齡確認和通話權限。'
        : '請確認帳號權限和裝置保護設定，或稍後再試。',
    ),
    preview
      ? primary('登入餘溫', login, 'log-out')
      : soft('安全與隱私', () => ctx.open('safety'), 'shield-check'),
  );
}
export function askAuth(ctx, mode) {
  const gate = secured(ctx, mode);
  if (gate) {
    ctx.sheet(mode, [gate]);
    return false;
  }
  return true;
}
export const dailyQuestions = [
  '最近有哪一刻，你想讓時間停一下？',
  '如果能搭一班去任何地方的夜車，你會選哪一站？',
  '今晚想在自己的小屋添一件什麼東西？',
  '你會用哪三種顏色描述今天？',
  '最近想花一個午後學會什麼？',
  '哪個小小的習慣讓生活更舒服？',
  '如果能寄一張明信片給明天，你會寫什麼？',
  '你想邀請朋友參加一場什麼樣的活動？',
  '以前喜歡的作品，現在看有什麼不同？',
  '什麼聲音會讓你想起夏天？',
  '最近存下的第一個有趣念頭是什麼？',
  '你想跟什麼樣的虛擬角色一起旅行？',
];
export const question = () =>
  dailyQuestions[Math.floor((Date.now() + 8 * 3600000) / 86400000) % dailyQuestions.length];
// scene.css 疊在 universe.css 上面，兩份都到齊才開始畫，避免畫面閃一下。
export async function readyStyles() {
  await Promise.all(['universe', 'scene'].map(loadStyle));
}
function loadStyle(name) {
  const href = new URL('./' + name + '.css', import.meta.url).href;
  let sheet = document.querySelector('link[href="' + href + '"]');
  if (sheet?.sheet) return;
  if (!sheet) {
    sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = href;
  }
  return new Promise((ok, fail) => {
    sheet.addEventListener('load', () => ok(), { once: true });
    sheet.addEventListener(
      'error',
      () => {
        sheet.remove();
        fail(new Error('無法載入星球樣式，請檢查網路後再試。'));
      },
      { once: true },
    );
    if (!sheet.isConnected) document.head.append(sheet);
  });
}
// 信件的手寫字。芫荽只有繁體字形，切到簡體時整封改用小賴，免得一封信混兩種字。
export function handwriting(node, W) {
  const simplified = !!window.YWHans?.on;
  node.dataset.hand = simplified ? 'hans' : 'hant';
  if (!simplified) {
    W.useTypeface?.('hand');
    return;
  }
  const href = new URL('../../fonts/hand/hand.css', import.meta.url).href;
  if (document.querySelector('link[href="' + href + '"]')) return;
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = href;
  sheet.onerror = () => sheet.remove();
  document.head.append(sheet);
}
export const lineInput = (label, value = '', max = 24) => input(label, value, max);

export function segments(items, initial, change) {
  const group = div('st-segments');
  group.style.setProperty('--tabs', items.length);
  let value = initial;
  const select = (key) => {
    const index = items.findIndex(([k]) => k === key);
    if (index < 0) return;
    group.style.setProperty('--current', index);
    [...group.children].forEach((b, i) => tick(b, i === index));
    if (key !== value) {
      value = key;
      change(key);
    }
  };
  group.append(
    ...items.map(([key, label, aria]) => button('st-segment', aria || label, () => select(key), label)),
  );
  select(initial);
  return group;
}
