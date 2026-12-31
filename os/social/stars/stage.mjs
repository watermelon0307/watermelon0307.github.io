import { el, div, span, small, action, icon, input, primary, button, toast, form } from '../ui.mjs';
import { titleOf } from './catalog.mjs';
import { newSeat } from '../echo-keys.mjs';
import { prepareStageVoice } from './stage-voice.mjs';
import { note, card, bar, grid, tag, stamp, portrait, worldOf, empty, quiet, soft, selected } from './ui.mjs';

const names = [
  '月白',
  '晚星',
  '小島',
  '銀河',
  '水母',
  '風鈴',
  '霧川',
  '晨曦',
  '雲朵',
  '星茶',
  '微光',
  '深藍',
];
const name = (id) =>
  names[parseInt(id.slice(0, 2), 16) % names.length] + ' · ' + id.slice(2, 6).toUpperCase();
const pretty = (seconds) =>
  [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
const reasons = [
  ['harassment', '騷擾或霸凌'],
  ['contact', '索取或公開個人資料'],
  ['minor', '未成年人安全'],
  ['spam', '廣告或詐騙'],
  ['threat', '威脅或危險行為'],
];

export async function connect(ctx, call, op, data, kinds) {
  const { main, L, close, sheet, valid } = ctx;
  const permitted = () => valid() && !ctx.paused && !L.protectedMode();
  if (!permitted()) return;
  let stopped = false,
    own,
    state,
    media,
    music,
    next,
    tick,
    asked = false,
    joined = false,
    waiting = false;
  let turn = 0,
    serial = Promise.resolve(),
    lastPaint = '',
    lastText = '',
    stampTime,
    elapsed = 0,
    grantTime;
  const live = () => !stopped && permitted();
  const known = new Set();
  const stage = div('st-content st-stage'),
    header = ctx.heading('語音房間');
  const title = el('h2'),
    info = div('st-bar'),
    badge = small('連線中…'),
    clock = tag(''),
    seats = div('st-seats');
  const actions = div('st-stage-actions'),
    people = div('st-content'),
    extras = div('st-content');
  const stream = div('st-stream'),
    composer = input('送出房間訊息', '', 180),
    meter = span('st-focus');
  stream.setAttribute('role', 'log');
  stream.setAttribute('aria-label', '房間聊天');
  const leaveRpc = () => {
    if (asked && own) L.rpc('stage', { p_action: 'leave', p_ticket: own.ticket }).catch(() => {});
  };
  function stop() {
    if (stopped) return;
    stopped = true;
    ++turn;
    clearTimeout(next);
    clearInterval(tick);
    music?.dispose();
    music = null;
    media?.changed();
    media?.stop();
    leaveRpc();
  }
  function finish(text = '已離開語音房間。') {
    stop();
    if (!valid()) return;
    close();
    const box = empty('語音已結束', text, primary('回到房間列表', ctx.refreshPage, 'headphones'));
    if (known.size)
      box.append(
        quiet(
          '檢舉或封鎖同場成員',
          () => {
            sheet('選擇同場成員', [
              note('提供短期在場紀錄，不含錄音。'),
              ...Array.from(known, (id) => soft(name(id), () => safety(id))),
            ]);
          },
          'flag',
        ),
      );
    main.replaceChildren(ctx.heading('語音房間'), box);
  }
  function safety(id) {
    const submit = async (reason) => {
      if (!valid() || !known.has(id)) return;
      const result = await L.rpc('stage', {
        p_action: reason ? 'report' : 'block',
        p_ticket: own.ticket,
        p_peer: id,
        p_data: { reason },
      });
      if (!result.blocked) throw new Error('未能完成，請重試。');
      known.delete(id);
      finish(reason ? '已提交檢舉並封鎖對方。' : '已封鎖對方。');
    };
    sheet(name(id), [
      div(
        'st-content',
        note('封鎖會中止同場交流。選擇原因會一併檢舉，只提交在場紀錄與原因。'),
        soft('只封鎖', () => submit(), 'ban'),
        ...reasons.map(([id, label]) => quiet('檢舉並封鎖 · ' + label, () => submit(id), 'flag')),
      ),
    ]);
  }
  const mediaLabel = () =>
    !media.ready
      ? '正在連接加密語音…'
      : media.active
        ? '麥克風開啟中'
        : waiting
          ? '正在確認麥克風…'
          : '正在收聽 · 麥克風關閉';
  function updateClock() {
    if (!state || !live()) return;
    elapsed = Date.parse(state.now) + (performance.now() - stampTime);
    const to = (target) => Math.max(0, Math.ceil((Date.parse(target) - elapsed) / 1000));
    if (!to(state.ends)) return finish('房間時間已到。');
    clock.textContent = '剩餘 ' + pretty(to(state.ends));
    badge.textContent = mediaLabel();
    if (state.kind === 'study')
      meter.textContent =
        state.focusUntil && to(state.focusUntil) ? '自習中 · ' + pretty(to(state.focusUntil)) : '準備自習';
    if (waiting && performance.now() - grantTime > 25000) void off().catch(() => finish());
  }
  const self = () => state.members.find((m) => m.id === state.self);
  const member = (id) => state.members.find((m) => m.id === id);
  function schedule(ms = 2000) {
    clearTimeout(next);
    if (!live() || !joined) return;
    next = setTimeout(() => void command('poll').catch(() => finish('房間更新中斷，已關閉麥克風。')), ms);
  }
  function command(action, p_data = {}, p_peer = null) {
    clearTimeout(next);
    const work = serial.then(async () => {
      if (!live() || !joined) return false;
      const fresh = await call(action, { p_ticket: own.ticket, p_data, p_peer });
      if (!live()) return false;
      if (fresh.error) {
        toast(fresh.error);
        return false;
      }
      if (fresh.state !== 'active') return finish('房間已關閉或你已離開。');
      const muted = !!self()?.mic;
      state = fresh;
      stampTime = performance.now();
      if (muted && !self()?.mic) {
        ++turn;
        waiting = false;
      }
      await media.refresh(own, state);
      if (!live()) return false;
      if (action !== 'poll') media.changed();
      draw();
      return true;
    });
    serial = work.catch(() => {}).finally(schedule);
    return work;
  }
  async function off() {
    ++turn;
    waiting = false;
    media.silence();
    draw(true);
    await command('mic', { enabled: false });
  }
  async function on() {
    if (!live() || !media.ready || waiting || media.active || !self()?.seat || self().held) return;
    const token = ++turn;
    waiting = true;
    grantTime = performance.now();
    close();
    draw(true);
    try {
      const ok = await command('mic', { enabled: true });
      if (token !== turn || !live()) return;
      if (!ok || !self()?.mic) {
        waiting = false;
        draw(true);
        return;
      }
      const enabled = await media.capture();
      if (token !== turn || !live()) return;
      waiting = false;
      if (!enabled) {
        await off();
        toast('沒有取得麥克風權限，繼續收聽。');
      } else draw(true);
    } catch {
      if (live()) finish('無法確認收音權限，已停止語音。');
    }
  }
  function control(id) {
    if (!live() || id === state.self || !known.has(id)) return;
    const p = member(id);
    const act = (key) => {
      close();
      return command(key, {}, id);
    };
    const check = media.compare(id);
    const options = div('st-content');
    if (p) {
      options.append(
        stamp('lock-keyhole', '語音核對碼'),
        el('b', 'st-fingerprint', check || '尚未連線'),
        note('只在其他可信管道核對時，才可確認對方的加密連線。請勿分享帳號或聯絡方式。'),
        soft(
          media.muted(id) ? '恢復收聽' : '只對我靜音',
          () => {
            media.mute(id, !media.muted(id));
            close();
            draw(true);
          },
          'headphones',
        ),
      );
      if (self().seat === 1) {
        if (p.requested)
          options.append(
            grid(
              primary('同意上麥', () => act('approve')),
              soft('拒絕', () => act('reject')),
            ),
          );
        if (p.seat)
          options.append(
            grid(
              soft(p.held ? '解除禁麥' : '禁麥', () => act(p.held ? 'unlock' : 'mute')),
              soft('請下麥', () => act('remove')),
            ),
          );
        options.append(
          quiet(
            '移出房間',
            () => ctx.ask('移出房間', '本次房間關閉前，對方將無法再次加入。', '確認移出', () => act('kick')),
            'log-out',
          ),
        );
      }
    }
    options.append(quiet('檢舉或封鎖', () => safety(id), 'flag'));
    sheet(name(id), [options]);
  }
  function draw(force = false) {
    if (!live() || !state) return;
    updateClock();
    const messages = state.chat;
    const mine = self();
    const key =
      state.members.map((m) => [m.id, m.seat, m.held, m.mic, m.requested].join('|')).join(',') +
      JSON.stringify([state.tally, state.choice, state.focusUntil, media.active, media.ready, waiting]);
    const msgKey = messages.at(-1)?.id || '-';
    if (msgKey !== lastText) {
      const bottom = stream.scrollHeight - stream.clientHeight - stream.scrollTop < 70;
      lastText = msgKey;
      stream.replaceChildren(
        ...(messages.length
          ? messages.map((m) => {
              const label = m.actor === state.self ? '我' : name(m.actor);
              return div(
                'st-line',
                button('quiet', label, () => control(m.actor), label),
                span('', m.kind === 'roll' ? '擲出了 ' + m.text + ' 點' : m.text),
              );
            })
          : [note('還沒有留言。聊聊今天的主題吧。')]),
      );
      if (bottom || messages.at(-1)?.actor === state.self) stream.scrollTop = stream.scrollHeight;
    }
    if (!force && lastPaint === key) return;
    lastPaint = key;
    const host = mine.seat === 1;
    for (const m of state.members) if (m.id !== state.self) known.add(m.id);
    info.replaceChildren(
      stamp(state.kind === 'radio' ? 'radio' : state.kind === 'sing' ? 'music-2' : 'headphones', kinds[state.kind]),
      tag(state.members.length + ' 人在場'),
      span('grow'),
      clock,
    );
    seats.replaceChildren(
      ...Array.from({ length: state.size }, (_, i) => {
        const m = state.members.find((p) => p.seat === i + 1);
        if (!m) return div('st-seat vacant', span('st-empty-seat', icon('plus', 16)), small('空麥位'));
        const own = m === mine,
          n = Number.parseInt(m.id.slice(0, 2), 16);
        const label = own ? '我' : name(m.id);
        const role = i === 0 ? '主持人' : '嘉賓';
        const voice = media.muted(m.id)
          ? '已靜音'
          : m.held
            ? '禁麥中'
            : m.mic && (!own || media.active)
              ? '開麥'
              : '關麥';
        const items = [portrait(n % 12, n % 6), el('b', '', label), small(role + ' · ' + voice)];
        const cls = 'st-seat' + (voice === '開麥' ? ' speaking' : '');
        return own ? div(cls, items) : button(cls, label, () => control(m.id), items);
      }),
    );
    const queue = state.members.filter((m) => m.requested);
    const list = state.members.filter((m) => !m.seat && !m.requested);
    people.replaceChildren();
    for (const [label, parts] of [
      ['申請上麥', queue],
      ['觀眾席', list],
    ]) {
      if (parts.length)
        people.append(
          bar(
            tag(label + ' ' + parts.length),
            ...parts.map((m) =>
              m === mine
                ? span('', '我')
                : quiet(name(m.id), () => control(m.id), m.requested ? 'audio-lines' : 'headphones'),
            ),
          ),
        );
    }
    const tools = [];
    if (mine.seat) {
      if (media.active || waiting) tools.push(primary(waiting ? '取消開麥' : '關閉麥克風', off, 'x'));
      else if (mine.held) tools.push(tag('主持人已禁麥'));
      else if (media.ready)
        tools.push(
          primary(
            '開啟麥克風',
            () =>
              sheet('開啟麥克風？', [
                div(
                  'st-content',
                  note('在場成員與之後加入的聽眾都能聽見你的聲音。請勿公開真名、位置或聯絡方式。'),
                  primary('同意並開麥', on, 'audio-lines'),
                ),
              ]),
            'audio-lines',
          ),
        );
      if (!host)
        tools.push(
          quiet('下麥', () => {
            ++turn;
            waiting = false;
            media.silence();
            return command('release');
          }),
        );
    } else
      tools.push(
        mine.requested
          ? soft('取消上麥申請', () => command('cancel'))
          : primary('申請上麥', () => command('request'), 'audio-lines'),
      );
    tools.push(quiet(host ? '關閉房間' : '離開', () => finish(), 'log-out'));
    actions.replaceChildren(...tools);
    if (state.kind === 'sing' && music) {
      if (!music.panel.isConnected) extras.replaceChildren(music.panel);
      music.sync();
      return;
    }
    extras.replaceChildren();
    if (state.kind === 'study') {
      const running = state.focusUntil && Date.parse(state.focusUntil) > elapsed;
      extras.append(
        bar(
          meter,
          host &&
            soft(
              running ? '結束自習' : '一起自習 25 分鐘',
              () => command('study', { enabled: !running }),
              'notebook-pen',
            ),
        ),
      );
    }
    if (['game', 'trpg'].includes(state.kind))
      extras.append(soft('故事骰 · D20', () => command('roll'), 'gamepad-2'));
    if (state.kind === 'debate')
      extras.append(
        bar(
          ...['正方', '反方'].map((l, i) =>
            selected(l + ' ' + state.tally[i], state.choice === i + 1, () =>
              command('vote', { choice: i + 1 }),
            ),
          ),
        ),
      );
  }
  function layout() {
    title.textContent = state.title;
    const volume = el('input');
    volume.type = 'range';
    volume.min = 0;
    volume.max = 100;
    volume.value = 80;
    volume.setAttribute('aria-label', '收聽音量');
    volume.oninput = () => media.volume(+volume.value / 100);
    const settings = () =>
      sheet('收聽與隱私', [
        div(
          'st-content',
          note('收聽音量'),
          volume,
          stamp('lock-keyhole', '語音端對端加密'),
          note(
            '點成員可檢視雙方核對碼、個別靜音或檢舉。語音不錄製，請勿轉播。房間文字可供平台審核。切換到背景會自動離開。',
          ),
        ),
      ]);
    const text = form(composer, '送出', async () => {
      const value = composer.value.trim();
      if (!value) return;
      if (await command('chat', { text: value })) if (composer.value.trim() === value) composer.value = '';
    });
    stage.replaceChildren(
      div(
        'st-stage-top',
        info,
        title,
        small(
          [worldOf(ctx, state.world).name, state.tag && titleOf(state.tag), name(state.self) + ' 是你']
            .filter(Boolean)
            .join(' · '),
        ),
        seats,
        people,
      ),
      div(
        'st-box st-controls-stage',
        bar(badge, span('grow'), action('sliders-horizontal', '收聽與隱私', settings)),
        actions,
      ),
      extras,
      card(bar(stamp('message-circle', '聊天室'), span('grow'), small('房間文字可供審核')), stream, text),
    );
    main.replaceChildren(header, stage);
    draw(true);
  }
  media = prepareStageVoice({
    valid: live,
    notice: () => draw(true),
    fail: finish,
    wake: () => schedule(180),
  });
  ctx.lifecycle({ dispose: stop, pause: () => finish('切換到背景，已主動關閉語音。') });
  close();
  main.replaceChildren(
    header,
    empty('連接語音房間', '正在確認收聽權限，麥克風尚未開啟。', soft('取消', ctx.refreshPage)),
  );
  ctx.workspace.scrollTop = 0;
  try {
    own = await newSeat();
    if (!live()) return;
    asked = true;
    const reply = await call(op, { p_ticket: own.ticket, p_pub: own.pub, p_data: data });
    if (!live()) return;
    if (reply.state !== 'active') return finish(reply.error || '無法加入，請稍後再試。');
    state = reply;
    stampTime = performance.now();
    await media.join(own, state);
    if (!live()) return;
    joined = true;
    layout();
    if (state.kind === 'sing') {
      // Loading the singing mixer never delays the join/heartbeat or takes
      // the microphone away from the stage's permission lifecycle.
      import('./stage-ktv.mjs').then(({ karaoke }) => {
        if (!live() || !media.mixer) return;
        music = karaoke({ sheet, close, valid: live }, media.mixer);
        draw(true);
      }).catch(() => {
        if (live()) extras.replaceChildren(note('無法載入伴奏，仍可輪流清唱。'));
      });
    }
    tick = setInterval(updateClock, 500);
    schedule();
  } catch (e) {
    if (live()) finish(e.message || '無法開啟語音。');
  }
}
