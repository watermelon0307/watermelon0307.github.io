// GitHub Pages has no server process. An open host tab runs the same room
// engine as server.mjs. Realtime carries discovery and per-peer boxed data.
import nacl from "tweetnacl";
import { action, roomFor, view } from "./engine.js";
import type { Config, Room } from "./data";

type PublicConfig = { supabaseUrl: string; supabasePublishableKey: string };
type Event = { type: string; value?: unknown };
type Options = {
  endpoint: string;
  config: Config;
  name: string;
  joinCode: string;
  pinnedHost: string;
  update: (id: string, room: Room) => void;
  error: (s: string) => void;
  disconnected: (s: string) => void;
};
export type HostedRoom = { send: (event: Event) => void; close: () => void };
export async function deploymentEndpoint() {
  if (
    location.hostname !== "watermelon0307.github.io" ||
    location.protocol !== "https:"
  )
    return "";
  const tag = document.createElement("script");
  tag.src = "/yowen-auth-config.js";
  await new Promise<void>((resolve, reject) => {
    tag.onload = () => resolve();
    tag.onerror = reject;
    document.head.appendChild(tag);
  });
  const cfg = (window as Window & { YOWEN_AUTH_CONFIG?: PublicConfig })
    .YOWEN_AUTH_CONFIG;
  if (!cfg || !cfg.supabasePublishableKey?.startsWith("sb_publishable_"))
    return "";
  const url = new URL("/realtime/v1/websocket", cfg.supabaseUrl);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co"))
    return "";
  url.protocol = "wss:";
  url.searchParams.set("apikey", cfg.supabasePublishableKey);
  url.searchParams.set("vsn", "1.0.0");
  return url.href;
}
const encode = (a: Uint8Array) => {
  let s = "";
  for (let i = 0; i < a.length; i += 16384)
    s += String.fromCharCode(...a.subarray(i, i + 16384));
  return btoa(s);
};
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = new TextEncoder(),
  text = new TextDecoder();
const validKey = (s: unknown): s is string =>
  typeof s === "string" && /^[A-Za-z0-9+/]{43}=$/.test(s);
const blocked = "無法連接好友房，請檢查網路或改用單人遊玩。";
const lost = "好友房連線已中斷，請重新加入。";
const ended = "房主已離開，好友房已關閉。";

