// Shared by the standalone Agent and the in-chat role editor. This module
// renders local preferences only. It must never read chat history or run tools.
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const options = (dict, value) =>
  Object.entries(dict)
    .map(
      ([k, n]) =>
        '<option value="' + esc(k) + '" ' + (String(value) === k ? 'selected' : '') + '>' + esc(n) + '</option>',
    )
    .join('');
export const select = (id, title, values, v) =>
  '<label class="line"><span>' +
  title +
  '</span><select name="' +
  id +
  '">' +
  options(values, v) +
  '</select></label>';
const check = (name, value, title, on, sub = '') =>
  '<label class="line"><span>' +
  esc(title) +
  '<small>' +
  esc(sub) +
  '</small></span><input type="checkbox" name="' +
  name +
  '" value="' +
  esc(value) +
  '" ' +
  (on ? 'checked' : '') +
  '></label>';
export const section = (t, action = '') => '<div class="section"><h3>' + esc(t) + '</h3>' + action + '</div>';
export const panel = (html) => '<section class="panel">' + html + '</section>';
export const date = (t) =>
  new Date(t).toLocaleString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

// Only advertise a query when the installed planner resolves it to precisely
// the local reads named in the preview. A one-step policy stays one step.
export function trials(A, c) {
  if (c.mode !== 'observe' || !A.example) return [];
  const today = c.limit > 1 ? ['calendar.query', 'todo.list'] : ['calendar.query'];
  const choices = [
    ['day', '今天的安排', today],
    ...(c.limit === 1 ? [['todo', '還有哪些事沒做', ['todo.list']]] : []),
    ['study', '學習進度', ['academy.progress']],
    ['focus', '專注計時', ['focus.status']],
  ];
  return choices.flatMap(([key, title, grants]) => {
    const query = A.example({ ...c, chat: true, grants });
    const steps = A.plan(query);
    if (steps.length !== grants.length || steps.some(({ id }, i) => grants[i] !== id || A.writes(id))) return [];
    const detail =
      key === 'study'
        ? '語伴學院 · 詞彙與複習進度'
        : key === 'focus'
          ? '查看 Link 專注計時的剩餘時間'
          : grants.map((id) => A.tools[id][0]).join('、');
    return [{ key, title, detail, grants, query }];
  });
}

const modeHint = {
  observe: '只查詢資料，不新增或修改內容。',
  guide: '只列出操作步驟，由你動手完成。巡檢會關閉。',
  assist: '每次執行一項操作。寫入及裝置操作會先請你確認。',
  task: '可連續執行多步任務。每次寫入與裝置操作都要確認。',
};
const aliases = {
  'calendar.query': '日曆 日程 課表 行事曆 日历 课表',
  'calendar.create': '新增 提醒 日曆 日程 行事曆 日历',
  'todo.list': '清單 任務 還沒做 待办 清单',
  'todo.create': '新增 清單 任務 待办',
  'academy.progress': '語伴學院 語言 單字 複習 学习 进度',
  'focus.status': '番茄鐘 計時 专注',
  'device.battery': '電池 手机 电量 充电',
  'device.status': '手機 連線 設備 网络 设备',
  'device.storage': '容量 空间 储存',
  'device.usage': '螢幕時間 应用 使用时长',
  'timer.start': '倒數 時鐘 计时',
};
const filters = { all: '全部', read: '查詢', write: '操作', app: 'App', picked: '已選' };
function picker() {
  return (
    '<div class="link-find"><input type="search" placeholder="搜尋工具或 App" aria-label="搜尋工具或 App" maxlength="64" autocomplete="off">' +
    '<div role="group" aria-label="篩選工具">' +
    Object.entries(filters)
      .map(
        ([id, name]) =>
          '<button type="button" data-filter="' +
          id +
          '" aria-pressed="' +
          (id === 'all') +
          '">' +
          name +
          (id === 'picked' ? ' <span data-count></span>' : '') +
          '</button>',
      )
      .join('') +
    '</div></div><div class="link-empty" hidden><p role="status"></p><button type="button" data-reset>顯示全部工具</button></div>'
  );
}

