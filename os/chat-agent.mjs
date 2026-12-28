// A nested panel in the existing chat dialog. Leave the outer form mounted:
// its provider choice, nickname, style and scroll position are separate drafts.
import { esc, fields, select, bindPolicy, trials, policyValues, patrolValues } from './agent-settings.mjs';

const tabs = { trial: '試用', basic: '基本', tools: '工具', patrol: '巡檢', manage: '管理' };
const destinations = { tasks: '任務中心', log: '操作紀錄', bell: '主動通知', screen: '螢幕助手' };
const button = (key, title, kind = '') =>
  '<button type="button" data-xa="' + key + '" class="' + kind + '">' + title + '</button>';

const paths = {
  day: 'M4 5h16v15H4zM4 10h16M8 3v4m8-4v4M8 15l2 2 5-5',
  todo: 'M10 6h10M10 12h10M10 18h10M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
  study: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  focus: 'M12 5a8 8 0 1 0 .01 0M12 9v4l3 2M10 2h4m4 5 2-2',
  shield: 'M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5zM8.5 12l2.5 2.5 4.5-5',
};
const icon = (key) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[key] + '"/></svg>';
const trialLinks = {
  day: ['開啟待辦與行事曆', 'Settings.dc.html#todo/agent'],
  todo: ['開啟待辦與行事曆', 'Settings.dc.html#todo/agent'],
  study: ['前往語伴學院', 'Academy.html'],
  focus: ['前往專注計時'],
};
function trialPane(choices, A, c) {
  if (!choices.length) return '';
  return (
    '<div data-pane="trial" hidden><div data-pick>' +
    '<h3>先試一次</h3><p>選一件想查的事，不用先設定權限。</p>' +
    '<div role="radiogroup" aria-label="選擇單次查詢">' +
    choices
      .map(
        ({ key, title, detail }, i) =>
          '<label class="xa-goal"><span>' +
          icon(key) +
          '</span><span><b>' +
          esc(title) +
          '</b><small>' +
          esc(detail) +
          '</small></span>' +
          '<input type="radio" name="trial" value="' +
          key +
          '"' +
          (!i ? ' checked' : '') +
          '></label>',
      )
      .join('') +
    '</div><div data-language hidden>' +
    select('trialLanguage', '這次查哪種語言', A.languages, c.language) +
    '</div><p class="xa-privacy">' +
    icon('shield') +
    '<span>只在本機讀取所選資料。結果會在 5 分鐘後清除，操作紀錄不含查詢內容。</span></p></div>' +
    '<div data-result hidden><div class="xa-result-head"><h3 tabindex="-1"></h3>' +
    button('again', '換個查詢') +
    '</div><div data-output role="status" aria-live="polite"></div>' +
    button('source', '', 'xa-source') +
    '<p class="xa-privacy">' +
    icon('shield') +
    '<span>這次查詢沒有變更權限，也沒有開啟巡檢。</span></p>' +
    '<div data-next hidden><h3>啟用後，在私聊這樣問</h3><p></p>' +
    button('prepare', '查看 15 分鐘的授權設定 ›', 'xa-jump') +
    '</div></div></div>'
  );
}