export function connectHosted(opt: Options): HostedRoom {
  const host = !opt.joinCode;
  const code =
    opt.joinCode ||
    String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const topic = "realtime:vox-party-v1-" + code;
  const keys = nacl.box.keyPair();
  const id = encode(keys.publicKey);
  let leader = host ? id : "";
  let closed = false,
    started = false,
    subscribed = false,
    serial = 0,
    seq = 0;
  const room = host
    ? roomFor({ ...opt.config, limit: 8, hosted: true }, id, opt.name, code)
    : null;
  const socket = new WebSocket(opt.endpoint);
  const peers = new Map<string, number>();
  const last = new Map<string, number>();
  const pending = new Map<
    string,
    { number: number; data: string[]; length: number }
  >();
  let lastServer = Date.now(),
    lastHost = lastServer;
  let startTimer = 0,
    frame = 0;
  const deadline = window.setTimeout(
    () =>
      end(
        subscribed && !host
          ? "找不到房間，請確認六位數代碼和房主連線。"
          : blocked,
      ),
    15000,
  );
  const interval = window.setInterval(() => {
    const now = Date.now();
    if (now - lastServer > 65000) return end(lost);
    wire("heartbeat", {}, "phoenix");
    if (!started) return;
    if (room) {
      for (const [peer, time] of peers) {
        if (now - time > 65000) guest(peer, { type: "leave" });
        else seal(peer, { type: "keep" });
      }
    } else if (now - lastHost > 65000) end(ended);
    else seal(leader, { type: "keep" });
  }, 18000);
  function wire(event: string, payload: object, channel = topic) {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(
        JSON.stringify({
          topic: channel,
          event,
          payload,
          ref: String(++serial),
        }),
      );
  }
  function broadcast(payload: object) {
    wire("broadcast", {
      type: "broadcast",
      event: "party",
      payload: { ...payload, from: id },
    });
  }
  function seal(to: string, body: object) {
    if (!validKey(to)) return;
    // Split application data before boxing so no large recording is sent as
    // a single Realtime event. Each recipient has a different key pair.
    const content = JSON.stringify(body);
    const n = Math.ceil(content.length / 105000);
    const number = ++seq;
    for (let part = 0; part < n; part++) {
      const nonce = nacl.randomBytes(nacl.box.nonceLength);
      const msg = utf8.encode(
        JSON.stringify({
          number,
          part,
          n,
          s: content.slice(part * 105000, (part + 1) * 105000),
        }),
      );
      const cipher = nacl.box(msg, nonce, decode(to), keys.secretKey);
      broadcast({ to, nonce: encode(nonce), cipher: encode(cipher) });
    }
  }
  function end(reason = "") {
    if (closed) return;
    closed = true;
    clearTimeout(deadline);
    clearTimeout(startTimer);
    clearTimeout(frame);
    clearInterval(interval);
    window.removeEventListener("pagehide", close);
    socket.close();
    pending.clear();
    peers.clear();
    last.clear();
    if (reason) opt.disconnected(reason);
  }
  function close() {
    if (closed) return;
    if (room) {
      for (const peer of peers.keys()) seal(peer, { type: "end" });
    } else if (leader) seal(leader, { type: "leave" });
    end();
  }
  function publish() {
    if (!room || closed) return;
    clearTimeout(frame);
    frame = window.setTimeout(() => {
      for (const key of peers.keys())
        seal(key, { type: "state", room: view(room, key) });
    }, 100);
    opt.update(id, view(room, id) as Room);
  }
  function guest(peer: string, event: Event) {
    if (!room) return;
    if (event.type === "join") {
      if (peers.has(peer)) return;
      const name =
        typeof event.value === "string" ? event.value.trim().slice(0, 12) : "";
      if (!name || !action(room, peer, { type: "join", value: name })) {
        seal(peer, { type: "full" });
        return;
      }
      peers.set(peer, Date.now());
      publish();
      return;
    }
    if (!peers.has(peer)) return;
    peers.set(peer, Date.now());
    if (event.type === "keep") return;
    if (!action(room, peer, { type: event.type, value: event.value })) {
      seal(peer, { type: "invalid" });
      return;
    }
    if (event.type === "leave") {
      peers.delete(peer);
      pending.delete(peer);
    }
    publish();
  }
  function receive(data: {
    from: string;
    to?: string;
    request?: string;
    nonce?: string;
    cipher?: string;
  }) {
    const peer = data.from;
    if (!validKey(peer) || peer === id) return;
    if (data.request === "find" && host) {
      broadcast({ request: "found", to: peer });
      return;
    }
    if (data.to !== id) return;
    if (data.request === "found") {
      if (host) {
        end("房號已被使用，請再建立一次房間。");
        return;
      }
      if (!leader && (!opt.pinnedHost || opt.pinnedHost === peer)) {
        leader = peer;
        seal(peer, { type: "join", value: opt.name });
      }
      return;
    }
    if (!host && leader !== peer) return;
    if (
      !data.cipher ||
      data.cipher.length > 230000 ||
      data.nonce?.length !== 32
    )
      return;
    const plain = nacl.box.open(
      decode(data.cipher),
      decode(data.nonce),
      decode(peer),
      keys.secretKey,
    );
    if (!plain) return;
    const { number, part, n, s } = JSON.parse(text.decode(plain));
    if (
      !Number.isSafeInteger(number) ||
      number <= (last.get(peer) || 0) ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > (host ? 16 : 120) ||
      typeof s !== "string" ||
      s.length > 105000
    )
      return;
    if (host && !peers.has(peer) && (n !== 1 || s.length > 256)) return;
    if (part === 0) pending.set(peer, { number, data: [], length: n });
    const buffer = pending.get(peer);
    if (
      !buffer ||
      buffer.number !== number ||
      buffer.length !== n ||
      part !== buffer.data.length
    )
      return;
    buffer.data.push(s);
    if (buffer.data.length < n) return;
    pending.delete(peer);
    const event = JSON.parse(buffer.data.join(""));
    if (typeof event?.type !== "string") return;
    if (last.size >= 128 && !last.has(peer)) return;
    last.set(peer, number);
    if (host) {
      guest(peer, event);
      return;
    }
    lastHost = Date.now();
    if (event.type === "end") end(ended);
    if (event.type === "full") end("房間已滿或遊戲已開始。");
    if (event.type === "invalid") opt.error("目前無法操作，請確認遊戲進度。");
    if (
      event.type === "state" &&
      event.room?.host === leader &&
      event.room.code === code
    ) {
      if (!event.room.players.some((p: { id: string }) => p.id === id)) return;
      started = true;
      clearTimeout(deadline);
      opt.update(id, event.room);
    }
  }
  socket.onopen = () =>
    wire("phx_join", {
      config: {
        private: false,
        broadcast: { ack: false, self: false },
        presence: { enabled: false },
      },
    });
  socket.onmessage = (e) => {
    if (closed) return;
    try {
      const msg = JSON.parse(e.data);
      lastServer = Date.now();
      if (msg.topic !== topic) return;
      if (
        msg.event === "phx_error" ||
        msg.event === "phx_close" ||
        msg.payload?.status === "error"
      ) {
        end(started ? lost : blocked);
        return;
      }
      if (
        msg.event === "phx_reply" &&
        msg.payload?.status === "ok" &&
        !subscribed
      ) {
        subscribed = true;
        broadcast({ request: "find" });
        if (host)
          startTimer = window.setTimeout(() => {
            if (closed) return;
            started = true;
            clearTimeout(deadline);
            publish();
          }, 750);
        else
          startTimer = window.setTimeout(() => {
            if (!leader) broadcast({ request: "find" });
          }, 3000);
      }
      if (msg.event === "broadcast" && msg.payload.event === "party")
        receive(msg.payload.payload);
    } catch {
      /* Ignore malformed or unauthenticated packets. */
    }
  };
  socket.onclose = () => end(started ? lost : blocked);
  socket.onerror = () => end(started ? lost : blocked);
  window.addEventListener("pagehide", close);
  return {
    close,
    send(event) {
      if (!started || closed) return;
      if (room) {
        if (action(room, id, { type: event.type, value: event.value }))
          publish();
        else opt.error("目前無法操作，請確認遊戲進度。");
      } else seal(leader, event);
    },
  };
}
