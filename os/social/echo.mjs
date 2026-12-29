import { el, div, span, small, icon, input, button, primary, form, row, toast } from './ui.mjs';
import { newSeat, openSession } from './echo-keys.mjs';
import { prepareVoice, supported } from './echo-voice.mjs';
import { duet } from './stars/duet.mjs';

const subjects = { daily: '心情', anime: '動漫', gaming: '遊戲', language: '語言', art: '創作' };
const reasons = {
  harassment: '騷擾或不當要求',
  contact: '索取聯絡方式',
  minor: '兒少安全疑慮',
  spam: '垃圾訊息或詐騙',
  threat: '威脅或恐嚇',
};
const note = (s) => el('p', 'echo-note', s);
const stamp = (s) => span('echo-secure', icon('lock-keyhole', 14), s);
const now = () => performance.now();
const waitTime = (s) => Math.floor(s / 60) + ' 分 ' + String(s % 60).padStart(2, '0') + ' 秒';
const friendly = (err, base) =>
  /^LINK_(BUSY|RATE|FORBIDDEN|PROTECTED|GONE)$/.test(err?.code) ? err.message : base;

export function risky(value, anonymous) {
  const text = value.normalize('NFKC').replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '');
  if (
    /(傳|發|传|发|給我|给我|交換|交换).{0,8}(裸照|私密照|驗證碼|验证码)|恐嚇|殺了你|杀了你|約炮|约炮|援交|兒童色情|儿童色情/i.test(
      text,
    )
  )
    return true;
  return (
    anonymous &&
    /https?:|www\.|[^\s.]+\.(?:com|net|org|gg|io|tw|cn|me|app)\b|@|(?:\d[-+().]*){6}|(?:加|交換|交换|給我|给我)(?:line|qq|ig|微信|好友|電話|电话|住址|定位)|(?:我的|你的)(?:住址|電話|电话|手機號|手机号|地址)/i.test(
      text,
    )
  );
}

