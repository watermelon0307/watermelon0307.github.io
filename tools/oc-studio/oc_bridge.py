"""OC Studio local relay for facial data and avatar motion. No camera access."""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import ipaddress
import json
import math
import re
import secrets
import ssl
import time
from collections import defaultdict

from pythonosc import osc_bundle_builder, osc_message_builder, osc_packet
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

LOCAL = "127.0.0.1"
DEFAULT_ORIGINS = [
    None,
    "https://watermelon0307.github.io",
    re.compile(r"https?://(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?"),
]
ROLES = {"source", "input", "output", "viewer"}
MAX_FRAME = 256 * 1024


def valid(n):
    return (
        isinstance(n, (float, int))
        and not isinstance(n, bool)
        and math.isfinite(n)
        and abs(n) < 1e6
    )


def vector(v, n):
    return isinstance(v, (list, tuple)) and len(v) == n and all(valid(f) for f in v)


def named(key):
    return (
        isinstance(key, str)
        and 0 < len(key) <= 96
        and not any(ord(c) < 32 for c in key)
    )


def face_frame(d):
    if not isinstance(d, dict) or d.get("type") not in ("arkit", "face", "osc", "vmc"):
        return
    value = {"type": d["type"]}
    if d.get("tracked") is False:
        return {**value, "tracked": False}
    scores = d.get("scores", d.get("blendShapes"))
    if isinstance(scores, dict):
        value["scores"] = {
            key: min(1, max(0, s))
            for key, s in list(scores.items())[:128]
            if named(key) and valid(s)
        }
    for prop in ("position", "angles"):
        if vector(d.get(prop), 3):
            value[prop] = list(d[prop])
    if valid(d.get("quality")):
        value["quality"] = min(1, max(0, d["quality"]))
    if value.get("scores") or "angles" in value or "position" in value:
        return value


def avatar_frame(d):
    if not isinstance(d, dict) or d.get("type") != "avatar" or d.get("version") != 1:
        return
    if not all(isinstance(d.get(k), list) for k in ("bones", "expressions")):
        return
    bones = []
    weights = []
    for b in d["bones"][:300]:
        if (
            not isinstance(b, dict)
            or not named(b.get("name"))
            or not vector(b.get("rotation"), 4)
            or not vector(b.get("position"), 3)
        ):
            continue
        item = {key: b[key] for key in ("name", "rotation", "position")}
        if vector(b.get("delta"), 4):
            item["delta"] = b["delta"]
        if vector(b.get("offset"), 3):
            item["offset"] = b["offset"]
        bones.append(item)
    for s in d["expressions"][:440]:
        if isinstance(s, dict) and named(s.get("name")) and valid(s.get("weight")):
            weights.append({"name": s["name"], "weight": min(1, max(0, s["weight"]))})
    if not bones and not weights:
        return
    return {
        "type": "avatar",
        "version": 1,
        "time": time.monotonic() * 1000,
        "bones": bones,
        "expressions": weights,
    }


def to_angles(q):
    # VMC carries Unity local XYZW. Flip Z handedness to get Three.js ZYX.
    x, y, z, w = -q[0], -q[1], q[2], q[3]
    norm = sum(t * t for t in q)
    if not 0.5 <= norm <= 1.5:
        return None
    return [
        math.degrees(r)
        for r in (
            math.atan2(2 * (w * x + y * z), norm - 2 * (x * x + y * y)),
            math.asin(min(1, max(-1, 2 * (w * y - z * x) / norm))),
            math.atan2(2 * (w * z + x * y), norm - 2 * (y * y + z * z)),
        )
    ]


def unity_name(n):
    if re.match(r"^(left|right)ThumbProximal$", n):
        n = n.replace("Proximal", "Intermediate")
    return n[0].upper() + n[1:].replace("ThumbMetacarpal", "ThumbProximal")