// Filter the existing labels in place. Hidden checkboxes still belong to
// FormData, so changing filters can never drop a grant in another group.
export function bindPolicy(form, A) {
  const $ = (sel) => form.querySelector(sel);
  const search = $('[type=search]');
  const groups = [...form.querySelectorAll('[data-tools]')].map((group) => ({
    group,
    rows: [...group.querySelectorAll('[name=grants]')].map((input) => {
      const id = input.value;
      const terms = [id, A.tools[id][0], aliases[id] || '', A.tools[id][2] ? 'Remote 手機' : '餘溫'];
      const canonical = terms.join(' ').toLowerCase();
      return {
        input,
        row: input.closest('label'),
        terms: canonical + ' ' + (globalThis.YWHans?.conv?.(canonical) || ''),
      };
    }),
  }));
  const apps = $('[data-tools=app] details');
  let filter = 'all',
    expanded = false;
  function update() {
    const q = search.value.trim().normalize('NFKC').toLowerCase();
    const filtering = !!q || filter !== 'all';
    let visible = 0;
    for (const { group, rows } of groups) {
      const scope = group.dataset.tools;
      let count = 0;
      for (const { input, row, terms } of rows) {
        row.hidden =
          !terms.includes(q) || !(filter === 'all' || filter === scope || (filter === 'picked' && input.checked));
        if (!row.hidden) count++;
      }
      group.hidden = !count;
      visible += count;
    }
    if (filtering && !expanded) expanded = apps.open ? 'open' : 'closed';
    if (filtering) apps.open = true;
    else if (expanded) {
      apps.open = expanded === 'open';
      expanded = false;
    }
    const grants = [...form.querySelectorAll('[name=grants]:checked')].map((x) => x.value);
    $('[data-count]').textContent = grants.length;
    $('[data-app-count]').textContent = grants.filter((id) => A.tools[id][3]).length;
    $('.link-empty').hidden = !!visible;
    $('.link-empty p').textContent =
      !visible && filter === 'picked' && !grants.length
        ? '還沒選擇工具。可以先試試「今日行程」。'
        : '沒有符合的工具，請換個關鍵字或篩選條件。';
    const mode = $('[name=mode]').value;
    $('[data-mode-hint]').textContent =
      mode === 'observe' && grants.some(A.writes)
        ? '已選的操作暫時無法執行。要使用這些工具，請選「代理」或「任務」。'
        : modeHint[mode];
    const chat = $('[name=chat]');
    chat.disabled = mode === 'guide';
    chat.closest('label').querySelector('small').textContent = chat.disabled
      ? '引導模式不會自動查詢。'
      : '只辨識已授權的簡短查詢。關閉時可用「/代理」手動查詢。';
    return grants;
  }
  function selectFilter(key) {
    filter = key;
    for (const b of form.querySelectorAll('[data-filter]'))
      b.setAttribute('aria-pressed', String(b.dataset.filter === key));
    update();
  }
  for (const b of form.querySelectorAll('[data-filter]')) b.onclick = () => selectFilter(b.dataset.filter);
  $('[data-reset]').onclick = () => {
    search.value = '';
    selectFilter('all');
    search.focus({ preventScroll: true });
  };
  search.oninput = update;
  search.onkeydown = (e) => {
    if (!e.isComposing && e.key === 'Enter') {
      e.preventDefault();
      search.blur();
    }
  };
  update();
  return update;
}

