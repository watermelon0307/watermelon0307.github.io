'use strict';
const $ = id => document.getElementById(id);
const query = $('query'), work = $('work'), reader = $('reader');
const normalize = s => s.normalize('NFKC').toLowerCase().trim();
const norm = s => normalize(s).replace(/\s+/g, '');
const github = 'https://github.com/watermelon0307/watermelon0307.github.io/blob/main/docs/';
const books = new Map(), groups = new Map();
const relations = $('relations'), trail = [];
const guardKey = 'warmth.roles.hideSpoilers';
const reading = $('reading'), readKey = 'warmth.roles.reading';
let storyOnly = false;
let guarded = false;
let cards = [], shown = 20, active = '', fromList = false;
let edition = '';
let media = '';
const matchesMedia = c => !media || (c.virtual ? 'virtual' : c.edition ? 'game' : 'anime') === media;

function chooseMedia(type, title) {
  media = ['virtual','game','anime'].includes(type) ? type : '';
  $('search-hint').textContent = media === 'virtual' ? '可搜尋歌手姓名、聲庫或別名。' :
    media === 'anime' ? '用空格組合條件，例如「冰菓 折木」。' :
    media === 'game' ? '可搜尋「皇家版 雨宮蓮」或「SDR2 七海」。' : '用空格組合條件，例如「P5R 雨宮蓮」。';
  for (const button of $('media').children) {
    button.setAttribute('aria-pressed', String(button.dataset.type === media));
  }
  work.replaceChildren(new Option(media ? '此類全部作品' : '全部作品',''));
  for (const [name, group] of groups) {
    if (group.some(matchesMedia)) work.add(new Option(name, name));
  }
  // 從遊戲切到動漫時，不能保留上一部遊戲的作品和版別限制。
  work.value = title;
  if (work.selectedIndex < 0) work.selectedIndex = 0;
}
function workHref(c) {
  const params = new URLSearchParams({ work:c.book });
  if (media && matchesMedia(c)) params.set('type', media);
  if (new URLSearchParams(location.search).get('read') === 'story') params.set('read','story');
  return '?' + params;
}
function setWorkLinks(c) {
  const sameWork = $('bio').querySelector('.same-work');
  const href = workHref(c);
  sameWork.href = href;
  const version = c.edition ? '&edition=' + encodeURIComponent(c.edition) : '';
  const sameEdition = $('bio').querySelector('.same-edition');
  if (sameEdition) sameEdition.href = href + version;
  const world = $('bio').querySelector('.edition-link');
  if (world) world.href = sameWork.href + version + '&world=1';
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function avatar(c) {
  if (!c.avatar && c.stillRef) {
    const mark = el('span',c.name[0],'initial');
    mark.setAttribute('aria-hidden','true');
    return mark;
  }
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
  const age = guarded ? '' : '年齡　' + (c.ageText || '本篇歲數待核對');
  link.setAttribute('aria-label', '閱讀《' + c.title + '》' + c.name + (age ? '，' + age : ''));
  link.addEventListener('click', e => {
    if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) fromList = true;
  });
  const cover = el('div', '', 'cover'), caption = el('div', '', 'caption');
  caption.append(el('small', c.edition ? c.title + ' · ' + c.edition : c.title), el('h2', c.name));
  cover.append(avatar(c), caption);
  link.append(cover);
  if (!guarded) link.append(el('div',age,'card-age'), tags(c.tags.slice(0, 2)));
  return link;
}
function series(group) {
  const cover = group.find(c => c.avatar) || group[0];
  const link = el('a', '', 'card series');
  link.href = workHref(cover);
  link.setAttribute('aria-label', '瀏覽《' + cover.title + '》' + group.length + ' 位角色');
  const pic = el('div', '', 'cover');
  pic.append(avatar(cover));
  const info = el('div', '', 'series-title');
  info.append(el('h2', cover.title), el('small', group.length + ' 位角色'));
  link.append(pic, info);
  return link;
}
function setupEditions(requested) {
  const codes = [...new Set((groups.get(work.value) || []).map(c => c.edition).filter(Boolean))];
  const bar = $('editions');
  bar.hidden = !codes.length;
  edition = codes.length === 1 ? codes[0] : codes.includes(requested) ? requested : '';
  bar.replaceChildren();
  if (bar.hidden) return;
  for (const code of codes.length === 1 ? codes : ['', ...codes]) {
    const button = el('button', code || '全部');
    button.setAttribute('aria-pressed', String(edition === code));
    button.onclick = () => {
      edition = code;
      for (const other of bar.children) other.setAttribute('aria-pressed', String(other === button));
      syncWork();
    };
    bar.append(button);
  }
}
// 動漫用作品編號，遊戲需再指定版本。只在展開後取回世界觀。
let worldsRequest;
function worldTitle(code) {
  return code ? code + ' 遊戲世界觀' : '作品世界觀';
}
function showWorld(autoOpen = false) {
  const box = $('world');
  box.replaceChildren();
  const first = groups.get(work.value)?.[0];
  if (guarded || !first || (!edition && !first.animeWorld)) return;
  const book = first.book, code = edition || 'anime';
  const panel = el('details'), label = el('summary', worldTitle(edition));
  const body = el('div', '', 'world-body');
  body.setAttribute('aria-live', 'polite');
  label.append(el('small', '含劇透'));
  panel.append(label, body);
  box.append(panel);
  let started = false;
  async function readWorld() {
    started = true;
    body.textContent = '正在載入世界觀…';
    try {
      worldsRequest ||= load('worlds.json').then(JSON.parse);
      const entry = (await worldsRequest)[book][code];
      if (!panel.isConnected) return;
      const source = new URL(entry.source);
      if (source.protocol !== 'https:') throw Error('source');
      const meta = el('dl');
      const row = (key, value) => meta.append(el('dt', key), el('dd', value));
      row('故事時間', entry.period);
      row('地點', entry.place);
      row('團體', entry.group);
      const vocab = el('dl', '', 'terms');
      for (const [word, meaning] of Object.entries(entry.terms)) vocab.append(el('dt', word), el('dd', meaning));
      const ref = el('a', entry.credit + ' ↗');
      ref.href = source.href;
      ref.target = '_blank';
      ref.rel = 'noopener noreferrer';
      body.replaceChildren(el('h2', entry.name), meta, el('p', entry.event), vocab,
        el('h3', '角色在這時知道什麼'), el('p', entry.scope), ref);
    } catch {
      worldsRequest = null;
      if (!panel.isConnected) return;
      const retry = el('button', '重試');
      retry.onclick = () => { label.focus(); readWorld(); };
      body.replaceChildren('暫時無法載入世界觀，仍可瀏覽下方角色。', retry);
    }
  }
  panel.ontoggle = () => { if (panel.open && !started && panel.isConnected) readWorld(); };
  panel.open = autoOpen;
}
function syncWork() {
  const path = new URL(location.href);
  if (media) path.searchParams.set('type', media);
  else path.searchParams.delete('type');
  const group = groups.get(work.value);
  if (group) path.searchParams.set('work', group[0].book);
  else path.searchParams.delete('work');
  if (edition) path.searchParams.set('edition', edition);
  else path.searchParams.delete('edition');
  path.searchParams.delete('q');
  path.searchParams.delete('world');
  history.replaceState(history.state, '', path);
  showWorld();
  display();
}
function results(text) {
  const term = norm(text);
  const parts = [...new Set(normalize(text).split(/\s+/))];
  const found = [];
  for (const c of cards) {
    if (!matchesMedia(c) || (work.value && work.value !== c.title) || (edition && c.edition !== edition)) continue;
    if (!term) { found.push({ c, rank: 0 }); continue; }
    const name = norm(c.name), aliases = c.aliases.map(norm);
    const fields = [name, norm(c.title), norm(c.edition || ''), norm(c.editionTitle || ''), ...aliases];
    if (!guarded) fields.push(...c.tags.map(norm));
    // 保留英文全名及舊有的忽略空格查詢，也允許不同欄位分別符合每個詞。
    const has = word => fields.some(field => field.includes(word));
    const whole = has(term);
    if (!whole && !(parts.length > 1 && parts.every(has))) continue;
    const rank = name === term ? 0 : aliases.includes(term) ? 1 : whole ? 2 : 3;
    found.push({ c, rank, direct: rank < 2 || norm(c.title) === term ||
      norm(c.edition || '') === term || norm(c.editionTitle || '') === term });
  }
  // 名字或別名已命中時，保留同名人物，略過只在版本副標或標籤出現的字串。
  const hits = term && found.some(hit => hit.rank < 2) ? found.filter(hit => hit.direct) : found;
  return hits.sort((a,b) => a.rank - b.rank).map(hit => hit.c);
}
function display(append = false) {
  const directory = !query.value.trim() && !work.value;
  const list = directory ? Array.from(groups.values(), group => group.filter(matchesMedia)).filter(group => group.length) :
    results(query.value);
  const scope = edition && list[0]?.editionTitle || work.value;
  $('count').textContent = directory ? '依作品瀏覽 · ' + list.length + ' 部作品' :
    list.length ? (scope ? scope + ' · ' : '') + (edition ? edition + ' · ' : '') + list.length + ' 位角色' : '沒有符合的角色，試試其他名字或作品。';
  $('reset').hidden = !query.value && !work.value;
  $('reset').textContent = work.value ? (media ? '‹ 返回此類' : '‹ 全部作品') : '清除搜尋';
  // 目錄與單一作品列出全部項目。跨作品搜尋的結果才需要分頁。
  if (!append) { $('list').replaceChildren(); shown = directory || work.value ? list.length : 20; }
  const start = $('list').childElementCount;
  $('list').append(...list.slice(start, shown).map(directory ? series : card));
  $('more').hidden = list.length <= shown;
  if (append) $('list').children[start]?.focus();
}