export function mountChatAgent({ el, content, actor, name, valid, done }) {
  const host = window.top,
    A = host.WarmthAgent;
  const card = document.createElement('div');
  card.className = 'xm-card xm-agent';
  const $ = (sel) => card.querySelector(sel);
  const all = (sel) => card.querySelectorAll(sel);
  const parentScroll = content.scrollTop;
  const positions = {};
  let snapshot,
    initialActive,
    tab,
    choices,
    trialJob = '',
    trialBusy = false,
    outdated = false,
    updatePicker,
    edited = false,
    prepared = false,
    needsTools = false,
    needsMode = false,
    pending = '',
    saving = false;

  function render() {
    cancelTrial();
    outdated = false;
    snapshot = A.preferences(actor);
    initialActive = A.active(snapshot.config);
    choices = trials(A, snapshot.config);
    if (!tab || (tab === 'trial' && !choices.length)) tab = !initialActive && choices.length ? 'trial' : 'basic';
    edited = false;
    prepared = false;
    const { basic, grants, budget, schedule, sources } = fields(host, snapshot, true);
    card.innerHTML =
      '<header>' +
      button('back', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>返回') +
      '<h2>智能代理</h2>' +
      button('stop', '緊急停止') +
      '</header>' +
      '<p class="xa-who"><b>' +
      esc(name) +
      '</b> · 僅限這個角色在本機使用</p>' +
      '<div class="xa-tabs" role="group" aria-label="代理設定分類">' +
      Object.entries(tabs)
        .filter(([key]) => key !== 'trial' || choices.length)
        .map(([id, text]) => button(id, text))
        .join('') +
      '</div>' +
      '<form novalidate autocomplete="off">' +
      '<div class="xa-body">' +
      trialPane(choices, A, snapshot.config) +
      '<div data-pane="basic">' +
      button(
        'choose',
        '<span><b>選擇授權工具</b><small data-grant-label></small></span><span data-grant-count></span>',
        'xa-jump',
      ) +
      '<p data-example></p>' +
      basic +
      '<p>此角色在本機的私聊共用這份設定。授權到期，工具與巡檢就會停止。</p></div>' +
      '<div data-pane="tools" hidden>' +
      grants +
      '<p>開啟外部 App 或操作裝置，還需 Remote 和系統允許。</p>' +
      '</div>' +
      '<div data-pane="patrol" hidden><p data-patrol-note></p>' +
      button('pick-patrol', '選擇巡檢可用的工具 ›', 'xa-jump') +
      sources +
      '<h3>提醒設定</h3>' +
      schedule +
      '<p>僅事件模式支援電量變化及專注結束。靜默時段內不打擾。</p></div>' +
      '<div data-pane="manage" hidden><h3>任務與安全</h3>' +
      '<div class="xa-links">' +
      Object.entries(destinations)
        .map(([id, text]) => button(id, text + ' ›', 'xa-jump'))
        .join('') +
      '</div>' +
      '<p>在智能代理中心開啟。螢幕分享、付款及訊息送出都由本人決定。</p>' +
      button('revoke', '撤銷此角色的 Link 授權', 'xm-btn bad') +
      '<h3>Link 模型用量</h3>' +
      budget +
      '</div></div>' +
      '<footer><div class="xa-message" role="status"></div>' +
      '<div class="xa-confirm" hidden><p></p><div class="xm-row">' +
      button('cancel', '取消', 'xm-btn') +
      button('confirm', '確認', 'xm-btn bad') +
      '</div></div>' +
      '<div data-trial-action>' +
      button('once', '只查這一次', 'xm-btn p') +
      '</div>' +
      '<div class="xa-review"><span></span>' +
      button('review', '查看設定 ›') +
      '</div>' +
      '<button type="submit" class="xm-btn p">儲存代理設定</button></footer></form>';
    pending = '';
    updatePicker = bindPolicy($('form'), A);
    selectTab(tab);
    refresh();
  }
  function selectTab(next) {
    if (next === 'trial' && !choices.length) return;
    if (next !== 'trial' && trialBusy) {
      cancelTrial();
      syncTrial();
    }
    positions[tab] = $('.xa-body').scrollTop;
    tab = next;
    for (const node of all('[data-pane]')) node.hidden = node.dataset.pane !== tab;
    for (const node of all('.xa-tabs button')) node.setAttribute('aria-pressed', String(node.dataset.xa === tab));
    $('.xa-body').scrollTop = positions[tab] || 0;
    if (!snapshot.stopped && !outdated) notice();
    syncTools();
  }
  function notice(text = '') {
    $('.xa-message').textContent = text;
  }
  function syncTools() {
    const grants = updatePicker();
    const mode = $('[name=mode]').value,
      guide = mode === 'guide';
    const example = A.example?.({ grants, mode, chat: $('[name=chat]').checked, limit: +$('[name=limit]').value });
    $('[data-grant-count]').textContent = grants.length + ' 項 ›';
    $('[data-grant-label]').textContent = grants.length
      ? grants
          .slice(0, 2)
          .map((id) =>
            id === 'academy.progress' ? A.languages[$('[name=language]').value] + '學習進度' : A.tools[id][0],
          )
          .join('、') + (grants.length > 2 ? '…' : '')
      : '先選想交給角色的事';
    needsMode = mode === 'observe' && grants.some(A.writes);
    needsTools = !initialActive && !grants.length && !Number($('[name=budget]').value);
    $('[data-example]').textContent = example ? '儲存後，在私聊試試「' + example + '」。' : '';
    $('[data-example]').hidden = !$('[data-example]').textContent;
    $('[data-patrol-note]').textContent = guide
      ? '引導模式不會巡檢。請在「基本」切換模式。'
      : snapshot.paused
        ? '自主活動已暫停。恢復後才會巡檢。'
        : '勾選後，餘溫開啟時才會定時查看。有需要提醒的事才會通知你。';
    $('[data-xa=pick-patrol]').hidden = guide || A.patrolKeys.every((id) => grants.includes(id));
    for (const check of all('[name=patrol]')) {
      const note = check.closest('label').querySelector('small');
      note.dataset.available ??= note.textContent;
      check.disabled = guide || !grants.includes(check.value);
      if (!grants.includes(check.value)) check.checked = false;
      note.textContent = guide ? '引導模式不巡檢' : check.disabled ? '請先在「工具」授權' : note.dataset.available;
    }
    const duration = $('[name=duration]').selectedOptions[0].textContent;
    $('.xa-review span').textContent = needsMode
      ? '觀察模式不會執行操作'
      : grants.length + ' 項工具 · ' + duration;
    $('[data-xa=review]').textContent = needsMode ? '調整模式 ›' : '查看設定 ›';
    syncActions();
  }
  function stale(next) {
    return next.version !== snapshot.version || (initialActive && !A.active(next.config));
  }
  const choice = () => choices.find((item) => item.key === $('[name=trial]:checked')?.value);
  function cancelTrial() {
    const id = trialJob,
      cancel = trialBusy;
    trialJob = '';
    trialBusy = false;
    if (id && cancel && A.current()) A.control(id, 'cancel');
  }
  function syncTrial() {
    if (!choices.length) return;
    const job = trialJob && A.inspect(trialJob, actor);
    if (!job || snapshot.stopped || outdated) {
      trialJob = '';
      trialBusy = false;
    }
    $('[data-pick]').hidden = !!trialJob;
    $('[data-result]').hidden = !trialJob;
    const output = $('[data-output]');
    if (!trialJob) {
      output.replaceChildren();
      return;
    }
    trialBusy = ['排隊中', '執行中', '已暫停'].includes(job.state);
    const expired = job.state === '已完成' && !job.steps.some((s) => s.output);
    const success = job.state === '已完成' && !expired;
    const item = choice();
    const noStudy =
      item.key === 'study' &&
      job.state === '失敗' &&
      ['找不到可用的語伴學院進度', '此語言尚無本機進度'].includes(job.steps[0].output);
    $('.xa-result-head h3').textContent = expired
      ? '結果已清除'
      : success
        ? '查詢完成'
        : trialBusy
          ? '正在查詢…'
          : noStudy
            ? '尚無學習紀錄'
            : job.state === '失敗'
              ? '查詢未完成'
              : job.state;
    $('[data-xa=again]').hidden = trialBusy;
    const source = $('[data-xa=source]');
    source.hidden = trialBusy || expired;
    source.textContent = trialLinks[item.key][0] + ' ›';
    // Inspect only this panel's job. Never persist, copy into a draft or
    // display another task's output, including after a policy change.
    const language = A.languages[$('[name=trialLanguage]').value];
    output.innerHTML = expired
      ? '<p>可以再選一次要查的內容。</p>'
      : noStudy
        ? '<p>這台裝置還沒有可讀取的' +
          esc(language) +
          '進度。可以先到語伴學院學幾個詞，或按「換個查詢」選別的語言。</p>'
        : job.steps
            .map(
              (s) =>
                '<div class="panel"><b>' +
                esc(A.tools[s.id][0]) +
                '</b><p>' +
                esc(s.output || s.state) +
                '</p></div>',
            )
            .join('') + (job.error ? '<p>' + esc(job.error) + '</p>' : '');
    $('[data-next]').hidden = !success || initialActive || edited;
    $('[data-next] p').textContent = '「' + item.query + '」';
  }
  function syncActions() {
    const trying = tab === 'trial' && !outdated;
    const once = $('[data-xa=once]'),
      save = $('[type=submit]');
    $('[data-trial-action]').hidden = !trying || !!pending;
    $('.xa-review').hidden = trying || !!pending || outdated || tab === 'basic';
    save.hidden = trying || !!pending;
    save.disabled = !outdated && (snapshot.stopped || (needsTools && tab === 'tools'));
    save.textContent = outdated
      ? '重新讀取設定'
      : needsTools
        ? tab === 'tools'
          ? '請先勾選工具'
          : '選擇工具'
        : needsMode && tab === 'tools'
          ? '選擇操作模式'
          : prepared && !edited
            ? '允許查詢 15 分鐘'
            : '儲存代理設定';
    once.disabled = snapshot.stopped;
    once.textContent = trialBusy
      ? '取消查詢'
      : trialJob
        ? edited || prepared
          ? '回到設定'
          : '完成'
        : '只查這一次';
  }
  function runTrial() {
    const next = A.preferences(actor);
    if (next.stopped || stale(next) || tab !== 'trial' || pending) return refresh();
    if (trialBusy) return resetTrial();
    if (trialJob) return edited || prepared ? selectTab('basic') : close();
    const item = choice();
    if (!item) return;
    notice();
    trialJob = A.once(actor, item.query, item.key === 'study' ? $('[name=trialLanguage]').value : undefined);
    refresh();
    $('.xa-body').scrollTop = 0;
    $('.xa-result-head h3').focus({ preventScroll: true });
  }
  function resetTrial() {
    cancelTrial();
    syncTrial();
    syncActions();
    $('.xa-body').scrollTop = 0;
    $('[name=trial]:checked')?.focus({ preventScroll: true });
  }
  function prepare() {
    // A shortcut only fills an untouched, inactive form. Nothing is granted
    // until the user reviews it and presses Save.
    const next = A.preferences(actor);
    if (next.stopped || stale(next)) return refresh();
    if (initialActive || edited || !trialJob || $('[data-next]').hidden) return;
    const item = choice();
    prepared = true;
    for (const input of all('[name=grants]')) input.checked = item.grants.includes(input.value);
    $('[name=mode]').value = 'observe';
    $('[name=duration]').value = '15';
    $('[name=chat]').checked = true;
    $('[name=language]').value = item.key === 'study' ? $('[name=trialLanguage]').value : snapshot.config.language;
    selectTab('basic');
    $('.xa-body').scrollTop = 0;
    $('[data-xa=choose]').focus({ preventScroll: true });
  }
  function refresh(prefs) {
    if (saving || !valid()) return;
    const next = prefs || A.preferences(actor);
    const patrolChanged = snapshot.paused !== next.paused;
    snapshot.paused = next.paused;
    outdated = stale(next);
    const stop = $('[data-xa=stop]');
    stop.textContent = next.stopped ? '恢復使用' : '緊急停止';
    stop.dataset.stopped = String(next.stopped);
    $('[data-xa=revoke]').disabled = outdated || !initialActive;
    if (outdated || next.stopped !== snapshot.stopped) {
      ask('');
      notice(outdated ? '授權已變更或到期，請重新讀取。' : next.stopped ? '所有角色的代理操作已停止。' : '');
    } else if (next.stopped && !pending) notice('所有角色的代理操作已停止。');
    snapshot.stopped = next.stopped;
    if (trialJob) syncTrial();
    if (patrolChanged) syncTools();
    else syncActions();
  }

  function ask(action) {
    const notes = {
      resume: '要在本機恢復所有角色已授權的 Link 與 Remote 操作嗎？',
      revoke: '撤銷「' + name + '」的 Link 工具、巡檢及模型授權，並停止相關任務？不影響其他角色、Remote 或 MCP。',
    };
    pending = action;
    $('.xa-confirm p').textContent = notes[action] || '';
    $('.xa-confirm').hidden = !action;
    syncActions();
    $('.xa-body').inert = !!action;
    $('.xa-tabs').inert = !!action;
    if (action) $('[data-xa=cancel]').focus({ preventScroll: true });
  }

  function close(message) {
    cancelTrial();
    card.remove();
    content.hidden = false;
    content.scrollTop = parentScroll;
    el.setAttribute('aria-label', '聊天設定');
    done(message);
    content.querySelector('[data-xm=agent]')?.focus({ preventScroll: true });
  }
  function back() {
    if (pending) {
      const trigger = pending === 'revoke' ? 'revoke' : 'stop';
      ask('');
      $('[data-xa=' + trigger + ']').focus({ preventScroll: true });
    } else close();
  }
  function store(policy, message) {
    saving = true;
    try {
      A.configure(actor, policy, snapshot.version);
      close(message);
    } finally {
      saving = false;
    }
  }

  card.addEventListener('change', (e) => {
    if (e.target.name === 'trial') $('[data-language]').hidden = choice().key !== 'study';
    if (e.target.name && !['trial', 'trialLanguage'].includes(e.target.name)) {
      edited = true;
      if ($('[data-next]')) $('[data-next]').hidden = true;
    }
    syncTools();
    if (valid() && !snapshot.stopped && !stale(A.preferences(actor))) notice();
  });
  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-filter], [data-reset]')) $('.xa-body').scrollTop = 0;
    const key = e.target.closest('[data-xa]')?.dataset.xa;
    if (!key) return;
    if (key === 'back' || key === 'cancel') return back();
    if (!valid()) return close('角色或帳號已變更，請重新開啟設定');
    try {
      if (Object.hasOwn(tabs, key)) return selectTab(key);
      if (key === 'once') return runTrial();
      if (key === 'again') return resetTrial();
      if (key === 'prepare') return prepare();
      if (key === 'source' && trialJob && !trialBusy) {
        const target =
          trialLinks[choice().key][1] || 'Agent.html#actor=' + encodeURIComponent(actor) + '&panel=clock';
        return window.WOS.go(target, e.target.closest('button'));
      }
      if (key === 'review') {
        selectTab('basic');
        $('.xa-body').scrollTop = 0;
        return $(needsMode ? '[name=mode]' : '[data-xa=choose]').focus();
      }
      if (key === 'pick-patrol') {
        selectTab('tools');
        $('[type=search]').value = '';
        $('[data-filter=read]').click();
        $('.xa-body').scrollTop = 0;
        return;
      }
      if (key === 'choose') return selectTab('tools');
      if (Object.hasOwn(destinations, key))
        return window.WOS.go(
          'Agent.html#actor=' + encodeURIComponent(actor) + '&panel=' + key,
          e.target.closest('button'),
        );
      if (key === 'stop') {
        if (A.preferences(actor).stopped) return ask('resume');
        ask('');
        A.stop();
      }
      if (key === 'revoke') return ask('revoke');
      if (key === 'confirm') {
        const action = pending;
        ask('');
        if (action === 'resume') A.resume();
        if (action === 'revoke') return store({}, '已撤銷此角色的 Link 授權');
      }
      refresh();
    } catch (err) {
      notice(err.message);
    }
  });
  card.addEventListener('submit', (e) => {
    e.preventDefault();
    if (pending || saving) return;
    if (!valid()) return close('角色或帳號已變更，請重新開啟設定');
    try {
      const next = A.preferences(actor);
      if (stale(next)) {
        render();
        notice('已重新讀取目前的設定。');
        return;
      }
      if (next.stopped) return refresh();
      if (tab === 'trial') return;
      const data = new FormData($('form'));
      if (needsTools) return selectTab('tools');
      if (needsMode && tab === 'tools') return $('[data-xa=review]').click();
      if (data.has('chat') && !data.getAll('grants').some((id) => !A.writes(id))) {
        selectTab('tools');
        $('[type=search]').value = '';
        $('[data-filter=read]').click();
      }
      let c = policyValues(A, snapshot.config, data);
      try {
        c = patrolValues(A, c, data);
      } catch (error) {
        selectTab('patrol');
        throw error;
      }
      store(c, '已儲存此角色的代理設定');
    } catch (err) {
      notice(err.message);
    }
  });
  render();
  content.hidden = true;
  el.append(card);
  el.setAttribute('aria-label', '智能代理設定');
  $('[data-xa=back]').focus({ preventScroll: true });
  return {
    back,
    refresh,
    dismiss: () => close(),
    dispose: () => {
      cancelTrial();
      card.remove();
    },
  };
}
