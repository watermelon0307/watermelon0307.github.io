"""Real loopback socket tests. Install requirements-bridge.txt before running."""

import asyncio
import json
import math
import socket
import unittest

try:
    from websockets.asyncio.client import connect
    from websockets.exceptions import ConnectionClosedError, InvalidStatus

    import oc_bridge as bridge
except ModuleNotFoundError:
    bridge = None


@unittest.skipUnless(bridge, "Optional bridge dependencies are not installed")
class BridgeTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.relay = bridge.StudioRelay("localtest")
        server = await self.enterAsyncContext(
            bridge.serve(
                self.relay.handle,
                "127.0.0.1",
                0,
                origins=bridge.DEFAULT_ORIGINS,
                compression=None,
            )
        )
        self.url = "ws://127.0.0.1:" + str(server.sockets[0].getsockname()[1])

    async def join(self, role):
        ws = await self.enterAsyncContext(
            connect(self.url, origin="https://watermelon0307.github.io", proxy=None)
        )
        await ws.send(
            json.dumps(
                {"type": "hello", "token": "localtest", "role": role, "version": 1}
            )
        )
        self.assertEqual(
            json.loads(await asyncio.wait_for(ws.recv(), 2)),
            {"type": "ready", "version": 1},
        )
        return ws

    async def test_auth_and_origin(self):
        with self.assertRaises(InvalidStatus):
            await connect(self.url, origin="https://example.invalid", proxy=None)
        ws = await self.enterAsyncContext(connect(self.url, proxy=None))
        await ws.send(
            json.dumps(
                {"type": "hello", "role": "output", "token": "wrong", "version": 1}
            )
        )
        with self.assertRaises(ConnectionClosedError):
            await ws.recv()
        self.assertEqual(ws.close_code, 1008)
        for ip in ["0.0.0.0", "192.168.0.5", "8.8.8.8"]:
            with self.assertRaises(ValueError):
                bridge.check_bind(ip, None, None)
        bridge.check_bind("127.0.0.1", None, None)

    async def test_arkit_packet_and_loss(self):
        destination = await self.join("input")
        source = await self.join("source")
        await source.send(
            json.dumps(
                {
                    "type": "arkit",
                    "blendShapes": {"mouthSmileRight": 0.63, "jawOpen": 1.3},
                    "angles": [6, 11, -2],
                    "position": [0, 2, 0],
                    "camera": "should not be sent",
                    "landmarks": [1, 2, 3],
                }
            )
        )
        msg = json.loads(await asyncio.wait_for(destination.recv(), 2))
        self.assertEqual(
            msg,
            {
                "type": "arkit",
                "scores": {"mouthSmileRight": 0.63, "jawOpen": 1},
                "angles": [6, 11, -2],
                "position": [0, 2, 0],
            },
        )
        await source.close()
        self.assertFalse(
            json.loads(await asyncio.wait_for(destination.recv(), 2))["tracked"]
        )

    async def test_browser_to_unity_osc_and_vmc(self):
        loop = asyncio.get_running_loop()
        received = []
        for mode in ("osc", "vmc"):
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            self.addCleanup(s.close)
            s.bind((bridge.LOCAL, 0))
            s.setblocking(False)
            received.append(s)
            sender, _ = await loop.create_datagram_endpoint(
                asyncio.DatagramProtocol, remote_addr=s.getsockname()
            )
            self.addCleanup(sender.close)
            self.relay.outputs.append((sender, mode))
        destination = await self.join("viewer")
        sender = await self.join("output")
        sample = {
            "type": "avatar",
            "version": 1,
            "camera": 1,
            "bones": [
                {
                    "name": "head",
                    "rotation": [0, math.sin(0.15), 0, math.cos(0.15)],
                    "position": [1, 2, 3],
                }
            ],
            "expressions": [{"name": "blinkLeft", "weight": 0.82}],
        }
        await sender.send(json.dumps(sample))
        data = json.loads(await asyncio.wait_for(destination.recv(), 2))
        self.assertNotIn("camera", data)
        self.assertEqual(data["expressions"], sample["expressions"])
        packets = [
            await asyncio.wait_for(loop.sock_recv(s, 16384), 2) for s in received
        ]
        addresses = [
            [m.message.address for m in bridge.osc_packet.OscPacket(p).messages]
            for p in packets
        ]
        self.assertEqual(addresses[0], ["/oc/bone", "/oc/expression", "/oc/apply"])
        self.assertEqual(
            addresses[1][-3:],
            ["/VMC/Ext/Bone/Pos", "/VMC/Ext/Blend/Val", "/VMC/Ext/Blend/Apply"],
        )
        reply = await self.join("input")
        transport, _ = await loop.create_datagram_endpoint(
            lambda: bridge.OscInput(self.relay.face), local_addr=(bridge.LOCAL, 0)
        )
        self.addCleanup(transport.close)
        dst = transport.get_extra_info("sockname")
        await loop.sock_sendto(received[0], packets[1], dst)
        vmc = json.loads(await asyncio.wait_for(reply.recv(), 2))
        self.assertAlmostEqual(vmc["scores"]["blinkLeft"], 0.82, places=4)
        self.assertAlmostEqual(vmc["angles"][1], math.degrees(0.30), places=4)
        self.assertEqual(vmc["position"], [100, 200, 300])
        osc = bridge.osc_message_builder.OscMessageBuilder(
            address="/oc/face/eyeBlinkRight"
        )
        osc.add_arg(0.94)
        await loop.sock_sendto(received[0], osc.build().dgram, dst)
        msg = json.loads(await asyncio.wait_for(reply.recv(), 2))
        self.assertEqual(msg["type"], "osc")
        self.assertAlmostEqual(msg["scores"]["eyeBlinkRight"], 0.94, places=4)
        await sender.close()
        self.assertEqual(
            json.loads(await asyncio.wait_for(destination.recv(), 2))["type"], "stopped"
        )


if __name__ == "__main__":
    unittest.main()