class OscInput(asyncio.DatagramProtocol):
    def __init__(self, deliver):
        self.send = deliver
        self.reset()

    def reset(self):
        self.scores = {}
        self.values = {}
        self.last = 0
        self.pending = None
        self.kind = "osc"

    def connection_lost(self, exc):
        if self.pending:
            self.pending.cancel()
        self.reset()

    def forward(self):
        self.pending = None
        data = face_frame({"type": self.kind, "scores": self.scores, **self.values})
        if data:
            self.send(data)

    def add(self, name, v):
        if name in ("Blink", "BLINK", "blink"):
            name = "blink"
        if name in ("Joy", "JOY"):
            name = "happy"
        if name in ("A", "a"):
            name = "aa"
        if name in ("U", "u"):
            name = "ou"
        if name in ("Blink_L", "blink_l"):
            name = "blinkLeft"
        if name in ("Blink_R", "blink_r"):
            name = "blinkRight"
        if (
            not named(name)
            or not valid(v)
            or (name not in self.scores and len(self.scores) >= 128)
        ):
            return False
        self.scores[name] = v
        return True

    def datagram_received(self, data, addr):
        if addr[0] != LOCAL or len(data) > 32768:
            return
        try:
            messages = osc_packet.OscPacket(data).messages
        except (
            ValueError,
            TypeError,
            IndexError,
            osc_packet.ParseError,
            RecursionError,
        ):
            return
        if len(messages) > 512:
            return
        now = time.monotonic()
        if now - self.last > 0.4:
            self.scores = {}
            self.values = {}
        touched = False
        flush = False
        for item in messages:
            msg = item.message
            a, v = msg.address, msg.params
            if a == "/VMC/Ext/Blend/Val" and len(v) == 2:
                self.kind = "vmc"
                touched = self.add(*v) or touched
            elif a == "/VMC/Ext/Blend/Apply":
                flush = True
            elif (
                a == "/VMC/Ext/Bone/Pos"
                and len(v) == 8
                and v[0] == "Head"
                and vector(v[1:], 7)
            ):
                angles = to_angles(v[4:])
                if angles is None:
                    continue
                self.values.update(
                    angles=angles, position=[100 * v[1], 100 * v[2], -100 * v[3]]
                )
                self.kind = "vmc"
                touched = True
            elif a in ("/oc/angles", "/oc/position") and vector(v, 3):
                self.kind = "osc"
                self.values[a.split("/")[-1]] = v
                touched = True
            elif (a.startswith(("/oc/face/", "/avatar/parameters/"))) and len(v) == 1:
                self.kind = "osc"
                touched = self.add(a.split("/")[-1], v[0]) or touched
            elif a == "/oc/tracked" and len(v) == 1 and v[0] == 0:
                if self.pending:
                    self.pending.cancel()
                self.reset()
                self.send({"type": "osc", "tracked": False})
                return
        if touched:
            self.last = now
        if flush and (touched or self.pending):
            if self.pending:
                self.pending.cancel()
            self.forward()
        elif touched and self.pending is None:
            self.pending = asyncio.get_running_loop().call_later(0.012, self.forward)


def to_osc(p, vmc):
    """Emit bounded UDP bundles. A Blend/Apply message commits a whole pose."""
    messages = []

    def osc(path, *args):
        m = osc_message_builder.OscMessageBuilder(address=path)
        for v in args:
            m.add_arg(v)
        messages.append(m.build())

    if vmc:
        osc("/VMC/Ext/OK", 1)
        osc("/VMC/Ext/T", float(p["time"] / 1000 % 86400))
    for bone in p["bones"]:
        x, y, z = (float(v) for v in bone["position"])
        a, b, c, w = (float(v) for v in bone["rotation"])
        if vmc:
            osc("/VMC/Ext/Bone/Pos", unity_name(bone["name"]), x, y, -z, -a, -b, c, w)
        else:
            osc("/oc/bone", bone["name"], x, y, z, a, b, c, w)
    for shape in p["expressions"]:
        osc(
            "/VMC/Ext/Blend/Val" if vmc else "/oc/expression",
            shape["name"],
            float(shape["weight"]),
        )
    osc("/VMC/Ext/Blend/Apply" if vmc else "/oc/apply")
    bundle = osc_bundle_builder.OscBundleBuilder(osc_bundle_builder.IMMEDIATELY)
    used = 16
    for m in messages:
        if used + m.size + 4 > 1200:
            yield bundle.build().dgram
            bundle = osc_bundle_builder.OscBundleBuilder(osc_bundle_builder.IMMEDIATELY)
            used = 16
        bundle.add_content(m)
        used += m.size + 4
    yield bundle.build().dgram


