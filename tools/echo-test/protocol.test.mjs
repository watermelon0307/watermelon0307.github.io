// Only ephemeral test keys and generated payloads. Requires Node.js >=22.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
import { decodeAudio } from '../../os/social/echo-voice.mjs';

const a = await newSeat(),
  b = await newSeat();
const room = randomUUID();
assert.notEqual(a.ticket, b.ticket);
assert.equal(a.secret.extractable, false);
const { pub } = a;
assert.match(pub, /^B[A-P][A-Za-z0-9_-]{85}$/);
const asA = { room, key: b.pub, topic: 'art', first: true };
const asB = { room, key: a.pub, topic: 'art', first: false };
const left = await openSession(a, asA),
  right = await openSession(b, asB);
assert.equal(left.code, right.code);
await assert.rejects(openSession(a, asB));
const txt = '端到端測試 🦋'.repeat(28);
const first = await left.write(txt);
const second = await left.write(txt);
assert.notEqual(first.box, second.box);
assert(!JSON.stringify(first).includes(txt));
assert.equal(await right.read(first), txt);
await assert.rejects(right.read(first));
await assert.rejects(left.read(first));
await assert.rejects(right.read({ ...second, tag: randomUUID() }));
assert.equal(await right.read(second), txt);
const reply = await right.write('收到了。');
assert.equal(await left.read(reply), '收到了。');
await assert.rejects(left.write('x'.repeat(601)));
const alt = await openSession(a, { ...asA, room: randomUUID() });
assert.notEqual(left.code, alt.code);
await assert.rejects(alt.read(reply));
const wrongTopic = await openSession(a, { ...asA, topic: 'daily' });
await assert.rejects(wrongTopic.read(reply));
console.log(
  'PASS Web Crypto private key isolation, two-way UTF-8, message authentication, replay and room separation',
);
const call = randomUUID();
const alice = await left.audio(call),
  bob = await right.audio(call);
assert.equal(alice.topic, bob.topic);
assert(!alice.topic.includes(call) && !alice.topic.includes(room));
const next = await right.audio(randomUUID());
assert.notEqual(next.topic, alice.topic);
const frame = new Uint8Array(961).fill(255);
frame[0] = 2;
const sealed = await alice.seal(frame);
assert.deepEqual(await bob.open(sealed), frame);
await assert.rejects(bob.open(sealed));
await assert.rejects(next.open(sealed));
await assert.rejects(alice.open(sealed));
const voice = await bob.seal(Uint8Array.of(1));
assert.deepEqual(await alice.open(voice), Uint8Array.of(1));
await assert.rejects(bob.seal(new Uint8Array(962)));
assert(decodeAudio(frame).every((x) => x === 0));
console.log(
  'PASS bidirectional voice frames, per-call separation, authenticated sequence, bounded audio payload and silence',
);
