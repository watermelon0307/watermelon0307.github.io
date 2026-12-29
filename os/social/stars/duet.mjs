// A co-operative icebreaker inside an existing ECHO conversation. The only
// transport is the ordinary encrypted text endpoint. Earlier clients see a
// readable question or answer. No per-user scores, timers or transcripts are
// stored after the conversation. No incoming text is used as markup.
import { el, div, span, small, button, icon, toast } from '../ui.mjs';

const questions = [
  ['給今天的天空配個聲音，你會選？', '海浪', '風鈴'],
  ['一起寫故事，第一幕從哪裡開始？', '漂浮的書店', '夜行列車'],
  ['有一段空白的午後，想做什麼？', '出門散步', '在家創作'],
  ['在遊戲裡開一間店，你要賣什麼？', '雲朵麵包', '星星種子'],
  ['學一個新技能，你喜歡怎麼開始？', '邊試邊學', '先看教學'],
  ['想在哪裡聽一場不插電演出？', '屋頂花園', '老戲院'],
  ['一段旅程中，你最想留下什麼？', '拍一張照片', '寫一封信'],
  ['新世界的第一位夥伴是？', '會說話的貓', '迷路的機器人'],
  ['週末的小小儀式，你偏愛？', '做早餐', '泡一杯茶'],
  ['看故事時你喜歡哪種結尾？', '留一點懸念', '圓滿收尾'],
  ['遇到喜歡的作品，通常怎麼做？', '找人聊聊', '自己再看一次'],
  ['想一起完成哪件小事？', '寫一段故事', '畫一張地圖'],
];
const summary = (q) => q[0] + ' ' + q[1] + '／' + q[2];
const reply = (q, n) => (n === 0 ? '這題先跳過' : '我選「' + q[n] + '」');
const caption = (id) => '【默契題・' + id + '】';
const role = (first) => (first ? '日' : '月');
// An opaque label for matching UI replies only. Do not use as a key or token.
const makeId = (first) =>
  role(first) +
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => String.fromCharCode(65 + (n % 26))).join('');
export function duet({ first, send, live, close, focus }) {
  const cases = new Map();
  let slot = Math.floor(Math.random() * questions.length),
    sending = false;
  const sheet = div('echo-quiz-preview');
  const start = button(
    'soft',
    '雙人默契題',
    () => {
      sheet.hidden = !sheet.hidden;
      draw();
      if (!sheet.hidden) sheet.scrollIntoView({ block: 'nearest' });
    },
    icon('gamepad-2', 16),
    '雙人默契題',
  );
  sheet.hidden = true;
  const launcher = div('echo-quiz-launch', start, sheet);
  const next = () => {
    slot = (slot + 1) % questions.length;
    draw();
  };
  const now = () => performance.now();
  function draw() {
    start.setAttribute('aria-expanded', String(!sheet.hidden));
    if (sheet.hidden) return;
    const q = questions[slot];
    sheet.replaceChildren(
      el('b', '', q[0]),
      small(q[1] + '　／　' + q[2]),
      small('按「傳送題目」才會送出。雙方都能跳過。點選答案即以加密訊息送給對方，舊版會直接顯示文字。'),
      div(
        'echo-quiz-choices',
        button('quiet', '換一題', () => {
          if (!sending) next();
        }),
        button('soft', '傳送題目', async () => {
          if (!live() || sending) return;
          if ([...cases.values()].some((r) => r.self && !r.done)) {
            toast('你已發起一題，先回答或跳過吧。');
            return;
          }
          sending = true;
          try {
            if (!(await send(caption(makeId(first())) + summary(q))) || !live()) return;
            sheet.hidden = true;
            close();
            next();
            focus();
          } finally {
            sending = false;
          }
        }),
      ),
    );
  }
  function paint(r) {
    const { q, card } = r;
    const head = div(
      'echo-quiz-title',
      icon('sparkles', 15),
      span('', r.self ? '我出的默契題' : '對方的默契題'),
    );
    const prompt = el('b', '', q[0]);
    if (r.done) {
      const [x, y] = r.answers;
      if (x && y) {
        card.replaceChildren(
          head,
          prompt,
          el('b', 'echo-quiz-result', x === y ? '不約而同！' : '兩種不同的選擇'),
          div('echo-quiz-pair', span('', '我 · ' + q[x]), span('', '對方 · ' + q[y])),
        );
      } else card.replaceChildren(head, prompt, small(r.done));
      return;
    }
    const decide = async (n) => {
      if (!live() || r.sending || r.done || (r.answers[0] && n)) return;
      r.sending = true;
      paint(r);
      try {
        await send(caption(r.id) + reply(q, n));
      } finally {
        r.sending = false;
        if (live()) paint(r);
      }
    };
    const mine = r.answers[0];
    card.replaceChildren(head, prompt);
    if (r.sending) card.append(small('正在送出…'));
    else {
      if (!mine)
        card.append(
          div(
            'echo-quiz-choices',
            [1, 2].map((n) => button('soft', '選擇 ' + q[n], () => decide(n), q[n])),
          ),
        );
      card.append(
        div(
          'echo-quiz-title',
          small(
            mine
              ? '我選了「' + q[mine] + '」，等對方作答'
              : r.answers[1]
                ? '對方已回答，換你了'
                : '點選即送出加密答案',
          ),
          button('quiet', '跳過這題', () => decide(0)),
        ),
      );
    }
  }
  function receive(value, self) {
    const m = /^【默契題・([日月][A-Z]{10})】(.+)$/.exec(value);
    if (!m) return;
    const [, id, text] = m;
    const r = cases.get(id);
    if (!r) {
      const q = questions.find((item) => summary(item) === text);
      if (!q || id[0] !== role(self ? first() : !first())) return;
      // Only one live request per participant. A legacy or unrelated message
      // still falls through to the normal safe text renderer.
      if ([...cases.values()].some((test) => test.self === self && !test.done)) return;
      const item = { q, self, id, started: now(), card: div('echo-quiz'), answers: [null, null] };
      item.card.setAttribute('role', 'group');
      item.card.setAttribute('aria-label', q[0]);
      cases.set(id, item);
      paint(item);
      return { node: item.card };
    }
    const n = [0, 1, 2].find((i) => text === reply(r.q, i));
    if (n == null) return;
    const i = self ? 0 : 1;
    if (r.done || (r.answers[i] && n)) return {};
    if (!n) r.done = self ? '你跳過了這題' : '對方跳過了這題';
    else {
      r.answers[i] = n;
      if (r.answers.every(Boolean)) r.done = '已作答';
    }
    paint(r);
    return {};
  }
  return {
    launcher,
    receive,
    refresh() {
      for (const r of cases.values())
        if (!r.done && now() - r.started > 120000) {
          r.done = '這題已結束';
          paint(r);
        }
    },
    clear() {
      cases.clear();
      sheet.replaceChildren();
      launcher.replaceChildren();
    },
  };
}
