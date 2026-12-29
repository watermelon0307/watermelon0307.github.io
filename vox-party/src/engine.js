const shuffle = (a, random = Math.random) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const player = (id, name, role) => ({
  id,
  name,
  role,
  lives: 3,
  score: 0,
  ready: false,
});
export function roomFor(config, host, name, code) {
  const r = {
    ...config,
    host,
    code,
    players: [player(host, name, 0)],
    phase: "ready",
    index: 0,
    round: 0,
    serial: 0,
  };
  if (r.plan.length) r.game = r.plan[0];
  return r;
}
function reset(r) {
  for (const p of r.players) {
    delete p.clip;
    delete p.answer;
    delete p.vote;
    delete p.order;
    delete p.gain;
  }
}
function next(r) {
  reset(r);
  r.serial++;
  r.reveal = false;
  r.paused = false;
  if (r.game === 0 || r.game === 3) {
    r.phase = "quiz";
    const custom = r.custom?.questions;
    const pool = Array.from(
      { length: custom?.length || (r.game === 0 ? 10 : 6) },
      (_, i) => i + (r.game === 3 && !custom ? 10 : 0),
    );
    let seed = Math.floor(Date.now() / 86400000) * 1000 + r.index;
    const random =
      r.mode === "每日挑戰"
        ? () =>
            (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        : Math.random;
    if (r.index === 0 || !r.deck.length) r.deck = shuffle(pool, random);
    r.question = r.deck.pop();
    r.options = custom
      ? shuffle([0, 1, 2, 3])
      : shuffle(
          [
            r.question,
            ...shuffle(
              pool.filter((i) => i !== r.question),
              random,
            ).slice(0, 3),
          ],
          random,
        );
  } else r.phase = "record";
}
export function action(r, id, { type, value }) {
  const p = r.players.find((p) => p.id === id),
    h = id === r.host;
  if (
    type === "join" &&
    !p &&
    (r.phase === "ready" || (r.phase === "quiz" && r.allowJoin)) &&
    r.players.length < r.limit
  ) {
    r.players.push(player(id, value, r.players.length % 2));
    return true;
  }
  if (!p) return false;
  if (type === "leave") {
    r.players = r.players.filter((x) => x !== p);
    if (h) r.host = r.players[0]?.id;
    return true;
  }
  if (h && type === "admission" && r.phase === "quiz")
    r.allowJoin = !r.allowJoin;
  else if (h && type === "adjust" && [-100, 100].includes(value?.amount)) {
    const t = r.players.find((x) => x.id === value.id);
    if (t) t.score += value.amount;
  } else if (h && type === "lobby") {
    reset(r);
    r.phase = "ready";
    r.allowJoin = false;
    r.players.forEach((t) => {
      t.ready = false;
      t.score = 0;
      t.lives = 3;
    });
    r.index = 0;
    r.round = 0;
    r.game = r.plan[0] ?? r.game;
  } else if (r.phase === "ready") {
    if (type === "ready") p.ready = !p.ready;
    else if (type === "role" && [0, 1].includes(value)) p.role = value;
    else if (
      h &&
      type === "start" &&
      r.players.every((t) => t.ready || t === p)
    )
      next(r);
    else return false;
  } else if (r.phase === "quiz") {
    if (
      type === "answer" &&
      p.lives > 0 &&
      !r.reveal &&
      !r.paused &&
      p.answer === undefined &&
      r.options.includes(value)
    ) {
      p.order = r.players.filter((t) => t.answer === value).length;
      p.answer = value;
      if (r.players.every((t) => !t.lives || t.answer !== undefined)) reveal(r);
    } else if (h && type === "reveal" && !r.reveal) reveal(r);
    else if (h && type === "pause" && !r.reveal) r.paused = !r.paused;
    else if (h && type === "replay" && !r.reveal) {
      r.paused = false;
      r.serial++;
    } else if (h && type === "next") {
      if (++r.index >= r.count || r.players.every((t) => !t.lives))
        r.phase = "results";
      else next(r);
    } else return false;
  } else if (
    r.phase === "record" &&
    type === "clip" &&
    !p.clip &&
    typeof value === "string" &&
    value.length < 1500000 &&
    /^data:audio\/[\w.-]+(;codecs=[\w.-]+)?;base64,[A-Za-z0-9+/=]+$/.test(value)
  ) {
    if (r.game === 4 && r.players.find((t) => !t.clip) !== p) return false;
    p.clip = value;
  } else if (
    h &&
    r.phase === "record" &&
    type === "show" &&
    r.players.some((t) => t.clip)
  ) {
    r.phase = "show";
    r.serial++;
  } else if (h && r.phase === "show" && type === "vote") r.phase = "vote";
  else if (
    r.phase === "vote" &&
    type === "pick" &&
    !p.vote &&
    r.players.some((t) => t.clip && t.id === value)
  )
    p.vote = value;
  else if (h && r.phase === "vote" && type === "finish") {
    for (const t of r.players)
      t.score += 100 * r.players.filter((a) => a.vote === t.id).length;
    r.phase = "results";
  } else if (
    h &&
    r.phase === "results" &&
    type === "continue" &&
    r.round + 1 < r.plan.length
  ) {
    r.game = r.plan[++r.round];
    r.index = 0;
    next(r);
  } else return false;
  return true;
}
function reveal(r) {
  r.reveal = true;
  r.paused = false;
  for (const t of r.players) {
    if (!t.lives) continue;
    if (t.answer === (r.custom?.questions ? 0 : r.question)) {
      t.gain = r.mode === "極速搶答" ? Math.max(100, 200 - t.order * 25) : 100;
      t.score += t.gain;
    } else if (r.mode === "生存模式") t.lives--;
  }
}
export function view(r, id) {
  const { deck, ...state } = r;
  return {
    ...state,
    players: r.players.map((p, i) => ({
      ...p,
      answer:
        r.phase === "quiz" && !r.reveal && p.answer !== undefined && p.id !== id
          ? -1
          : p.answer,
      order: undefined,
      clip:
        r.phase !== "show" &&
        p.id !== id &&
        !(r.phase === "record" && r.game === 4 && r.players[i + 1]?.id === id)
          ? p.clip
            ? "hidden"
            : undefined
          : p.clip,
    })),
  };
}