export function fields(host, snapshot, combined = false) {
  const A = host.WarmthAgent;
  const saved = snapshot.config;
  const active = A.active(saved);
  // A fresh save after expiry must not silently turn old recipients, patrols,
  // or app access back on.
  const c = active ? saved : { ...saved, grants: [], patrol: [], chat: false, budget: 0, push: false };
  const label = (id) => A.tools[id]?.[0] || id;
  const status = (id) => {
    const key = A.tools[id]?.[2],
      t = host.YWPhoneTools;
    if (!key)
      return (
        {
          'calendar.query': '餘溫日曆裡今天的安排',
          'todo.list': '查看還沒完成的待辦',
          'academy.progress': '語伴學院的詞彙與複習進度',
          'focus.status': 'Link 專注計時的剩餘時間',
          'device.usage': '需裝置支援並另外授權',
          'device.storage': '限餘溫網站使用的空間',
          'mcp.discover': '只列出這個角色能用的工具',
          'calendar.create': '在餘溫日曆新增一次提醒',
          'todo.create': '在餘溫新增一件待辦',
        }[id] || '餘溫內使用'
      );
    if (key === 'app.open' && !t?.apps.allowed(A.tools[id][3])) return 'Remote 白名單未允許';
    if (!t || t.setting(key) === 'off') return 'Remote 未開啟';
    const s = t.status(key);
    return s.state === 'ready' ? '目前可用' : s.reason || '尚未就緒';
  };
  const durations = { 15: '15 分鐘', 60: '1 小時', 0: '持續至撤銷' };
  if (A.active(c) && c.until) durations.keep = '維持至 ' + date(c.until);
  const basic = panel(
    select('duration', '授權時間', durations, A.active(c) ? (c.until ? 'keep' : 0) : 15) +
      check('chat', 'yes', '在私聊直接問', c.chat) +
      select(
        'mode',
        '操作模式',
        {
          observe: '觀察 · 只查詢',
          guide: '引導 · 看步驟',
          assist: '代理 · 單步操作',
          task: '任務 · 多步操作',
        },
        c.mode,
      ) +
      '<p data-mode-hint>' +
      modeHint[c.mode] +
      '</p>' +
      '<details class="link-advanced"><summary>進階設定 · 步數與學習語言</summary>' +
      select(
        'limit',
        '步數上限',
        Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, i + 1 + ' 步'])),
        c.limit,
      ) +
      select('language', '學習進度語言', A.languages, c.language) +
      '</details>',
  );
  const budget = panel(
    select(
      'budget',
      '每日輸出上限',
      { 0: '關閉', 600: '600 tokens', 1200: '1,200 tokens', 3000: '3,000 tokens', 6000: '6,000 tokens' },
      c.budget,
    ) +
      '<p>今天已預留 ' +
      snapshot.usage.reserved +
      ' tokens，共 ' +
      snapshot.usage.count +
      ' 次。模型回報 ' +
      snapshot.usage.measured +
      ' 次，共 ' +
      snapshot.usage.reported +
      ' 輸出 tokens。</p>' +
      '<p>每次 AI 規劃預留 160，智能輸入預留 600，取消或失敗不退回。此上限只計本機 Link 輸出。無額外虹幣扣款，自訂模型另依供應商計費。</p>',
  );
  const tools = Object.keys(A.tools);
  const group = (kind, ids, head, tail = '') =>
    '<section class="panel" data-tools="' +
    kind +
    '">' +
    head +
    ids.map((k) => check('grants', k, label(k), c.grants.includes(k), status(k))).join('') +
    tail +
    '</section>';
  const grants =
    picker() +
    group(
      'read',
      [
        ...new Set([
          'calendar.query',
          'todo.list',
          'academy.progress',
          'focus.status',
          ...tools.filter((k) => !A.writes(k)),
        ]),
      ],
      '<h3>只查詢資料</h3>',
    ) +
    group(
      'write',
      tools.filter((k) => A.writes(k) && !A.tools[k][3]),
      '<h3>每次操作前都會確認</h3>',
    ) +
    group(
      'app',
      tools.filter((k) => A.tools[k][3]),
      '<details><summary>外部 App 白名單 · <span data-app-count>' +
        c.grants.filter((k) => A.tools[k][3]).length +
        '</span> 項</summary><p>僅啟動 App，不讀取私聊。每次仍須本人確認及 Remote 允許。</p>',
      '</details>',
    );
  const schedule = panel(
    select('interval', '巡檢間隔', { 15: '每 15 分鐘', 30: '每 30 分鐘', 60: '每小時', 0: '僅事件' }, c.interval) +
      select(
        'threshold',
        '低電量門檻',
        Object.fromEntries([10, 15, 20, 25, 30, 40, 50].map((v) => [v, v + '%'])),
        c.threshold,
      ) +
      select('tone', '提醒口吻', { 輕聲: '輕聲', 簡短: '簡短' }, c.tone) +
      check(
        'push',
        '1',
        '同時顯示系統通知',
        c.push,
        '只顯示「餘溫 Link 有一則新提醒」。須先在這台手機開啟通知。',
      ) +
      '<label class="line">靜默開始<input type="time" name="from" value="' +
      esc(c.from) +
      '"></label><label class="line">靜默結束<input type="time" name="to" value="' +
      esc(c.to) +
      '"></label>',
  );
  const sources = panel(
    A.patrolKeys
      .map((k) =>
        check(
          'patrol',
          k,
          label(k),
          c.patrol.includes(k),
          !combined && (!active || !c.grants.includes(k)) ? '請先授權' : status(k),
        ),
      )
      .join(''),
  );

  return { basic, budget, grants, schedule, sources };
}

// Both editors submit to the same device-only permission store. Do not fold
// these fields into the character API's conversation settings patch.
export function policyValues(A, c, d, now = Date.now()) {
  const duration = d.get('duration');
  if (duration === 'keep' && !A.active(c)) throw Error('授權已到期，請重新選擇期限');
  if (!['keep', '0', '15', '60'].includes(duration)) throw Error('請選擇授權時間');
  const until = duration === 'keep' ? c.until : +duration ? now + Number(duration) * 60000 : 0;
  // Regrouping the catalog must not turn an unchanged save into a revocation.
  const picked = d.getAll('grants');
  const grants = [...new Set([...c.grants.filter((id) => picked.includes(id)), ...picked])];
  if (d.has('chat') && !grants.some((id) => !A.writes(id))) throw Error('要在私聊直接問，請先選一項查詢工具。');
  return {
    ...c,
    mode: d.get('mode'),
    language: d.get('language'),
    budget: +d.get('budget'),
    grants,
    limit: +d.get('limit'),
    chat: d.has('chat'),
    until,
    patrol: A.active(c) ? c.patrol.filter((id) => grants.includes(id)) : [],
    push: A.active(c) && c.push,
  };
}
export function patrolValues(A, c, d) {
  const patrol = d.getAll('patrol');
  if (patrol.length && (c.mode === 'guide' || !A.active(c) || patrol.some((k) => !c.grants.includes(k))))
    throw Error('請先授權要巡檢的工具，並退出引導模式');
  if (
    d.get('interval') === '0' &&
    patrol.some((k) => ['calendar.query', 'todo.list', 'academy.progress'].includes(k))
  )
    throw Error('待辦、行程與學習需要定時巡檢');
  if (!d.get('from') || !d.get('to')) throw Error('請設定完整的靜默時段');
  return {
    ...c,
    patrol,
    push: d.has('push'),
    interval: +d.get('interval'),
    tone: d.get('tone'),
    threshold: +d.get('threshold'),
    from: d.get('from'),
    to: d.get('to'),
  };
}
