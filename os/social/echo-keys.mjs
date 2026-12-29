// Only Web Crypto primitives. New, non-exportable private key per seat; no
// dependency on profile keys, chat history, device backups or a server secret.
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const bad = () => new Error('無法驗證這次加密連線，已停止交流。');
const check = (ok) => {
  if (!ok) throw bad();
};
const id = (value) =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
const encode = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
function decode(value, max) {
  check(typeof value === 'string' && value.length <= max && /^[a-zA-Z0-9_-]+$/.test(value));
  const bytes = Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );
  check(encode(bytes) === value);
  return bytes;
}
const ec = { name: 'ECDH', namedCurve: 'P-256' };
export async function newSeat() {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.randomUUID)
    throw new Error('請用支援安全加密的瀏覽器，透過 HTTPS 開啟餘溫。');
  const pair = await crypto.subtle.generateKey(ec, false, ['deriveBits']);
  const pub = encode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  return { pub, secret: pair.privateKey, ticket: crypto.randomUUID() };
}
export async function openSession(own, state) {
  const { first, room, topic, key } = state;
  check(
    typeof first === 'boolean' &&
      id(room) &&
      [
        'friend',
        'daily',
        'gaming',
        'anime',
        'language',
        'art',
        'soul',
        'same',
        'study',
        'music',
        'today',
        'voice',
        'planet',
        'meet',
        'party',
      ].includes(topic),
  );
  check(key !== own.pub);
  const peer = decode(key, 87);
  check(peer.length === 65 && peer[0] === 4);
  const other = await crypto.subtle.importKey('raw', peer, ec, false, []);
  const pair = first ? [own.pub, key] : [key, own.pub];
  const binding = encoder.encode(JSON.stringify(['warmth-echo', 1, room, topic, ...pair]));
  const salt = new Uint8Array(await crypto.subtle.digest('SHA-256', binding));
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: other }, own.secret, 256),
  );
  let root;
  try {
    root = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey', 'deriveBits']);
  } finally {
    bits.fill(0);
  }
  const params = (name) => ({
    name: 'HKDF',
    salt,
    hash: 'SHA-256',
    info: encoder.encode('warmth-echo/v1/' + name),
  });
  const direction = first ? 'a' : 'b',
    reverse = first ? 'b' : 'a';
  async function channel(name) {
    const keyFor = (role, usage) =>
      crypto.subtle.deriveKey(params(name + '/' + role), root, { name: 'AES-GCM', length: 256 }, false, [
        usage,
      ]);
    const [send, receive] = await Promise.all([keyFor(direction, 'encrypt'), keyFor(reverse, 'decrypt')]);
    const algorithm = (iv, tag) => ({
      name: 'AES-GCM',
      iv,
      tagLength: 128,
      additionalData: encoder.encode(JSON.stringify([1, room, name, tag])),
    });
    return {
      async seal(bytes, tag) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const result = await crypto.subtle.encrypt(algorithm(iv, tag), send, bytes);
        const box = new Uint8Array(iv.byteLength + result.byteLength);
        box.set(iv);
        box.set(new Uint8Array(result), iv.byteLength);
        return 'E1.' + encode(box);
      },
      async open(packet, tag) {
        check(typeof packet === 'string' && packet.startsWith('E1.'));
        const box = decode(packet.slice(3), 4093);
        check(box.byteLength >= 29);
        return new Uint8Array(
          await crypto.subtle.decrypt(algorithm(box.subarray(0, 12), tag), receive, box.subarray(12)),
        );
      },
    };
  }
  const text = await channel('text');
  // This fingerprint is for independent comparison. The relay alone cannot
  // attest to the other person's real identity or authenticate a first meeting.
  const code = Array.from(salt.slice(0, 12), (v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
    .match(/.{4}/g)
    .join(' ');
  const seen = new Set();
  return {
    code,
    async write(value) {
      check(typeof value === 'string' && value.trim() && value.length <= 600);
      const data = encoder.encode(value);
      // Hide exact text length in 256-byte buckets.
      const frame = new Uint8Array(Math.ceil((data.length + 2) / 256) * 256);
      new DataView(frame.buffer).setUint16(0, data.byteLength);
      frame.set(data, 2);
      data.fill(0);
      const tag = crypto.randomUUID();
      try {
        return { tag, box: await text.seal(frame, tag) };
      } finally {
        frame.fill(0);
      }
    },
    async read({ tag, box }) {
      check(id(tag) && !seen.has(tag) && seen.size < 400);
      const frame = await text.open(box, tag);
      try {
        const n = new DataView(frame.buffer).getUint16(0);
        check(frame.length === Math.ceil((n + 2) / 256) * 256 && n > 0 && n <= frame.length - 2);
        const value = decoder.decode(frame.subarray(2, n + 2));
        check(value.length <= 600 && !seen.has(tag));
        seen.add(tag);
        return value;
      } finally {
        frame.fill(0);
      }
    },
    async audio(nonce) {
      check(id(nonce));
      // No user, room, credential or client identity in the broadcast topic.
      const label = 'voice/' + nonce;
      const rendezvous = encode(
        new Uint8Array(await crypto.subtle.deriveBits(params(label + '/channel'), root, 256)),
      );
      const pipe = await channel(label);
      let sent = 0,
        received = 0;
      return {
        topic: 'realtime:warmth-echo-v1-' + rendezvous,
        async seal(frame) {
          check(frame instanceof Uint8Array && frame.byteLength <= 961 && frame.byteLength > 0);
          const seq = ++sent;
          return { seq, box: await pipe.seal(frame, seq) };
        },
        async open({ seq, box }) {
          check(Number.isSafeInteger(seq) && seq > received && typeof box === 'string' && box.length < 1500);
          const frame = await pipe.open(box, seq);
          check(seq > received && frame.length <= 961 && frame.length > 0);
          received = seq;
          return frame;
        },
      };
    },
  };
}