class StudioRelay:
    # The regular OSC / VMC relay does not accept hand-landmark streams.
    # Only the local desktop reader can opt in to this capability.
    desktop_hands = False
    exclusive_input = False

    def __init__(self, token):
        self.token = token
        self.outputs = []
        self.listeners = defaultdict(set)
        self.writers = set()

    def publish(self, role, packet):
        wire = json.dumps(
            packet, separators=(",", ":"), allow_nan=False, ensure_ascii=False
        )
        for q in self.listeners[role]:
            if q.full():
                q.get_nowait()
            q.put_nowait(wire)

    def face(self, packet):
        self.publish("input", packet)

    def avatar(self, packet):
        self.publish("viewer", packet)
        for transport, mode in self.outputs:
            for message in to_osc(packet, mode == "vmc"):
                transport.sendto(message)

    async def listen(self, ws, role):
        q = asyncio.Queue(maxsize=1)
        self.listeners[role].add(q)
        closed = asyncio.create_task(ws.wait_closed())
        get = None
        try:
            while True:
                get = asyncio.create_task(q.get())
                await asyncio.wait({get, closed}, return_when=asyncio.FIRST_COMPLETED)
                if closed.done():
                    return
                await ws.send(get.result())
        finally:
            self.listeners[role].discard(q)
            if get and not get.done():
                get.cancel()
            closed.cancel()

    async def handle(self, ws):
        try:
            async with asyncio.timeout(6):
                hello = json.loads(await ws.recv())
            role = hello.get("role") if isinstance(hello, dict) else None
            if (
                not isinstance(role, str)
                or role not in ROLES
                or hello.get("type") != "hello"
                or hello.get("version") != 1
                or not secrets.compare_digest(
                    str(hello.get("token", "")).encode(), self.token.encode()
                )
            ):
                await ws.close(1008, "Authentication failed")
                return
            if role in self.writers:
                await ws.close(1013, "Source already in use")
                return
            if role in ("input", "viewer"):
                handshake = {"type": "ready", "version": 1}
                exclusive = role == "input" and self.exclusive_input
                if role == "input":
                    # Agree on the exact mode before opening a camera or file.
                    if hello.get("hands", False) is not self.desktop_hands:
                        if self.desktop_hands:
                            await ws.close(4406, "Choose desktop face and hands")
                        else:
                            await ws.close(4404, "Hands are not enabled")
                        return
                    if self.desktop_hands:
                        handshake["hands"] = True
                if exclusive:
                    self.writers.add(role)
                try:
                    await ws.send(json.dumps(handshake, separators=(",", ":")))
                    await self.listen(ws, role)
                finally:
                    if exclusive:
                        self.writers.discard(role)
                return
            self.writers.add(role)
            try:
                await ws.send('{"type":"ready","version":1}')
                last = 0
                async for raw in ws:
                    now = time.monotonic()
                    if now - last < 1 / 125:
                        continue
                    data = json.loads(raw)
                    p = face_frame(data) if role == "source" else avatar_frame(data)
                    if p:
                        if role == "source":
                            self.face(p)
                        else:
                            self.avatar(p)
                        last = now
            finally:
                self.writers.discard(role)
                if role == "source":
                    self.face({"type": "face", "tracked": False})
                else:
                    self.publish("viewer", {"type": "stopped", "version": 1})
        except (ConnectionClosed, TimeoutError):
            return
        except (UnicodeError, TypeError, ValueError, RecursionError, OverflowError):
            await ws.close(1007, "Invalid message")


def check_bind(addr, cert, key):
    address = ipaddress.IPv4Address(addr)
    if address.is_loopback:
        return
    ranges = ["10.0.0.0/8", "192.168.0.0/16", "172.16.0.0/12"]
    if not any(address in ipaddress.ip_network(n) for n in ranges) or not (
        cert and key
    ):
        raise ValueError(
            "非本機連線需指定私人網路的 IPv4 位址與受信任的 TLS 憑證和私鑰。"
        )


async def run(args, service=None):
    check_bind(args.host, args.cert, args.key)
    if args.osc_in and args.osc_in in (args.osc_out, args.vmc_out):
        raise ValueError("OSC 輸入與輸出不可使用相同連接埠")
    ctx = None
    if args.cert or args.key:
        if not args.cert or not args.key:
            raise ValueError("請同時提供憑證與私鑰")
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(args.cert, args.key)
    if service is None:
        service = StudioRelay(secrets.token_urlsafe(20))
    loop = asyncio.get_running_loop()
    async with contextlib.AsyncExitStack() as stack:
        if args.osc_in:
            receiver, _ = await loop.create_datagram_endpoint(
                lambda: OscInput(service.face), local_addr=(LOCAL, args.osc_in)
            )
            stack.callback(receiver.close)
        for port, kind in [(args.osc_out, "osc"), (args.vmc_out, "vmc")]:
            if not port:
                continue
            sender, _ = await loop.create_datagram_endpoint(
                asyncio.DatagramProtocol, remote_addr=(LOCAL, port)
            )
            stack.callback(sender.close)
            service.outputs.append((sender, kind))
        web = await stack.enter_async_context(
            serve(
                service.handle,
                args.host,
                args.port,
                origins=[*DEFAULT_ORIGINS, *args.origin],
                ssl=ctx,
                compression=None,
                max_size=MAX_FRAME,
                max_queue=4,
                close_timeout=2,
            )
        )
        print(
            ("wss" if ctx else "ws")
            + f"://{args.host}:{web.sockets[0].getsockname()[1]}",
            flush=True,
        )
        print("本次連線碼", service.token, flush=True)
        print(
            getattr(service, "prompt", "只轉送追蹤與角色動作資料，按 Ctrl+C 結束。"),
            flush=True,
        )
        await asyncio.Future()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default=LOCAL)
    parser.add_argument("--port", type=int, default=39541)
    parser.add_argument(
        "--origin", action="append", default=[], help="Add one trusted browser origin"
    )
    parser.add_argument("--cert")
    parser.add_argument("--key")
    for flag in ("--osc-in", "--osc-out", "--vmc-out"):
        parser.add_argument(flag, type=int, default=0)
    args = parser.parse_args()
    try:
        asyncio.run(run(args))
    except KeyboardInterrupt:
        pass
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