// One panel, one login generation and one peer. Nothing in this module is
// written to local/session storage or sent to a character, translator or model.
export function mountEcho({ host, L, valid, friend, incoming, exit, bottles, refresh, plan, addContact }) {
  let disposed = false,
    current,
    menu = 0;
  const alive = () => !disposed && valid() && host.isConnected && !L.hidden();
  const put = (...children) => {
    if (alive()) host.replaceChildren(...children.flat(Infinity).filter(Boolean));
  };
  const rpc = (action, args = {}, signal) => L.rpc('echo', { p_action: action, ...args }, signal);
  function stop() {
    if (disposed) return;
    disposed = true;
    menu++;
    current?.dispose();
    current = null;
    host.replaceChildren();
    document.removeEventListener('visibilitychange', hide);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('offline', lost);
    document.removeEventListener('wos:covered', hide);
    document.removeEventListener('wos:hidden', hide);
  }
  const hide = () => {
    stop();
    exit();
  };
  const lost = () => {
    if (current) current.finish('網路已中斷，本機已停止交流。');
  };
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('pagehide', hide);
  window.addEventListener('offline', lost);
  document.addEventListener('wos:covered', hide);
  document.addEventListener('wos:hidden', hide);
  const hero = (glyph, title, desc) =>
    div(
      'echo-hero',
      span('echo-symbol', icon(glyph, 31)),
      div('echo-copy', el('h3', '', title), small(desc)),
    );
  async function home() {
    current?.dispose();
    current = null;
    const version = ++menu;
    put(hero(friend ? 'lock-keyhole' : 'ghost', friend ? '加密私聊' : '匿名交流', '正在確認伺服器權限…'));
    let status;
    try {
      status = await rpc('status');
    } catch {
      if (alive() && menu === version)
        put(note('暫時無法核對權限。沒有建立連線。'), primary('再試一次', home));
      return;
    }
    if (!alive() || menu !== version) return;
    const protectedHere = !!(L.protectedMode() || status.protected);
    const requestReview = async () => {
      const action = status.pending ? 'withdraw' : 'apply';
      try {
        await rpc(action);
        if (!alive() || version !== menu) return;
        await home();
      } catch (e) {
        if (alive()) toast(friendly(e, '暫時無法更新申請，請稍後再試。'));
      }
    };
    const supportedHere = !!globalThis.crypto?.subtle && !!globalThis.crypto?.randomUUID;
    const blocked =
      !supportedHere ||
      (L.protectedMode() && !status.protected) ||
      ((!friend || protectedHere) && !status.eligible);
    const explain = !supportedHere
      ? '此瀏覽器無法建立加密連線，請使用支援 Web Crypto 的 HTTPS 頁面。'
      : L.protectedMode() && !status.protected
        ? '正在保護這個帳號。裝置和雲端的保護狀態不同，暫時無法配對。'
        : '帳號尚未取得有效的同齡群組核驗。核驗由管理方獨立確認，無法自行填寫年齡解鎖。';
    if (friend) {
      const invited = status.invites.includes(friend.id);
      if (incoming && !invited) {
        put(note('已過期或對方已收回邀請。'), primary('返回好友', exit));
        refresh();
        return;
      }
      put(
        hero('lock-keyhole', friend.name, invited ? '邀請你進入加密私聊' : '一對一加密私聊'),
        note(
          '雙方需同時在線。這次私聊與一般聊天分開，離開即結束，不保存紀錄。一般聊天與舊訊息不會自動加密。',
        ),
        blocked
          ? note(explain)
          : primary(
              invited ? '接受加密邀請' : '邀請加密私聊',
              () => begin('friend', protectedHere),
              'lock-keyhole',
            ),
        invited &&
          button('quiet', '拒絕邀請', async () => {
            await rpc('pass', { p_friend: friend.id });
            refresh();
            exit();
          }),
      );
      return;
    }
    let choice = plan?.topic || 'daily';
    const choices = div('echo-choices');
    const choose = () => {
      choices.replaceChildren(
        ...Object.entries(subjects).map(([id, title]) => {
          const b = button('soft' + (choice === id ? ' selected' : ''), title, () => {
            choice = id;
            choose();
            choices.querySelector('[aria-pressed="true"]')?.focus();
          });
          b.setAttribute('aria-pressed', String(choice === id));
          return b;
        }),
      );
    };
    choose();
    put(
      hero(plan?.glyph || 'ghost', plan?.title || '匿名交流', '臨時身分 · 不展示主帳號'),
      stamp('文字與語音採端對端加密'),
      note(
        plan?.note ||
          '只與同一個已核驗同齡群組內、同時選擇相同主題的人配對。平台保留必要的帳號對應以處理檢舉。',
      ),
      plan && note('僅限已核驗的同齡群組。平台會保留處理檢舉必需的帳號對應。'),
      protectedHere && note('保護模式僅允許同齡群組中的雙向好友文字交流。語音已關閉。'),
      blocked
        ? [
            div('echo-rule', icon('shield-check', 22), note(explain)),
            supportedHere &&
              !status.eligible &&
              (!L.protectedMode() || status.protected) && [
                note(
                  status.pending
                    ? '已送出核驗申請。審核前不能配對，申請 14 天後失效。'
                    : '申請只登記帳號與時間，交由管理方審核。請勿透過聊天傳送證件。',
                ),
                status.pending
                  ? button('soft', '撤回核驗申請', requestReview)
                  : primary('申請群組核驗', requestReview, 'shield-check'),
              ],
          ]
        : [
            !plan && el('h3', 'echo-label', '想聊什麼？'),
            !plan && choices,
            note('不要透露真名、學校或聯絡方式。離開視窗即結束交流，對方仍可能自行保存內容。'),
            choice === 'voice' && (!status.voice || protectedHere)
              ? note('此帳號沒有匿名通話權限。可返回選擇文字漫遊。')
              : primary(
                  choice === 'meet' ? '進入加密會話' : '開始配對',
                  () => begin(choice, protectedHere),
                  'users-round',
                ),
          ],
      row('moon', '漂流瓶', '只在本機暫存，不會傳送給他人', bottles),
    );
  }
  async function begin(topic, protectedHere) {
    if (!alive() || current) return;
    const version = ++menu;
    let seat;
    try {
      seat = await newSeat();
    } catch {
      put(note('無法建立加密金鑰，本次沒有加入配對。'), primary('返回', home));
      return;
    }
    if (!alive() || version !== menu) return;
    const ticket = seat.ticket;
    let room = '',
      peer = '',
      first,
      keys,
      cursor = 0,
      ending = false,
      aborted = false;
    let timer,
      clock,
      request,
      chain = Promise.resolve(),
      expiry = now() + 90000,
      lastOK = now();
    let voice,
      intent,
      voiceId = '',
      voiceState = 'idle',
      callDeadline = 0,
      voiceText = '',
      muted = false,
      speaking = false,
      voiceAllowed = false;
    let count = 0,
      closeTimer;
    const anonymous = topic !== 'friend';
    const running = () => !ending && !aborted && alive() && version === menu;
    const ttl = small('等待回應…');
    const waiting = hero(
      anonymous ? 'ghost' : 'lock-keyhole',
      anonymous
        ? topic === 'meet'
          ? '正在等待對方進入'
          : '尋找聊「' + (plan?.title || subjects[topic]) + '」的人'
        : '等待 ' + friend.name + ' 接受',
      '最多等候 90 秒，不會在背景繼續配對',
    );
    const transcript = div('echo-log');
    transcript.setAttribute('role', 'log');
    transcript.setAttribute('aria-label', '本次加密訊息');
    transcript.tabIndex = 0;
    const calls = div('echo-calls');
    const field = input('輸入加密訊息', '', 600);
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.setAttribute('autocorrect', 'off');
    field.setAttribute('autocapitalize', 'off');
    async function sendText(value) {
      if (!running() || !value) return false;
      if (risky(value, anonymous || protectedHere)) return toast('請勿傳送聯絡資料、敏感資訊或騷擾內容。');
      try {
        const packet = await keys.write(value);
        if (!running()) return;
        if ((await exchange('send', { p_tag: packet.tag, p_box: packet.box })) && running()) {
          append(value, true);
          return true;
        }
      } catch {
        if (running()) finish('無法加密訊息，已停止交流。');
      }
      return false;
    }
    const secureInput = form(field, '傳送', async () => {
      const text = field.value.trim();
      if ((await sendText(text)) && field.value.trim() === text) field.value = '';
    });
    const quiz = duet({
      first: () => first,
      send: sendText,
      live: running,
      close: () => {
        ice.open = false;
      },
      focus: () => {
        transcript.scrollTop = transcript.scrollHeight;
        transcript.focus({ preventScroll: true });
      },
    });
    const peerName = () =>
      anonymous ? (first ? '星砂 ' : '雲川 ') + room.slice(0, 4).toUpperCase() : friend.name;
    function append(value, self) {
      const follow = self || transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 66;
      if (!count++) transcript.replaceChildren();
      const hidden = !self && risky(value, anonymous || protectedHere);
      const round = !hidden && quiz.receive(value, self);
      if (round) {
        if (round.node) transcript.append(round.node);
        if (follow) transcript.scrollTop = transcript.scrollHeight;
        return;
      }
      const item = el(
        'p',
        self ? 'echo-self' : hidden ? 'echo-warning' : 'echo-peer',
        hidden ? '本機已隱藏可能含有聯絡資料或騷擾的訊息。可以隨時封鎖並檢舉。' : value,
      );
      item.setAttribute('aria-label', (self ? '我' : peerName()) + '，' + item.textContent);
      transcript.append(item);
      if (follow) transcript.scrollTop = transcript.scrollHeight;
    }
    function stopAudio() {
      const previous = voice;
      voice = null;
      intent = null;
      voiceId = '';
      muted = false;
      voiceText = '';
      speaking = false;
      previous?.stop();
    }
    function clean(signal = true) {
      if (ending) return;
      ending = true;
      clearTimeout(timer);
      clearInterval(clock);
      request?.abort();
      stopAudio();
      quiz.clear();
      transcript.replaceChildren();
      calls.replaceChildren();
      field.value = '';
      seat = null;
      keys = null;
      peer = '';
      if (signal && valid()) rpc('leave', { p_ticket: ticket }).catch(() => {});
      refresh();
    }
    function dispose() {
      aborted = true;
      clearTimeout(closeTimer);
      clean();
    }
    async function safety(kind, reason) {
      if (!alive() || version !== menu) return;
      clean();
      put(note('正在處理…'));
      try {
        await rpc(kind, { p_ticket: ticket, ...(reason ? { p_reason: reason } : {}) });
        if (alive() && version === menu)
          put(
            hero('shield-check', kind === 'report' ? '已檢舉並封鎖' : '已封鎖', '不會再與對方進入加密交流。'),
            primary('完成', exit),
          );
      } catch (error) {
        if (alive() && version === menu)
          put(
            note(friendly(error, '沒有收到伺服器確認，請稍後再試。')),
            button('soft', '重試', () => safety(kind, reason)),
            primary('關閉', exit),
          );
      }
    }
    function report() {
      clean();
      put(
        hero('flag', '檢舉並封鎖', '交流已停止，請選擇原因。'),
        note('檢舉只提交原因與伺服器端的帳號對應，沒有對話明文或錄音。'),
        div(
          'echo-reasons',
          Object.entries(reasons).map(([id, title]) => button('soft', title, () => safety('report', id))),
        ),
        button('quiet', '只封鎖', () => safety('block')),
      );
    }
    const controls = () =>
      div(
        'echo-actions',
        button('quiet', '封鎖', () => safety('block')),
        button('quiet', '檢舉', report),
      );
    function finish(message, signal = true) {
      if (ending) return;
      clean(signal);
      if (!alive() || aborted || version !== menu) return;
      put(
        hero('shield-check', '交流已結束', message),
        note('本機已關閉麥克風並清除本次對話。'),
        room && controls(),
        primary(anonymous ? '返回主題' : '完成', anonymous ? home : exit),
      );
      closeTimer = setTimeout(
        () => {
          if (alive() && version === menu) exit();
        },
        10 * 60 * 1000,
      );
    }
    const games = [
      ['靈魂默契', '用三個詞形容最理想的一天，我們看看有沒有重疊的詞。'],
      ['二選一', '如果今晚有空，想去海邊看星星，還是在家聽雨？'],
      ['故事接龍', '推開書店最後一扇門，裡面竟然是昨天的天空。下一句交給你。'],
      ['表情猜謎', '用三個表情描述你最喜歡的故事，讓我猜猜看。'],
      ['性格拼圖', '到了一個新地方，你會先找地圖，還是跟著好奇心走？'],
      ['匿名問答', '最近發現了什麼有趣的小事？不想答也可以跳過。'],
    ];
    const ice = el(
      'details',
      'echo-details icebreak',
      el('summary', '', icon('sparkles', 15), '破冰小遊戲'),
      quiz.launcher,
      note('下方六個話題會填入草稿，按傳送才交給對方。任何問題都可以跳過。'),
    );
    ice.append(
      div(
        'echo-games',
        games.map(([title, text]) =>
          button('soft', title, () => {
            if (field.value.trim()) return toast('請先送出或清除輸入中的文字。');
            field.value = text;
            ice.open = false;
            field.focus();
          }),
        ),
      ),
    );
    const identity = el('details', 'echo-details echo-identity');
    const common = small('');
    common.hidden = true;
    identity.hidden = true;
    let cardVersion;
    function identityState(state) {
      if (!anonymous) return;
      const people = Array.isArray(state.common)
        ? state.common.map((t) => String(t).replace(/^[a-z]+\/(Q[0-9]+\/)?/, ''))
        : [];
      common.hidden = !people.length;
      if (people.length) common.textContent = '共同興趣 · ' + people.slice(0, 6).join('、');
      const key = JSON.stringify([state.exchange, state.shared, state.proposed, state.card]);
      if (key === cardVersion) return;
      cardVersion = key;
      identity.replaceChildren();
      identity.hidden = true;
      if (!state.exchange || protectedHere || L.protectedMode()) return;
      identity.hidden = false;
      const title = state.card
        ? '已交換名片'
        : state.proposed
          ? '對方想交換名片'
          : state.shared
            ? '等待對方同意'
            : '交換名片';
      const change = () => exchange(state.shared ? 'hide_card' : 'share_card');
      identity.append(
        el('summary', '', icon('contact-round', 15), title),
        note('雙方都同意時，會立即向對方顯示你的聯機暱稱和好友碼。對方可以保存，事後無法收回已看過的資料。'),
      );
      if (state.card?.code) {
        const { nickname, code } = state.card;
        identity.append(el('b', '', nickname + ' · ' + code));
        if (addContact)
          identity.append(
            button('soft', '查看好友申請', () => {
              clean();
              addContact(code);
            }),
          );
      }
      identity.append(
        button(
          'soft',
          state.shared ? (state.card ? '停止展示名片' : '撤回交換意願') : '同意公開暱稱與好友碼',
          change,
        ),
      );
    }
    function showConversation() {
      transcript.append(note('只有本次連線的兩端能閱讀訊息。請勿提供個人資料。'));
      const security = el(
        'details',
        'echo-details',
        el('summary', '', icon('lock-keyhole', 15), '端對端加密 · 查看安全碼'),
        el('code', '', keys.code),
        note('可透過另一個可信管道逐組比對。若不一致請結束交流。首次匿名配對無法驗證真實身分。'),
        note('平台可以得知連線時間與帳號對應。對方仍可截圖或使用其他裝置錄音。'),
      );
      put(
        div(
          'echo-head',
          span('echo-symbol', icon(anonymous ? 'ghost' : 'lock-keyhole', 22)),
          div(
            'echo-copy',
            el('h3', '', peerName()),
            small(anonymous ? (plan?.title || subjects[topic]) + ' · 臨時身分' : '好友加密私聊'),
          ),
          ttl,
        ),
        security,
        common,
        plan?.prompt && note(plan.prompt),
        calls,
        transcript,
        secureInput,
        div('echo-tools', ice, identity),
        div(
          'echo-bottom',
          controls(),
          button('soft', '結束交流', () => finish('你已離開會話。')),
        ),
      );
    }
    function hangup() {
      const nonce = voiceId;
      stopAudio();
      voiceState = 'idle';
      drawCall();
      if (nonce && running()) return exchange('hangup', { p_call: nonce });
    }
    function startVoice(answering) {
      if (!running() || !voiceAllowed || L.protectedMode() || voice) return;
      const requested = voiceId;
      let client;
      try {
        client = prepareVoice({
          valid: () =>
            running() &&
            voice === client &&
            !L.protectedMode() &&
            now() - lastOK < 9000 &&
            now() < callDeadline,
          notice: (msg) => {
            if (!running() || voice !== client) return;
            voiceText = msg;
            speaking = msg === '加密通話中';
            drawCall();
          },
          failed: (msg) => {
            if (running() && voice === client) {
              void hangup();
              toast(msg);
            }
          },
        });
      } catch (error) {
        toast(error.message || '此裝置不能啟用安全語音。');
        return;
      }
      voice = client;
      intent = answering ? 'answer' : 'offer';
      return exchange(answering ? 'answer' : 'offer', answering ? { p_call: requested } : {}).then((ok) => {
        if (!ok && voice === client) {
          stopAudio();
          drawCall();
        }
      });
    }
    const callClock = small('');
    function drawCall() {
      if (!running()) return;
      if (!voiceAllowed || !supported() || L.protectedMode()) {
        calls.replaceChildren(small('本次僅限文字交流'));
        return;
      }
      if (voiceState === 'idle') {
        calls.replaceChildren(
          button('soft', '邀請語音', () => startVoice(false), icon('headphones', 17), '邀請語音'),
          small('雙方同意後才開啟麥克風，聲音可能透露身分。'),
        );
      } else if (voiceState === 'incoming') {
        calls.replaceChildren(
          div('echo-copy', el('b', '', '語音邀請'), small('接聽後將要求麥克風權限，聲音可能透露身分。')),
          button('soft', '拒絕', hangup),
          primary('接聽', () => startVoice(true)),
        );
      } else if (voiceState === 'outgoing') {
        calls.replaceChildren(
          div('echo-copy', el('b', '', '等待對方接聽'), callClock),
          button('soft', '取消邀請', hangup),
        );
      } else {
        calls.replaceChildren(
          div('echo-copy', el('b', '', voiceText || '確認連線中…'), callClock),
          ...(speaking
            ? [
                button('soft', muted ? '開啟麥克風' : '靜音', () => {
                  muted = voice?.mute(!muted);
                  drawCall();
                }),
              ]
            : []),
          button('soft danger', '掛斷', hangup),
        );
      }
    }
    function reconcileCall(state, action) {
      // A poll already in flight must not discard an audio context made by
      // the user's gesture while the invitation is waiting to be submitted.
      if (intent && action !== intent && (action === 'poll' || action === 'send')) return;
      if (intent === action) intent = null;
      const allowed = state.voice === true && !protectedHere && !L.protectedMode();
      const changed = state.nonce !== voiceId || voiceState !== state.call || voiceAllowed !== allowed;
      voiceAllowed = allowed;
      if (
        state.call === 'idle' ||
        state.call === 'incoming' ||
        !allowed ||
        (voiceId && state.nonce !== voiceId)
      )
        stopAudio();
      voiceState = state.call;
      voiceId = state.nonce;
      callDeadline = now() + Math.max(0, state.callTtl) * 1000;
      if (changed) drawCall();
      if (state.call === 'live') {
        if (!voice || !allowed) {
          void hangup();
          return;
        }
        void voice.join(keys, voiceId);
      }
    }
    function tick() {
      if (!running()) return hide();
      const remains = Math.max(0, Math.ceil((expiry - now()) / 1000));
      ttl.textContent = room ? waitTime(remains) : '剩餘 ' + remains + ' 秒';
      if (!remains || now() - lastOK > 13000) return finish(room ? '本次連線已結束。' : '這次未能完成配對。');
      if (L.protectedMode() && !protectedHere) return finish('帳號保護狀態已變更。');
      quiz.refresh();
      if (voiceState !== 'idle') {
        const seconds = Math.max(0, Math.ceil((callDeadline - now()) / 1000));
        callClock.textContent = waitTime(seconds);
        if (!seconds || now() - lastOK > 8500) void hangup();
      }
    }
    async function step(action, params) {
      if (!running()) return false;
      clearTimeout(timer);
      request = new AbortController();
      const latest = request;
      const timeout = setTimeout(() => latest.abort(), 8000);
      try {
        const state = await rpc(
          action,
          { p_ticket: ticket, p_after: cursor, ...(room ? { p_room: room } : {}), ...params },
          latest.signal,
        );
        if (!running()) return false;
        lastOK = now();
        if (state?.state === 'closed') {
          finish(room ? '對方已離開或權限已變更。' : '配對已結束。', false);
          return false;
        }
        expiry = lastOK + (state.ttl + 1) * 1000;
        if (state.state === 'waiting' && !room) {
          tick();
          return true;
        }
        if (state.state !== 'paired' || state.topic !== topic || !state.room) throw new Error();
        if (!keys) {
          const k = await openSession(seat, state);
          if (!running()) return false;
          keys = k;
          seat = null;
          room = state.room;
          peer = state.key;
          first = state.first;
          showConversation();
          refresh();
        } else if (state.room !== room || peer !== state.key || first !== state.first) throw new Error();
        identityState(state);
        reconcileCall(state, action);
        for (const packet of state.messages) {
          if (!Number.isSafeInteger(packet.seq) || packet.seq <= cursor) throw new Error();
          const text = await keys.read(packet);
          if (!running()) return false;
          append(text, false);
          cursor = packet.seq;
        }
        tick();
        return true;
      } catch (err) {
        if (!running()) return false;
        if (err.code === 'LINK_RATE' && action !== 'join' && action !== 'poll') {
          toast(err.message);
          return false;
        }
        if (action === 'answer' && err.code === 'LINK_GONE') {
          stopAudio();
          toast('語音邀請已失效');
          return false;
        }
        finish(
          friendly(err, err.code === 'NET' ? '連線中斷，未傳送的訊息不會補送。' : '無法驗證安全連線。'),
          action !== 'join' || err.code === 'NET',
        );
        return false;
      } finally {
        clearTimeout(timeout);
        if (running())
          timer = setTimeout(
            () => {
              void exchange('poll');
            },
            room ? 1450 : 2200,
          );
      }
    }
    function exchange(action, params = {}) {
      const job = chain.then(() => step(action, params));
      chain = job.catch(() => false);
      return job;
    }
    current = { finish, dispose };
    put(
      waiting,
      div('echo-pulse', span(''), span(''), span('')),
      ttl,
      note('關閉此視窗會取消等待。沒有連線前不會存取麥克風。'),
      primary(anonymous ? '取消配對' : '收回邀請', () => finish('已取消等待。')),
    );
    clock = setInterval(tick, 500);
    await exchange('join', {
      p_topic: topic,
      p_pub: seat.pub,
      ...(friend
        ? { p_friend: friend.id }
        : plan?.meeting
          ? { p_friend: plan.meeting }
          : plan?.planet
            ? { p_reason: plan.planet }
            : {}),
    });
  }
  void home();
  return stop;
}
