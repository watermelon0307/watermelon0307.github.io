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
      return id === 'device.usage'
        ? '另須系統授權'
        : id === 'device.storage'
          ? '本站配額，非整台裝置'
          : '餘溫內使用';
    if (key === 'app.open' && !t?.apps.allowed(A.tools[id][3])) return 'Remote 白名單未允許';
    if (!t || t.setting(key) === 'off') return 'Remote 未開啟';
    const s = t.status(key);
    return s.state === 'ready' ? '目前可用' : s.reason || '尚未就緒';
  };
  const durations = { 15: '15 分鐘', 60: '1 小時', 0: '持續至撤銷' };
  if (A.active(c) && c.until) durations.keep = '維持至 ' + date(c.until);
  const basic = panel(
    select('mode', '操作模式', A.modes, c.mode) +
      '<p>觀察只查詢，引導只列出做法。代理可執行單步操作，任務可連續執行。每次寫入都需確認。</p>' +
      select(
        'limit',
        '步數上限',
        Object.fromEntries(Array.from({ length: 8 }, (_, i) => [i + 1, i + 1 + ' 步'])),
        c.limit,
      ) +
      select('language', '學習進度語言', A.languages, c.language) +
      select('duration', '授權時間', durations, A.active(c) ? (c.until ? 'keep' : 0) : 15) +
      check(
        'chat',
        'yes',
        '在私聊辨識查詢',
        c.chat,
        '開啟後，自動處理符合工具規則的查詢。也可輸入「/代理 今日行程」。',
      ),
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
  const grants =
    panel(
      Object.keys(A.tools)
        .filter((k) => !A.tools[k][3])
        .map((k) => check('grants', k, label(k), c.grants.includes(k), status(k)))
        .join(''),
    ) +
    panel(
      '<details><summary>外部 App 白名單 · <span data-app-count>' +
        c.grants.filter((k) => A.tools[k][3]).length +
        '</span> 項</summary><p>例如「打開 LINE」。僅啟動 App，不讀取私聊。每次仍須本人確認及 Remote 允許。</p>' +
        Object.keys(A.tools)
          .filter((k) => A.tools[k][3])
          .map((k) => check('grants', k, label(k), c.grants.includes(k), status(k)))
          .join('') +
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
  const grants = d.getAll('grants');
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
