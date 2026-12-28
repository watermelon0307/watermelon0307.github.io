// A nested panel in the existing chat dialog. Leave the outer form mounted:
// its provider choice, nickname, style and scroll position are separate drafts.
import { esc, fields, policyValues, patrolValues } from './agent-settings.mjs';

const tabs = { basic: '基本', tools: '工具', patrol: '巡檢', manage: '管理' };
const destinations = { tasks: '任務中心', log: '操作紀錄', bell: '主動通知', screen: '螢幕助手' };
const button = (key, title, kind = '') =>
  '<button type="button" data-xa="' + key + '" class="' + kind + '">' + title + '</button>';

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
    tab = 'basic',
    pending = '',
    saving = false;

  function render() {
    snapshot = A.preferences(actor);
    initialActive = A.active(snapshot.config);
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
        .map(([id, text]) => button(id, text))
        .join('') +
      '</div>' +
      '<form novalidate autocomplete="off">' +
      '<div class="xa-body">' +
      '<div data-pane="basic">' +
      basic +
      button('choose', '<span>選擇授權工具</span><span data-grant-count></span>', 'xa-jump') +
      '<p>此角色的所有私聊共用這份設定。限時授權到期後，工具與巡檢會自動停止。</p></div>' +
      '<div data-pane="tools" hidden><p>只勾選要交給這個角色的工具。裝置操作也需 Remote 和系統允許。</p>' +
      grants +
      '</div>' +
      '<div data-pane="patrol" hidden><p data-patrol-note></p>' +
      sources +
      '<h3>提醒設定</h3>' +
      schedule +
      '<p>僅事件模式支援電量變化及專注結束。靜默時段內不打擾。</p></div>' +
      '<div data-pane="manage" hidden><h3>Link 模型用量</h3>' +
      budget +
      '<h3>任務與安全</h3>' +
      '<div class="xa-links">' +
      Object.entries(destinations)
        .map(([id, text]) => button(id, text + ' ›', 'xa-jump'))
        .join('') +
      '</div>' +
      '<p>在智能代理中心開啟。螢幕分享、付款及訊息送出都由本人決定。</p>' +
      button('revoke', '撤銷此角色的 Link 授權', 'xm-btn bad') +
      '</div></div>' +
      '<footer><div class="xa-message" role="status"></div>' +
      '<div class="xa-confirm" hidden><p></p><div class="xm-row">' +
      button('cancel', '取消', 'xm-btn') +
      button('confirm', '確認', 'xm-btn bad') +
      '</div></div>' +
      '<button type="submit" class="xm-btn p">儲存代理設定</button></footer></form>';
    pending = '';
    syncTools();
    selectTab(tab);
    refresh();
  }
  function selectTab(next) {
    positions[tab] = $('.xa-body').scrollTop;
    tab = next;
    for (const node of all('[data-pane]')) node.hidden = node.dataset.pane !== tab;
    for (const node of all('.xa-tabs button')) node.setAttribute('aria-pressed', String(node.dataset.xa === tab));
    $('.xa-body').scrollTop = positions[tab] || 0;
  }
  function notice(text = '') {
    $('.xa-message').textContent = text;
  }
  function syncTools() {
    const selected = new Set([...all('[name=grants]:checked')].map((x) => x.value));
    const guide = $('[name=mode]').value === 'guide';
    const chat = $('[name=chat]');
    const note = chat.closest('label').querySelector('small');
    note.dataset.available ??= note.textContent;
    chat.disabled = guide;
    note.textContent = guide ? '引導模式只提供操作步驟，不會自動查詢。' : note.dataset.available;
    $('[data-grant-count]').textContent = selected.size + ' 項 ›';
    $('[data-app-count]').textContent = [...selected].filter((k) => A.tools[k]?.[3]).length;
    $('[data-patrol-note]').textContent = guide
      ? '引導模式不會巡檢。請在「基本」切換模式。'
      : snapshot.paused
        ? '自主活動已暫停。恢復後才會巡檢。'
        : '僅在餘溫開啟時巡檢。請先在「工具」勾選要查詢的項目。';
    for (const check of all('[name=patrol]')) {
      const note = check.closest('label').querySelector('small');
      note.dataset.available ??= note.textContent;
      check.disabled = guide || !selected.has(check.value);
      if (!selected.has(check.value)) check.checked = false;
      note.textContent = guide ? '引導模式不巡檢' : check.disabled ? '請先在「工具」授權' : note.dataset.available;
    }
  }
  function stale(next) {
    return next.version !== snapshot.version || (initialActive && !A.active(next.config));
  }
  function refresh() {
    if (saving || !valid()) return;
    const next = A.preferences(actor);
    snapshot.paused = next.paused;
    const outdated = stale(next);
    const stop = $('[data-xa=stop]');
    stop.textContent = next.stopped ? '恢復使用' : '緊急停止';
    stop.dataset.stopped = String(next.stopped);
    $('[data-xa=revoke]').disabled = outdated || !initialActive;
    const save = $('[type=submit]');
    save.textContent = outdated ? '重新讀取設定' : '儲存代理設定';
    save.disabled = !outdated && next.stopped;
    if (outdated || next.stopped !== snapshot.stopped) {
      ask('');
      notice(outdated ? '授權已變更或到期，請重新讀取。' : next.stopped ? '所有角色的代理操作已停止。' : '');
    } else if (next.stopped && !pending) notice('所有角色的代理操作已停止。');
    snapshot.stopped = next.stopped;
    syncTools();
  }

  function ask(action) {
    const notes = {
      resume: '要在本機恢復所有角色已授權的 Link 與 Remote 操作嗎？',
      revoke: '撤銷「' + name + '」的 Link 工具、巡檢及模型授權，並停止相關任務？不影響其他角色、Remote 或 MCP。',
    };
    pending = action;
    $('.xa-confirm p').textContent = notes[action] || '';
    $('.xa-confirm').hidden = !action;
    $('[type=submit]').hidden = !!action;
    $('.xa-body').inert = !!action;
    $('.xa-tabs').inert = !!action;
    if (action) $('[data-xa=cancel]').focus({ preventScroll: true });
  }

  function close(message) {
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

  card.addEventListener('change', () => {
    syncTools();
    if (valid() && !snapshot.stopped && !stale(A.preferences(actor))) notice();
  });
  card.addEventListener('click', (e) => {
    const key = e.target.closest('[data-xa]')?.dataset.xa;
    if (!key) return;
    if (key === 'back' || key === 'cancel') return back();
    if (!valid()) return close('角色或帳號已變更，請重新開啟設定');
    try {
      if (Object.hasOwn(tabs, key)) return selectTab(key);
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
      const data = new FormData($('form'));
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
  return { back, refresh, dismiss: () => close(), dispose: () => card.remove() };
}
