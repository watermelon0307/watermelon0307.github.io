import { action, roomFor, view } from "./src/engine.js";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { spawn } from "node:child_process";
import { once } from "node:events";
const config = {
  game: 0,
  scene: 0,
  mode: "經典模式",
  limit: 100,
  count: 10,
  plan: [],
};
function game(mode, game = 0) {
  const r = roomFor({ ...config, mode, game }, "a", "測試", "000000");
  assert(action(r, "b", { type: "join", value: "乙" }));
  assert(!action(r, "b", { type: "start" }));
  assert(!action(r, "a", { type: "start" }));
  action(r, "b", { type: "ready" });
  action(r, "a", { type: "start" });
  return r;
}
const fast = game("極速搶答");
assert(action(fast, "a", { type: "answer", value: fast.question }));
assert.equal(view(fast, "b").players[0].answer, -1);
assert(!action(fast, "a", { type: "answer", value: fast.question }));
action(fast, "b", { type: "answer", value: fast.question });
assert.deepEqual(
  fast.players.map((p) => p.score),
  [200, 175],
);
const survival = game("生存模式");
for (let i = 0; i < 3; i++) {
  for (const id of ["a", "b"])
    action(survival, id, {
      type: "answer",
      value: survival.options.find((n) => n !== survival.question),
    });
  action(survival, "a", { type: "next" });
}
assert.equal(survival.phase, "results");
const daily = game("每日挑戰");
assert.deepEqual(daily.deck, game("每日挑戰").deck);
const dub = game("經典模式", 1),
  clip = "data:audio/webm;base64,QQ==";
assert(action(dub, "a", { type: "clip", value: clip }));
assert.equal(view(dub, "b").players[0].clip, "hidden");
assert(!action(dub, "b", { type: "show" }));
action(dub, "a", { type: "leave" });
assert.equal(dub.host, "b");
const relay = game("經典模式", 4);
assert(!action(relay, "b", { type: "clip", value: clip }));
action(relay, "a", { type: "clip", value: clip });
assert.equal(view(relay, "b").players[0].clip, clip);
console.log("Game rules and blind recording visibility OK");
const port = 3220,
  server = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: port },
  });
const clients = [];
async function client() {
  const s = new WebSocket("ws://127.0.0.1:" + port + "/party");
  clients.push(s);
  s.on("message", (data) => {
    const m = JSON.parse(data);
    s.state = m.room;
    s.error = m.error;
  });
  await once(s, "open");
  return s;
}
const send = (s, type, value) =>
  s.send(JSON.stringify({ type, value, name: "測試" + clients.indexOf(s) }));
async function until(test) {
  const deadline = Date.now() + 45000;
  while (!test()) {
    if (Date.now() > deadline) throw Error("Room timeout");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
try {
  await once(server.stdout, "data");
  const a = await client();
  send(a, "create", config);
  await until(() => a.state);
  const guests = await Promise.all(Array.from({ length: 99 }, client));
  for (const s of guests) send(s, "join", a.state.code);
  await until(() => clients.every((s) => s.state?.players.length === 100));
  for (const s of guests) send(s, "ready");
  await until(() => a.state.players.slice(1).every((p) => p.ready));
  send(a, "start");
  await until(() => clients.every((s) => s.state.phase === "quiz"));
  clients.forEach((s) => send(s, "answer", s.state.question));
  await until(() =>
    clients.every(
      (s) => s.state.reveal && s.state.players.every((p) => p.score === 100),
    ),
  );
  console.log(
    "100 local WebSocket clients joined, readied and received identical scores for one quiz question",
  );
} finally {
  for (const s of clients) s.close();
  server.kill();
}
