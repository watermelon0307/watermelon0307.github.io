import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomInt, randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
import { action, roomFor, view } from "./src/engine.js";
const mime = {
  woff2: "font/woff2",
  txt: "text/plain",
  js: "text/javascript",
  css: "text/css",
  html: "text/html",
  webp: "image/webp",
  mp3: "audio/mpeg",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
};
const server = createServer(async (req, res) => {
  const path = req.url
    .split("?")[0]
    .replace(/^\/vox-party\//, "/")
    .replace(/^\/$/, "/index.html");
  if (path === "/vox-party") {
    res.writeHead(302, { location: "/vox-party/" });
    return res.end();
  }
  if (path === "/api/status") {
    res.setHeader("Cache-Control", "no-store");
    return res.end("vox");
  }
  if (
    /^\/(index.html|sw.js|manifest.webmanifest|(?:public|bundle)\/[\w.-]+)$/.test(
      path,
    ) &&
    mime[path.split(".").pop()]
  ) {
    try {
      const file = await readFile(new URL("." + path, import.meta.url));
      const type = mime[path.split(".").pop()];
      res.setHeader("Content-Type", type);
      if (type === "audio/mpeg") {
        res.setHeader("Accept-Ranges", "bytes");
        const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
        if (match) {
          const start = Number(match[1]),
            end = Math.min(
              file.length - 1,
              match[2] ? Number(match[2]) : file.length - 1,
            );
          if (start > end) {
            res.writeHead(416, { "Content-Range": "bytes */" + file.length });
            return res.end();
          }
          res.writeHead(206, {
            "Content-Range": "bytes " + start + "-" + end + "/" + file.length,
            "Content-Length": end - start + 1,
          });
          return res.end(file.subarray(start, end + 1));
        }
      }
      res.setHeader("Content-Length", file.length);
      return res.end(file);
    } catch {}
  }
  res.writeHead(404);
  res.end();
});
const ws = new WebSocketServer({ server, maxPayload: 1550000, path: "/party" });
const rooms = new Map();
const pending = new WeakSet();
function sendRoom(r) {
  if (!r.players.length) rooms.delete(r.code);
  if (pending.has(r)) return;
  pending.add(r);
  setTimeout(() => {
    pending.delete(r);
    for (const client of ws.clients)
      if (client.room === r && client.readyState === 1)
        client.send(
          JSON.stringify({ id: client.id, room: view(r, client.id) }),
        );
  }, 20);
}
ws.on("connection", (s) => {
  s.on("error", () => s.terminate());
  s.id = randomUUID();
  function leave() {
    let r = s.room;
    if (r) {
      s.room = null;
      action(r, s.id, { type: "leave" });
      sendRoom(r);
    }
  }
  s.on("close", leave);
  s.on("message", (raw) => {
    const error = (msg) => s.send(JSON.stringify({ error: msg }));
    try {
      const m = JSON.parse(raw);
      if (m.type === "leave") return leave();
      if (!s.room) {
        const name =
          String(m.name || "玩家")
            .trim()
            .slice(0, 12) || "玩家";
        if (m.type === "create") {
          let code;
          do {
            code = String(randomInt(100000, 1000000));
          } while (rooms.has(code));
          const c = m.value;
          if ((c.plan?.length || ![0, 3].includes(c.game)) && c.limit !== 8)
            return error("錄音房間上限為 8 人");
          const custom = c.custom;
          if (custom) {
            const valid = (s) =>
              typeof s === "string" && s.trim().length > 0 && s.length <= 180;
            if (
              !valid(custom.title) ||
              c.plan.length ||
              JSON.stringify(custom).length > 16000
            )
              return error("請縮短作品內容");
            if (custom.questions) {
              if (
                c.game !== 3 ||
                !Array.isArray(custom.questions) ||
                custom.questions.length !== c.count ||
                c.count > 50 ||
                c.count < 1 ||
                !custom.questions.every(
                  (q) =>
                    valid(q.q) &&
                    Array.isArray(q.choices) &&
                    q.choices.length === 4 &&
                    q.choices.every(valid),
                )
              )
                return error("無效的題庫");
            } else if (
              c.game !== 1 ||
              !Array.isArray(custom.script) ||
              custom.script.length !== 5 ||
              !custom.script.every(valid) ||
              !Number.isInteger(custom.timing) ||
              custom.timing < 2 ||
              custom.timing > 8
            )
              return error("無效的劇本");
          }
          if (
            (!custom && ![1, 3, 5, 6, 10, 20, 30, 50].includes(c.count)) ||
            ![8, 30, 100].includes(c.limit) ||
            !Array.isArray(c.plan) ||
            c.plan.length > 15 ||
            ![c.game, ...c.plan].every(
              (n) => Number.isInteger(n) && n >= 0 && n <= 5,
            ) ||
            ![0, 1, 2, 3, 4, 5, 6, 7].includes(c.scene)
          )
            return error("房間設定有誤");
          s.room = roomFor(
            {
              custom,
              game: c.game,
              scene: c.scene,
              mode: String(c.mode).slice(0, 12),
              limit: c.limit,
              count: c.count,
              plan: c.plan,
            },
            s.id,
            name,
            code,
          );
          rooms.set(code, s.room);
        } else if (m.type === "join") {
          const r = rooms.get(m.value);
          if (!r) return error("找不到房間，請確認六位數代碼");
          if (!action(r, s.id, { type: "join", value: name }))
            return error("房間已滿或遊戲已開始");
          s.room = r;
        } else return;
      } else if (!action(s.room, s.id, m))
        return error("目前無法操作，請確認遊戲進度");
      sendRoom(s.room);
    } catch {
      error("無法讀取房間資料");
    }
  });
});
server.listen(Number(process.env.PORT) || 3000, "0.0.0.0", () =>
  console.log("VOX PARTY ready"),
);