// 只從正在閱讀的公開設定集取用關係。簡介與同名的其他作品都不補推測資料。
function relatedLink(person, label) {
  const link = el('a');
  link.href = '#' + person.id;
  link.addEventListener('click', e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    // 整段試讀共用一個歷史項目，返回鍵可直接回到原查詢。
    trail.push({ hash: location.hash, top: reader.scrollTop, open: relations.open, anchor: link.id });
    history.replaceState(history.state, '', link.href);
    route();
  });
  if (label) {
    const text = el('div');
    text.append(el('strong', person.name), el('small', label));
    link.append(person.avatar ? avatar(person) : el('span', person.name[0]), text);
  } else link.textContent = person.name;
  return link;
}
function story(section, current) {
  const out = document.createDocumentFragment();
  const people = new Map();
  let inRelations = false;
  let inProfile = true;
  let inBackground = false;
  for (let line of section.split('\n').slice(1)) {
    if (!line.trim() || line.startsWith('![') || line === '---') continue;
    if (line.startsWith('### ')) {
      inProfile = false;
      inRelations = line === '### 人物關係';
      inBackground = line === '### 故事背景';
    }
    // 只保留人物資料列與故事背景。新增加的章節也要經過確認才能在這個模式顯示。
    if (storyOnly && !inBackground) {
      const profileRow = inProfile && !line.startsWith('「') &&
        (line.includes(' · ') || /^\*\*(?:動畫人物資料|遊戲人物資料|歌手資料|日語配音)\*\*/.test(line));
      if (!profileRow) continue;
    }
    // 設定集單獨閱讀時保留年齡。圖鑑頂部已顯示，只去掉檔案列中完全相同的一欄。
    if (inProfile && current.ageText && line.includes(' · ')) {
      line = line.split(' · ').filter(field => field !== current.ageText).join(' · ');
    }
    const match = inRelations && line.match(/^- \*\*([^*]+)\*\*（([^）]+)）/);
    const person = match && groups.get(current.title).find(c => c.book === current.book && c.name === match[1] && c.id !== current.id);
    if (person && !people.has(person.id)) {
      const link = relatedLink(person, match[2]);
      link.id = 'person-' + person.id;
      people.set(person.id, link);
    }
    const node = el(line.startsWith('### ') ? 'h3' : line.startsWith('> ') ? 'blockquote' : 'p');
    const parts = line.replace(/^(?:「[^」]+」 )+· /, '').replace(/^(### |>[ ]?|- )/, '').split('**');
    parts.forEach((part, i) => {
      if (person && i === 1) {
        const link = relatedLink(person);
        link.id = 'mention-' + person.id;
        node.append(link);
      } else node.append(i % 2 ? el('strong', part) : part);
    });
    out.append(node);
  }
  if (people.size) {
    relations.querySelector('summary').textContent = '人物關係 · ' + people.size + ' 位';
    $('people').replaceChildren(...people.values());
    relations.hidden = false;
  }
  return out;
}
function syncReading() {
  const url = new URL(location.href);
  if (storyOnly) url.searchParams.set('read', 'story');
  else url.searchParams.delete('read');
  if (url.href !== location.href) history.replaceState(history.state, '', url);
}
function showReading(section, c) {
  reader.classList.toggle('story-only', storyOnly);
  for (const button of reading.children) {
    button.setAttribute('aria-pressed', String(storyOnly === (button.dataset.read === 'story')));
  }
  relations.hidden = true;
  $('people').replaceChildren();
  $('story').replaceChildren(story(section, c));
  reading.hidden = false;
  reading.onclick = event => {
    const choice = event.target.dataset.read;
    if (!choice || active !== c.id || reading.hidden) return;
    storyOnly = choice === 'story';
    try { localStorage.setItem(readKey, choice); } catch {}
    syncReading();
    setWorkLinks(c);
    showReading(section, c);
  };
}
async function load(url, retry = false) {
  const request = new AbortController();
  const timeout = setTimeout(() => request.abort(), 15000);
  try {
    const response = await fetch(url, {
      credentials: 'omit', cache: retry ? 'reload' : 'no-cache', signal: request.signal
    });
    if (!response.ok) throw Error(response.status);
    return await response.text();
  } finally {
    clearTimeout(timeout);
  }
}
// 同一人物可能在上一次請求完成之前被關閉又打開。只有最近一次開啟能更新畫面和快取。
let readingRequest = 0;
async function route(restore, reveal = false, retry = false) {
  const request = ++readingRequest;
  reading.hidden = true;
  reading.onclick = null;
  reader.classList.toggle('story-only', storyOnly);
  const c = cards.find(r => '#' + r.id === location.hash);
  $('story').replaceChildren();
  $('people').replaceChildren();
  relations.open = false;
  relations.hidden = true;
  if (!c) {
    active = '';
    trail.length = 0;
    fromList = false;
    if (reader.open) reader.close();
    $('bio').replaceChildren();
    if (location.hash) $('count').textContent = '找不到這張角色卡，可在下方搜尋。';
    document.title = '角色圖鑑｜餘溫 WARMTH';
    return;
  }
  active = c.id;
  const masked = guarded && !reveal;
  $('protected').hidden = !masked;
  $('story').hidden = $('source').hidden = masked;
  $('previous').hidden = !trail.length;
  document.title = c.name + '・' + c.title + '｜餘溫角色圖鑑';
  const details = el('div'), name = el('h2', c.name);
  name.id = 'name';
  const group = groups.get(c.title);
  const sameWork = el('a', '查看同作 ' + group.length + ' 位角色 ›', 'same-work');
  details.append(el('small', (c.editionTitle || c.title) + (c.edition ? ' · ' + c.edition : '') + (c.brief ? ' · 二創簡介' : ' · 二創')), name);
  if (!masked) {
    details.append(el('div', '年齡　' + (c.ageText || '本篇歲數待核對'), 'age'), tags(c.tags));
    if (c.stillRef && /^https:\/\/www\.madoka-magica\.com\/tv\/story\/SYS\/CONTENTS\/story_\d+_photo_\d+$/.test(c.stillRef.url)) {
      const ref = el('a', '官網劇照 · 第 ' + c.stillRef.episode + ' 集 ↗', 'still-ref');
      ref.href = c.stillRef.url;
      ref.target = '_blank';
      ref.rel = 'noopener noreferrer';
      details.append(ref);
    }
  }
  if (c.edition && !guarded) {
    const count = group.filter(p => p.book === c.book && p.edition === c.edition).length;
    details.append(el('a', '只看 ' + c.edition + ' ' + count + ' 位角色 ›', 'same-edition'));
  }
  details.append(sameWork);
  if ((c.edition || c.animeWorld) && !guarded) {
    const link = el('a', worldTitle(c.edition) + ' ›', 'edition-link');
    details.append(link);
  }
  $('bio').replaceChildren(avatar(c), details);
  setWorkLinks(c);
  const file = 'characters-' + c.book + '.md';
  $('source').textContent = c.brief ? '簡介原文 ↗' : '設定集原文 ↗';
  $('source').href = github + file + '#' + encodeURIComponent(c.name);
  if (!reader.open) reader.showModal();
  else $('back').focus({preventScroll:true});
  reader.scrollTop = 0;
  if (masked) return;
  $('story').textContent = '正在載入角色設定…';
  try {
    const book = books.get(file) || await load('../docs/' + file, retry);
    if (request !== readingRequest) return;
    const section = book.split(/^## /m).slice(1).find(s => s.split('\n')[0].trim() === c.name);
    // Pages 部署期間可能拿到舊版設定集，或只收到標題。保留清單，讓下一次能重抓正文。
    if (!section || !/^### 故事背景\n\s*[^#\s][\s\S]*?^### 人格與內心\n\s*[^#\s]/m.test(section)) {
      books.delete(file);
      throw Error('incomplete profile');
    }
    books.set(file, book);
    showReading(section, c);
    if (restore) {
      relations.open = restore.open;
      reader.scrollTop = restore.top;
      $(restore.anchor)?.focus({preventScroll:true});
    }
  } catch {
    if (request !== readingRequest) return;
    const button = el('button', '重新載入設定', 'retry');
    button.onclick = () => route(restore, reveal, true);
    $('story').replaceChildren(el('p', '暫時讀不到這張角色卡。請稍後重試，或開啟右上角的原文。'), button);
  }
}
function closeReader() {
  if (fromList) history.back();
  else {
    history.replaceState(null, '', location.pathname + location.search);
    route();
  }
}
function setGuard(value, autoOpen = false) {
  guarded = value;
  $('guard').setAttribute('aria-pressed', String(value));
  query.placeholder = value ? '姓名、別名、作品或版號' : '姓名、作品、版號或標籤';
  showWorld(autoOpen);
  display();
}
async function init(retry = false) {
  const controls = [query, work, $('guard')];
  for (const control of controls) control.disabled = true;
  $('count').textContent = '正在載入圖鑑…';
  try {
    cards = JSON.parse(await load('catalog.json', retry));
    if (!Array.isArray(cards) || !cards.length || !cards.every(c =>
      c?.id && c.book && c.title && c.name && Array.isArray(c.aliases) && Array.isArray(c.tags)
    )) throw Error('invalid catalog');
  } catch {
    const button = el('button', '重新載入圖鑑', 'retry');
    button.onclick = () => init(true);
    const link = el('a', '文字版設定集 ↗');
    link.href = github + 'character-progress.md';
    $('count').replaceChildren(el('p', '暫時無法載入角色清單。'), button, link);
    return;
  }
  for (const control of controls) control.disabled = false;
  for (const c of cards) {
    if (!groups.has(c.title)) groups.set(c.title, []);
    groups.get(c.title).push(c);
  }
  $('total').textContent = groups.size + ' 部作品　' + cards.length + ' 位角色';
  const params = new URLSearchParams(location.search);
  try { storyOnly = localStorage.getItem(readKey) === 'story'; } catch {}
  if (params.get('read') === 'story') storyOnly = true;
  chooseMedia(params.get('type'), cards.find(c => c.book === params.get('work'))?.title || '');
  $('media').hidden = false;
  for (const button of $('media').children) button.onclick = () => {
    if (button.dataset.type === media) return;
    chooseMedia(button.dataset.type, work.value);
    setupEditions(edition);
    syncWork();
  };
  setupEditions(params.get('edition'));
  query.value = params.get('q') || '';
  query.oninput = () => {
    // 從搜尋連結進入後，換了查詢就移除過期的 q，不把新輸入寫進分享網址。
    if (params.has('q')) {
      params.delete('q');
      const url = new URL(location.href);
      url.searchParams.delete('q');
      history.replaceState(history.state, '', url);
    }
    display();
  };
  work.onchange = () => { setupEditions(); syncWork(); };
  $('reset').onclick = () => { work.value = query.value = ''; work.onchange(); query.focus(); };
  $('more').onclick = () => { shown += 20; display(true); };
  $('back').onclick = closeReader;
  $('guard').onclick = () => {
    setGuard(!guarded);
    try { localStorage.setItem(guardKey, guarded ? '1' : '0'); } catch {}
  };
  $('reveal').onclick = () => route(null, true);
  $('previous').onclick = () => {
    const prev = trail.pop();
    if (!prev) return;
    history.replaceState(history.state, '', prev.hash);
    route(prev);
  };
  reader.oncancel = e => { e.preventDefault(); closeReader(); };
  // 切換閱讀範圍也會改查詢字串。返回時瀏覽器可能只發出 popstate。
  const navigate = () => {
    if (location.hash.slice(1) === active) return;
    if (!location.hash && fromList) syncReading();
    trail.length = 0;
    route();
  };
  window.addEventListener('popstate', navigate);
  window.addEventListener('hashchange', navigate);
  try { guarded = localStorage.getItem(guardKey) === '1'; } catch {}
  setGuard(guarded, params.get('world') === '1');
  if (retry && !location.hash) query.focus({preventScroll:true});
  route();
}
init();
