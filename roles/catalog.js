'use strict';
const $ = id => document.getElementById(id);
const query = $('query'), work = $('work'), reader = $('reader');
const norm = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const github = 'https://github.com/watermelon0307/watermelon0307.github.io/blob/main/docs/';
const books = new Map(), groups = new Map();
let cards = [], shown = 20, active = '', fromList = false;

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function avatar(c) {
  if (!c.avatar) return el('small', '待補頭像');
  const img = el('img');
  img.alt = '';
  img.loading = 'lazy';
  img.style.objectPosition = c.focus + '% 40%';
  img.onerror = () => img.replaceWith(el('small', '圖片暫時無法顯示'));
  img.src = c.avatar;
  return img;
}
function tags(items) {
  const box = el('div', '', 'tags');
  for (const t of items) box.append(el('span', '#' + t));
  return box;
}
function card(c) {
  const link = el('a', '', 'card');
  link.href = '#' + c.id;
  link.setAttribute('aria-label', '閱讀《' + c.title + '》' + c.name);
  link.addEventListener('click', e => {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) fromList = true;
  });
  const cover = el('div', '', 'cover'), caption = el('div', '', 'caption');
  caption.append(el('small', c.title), el('h2', c.name));
  cover.append(avatar(c), caption);
  link.append(cover, tags(c.tags.slice(0, 2)));
  return link;
}
function series(group) {
  const cover = group.find(c => c.avatar) || group[0];
  const link = el('a', '', 'card series');
  link.href = '?work=' + encodeURIComponent(cover.book);
  link.setAttribute('aria-label', '瀏覽《' + cover.title + '》' + group.length + ' 位角色');
  const pic = el('div', '', 'cover');
  pic.append(avatar(cover));
  const info = el('div', '', 'series-title');
  info.append(el('h2', cover.title), el('small', group.length + ' 位角色'));
  link.append(pic, info);
  return link;
}
function syncWork() {
  const path = new URL(location.href);
  const group = groups.get(work.value);
  if (group) path.searchParams.set('work', group[0].book);
  else path.searchParams.delete('work');
  path.searchParams.delete('q');
  history.replaceState(history.state, '', path);
  display();
}
function display(append = false) {
  const term = norm(query.value.trim());
  const directory = !term && !work.value;
  const list = directory ? Array.from(groups.values()) : cards.filter(c => (!work.value || work.value === c.title) &&
    (!term || [c.name, c.title, ...c.aliases, ...c.tags].some(s => norm(s).includes(term))));
  if (term) {
    const weight = c => norm(c.name) === term ? 0 : c.aliases.some(a => norm(a) === term) ? 1 : 2;
    list.sort((a, b) => weight(a) - weight(b));
  }
  $('count').textContent = directory ? '依作品瀏覽 · ' + groups.size + ' 部作品' :
    list.length ? (work.value ? work.value + ' · ' : '') + list.length + ' 位角色' : '沒有符合的角色，試試其他名字或作品。';
  $('reset').hidden = !query.value && !work.value;
  $('reset').textContent = work.value ? '‹ 全部作品' : '清除搜尋';
  // 目錄與單一作品列出全部項目。跨作品搜尋的結果才需要分頁。
  if (!append) { $('list').replaceChildren(); shown = directory || work.value ? list.length : 20; }
  const start = $('list').childElementCount;
  $('list').append(...list.slice(start, shown).map(directory ? series : card));
  $('more').hidden = list.length <= shown;
  if (append) $('list').children[start]?.focus();
}

function story(section) {
  const out = document.createDocumentFragment();
  for (const line of section.split('\n').slice(1)) {
    if (!line.trim() || line.startsWith('![') || line === '---') continue;
    const node = el(line.startsWith('### ') ? 'h3' : line.startsWith('> ') ? 'blockquote' : 'p');
    const parts = line.replace(/^(?:「[^」]+」 )+· /, '').replace(/^(### |>[ ]?|- )/, '').split('**');
    parts.forEach((part, i) => node.append(i % 2 ? el('strong', part) : part));
    out.append(node);
  }
  return out;
}
async function load(url) {
  const response = await fetch(url, { credentials: 'omit', cache: 'no-cache' });
  if (!response.ok) throw Error(response.status);
  return response.text();
}
async function route() {
  const c = cards.find(r => '#' + r.id === location.hash);
  if (!c) {
    active = '';
    fromList = false;
    if (reader.open) reader.close();
    if (location.hash) $('count').textContent = '找不到這張角色卡，可在下方搜尋。';
    document.title = '角色圖鑑｜餘溫 WARMTH';
    return;
  }
  active = c.id;
  document.title = c.name + '・' + c.title + '｜餘溫角色圖鑑';
  const details = el('div'), name = el('h2', c.name);
  name.id = 'name';
  const sameWork = el('a', '查看同作 ' + groups.get(c.title).length + ' 位角色 ›', 'same-work');
  sameWork.href = '?work=' + encodeURIComponent(c.book);
  details.append(el('small', c.title + (c.brief ? ' · 二創簡介' : ' · 二創')), name, tags(c.tags), sameWork);
  $('bio').replaceChildren(avatar(c), details);
  const file = 'characters-' + c.book + '.md';
  $('source').textContent = c.brief ? '簡介原文 ↗' : '設定集原文 ↗';
  $('source').href = github + file + '#' + encodeURIComponent(c.name);
  $('story').textContent = '正在載入故事…';
  if (!reader.open) reader.showModal();
  reader.scrollTop = 0;
  try {
    if (!books.has(file)) books.set(file, await load('../docs/' + file));
    if (active !== c.id) return;
    const section = books.get(file).split(/^## /m).slice(1).find(s => s.split('\n')[0].trim() === c.name);
    if (!section) throw Error('missing profile');
    $('story').replaceChildren(story(section));
  } catch {
    if (active === c.id) $('story').textContent = '暫時讀不到故事。請點右上角的連結閱讀原文。';
  }
}
function closeReader() {
  if (fromList) history.back();
  else {
    history.replaceState(null, '', location.pathname + location.search);
    route();
  }
}
async function init() {
  cards = JSON.parse(await load('catalog.json'));
  for (const c of cards) {
    if (!groups.has(c.title)) groups.set(c.title, []);
    groups.get(c.title).push(c);
  }
  $('total').textContent = groups.size + ' 部作品　' + cards.length + ' 位角色';
  for (const title of groups.keys()) work.add(new Option(title, title));
  const params = new URLSearchParams(location.search);
  work.value = cards.find(c => c.book === params.get('work'))?.title || '';
  query.value = params.get('q') || '';
  query.oninput = () => display();
  work.onchange = syncWork;
  $('reset').onclick = () => { work.value = query.value = ''; syncWork(); query.focus(); };
  $('more').onclick = () => { shown += 20; display(true); };
  $('back').onclick = closeReader;
  reader.oncancel = e => { e.preventDefault(); closeReader(); };
  window.addEventListener('hashchange', route);
  display();
  route();
}
init().catch(() => {
  const link = el('a', '圖鑑暫時無法載入，點此開啟文字版設定集 ↗');
  link.href = github + 'character-progress.md';
  $('count').replaceChildren(link);
});
