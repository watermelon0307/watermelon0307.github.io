// three.js r186 including GLTFLoader and RoomEnvironment, split from the shipped web bundle.
// Copyright © 2010–2026 three.js authors. MIT license in ./LICENSE.
const pT = "186", xE = { ROTATE: 0, DOLLY: 1, PAN: 2 }, hE = { ROTATE: 0, PAN: 1, DOLLY_PAN: 2, DOLLY_ROTATE: 3 }, i4A = 0, RV = 1, n4A = 2, mf = 1, s4A = 2, $h = 3, Bc = 0, hs = 1, As = 2, Qg = 0, pf = 1, DG = 2, FV = 3, xV = 4, a4A = 5, CE = 100, o4A = 101, r4A = 102, g4A = 103, l4A = 104, I4A = 200, c4A = 201, C4A = 202, u4A = 203, zoA = 204, XoA = 205, B4A = 206, E4A = 207, Q4A = 208, d4A = 209, h4A = 210, f4A = 211, m4A = 212, p4A = 213, w4A = 214, bG = 0, SG = 1, MG = 2, um = 3, LG = 4, NG = 5, kG = 6, vG = 7, wT = 0, y4A = 1, D4A = 2, dg = 0, yT = 1, DT = 2, bT = 3, FQ = 4, ST = 5, MT = 6, LT = 7, GV = "attached", b4A = "detached", $oA = 300, VC = 301, cQ = 302, BR = 303, ER = 304, pM = 306, pg = 1e3, Cg = 1001, jb = 1002, Gn = 1003, ArA = 1004, Af = 1005, Un = 1006, QD = 1007, fl = 1008, Xa = 1009, erA = 1010, trA = 1011, Bm = 1012, NT = 1013, wg = 1014, Fo = 1015, ya = 1016, kT = 1017, vT = 1018, Em = 1020, irA = 35902, nrA = 35899, srA = 1021, arA = 1022, xo = 1023, Hl = 1026, DC = 1027, RT = 1028, FT = 1029, PC = 1030, xT = 1031, GT = 1033, dD = 33776, hD = 33777, fD = 33778, mD = 33779, RG = 35840, FG = 35841, xG = 35842, GG = 35843, UG = 36196, jG = 37492, JG = 37496, YG = 37488, TG = 37489, Jb = 37490, OG = 37491, HG = 37808, _G = 37809, WG = 37810, KG = 37811, ZG = 37812, qG = 37813, VG = 37814, PG = 37815, zG = 37816, XG = 37817, $G = 37818, AU = 37819, eU = 37820, tU = 37821, iU = 36492, nU = 36494, sU = 36495, aU = 36283, oU = 36284, Yb = 36285, rU = 36286, Qm = 2300, dm = 2301, QR = 2302, UV = 2303, jV = 2400, JV = 2401, YV = 2402, S4A = 2500, M4A = 0, orA = 1, gU = 2, L4A = 3200, Tb = 0, N4A = 1, qI = "", Oi = "srgb", lo = "srgb-linear", Ob = "linear", ci = "srgb", dR = 7680, k4A = 519, v4A = 512, R4A = 513, F4A = 514, UT = 515, x4A = 516, G4A = 517, jT = 518, U4A = 519, rrA = 35044, TV = "300 es", ug = 2e3, hm = 2001;
function j4A(e) {
  for (let A = e.length - 1; A >= 0; --A) if (e[A] >= 65535) return true;
  return false;
}
function J4A(e) {
  return ArrayBuffer.isView(e) && !(e instanceof DataView);
}
function fm(e) {
  return document.createElementNS("http://www.w3.org/1999/xhtml", e);
}
function Y4A() {
  const e = fm("canvas");
  return e.style.display = "block", e;
}
const OV = {};
function Hb(...e) {
  const A = "THREE." + e.shift();
  console.log(A, ...e);
}
function grA(e) {
  const A = e[0];
  if (typeof A == "string" && A.startsWith("TSL:")) {
    const t = e[1];
    t && t.isStackTrace ? e[0] += " " + t.getLocation() : e[1] = 'Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.';
  }
  return e;
}
function et(...e) {
  e = grA(e);
  const A = "THREE." + e.shift();
  {
    const t = e[0];
    t && t.isStackTrace ? console.warn(t.getError(A)) : console.warn(A, ...e);
  }
}
function lt(...e) {
  e = grA(e);
  const A = "THREE." + e.shift();
  {
    const t = e[0];
    t && t.isStackTrace ? console.error(t.getError(A)) : console.error(A, ...e);
  }
}
function GE(...e) {
  const A = e.join(" ");
  A in OV || (OV[A] = true, et(...e));
}
function T4A(e, A, t) {
  return new Promise(function(i, n) {
    function s() {
      switch (e.clientWaitSync(A, e.SYNC_FLUSH_COMMANDS_BIT, 0)) {
        case e.WAIT_FAILED:
          n();
          break;
        case e.TIMEOUT_EXPIRED:
          setTimeout(s, t);
          break;
        default:
          i();
      }
    }
    setTimeout(s, t);
  });
}
const O4A = { [bG]: SG, [MG]: kG, [LG]: vG, [um]: NG, [SG]: bG, [kG]: MG, [vG]: LG, [NG]: um };
class Lc {
  addEventListener(A, t) {
    this._listeners === void 0 && (this._listeners = {});
    const i = this._listeners;
    i[A] === void 0 && (i[A] = []), i[A].indexOf(t) === -1 && i[A].push(t);
  }
  hasEventListener(A, t) {
    const i = this._listeners;
    return i === void 0 ? false : i[A] !== void 0 && i[A].indexOf(t) !== -1;
  }
  removeEventListener(A, t) {
    const i = this._listeners;
    if (i === void 0) return;
    const n = i[A];
    if (n !== void 0) {
      const s = n.indexOf(t);
      s !== -1 && n.splice(s, 1);
    }
  }
  dispatchEvent(A) {
    const t = this._listeners;
    if (t === void 0) return;
    const i = t[A.type];
    if (i !== void 0) {
      A.target = this;
      const n = i.slice(0);
      for (let s = 0, a = n.length; s < a; s++) n[s].call(this, A);
      A.target = null;
    }
  }
}
const bs = ["00", "01", "02", "03", "04", "05", "06", "07", "08", "09", "0a", "0b", "0c", "0d", "0e", "0f", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "1a", "1b", "1c", "1d", "1e", "1f", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "2a", "2b", "2c", "2d", "2e", "2f", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "3a", "3b", "3c", "3d", "3e", "3f", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "4a", "4b", "4c", "4d", "4e", "4f", "50", "51", "52", "53", "54", "55", "56", "57", "58", "59", "5a", "5b", "5c", "5d", "5e", "5f", "60", "61", "62", "63", "64", "65", "66", "67", "68", "69", "6a", "6b", "6c", "6d", "6e", "6f", "70", "71", "72", "73", "74", "75", "76", "77", "78", "79", "7a", "7b", "7c", "7d", "7e", "7f", "80", "81", "82", "83", "84", "85", "86", "87", "88", "89", "8a", "8b", "8c", "8d", "8e", "8f", "90", "91", "92", "93", "94", "95", "96", "97", "98", "99", "9a", "9b", "9c", "9d", "9e", "9f", "a0", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "aa", "ab", "ac", "ad", "ae", "af", "b0", "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "ba", "bb", "bc", "bd", "be", "bf", "c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "ca", "cb", "cc", "cd", "ce", "cf", "d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "d9", "da", "db", "dc", "dd", "de", "df", "e0", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "ea", "eb", "ec", "ed", "ee", "ef", "f0", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "fa", "fb", "fc", "fd", "fe", "ff"];
let HV = 1234567;
const wf = Math.PI / 180, CQ = 180 / Math.PI;
function Uo() {
  const e = Math.random() * 4294967295 | 0, A = Math.random() * 4294967295 | 0, t = Math.random() * 4294967295 | 0, i = Math.random() * 4294967295 | 0;
  return (bs[e & 255] + bs[e >> 8 & 255] + bs[e >> 16 & 255] + bs[e >> 24 & 255] + "-" + bs[A & 255] + bs[A >> 8 & 255] + "-" + bs[A >> 16 & 15 | 64] + bs[A >> 24 & 255] + "-" + bs[t & 63 | 128] + bs[t >> 8 & 255] + "-" + bs[t >> 16 & 255] + bs[t >> 24 & 255] + bs[i & 255] + bs[i >> 8 & 255] + bs[i >> 16 & 255] + bs[i >> 24 & 255]).toLowerCase();
}
function vt(e, A, t) {
  return Math.max(A, Math.min(t, e));
}
function JT(e, A) {
  return (e % A + A) % A;
}
function H4A(e, A, t, i, n) {
  return i + (e - A) * (n - i) / (t - A);
}
function _4A(e, A, t) {
  return e !== A ? (t - e) / (A - e) : 0;
}
function yf(e, A, t) {
  return (1 - t) * e + t * A;
}
function W4A(e, A, t, i) {
  return yf(e, A, 1 - Math.exp(-t * i));
}
function K4A(e, A = 1) {
  return A - Math.abs(JT(e, A * 2) - A);
}
function Z4A(e, A, t) {
  return e <= A ? 0 : e >= t ? 1 : (e = (e - A) / (t - A), e * e * (3 - 2 * e));
}
function q4A(e, A, t) {
  return e <= A ? 0 : e >= t ? 1 : (e = (e - A) / (t - A), e * e * e * (e * (e * 6 - 15) + 10));
}
function V4A(e, A) {
  return e + Math.floor(Math.random() * (A - e + 1));
}
function P4A(e, A) {
  return e + Math.random() * (A - e);
}
function z4A(e) {
  return e * (0.5 - Math.random());
}
function X4A(e) {
  e !== void 0 && (HV = e);
  let A = HV += 1831565813;
  return A = Math.imul(A ^ A >>> 15, A | 1), A ^= A + Math.imul(A ^ A >>> 7, A | 61), ((A ^ A >>> 14) >>> 0) / 4294967296;
}
function $4A(e) {
  return e * wf;
}
function A6A(e) {
  return e * CQ;
}
function e6A(e) {
  return e > 0 && Number.isInteger(e) && 2 ** Math.round(Math.log2(e)) === e;
}
function t6A(e) {
  return Math.pow(2, Math.ceil(Math.log(e) / Math.LN2));
}
function i6A(e) {
  return Math.pow(2, Math.floor(Math.log(e) / Math.LN2));
}
function n6A(e, A, t, i, n) {
  const s = Math.cos, a = Math.sin, r = s(t / 2), g = a(t / 2), I = s((A + i) / 2), C = a((A + i) / 2), B = s((A - i) / 2), c = a((A - i) / 2), E = s((i - A) / 2), d = a((i - A) / 2);
  switch (n) {
    case "XYX":
      e.set(r * C, g * B, g * c, r * I);
      break;
    case "YZY":
      e.set(g * c, r * C, g * B, r * I);
      break;
    case "ZXZ":
      e.set(g * B, g * c, r * C, r * I);
      break;
    case "XZX":
      e.set(r * C, g * d, g * E, r * I);
      break;
    case "YXY":
      e.set(g * E, r * C, g * d, r * I);
      break;
    case "ZYZ":
      e.set(g * d, g * E, r * C, r * I);
      break;
    default:
      et("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: " + n);
  }
}
function cr(e, A) {
  switch (A.constructor) {
    case Float32Array:
      return e;
    case Uint32Array:
      return e / 4294967295;
    case Uint16Array:
      return e / 65535;
    case Uint8Array:
    case Uint8ClampedArray:
      return e / 255;
    case Int32Array:
      return Math.max(e / 2147483647, -1);
    case Int16Array:
      return Math.max(e / 32767, -1);
    case Int8Array:
      return Math.max(e / 127, -1);
    default:
      throw new Error("THREE.MathUtils: Invalid component type.");
  }
}
function di(e, A) {
  switch (A.constructor) {
    case Float32Array:
      return e;
    case Uint32Array:
      return Math.round(e * 4294967295);
    case Uint16Array:
      return Math.round(e * 65535);
    case Uint8Array:
    case Uint8ClampedArray:
      return Math.round(e * 255);
    case Int32Array:
      return Math.round(e * 2147483647);
    case Int16Array:
      return Math.round(e * 32767);
    case Int8Array:
      return Math.round(e * 127);
    default:
      throw new Error("THREE.MathUtils: Invalid component type.");
  }
}
const YT = { DEG2RAD: wf, RAD2DEG: CQ, generateUUID: Uo, clamp: vt, euclideanModulo: JT, mapLinear: H4A, inverseLerp: _4A, lerp: yf, damp: W4A, pingpong: K4A, smoothstep: Z4A, smootherstep: q4A, randInt: V4A, randFloat: P4A, randFloatSpread: z4A, seededRandom: X4A, degToRad: $4A, radToDeg: A6A, isPowerOfTwo: e6A, ceilPowerOfTwo: t6A, floorPowerOfTwo: i6A, setQuaternionFromProperEuler: n6A, normalize: di, denormalize: cr };
const _oe = class _oe {
  constructor(A = 0, t = 0) {
    this.x = A, this.y = t;
  }
  get width() {
    return this.x;
  }
  set width(A) {
    this.x = A;
  }
  get height() {
    return this.y;
  }
  set height(A) {
    this.y = A;
  }
  set(A, t) {
    return this.x = A, this.y = t, this;
  }
  setScalar(A) {
    return this.x = A, this.y = A, this;
  }
  setX(A) {
    return this.x = A, this;
  }
  setY(A) {
    return this.y = A, this;
  }
  setComponent(A, t) {
    switch (A) {
      case 0:
        this.x = t;
        break;
      case 1:
        this.y = t;
        break;
      default:
        throw new Error("THREE.Vector2: index is out of range: " + A);
    }
    return this;
  }
  getComponent(A) {
    switch (A) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      default:
        throw new Error("THREE.Vector2: index is out of range: " + A);
    }
  }
  clone() {
    return new this.constructor(this.x, this.y);
  }
  copy(A) {
    return this.x = A.x, this.y = A.y, this;
  }
  add(A) {
    return this.x += A.x, this.y += A.y, this;
  }
  addScalar(A) {
    return this.x += A, this.y += A, this;
  }
  addVectors(A, t) {
    return this.x = A.x + t.x, this.y = A.y + t.y, this;
  }
  addScaledVector(A, t) {
    return this.x += A.x * t, this.y += A.y * t, this;
  }
  sub(A) {
    return this.x -= A.x, this.y -= A.y, this;
  }
  subScalar(A) {
    return this.x -= A, this.y -= A, this;
  }
  subVectors(A, t) {
    return this.x = A.x - t.x, this.y = A.y - t.y, this;
  }
  multiply(A) {
    return this.x *= A.x, this.y *= A.y, this;
  }
  multiplyScalar(A) {
    return this.x *= A, this.y *= A, this;
  }
  divide(A) {
    return this.x /= A.x, this.y /= A.y, this;
  }
  divideScalar(A) {
    return this.multiplyScalar(1 / A);
  }
  applyMatrix3(A) {
    const t = this.x, i = this.y, n = A.elements;
    return this.x = n[0] * t + n[3] * i + n[6], this.y = n[1] * t + n[4] * i + n[7], this;
  }
  min(A) {
    return this.x = Math.min(this.x, A.x), this.y = Math.min(this.y, A.y), this;
  }
  max(A) {
    return this.x = Math.max(this.x, A.x), this.y = Math.max(this.y, A.y), this;
  }
  clamp(A, t) {
    return this.x = vt(this.x, A.x, t.x), this.y = vt(this.y, A.y, t.y), this;
  }
  clampScalar(A, t) {
    return this.x = vt(this.x, A, t), this.y = vt(this.y, A, t), this;
  }
  clampLength(A, t) {
    const i = this.length();
    return this.divideScalar(i || 1).multiplyScalar(vt(i, A, t));
  }
  floor() {
    return this.x = Math.floor(this.x), this.y = Math.floor(this.y), this;
  }
  ceil() {
    return this.x = Math.ceil(this.x), this.y = Math.ceil(this.y), this;
  }
  round() {
    return this.x = Math.round(this.x), this.y = Math.round(this.y), this;
  }
  roundToZero() {
    return this.x = Math.trunc(this.x), this.y = Math.trunc(this.y), this;
  }
  negate() {
    return this.x = -this.x, this.y = -this.y, this;
  }
  dot(A) {
    return this.x * A.x + this.y * A.y;
  }
  cross(A) {
    return this.x * A.y - this.y * A.x;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  angle() {
    return Math.atan2(-this.y, -this.x) + Math.PI;
  }
  angleTo(A) {
    const t = Math.sqrt(this.lengthSq() * A.lengthSq());
    if (t === 0) return Math.PI / 2;
    const i = this.dot(A) / t;
    return Math.acos(vt(i, -1, 1));
  }
  distanceTo(A) {
    return Math.sqrt(this.distanceToSquared(A));
  }
  distanceToSquared(A) {
    const t = this.x - A.x, i = this.y - A.y;
    return t * t + i * i;
  }
  manhattanDistanceTo(A) {
    return Math.abs(this.x - A.x) + Math.abs(this.y - A.y);
  }
  setLength(A) {
    return this.normalize().multiplyScalar(A);
  }
  lerp(A, t) {
    return this.x += (A.x - this.x) * t, this.y += (A.y - this.y) * t, this;
  }
  lerpVectors(A, t, i) {
    return this.x = A.x + (t.x - A.x) * i, this.y = A.y + (t.y - A.y) * i, this;
  }
  equals(A) {
    return A.x === this.x && A.y === this.y;
  }
  fromArray(A, t = 0) {
    return this.x = A[t], this.y = A[t + 1], this;
  }
  toArray(A = [], t = 0) {
    return A[t] = this.x, A[t + 1] = this.y, A;
  }
  fromBufferAttribute(A, t) {
    return this.x = A.getX(t), this.y = A.getY(t), this;
  }
  rotateAround(A, t) {
    const i = Math.cos(t), n = Math.sin(t), s = this.x - A.x, a = this.y - A.y;
    return this.x = s * i - a * n + A.x, this.y = s * n + a * i + A.y, this;
  }
  random() {
    return this.x = Math.random(), this.y = Math.random(), this;
  }
  *[Symbol.iterator]() {
    yield this.x, yield this.y;
  }
};
_oe.prototype.isVector2 = true;
let oe = _oe;
class Sa {
  constructor(A = 0, t = 0, i = 0, n = 1) {
    this.isQuaternion = true, this._x = A, this._y = t, this._z = i, this._w = n;
  }
  static slerpFlat(A, t, i, n, s, a, r) {
    let g = i[n + 0], I = i[n + 1], C = i[n + 2], B = i[n + 3], c = s[a + 0], E = s[a + 1], d = s[a + 2], f = s[a + 3];
    if (B !== f || g !== c || I !== E || C !== d) {
      let m = g * c + I * E + C * d + B * f;
      m < 0 && (c = -c, E = -E, d = -d, f = -f, m = -m);
      let p = 1 - r;
      if (m < 0.9995) {
        const y = Math.acos(m), S = Math.sin(y);
        p = Math.sin(p * y) / S, r = Math.sin(r * y) / S, g = g * p + c * r, I = I * p + E * r, C = C * p + d * r, B = B * p + f * r;
      } else {
        g = g * p + c * r, I = I * p + E * r, C = C * p + d * r, B = B * p + f * r;
        const y = 1 / Math.sqrt(g * g + I * I + C * C + B * B);
        g *= y, I *= y, C *= y, B *= y;
      }
    }
    A[t] = g, A[t + 1] = I, A[t + 2] = C, A[t + 3] = B;
  }
  static multiplyQuaternionsFlat(A, t, i, n, s, a) {
    const r = i[n], g = i[n + 1], I = i[n + 2], C = i[n + 3], B = s[a], c = s[a + 1], E = s[a + 2], d = s[a + 3];
    return A[t] = r * d + C * B + g * E - I * c, A[t + 1] = g * d + C * c + I * B - r * E, A[t + 2] = I * d + C * E + r * c - g * B, A[t + 3] = C * d - r * B - g * c - I * E, A;
  }
  get x() {
    return this._x;
  }
  set x(A) {
    this._x = A, this._onChangeCallback();
  }
  get y() {
    return this._y;
  }
  set y(A) {
    this._y = A, this._onChangeCallback();
  }
  get z() {
    return this._z;
  }
  set z(A) {
    this._z = A, this._onChangeCallback();
  }
  get w() {
    return this._w;
  }
  set w(A) {
    this._w = A, this._onChangeCallback();
  }
  set(A, t, i, n) {
    return this._x = A, this._y = t, this._z = i, this._w = n, this._onChangeCallback(), this;
  }
  clone() {
    return new this.constructor(this._x, this._y, this._z, this._w);
  }
  copy(A) {
    return this._x = A.x, this._y = A.y, this._z = A.z, this._w = A.w, this._onChangeCallback(), this;
  }
  setFromEuler(A, t = true) {
    const i = A._x, n = A._y, s = A._z, a = A._order, r = Math.cos, g = Math.sin, I = r(i / 2), C = r(n / 2), B = r(s / 2), c = g(i / 2), E = g(n / 2), d = g(s / 2);
    switch (a) {
      case "XYZ":
        this._x = c * C * B + I * E * d, this._y = I * E * B - c * C * d, this._z = I * C * d + c * E * B, this._w = I * C * B - c * E * d;
        break;
      case "YXZ":
        this._x = c * C * B + I * E * d, this._y = I * E * B - c * C * d, this._z = I * C * d - c * E * B, this._w = I * C * B + c * E * d;
        break;
      case "ZXY":
        this._x = c * C * B - I * E * d, this._y = I * E * B + c * C * d, this._z = I * C * d + c * E * B, this._w = I * C * B - c * E * d;
        break;
      case "ZYX":
        this._x = c * C * B - I * E * d, this._y = I * E * B + c * C * d, this._z = I * C * d - c * E * B, this._w = I * C * B + c * E * d;
        break;
      case "YZX":
        this._x = c * C * B + I * E * d, this._y = I * E * B + c * C * d, this._z = I * C * d - c * E * B, this._w = I * C * B - c * E * d;
        break;
      case "XZY":
        this._x = c * C * B - I * E * d, this._y = I * E * B - c * C * d, this._z = I * C * d + c * E * B, this._w = I * C * B + c * E * d;
        break;
      default:
        et("Quaternion: .setFromEuler() encountered an unknown order: " + a);
    }
    return t === true && this._onChangeCallback(), this;
  }
  setFromAxisAngle(A, t) {
    const i = t / 2, n = Math.sin(i);
    return this._x = A.x * n, this._y = A.y * n, this._z = A.z * n, this._w = Math.cos(i), this._onChangeCallback(), this;
  }
  setFromRotationMatrix(A) {
    const t = A.elements, i = t[0], n = t[4], s = t[8], a = t[1], r = t[5], g = t[9], I = t[2], C = t[6], B = t[10], c = i + r + B;
    if (c > 0) {
      const E = 0.5 / Math.sqrt(c + 1);
      this._w = 0.25 / E, this._x = (C - g) * E, this._y = (s - I) * E, this._z = (a - n) * E;
    } else if (i > r && i > B) {
      const E = 2 * Math.sqrt(1 + i - r - B);
      this._w = (C - g) / E, this._x = 0.25 * E, this._y = (n + a) / E, this._z = (s + I) / E;
    } else if (r > B) {
      const E = 2 * Math.sqrt(1 + r - i - B);
      this._w = (s - I) / E, this._x = (n + a) / E, this._y = 0.25 * E, this._z = (g + C) / E;
    } else {
      const E = 2 * Math.sqrt(1 + B - i - r);
      this._w = (a - n) / E, this._x = (s + I) / E, this._y = (g + C) / E, this._z = 0.25 * E;
    }
    return this._onChangeCallback(), this;
  }
  setFromUnitVectors(A, t) {
    let i = A.dot(t) + 1;
    return i < 1e-8 ? (i = 0, Math.abs(A.x) > Math.abs(A.z) ? (this._x = -A.y, this._y = A.x, this._z = 0, this._w = i) : (this._x = 0, this._y = -A.z, this._z = A.y, this._w = i)) : (this._x = A.y * t.z - A.z * t.y, this._y = A.z * t.x - A.x * t.z, this._z = A.x * t.y - A.y * t.x, this._w = i), this.normalize();
  }
  angleTo(A) {
    return 2 * Math.acos(Math.abs(vt(this.dot(A), -1, 1)));
  }
  rotateTowards(A, t) {
    const i = this.angleTo(A);
    if (i === 0) return this;
    const n = Math.min(1, t / i);
    return this.slerp(A, n), this;
  }
  identity() {
    return this.set(0, 0, 0, 1);
  }
  invert() {
    return this.conjugate();
  }
  conjugate() {
    return this._x *= -1, this._y *= -1, this._z *= -1, this._onChangeCallback(), this;
  }
  dot(A) {
    return this._x * A._x + this._y * A._y + this._z * A._z + this._w * A._w;
  }
  lengthSq() {
    return this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w;
  }
  length() {
    return Math.sqrt(this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w);
  }
  normalize() {
    let A = this.length();
    return A === 0 ? (this._x = 0, this._y = 0, this._z = 0, this._w = 1) : (A = 1 / A, this._x = this._x * A, this._y = this._y * A, this._z = this._z * A, this._w = this._w * A), this._onChangeCallback(), this;
  }
  multiply(A) {
    return this.multiplyQuaternions(this, A);
  }
  premultiply(A) {
    return this.multiplyQuaternions(A, this);
  }
  multiplyQuaternions(A, t) {
    const i = A._x, n = A._y, s = A._z, a = A._w, r = t._x, g = t._y, I = t._z, C = t._w;
    return this._x = i * C + a * r + n * I - s * g, this._y = n * C + a * g + s * r - i * I, this._z = s * C + a * I + i * g - n * r, this._w = a * C - i * r - n * g - s * I, this._onChangeCallback(), this;
  }
  slerp(A, t) {
    let i = A._x, n = A._y, s = A._z, a = A._w, r = this.dot(A);
    r < 0 && (i = -i, n = -n, s = -s, a = -a, r = -r);
    let g = 1 - t;
    if (r < 0.9995) {
      const I = Math.acos(r), C = Math.sin(I);
      g = Math.sin(g * I) / C, t = Math.sin(t * I) / C, this._x = this._x * g + i * t, this._y = this._y * g + n * t, this._z = this._z * g + s * t, this._w = this._w * g + a * t, this._onChangeCallback();
    } else this._x = this._x * g + i * t, this._y = this._y * g + n * t, this._z = this._z * g + s * t, this._w = this._w * g + a * t, this.normalize();
    return this;
  }
  slerpQuaternions(A, t, i) {
    return this.copy(A).slerp(t, i);
  }
  random() {
    const A = 2 * Math.PI * Math.random(), t = 2 * Math.PI * Math.random(), i = Math.random(), n = Math.sqrt(1 - i), s = Math.sqrt(i);
    return this.set(n * Math.sin(A), n * Math.cos(A), s * Math.sin(t), s * Math.cos(t));
  }
  equals(A) {
    return A._x === this._x && A._y === this._y && A._z === this._z && A._w === this._w;
  }
  fromArray(A, t = 0) {
    return this._x = A[t], this._y = A[t + 1], this._z = A[t + 2], this._w = A[t + 3], this._onChangeCallback(), this;
  }
  toArray(A = [], t = 0) {
    return A[t] = this._x, A[t + 1] = this._y, A[t + 2] = this._z, A[t + 3] = this._w, A;
  }
  fromBufferAttribute(A, t) {
    return this._x = A.getX(t), this._y = A.getY(t), this._z = A.getZ(t), this._w = A.getW(t), this._onChangeCallback(), this;
  }
  toJSON() {
    return this.toArray();
  }
  _onChange(A) {
    return this._onChangeCallback = A, this;
  }
  _onChangeCallback() {
  }
  *[Symbol.iterator]() {
    yield this._x, yield this._y, yield this._z, yield this._w;
  }
}
const _uA2 = class _uA2 {
  constructor(A = 0, t = 0, i = 0) {
    this.x = A, this.y = t, this.z = i;
  }
  set(A, t, i) {
    return i === void 0 && (i = this.z), this.x = A, this.y = t, this.z = i, this;
  }
  setScalar(A) {
    return this.x = A, this.y = A, this.z = A, this;
  }
  setX(A) {
    return this.x = A, this;
  }
  setY(A) {
    return this.y = A, this;
  }
  setZ(A) {
    return this.z = A, this;
  }
  setComponent(A, t) {
    switch (A) {
      case 0:
        this.x = t;
        break;
      case 1:
        this.y = t;
        break;
      case 2:
        this.z = t;
        break;
      default:
        throw new Error("THREE.Vector3: index is out of range: " + A);
    }
    return this;
  }
  getComponent(A) {
    switch (A) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      case 2:
        return this.z;
      default:
        throw new Error("THREE.Vector3: index is out of range: " + A);
    }
  }
  clone() {
    return new this.constructor(this.x, this.y, this.z);
  }
  copy(A) {
    return this.x = A.x, this.y = A.y, this.z = A.z, this;
  }
  add(A) {
    return this.x += A.x, this.y += A.y, this.z += A.z, this;
  }
  addScalar(A) {
    return this.x += A, this.y += A, this.z += A, this;
  }
  addVectors(A, t) {
    return this.x = A.x + t.x, this.y = A.y + t.y, this.z = A.z + t.z, this;
  }
  addScaledVector(A, t) {
    return this.x += A.x * t, this.y += A.y * t, this.z += A.z * t, this;
  }
  sub(A) {
    return this.x -= A.x, this.y -= A.y, this.z -= A.z, this;
  }
  subScalar(A) {
    return this.x -= A, this.y -= A, this.z -= A, this;
  }
  subVectors(A, t) {
    return this.x = A.x - t.x, this.y = A.y - t.y, this.z = A.z - t.z, this;
  }
  multiply(A) {
    return this.x *= A.x, this.y *= A.y, this.z *= A.z, this;
  }
  multiplyScalar(A) {
    return this.x *= A, this.y *= A, this.z *= A, this;
  }
  multiplyVectors(A, t) {
    return this.x = A.x * t.x, this.y = A.y * t.y, this.z = A.z * t.z, this;
  }
  applyEuler(A) {
    return this.applyQuaternion(_V.setFromEuler(A));
  }
  applyAxisAngle(A, t) {
    return this.applyQuaternion(_V.setFromAxisAngle(A, t));
  }
  applyMatrix3(A) {
    const t = this.x, i = this.y, n = this.z, s = A.elements;
    return this.x = s[0] * t + s[3] * i + s[6] * n, this.y = s[1] * t + s[4] * i + s[7] * n, this.z = s[2] * t + s[5] * i + s[8] * n, this;
  }
  applyNormalMatrix(A) {
    return this.applyMatrix3(A).normalize();
  }
  applyMatrix4(A) {
    const t = this.x, i = this.y, n = this.z, s = A.elements, a = 1 / (s[3] * t + s[7] * i + s[11] * n + s[15]);
    return this.x = (s[0] * t + s[4] * i + s[8] * n + s[12]) * a, this.y = (s[1] * t + s[5] * i + s[9] * n + s[13]) * a, this.z = (s[2] * t + s[6] * i + s[10] * n + s[14]) * a, this;
  }
  applyQuaternion(A) {
    const t = this.x, i = this.y, n = this.z, s = A.x, a = A.y, r = A.z, g = A.w, I = 2 * (a * n - r * i), C = 2 * (r * t - s * n), B = 2 * (s * i - a * t);
    return this.x = t + g * I + a * B - r * C, this.y = i + g * C + r * I - s * B, this.z = n + g * B + s * C - a * I, this;
  }
  project(A) {
    return this.applyMatrix4(A.matrixWorldInverse).applyMatrix4(A.projectionMatrix);
  }
  unproject(A) {
    return this.applyMatrix4(A.projectionMatrixInverse).applyMatrix4(A.matrixWorld);
  }
  transformDirection(A) {
    const t = this.x, i = this.y, n = this.z, s = A.elements;
    return this.x = s[0] * t + s[4] * i + s[8] * n, this.y = s[1] * t + s[5] * i + s[9] * n, this.z = s[2] * t + s[6] * i + s[10] * n, this.normalize();
  }
  divide(A) {
    return this.x /= A.x, this.y /= A.y, this.z /= A.z, this;
  }
  divideScalar(A) {
    return this.multiplyScalar(1 / A);
  }
  min(A) {
    return this.x = Math.min(this.x, A.x), this.y = Math.min(this.y, A.y), this.z = Math.min(this.z, A.z), this;
  }
  max(A) {
    return this.x = Math.max(this.x, A.x), this.y = Math.max(this.y, A.y), this.z = Math.max(this.z, A.z), this;
  }
  clamp(A, t) {
    return this.x = vt(this.x, A.x, t.x), this.y = vt(this.y, A.y, t.y), this.z = vt(this.z, A.z, t.z), this;
  }
  clampScalar(A, t) {
    return this.x = vt(this.x, A, t), this.y = vt(this.y, A, t), this.z = vt(this.z, A, t), this;
  }
  clampLength(A, t) {
    const i = this.length();
    return this.divideScalar(i || 1).multiplyScalar(vt(i, A, t));
  }
  floor() {
    return this.x = Math.floor(this.x), this.y = Math.floor(this.y), this.z = Math.floor(this.z), this;
  }
  ceil() {
    return this.x = Math.ceil(this.x), this.y = Math.ceil(this.y), this.z = Math.ceil(this.z), this;
  }
  round() {
    return this.x = Math.round(this.x), this.y = Math.round(this.y), this.z = Math.round(this.z), this;
  }
  roundToZero() {
    return this.x = Math.trunc(this.x), this.y = Math.trunc(this.y), this.z = Math.trunc(this.z), this;
  }
  negate() {
    return this.x = -this.x, this.y = -this.y, this.z = -this.z, this;
  }
  dot(A) {
    return this.x * A.x + this.y * A.y + this.z * A.z;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  setLength(A) {
    return this.normalize().multiplyScalar(A);
  }
  lerp(A, t) {
    return this.x += (A.x - this.x) * t, this.y += (A.y - this.y) * t, this.z += (A.z - this.z) * t, this;
  }
  lerpVectors(A, t, i) {
    return this.x = A.x + (t.x - A.x) * i, this.y = A.y + (t.y - A.y) * i, this.z = A.z + (t.z - A.z) * i, this;
  }
  cross(A) {
    return this.crossVectors(this, A);
  }
  crossVectors(A, t) {
    const i = A.x, n = A.y, s = A.z, a = t.x, r = t.y, g = t.z;
    return this.x = n * g - s * r, this.y = s * a - i * g, this.z = i * r - n * a, this;
  }
  projectOnVector(A) {
    const t = A.lengthSq();
    if (t === 0) return this.set(0, 0, 0);
    const i = A.dot(this) / t;
    return this.copy(A).multiplyScalar(i);
  }
  projectOnPlane(A) {
    return hR.copy(this).projectOnVector(A), this.sub(hR);
  }
  reflect(A) {
    return this.sub(hR.copy(A).multiplyScalar(2 * this.dot(A)));
  }
  angleTo(A) {
    const t = Math.sqrt(this.lengthSq() * A.lengthSq());
    if (t === 0) return Math.PI / 2;
    const i = this.dot(A) / t;
    return Math.acos(vt(i, -1, 1));
  }
  distanceTo(A) {
    return Math.sqrt(this.distanceToSquared(A));
  }
  distanceToSquared(A) {
    const t = this.x - A.x, i = this.y - A.y, n = this.z - A.z;
    return t * t + i * i + n * n;
  }
  manhattanDistanceTo(A) {
    return Math.abs(this.x - A.x) + Math.abs(this.y - A.y) + Math.abs(this.z - A.z);
  }
  setFromSpherical(A) {
    return this.setFromSphericalCoords(A.radius, A.phi, A.theta);
  }
  setFromSphericalCoords(A, t, i) {
    const n = Math.sin(t) * A;
    return this.x = n * Math.sin(i), this.y = Math.cos(t) * A, this.z = n * Math.cos(i), this;
  }
  setFromCylindrical(A) {
    return this.setFromCylindricalCoords(A.radius, A.theta, A.y);
  }
  setFromCylindricalCoords(A, t, i) {
    return this.x = A * Math.sin(t), this.y = i, this.z = A * Math.cos(t), this;
  }
  setFromMatrixPosition(A) {
    const t = A.elements;
    return this.x = t[12], this.y = t[13], this.z = t[14], this;
  }
  setFromMatrixScale(A) {
    const t = this.setFromMatrixColumn(A, 0).length(), i = this.setFromMatrixColumn(A, 1).length(), n = this.setFromMatrixColumn(A, 2).length();
    return this.x = t, this.y = i, this.z = n, this;
  }
  setFromMatrixColumn(A, t) {
    return this.fromArray(A.elements, t * 4);
  }
  setFromMatrix3Column(A, t) {
    return this.fromArray(A.elements, t * 3);
  }
  setFromEuler(A) {
    return this.x = A._x, this.y = A._y, this.z = A._z, this;
  }
  setFromColor(A) {
    return this.x = A.r, this.y = A.g, this.z = A.b, this;
  }
  equals(A) {
    return A.x === this.x && A.y === this.y && A.z === this.z;
  }
  fromArray(A, t = 0) {
    return this.x = A[t], this.y = A[t + 1], this.z = A[t + 2], this;
  }
  toArray(A = [], t = 0) {
    return A[t] = this.x, A[t + 1] = this.y, A[t + 2] = this.z, A;
  }
  fromBufferAttribute(A, t) {
    return this.x = A.getX(t), this.y = A.getY(t), this.z = A.getZ(t), this;
  }
  random() {
    return this.x = Math.random(), this.y = Math.random(), this.z = Math.random(), this;
  }
  randomDirection() {
    const A = Math.random() * Math.PI * 2, t = Math.random() * 2 - 1, i = Math.sqrt(1 - t * t);
    return this.x = i * Math.cos(A), this.y = t, this.z = i * Math.sin(A), this;
  }
  *[Symbol.iterator]() {
    yield this.x, yield this.y, yield this.z;
  }
};
_uA2.prototype.isVector3 = true;
let uA = _uA2;
const hR = new uA(), _V = new Sa();
const _wt = class _wt {
  constructor(A, t, i, n, s, a, r, g, I) {
    this.elements = [1, 0, 0, 0, 1, 0, 0, 0, 1], A !== void 0 && this.set(A, t, i, n, s, a, r, g, I);
  }
  set(A, t, i, n, s, a, r, g, I) {
    const C = this.elements;
    return C[0] = A, C[1] = n, C[2] = r, C[3] = t, C[4] = s, C[5] = g, C[6] = i, C[7] = a, C[8] = I, this;
  }
  identity() {
    return this.set(1, 0, 0, 0, 1, 0, 0, 0, 1), this;
  }
  copy(A) {
    const t = this.elements, i = A.elements;
    return t[0] = i[0], t[1] = i[1], t[2] = i[2], t[3] = i[3], t[4] = i[4], t[5] = i[5], t[6] = i[6], t[7] = i[7], t[8] = i[8], this;
  }
  extractBasis(A, t, i) {
    return A.setFromMatrix3Column(this, 0), t.setFromMatrix3Column(this, 1), i.setFromMatrix3Column(this, 2), this;
  }
  setFromMatrix4(A) {
    const t = A.elements;
    return this.set(t[0], t[4], t[8], t[1], t[5], t[9], t[2], t[6], t[10]), this;
  }
  multiply(A) {
    return this.multiplyMatrices(this, A);
  }
  premultiply(A) {
    return this.multiplyMatrices(A, this);
  }
  multiplyMatrices(A, t) {
    const i = A.elements, n = t.elements, s = this.elements, a = i[0], r = i[3], g = i[6], I = i[1], C = i[4], B = i[7], c = i[2], E = i[5], d = i[8], f = n[0], m = n[3], p = n[6], y = n[1], S = n[4], b = n[7], L = n[2], x = n[5], J = n[8];
    return s[0] = a * f + r * y + g * L, s[3] = a * m + r * S + g * x, s[6] = a * p + r * b + g * J, s[1] = I * f + C * y + B * L, s[4] = I * m + C * S + B * x, s[7] = I * p + C * b + B * J, s[2] = c * f + E * y + d * L, s[5] = c * m + E * S + d * x, s[8] = c * p + E * b + d * J, this;
  }
  multiplyScalar(A) {
    const t = this.elements;
    return t[0] *= A, t[3] *= A, t[6] *= A, t[1] *= A, t[4] *= A, t[7] *= A, t[2] *= A, t[5] *= A, t[8] *= A, this;
  }
  determinant() {
    const A = this.elements, t = A[0], i = A[1], n = A[2], s = A[3], a = A[4], r = A[5], g = A[6], I = A[7], C = A[8];
    return t * a * C - t * r * I - i * s * C + i * r * g + n * s * I - n * a * g;
  }
  invert() {
    const A = this.elements, t = A[0], i = A[1], n = A[2], s = A[3], a = A[4], r = A[5], g = A[6], I = A[7], C = A[8], B = C * a - r * I, c = r * g - C * s, E = I * s - a * g, d = t * B + i * c + n * E;
    if (d === 0) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0);
    const f = 1 / d;
    return A[0] = B * f, A[1] = (n * I - C * i) * f, A[2] = (r * i - n * a) * f, A[3] = c * f, A[4] = (C * t - n * g) * f, A[5] = (n * s - r * t) * f, A[6] = E * f, A[7] = (i * g - I * t) * f, A[8] = (a * t - i * s) * f, this;
  }
  transpose() {
    let A;
    const t = this.elements;
    return A = t[1], t[1] = t[3], t[3] = A, A = t[2], t[2] = t[6], t[6] = A, A = t[5], t[5] = t[7], t[7] = A, this;
  }
  getNormalMatrix(A) {
    return this.setFromMatrix4(A).invert().transpose();
  }
  transposeIntoArray(A) {
    const t = this.elements;
    return A[0] = t[0], A[1] = t[3], A[2] = t[6], A[3] = t[1], A[4] = t[4], A[5] = t[7], A[6] = t[2], A[7] = t[5], A[8] = t[8], this;
  }
  setUvTransform(A, t, i, n, s, a, r) {
    const g = Math.cos(s), I = Math.sin(s);
    return this.set(i * g, i * I, -i * (g * a + I * r) + a + A, -n * I, n * g, -n * (-I * a + g * r) + r + t, 0, 0, 1), this;
  }
  scale(A, t) {
    return GE("Matrix3: .scale() is deprecated. Use .makeScale() instead."), this.premultiply(fR.makeScale(A, t)), this;
  }
  rotate(A) {
    return GE("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."), this.premultiply(fR.makeRotation(-A)), this;
  }
  translate(A, t) {
    return GE("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."), this.premultiply(fR.makeTranslation(A, t)), this;
  }
  makeTranslation(A, t) {
    return A.isVector2 ? this.set(1, 0, A.x, 0, 1, A.y, 0, 0, 1) : this.set(1, 0, A, 0, 1, t, 0, 0, 1), this;
  }
  makeRotation(A) {
    const t = Math.cos(A), i = Math.sin(A);
    return this.set(t, -i, 0, i, t, 0, 0, 0, 1), this;
  }
  makeScale(A, t) {
    return this.set(A, 0, 0, 0, t, 0, 0, 0, 1), this;
  }
  equals(A) {
    const t = this.elements, i = A.elements;
    for (let n = 0; n < 9; n++) if (t[n] !== i[n]) return false;
    return true;
  }
  fromArray(A, t = 0) {
    for (let i = 0; i < 9; i++) this.elements[i] = A[i + t];
    return this;
  }
  toArray(A = [], t = 0) {
    const i = this.elements;
    return A[t] = i[0], A[t + 1] = i[1], A[t + 2] = i[2], A[t + 3] = i[3], A[t + 4] = i[4], A[t + 5] = i[5], A[t + 6] = i[6], A[t + 7] = i[7], A[t + 8] = i[8], A;
  }
  clone() {
    return new this.constructor().fromArray(this.elements);
  }
};
_wt.prototype.isMatrix3 = true;
let wt = _wt;
const fR = new wt(), WV = new wt().set(0.4123908, 0.3575843, 0.1804808, 0.212639, 0.7151687, 0.0721923, 0.0193308, 0.1191948, 0.9505322), KV = new wt().set(3.2409699, -1.5373832, -0.4986108, -0.9692436, 1.8759675, 0.0415551, 0.0556301, -0.203977, 1.0569715);
function s6A() {
  const e = { enabled: true, workingColorSpace: lo, spaces: {}, convert: function(n, s, a) {
    return this.enabled === false || s === a || !s || !a || (this.spaces[s].transfer === ci && (n.r = Ml(n.r), n.g = Ml(n.g), n.b = Ml(n.b)), this.spaces[s].primaries !== this.spaces[a].primaries && (n.applyMatrix3(this.spaces[s].toXYZ), n.applyMatrix3(this.spaces[a].fromXYZ)), this.spaces[a].transfer === ci && (n.r = UE(n.r), n.g = UE(n.g), n.b = UE(n.b))), n;
  }, workingToColorSpace: function(n, s) {
    return this.convert(n, this.workingColorSpace, s);
  }, colorSpaceToWorking: function(n, s) {
    return this.convert(n, s, this.workingColorSpace);
  }, getPrimaries: function(n) {
    return this.spaces[n].primaries;
  }, getTransfer: function(n) {
    return n === qI ? Ob : this.spaces[n].transfer;
  }, getToneMappingMode: function(n) {
    return this.spaces[n].outputColorSpaceConfig.toneMappingMode || "standard";
  }, getLuminanceCoefficients: function(n, s = this.workingColorSpace) {
    return n.fromArray(this.spaces[s].luminanceCoefficients);
  }, define: function(n) {
    Object.assign(this.spaces, n);
  }, _getMatrix: function(n, s, a) {
    return n.copy(this.spaces[s].toXYZ).multiply(this.spaces[a].fromXYZ);
  }, _getDrawingBufferColorSpace: function(n) {
    return this.spaces[n].outputColorSpaceConfig.drawingBufferColorSpace;
  }, _getUnpackColorSpace: function(n = this.workingColorSpace) {
    return this.spaces[n].workingColorSpaceConfig.unpackColorSpace;
  }, fromWorkingColorSpace: function(n, s) {
    return GE("ColorManagement: .fromWorkingColorSpace() has been renamed to .workingToColorSpace()."), e.workingToColorSpace(n, s);
  }, toWorkingColorSpace: function(n, s) {
    return GE("ColorManagement: .toWorkingColorSpace() has been renamed to .colorSpaceToWorking()."), e.colorSpaceToWorking(n, s);
  } }, A = [0.64, 0.33, 0.3, 0.6, 0.15, 0.06], t = [0.2126, 0.7152, 0.0722], i = [0.3127, 0.329];
  return e.define({ [lo]: { primaries: A, whitePoint: i, transfer: Ob, toXYZ: WV, fromXYZ: KV, luminanceCoefficients: t, workingColorSpaceConfig: { unpackColorSpace: Oi }, outputColorSpaceConfig: { drawingBufferColorSpace: Oi } }, [Oi]: { primaries: A, whitePoint: i, transfer: ci, toXYZ: WV, fromXYZ: KV, luminanceCoefficients: t, outputColorSpaceConfig: { drawingBufferColorSpace: Oi } } }), e;
}
const Ht = s6A();
function Ml(e) {
  return e < 0.04045 ? e * 0.0773993808 : Math.pow(e * 0.9478672986 + 0.0521327014, 2.4);
}
function UE(e) {
  return e < 31308e-7 ? e * 12.92 : 1.055 * Math.pow(e, 0.41666) - 0.055;
}
let YB;
class a6A {
  static getDataURL(A, t = "image/png") {
    if (/^data:/i.test(A.src) || typeof HTMLCanvasElement > "u") return A.src;
    let i;
    if (A instanceof HTMLCanvasElement) i = A;
    else {
      YB === void 0 && (YB = fm("canvas")), YB.width = A.width, YB.height = A.height;
      const n = YB.getContext("2d");
      A instanceof ImageData ? n.putImageData(A, 0, 0) : n.drawImage(A, 0, 0, A.width, A.height), i = YB;
    }
    return i.toDataURL(t);
  }
  static sRGBToLinear(A) {
    if (typeof HTMLImageElement < "u" && A instanceof HTMLImageElement || typeof HTMLCanvasElement < "u" && A instanceof HTMLCanvasElement || typeof ImageBitmap < "u" && A instanceof ImageBitmap) {
      const t = fm("canvas");
      t.width = A.width, t.height = A.height;
      const i = t.getContext("2d");
      i.drawImage(A, 0, 0, A.width, A.height);
      const n = i.getImageData(0, 0, A.width, A.height), s = n.data;
      for (let a = 0; a < s.length; a++) s[a] = Ml(s[a] / 255) * 255;
      return i.putImageData(n, 0, 0), t;
    } else if (A.data) {
      const t = A.data.slice(0);
      for (let i = 0; i < t.length; i++) t instanceof Uint8Array || t instanceof Uint8ClampedArray ? t[i] = Math.floor(Ml(t[i] / 255) * 255) : t[i] = Ml(t[i]);
      return { data: t, width: A.width, height: A.height };
    } else return et("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."), A;
  }
}
let o6A = 0;
class TT {
  constructor(A = null) {
    this.isTextureSource = true, Object.defineProperty(this, "id", { value: o6A++ }), this.uuid = Uo(), this.data = A, this.dataReady = true, this.version = 0;
  }
  getSize(A) {
    const t = this.data;
    return typeof HTMLVideoElement < "u" && t instanceof HTMLVideoElement ? A.set(t.videoWidth, t.videoHeight, 0) : typeof VideoFrame < "u" && t instanceof VideoFrame ? A.set(t.displayWidth, t.displayHeight, 0) : t !== null ? A.set(t.width, t.height, t.depth || 0) : A.set(0, 0, 0), A;
  }
  set needsUpdate(A) {
    A === true && this.version++;
  }
  toJSON(A) {
    const t = A === void 0 || typeof A == "string";
    if (!t && A.images[this.uuid] !== void 0) return A.images[this.uuid];
    const i = { uuid: this.uuid, url: "" }, n = this.data;
    if (n !== null) {
      let s;
      if (Array.isArray(n)) {
        s = [];
        for (let a = 0, r = n.length; a < r; a++) n[a].isDataTexture ? s.push(mR(n[a].image)) : s.push(mR(n[a]));
      } else s = mR(n);
      i.url = s;
    }
    return t || (A.images[this.uuid] = i), i;
  }
}
function mR(e) {
  return typeof HTMLImageElement < "u" && e instanceof HTMLImageElement || typeof HTMLCanvasElement < "u" && e instanceof HTMLCanvasElement || typeof ImageBitmap < "u" && e instanceof ImageBitmap ? a6A.getDataURL(e) : e.data ? { data: Array.from(e.data), width: e.width, height: e.height, type: e.data.constructor.name } : (et("Texture: Unable to serialize Texture."), {});
}
let r6A = 0;
const pR = new uA();
class gn extends Lc {
  constructor(A = gn.DEFAULT_IMAGE, t = gn.DEFAULT_MAPPING, i = Cg, n = Cg, s = Un, a = fl, r = xo, g = Xa, I = gn.DEFAULT_ANISOTROPY, C = qI) {
    super(), this.isTexture = true, Object.defineProperty(this, "id", { value: r6A++ }), this.uuid = Uo(), this.name = "", this.source = new TT(A), this.mipmaps = [], this.mapping = t, this.channel = 0, this.wrapS = i, this.wrapT = n, this.magFilter = s, this.minFilter = a, this.anisotropy = I, this.format = r, this.internalFormat = null, this.type = g, this.offset = new oe(0, 0), this.repeat = new oe(1, 1), this.center = new oe(0, 0), this.rotation = 0, this.matrixAutoUpdate = true, this.matrix = new wt(), this.generateMipmaps = true, this.premultiplyAlpha = false, this.flipY = true, this.unpackAlignment = 4, this.colorSpace = C, this.userData = {}, this.updateRanges = [], this.version = 0, this.onUpdate = null, this.renderTarget = null, this.isRenderTargetTexture = false, this.isArrayTexture = !!(A && A.depth && A.depth > 1), this.pmremVersion = 0, this.normalized = false;
  }
  get width() {
    return this.source.getSize(pR).x;
  }
  get height() {
    return this.source.getSize(pR).y;
  }
  get depth() {
    return this.source.getSize(pR).z;
  }
  get image() {
    return this.source.data;
  }
  set image(A) {
    this.source.data = A;
  }
  updateMatrix() {
    this.matrix.setUvTransform(this.offset.x, this.offset.y, this.repeat.x, this.repeat.y, this.rotation, this.center.x, this.center.y);
  }
  addUpdateRange(A, t) {
    this.updateRanges.push({ start: A, count: t });
  }
  clearUpdateRanges() {
    this.updateRanges.length = 0;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    return this.name = A.name, this.source = A.source, this.mipmaps = A.mipmaps.slice(0), this.mapping = A.mapping, this.channel = A.channel, this.wrapS = A.wrapS, this.wrapT = A.wrapT, this.magFilter = A.magFilter, this.minFilter = A.minFilter, this.anisotropy = A.anisotropy, this.format = A.format, this.internalFormat = A.internalFormat, this.type = A.type, this.normalized = A.normalized, this.offset.copy(A.offset), this.repeat.copy(A.repeat), this.center.copy(A.center), this.rotation = A.rotation, this.matrixAutoUpdate = A.matrixAutoUpdate, this.matrix.copy(A.matrix), this.generateMipmaps = A.generateMipmaps, this.premultiplyAlpha = A.premultiplyAlpha, this.flipY = A.flipY, this.unpackAlignment = A.unpackAlignment, this.colorSpace = A.colorSpace, this.renderTarget = A.renderTarget, this.isRenderTargetTexture = A.isRenderTargetTexture, this.isArrayTexture = A.isArrayTexture, this.userData = JSON.parse(JSON.stringify(A.userData)), this.needsUpdate = true, this;
  }
  setValues(A) {
    for (const t in A) {
      const i = A[t];
      if (i === void 0) {
        et(`Texture.setValues(): parameter '${t}' has value of undefined.`);
        continue;
      }
      const n = this[t];
      if (n === void 0) {
        et(`Texture.setValues(): property '${t}' does not exist.`);
        continue;
      }
      n && i && n.isVector2 && i.isVector2 || n && i && n.isVector3 && i.isVector3 || n && i && n.isMatrix3 && i.isMatrix3 ? n.copy(i) : this[t] = i;
    }
  }
  toJSON(A) {
    const t = A === void 0 || typeof A == "string";
    if (!t && A.textures[this.uuid] !== void 0) return A.textures[this.uuid];
    const i = { metadata: { version: 4.7, type: "Texture", generator: "Texture.toJSON" }, uuid: this.uuid, name: this.name, image: this.source.toJSON(A).uuid, mapping: this.mapping, channel: this.channel, repeat: [this.repeat.x, this.repeat.y], offset: [this.offset.x, this.offset.y], center: [this.center.x, this.center.y], rotation: this.rotation, wrap: [this.wrapS, this.wrapT], format: this.format, internalFormat: this.internalFormat, type: this.type, normalized: this.normalized, colorSpace: this.colorSpace, minFilter: this.minFilter, magFilter: this.magFilter, anisotropy: this.anisotropy, flipY: this.flipY, generateMipmaps: this.generateMipmaps, premultiplyAlpha: this.premultiplyAlpha, unpackAlignment: this.unpackAlignment };
    return Object.keys(this.userData).length > 0 && (i.userData = this.userData), t || (A.textures[this.uuid] = i), i;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
  transformUv(A) {
    if (this.mapping !== $oA) return A;
    if (A.applyMatrix3(this.matrix), A.x < 0 || A.x > 1) switch (this.wrapS) {
      case pg:
        A.x = A.x - Math.floor(A.x);
        break;
      case Cg:
        A.x = A.x < 0 ? 0 : 1;
        break;
      case jb:
        Math.abs(Math.floor(A.x) % 2) === 1 ? A.x = Math.ceil(A.x) - A.x : A.x = A.x - Math.floor(A.x);
        break;
    }
    if (A.y < 0 || A.y > 1) switch (this.wrapT) {
      case pg:
        A.y = A.y - Math.floor(A.y);
        break;
      case Cg:
        A.y = A.y < 0 ? 0 : 1;
        break;
      case jb:
        Math.abs(Math.floor(A.y) % 2) === 1 ? A.y = Math.ceil(A.y) - A.y : A.y = A.y - Math.floor(A.y);
        break;
    }
    return this.flipY && (A.y = 1 - A.y), A;
  }
  set needsUpdate(A) {
    A === true && (this.version++, this.source.needsUpdate = true);
  }
  set needsPMREMUpdate(A) {
    A === true && this.pmremVersion++;
  }
}
gn.DEFAULT_IMAGE = null;
gn.DEFAULT_MAPPING = $oA;
gn.DEFAULT_ANISOTROPY = 1;
const _Si = class _Si {
  constructor(A = 0, t = 0, i = 0, n = 1) {
    this.x = A, this.y = t, this.z = i, this.w = n;
  }
  get width() {
    return this.z;
  }
  set width(A) {
    this.z = A;
  }
  get height() {
    return this.w;
  }
  set height(A) {
    this.w = A;
  }
  set(A, t, i, n) {
    return this.x = A, this.y = t, this.z = i, this.w = n, this;
  }
  setScalar(A) {
    return this.x = A, this.y = A, this.z = A, this.w = A, this;
  }
  setX(A) {
    return this.x = A, this;
  }
  setY(A) {
    return this.y = A, this;
  }
  setZ(A) {
    return this.z = A, this;
  }
  setW(A) {
    return this.w = A, this;
  }
  setComponent(A, t) {
    switch (A) {
      case 0:
        this.x = t;
        break;
      case 1:
        this.y = t;
        break;
      case 2:
        this.z = t;
        break;
      case 3:
        this.w = t;
        break;
      default:
        throw new Error("THREE.Vector4: index is out of range: " + A);
    }
    return this;
  }
  getComponent(A) {
    switch (A) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      case 2:
        return this.z;
      case 3:
        return this.w;
      default:
        throw new Error("THREE.Vector4: index is out of range: " + A);
    }
  }
  clone() {
    return new this.constructor(this.x, this.y, this.z, this.w);
  }
  copy(A) {
    return this.x = A.x, this.y = A.y, this.z = A.z, this.w = A.w !== void 0 ? A.w : 1, this;
  }
  add(A) {
    return this.x += A.x, this.y += A.y, this.z += A.z, this.w += A.w, this;
  }
  addScalar(A) {
    return this.x += A, this.y += A, this.z += A, this.w += A, this;
  }
  addVectors(A, t) {
    return this.x = A.x + t.x, this.y = A.y + t.y, this.z = A.z + t.z, this.w = A.w + t.w, this;
  }
  addScaledVector(A, t) {
    return this.x += A.x * t, this.y += A.y * t, this.z += A.z * t, this.w += A.w * t, this;
  }
  sub(A) {
    return this.x -= A.x, this.y -= A.y, this.z -= A.z, this.w -= A.w, this;
  }
  subScalar(A) {
    return this.x -= A, this.y -= A, this.z -= A, this.w -= A, this;
  }
  subVectors(A, t) {
    return this.x = A.x - t.x, this.y = A.y - t.y, this.z = A.z - t.z, this.w = A.w - t.w, this;
  }
  multiply(A) {
    return this.x *= A.x, this.y *= A.y, this.z *= A.z, this.w *= A.w, this;
  }
  multiplyScalar(A) {
    return this.x *= A, this.y *= A, this.z *= A, this.w *= A, this;
  }
  applyMatrix4(A) {
    const t = this.x, i = this.y, n = this.z, s = this.w, a = A.elements;
    return this.x = a[0] * t + a[4] * i + a[8] * n + a[12] * s, this.y = a[1] * t + a[5] * i + a[9] * n + a[13] * s, this.z = a[2] * t + a[6] * i + a[10] * n + a[14] * s, this.w = a[3] * t + a[7] * i + a[11] * n + a[15] * s, this;
  }
  divide(A) {
    return this.x /= A.x, this.y /= A.y, this.z /= A.z, this.w /= A.w, this;
  }
  divideScalar(A) {
    return this.multiplyScalar(1 / A);
  }
  setAxisAngleFromQuaternion(A) {
    this.w = 2 * Math.acos(A.w);
    const t = Math.sqrt(1 - A.w * A.w);
    return t < 1e-4 ? (this.x = 1, this.y = 0, this.z = 0) : (this.x = A.x / t, this.y = A.y / t, this.z = A.z / t), this;
  }
  setAxisAngleFromRotationMatrix(A) {
    let t, i, n, s;
    const g = A.elements, I = g[0], C = g[4], B = g[8], c = g[1], E = g[5], d = g[9], f = g[2], m = g[6], p = g[10];
    if (Math.abs(C - c) < 0.01 && Math.abs(B - f) < 0.01 && Math.abs(d - m) < 0.01) {
      if (Math.abs(C + c) < 0.1 && Math.abs(B + f) < 0.1 && Math.abs(d + m) < 0.1 && Math.abs(I + E + p - 3) < 0.1) return this.set(1, 0, 0, 0), this;
      t = Math.PI;
      const S = (I + 1) / 2, b = (E + 1) / 2, L = (p + 1) / 2, x = (C + c) / 4, J = (B + f) / 4, R = (d + m) / 4;
      return S > b && S > L ? S < 0.01 ? (i = 0, n = 0.707106781, s = 0.707106781) : (i = Math.sqrt(S), n = x / i, s = J / i) : b > L ? b < 0.01 ? (i = 0.707106781, n = 0, s = 0.707106781) : (n = Math.sqrt(b), i = x / n, s = R / n) : L < 0.01 ? (i = 0.707106781, n = 0.707106781, s = 0) : (s = Math.sqrt(L), i = J / s, n = R / s), this.set(i, n, s, t), this;
    }
    let y = Math.sqrt((m - d) * (m - d) + (B - f) * (B - f) + (c - C) * (c - C));
    return Math.abs(y) < 1e-3 && (y = 1), this.x = (m - d) / y, this.y = (B - f) / y, this.z = (c - C) / y, this.w = Math.acos((I + E + p - 1) / 2), this;
  }
  setFromMatrixPosition(A) {
    const t = A.elements;
    return this.x = t[12], this.y = t[13], this.z = t[14], this.w = t[15], this;
  }
  min(A) {
    return this.x = Math.min(this.x, A.x), this.y = Math.min(this.y, A.y), this.z = Math.min(this.z, A.z), this.w = Math.min(this.w, A.w), this;
  }
  max(A) {
    return this.x = Math.max(this.x, A.x), this.y = Math.max(this.y, A.y), this.z = Math.max(this.z, A.z), this.w = Math.max(this.w, A.w), this;
  }
  clamp(A, t) {
    return this.x = vt(this.x, A.x, t.x), this.y = vt(this.y, A.y, t.y), this.z = vt(this.z, A.z, t.z), this.w = vt(this.w, A.w, t.w), this;
  }
  clampScalar(A, t) {
    return this.x = vt(this.x, A, t), this.y = vt(this.y, A, t), this.z = vt(this.z, A, t), this.w = vt(this.w, A, t), this;
  }
  clampLength(A, t) {
    const i = this.length();
    return this.divideScalar(i || 1).multiplyScalar(vt(i, A, t));
  }
  floor() {
    return this.x = Math.floor(this.x), this.y = Math.floor(this.y), this.z = Math.floor(this.z), this.w = Math.floor(this.w), this;
  }
  ceil() {
    return this.x = Math.ceil(this.x), this.y = Math.ceil(this.y), this.z = Math.ceil(this.z), this.w = Math.ceil(this.w), this;
  }
  round() {
    return this.x = Math.round(this.x), this.y = Math.round(this.y), this.z = Math.round(this.z), this.w = Math.round(this.w), this;
  }
  roundToZero() {
    return this.x = Math.trunc(this.x), this.y = Math.trunc(this.y), this.z = Math.trunc(this.z), this.w = Math.trunc(this.w), this;
  }
  negate() {
    return this.x = -this.x, this.y = -this.y, this.z = -this.z, this.w = -this.w, this;
  }
  dot(A) {
    return this.x * A.x + this.y * A.y + this.z * A.z + this.w * A.w;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z) + Math.abs(this.w);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  setLength(A) {
    return this.normalize().multiplyScalar(A);
  }
  lerp(A, t) {
    return this.x += (A.x - this.x) * t, this.y += (A.y - this.y) * t, this.z += (A.z - this.z) * t, this.w += (A.w - this.w) * t, this;
  }
  lerpVectors(A, t, i) {
    return this.x = A.x + (t.x - A.x) * i, this.y = A.y + (t.y - A.y) * i, this.z = A.z + (t.z - A.z) * i, this.w = A.w + (t.w - A.w) * i, this;
  }
  equals(A) {
    return A.x === this.x && A.y === this.y && A.z === this.z && A.w === this.w;
  }
  fromArray(A, t = 0) {
    return this.x = A[t], this.y = A[t + 1], this.z = A[t + 2], this.w = A[t + 3], this;
  }
  toArray(A = [], t = 0) {
    return A[t] = this.x, A[t + 1] = this.y, A[t + 2] = this.z, A[t + 3] = this.w, A;
  }
  fromBufferAttribute(A, t) {
    return this.x = A.getX(t), this.y = A.getY(t), this.z = A.getZ(t), this.w = A.getW(t), this;
  }
  random() {
    return this.x = Math.random(), this.y = Math.random(), this.z = Math.random(), this.w = Math.random(), this;
  }
  *[Symbol.iterator]() {
    yield this.x, yield this.y, yield this.z, yield this.w;
  }
};
_Si.prototype.isVector4 = true;
let Si = _Si;
class g6A extends Lc {
  constructor(A = 1, t = 1, i = {}) {
    super(), i = Object.assign({ generateMipmaps: false, internalFormat: null, minFilter: Un, depthBuffer: true, stencilBuffer: false, resolveColorBuffer: true, resolveDepthBuffer: true, resolveStencilBuffer: true, storeMultisampledColorBuffer: true, storeMultisampledDepthBuffer: true, storeMultisampledStencilBuffer: true, depthTexture: null, samples: 0, count: 1, depth: 1, multiview: false, useArrayDepthTexture: false }, i), this.isRenderTarget = true, this.width = A, this.height = t, this.depth = i.depth, this.scissor = new Si(0, 0, A, t), this.scissorTest = false, this.viewport = new Si(0, 0, A, t), this.textures = [];
    const n = { width: A, height: t, depth: i.depth }, s = new gn(n), a = i.count;
    for (let r = 0; r < a; r++) this.textures[r] = s.clone(), this.textures[r].isRenderTargetTexture = true, this.textures[r].renderTarget = this;
    this._setTextureOptions(i), this.depthBuffer = i.depthBuffer, this.stencilBuffer = i.stencilBuffer, this.resolveColorBuffer = i.resolveColorBuffer, this.resolveDepthBuffer = i.resolveDepthBuffer, this.resolveStencilBuffer = i.resolveStencilBuffer, this.storeMultisampledColorBuffer = i.storeMultisampledColorBuffer, this.storeMultisampledDepthBuffer = i.storeMultisampledDepthBuffer, this.storeMultisampledStencilBuffer = i.storeMultisampledStencilBuffer, this._depthTexture = null, this.depthTexture = i.depthTexture, this.samples = i.samples, this.multiview = i.multiview, this.useArrayDepthTexture = i.useArrayDepthTexture;
  }
  _setTextureOptions(A = {}) {
    const t = { minFilter: Un, generateMipmaps: false, flipY: false, internalFormat: null };
    A.mapping !== void 0 && (t.mapping = A.mapping), A.wrapS !== void 0 && (t.wrapS = A.wrapS), A.wrapT !== void 0 && (t.wrapT = A.wrapT), A.wrapR !== void 0 && (t.wrapR = A.wrapR), A.magFilter !== void 0 && (t.magFilter = A.magFilter), A.minFilter !== void 0 && (t.minFilter = A.minFilter), A.format !== void 0 && (t.format = A.format), A.type !== void 0 && (t.type = A.type), A.anisotropy !== void 0 && (t.anisotropy = A.anisotropy), A.colorSpace !== void 0 && (t.colorSpace = A.colorSpace), A.flipY !== void 0 && (t.flipY = A.flipY), A.generateMipmaps !== void 0 && (t.generateMipmaps = A.generateMipmaps), A.internalFormat !== void 0 && (t.internalFormat = A.internalFormat);
    for (let i = 0; i < this.textures.length; i++) this.textures[i].setValues(t);
  }
  get texture() {
    return this.textures[0];
  }
  set texture(A) {
    this.textures[0] = A;
  }
  set depthTexture(A) {
    this._depthTexture !== null && this._depthTexture.renderTarget === this && (this._depthTexture.renderTarget = null), A !== null && A.renderTarget === null && (A.renderTarget = this), this._depthTexture = A;
  }
  get depthTexture() {
    return this._depthTexture;
  }
  setSize(A, t, i = 1) {
    if (this.width !== A || this.height !== t || this.depth !== i) {
      this.width = A, this.height = t, this.depth = i;
      for (let n = 0, s = this.textures.length; n < s; n++) this.textures[n].image.width = A, this.textures[n].image.height = t, this.textures[n].image.depth = i, this.textures[n].isData3DTexture !== true && (this.textures[n].isArrayTexture = this.textures[n].image.depth > 1);
      this.dispose();
    }
    this.viewport.set(0, 0, A, t), this.scissor.set(0, 0, A, t);
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    this.width = A.width, this.height = A.height, this.depth = A.depth, this.scissor.copy(A.scissor), this.scissorTest = A.scissorTest, this.viewport.copy(A.viewport), this.textures.length = 0;
    for (let t = 0, i = A.textures.length; t < i; t++) {
      this.textures[t] = A.textures[t].clone(), this.textures[t].isRenderTargetTexture = true, this.textures[t].renderTarget = this;
      const n = Object.assign({}, A.textures[t].image);
      this.textures[t].source = new TT(n);
    }
    if (this.depthBuffer = A.depthBuffer, this.stencilBuffer = A.stencilBuffer, this.resolveColorBuffer = A.resolveColorBuffer, this.resolveDepthBuffer = A.resolveDepthBuffer, this.resolveStencilBuffer = A.resolveStencilBuffer, this.storeMultisampledColorBuffer = A.storeMultisampledColorBuffer, this.storeMultisampledDepthBuffer = A.storeMultisampledDepthBuffer, this.storeMultisampledStencilBuffer = A.storeMultisampledStencilBuffer, A.depthTexture !== null) if (A.depthTexture.renderTarget === A) {
      const t = A.depthTexture.clone();
      t.renderTarget = null, this.depthTexture = t;
    } else this.depthTexture = A.depthTexture;
    return this.samples = A.samples, this.multiview = A.multiview, this.useArrayDepthTexture = A.useArrayDepthTexture, this;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
}
class Ps extends g6A {
  constructor(A = 1, t = 1, i = {}) {
    super(A, t, i), this.isWebGLRenderTarget = true;
  }
}
class lrA extends gn {
  constructor(A = null, t = 1, i = 1, n = 1) {
    super(null), this.isDataArrayTexture = true, this.image = { data: A, width: t, height: i, depth: n }, this.magFilter = Gn, this.minFilter = Gn, this.wrapR = Cg, this.generateMipmaps = false, this.flipY = false, this.unpackAlignment = 1, this.layerUpdates = /* @__PURE__ */ new Set();
  }
  copy(A) {
    return super.copy(A), this.wrapR = A.wrapR, this;
  }
  addLayerUpdate(A) {
    this.layerUpdates.add(A);
  }
  clearLayerUpdates() {
    this.layerUpdates.clear();
  }
}
class l6A extends gn {
  constructor(A = null, t = 1, i = 1, n = 1) {
    super(null), this.isData3DTexture = true, this.image = { data: A, width: t, height: i, depth: n }, this.magFilter = Gn, this.minFilter = Gn, this.wrapR = Cg, this.generateMipmaps = false, this.flipY = false, this.unpackAlignment = 1;
  }
  copy(A) {
    return super.copy(A), this.wrapR = A.wrapR, this;
  }
}
const _Qt = class _Qt {
  constructor(A, t, i, n, s, a, r, g, I, C, B, c, E, d, f, m) {
    this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], A !== void 0 && this.set(A, t, i, n, s, a, r, g, I, C, B, c, E, d, f, m);
  }
  set(A, t, i, n, s, a, r, g, I, C, B, c, E, d, f, m) {
    const p = this.elements;
    return p[0] = A, p[4] = t, p[8] = i, p[12] = n, p[1] = s, p[5] = a, p[9] = r, p[13] = g, p[2] = I, p[6] = C, p[10] = B, p[14] = c, p[3] = E, p[7] = d, p[11] = f, p[15] = m, this;
  }
  identity() {
    return this.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1), this;
  }
  clone() {
    return new _Qt().fromArray(this.elements);
  }
  copy(A) {
    const t = this.elements, i = A.elements;
    return t[0] = i[0], t[1] = i[1], t[2] = i[2], t[3] = i[3], t[4] = i[4], t[5] = i[5], t[6] = i[6], t[7] = i[7], t[8] = i[8], t[9] = i[9], t[10] = i[10], t[11] = i[11], t[12] = i[12], t[13] = i[13], t[14] = i[14], t[15] = i[15], this;
  }
  copyPosition(A) {
    const t = this.elements, i = A.elements;
    return t[12] = i[12], t[13] = i[13], t[14] = i[14], this;
  }
  setFromMatrix3(A) {
    const t = A.elements;
    return this.set(t[0], t[3], t[6], 0, t[1], t[4], t[7], 0, t[2], t[5], t[8], 0, 0, 0, 0, 1), this;
  }
  extractBasis(A, t, i) {
    return this.determinantAffine() === 0 ? (A.set(1, 0, 0), t.set(0, 1, 0), i.set(0, 0, 1), this) : (A.setFromMatrixColumn(this, 0), t.setFromMatrixColumn(this, 1), i.setFromMatrixColumn(this, 2), this);
  }
  makeBasis(A, t, i) {
    return this.set(A.x, t.x, i.x, 0, A.y, t.y, i.y, 0, A.z, t.z, i.z, 0, 0, 0, 0, 1), this;
  }
  extractRotation(A) {
    if (A.determinantAffine() === 0) return this.identity();
    const t = this.elements, i = A.elements, n = 1 / TB.setFromMatrixColumn(A, 0).length(), s = 1 / TB.setFromMatrixColumn(A, 1).length(), a = 1 / TB.setFromMatrixColumn(A, 2).length();
    return t[0] = i[0] * n, t[1] = i[1] * n, t[2] = i[2] * n, t[3] = 0, t[4] = i[4] * s, t[5] = i[5] * s, t[6] = i[6] * s, t[7] = 0, t[8] = i[8] * a, t[9] = i[9] * a, t[10] = i[10] * a, t[11] = 0, t[12] = 0, t[13] = 0, t[14] = 0, t[15] = 1, this;
  }
  makeRotationFromEuler(A) {
    const t = this.elements, i = A.x, n = A.y, s = A.z, a = Math.cos(i), r = Math.sin(i), g = Math.cos(n), I = Math.sin(n), C = Math.cos(s), B = Math.sin(s);
    if (A.order === "XYZ") {
      const c = a * C, E = a * B, d = r * C, f = r * B;
      t[0] = g * C, t[4] = -g * B, t[8] = I, t[1] = E + d * I, t[5] = c - f * I, t[9] = -r * g, t[2] = f - c * I, t[6] = d + E * I, t[10] = a * g;
    } else if (A.order === "YXZ") {
      const c = g * C, E = g * B, d = I * C, f = I * B;
      t[0] = c + f * r, t[4] = d * r - E, t[8] = a * I, t[1] = a * B, t[5] = a * C, t[9] = -r, t[2] = E * r - d, t[6] = f + c * r, t[10] = a * g;
    } else if (A.order === "ZXY") {
      const c = g * C, E = g * B, d = I * C, f = I * B;
      t[0] = c - f * r, t[4] = -a * B, t[8] = d + E * r, t[1] = E + d * r, t[5] = a * C, t[9] = f - c * r, t[2] = -a * I, t[6] = r, t[10] = a * g;
    } else if (A.order === "ZYX") {
      const c = a * C, E = a * B, d = r * C, f = r * B;
      t[0] = g * C, t[4] = d * I - E, t[8] = c * I + f, t[1] = g * B, t[5] = f * I + c, t[9] = E * I - d, t[2] = -I, t[6] = r * g, t[10] = a * g;
    } else if (A.order === "YZX") {
      const c = a * g, E = a * I, d = r * g, f = r * I;
      t[0] = g * C, t[4] = f - c * B, t[8] = d * B + E, t[1] = B, t[5] = a * C, t[9] = -r * C, t[2] = -I * C, t[6] = E * B + d, t[10] = c - f * B;
    } else if (A.order === "XZY") {
      const c = a * g, E = a * I, d = r * g, f = r * I;
      t[0] = g * C, t[4] = -B, t[8] = I * C, t[1] = c * B + f, t[5] = a * C, t[9] = E * B - d, t[2] = d * B - E, t[6] = r * C, t[10] = f * B + c;
    }
    return t[3] = 0, t[7] = 0, t[11] = 0, t[12] = 0, t[13] = 0, t[14] = 0, t[15] = 1, this;
  }
  makeRotationFromQuaternion(A) {
    return this.compose(I6A, A, c6A);
  }
  lookAt(A, t, i) {
    const n = this.elements;
    return Wa.subVectors(A, t), Wa.lengthSq() === 0 && (Wa.z = 1), Wa.normalize(), UI.crossVectors(i, Wa), UI.lengthSq() === 0 && (Math.abs(i.z) === 1 ? Wa.x += 1e-4 : Wa.z += 1e-4, Wa.normalize(), UI.crossVectors(i, Wa)), UI.normalize(), ly.crossVectors(Wa, UI), n[0] = UI.x, n[4] = ly.x, n[8] = Wa.x, n[1] = UI.y, n[5] = ly.y, n[9] = Wa.y, n[2] = UI.z, n[6] = ly.z, n[10] = Wa.z, this;
  }
  multiply(A) {
    return this.multiplyMatrices(this, A);
  }
  premultiply(A) {
    return this.multiplyMatrices(A, this);
  }
  multiplyMatrices(A, t) {
    const i = A.elements, n = t.elements, s = this.elements, a = i[0], r = i[4], g = i[8], I = i[12], C = i[1], B = i[5], c = i[9], E = i[13], d = i[2], f = i[6], m = i[10], p = i[14], y = i[3], S = i[7], b = i[11], L = i[15], x = n[0], J = n[4], R = n[8], Y = n[12], O = n[1], P = n[5], z = n[9], q = n[13], H = n[2], W = n[6], _ = n[10], nA = n[14], rA = n[3], CA = n[7], BA = n[11], hA = n[15];
    return s[0] = a * x + r * O + g * H + I * rA, s[4] = a * J + r * P + g * W + I * CA, s[8] = a * R + r * z + g * _ + I * BA, s[12] = a * Y + r * q + g * nA + I * hA, s[1] = C * x + B * O + c * H + E * rA, s[5] = C * J + B * P + c * W + E * CA, s[9] = C * R + B * z + c * _ + E * BA, s[13] = C * Y + B * q + c * nA + E * hA, s[2] = d * x + f * O + m * H + p * rA, s[6] = d * J + f * P + m * W + p * CA, s[10] = d * R + f * z + m * _ + p * BA, s[14] = d * Y + f * q + m * nA + p * hA, s[3] = y * x + S * O + b * H + L * rA, s[7] = y * J + S * P + b * W + L * CA, s[11] = y * R + S * z + b * _ + L * BA, s[15] = y * Y + S * q + b * nA + L * hA, this;
  }
  multiplyScalar(A) {
    const t = this.elements;
    return t[0] *= A, t[4] *= A, t[8] *= A, t[12] *= A, t[1] *= A, t[5] *= A, t[9] *= A, t[13] *= A, t[2] *= A, t[6] *= A, t[10] *= A, t[14] *= A, t[3] *= A, t[7] *= A, t[11] *= A, t[15] *= A, this;
  }
  determinant() {
    const A = this.elements, t = A[0], i = A[4], n = A[8], s = A[12], a = A[1], r = A[5], g = A[9], I = A[13], C = A[2], B = A[6], c = A[10], E = A[14], d = A[3], f = A[7], m = A[11], p = A[15], y = g * E - I * c, S = r * E - I * B, b = r * c - g * B, L = a * E - I * C, x = a * c - g * C, J = a * B - r * C;
    return t * (f * y - m * S + p * b) - i * (d * y - m * L + p * x) + n * (d * S - f * L + p * J) - s * (d * b - f * x + m * J);
  }
  determinantAffine() {
    const A = this.elements, t = A[0], i = A[4], n = A[8], s = A[1], a = A[5], r = A[9], g = A[2], I = A[6], C = A[10];
    return t * (a * C - r * I) - i * (s * C - r * g) + n * (s * I - a * g);
  }
  transpose() {
    const A = this.elements;
    let t;
    return t = A[1], A[1] = A[4], A[4] = t, t = A[2], A[2] = A[8], A[8] = t, t = A[6], A[6] = A[9], A[9] = t, t = A[3], A[3] = A[12], A[12] = t, t = A[7], A[7] = A[13], A[13] = t, t = A[11], A[11] = A[14], A[14] = t, this;
  }
  setPosition(A, t, i) {
    const n = this.elements;
    return A.isVector3 ? (n[12] = A.x, n[13] = A.y, n[14] = A.z) : (n[12] = A, n[13] = t, n[14] = i), this;
  }
  invert() {
    const A = this.elements, t = A[0], i = A[1], n = A[2], s = A[3], a = A[4], r = A[5], g = A[6], I = A[7], C = A[8], B = A[9], c = A[10], E = A[11], d = A[12], f = A[13], m = A[14], p = A[15], y = t * r - i * a, S = t * g - n * a, b = t * I - s * a, L = i * g - n * r, x = i * I - s * r, J = n * I - s * g, R = C * f - B * d, Y = C * m - c * d, O = C * p - E * d, P = B * m - c * f, z = B * p - E * f, q = c * p - E * m, H = y * q - S * z + b * P + L * O - x * Y + J * R;
    if (H === 0) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const W = 1 / H;
    return A[0] = (r * q - g * z + I * P) * W, A[1] = (n * z - i * q - s * P) * W, A[2] = (f * J - m * x + p * L) * W, A[3] = (c * x - B * J - E * L) * W, A[4] = (g * O - a * q - I * Y) * W, A[5] = (t * q - n * O + s * Y) * W, A[6] = (m * b - d * J - p * S) * W, A[7] = (C * J - c * b + E * S) * W, A[8] = (a * z - r * O + I * R) * W, A[9] = (i * O - t * z - s * R) * W, A[10] = (d * x - f * b + p * y) * W, A[11] = (B * b - C * x - E * y) * W, A[12] = (r * Y - a * P - g * R) * W, A[13] = (t * P - i * Y + n * R) * W, A[14] = (f * S - d * L - m * y) * W, A[15] = (C * L - B * S + c * y) * W, this;
  }
  scale(A) {
    const t = this.elements, i = A.x, n = A.y, s = A.z;
    return t[0] *= i, t[4] *= n, t[8] *= s, t[1] *= i, t[5] *= n, t[9] *= s, t[2] *= i, t[6] *= n, t[10] *= s, t[3] *= i, t[7] *= n, t[11] *= s, this;
  }
  getMaxScaleOnAxis() {
    const A = this.elements, t = A[0] * A[0] + A[1] * A[1] + A[2] * A[2], i = A[4] * A[4] + A[5] * A[5] + A[6] * A[6], n = A[8] * A[8] + A[9] * A[9] + A[10] * A[10];
    return Math.sqrt(Math.max(t, i, n));
  }
  makeTranslation(A, t, i) {
    return A.isVector3 ? this.set(1, 0, 0, A.x, 0, 1, 0, A.y, 0, 0, 1, A.z, 0, 0, 0, 1) : this.set(1, 0, 0, A, 0, 1, 0, t, 0, 0, 1, i, 0, 0, 0, 1), this;
  }
  makeRotationX(A) {
    const t = Math.cos(A), i = Math.sin(A);
    return this.set(1, 0, 0, 0, 0, t, -i, 0, 0, i, t, 0, 0, 0, 0, 1), this;
  }
  makeRotationY(A) {
    const t = Math.cos(A), i = Math.sin(A);
    return this.set(t, 0, i, 0, 0, 1, 0, 0, -i, 0, t, 0, 0, 0, 0, 1), this;
  }
  makeRotationZ(A) {
    const t = Math.cos(A), i = Math.sin(A);
    return this.set(t, -i, 0, 0, i, t, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1), this;
  }
  makeRotationAxis(A, t) {
    const i = Math.cos(t), n = Math.sin(t), s = 1 - i, a = A.x, r = A.y, g = A.z, I = s * a, C = s * r;
    return this.set(I * a + i, I * r - n * g, I * g + n * r, 0, I * r + n * g, C * r + i, C * g - n * a, 0, I * g - n * r, C * g + n * a, s * g * g + i, 0, 0, 0, 0, 1), this;
  }
  makeScale(A, t, i) {
    return this.set(A, 0, 0, 0, 0, t, 0, 0, 0, 0, i, 0, 0, 0, 0, 1), this;
  }
  makeShear(A, t, i, n, s, a) {
    return this.set(1, i, s, 0, A, 1, a, 0, t, n, 1, 0, 0, 0, 0, 1), this;
  }
  compose(A, t, i) {
    const n = this.elements, s = t._x, a = t._y, r = t._z, g = t._w, I = s + s, C = a + a, B = r + r, c = s * I, E = s * C, d = s * B, f = a * C, m = a * B, p = r * B, y = g * I, S = g * C, b = g * B, L = i.x, x = i.y, J = i.z;
    return n[0] = (1 - (f + p)) * L, n[1] = (E + b) * L, n[2] = (d - S) * L, n[3] = 0, n[4] = (E - b) * x, n[5] = (1 - (c + p)) * x, n[6] = (m + y) * x, n[7] = 0, n[8] = (d + S) * J, n[9] = (m - y) * J, n[10] = (1 - (c + f)) * J, n[11] = 0, n[12] = A.x, n[13] = A.y, n[14] = A.z, n[15] = 1, this;
  }
  decompose(A, t, i) {
    const n = this.elements;
    A.x = n[12], A.y = n[13], A.z = n[14];
    const s = this.determinantAffine();
    if (s === 0) return i.set(1, 1, 1), t.identity(), this;
    let a = TB.set(n[0], n[1], n[2]).length();
    const r = TB.set(n[4], n[5], n[6]).length(), g = TB.set(n[8], n[9], n[10]).length();
    s < 0 && (a = -a), ar.copy(this);
    const I = 1 / a, C = 1 / r, B = 1 / g;
    return ar.elements[0] *= I, ar.elements[1] *= I, ar.elements[2] *= I, ar.elements[4] *= C, ar.elements[5] *= C, ar.elements[6] *= C, ar.elements[8] *= B, ar.elements[9] *= B, ar.elements[10] *= B, t.setFromRotationMatrix(ar), i.x = a, i.y = r, i.z = g, this;
  }
  makePerspective(A, t, i, n, s, a, r = ug, g = false) {
    const I = this.elements, C = 2 * s / (t - A), B = 2 * s / (i - n), c = (t + A) / (t - A), E = (i + n) / (i - n);
    let d, f;
    if (g) d = s / (a - s), f = a * s / (a - s);
    else if (r === ug) d = -(a + s) / (a - s), f = -2 * a * s / (a - s);
    else if (r === hm) d = -a / (a - s), f = -a * s / (a - s);
    else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: " + r);
    return I[0] = C, I[4] = 0, I[8] = c, I[12] = 0, I[1] = 0, I[5] = B, I[9] = E, I[13] = 0, I[2] = 0, I[6] = 0, I[10] = d, I[14] = f, I[3] = 0, I[7] = 0, I[11] = -1, I[15] = 0, this;
  }
  makeOrthographic(A, t, i, n, s, a, r = ug, g = false) {
    const I = this.elements, C = 2 / (t - A), B = 2 / (i - n), c = -(t + A) / (t - A), E = -(i + n) / (i - n);
    let d, f;
    if (g) d = 1 / (a - s), f = a / (a - s);
    else if (r === ug) d = -2 / (a - s), f = -(a + s) / (a - s);
    else if (r === hm) d = -1 / (a - s), f = -s / (a - s);
    else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: " + r);
    return I[0] = C, I[4] = 0, I[8] = 0, I[12] = c, I[1] = 0, I[5] = B, I[9] = 0, I[13] = E, I[2] = 0, I[6] = 0, I[10] = d, I[14] = f, I[3] = 0, I[7] = 0, I[11] = 0, I[15] = 1, this;
  }
  equals(A) {
    const t = this.elements, i = A.elements;
    for (let n = 0; n < 16; n++) if (t[n] !== i[n]) return false;
    return true;
  }
  fromArray(A, t = 0) {
    for (let i = 0; i < 16; i++) this.elements[i] = A[i + t];
    return this;
  }
  toArray(A = [], t = 0) {
    const i = this.elements;
    return A[t] = i[0], A[t + 1] = i[1], A[t + 2] = i[2], A[t + 3] = i[3], A[t + 4] = i[4], A[t + 5] = i[5], A[t + 6] = i[6], A[t + 7] = i[7], A[t + 8] = i[8], A[t + 9] = i[9], A[t + 10] = i[10], A[t + 11] = i[11], A[t + 12] = i[12], A[t + 13] = i[13], A[t + 14] = i[14], A[t + 15] = i[15], A;
  }
};
_Qt.prototype.isMatrix4 = true;
let Qt = _Qt;
const TB = new uA(), ar = new Qt(), I6A = new uA(0, 0, 0), c6A = new uA(1, 1, 1), UI = new uA(), ly = new uA(), Wa = new uA(), ZV = new Qt(), qV = new Sa();
class yg {
  constructor(A = 0, t = 0, i = 0, n = yg.DEFAULT_ORDER) {
    this.isEuler = true, this._x = A, this._y = t, this._z = i, this._order = n;
  }
  get x() {
    return this._x;
  }
  set x(A) {
    this._x = A, this._onChangeCallback();
  }
  get y() {
    return this._y;
  }
  set y(A) {
    this._y = A, this._onChangeCallback();
  }
  get z() {
    return this._z;
  }
  set z(A) {
    this._z = A, this._onChangeCallback();
  }
  get order() {
    return this._order;
  }
  set order(A) {
    this._order = A, this._onChangeCallback();
  }
  set(A, t, i, n = this._order) {
    return this._x = A, this._y = t, this._z = i, this._order = n, this._onChangeCallback(), this;
  }
  clone() {
    return new this.constructor(this._x, this._y, this._z, this._order);
  }
  copy(A) {
    return this._x = A._x, this._y = A._y, this._z = A._z, this._order = A._order, this._onChangeCallback(), this;
  }
  setFromRotationMatrix(A, t = this._order, i = true) {
    const n = A.elements, s = n[0], a = n[4], r = n[8], g = n[1], I = n[5], C = n[9], B = n[2], c = n[6], E = n[10];
    switch (t) {
      case "XYZ":
        this._y = Math.asin(vt(r, -1, 1)), Math.abs(r) < 0.9999999 ? (this._x = Math.atan2(-C, E), this._z = Math.atan2(-a, s)) : (this._x = Math.atan2(c, I), this._z = 0);
        break;
      case "YXZ":
        this._x = Math.asin(-vt(C, -1, 1)), Math.abs(C) < 0.9999999 ? (this._y = Math.atan2(r, E), this._z = Math.atan2(g, I)) : (this._y = Math.atan2(-B, s), this._z = 0);
        break;
      case "ZXY":
        this._x = Math.asin(vt(c, -1, 1)), Math.abs(c) < 0.9999999 ? (this._y = Math.atan2(-B, E), this._z = Math.atan2(-a, I)) : (this._y = 0, this._z = Math.atan2(g, s));
        break;
      case "ZYX":
        this._y = Math.asin(-vt(B, -1, 1)), Math.abs(B) < 0.9999999 ? (this._x = Math.atan2(c, E), this._z = Math.atan2(g, s)) : (this._x = 0, this._z = Math.atan2(-a, I));
        break;
      case "YZX":
        this._z = Math.asin(vt(g, -1, 1)), Math.abs(g) < 0.9999999 ? (this._x = Math.atan2(-C, I), this._y = Math.atan2(-B, s)) : (this._x = 0, this._y = Math.atan2(r, E));
        break;
      case "XZY":
        this._z = Math.asin(-vt(a, -1, 1)), Math.abs(a) < 0.9999999 ? (this._x = Math.atan2(c, I), this._y = Math.atan2(r, s)) : (this._x = Math.atan2(-C, E), this._y = 0);
        break;
      default:
        et("Euler: .setFromRotationMatrix() encountered an unknown order: " + t);
    }
    return this._order = t, i === true && this._onChangeCallback(), this;
  }
  setFromQuaternion(A, t, i) {
    return ZV.makeRotationFromQuaternion(A), this.setFromRotationMatrix(ZV, t, i);
  }
  setFromVector3(A, t = this._order) {
    return this.set(A.x, A.y, A.z, t);
  }
  reorder(A) {
    return qV.setFromEuler(this), this.setFromQuaternion(qV, A);
  }
  equals(A) {
    return A._x === this._x && A._y === this._y && A._z === this._z && A._order === this._order;
  }
  fromArray(A) {
    return this._x = A[0], this._y = A[1], this._z = A[2], A[3] !== void 0 && (this._order = A[3]), this._onChangeCallback(), this;
  }
  toArray(A = [], t = 0) {
    return A[t] = this._x, A[t + 1] = this._y, A[t + 2] = this._z, A[t + 3] = this._order, A;
  }
  _onChange(A) {
    return this._onChangeCallback = A, this;
  }
  _onChangeCallback() {
  }
  *[Symbol.iterator]() {
    yield this._x, yield this._y, yield this._z, yield this._order;
  }
}
yg.DEFAULT_ORDER = "XYZ";
class OT {
  constructor() {
    this.mask = 1;
  }
  set(A) {
    this.mask = (1 << A | 0) >>> 0;
  }
  enable(A) {
    this.mask |= 1 << A | 0;
  }
  enableAll() {
    this.mask = -1;
  }
  toggle(A) {
    this.mask ^= 1 << A | 0;
  }
  disable(A) {
    this.mask &= ~(1 << A | 0);
  }
  disableAll() {
    this.mask = 0;
  }
  test(A) {
    return (this.mask & A.mask) !== 0;
  }
  isEnabled(A) {
    return (this.mask & (1 << A | 0)) !== 0;
  }
}
let C6A = 0;
const VV = new uA(), OB = new Sa(), il = new Qt(), Iy = new uA(), Mh = new uA(), u6A = new uA(), B6A = new Sa(), PV = new uA(1, 0, 0), zV = new uA(0, 1, 0), XV = new uA(0, 0, 1), $V = { type: "added" }, E6A = { type: "removed" }, HB = { type: "childadded", child: null }, wR = { type: "childremoved", child: null };
class xi extends Lc {
  constructor() {
    super(), this.isObject3D = true, Object.defineProperty(this, "id", { value: C6A++ }), this.uuid = Uo(), this.name = "", this.type = "Object3D", this.parent = null, this.children = [], this.up = xi.DEFAULT_UP.clone();
    const A = new uA(), t = new yg(), i = new Sa(), n = new uA(1, 1, 1);
    function s() {
      i.setFromEuler(t, false);
    }
    function a() {
      t.setFromQuaternion(i, void 0, false);
    }
    t._onChange(s), i._onChange(a), Object.defineProperties(this, { position: { configurable: true, enumerable: true, value: A }, rotation: { configurable: true, enumerable: true, value: t }, quaternion: { configurable: true, enumerable: true, value: i }, scale: { configurable: true, enumerable: true, value: n }, modelViewMatrix: { value: new Qt() }, normalMatrix: { value: new wt() } }), this.matrix = new Qt(), this.matrixWorld = new Qt(), this.matrixAutoUpdate = xi.DEFAULT_MATRIX_AUTO_UPDATE, this.matrixWorldAutoUpdate = xi.DEFAULT_MATRIX_WORLD_AUTO_UPDATE, this.matrixWorldNeedsUpdate = false, this.layers = new OT(), this.visible = true, this.castShadow = false, this.receiveShadow = false, this.frustumCulled = true, this.renderOrder = 0, this.animations = [], this.customDepthMaterial = void 0, this.customDistanceMaterial = void 0, this.static = false, this.userData = {}, this.pivot = null;
  }
  onBeforeShadow() {
  }
  onAfterShadow() {
  }
  onBeforeRender() {
  }
  onAfterRender() {
  }
  applyMatrix4(A) {
    this.matrixAutoUpdate && this.updateMatrix(), this.matrix.premultiply(A), this.matrix.decompose(this.position, this.quaternion, this.scale);
  }
  applyQuaternion(A) {
    return this.quaternion.premultiply(A), this;
  }
  setRotationFromAxisAngle(A, t) {
    this.quaternion.setFromAxisAngle(A, t);
  }
  setRotationFromEuler(A) {
    this.quaternion.setFromEuler(A, true);
  }
  setRotationFromMatrix(A) {
    this.quaternion.setFromRotationMatrix(A);
  }
  setRotationFromQuaternion(A) {
    this.quaternion.copy(A);
  }
  rotateOnAxis(A, t) {
    return OB.setFromAxisAngle(A, t), this.quaternion.multiply(OB), this;
  }
  rotateOnWorldAxis(A, t) {
    return OB.setFromAxisAngle(A, t), this.quaternion.premultiply(OB), this;
  }
  rotateX(A) {
    return this.rotateOnAxis(PV, A);
  }
  rotateY(A) {
    return this.rotateOnAxis(zV, A);
  }
  rotateZ(A) {
    return this.rotateOnAxis(XV, A);
  }
  translateOnAxis(A, t) {
    return VV.copy(A).applyQuaternion(this.quaternion), this.position.add(VV.multiplyScalar(t)), this;
  }
  translateX(A) {
    return this.translateOnAxis(PV, A);
  }
  translateY(A) {
    return this.translateOnAxis(zV, A);
  }
  translateZ(A) {
    return this.translateOnAxis(XV, A);
  }
  localToWorld(A) {
    return this.updateWorldMatrix(true, false), A.applyMatrix4(this.matrixWorld);
  }
  worldToLocal(A) {
    return this.updateWorldMatrix(true, false), A.applyMatrix4(il.copy(this.matrixWorld).invert());
  }
  lookAt(A, t, i) {
    A.isVector3 ? Iy.copy(A) : Iy.set(A, t, i);
    const n = this.parent;
    this.updateWorldMatrix(true, false), Mh.setFromMatrixPosition(this.matrixWorld), this.isCamera || this.isLight ? il.lookAt(Mh, Iy, this.up) : il.lookAt(Iy, Mh, this.up), this.quaternion.setFromRotationMatrix(il), n && (il.extractRotation(n.matrixWorld), OB.setFromRotationMatrix(il), this.quaternion.premultiply(OB.invert()));
  }
  add(A) {
    if (arguments.length > 1) {
      for (let t = 0; t < arguments.length; t++) this.add(arguments[t]);
      return this;
    }
    return A === this ? (lt("Object3D.add: object can't be added as a child of itself.", A), this) : (A && A.isObject3D ? (A.removeFromParent(), A.parent = this, this.children.push(A), A.dispatchEvent($V), HB.child = A, this.dispatchEvent(HB), HB.child = null) : lt("Object3D.add: object not an instance of THREE.Object3D.", A), this);
  }
  remove(A) {
    if (arguments.length > 1) {
      for (let i = 0; i < arguments.length; i++) this.remove(arguments[i]);
      return this;
    }
    const t = this.children.indexOf(A);
    return t !== -1 && (A.parent = null, this.children.splice(t, 1), A.dispatchEvent(E6A), wR.child = A, this.dispatchEvent(wR), wR.child = null), this;
  }
  removeFromParent() {
    const A = this.parent;
    return A !== null && A.remove(this), this;
  }
  clear() {
    return this.remove(...this.children);
  }
  attach(A) {
    return this.updateWorldMatrix(true, false), il.copy(this.matrixWorld).invert(), A.parent !== null && (A.parent.updateWorldMatrix(true, false), il.multiply(A.parent.matrixWorld)), A.applyMatrix4(il), A.removeFromParent(), A.parent = this, this.children.push(A), A.updateWorldMatrix(false, true), A.dispatchEvent($V), HB.child = A, this.dispatchEvent(HB), HB.child = null, this;
  }
  getObjectById(A) {
    return this.getObjectByProperty("id", A);
  }
  getObjectByName(A) {
    return this.getObjectByProperty("name", A);
  }
  getObjectByProperty(A, t) {
    if (this[A] === t) return this;
    for (let i = 0, n = this.children.length; i < n; i++) {
      const a = this.children[i].getObjectByProperty(A, t);
      if (a !== void 0) return a;
    }
  }
  getObjectsByProperty(A, t, i = []) {
    this[A] === t && i.push(this);
    const n = this.children;
    for (let s = 0, a = n.length; s < a; s++) n[s].getObjectsByProperty(A, t, i);
    return i;
  }
  getWorldPosition(A) {
    return this.updateWorldMatrix(true, false), A.setFromMatrixPosition(this.matrixWorld);
  }
  getWorldQuaternion(A) {
    return this.updateWorldMatrix(true, false), this.matrixWorld.decompose(Mh, A, u6A), A;
  }
  getWorldScale(A) {
    return this.updateWorldMatrix(true, false), this.matrixWorld.decompose(Mh, B6A, A), A;
  }
  getWorldDirection(A) {
    this.updateWorldMatrix(true, false);
    const t = this.matrixWorld.elements;
    return A.set(t[8], t[9], t[10]).normalize();
  }
  raycast() {
  }
  intersectsFrustum() {
  }
  traverse(A) {
    A(this);
    const t = this.children;
    for (let i = 0, n = t.length; i < n; i++) t[i].traverse(A);
  }
  traverseVisible(A) {
    if (this.visible === false) return;
    A(this);
    const t = this.children;
    for (let i = 0, n = t.length; i < n; i++) t[i].traverseVisible(A);
  }
  traverseAncestors(A) {
    const t = this.parent;
    t !== null && (A(t), t.traverseAncestors(A));
  }
  updateMatrix() {
    this.matrix.compose(this.position, this.quaternion, this.scale);
    const A = this.pivot;
    if (A !== null) {
      const t = A.x, i = A.y, n = A.z, s = this.matrix.elements;
      s[12] += t - s[0] * t - s[4] * i - s[8] * n, s[13] += i - s[1] * t - s[5] * i - s[9] * n, s[14] += n - s[2] * t - s[6] * i - s[10] * n;
    }
    this.matrixWorldNeedsUpdate = true;
  }
  updateMatrixWorld(A) {
    this.matrixAutoUpdate && this.updateMatrix(), (this.matrixWorldNeedsUpdate || A) && (this.matrixWorldAutoUpdate === true && (this.parent === null ? this.matrixWorld.copy(this.matrix) : this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix)), this.matrixWorldNeedsUpdate = false, A = true);
    const t = this.children;
    for (let i = 0, n = t.length; i < n; i++) t[i].updateMatrixWorld(A);
  }
  updateWorldMatrix(A, t, i = false) {
    const n = this.parent;
    if (A === true && n !== null && n.updateWorldMatrix(true, false), this.matrixAutoUpdate && this.updateMatrix(), (this.matrixWorldNeedsUpdate || i) && (this.matrixWorldAutoUpdate === true && (this.parent === null ? this.matrixWorld.copy(this.matrix) : this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix)), this.matrixWorldNeedsUpdate = false, i = true), t === true) {
      const s = this.children;
      for (let a = 0, r = s.length; a < r; a++) s[a].updateWorldMatrix(false, true, i);
    }
  }
  toJSON(A) {
    const t = A === void 0 || typeof A == "string", i = {};
    t && (A = { geometries: {}, materials: {}, textures: {}, images: {}, shapes: {}, skeletons: {}, animations: {}, nodes: {} }, i.metadata = { version: 4.7, type: "Object", generator: "Object3D.toJSON" });
    const n = {};
    n.uuid = this.uuid, n.type = this.type, n.name = this.name, n.castShadow = this.castShadow, n.receiveShadow = this.receiveShadow, n.visible = this.visible, n.frustumCulled = this.frustumCulled, n.renderOrder = this.renderOrder, n.static = this.static, n.matrixAutoUpdate = this.matrixAutoUpdate, Object.keys(this.userData).length > 0 && (n.userData = this.userData), n.layers = this.layers.mask, n.matrix = this.matrix.toArray(), n.up = this.up.toArray(), this.pivot !== null && (n.pivot = this.pivot.toArray()), this.morphTargetDictionary !== void 0 && (n.morphTargetDictionary = Object.assign({}, this.morphTargetDictionary)), this.morphTargetInfluences !== void 0 && (n.morphTargetInfluences = this.morphTargetInfluences.slice()), this.isInstancedMesh && (n.type = "InstancedMesh", n.count = this.count, n.instanceMatrix = this.instanceMatrix.toJSON(), this.instanceColor !== null && (n.instanceColor = this.instanceColor.toJSON())), this.isBatchedMesh && (n.type = "BatchedMesh", n.perObjectFrustumCulled = this.perObjectFrustumCulled, n.sortObjects = this.sortObjects, n.drawRanges = this._drawRanges, n.reservedRanges = this._reservedRanges, n.geometryInfo = this._geometryInfo.map((r) => ({ ...r, boundingBox: r.boundingBox ? r.boundingBox.toJSON() : void 0, boundingSphere: r.boundingSphere ? r.boundingSphere.toJSON() : void 0 })), n.instanceInfo = this._instanceInfo.map((r) => ({ ...r })), n.availableInstanceIds = this._availableInstanceIds.slice(), n.availableGeometryIds = this._availableGeometryIds.slice(), n.nextIndexStart = this._nextIndexStart, n.nextVertexStart = this._nextVertexStart, n.geometryCount = this._geometryCount, n.maxInstanceCount = this._maxInstanceCount, n.maxVertexCount = this._maxVertexCount, n.maxIndexCount = this._maxIndexCount, n.geometryInitialized = this._geometryInitialized, n.matricesTexture = this._matricesTexture.toJSON(A), n.indirectTexture = this._indirectTexture.toJSON(A), this._colorsTexture !== null && (n.colorsTexture = this._colorsTexture.toJSON(A)), this.boundingSphere !== null && (n.boundingSphere = this.boundingSphere.toJSON()), this.boundingBox !== null && (n.boundingBox = this.boundingBox.toJSON()));
    function s(r, g) {
      return r[g.uuid] === void 0 && (r[g.uuid] = g.toJSON(A)), g.uuid;
    }
    if (this.isScene) this.background && (this.background.isColor ? n.background = this.background.toJSON() : this.background.isTexture && (n.background = this.background.toJSON(A).uuid)), this.environment && this.environment.isTexture && this.environment.isRenderTargetTexture !== true && (n.environment = this.environment.toJSON(A).uuid);
    else if (this.isMesh || this.isLine || this.isPoints) {
      n.geometry = s(A.geometries, this.geometry);
      const r = this.geometry.parameters;
      if (r !== void 0 && r.shapes !== void 0) {
        const g = r.shapes;
        if (Array.isArray(g)) for (let I = 0, C = g.length; I < C; I++) {
          const B = g[I];
          s(A.shapes, B);
        }
        else s(A.shapes, g);
      }
    }
    if (this.isSkinnedMesh && (n.bindMode = this.bindMode, n.bindMatrix = this.bindMatrix.toArray(), this.skeleton !== void 0 && (s(A.skeletons, this.skeleton), n.skeleton = this.skeleton.uuid)), this.material !== void 0) if (Array.isArray(this.material)) {
      const r = [];
      for (let g = 0, I = this.material.length; g < I; g++) r.push(s(A.materials, this.material[g]));
      n.material = r;
    } else n.material = s(A.materials, this.material);
    if (this.children.length > 0) {
      n.children = [];
      for (let r = 0; r < this.children.length; r++) n.children.push(this.children[r].toJSON(A).object);
    }
    if (this.animations.length > 0) {
      n.animations = [];
      for (let r = 0; r < this.animations.length; r++) {
        const g = this.animations[r];
        n.animations.push(s(A.animations, g));
      }
    }
    if (t) {
      const r = a(A.geometries), g = a(A.materials), I = a(A.textures), C = a(A.images), B = a(A.shapes), c = a(A.skeletons), E = a(A.animations), d = a(A.nodes);
      r.length > 0 && (i.geometries = r), g.length > 0 && (i.materials = g), I.length > 0 && (i.textures = I), C.length > 0 && (i.images = C), B.length > 0 && (i.shapes = B), c.length > 0 && (i.skeletons = c), E.length > 0 && (i.animations = E), d.length > 0 && (i.nodes = d);
    }
    return i.object = n, i;
    function a(r) {
      const g = [];
      for (const I in r) {
        const C = r[I];
        delete C.metadata, g.push(C);
      }
      return g;
    }
  }
  clone(A) {
    return new this.constructor().copy(this, A);
  }
  copy(A, t = true) {
    if (this.name = A.name, this.up.copy(A.up), this.position.copy(A.position), this.rotation.order = A.rotation.order, this.quaternion.copy(A.quaternion), this.scale.copy(A.scale), this.pivot = A.pivot !== null ? A.pivot.clone() : null, this.matrix.copy(A.matrix), this.matrixWorld.copy(A.matrixWorld), this.matrixAutoUpdate = A.matrixAutoUpdate, this.matrixWorldAutoUpdate = A.matrixWorldAutoUpdate, this.matrixWorldNeedsUpdate = A.matrixWorldNeedsUpdate, this.layers.mask = A.layers.mask, this.visible = A.visible, this.castShadow = A.castShadow, this.receiveShadow = A.receiveShadow, this.frustumCulled = A.frustumCulled, this.renderOrder = A.renderOrder, this.static = A.static, this.animations = A.animations.slice(), this.userData = JSON.parse(JSON.stringify(A.userData)), t === true) for (let i = 0; i < A.children.length; i++) {
      const n = A.children[i];
      this.add(n.clone());
    }
    return this;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
}
xi.DEFAULT_UP = new uA(0, 1, 0);
xi.DEFAULT_MATRIX_AUTO_UPDATE = true;
xi.DEFAULT_MATRIX_WORLD_AUTO_UPDATE = true;
class At extends xi {
  constructor() {
    super(), this.isGroup = true, this.type = "Group";
  }
}
const Q6A = { type: "move" };
class yR {
  constructor() {
    this._targetRay = null, this._grip = null, this._hand = null;
  }
  getHandSpace() {
    return this._hand === null && (this._hand = new At(), this._hand.matrixAutoUpdate = false, this._hand.visible = false, this._hand.joints = {}, this._hand.inputState = { pinching: false }), this._hand;
  }
  getTargetRaySpace() {
    return this._targetRay === null && (this._targetRay = new At(), this._targetRay.matrixAutoUpdate = false, this._targetRay.visible = false, this._targetRay.hasLinearVelocity = false, this._targetRay.linearVelocity = new uA(), this._targetRay.hasAngularVelocity = false, this._targetRay.angularVelocity = new uA()), this._targetRay;
  }
  getGripSpace() {
    return this._grip === null && (this._grip = new At(), this._grip.matrixAutoUpdate = false, this._grip.visible = false, this._grip.hasLinearVelocity = false, this._grip.linearVelocity = new uA(), this._grip.hasAngularVelocity = false, this._grip.angularVelocity = new uA(), this._grip.eventsEnabled = false), this._grip;
  }
  dispatchEvent(A) {
    return this._targetRay !== null && this._targetRay.dispatchEvent(A), this._grip !== null && this._grip.dispatchEvent(A), this._hand !== null && this._hand.dispatchEvent(A), this;
  }
  connect(A) {
    if (A && A.hand) {
      const t = this._hand;
      if (t) for (const i of A.hand.values()) this._getHandJoint(t, i);
    }
    return this.dispatchEvent({ type: "connected", data: A }), this;
  }
  disconnect(A) {
    return this.dispatchEvent({ type: "disconnected", data: A }), this._targetRay !== null && (this._targetRay.visible = false), this._grip !== null && (this._grip.visible = false), this._hand !== null && (this._hand.visible = false), this;
  }
  update(A, t, i) {
    let n = null, s = null, a = null;
    const r = this._targetRay, g = this._grip, I = this._hand;
    if (A && t.session.visibilityState !== "visible-blurred") {
      if (I && A.hand) {
        a = true;
        for (const f of A.hand.values()) {
          const m = t.getJointPose(f, i), p = this._getHandJoint(I, f);
          m !== null && (p.matrix.fromArray(m.transform.matrix), p.matrix.decompose(p.position, p.rotation, p.scale), p.matrixWorldNeedsUpdate = true, p.jointRadius = m.radius), p.visible = m !== null;
        }
        const C = I.joints["index-finger-tip"], B = I.joints["thumb-tip"], c = C.position.distanceTo(B.position), E = 0.02, d = 5e-3;
        I.inputState.pinching && c > E + d ? (I.inputState.pinching = false, this.dispatchEvent({ type: "pinchend", handedness: A.handedness, target: this })) : !I.inputState.pinching && c <= E - d && (I.inputState.pinching = true, this.dispatchEvent({ type: "pinchstart", handedness: A.handedness, target: this }));
      } else g !== null && A.gripSpace && (s = t.getPose(A.gripSpace, i), s !== null && (g.matrix.fromArray(s.transform.matrix), g.matrix.decompose(g.position, g.rotation, g.scale), g.matrixWorldNeedsUpdate = true, s.linearVelocity ? (g.hasLinearVelocity = true, g.linearVelocity.copy(s.linearVelocity)) : g.hasLinearVelocity = false, s.angularVelocity ? (g.hasAngularVelocity = true, g.angularVelocity.copy(s.angularVelocity)) : g.hasAngularVelocity = false, g.eventsEnabled && g.dispatchEvent({ type: "gripUpdated", data: A, target: this })));
      r !== null && (n = t.getPose(A.targetRaySpace, i), n === null && s !== null && (n = s), n !== null && (r.matrix.fromArray(n.transform.matrix), r.matrix.decompose(r.position, r.rotation, r.scale), r.matrixWorldNeedsUpdate = true, n.linearVelocity ? (r.hasLinearVelocity = true, r.linearVelocity.copy(n.linearVelocity)) : r.hasLinearVelocity = false, n.angularVelocity ? (r.hasAngularVelocity = true, r.angularVelocity.copy(n.angularVelocity)) : r.hasAngularVelocity = false, this.dispatchEvent(Q6A)));
    }
    return r !== null && (r.visible = n !== null), g !== null && (g.visible = s !== null), I !== null && (I.visible = a !== null), this;
  }
  _getHandJoint(A, t) {
    if (A.joints[t.jointName] === void 0) {
      const i = new At();
      i.matrixAutoUpdate = false, i.visible = false, A.joints[t.jointName] = i, A.add(i);
    }
    return A.joints[t.jointName];
  }
}
const IrA = { aliceblue: 15792383, antiquewhite: 16444375, aqua: 65535, aquamarine: 8388564, azure: 15794175, beige: 16119260, bisque: 16770244, black: 0, blanchedalmond: 16772045, blue: 255, blueviolet: 9055202, brown: 10824234, burlywood: 14596231, cadetblue: 6266528, chartreuse: 8388352, chocolate: 13789470, coral: 16744272, cornflowerblue: 6591981, cornsilk: 16775388, crimson: 14423100, cyan: 65535, darkblue: 139, darkcyan: 35723, darkgoldenrod: 12092939, darkgray: 11119017, darkgreen: 25600, darkgrey: 11119017, darkkhaki: 12433259, darkmagenta: 9109643, darkolivegreen: 5597999, darkorange: 16747520, darkorchid: 10040012, darkred: 9109504, darksalmon: 15308410, darkseagreen: 9419919, darkslateblue: 4734347, darkslategray: 3100495, darkslategrey: 3100495, darkturquoise: 52945, darkviolet: 9699539, deeppink: 16716947, deepskyblue: 49151, dimgray: 6908265, dimgrey: 6908265, dodgerblue: 2003199, firebrick: 11674146, floralwhite: 16775920, forestgreen: 2263842, fuchsia: 16711935, gainsboro: 14474460, ghostwhite: 16316671, gold: 16766720, goldenrod: 14329120, gray: 8421504, green: 32768, greenyellow: 11403055, grey: 8421504, honeydew: 15794160, hotpink: 16738740, indianred: 13458524, indigo: 4915330, ivory: 16777200, khaki: 15787660, lavender: 15132410, lavenderblush: 16773365, lawngreen: 8190976, lemonchiffon: 16775885, lightblue: 11393254, lightcoral: 15761536, lightcyan: 14745599, lightgoldenrodyellow: 16448210, lightgray: 13882323, lightgreen: 9498256, lightgrey: 13882323, lightpink: 16758465, lightsalmon: 16752762, lightseagreen: 2142890, lightskyblue: 8900346, lightslategray: 7833753, lightslategrey: 7833753, lightsteelblue: 11584734, lightyellow: 16777184, lime: 65280, limegreen: 3329330, linen: 16445670, magenta: 16711935, maroon: 8388608, mediumaquamarine: 6737322, mediumblue: 205, mediumorchid: 12211667, mediumpurple: 9662683, mediumseagreen: 3978097, mediumslateblue: 8087790, mediumspringgreen: 64154, mediumturquoise: 4772300, mediumvioletred: 13047173, midnightblue: 1644912, mintcream: 16121850, mistyrose: 16770273, moccasin: 16770229, navajowhite: 16768685, navy: 128, oldlace: 16643558, olive: 8421376, olivedrab: 7048739, orange: 16753920, orangered: 16729344, orchid: 14315734, palegoldenrod: 15657130, palegreen: 10025880, paleturquoise: 11529966, palevioletred: 14381203, papayawhip: 16773077, peachpuff: 16767673, peru: 13468991, pink: 16761035, plum: 14524637, powderblue: 11591910, purple: 8388736, rebeccapurple: 6697881, red: 16711680, rosybrown: 12357519, royalblue: 4286945, saddlebrown: 9127187, salmon: 16416882, sandybrown: 16032864, seagreen: 3050327, seashell: 16774638, sienna: 10506797, silver: 12632256, skyblue: 8900331, slateblue: 6970061, slategray: 7372944, slategrey: 7372944, snow: 16775930, springgreen: 65407, steelblue: 4620980, tan: 13808780, teal: 32896, thistle: 14204888, tomato: 16737095, turquoise: 4251856, violet: 15631086, wheat: 16113331, white: 16777215, whitesmoke: 16119285, yellow: 16776960, yellowgreen: 10145074 }, jI = { h: 0, s: 0, l: 0 }, cy = { h: 0, s: 0, l: 0 };
function DR(e, A, t) {
  return t < 0 && (t += 1), t > 1 && (t -= 1), t < 1 / 6 ? e + (A - e) * 6 * t : t < 1 / 2 ? A : t < 2 / 3 ? e + (A - e) * 6 * (2 / 3 - t) : e;
}
class tt {
  constructor(A, t, i) {
    return this.isColor = true, this.r = 1, this.g = 1, this.b = 1, this.set(A, t, i);
  }
  set(A, t, i) {
    if (t === void 0 && i === void 0) {
      const n = A;
      n && n.isColor ? this.copy(n) : typeof n == "number" ? this.setHex(n) : typeof n == "string" && this.setStyle(n);
    } else this.setRGB(A, t, i);
    return this;
  }
  setScalar(A) {
    return this.r = A, this.g = A, this.b = A, this;
  }
  setHex(A, t = Oi) {
    return A = Math.floor(A), this.r = (A >> 16 & 255) / 255, this.g = (A >> 8 & 255) / 255, this.b = (A & 255) / 255, Ht.colorSpaceToWorking(this, t), this;
  }
  setRGB(A, t, i, n = Ht.workingColorSpace) {
    return this.r = A, this.g = t, this.b = i, Ht.colorSpaceToWorking(this, n), this;
  }
  setHSL(A, t, i, n = Ht.workingColorSpace) {
    if (A = JT(A, 1), t = vt(t, 0, 1), i = vt(i, 0, 1), t === 0) this.r = this.g = this.b = i;
    else {
      const s = i <= 0.5 ? i * (1 + t) : i + t - i * t, a = 2 * i - s;
      this.r = DR(a, s, A + 1 / 3), this.g = DR(a, s, A), this.b = DR(a, s, A - 1 / 3);
    }
    return Ht.colorSpaceToWorking(this, n), this;
  }
  setStyle(A, t = Oi) {
    function i(s) {
      s !== void 0 && parseFloat(s) < 1 && et("Color: Alpha component of " + A + " will be ignored.");
    }
    let n;
    if (n = /^(\w+)\(([^\)]*)\)/.exec(A)) {
      let s;
      const a = n[1], r = n[2];
      switch (a) {
        case "rgb":
        case "rgba":
          if (s = /^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(r)) return i(s[4]), this.setRGB(Math.min(255, parseInt(s[1], 10)) / 255, Math.min(255, parseInt(s[2], 10)) / 255, Math.min(255, parseInt(s[3], 10)) / 255, t);
          if (s = /^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(r)) return i(s[4]), this.setRGB(Math.min(100, parseInt(s[1], 10)) / 100, Math.min(100, parseInt(s[2], 10)) / 100, Math.min(100, parseInt(s[3], 10)) / 100, t);
          break;
        case "hsl":
        case "hsla":
          if (s = /^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(r)) return i(s[4]), this.setHSL(parseFloat(s[1]) / 360, parseFloat(s[2]) / 100, parseFloat(s[3]) / 100, t);
          break;
        default:
          et("Color: Unknown color model " + A);
      }
    } else if (n = /^\#([A-Fa-f\d]+)$/.exec(A)) {
      const s = n[1], a = s.length;
      if (a === 3) return this.setRGB(parseInt(s.charAt(0), 16) / 15, parseInt(s.charAt(1), 16) / 15, parseInt(s.charAt(2), 16) / 15, t);
      if (a === 6) return this.setHex(parseInt(s, 16), t);
      et("Color: Invalid hex color " + A);
    } else if (A && A.length > 0) return this.setColorName(A, t);
    return this;
  }
  setColorName(A, t = Oi) {
    const i = IrA[A.toLowerCase()];
    return i !== void 0 ? this.setHex(i, t) : et("Color: Unknown color " + A), this;
  }
  clone() {
    return new this.constructor(this.r, this.g, this.b);
  }
  copy(A) {
    return this.r = A.r, this.g = A.g, this.b = A.b, this;
  }
  copySRGBToLinear(A) {
    return this.r = Ml(A.r), this.g = Ml(A.g), this.b = Ml(A.b), this;
  }
  copyLinearToSRGB(A) {
    return this.r = UE(A.r), this.g = UE(A.g), this.b = UE(A.b), this;
  }
  convertSRGBToLinear() {
    return this.copySRGBToLinear(this), this;
  }
  convertLinearToSRGB() {
    return this.copyLinearToSRGB(this), this;
  }
  getHex(A = Oi) {
    return Ht.workingToColorSpace(Ss.copy(this), A), Math.round(vt(Ss.r * 255, 0, 255)) * 65536 + Math.round(vt(Ss.g * 255, 0, 255)) * 256 + Math.round(vt(Ss.b * 255, 0, 255));
  }
  getHexString(A = Oi) {
    return ("000000" + this.getHex(A).toString(16)).slice(-6);
  }
  getHSL(A, t = Ht.workingColorSpace) {
    Ht.workingToColorSpace(Ss.copy(this), t);
    const i = Ss.r, n = Ss.g, s = Ss.b, a = Math.max(i, n, s), r = Math.min(i, n, s);
    let g, I;
    const C = (r + a) / 2;
    if (r === a) g = 0, I = 0;
    else {
      const B = a - r;
      switch (I = C <= 0.5 ? B / (a + r) : B / (2 - a - r), a) {
        case i:
          g = (n - s) / B + (n < s ? 6 : 0);
          break;
        case n:
          g = (s - i) / B + 2;
          break;
        case s:
          g = (i - n) / B + 4;
          break;
      }
      g /= 6;
    }
    return A.h = g, A.s = I, A.l = C, A;
  }
  getRGB(A, t = Ht.workingColorSpace) {
    return Ht.workingToColorSpace(Ss.copy(this), t), A.r = Ss.r, A.g = Ss.g, A.b = Ss.b, A;
  }
  getStyle(A = Oi) {
    Ht.workingToColorSpace(Ss.copy(this), A);
    const t = Ss.r, i = Ss.g, n = Ss.b;
    return A !== Oi ? `color(${A} ${t.toFixed(3)} ${i.toFixed(3)} ${n.toFixed(3)})` : `rgb(${Math.round(t * 255)},${Math.round(i * 255)},${Math.round(n * 255)})`;
  }
  offsetHSL(A, t, i) {
    return this.getHSL(jI), this.setHSL(jI.h + A, jI.s + t, jI.l + i);
  }
  add(A) {
    return this.r += A.r, this.g += A.g, this.b += A.b, this;
  }
  addColors(A, t) {
    return this.r = A.r + t.r, this.g = A.g + t.g, this.b = A.b + t.b, this;
  }
  addScalar(A) {
    return this.r += A, this.g += A, this.b += A, this;
  }
  sub(A) {
    return this.r = Math.max(0, this.r - A.r), this.g = Math.max(0, this.g - A.g), this.b = Math.max(0, this.b - A.b), this;
  }
  multiply(A) {
    return this.r *= A.r, this.g *= A.g, this.b *= A.b, this;
  }
  multiplyScalar(A) {
    return this.r *= A, this.g *= A, this.b *= A, this;
  }
  lerp(A, t) {
    return this.r += (A.r - this.r) * t, this.g += (A.g - this.g) * t, this.b += (A.b - this.b) * t, this;
  }
  lerpColors(A, t, i) {
    return this.r = A.r + (t.r - A.r) * i, this.g = A.g + (t.g - A.g) * i, this.b = A.b + (t.b - A.b) * i, this;
  }
  lerpHSL(A, t) {
    this.getHSL(jI), A.getHSL(cy);
    const i = yf(jI.h, cy.h, t), n = yf(jI.s, cy.s, t), s = yf(jI.l, cy.l, t);
    return this.setHSL(i, n, s), this;
  }
  setFromVector3(A) {
    return this.r = A.x, this.g = A.y, this.b = A.z, this;
  }
  applyMatrix3(A) {
    const t = this.r, i = this.g, n = this.b, s = A.elements;
    return this.r = s[0] * t + s[3] * i + s[6] * n, this.g = s[1] * t + s[4] * i + s[7] * n, this.b = s[2] * t + s[5] * i + s[8] * n, this;
  }
  equals(A) {
    return A.r === this.r && A.g === this.g && A.b === this.b;
  }
  fromArray(A, t = 0) {
    return this.r = A[t], this.g = A[t + 1], this.b = A[t + 2], this;
  }
  toArray(A = [], t = 0) {
    return A[t] = this.r, A[t + 1] = this.g, A[t + 2] = this.b, A;
  }
  fromBufferAttribute(A, t) {
    return this.r = A.getX(t), this.g = A.getY(t), this.b = A.getZ(t), this;
  }
  toJSON() {
    return this.getHex();
  }
  *[Symbol.iterator]() {
    yield this.r, yield this.g, yield this.b;
  }
}
const Ss = new tt();
tt.NAMES = IrA;
class HT {
  constructor(A, t = 1, i = 1e3) {
    this.isFog = true, this.name = "", this.color = new tt(A), this.near = t, this.far = i;
  }
  clone() {
    return new HT(this.color, this.near, this.far);
  }
  toJSON() {
    return { type: "Fog", name: this.name, color: this.color.getHex(), near: this.near, far: this.far };
  }
}
class wM extends xi {
  constructor() {
    super(), this.isScene = true, this.type = "Scene", this.background = null, this.environment = null, this.fog = null, this.backgroundBlurriness = 0, this.backgroundIntensity = 1, this.backgroundRotation = new yg(), this.environmentIntensity = 1, this.environmentRotation = new yg(), this.overrideMaterial = null, typeof __THREE_DEVTOOLS__ < "u" && __THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe", { detail: this }));
  }
  copy(A, t) {
    return super.copy(A, t), A.background !== null && (this.background = A.background.clone()), A.environment !== null && (this.environment = A.environment.clone()), A.fog !== null && (this.fog = A.fog.clone()), this.backgroundBlurriness = A.backgroundBlurriness, this.backgroundIntensity = A.backgroundIntensity, this.backgroundRotation.copy(A.backgroundRotation), this.environmentIntensity = A.environmentIntensity, this.environmentRotation.copy(A.environmentRotation), A.overrideMaterial !== null && (this.overrideMaterial = A.overrideMaterial.clone()), this.matrixAutoUpdate = A.matrixAutoUpdate, this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return this.fog !== null && (t.object.fog = this.fog.toJSON()), t.object.backgroundBlurriness = this.backgroundBlurriness, t.object.backgroundIntensity = this.backgroundIntensity, t.object.backgroundRotation = this.backgroundRotation.toArray(), t.object.environmentIntensity = this.environmentIntensity, t.object.environmentRotation = this.environmentRotation.toArray(), t;
  }
}
const or = new uA(), nl = new uA(), bR = new uA(), sl = new uA(), _B = new uA(), WB = new uA(), AP = new uA(), SR = new uA(), MR = new uA(), LR = new uA(), NR = new Si(), kR = new Si(), vR = new Si();
class ko {
  constructor(A = new uA(), t = new uA(), i = new uA()) {
    this.a = A, this.b = t, this.c = i;
  }
  static getNormal(A, t, i, n) {
    n.subVectors(i, t), or.subVectors(A, t), n.cross(or);
    const s = n.lengthSq();
    return s > 0 ? n.multiplyScalar(1 / Math.sqrt(s)) : n.set(0, 0, 0);
  }
  static getBarycoord(A, t, i, n, s) {
    or.subVectors(n, t), nl.subVectors(i, t), bR.subVectors(A, t);
    const a = or.dot(or), r = or.dot(nl), g = or.dot(bR), I = nl.dot(nl), C = nl.dot(bR), B = a * I - r * r;
    if (B === 0) return s.set(0, 0, 0), null;
    const c = 1 / B, E = (I * g - r * C) * c, d = (a * C - r * g) * c;
    return s.set(1 - E - d, d, E);
  }
  static containsPoint(A, t, i, n) {
    return this.getBarycoord(A, t, i, n, sl) === null ? false : sl.x >= 0 && sl.y >= 0 && sl.x + sl.y <= 1;
  }
  static getInterpolation(A, t, i, n, s, a, r, g) {
    return this.getBarycoord(A, t, i, n, sl) === null ? (g.x = 0, g.y = 0, "z" in g && (g.z = 0), "w" in g && (g.w = 0), null) : (g.setScalar(0), g.addScaledVector(s, sl.x), g.addScaledVector(a, sl.y), g.addScaledVector(r, sl.z), g);
  }
  static getInterpolatedAttribute(A, t, i, n, s, a) {
    return NR.setScalar(0), kR.setScalar(0), vR.setScalar(0), NR.fromBufferAttribute(A, t), kR.fromBufferAttribute(A, i), vR.fromBufferAttribute(A, n), a.setScalar(0), a.addScaledVector(NR, s.x), a.addScaledVector(kR, s.y), a.addScaledVector(vR, s.z), a;
  }
  static isFrontFacing(A, t, i, n) {
    return or.subVectors(i, t), nl.subVectors(A, t), or.cross(nl).dot(n) < 0;
  }
  set(A, t, i) {
    return this.a.copy(A), this.b.copy(t), this.c.copy(i), this;
  }
  setFromPointsAndIndices(A, t, i, n) {
    return this.a.copy(A[t]), this.b.copy(A[i]), this.c.copy(A[n]), this;
  }
  setFromAttributeAndIndices(A, t, i, n) {
    return this.a.fromBufferAttribute(A, t), this.b.fromBufferAttribute(A, i), this.c.fromBufferAttribute(A, n), this;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    return this.a.copy(A.a), this.b.copy(A.b), this.c.copy(A.c), this;
  }
  getArea() {
    return or.subVectors(this.c, this.b), nl.subVectors(this.a, this.b), or.cross(nl).length() * 0.5;
  }
  getMidpoint(A) {
    return A.addVectors(this.a, this.b).add(this.c).multiplyScalar(1 / 3);
  }
  getNormal(A) {
    return ko.getNormal(this.a, this.b, this.c, A);
  }
  getPlane(A) {
    return A.setFromCoplanarPoints(this.a, this.b, this.c);
  }
  getBarycoord(A, t) {
    return ko.getBarycoord(A, this.a, this.b, this.c, t);
  }
  getInterpolation(A, t, i, n, s) {
    return ko.getInterpolation(A, this.a, this.b, this.c, t, i, n, s);
  }
  containsPoint(A) {
    return ko.containsPoint(A, this.a, this.b, this.c);
  }
  isFrontFacing(A) {
    return ko.isFrontFacing(this.a, this.b, this.c, A);
  }
  intersectsBox(A) {
    return A.intersectsTriangle(this);
  }
  closestPointToPoint(A, t) {
    const i = this.a, n = this.b, s = this.c;
    let a, r;
    _B.subVectors(n, i), WB.subVectors(s, i), SR.subVectors(A, i);
    const g = _B.dot(SR), I = WB.dot(SR);
    if (g <= 0 && I <= 0) return t.copy(i);
    MR.subVectors(A, n);
    const C = _B.dot(MR), B = WB.dot(MR);
    if (C >= 0 && B <= C) return t.copy(n);
    const c = g * B - C * I;
    if (c <= 0 && g >= 0 && C <= 0) return a = g / (g - C), t.copy(i).addScaledVector(_B, a);
    LR.subVectors(A, s);
    const E = _B.dot(LR), d = WB.dot(LR);
    if (d >= 0 && E <= d) return t.copy(s);
    const f = E * I - g * d;
    if (f <= 0 && I >= 0 && d <= 0) return r = I / (I - d), t.copy(i).addScaledVector(WB, r);
    const m = C * d - E * B;
    if (m <= 0 && B - C >= 0 && E - d >= 0) return AP.subVectors(s, n), r = (B - C) / (B - C + (E - d)), t.copy(n).addScaledVector(AP, r);
    const p = 1 / (m + f + c);
    return a = f * p, r = c * p, t.copy(i).addScaledVector(_B, a).addScaledVector(WB, r);
  }
  equals(A) {
    return A.a.equals(this.a) && A.b.equals(this.b) && A.c.equals(this.c);
  }
}
class ao {
  constructor(A = new uA(1 / 0, 1 / 0, 1 / 0), t = new uA(-1 / 0, -1 / 0, -1 / 0)) {
    this.isBox3 = true, this.min = A, this.max = t;
  }
  set(A, t) {
    return this.min.copy(A), this.max.copy(t), this;
  }
  setFromArray(A) {
    this.makeEmpty();
    for (let t = 0, i = A.length; t < i; t += 3) this.expandByPoint(rr.fromArray(A, t));
    return this;
  }
  setFromBufferAttribute(A) {
    this.makeEmpty();
    for (let t = 0, i = A.count; t < i; t++) this.expandByPoint(rr.fromBufferAttribute(A, t));
    return this;
  }
  setFromPoints(A) {
    this.makeEmpty();
    for (let t = 0, i = A.length; t < i; t++) this.expandByPoint(A[t]);
    return this;
  }
  setFromCenterAndSize(A, t) {
    const i = rr.copy(t).multiplyScalar(0.5);
    return this.min.copy(A).sub(i), this.max.copy(A).add(i), this;
  }
  setFromObject(A, t = false) {
    return this.makeEmpty(), this.expandByObject(A, t);
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    return this.min.copy(A.min), this.max.copy(A.max), this;
  }
  makeEmpty() {
    return this.min.x = this.min.y = this.min.z = 1 / 0, this.max.x = this.max.y = this.max.z = -1 / 0, this;
  }
  isEmpty() {
    return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z;
  }
  getCenter(A) {
    return this.isEmpty() ? A.set(0, 0, 0) : A.addVectors(this.min, this.max).multiplyScalar(0.5);
  }
  getSize(A) {
    return this.isEmpty() ? A.set(0, 0, 0) : A.subVectors(this.max, this.min);
  }
  expandByPoint(A) {
    return this.min.min(A), this.max.max(A), this;
  }
  expandByVector(A) {
    return this.min.sub(A), this.max.add(A), this;
  }
  expandByScalar(A) {
    return this.min.addScalar(-A), this.max.addScalar(A), this;
  }
  expandByObject(A, t = false) {
    A.updateWorldMatrix(false, false);
    const i = A.geometry;
    if (i !== void 0) {
      const s = i.getAttribute("position");
      if (t === true && s !== void 0 && A.isInstancedMesh !== true) for (let a = 0, r = s.count; a < r; a++) A.isMesh === true ? A.getVertexPosition(a, rr) : rr.fromBufferAttribute(s, a), rr.applyMatrix4(A.matrixWorld), this.expandByPoint(rr);
      else A.boundingBox !== void 0 ? (A.boundingBox === null && A.computeBoundingBox(), Cy.copy(A.boundingBox)) : (i.boundingBox === null && i.computeBoundingBox(), Cy.copy(i.boundingBox)), Cy.applyMatrix4(A.matrixWorld), this.union(Cy);
    }
    const n = A.children;
    for (let s = 0, a = n.length; s < a; s++) this.expandByObject(n[s], t);
    return this;
  }
  containsPoint(A) {
    return A.x >= this.min.x && A.x <= this.max.x && A.y >= this.min.y && A.y <= this.max.y && A.z >= this.min.z && A.z <= this.max.z;
  }
  containsBox(A) {
    return this.min.x <= A.min.x && A.max.x <= this.max.x && this.min.y <= A.min.y && A.max.y <= this.max.y && this.min.z <= A.min.z && A.max.z <= this.max.z;
  }
  getParameter(A, t) {
    return t.set((A.x - this.min.x) / (this.max.x - this.min.x), (A.y - this.min.y) / (this.max.y - this.min.y), (A.z - this.min.z) / (this.max.z - this.min.z));
  }
  intersectsBox(A) {
    return A.max.x >= this.min.x && A.min.x <= this.max.x && A.max.y >= this.min.y && A.min.y <= this.max.y && A.max.z >= this.min.z && A.min.z <= this.max.z;
  }
  intersectsSphere(A) {
    return this.clampPoint(A.center, rr), rr.distanceToSquared(A.center) <= A.radius * A.radius;
  }
  intersectsPlane(A) {
    let t, i;
    return A.normal.x > 0 ? (t = A.normal.x * this.min.x, i = A.normal.x * this.max.x) : (t = A.normal.x * this.max.x, i = A.normal.x * this.min.x), A.normal.y > 0 ? (t += A.normal.y * this.min.y, i += A.normal.y * this.max.y) : (t += A.normal.y * this.max.y, i += A.normal.y * this.min.y), A.normal.z > 0 ? (t += A.normal.z * this.min.z, i += A.normal.z * this.max.z) : (t += A.normal.z * this.max.z, i += A.normal.z * this.min.z), t <= -A.constant && i >= -A.constant;
  }
  intersectsTriangle(A) {
    if (this.isEmpty()) return false;
    this.getCenter(Lh), uy.subVectors(this.max, Lh), KB.subVectors(A.a, Lh), ZB.subVectors(A.b, Lh), qB.subVectors(A.c, Lh), JI.subVectors(ZB, KB), YI.subVectors(qB, ZB), cC.subVectors(KB, qB);
    let t = [0, -JI.z, JI.y, 0, -YI.z, YI.y, 0, -cC.z, cC.y, JI.z, 0, -JI.x, YI.z, 0, -YI.x, cC.z, 0, -cC.x, -JI.y, JI.x, 0, -YI.y, YI.x, 0, -cC.y, cC.x, 0];
    return !RR(t, KB, ZB, qB, uy) || (t = [1, 0, 0, 0, 1, 0, 0, 0, 1], !RR(t, KB, ZB, qB, uy)) ? false : (By.crossVectors(JI, YI), t = [By.x, By.y, By.z], RR(t, KB, ZB, qB, uy));
  }
  clampPoint(A, t) {
    return t.copy(A).clamp(this.min, this.max);
  }
  distanceToPoint(A) {
    return this.clampPoint(A, rr).distanceTo(A);
  }
  getBoundingSphere(A) {
    return this.isEmpty() ? A.makeEmpty() : (this.getCenter(A.center), A.radius = this.getSize(rr).length() * 0.5), A;
  }
  intersect(A) {
    return this.min.max(A.min), this.max.min(A.max), this.isEmpty() && this.makeEmpty(), this;
  }
  union(A) {
    return this.min.min(A.min), this.max.max(A.max), this;
  }
  applyMatrix4(A) {
    return this.isEmpty() ? this : (al[0].set(this.min.x, this.min.y, this.min.z).applyMatrix4(A), al[1].set(this.min.x, this.min.y, this.max.z).applyMatrix4(A), al[2].set(this.min.x, this.max.y, this.min.z).applyMatrix4(A), al[3].set(this.min.x, this.max.y, this.max.z).applyMatrix4(A), al[4].set(this.max.x, this.min.y, this.min.z).applyMatrix4(A), al[5].set(this.max.x, this.min.y, this.max.z).applyMatrix4(A), al[6].set(this.max.x, this.max.y, this.min.z).applyMatrix4(A), al[7].set(this.max.x, this.max.y, this.max.z).applyMatrix4(A), this.setFromPoints(al), this);
  }
  translate(A) {
    return this.min.add(A), this.max.add(A), this;
  }
  equals(A) {
    return A.min.equals(this.min) && A.max.equals(this.max);
  }
  toJSON() {
    return { min: this.min.toArray(), max: this.max.toArray() };
  }
  fromJSON(A) {
    return this.min.fromArray(A.min), this.max.fromArray(A.max), this;
  }
}
const al = [new uA(), new uA(), new uA(), new uA(), new uA(), new uA(), new uA(), new uA()], rr = new uA(), Cy = new ao(), KB = new uA(), ZB = new uA(), qB = new uA(), JI = new uA(), YI = new uA(), cC = new uA(), Lh = new uA(), uy = new uA(), By = new uA(), CC = new uA();
function RR(e, A, t, i, n) {
  for (let s = 0, a = e.length - 3; s <= a; s += 3) {
    CC.fromArray(e, s);
    const r = n.x * Math.abs(CC.x) + n.y * Math.abs(CC.y) + n.z * Math.abs(CC.z), g = A.dot(CC), I = t.dot(CC), C = i.dot(CC);
    if (Math.max(-Math.max(g, I, C), Math.min(g, I, C)) > r) return false;
  }
  return true;
}
const pn = new uA(), Ey = new oe();
let d6A = 0;
class Da extends Lc {
  constructor(A, t, i = false) {
    if (super(), Array.isArray(A)) throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");
    this.isBufferAttribute = true, Object.defineProperty(this, "id", { value: d6A++ }), this.name = "", this.array = A, this.itemSize = t, this.count = A !== void 0 ? A.length / t : 0, this.normalized = i, this.usage = rrA, this.updateRanges = [], this.gpuType = Fo, this.version = 0;
  }
  onUploadCallback() {
  }
  set needsUpdate(A) {
    A === true && this.version++;
  }
  setUsage(A) {
    return this.usage = A, this;
  }
  addUpdateRange(A, t) {
    this.updateRanges.push({ start: A, count: t });
  }
  clearUpdateRanges() {
    this.updateRanges.length = 0;
  }
  copy(A) {
    return this.name = A.name, this.array = new A.array.constructor(A.array), this.itemSize = A.itemSize, this.count = A.count, this.normalized = A.normalized, this.usage = A.usage, this.gpuType = A.gpuType, this;
  }
  copyAt(A, t, i) {
    A *= this.itemSize, i *= t.itemSize;
    for (let n = 0, s = this.itemSize; n < s; n++) this.array[A + n] = t.array[i + n];
    return this;
  }
  copyArray(A) {
    return this.array.set(A), this;
  }
  applyMatrix3(A) {
    if (this.itemSize === 2) for (let t = 0, i = this.count; t < i; t++) Ey.fromBufferAttribute(this, t), Ey.applyMatrix3(A), this.setXY(t, Ey.x, Ey.y);
    else if (this.itemSize === 3) for (let t = 0, i = this.count; t < i; t++) pn.fromBufferAttribute(this, t), pn.applyMatrix3(A), this.setXYZ(t, pn.x, pn.y, pn.z);
    return this;
  }
  applyMatrix4(A) {
    for (let t = 0, i = this.count; t < i; t++) pn.fromBufferAttribute(this, t), pn.applyMatrix4(A), this.setXYZ(t, pn.x, pn.y, pn.z);
    return this;
  }
  applyNormalMatrix(A) {
    for (let t = 0, i = this.count; t < i; t++) pn.fromBufferAttribute(this, t), pn.applyNormalMatrix(A), this.setXYZ(t, pn.x, pn.y, pn.z);
    return this;
  }
  transformDirection(A) {
    for (let t = 0, i = this.count; t < i; t++) pn.fromBufferAttribute(this, t), pn.transformDirection(A), this.setXYZ(t, pn.x, pn.y, pn.z);
    return this;
  }
  set(A, t = 0) {
    return this.array.set(A, t), this;
  }
  getComponent(A, t) {
    let i = this.array[A * this.itemSize + t];
    return this.normalized && (i = cr(i, this.array)), i;
  }
  setComponent(A, t, i) {
    return this.normalized && (i = di(i, this.array)), this.array[A * this.itemSize + t] = i, this;
  }
  getX(A) {
    let t = this.array[A * this.itemSize];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  setX(A, t) {
    return this.normalized && (t = di(t, this.array)), this.array[A * this.itemSize] = t, this;
  }
  getY(A) {
    let t = this.array[A * this.itemSize + 1];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  setY(A, t) {
    return this.normalized && (t = di(t, this.array)), this.array[A * this.itemSize + 1] = t, this;
  }
  getZ(A) {
    let t = this.array[A * this.itemSize + 2];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  setZ(A, t) {
    return this.normalized && (t = di(t, this.array)), this.array[A * this.itemSize + 2] = t, this;
  }
  getW(A) {
    let t = this.array[A * this.itemSize + 3];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  setW(A, t) {
    return this.normalized && (t = di(t, this.array)), this.array[A * this.itemSize + 3] = t, this;
  }
  setXY(A, t, i) {
    return A *= this.itemSize, this.normalized && (t = di(t, this.array), i = di(i, this.array)), this.array[A + 0] = t, this.array[A + 1] = i, this;
  }
  setXYZ(A, t, i, n) {
    return A *= this.itemSize, this.normalized && (t = di(t, this.array), i = di(i, this.array), n = di(n, this.array)), this.array[A + 0] = t, this.array[A + 1] = i, this.array[A + 2] = n, this;
  }
  setXYZW(A, t, i, n, s) {
    return A *= this.itemSize, this.normalized && (t = di(t, this.array), i = di(i, this.array), n = di(n, this.array), s = di(s, this.array)), this.array[A + 0] = t, this.array[A + 1] = i, this.array[A + 2] = n, this.array[A + 3] = s, this;
  }
  onUpload(A) {
    return this.onUploadCallback = A, this;
  }
  clone() {
    return new this.constructor(this.array, this.itemSize).copy(this);
  }
  toJSON() {
    const A = { itemSize: this.itemSize, type: this.array.constructor.name, array: Array.from(this.array), normalized: this.normalized };
    return A.name = this.name, A.usage = this.usage, A.gpuType = this.gpuType, A;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
}
class crA extends Da {
  constructor(A, t, i) {
    super(new Uint16Array(A), t, i);
  }
}
class CrA extends Da {
  constructor(A, t, i) {
    super(new Uint32Array(A), t, i);
  }
}
class yt extends Da {
  constructor(A, t, i) {
    super(new Float32Array(A), t, i);
  }
}
const h6A = new ao(), Nh = new uA(), FR = new uA();
class vg {
  constructor(A = new uA(), t = -1) {
    this.isSphere = true, this.center = A, this.radius = t;
  }
  set(A, t) {
    return this.center.copy(A), this.radius = t, this;
  }
  setFromPoints(A, t) {
    const i = this.center;
    t !== void 0 ? i.copy(t) : h6A.setFromPoints(A).getCenter(i);
    let n = 0;
    for (let s = 0, a = A.length; s < a; s++) n = Math.max(n, i.distanceToSquared(A[s]));
    return this.radius = Math.sqrt(n), this;
  }
  copy(A) {
    return this.center.copy(A.center), this.radius = A.radius, this;
  }
  isEmpty() {
    return this.radius < 0;
  }
  makeEmpty() {
    return this.center.set(0, 0, 0), this.radius = -1, this;
  }
  containsPoint(A) {
    return A.distanceToSquared(this.center) <= this.radius * this.radius;
  }
  distanceToPoint(A) {
    return A.distanceTo(this.center) - this.radius;
  }
  intersectsSphere(A) {
    const t = this.radius + A.radius;
    return A.center.distanceToSquared(this.center) <= t * t;
  }
  intersectsBox(A) {
    return A.intersectsSphere(this);
  }
  intersectsPlane(A) {
    return Math.abs(A.distanceToPoint(this.center)) <= this.radius;
  }
  clampPoint(A, t) {
    const i = this.center.distanceToSquared(A);
    return t.copy(A), i > this.radius * this.radius && (t.sub(this.center).normalize(), t.multiplyScalar(this.radius).add(this.center)), t;
  }
  getBoundingBox(A) {
    return this.isEmpty() ? (A.makeEmpty(), A) : (A.set(this.center, this.center), A.expandByScalar(this.radius), A);
  }
  applyMatrix4(A) {
    return this.center.applyMatrix4(A), this.radius = this.radius * A.getMaxScaleOnAxis(), this;
  }
  translate(A) {
    return this.center.add(A), this;
  }
  expandByPoint(A) {
    if (this.isEmpty()) return this.center.copy(A), this.radius = 0, this;
    Nh.subVectors(A, this.center);
    const t = Nh.lengthSq();
    if (t > this.radius * this.radius) {
      const i = Math.sqrt(t), n = (i - this.radius) * 0.5;
      this.center.addScaledVector(Nh, n / i), this.radius += n;
    }
    return this;
  }
  union(A) {
    return A.isEmpty() ? this : this.isEmpty() ? (this.copy(A), this) : (this.center.equals(A.center) === true ? this.radius = Math.max(this.radius, A.radius) : (FR.subVectors(A.center, this.center).setLength(A.radius), this.expandByPoint(Nh.copy(A.center).add(FR)), this.expandByPoint(Nh.copy(A.center).sub(FR))), this);
  }
  equals(A) {
    return A.center.equals(this.center) && A.radius === this.radius;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  toJSON() {
    return { radius: this.radius, center: this.center.toArray() };
  }
  fromJSON(A) {
    return this.radius = A.radius, this.center.fromArray(A.center), this;
  }
}
let f6A = 0;
const yo = new Qt(), xR = new xi(), VB = new uA(), Ka = new ao(), kh = new ao(), zn = new uA();
class ui extends Lc {
  constructor() {
    super(), this.isBufferGeometry = true, Object.defineProperty(this, "id", { value: f6A++ }), this.uuid = Uo(), this.name = "", this.type = "BufferGeometry", this.index = null, this.indirect = null, this.indirectOffset = 0, this.attributes = {}, this.morphAttributes = {}, this.morphTargetsRelative = false, this.groups = [], this.boundingBox = null, this.boundingSphere = null, this.drawRange = { start: 0, count: 1 / 0 }, this.userData = {}, this._transformed = false;
  }
  getIndex() {
    return this.index;
  }
  setIndex(A) {
    return Array.isArray(A) ? this.index = new (j4A(A) ? CrA : crA)(A, 1) : this.index = A, this;
  }
  setIndirect(A, t = 0) {
    return this.indirect = A, this.indirectOffset = t, this;
  }
  getIndirect() {
    return this.indirect;
  }
  getAttribute(A) {
    return this.attributes[A];
  }
  setAttribute(A, t) {
    return this.attributes[A] = t, this;
  }
  deleteAttribute(A) {
    return delete this.attributes[A], this;
  }
  hasAttribute(A) {
    return this.attributes[A] !== void 0;
  }
  addGroup(A, t, i = 0) {
    this.groups.push({ start: A, count: t, materialIndex: i });
  }
  clearGroups() {
    this.groups = [];
  }
  setDrawRange(A, t) {
    this.drawRange.start = A, this.drawRange.count = t;
  }
  applyMatrix4(A) {
    const t = this.attributes.position;
    t !== void 0 && (t.applyMatrix4(A), t.needsUpdate = true);
    const i = this.attributes.normal;
    if (i !== void 0) {
      const s = new wt().getNormalMatrix(A);
      i.applyNormalMatrix(s), i.needsUpdate = true;
    }
    const n = this.attributes.tangent;
    return n !== void 0 && (n.transformDirection(A), n.needsUpdate = true), this.boundingBox !== null && this.computeBoundingBox(), this.boundingSphere !== null && this.computeBoundingSphere(), this._transformed = true, this;
  }
  applyQuaternion(A) {
    return yo.makeRotationFromQuaternion(A), this.applyMatrix4(yo), this;
  }
  rotateX(A) {
    return yo.makeRotationX(A), this.applyMatrix4(yo), this;
  }
  rotateY(A) {
    return yo.makeRotationY(A), this.applyMatrix4(yo), this;
  }
  rotateZ(A) {
    return yo.makeRotationZ(A), this.applyMatrix4(yo), this;
  }
  translate(A, t, i) {
    return yo.makeTranslation(A, t, i), this.applyMatrix4(yo), this;
  }
  scale(A, t, i) {
    return yo.makeScale(A, t, i), this.applyMatrix4(yo), this;
  }
  lookAt(A) {
    return xR.lookAt(A), xR.updateMatrix(), this.applyMatrix4(xR.matrix), this;
  }
  center() {
    return this.computeBoundingBox(), this.boundingBox.getCenter(VB).negate(), this.translate(VB.x, VB.y, VB.z), this;
  }
  setFromPoints(A) {
    const t = this.getAttribute("position");
    if (t === void 0) {
      const i = [];
      for (let n = 0, s = A.length; n < s; n++) {
        const a = A[n];
        i.push(a.x, a.y, a.z || 0);
      }
      this.setAttribute("position", new yt(i, 3));
    } else {
      const i = Math.min(A.length, t.count);
      for (let n = 0; n < i; n++) {
        const s = A[n];
        t.setXYZ(n, s.x, s.y, s.z || 0);
      }
      A.length > t.count && et("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."), t.needsUpdate = true;
    }
    return this;
  }
  computeBoundingBox() {
    this.boundingBox === null && (this.boundingBox = new ao());
    const A = this.attributes.position, t = this.morphAttributes.position;
    if (A && A.isGLBufferAttribute) {
      lt("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.", this), this.boundingBox.set(new uA(-1 / 0, -1 / 0, -1 / 0), new uA(1 / 0, 1 / 0, 1 / 0));
      return;
    }
    if (A !== void 0) {
      if (this.boundingBox.setFromBufferAttribute(A), t) for (let i = 0, n = t.length; i < n; i++) {
        const s = t[i];
        Ka.setFromBufferAttribute(s), this.morphTargetsRelative ? (zn.addVectors(this.boundingBox.min, Ka.min), this.boundingBox.expandByPoint(zn), zn.addVectors(this.boundingBox.max, Ka.max), this.boundingBox.expandByPoint(zn)) : (this.boundingBox.expandByPoint(Ka.min), this.boundingBox.expandByPoint(Ka.max));
      }
    } else this.boundingBox.makeEmpty();
    (isNaN(this.boundingBox.min.x) || isNaN(this.boundingBox.min.y) || isNaN(this.boundingBox.min.z)) && lt('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.', this);
  }
  computeBoundingSphere() {
    this.boundingSphere === null && (this.boundingSphere = new vg());
    const A = this.attributes.position, t = this.morphAttributes.position;
    if (A && A.isGLBufferAttribute) {
      lt("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.", this), this.boundingSphere.set(new uA(), 1 / 0);
      return;
    }
    if (A) {
      const i = this.boundingSphere.center;
      if (Ka.setFromBufferAttribute(A), t) for (let s = 0, a = t.length; s < a; s++) {
        const r = t[s];
        kh.setFromBufferAttribute(r), this.morphTargetsRelative ? (zn.addVectors(Ka.min, kh.min), Ka.expandByPoint(zn), zn.addVectors(Ka.max, kh.max), Ka.expandByPoint(zn)) : (Ka.expandByPoint(kh.min), Ka.expandByPoint(kh.max));
      }
      Ka.getCenter(i);
      let n = 0;
      for (let s = 0, a = A.count; s < a; s++) zn.fromBufferAttribute(A, s), n = Math.max(n, i.distanceToSquared(zn));
      if (t) for (let s = 0, a = t.length; s < a; s++) {
        const r = t[s], g = this.morphTargetsRelative;
        for (let I = 0, C = r.count; I < C; I++) zn.fromBufferAttribute(r, I), g && (VB.fromBufferAttribute(A, I), zn.add(VB)), n = Math.max(n, i.distanceToSquared(zn));
      }
      this.boundingSphere.radius = Math.sqrt(n), isNaN(this.boundingSphere.radius) && lt('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.', this);
    }
  }
  computeTangents() {
    const A = this.index, t = this.attributes;
    if (A === null || t.position === void 0 || t.normal === void 0 || t.uv === void 0) {
      lt("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");
      return;
    }
    const i = t.position, n = t.normal, s = t.uv;
    let a = this.getAttribute("tangent");
    (a === void 0 || a.count !== i.count) && (a = new Da(new Float32Array(4 * i.count), 4), this.setAttribute("tangent", a));
    const r = [], g = [];
    for (let R = 0; R < i.count; R++) r[R] = new uA(), g[R] = new uA();
    const I = new uA(), C = new uA(), B = new uA(), c = new oe(), E = new oe(), d = new oe(), f = new uA(), m = new uA();
    function p(R, Y, O) {
      I.fromBufferAttribute(i, R), C.fromBufferAttribute(i, Y), B.fromBufferAttribute(i, O), c.fromBufferAttribute(s, R), E.fromBufferAttribute(s, Y), d.fromBufferAttribute(s, O), C.sub(I), B.sub(I), E.sub(c), d.sub(c);
      const P = 1 / (E.x * d.y - d.x * E.y);
      isFinite(P) && (f.copy(C).multiplyScalar(d.y).addScaledVector(B, -E.y).multiplyScalar(P), m.copy(B).multiplyScalar(E.x).addScaledVector(C, -d.x).multiplyScalar(P), r[R].add(f), r[Y].add(f), r[O].add(f), g[R].add(m), g[Y].add(m), g[O].add(m));
    }
    let y = this.groups;
    y.length === 0 && (y = [{ start: 0, count: A.count }]);
    for (let R = 0, Y = y.length; R < Y; ++R) {
      const O = y[R], P = O.start, z = O.count;
      for (let q = P, H = P + z; q < H; q += 3) p(A.getX(q + 0), A.getX(q + 1), A.getX(q + 2));
    }
    const S = new uA(), b = new uA(), L = new uA(), x = new uA();
    function J(R) {
      L.fromBufferAttribute(n, R), x.copy(L);
      const Y = r[R];
      S.copy(Y), S.sub(L.multiplyScalar(L.dot(Y))).normalize(), b.crossVectors(x, Y);
      const P = b.dot(g[R]) < 0 ? -1 : 1;
      a.setXYZW(R, S.x, S.y, S.z, P);
    }
    for (let R = 0, Y = y.length; R < Y; ++R) {
      const O = y[R], P = O.start, z = O.count;
      for (let q = P, H = P + z; q < H; q += 3) J(A.getX(q + 0)), J(A.getX(q + 1)), J(A.getX(q + 2));
    }
    this._transformed = true;
  }
  computeVertexNormals() {
    const A = this.index, t = this.getAttribute("position");
    if (t !== void 0) {
      let i = this.getAttribute("normal");
      if (i === void 0 || i.count !== t.count) i = new Da(new Float32Array(t.count * 3), 3), this.setAttribute("normal", i);
      else for (let c = 0, E = i.count; c < E; c++) i.setXYZ(c, 0, 0, 0);
      const n = new uA(), s = new uA(), a = new uA(), r = new uA(), g = new uA(), I = new uA(), C = new uA(), B = new uA();
      if (A) for (let c = 0, E = A.count; c < E; c += 3) {
        const d = A.getX(c + 0), f = A.getX(c + 1), m = A.getX(c + 2);
        n.fromBufferAttribute(t, d), s.fromBufferAttribute(t, f), a.fromBufferAttribute(t, m), C.subVectors(a, s), B.subVectors(n, s), C.cross(B), r.fromBufferAttribute(i, d), g.fromBufferAttribute(i, f), I.fromBufferAttribute(i, m), r.add(C), g.add(C), I.add(C), i.setXYZ(d, r.x, r.y, r.z), i.setXYZ(f, g.x, g.y, g.z), i.setXYZ(m, I.x, I.y, I.z);
      }
      else for (let c = 0, E = t.count; c < E; c += 3) n.fromBufferAttribute(t, c + 0), s.fromBufferAttribute(t, c + 1), a.fromBufferAttribute(t, c + 2), C.subVectors(a, s), B.subVectors(n, s), C.cross(B), i.setXYZ(c + 0, C.x, C.y, C.z), i.setXYZ(c + 1, C.x, C.y, C.z), i.setXYZ(c + 2, C.x, C.y, C.z);
      this.normalizeNormals(), i.needsUpdate = true;
    }
  }
  normalizeNormals() {
    const A = this.attributes.normal;
    for (let t = 0, i = A.count; t < i; t++) zn.fromBufferAttribute(A, t), zn.normalize(), A.setXYZ(t, zn.x, zn.y, zn.z);
  }
  toNonIndexed() {
    function A(r, g) {
      const I = r.array, C = r.itemSize, B = r.normalized, c = new I.constructor(g.length * C);
      let E = 0, d = 0;
      for (let f = 0, m = g.length; f < m; f++) {
        r.isInterleavedBufferAttribute ? E = g[f] * r.data.stride + r.offset : E = g[f] * C;
        for (let p = 0; p < C; p++) c[d++] = I[E++];
      }
      return new Da(c, C, B);
    }
    if (this.index === null) return et("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."), this;
    const t = new ui(), i = this.index.array, n = this.attributes;
    for (const r in n) {
      const g = n[r], I = A(g, i);
      t.setAttribute(r, I);
    }
    const s = this.morphAttributes;
    for (const r in s) {
      const g = [], I = s[r];
      for (let C = 0, B = I.length; C < B; C++) {
        const c = I[C], E = A(c, i);
        g.push(E);
      }
      t.morphAttributes[r] = g;
    }
    t.morphTargetsRelative = this.morphTargetsRelative;
    const a = this.groups;
    for (let r = 0, g = a.length; r < g; r++) {
      const I = a[r];
      t.addGroup(I.start, I.count, I.materialIndex);
    }
    return t;
  }
  toJSON() {
    const A = { metadata: { version: 4.7, type: "BufferGeometry", generator: "BufferGeometry.toJSON" } };
    if (A.uuid = this.uuid, A.type = this.parameters !== void 0 && this._transformed === true ? "BufferGeometry" : this.type, A.name = this.name, Object.keys(this.userData).length > 0 && (A.userData = this.userData), this.parameters !== void 0 && this._transformed !== true) {
      const g = this.parameters;
      for (const I in g) g[I] !== void 0 && (A[I] = g[I]);
      return A;
    }
    A.data = { attributes: {} };
    const t = this.index;
    t !== null && (A.data.index = { type: t.array.constructor.name, array: Array.prototype.slice.call(t.array) });
    const i = this.attributes;
    for (const g in i) {
      const I = i[g];
      A.data.attributes[g] = I.toJSON(A.data);
    }
    const n = {};
    let s = false;
    for (const g in this.morphAttributes) {
      const I = this.morphAttributes[g], C = [];
      for (let B = 0, c = I.length; B < c; B++) {
        const E = I[B];
        C.push(E.toJSON(A.data));
      }
      C.length > 0 && (n[g] = C, s = true);
    }
    s && (A.data.morphAttributes = n, A.data.morphTargetsRelative = this.morphTargetsRelative);
    const a = this.groups;
    a.length > 0 && (A.data.groups = JSON.parse(JSON.stringify(a)));
    const r = this.boundingSphere;
    return r !== null && (A.data.boundingSphere = r.toJSON()), A;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    this.index = null, this.attributes = {}, this.morphAttributes = {}, this.groups = [], this.boundingBox = null, this.boundingSphere = null;
    const t = {};
    this.name = A.name;
    const i = A.index;
    i !== null && this.setIndex(i.clone());
    const n = A.attributes;
    for (const I in n) {
      const C = n[I];
      this.setAttribute(I, C.clone(t));
    }
    const s = A.morphAttributes;
    for (const I in s) {
      const C = [], B = s[I];
      for (let c = 0, E = B.length; c < E; c++) C.push(B[c].clone(t));
      this.morphAttributes[I] = C;
    }
    this.morphTargetsRelative = A.morphTargetsRelative;
    const a = A.groups;
    for (let I = 0, C = a.length; I < C; I++) {
      const B = a[I];
      this.addGroup(B.start, B.count, B.materialIndex);
    }
    const r = A.boundingBox;
    r !== null && (this.boundingBox = r.clone());
    const g = A.boundingSphere;
    return g !== null && (this.boundingSphere = g.clone()), this.drawRange.start = A.drawRange.start, this.drawRange.count = A.drawRange.count, this.userData = A.userData, this._transformed = A._transformed, this;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
}
class urA {
  constructor(A, t) {
    this.isInterleavedBuffer = true, this.array = A, this.stride = t, this.count = A !== void 0 ? A.length / t : 0, this.usage = rrA, this.updateRanges = [], this.version = 0, this.uuid = Uo();
  }
  onUploadCallback() {
  }
  set needsUpdate(A) {
    A === true && this.version++;
  }
  setUsage(A) {
    return this.usage = A, this;
  }
  addUpdateRange(A, t) {
    this.updateRanges.push({ start: A, count: t });
  }
  clearUpdateRanges() {
    this.updateRanges.length = 0;
  }
  copy(A) {
    return this.array = new A.array.constructor(A.array), this.count = A.count, this.stride = A.stride, this.usage = A.usage, this;
  }
  copyAt(A, t, i) {
    A *= this.stride, i *= t.stride;
    for (let n = 0, s = this.stride; n < s; n++) this.array[A + n] = t.array[i + n];
    return this;
  }
  set(A, t = 0) {
    return this.array.set(A, t), this;
  }
  clone(A) {
    A.arrayBuffers === void 0 && (A.arrayBuffers = {}), this.array.buffer._uuid === void 0 && (this.array.buffer._uuid = Uo()), A.arrayBuffers[this.array.buffer._uuid] === void 0 && (A.arrayBuffers[this.array.buffer._uuid] = this.array.slice(0).buffer);
    const t = new this.array.constructor(A.arrayBuffers[this.array.buffer._uuid]), i = new this.constructor(t, this.stride);
    return i.setUsage(this.usage), i;
  }
  onUpload(A) {
    return this.onUploadCallback = A, this;
  }
  toJSON(A) {
    A.arrayBuffers === void 0 && (A.arrayBuffers = {}), this.array.buffer._uuid === void 0 && (this.array.buffer._uuid = Uo()), A.arrayBuffers[this.array.buffer._uuid] === void 0 && (A.arrayBuffers[this.array.buffer._uuid] = Array.from(new Uint32Array(this.array.buffer)));
    const t = { uuid: this.uuid, buffer: this.array.buffer._uuid, type: this.array.constructor.name, stride: this.stride };
    return t.usage = this.usage, t;
  }
}
const Ws = new uA();
class mm {
  constructor(A, t, i, n = false) {
    this.isInterleavedBufferAttribute = true, this.name = "", this.data = A, this.itemSize = t, this.offset = i, this.normalized = n;
  }
  get count() {
    return this.data.count;
  }
  get array() {
    return this.data.array;
  }
  set needsUpdate(A) {
    this.data.needsUpdate = A;
  }
  applyMatrix4(A) {
    for (let t = 0, i = this.data.count; t < i; t++) Ws.fromBufferAttribute(this, t), Ws.applyMatrix4(A), this.setXYZ(t, Ws.x, Ws.y, Ws.z);
    return this;
  }
  applyNormalMatrix(A) {
    for (let t = 0, i = this.count; t < i; t++) Ws.fromBufferAttribute(this, t), Ws.applyNormalMatrix(A), this.setXYZ(t, Ws.x, Ws.y, Ws.z);
    return this;
  }
  transformDirection(A) {
    for (let t = 0, i = this.count; t < i; t++) Ws.fromBufferAttribute(this, t), Ws.transformDirection(A), this.setXYZ(t, Ws.x, Ws.y, Ws.z);
    return this;
  }
  getComponent(A, t) {
    let i = this.array[A * this.data.stride + this.offset + t];
    return this.normalized && (i = cr(i, this.array)), i;
  }
  setComponent(A, t, i) {
    return this.normalized && (i = di(i, this.array)), this.data.array[A * this.data.stride + this.offset + t] = i, this;
  }
  setX(A, t) {
    return this.normalized && (t = di(t, this.array)), this.data.array[A * this.data.stride + this.offset] = t, this;
  }
  setY(A, t) {
    return this.normalized && (t = di(t, this.array)), this.data.array[A * this.data.stride + this.offset + 1] = t, this;
  }
  setZ(A, t) {
    return this.normalized && (t = di(t, this.array)), this.data.array[A * this.data.stride + this.offset + 2] = t, this;
  }
  setW(A, t) {
    return this.normalized && (t = di(t, this.array)), this.data.array[A * this.data.stride + this.offset + 3] = t, this;
  }
  getX(A) {
    let t = this.data.array[A * this.data.stride + this.offset];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  getY(A) {
    let t = this.data.array[A * this.data.stride + this.offset + 1];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  getZ(A) {
    let t = this.data.array[A * this.data.stride + this.offset + 2];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  getW(A) {
    let t = this.data.array[A * this.data.stride + this.offset + 3];
    return this.normalized && (t = cr(t, this.array)), t;
  }
  setXY(A, t, i) {
    return A = A * this.data.stride + this.offset, this.normalized && (t = di(t, this.array), i = di(i, this.array)), this.data.array[A + 0] = t, this.data.array[A + 1] = i, this;
  }
  setXYZ(A, t, i, n) {
    return A = A * this.data.stride + this.offset, this.normalized && (t = di(t, this.array), i = di(i, this.array), n = di(n, this.array)), this.data.array[A + 0] = t, this.data.array[A + 1] = i, this.data.array[A + 2] = n, this;
  }
  setXYZW(A, t, i, n, s) {
    return A = A * this.data.stride + this.offset, this.normalized && (t = di(t, this.array), i = di(i, this.array), n = di(n, this.array), s = di(s, this.array)), this.data.array[A + 0] = t, this.data.array[A + 1] = i, this.data.array[A + 2] = n, this.data.array[A + 3] = s, this;
  }
  clone(A) {
    if (A === void 0) {
      Hb("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");
      const t = [];
      for (let i = 0; i < this.count; i++) {
        const n = i * this.data.stride + this.offset;
        for (let s = 0; s < this.itemSize; s++) t.push(this.data.array[n + s]);
      }
      return new Da(new this.array.constructor(t), this.itemSize, this.normalized);
    } else return A.interleavedBuffers === void 0 && (A.interleavedBuffers = {}), A.interleavedBuffers[this.data.uuid] === void 0 && (A.interleavedBuffers[this.data.uuid] = this.data.clone(A)), new mm(A.interleavedBuffers[this.data.uuid], this.itemSize, this.offset, this.normalized);
  }
  toJSON(A) {
    if (A === void 0) {
      Hb("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");
      const t = [];
      for (let i = 0; i < this.count; i++) {
        const n = i * this.data.stride + this.offset;
        for (let s = 0; s < this.itemSize; s++) t.push(this.data.array[n + s]);
      }
      return { itemSize: this.itemSize, type: this.array.constructor.name, array: t, normalized: this.normalized };
    } else return A.interleavedBuffers === void 0 && (A.interleavedBuffers = {}), A.interleavedBuffers[this.data.uuid] === void 0 && (A.interleavedBuffers[this.data.uuid] = this.data.toJSON(A)), { isInterleavedBufferAttribute: true, itemSize: this.itemSize, data: this.data.uuid, offset: this.offset, normalized: this.normalized };
  }
}
const GR = new uA(), m6A = new uA(), p6A = new wt();
class lg {
  constructor(A = new uA(1, 0, 0), t = 0) {
    this.isPlane = true, this.normal = A, this.constant = t;
  }
  set(A, t) {
    return this.normal.copy(A), this.constant = t, this;
  }
  setComponents(A, t, i, n) {
    return this.normal.set(A, t, i), this.constant = n, this;
  }
  setFromNormalAndCoplanarPoint(A, t) {
    return this.normal.copy(A), this.constant = -t.dot(this.normal), this;
  }
  setFromCoplanarPoints(A, t, i) {
    const n = GR.subVectors(i, t).cross(m6A.subVectors(A, t)).normalize();
    return this.setFromNormalAndCoplanarPoint(n, A), this;
  }
  copy(A) {
    return this.normal.copy(A.normal), this.constant = A.constant, this;
  }
  normalize() {
    const A = 1 / this.normal.length();
    return this.normal.multiplyScalar(A), this.constant *= A, this;
  }
  negate() {
    return this.constant *= -1, this.normal.negate(), this;
  }
  distanceToPoint(A) {
    return this.normal.dot(A) + this.constant;
  }
  distanceToSphere(A) {
    return this.distanceToPoint(A.center) - A.radius;
  }
  projectPoint(A, t) {
    return t.copy(A).addScaledVector(this.normal, -this.distanceToPoint(A));
  }
  intersectLine(A, t, i = true) {
    const n = A.delta(GR), s = this.normal.dot(n);
    if (s === 0) return this.distanceToPoint(A.start) === 0 ? t.copy(A.start) : null;
    const a = -(A.start.dot(this.normal) + this.constant) / s;
    return i === true && (a < 0 || a > 1) ? null : t.copy(A.start).addScaledVector(n, a);
  }
  intersectsLine(A) {
    const t = this.distanceToPoint(A.start), i = this.distanceToPoint(A.end);
    return t < 0 && i > 0 || i < 0 && t > 0;
  }
  intersectsBox(A) {
    return A.intersectsPlane(this);
  }
  intersectsSphere(A) {
    return A.intersectsPlane(this);
  }
  coplanarPoint(A) {
    return A.copy(this.normal).multiplyScalar(-this.constant);
  }
  applyMatrix4(A, t) {
    const i = t || p6A.getNormalMatrix(A), n = this.coplanarPoint(GR).applyMatrix4(A), s = this.normal.applyMatrix3(i).normalize();
    return this.constant = -n.dot(s), this;
  }
  translate(A) {
    return this.constant -= A.dot(this.normal), this;
  }
  equals(A) {
    return A.normal.equals(this.normal) && A.constant === this.constant;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  toJSON() {
    return { normal: this.normal.toArray(), constant: this.constant };
  }
  fromJSON(A) {
    return this.normal.fromArray(A.normal), this.constant = A.constant, this;
  }
}
let w6A = 0;
class jo extends Lc {
  constructor() {
    super(), this.isMaterial = true, Object.defineProperty(this, "id", { value: w6A++ }), this.uuid = Uo(), this.name = "", this.type = "Material", this.blending = pf, this.side = Bc, this.vertexColors = false, this.opacity = 1, this.transparent = false, this.alphaHash = false, this.blendSrc = zoA, this.blendDst = XoA, this.blendEquation = CE, this.blendSrcAlpha = null, this.blendDstAlpha = null, this.blendEquationAlpha = null, this.blendColor = new tt(0, 0, 0), this.blendAlpha = 0, this.depthFunc = um, this.depthTest = true, this.depthWrite = true, this.stencilWriteMask = 255, this.stencilFunc = k4A, this.stencilRef = 0, this.stencilFuncMask = 255, this.stencilFail = dR, this.stencilZFail = dR, this.stencilZPass = dR, this.stencilWrite = false, this.clippingPlanes = null, this.clipIntersection = false, this.clipShadows = false, this.shadowSide = null, this.colorWrite = true, this.precision = null, this.polygonOffset = false, this.polygonOffsetFactor = 0, this.polygonOffsetUnits = 0, this.dithering = false, this.alphaToCoverage = false, this.premultipliedAlpha = false, this.forceSinglePass = false, this.allowOverride = true, this.visible = true, this.toneMapped = true, this.userData = {}, this.version = 0, this._alphaTest = 0;
  }
  get alphaTest() {
    return this._alphaTest;
  }
  set alphaTest(A) {
    this._alphaTest > 0 != A > 0 && this.version++, this._alphaTest = A;
  }
  onBeforeRender() {
  }
  onBeforeCompile() {
  }
  customProgramCacheKey() {
    return this.onBeforeCompile.toString();
  }
  setValues(A) {
    if (A !== void 0) for (const t in A) {
      const i = A[t];
      if (i === void 0) {
        et(`Material: parameter '${t}' has value of undefined.`);
        continue;
      }
      const n = this[t];
      if (n === void 0) {
        et(`Material: '${t}' is not a property of THREE.${this.type}.`);
        continue;
      }
      n && n.isColor ? n.set(i) : n && n.isVector2 && i && i.isVector2 || n && n.isEuler && i && i.isEuler || n && n.isVector3 && i && i.isVector3 ? n.copy(i) : this[t] = i;
    }
  }
  toJSON(A) {
    const t = A === void 0 || typeof A == "string";
    t && (A = { textures: {}, images: {} });
    const i = { metadata: { version: 4.7, type: "Material", generator: "Material.toJSON" } };
    i.uuid = this.uuid, i.type = this.type, i.blending = this.blending, i.side = this.side, i.shadowSide = this.shadowSide, i.vertexColors = this.vertexColors, i.opacity = this.opacity, i.transparent = this.transparent, i.blendSrc = this.blendSrc, i.blendDst = this.blendDst, i.blendEquation = this.blendEquation, i.blendSrcAlpha = this.blendSrcAlpha, i.blendDstAlpha = this.blendDstAlpha, i.blendEquationAlpha = this.blendEquationAlpha, i.blendColor = this.blendColor.getHex(), i.blendAlpha = this.blendAlpha, i.depthFunc = this.depthFunc, i.depthTest = this.depthTest, i.depthWrite = this.depthWrite, i.colorWrite = this.colorWrite, i.clipIntersection = this.clipIntersection, i.clipShadows = this.clipShadows, i.stencilWriteMask = this.stencilWriteMask, i.stencilFunc = this.stencilFunc, i.stencilRef = this.stencilRef, i.stencilFuncMask = this.stencilFuncMask, i.stencilFail = this.stencilFail, i.stencilZFail = this.stencilZFail, i.stencilZPass = this.stencilZPass, i.stencilWrite = this.stencilWrite, i.polygonOffset = this.polygonOffset, i.polygonOffsetFactor = this.polygonOffsetFactor, i.polygonOffsetUnits = this.polygonOffsetUnits, i.dithering = this.dithering, i.alphaTest = this.alphaTest, i.alphaHash = this.alphaHash, i.alphaToCoverage = this.alphaToCoverage, i.premultipliedAlpha = this.premultipliedAlpha, i.forceSinglePass = this.forceSinglePass, i.allowOverride = this.allowOverride, i.visible = this.visible, i.toneMapped = this.toneMapped, i.name = this.name, this.color && this.color.isColor && (i.color = this.color.getHex()), this.roughness !== void 0 && (i.roughness = this.roughness), this.metalness !== void 0 && (i.metalness = this.metalness), this.sheen !== void 0 && (i.sheen = this.sheen), this.sheenColor && this.sheenColor.isColor && (i.sheenColor = this.sheenColor.getHex()), this.sheenRoughness !== void 0 && (i.sheenRoughness = this.sheenRoughness), this.emissive && this.emissive.isColor && (i.emissive = this.emissive.getHex()), this.emissiveIntensity !== void 0 && (i.emissiveIntensity = this.emissiveIntensity), this.specular && this.specular.isColor && (i.specular = this.specular.getHex()), this.specularIntensity !== void 0 && (i.specularIntensity = this.specularIntensity), this.specularColor && this.specularColor.isColor && (i.specularColor = this.specularColor.getHex()), this.shininess !== void 0 && (i.shininess = this.shininess), this.clearcoat !== void 0 && (i.clearcoat = this.clearcoat), this.clearcoatRoughness !== void 0 && (i.clearcoatRoughness = this.clearcoatRoughness), this.clearcoatMap && this.clearcoatMap.isTexture && (i.clearcoatMap = this.clearcoatMap.toJSON(A).uuid), this.clearcoatRoughnessMap && this.clearcoatRoughnessMap.isTexture && (i.clearcoatRoughnessMap = this.clearcoatRoughnessMap.toJSON(A).uuid), this.clearcoatNormalMap && this.clearcoatNormalMap.isTexture && (i.clearcoatNormalMap = this.clearcoatNormalMap.toJSON(A).uuid, i.clearcoatNormalScale = this.clearcoatNormalScale.toArray()), this.sheenColorMap && this.sheenColorMap.isTexture && (i.sheenColorMap = this.sheenColorMap.toJSON(A).uuid), this.sheenRoughnessMap && this.sheenRoughnessMap.isTexture && (i.sheenRoughnessMap = this.sheenRoughnessMap.toJSON(A).uuid), this.dispersion !== void 0 && (i.dispersion = this.dispersion), this.retroreflectivity !== void 0 && (i.retroreflectivity = this.retroreflectivity), this.iridescence !== void 0 && (i.iridescence = this.iridescence), this.iridescenceIOR !== void 0 && (i.iridescenceIOR = this.iridescenceIOR), this.iridescenceThicknessRange !== void 0 && (i.iridescenceThicknessRange = this.iridescenceThicknessRange), this.iridescenceMap && this.iridescenceMap.isTexture && (i.iridescenceMap = this.iridescenceMap.toJSON(A).uuid), this.iridescenceThicknessMap && this.iridescenceThicknessMap.isTexture && (i.iridescenceThicknessMap = this.iridescenceThicknessMap.toJSON(A).uuid), this.anisotropy !== void 0 && (i.anisotropy = this.anisotropy), this.anisotropyRotation !== void 0 && (i.anisotropyRotation = this.anisotropyRotation), this.anisotropyMap && this.anisotropyMap.isTexture && (i.anisotropyMap = this.anisotropyMap.toJSON(A).uuid), this.map && this.map.isTexture && (i.map = this.map.toJSON(A).uuid), this.matcap && this.matcap.isTexture && (i.matcap = this.matcap.toJSON(A).uuid), this.alphaMap && this.alphaMap.isTexture && (i.alphaMap = this.alphaMap.toJSON(A).uuid), this.lightMap && this.lightMap.isTexture && (i.lightMap = this.lightMap.toJSON(A).uuid, i.lightMapIntensity = this.lightMapIntensity), this.aoMap && this.aoMap.isTexture && (i.aoMap = this.aoMap.toJSON(A).uuid, i.aoMapIntensity = this.aoMapIntensity), this.bumpMap && this.bumpMap.isTexture && (i.bumpMap = this.bumpMap.toJSON(A).uuid, i.bumpScale = this.bumpScale), this.normalMap && this.normalMap.isTexture && (i.normalMap = this.normalMap.toJSON(A).uuid, i.normalMapType = this.normalMapType, i.normalScale = this.normalScale.toArray()), this.displacementMap && this.displacementMap.isTexture && (i.displacementMap = this.displacementMap.toJSON(A).uuid, i.displacementScale = this.displacementScale, i.displacementBias = this.displacementBias), this.roughnessMap && this.roughnessMap.isTexture && (i.roughnessMap = this.roughnessMap.toJSON(A).uuid), this.metalnessMap && this.metalnessMap.isTexture && (i.metalnessMap = this.metalnessMap.toJSON(A).uuid), this.emissiveMap && this.emissiveMap.isTexture && (i.emissiveMap = this.emissiveMap.toJSON(A).uuid), this.specularMap && this.specularMap.isTexture && (i.specularMap = this.specularMap.toJSON(A).uuid), this.specularIntensityMap && this.specularIntensityMap.isTexture && (i.specularIntensityMap = this.specularIntensityMap.toJSON(A).uuid), this.specularColorMap && this.specularColorMap.isTexture && (i.specularColorMap = this.specularColorMap.toJSON(A).uuid), this.envMap && this.envMap.isTexture && (i.envMap = this.envMap.toJSON(A).uuid, this.combine !== void 0 && (i.combine = this.combine)), this.envMapRotation !== void 0 && (i.envMapRotation = this.envMapRotation.toArray()), this.envMapIntensity !== void 0 && (i.envMapIntensity = this.envMapIntensity), this.reflectivity !== void 0 && (i.reflectivity = this.reflectivity), this.refractionRatio !== void 0 && (i.refractionRatio = this.refractionRatio), this.gradientMap && this.gradientMap.isTexture && (i.gradientMap = this.gradientMap.toJSON(A).uuid), this.transmission !== void 0 && (i.transmission = this.transmission), this.transmissionMap && this.transmissionMap.isTexture && (i.transmissionMap = this.transmissionMap.toJSON(A).uuid), this.thickness !== void 0 && (i.thickness = this.thickness), this.thicknessMap && this.thicknessMap.isTexture && (i.thicknessMap = this.thicknessMap.toJSON(A).uuid), this.attenuationDistance !== void 0 && (i.attenuationDistance = this.attenuationDistance), this.attenuationColor !== void 0 && (i.attenuationColor = this.attenuationColor.getHex()), this.size !== void 0 && (i.size = this.size), this.sizeAttenuation !== void 0 && (i.sizeAttenuation = this.sizeAttenuation), Array.isArray(this.clippingPlanes) && this.clippingPlanes.length > 0 && (i.clippingPlanes = this.clippingPlanes.map((s) => s.toJSON())), this.rotation !== void 0 && (i.rotation = this.rotation), this.depthPacking !== void 0 && (i.depthPacking = this.depthPacking), this.linewidth !== void 0 && (i.linewidth = this.linewidth), this.linecap !== void 0 && (i.linecap = this.linecap), this.linejoin !== void 0 && (i.linejoin = this.linejoin), this.dashSize !== void 0 && (i.dashSize = this.dashSize), this.gapSize !== void 0 && (i.gapSize = this.gapSize), this.scale !== void 0 && (i.scale = this.scale), this.wireframe !== void 0 && (i.wireframe = this.wireframe), this.wireframeLinewidth !== void 0 && (i.wireframeLinewidth = this.wireframeLinewidth), this.wireframeLinecap !== void 0 && (i.wireframeLinecap = this.wireframeLinecap), this.wireframeLinejoin !== void 0 && (i.wireframeLinejoin = this.wireframeLinejoin), this.flatShading !== void 0 && (i.flatShading = this.flatShading), this.fog !== void 0 && (i.fog = this.fog), Object.keys(this.userData).length > 0 && (i.userData = this.userData);
    function n(s) {
      const a = [];
      for (const r in s) {
        const g = s[r];
        delete g.metadata, a.push(g);
      }
      return a;
    }
    if (t) {
      const s = n(A.textures), a = n(A.images);
      s.length > 0 && (i.textures = s), a.length > 0 && (i.images = a);
    }
    return i;
  }
  fromJSON(A, t) {
    if (A.uuid !== void 0 && (this.uuid = A.uuid), A.name !== void 0 && (this.name = A.name), A.color !== void 0 && this.color !== void 0 && this.color.setHex(A.color), A.roughness !== void 0 && (this.roughness = A.roughness), A.metalness !== void 0 && (this.metalness = A.metalness), A.sheen !== void 0 && (this.sheen = A.sheen), A.sheenColor !== void 0 && (this.sheenColor = new tt().setHex(A.sheenColor)), A.sheenRoughness !== void 0 && (this.sheenRoughness = A.sheenRoughness), A.emissive !== void 0 && this.emissive !== void 0 && this.emissive.setHex(A.emissive), A.specular !== void 0 && this.specular !== void 0 && this.specular.setHex(A.specular), A.specularIntensity !== void 0 && (this.specularIntensity = A.specularIntensity), A.specularColor !== void 0 && this.specularColor !== void 0 && this.specularColor.setHex(A.specularColor), A.shininess !== void 0 && (this.shininess = A.shininess), A.clearcoat !== void 0 && (this.clearcoat = A.clearcoat), A.clearcoatRoughness !== void 0 && (this.clearcoatRoughness = A.clearcoatRoughness), A.dispersion !== void 0 && (this.dispersion = A.dispersion), A.retroreflectivity !== void 0 && (this.retroreflectivity = A.retroreflectivity), A.iridescence !== void 0 && (this.iridescence = A.iridescence), A.iridescenceIOR !== void 0 && (this.iridescenceIOR = A.iridescenceIOR), A.iridescenceThicknessRange !== void 0 && (this.iridescenceThicknessRange = A.iridescenceThicknessRange), A.transmission !== void 0 && (this.transmission = A.transmission), A.thickness !== void 0 && (this.thickness = A.thickness), A.attenuationDistance !== void 0 && (this.attenuationDistance = A.attenuationDistance), A.attenuationColor !== void 0 && this.attenuationColor !== void 0 && this.attenuationColor.setHex(A.attenuationColor), A.anisotropy !== void 0 && (this.anisotropy = A.anisotropy), A.anisotropyRotation !== void 0 && (this.anisotropyRotation = A.anisotropyRotation), A.fog !== void 0 && (this.fog = A.fog), A.flatShading !== void 0 && (this.flatShading = A.flatShading), A.blending !== void 0 && (this.blending = A.blending), A.combine !== void 0 && (this.combine = A.combine), A.side !== void 0 && (this.side = A.side), A.shadowSide !== void 0 && (this.shadowSide = A.shadowSide), A.opacity !== void 0 && (this.opacity = A.opacity), A.transparent !== void 0 && (this.transparent = A.transparent), A.alphaTest !== void 0 && (this.alphaTest = A.alphaTest), A.alphaHash !== void 0 && (this.alphaHash = A.alphaHash), A.depthFunc !== void 0 && (this.depthFunc = A.depthFunc), A.depthTest !== void 0 && (this.depthTest = A.depthTest), A.depthWrite !== void 0 && (this.depthWrite = A.depthWrite), A.colorWrite !== void 0 && (this.colorWrite = A.colorWrite), A.clippingPlanes !== void 0 && (this.clippingPlanes = A.clippingPlanes.map((i) => new lg().fromJSON(i))), A.clipIntersection !== void 0 && (this.clipIntersection = A.clipIntersection), A.clipShadows !== void 0 && (this.clipShadows = A.clipShadows), A.depthPacking !== void 0 && (this.depthPacking = A.depthPacking), A.blendSrc !== void 0 && (this.blendSrc = A.blendSrc), A.blendDst !== void 0 && (this.blendDst = A.blendDst), A.blendEquation !== void 0 && (this.blendEquation = A.blendEquation), A.blendSrcAlpha !== void 0 && (this.blendSrcAlpha = A.blendSrcAlpha), A.blendDstAlpha !== void 0 && (this.blendDstAlpha = A.blendDstAlpha), A.blendEquationAlpha !== void 0 && (this.blendEquationAlpha = A.blendEquationAlpha), A.blendColor !== void 0 && this.blendColor !== void 0 && this.blendColor.setHex(A.blendColor), A.blendAlpha !== void 0 && (this.blendAlpha = A.blendAlpha), A.stencilWriteMask !== void 0 && (this.stencilWriteMask = A.stencilWriteMask), A.stencilFunc !== void 0 && (this.stencilFunc = A.stencilFunc), A.stencilRef !== void 0 && (this.stencilRef = A.stencilRef), A.stencilFuncMask !== void 0 && (this.stencilFuncMask = A.stencilFuncMask), A.stencilFail !== void 0 && (this.stencilFail = A.stencilFail), A.stencilZFail !== void 0 && (this.stencilZFail = A.stencilZFail), A.stencilZPass !== void 0 && (this.stencilZPass = A.stencilZPass), A.stencilWrite !== void 0 && (this.stencilWrite = A.stencilWrite), A.wireframe !== void 0 && (this.wireframe = A.wireframe), A.wireframeLinewidth !== void 0 && (this.wireframeLinewidth = A.wireframeLinewidth), A.wireframeLinecap !== void 0 && (this.wireframeLinecap = A.wireframeLinecap), A.wireframeLinejoin !== void 0 && (this.wireframeLinejoin = A.wireframeLinejoin), A.rotation !== void 0 && (this.rotation = A.rotation), A.linewidth !== void 0 && (this.linewidth = A.linewidth), A.linecap !== void 0 && (this.linecap = A.linecap), A.linejoin !== void 0 && (this.linejoin = A.linejoin), A.dashSize !== void 0 && (this.dashSize = A.dashSize), A.gapSize !== void 0 && (this.gapSize = A.gapSize), A.scale !== void 0 && (this.scale = A.scale), A.polygonOffset !== void 0 && (this.polygonOffset = A.polygonOffset), A.polygonOffsetFactor !== void 0 && (this.polygonOffsetFactor = A.polygonOffsetFactor), A.polygonOffsetUnits !== void 0 && (this.polygonOffsetUnits = A.polygonOffsetUnits), A.dithering !== void 0 && (this.dithering = A.dithering), A.alphaToCoverage !== void 0 && (this.alphaToCoverage = A.alphaToCoverage), A.premultipliedAlpha !== void 0 && (this.premultipliedAlpha = A.premultipliedAlpha), A.forceSinglePass !== void 0 && (this.forceSinglePass = A.forceSinglePass), A.allowOverride !== void 0 && (this.allowOverride = A.allowOverride), A.visible !== void 0 && (this.visible = A.visible), A.toneMapped !== void 0 && (this.toneMapped = A.toneMapped), A.userData !== void 0 && (this.userData = A.userData), A.vertexColors !== void 0 && (typeof A.vertexColors == "number" ? this.vertexColors = A.vertexColors > 0 : this.vertexColors = A.vertexColors), A.size !== void 0 && (this.size = A.size), A.sizeAttenuation !== void 0 && (this.sizeAttenuation = A.sizeAttenuation), A.map !== void 0 && (this.map = t[A.map] || null), A.matcap !== void 0 && (this.matcap = t[A.matcap] || null), A.alphaMap !== void 0 && (this.alphaMap = t[A.alphaMap] || null), A.bumpMap !== void 0 && (this.bumpMap = t[A.bumpMap] || null), A.bumpScale !== void 0 && (this.bumpScale = A.bumpScale), A.normalMap !== void 0 && (this.normalMap = t[A.normalMap] || null), A.normalMapType !== void 0 && (this.normalMapType = A.normalMapType), A.normalScale !== void 0) {
      let i = A.normalScale;
      Array.isArray(i) === false && (i = [i, i]), this.normalScale = new oe().fromArray(i);
    }
    return A.displacementMap !== void 0 && (this.displacementMap = t[A.displacementMap] || null), A.displacementScale !== void 0 && (this.displacementScale = A.displacementScale), A.displacementBias !== void 0 && (this.displacementBias = A.displacementBias), A.roughnessMap !== void 0 && (this.roughnessMap = t[A.roughnessMap] || null), A.metalnessMap !== void 0 && (this.metalnessMap = t[A.metalnessMap] || null), A.emissiveMap !== void 0 && (this.emissiveMap = t[A.emissiveMap] || null), A.emissiveIntensity !== void 0 && (this.emissiveIntensity = A.emissiveIntensity), A.specularMap !== void 0 && (this.specularMap = t[A.specularMap] || null), A.specularIntensityMap !== void 0 && (this.specularIntensityMap = t[A.specularIntensityMap] || null), A.specularColorMap !== void 0 && (this.specularColorMap = t[A.specularColorMap] || null), A.envMap !== void 0 && (this.envMap = t[A.envMap] || null), A.envMapRotation !== void 0 && this.envMapRotation.fromArray(A.envMapRotation), A.envMapIntensity !== void 0 && (this.envMapIntensity = A.envMapIntensity), A.reflectivity !== void 0 && (this.reflectivity = A.reflectivity), A.refractionRatio !== void 0 && (this.refractionRatio = A.refractionRatio), A.lightMap !== void 0 && (this.lightMap = t[A.lightMap] || null), A.lightMapIntensity !== void 0 && (this.lightMapIntensity = A.lightMapIntensity), A.aoMap !== void 0 && (this.aoMap = t[A.aoMap] || null), A.aoMapIntensity !== void 0 && (this.aoMapIntensity = A.aoMapIntensity), A.gradientMap !== void 0 && (this.gradientMap = t[A.gradientMap] || null), A.clearcoatMap !== void 0 && (this.clearcoatMap = t[A.clearcoatMap] || null), A.clearcoatRoughnessMap !== void 0 && (this.clearcoatRoughnessMap = t[A.clearcoatRoughnessMap] || null), A.clearcoatNormalMap !== void 0 && (this.clearcoatNormalMap = t[A.clearcoatNormalMap] || null), A.clearcoatNormalScale !== void 0 && (this.clearcoatNormalScale = new oe().fromArray(A.clearcoatNormalScale)), A.iridescenceMap !== void 0 && (this.iridescenceMap = t[A.iridescenceMap] || null), A.iridescenceThicknessMap !== void 0 && (this.iridescenceThicknessMap = t[A.iridescenceThicknessMap] || null), A.transmissionMap !== void 0 && (this.transmissionMap = t[A.transmissionMap] || null), A.thicknessMap !== void 0 && (this.thicknessMap = t[A.thicknessMap] || null), A.anisotropyMap !== void 0 && (this.anisotropyMap = t[A.anisotropyMap] || null), A.sheenColorMap !== void 0 && (this.sheenColorMap = t[A.sheenColorMap] || null), A.sheenRoughnessMap !== void 0 && (this.sheenRoughnessMap = t[A.sheenRoughnessMap] || null), this;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    this.name = A.name, this.blending = A.blending, this.side = A.side, this.vertexColors = A.vertexColors, this.opacity = A.opacity, this.transparent = A.transparent, this.blendSrc = A.blendSrc, this.blendDst = A.blendDst, this.blendEquation = A.blendEquation, this.blendSrcAlpha = A.blendSrcAlpha, this.blendDstAlpha = A.blendDstAlpha, this.blendEquationAlpha = A.blendEquationAlpha, this.blendColor.copy(A.blendColor), this.blendAlpha = A.blendAlpha, this.depthFunc = A.depthFunc, this.depthTest = A.depthTest, this.depthWrite = A.depthWrite, this.stencilWriteMask = A.stencilWriteMask, this.stencilFunc = A.stencilFunc, this.stencilRef = A.stencilRef, this.stencilFuncMask = A.stencilFuncMask, this.stencilFail = A.stencilFail, this.stencilZFail = A.stencilZFail, this.stencilZPass = A.stencilZPass, this.stencilWrite = A.stencilWrite;
    const t = A.clippingPlanes;
    let i = null;
    if (t !== null) {
      const n = t.length;
      i = new Array(n);
      for (let s = 0; s !== n; ++s) i[s] = t[s].clone();
    }
    return this.clippingPlanes = i, this.clipIntersection = A.clipIntersection, this.clipShadows = A.clipShadows, this.shadowSide = A.shadowSide, this.colorWrite = A.colorWrite, this.precision = A.precision, this.polygonOffset = A.polygonOffset, this.polygonOffsetFactor = A.polygonOffsetFactor, this.polygonOffsetUnits = A.polygonOffsetUnits, this.dithering = A.dithering, this.alphaTest = A.alphaTest, this.alphaHash = A.alphaHash, this.alphaToCoverage = A.alphaToCoverage, this.premultipliedAlpha = A.premultipliedAlpha, this.forceSinglePass = A.forceSinglePass, this.allowOverride = A.allowOverride, this.visible = A.visible, this.toneMapped = A.toneMapped, this.userData = JSON.parse(JSON.stringify(A.userData)), this;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
  set needsUpdate(A) {
    A === true && this.version++;
  }
}
class lU extends jo {
  constructor(A) {
    super(), this.isSpriteMaterial = true, this.type = "SpriteMaterial", this.color = new tt(16777215), this.map = null, this.alphaMap = null, this.rotation = 0, this.sizeAttenuation = true, this.transparent = true, this.fog = true, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.color.copy(A.color), this.map = A.map, this.alphaMap = A.alphaMap, this.rotation = A.rotation, this.sizeAttenuation = A.sizeAttenuation, this.fog = A.fog, this;
  }
}
let PB;
const vh = new uA(), zB = new uA(), XB = new uA(), $B = new oe(), Rh = new oe(), BrA = new Qt(), Qy = new uA(), Fh = new uA(), dy = new uA(), eP = new oe(), UR = new oe(), tP = new oe();
class iP extends xi {
  constructor(A = new lU()) {
    if (super(), this.isSprite = true, this.type = "Sprite", PB === void 0) {
      PB = new ui();
      const t = new Float32Array([-0.5, -0.5, 0, 0, 0, 0.5, -0.5, 0, 1, 0, 0.5, 0.5, 0, 1, 1, -0.5, 0.5, 0, 0, 1]), i = new urA(t, 5);
      PB.setIndex([0, 1, 2, 0, 2, 3]), PB.setAttribute("position", new mm(i, 3, 0, false)), PB.setAttribute("uv", new mm(i, 2, 3, false));
    }
    this.geometry = PB, this.material = A, this.center = new oe(0.5, 0.5), this.count = 1;
  }
  intersectsFrustum(A) {
    return A.intersectsSprite(this);
  }
  raycast(A, t) {
    A.camera === null && lt('Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'), zB.setFromMatrixScale(this.matrixWorld), BrA.copy(A.camera.matrixWorld), this.modelViewMatrix.multiplyMatrices(A.camera.matrixWorldInverse, this.matrixWorld), XB.setFromMatrixPosition(this.modelViewMatrix), A.camera.isPerspectiveCamera && this.material.sizeAttenuation === false && zB.multiplyScalar(-XB.z);
    const i = this.material.rotation;
    let n, s;
    i !== 0 && (s = Math.cos(i), n = Math.sin(i));
    const a = this.center;
    hy(Qy.set(-0.5, -0.5, 0), XB, a, zB, n, s), hy(Fh.set(0.5, -0.5, 0), XB, a, zB, n, s), hy(dy.set(0.5, 0.5, 0), XB, a, zB, n, s), eP.set(0, 0), UR.set(1, 0), tP.set(1, 1);
    let r = A.ray.intersectTriangle(Qy, Fh, dy, false, vh);
    if (r === null && (hy(Fh.set(-0.5, 0.5, 0), XB, a, zB, n, s), UR.set(0, 1), r = A.ray.intersectTriangle(Qy, dy, Fh, false, vh), r === null)) return;
    const g = A.ray.origin.distanceTo(vh);
    g < A.near || g > A.far || t.push({ distance: g, point: vh.clone(), uv: ko.getInterpolation(vh, Qy, Fh, dy, eP, UR, tP, new oe()), face: null, object: this });
  }
  copy(A, t) {
    return super.copy(A, t), A.center !== void 0 && this.center.copy(A.center), this.material = A.material, this;
  }
}
function hy(e, A, t, i, n, s) {
  $B.subVectors(e, t).addScalar(0.5).multiply(i), n !== void 0 ? (Rh.x = s * $B.x - n * $B.y, Rh.y = n * $B.x + s * $B.y) : Rh.copy($B), e.copy(A), e.x += Rh.x, e.y += Rh.y, e.applyMatrix4(BrA);
}
const ol = new uA(), jR = new uA(), fy = new uA(), my = new uA();
class xQ {
  constructor(A = new uA(), t = new uA(0, 0, -1)) {
    this.origin = A, this.direction = t;
  }
  set(A, t) {
    return this.origin.copy(A), this.direction.copy(t), this;
  }
  copy(A) {
    return this.origin.copy(A.origin), this.direction.copy(A.direction), this;
  }
  at(A, t) {
    return t.copy(this.origin).addScaledVector(this.direction, A);
  }
  lookAt(A) {
    return this.direction.copy(A).sub(this.origin).normalize(), this;
  }
  recast(A) {
    return this.origin.copy(this.at(A, ol)), this;
  }
  closestPointToPoint(A, t) {
    t.subVectors(A, this.origin);
    const i = t.dot(this.direction);
    return i < 0 ? t.copy(this.origin) : t.copy(this.origin).addScaledVector(this.direction, i);
  }
  distanceToPoint(A) {
    return Math.sqrt(this.distanceSqToPoint(A));
  }
  distanceSqToPoint(A) {
    const t = ol.subVectors(A, this.origin).dot(this.direction);
    return t < 0 ? this.origin.distanceToSquared(A) : (ol.copy(this.origin).addScaledVector(this.direction, t), ol.distanceToSquared(A));
  }
  distanceSqToSegment(A, t, i, n) {
    jR.copy(A).add(t).multiplyScalar(0.5), fy.copy(t).sub(A).normalize(), my.copy(this.origin).sub(jR);
    const s = A.distanceTo(t) * 0.5, a = -this.direction.dot(fy), r = my.dot(this.direction), g = -my.dot(fy), I = my.lengthSq(), C = Math.abs(1 - a * a);
    let B, c, E, d;
    if (C > 0) if (B = a * g - r, c = a * r - g, d = s * C, B >= 0) if (c >= -d) if (c <= d) {
      const f = 1 / C;
      B *= f, c *= f, E = B * (B + a * c + 2 * r) + c * (a * B + c + 2 * g) + I;
    } else c = s, B = Math.max(0, -(a * c + r)), E = -B * B + c * (c + 2 * g) + I;
    else c = -s, B = Math.max(0, -(a * c + r)), E = -B * B + c * (c + 2 * g) + I;
    else c <= -d ? (B = Math.max(0, -(-a * s + r)), c = B > 0 ? -s : Math.min(Math.max(-s, -g), s), E = -B * B + c * (c + 2 * g) + I) : c <= d ? (B = 0, c = Math.min(Math.max(-s, -g), s), E = c * (c + 2 * g) + I) : (B = Math.max(0, -(a * s + r)), c = B > 0 ? s : Math.min(Math.max(-s, -g), s), E = -B * B + c * (c + 2 * g) + I);
    else c = a > 0 ? -s : s, B = Math.max(0, -(a * c + r)), E = -B * B + c * (c + 2 * g) + I;
    return i && i.copy(this.origin).addScaledVector(this.direction, B), n && n.copy(jR).addScaledVector(fy, c), E;
  }
  intersectSphere(A, t) {
    if (A.radius < 0) return null;
    ol.subVectors(A.center, this.origin);
    const i = ol.dot(this.direction), n = ol.dot(ol) - i * i, s = A.radius * A.radius;
    if (n > s) return null;
    const a = Math.sqrt(s - n), r = i - a, g = i + a;
    return g < 0 ? null : r < 0 ? this.at(g, t) : this.at(r, t);
  }
  intersectsSphere(A) {
    return A.radius < 0 ? false : this.distanceSqToPoint(A.center) <= A.radius * A.radius;
  }
  distanceToPlane(A) {
    const t = A.normal.dot(this.direction);
    if (t === 0) return A.distanceToPoint(this.origin) === 0 ? 0 : null;
    const i = -(this.origin.dot(A.normal) + A.constant) / t;
    return i >= 0 ? i : null;
  }
  intersectPlane(A, t) {
    const i = this.distanceToPlane(A);
    return i === null ? null : this.at(i, t);
  }
  intersectsPlane(A) {
    const t = A.distanceToPoint(this.origin);
    return t === 0 || A.normal.dot(this.direction) * t < 0;
  }
  intersectBox(A, t) {
    let i, n, s, a, r, g;
    const I = 1 / this.direction.x, C = 1 / this.direction.y, B = 1 / this.direction.z, c = this.origin;
    return I >= 0 ? (i = (A.min.x - c.x) * I, n = (A.max.x - c.x) * I) : (i = (A.max.x - c.x) * I, n = (A.min.x - c.x) * I), C >= 0 ? (s = (A.min.y - c.y) * C, a = (A.max.y - c.y) * C) : (s = (A.max.y - c.y) * C, a = (A.min.y - c.y) * C), i > a || s > n || ((s > i || isNaN(i)) && (i = s), (a < n || isNaN(n)) && (n = a), B >= 0 ? (r = (A.min.z - c.z) * B, g = (A.max.z - c.z) * B) : (r = (A.max.z - c.z) * B, g = (A.min.z - c.z) * B), i > g || r > n) || ((r > i || i !== i) && (i = r), (g < n || n !== n) && (n = g), n < 0) ? null : this.at(i >= 0 ? i : n, t);
  }
  intersectsBox(A) {
    return this.intersectBox(A, ol) !== null;
  }
  intersectTriangle(A, t, i, n, s) {
    const a = this.origin, r = this.direction, g = r.x, I = r.y, C = r.z, B = A.x - a.x, c = A.y - a.y, E = A.z - a.z, d = t.x - a.x, f = t.y - a.y, m = t.z - a.z, p = i.x - a.x, y = i.y - a.y, S = i.z - a.z, b = Math.abs(g), L = Math.abs(I), x = Math.abs(C);
    let J, R, Y, O, P, z, q, H, W, _, nA, rA;
    if (b >= L && b >= x ? (Y = g, z = B, W = d, rA = p, g >= 0 ? (J = I, R = C, O = c, P = E, q = f, H = m, _ = y, nA = S) : (J = C, R = I, O = E, P = c, q = m, H = f, _ = S, nA = y)) : L >= x ? (Y = I, z = c, W = f, rA = y, I >= 0 ? (J = C, R = g, O = E, P = B, q = m, H = d, _ = S, nA = p) : (J = g, R = C, O = B, P = E, q = d, H = m, _ = p, nA = S)) : (Y = C, z = E, W = m, rA = S, C >= 0 ? (J = g, R = I, O = B, P = c, q = d, H = f, _ = p, nA = y) : (J = I, R = g, O = c, P = B, q = f, H = d, _ = y, nA = p)), Y === 0) return null;
    const CA = J / Y, BA = R / Y, hA = 1 / Y, mA = O - CA * z, IA = P - BA * z, V = q - CA * W, EA = H - BA * W, cA = _ - CA * rA, aA = nA - BA * rA, dA = cA * EA - aA * V, xA = mA * aA - IA * cA, te = V * IA - EA * mA;
    if (n) {
      if (dA < 0 || xA < 0 || te < 0) return null;
    } else if ((dA < 0 || xA < 0 || te < 0) && (dA > 0 || xA > 0 || te > 0)) return null;
    const vA = dA + xA + te;
    if (vA === 0) return null;
    const Ae = hA * (dA * z + xA * W + te * rA);
    return (vA > 0 ? Ae < 0 : Ae > 0) ? null : this.at(Ae / vA, s);
  }
  applyMatrix4(A) {
    return this.origin.applyMatrix4(A), this.direction.transformDirection(A), this;
  }
  equals(A) {
    return A.origin.equals(this.origin) && A.direction.equals(this.direction);
  }
  clone() {
    return new this.constructor().copy(this);
  }
}
class an extends jo {
  constructor(A) {
    super(), this.isMeshBasicMaterial = true, this.type = "MeshBasicMaterial", this.color = new tt(16777215), this.map = null, this.lightMap = null, this.lightMapIntensity = 1, this.aoMap = null, this.aoMapIntensity = 1, this.specularMap = null, this.alphaMap = null, this.envMap = null, this.envMapRotation = new yg(), this.combine = wT, this.reflectivity = 1, this.refractionRatio = 0.98, this.wireframe = false, this.wireframeLinewidth = 1, this.wireframeLinecap = "round", this.wireframeLinejoin = "round", this.fog = true, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.color.copy(A.color), this.map = A.map, this.lightMap = A.lightMap, this.lightMapIntensity = A.lightMapIntensity, this.aoMap = A.aoMap, this.aoMapIntensity = A.aoMapIntensity, this.specularMap = A.specularMap, this.alphaMap = A.alphaMap, this.envMap = A.envMap, this.envMapRotation.copy(A.envMapRotation), this.combine = A.combine, this.reflectivity = A.reflectivity, this.refractionRatio = A.refractionRatio, this.wireframe = A.wireframe, this.wireframeLinewidth = A.wireframeLinewidth, this.wireframeLinecap = A.wireframeLinecap, this.wireframeLinejoin = A.wireframeLinejoin, this.fog = A.fog, this;
  }
}
const nP = new Qt(), uC = new xQ(), py = new vg(), sP = new uA(), wy = new uA(), yy = new uA(), Dy = new uA(), JR = new uA(), by = new uA(), aP = new uA(), Sy = new uA();
class ue extends xi {
  constructor(A = new ui(), t = new an()) {
    super(), this.isMesh = true, this.type = "Mesh", this.geometry = A, this.material = t, this.morphTargetDictionary = void 0, this.morphTargetInfluences = void 0, this.count = 1, this.updateMorphTargets();
  }
  copy(A, t) {
    return super.copy(A, t), A.morphTargetInfluences !== void 0 && (this.morphTargetInfluences = A.morphTargetInfluences.slice()), A.morphTargetDictionary !== void 0 && (this.morphTargetDictionary = Object.assign({}, A.morphTargetDictionary)), this.material = Array.isArray(A.material) ? A.material.slice() : A.material, this.geometry = A.geometry, this;
  }
  updateMorphTargets() {
    const t = this.geometry.morphAttributes, i = Object.keys(t);
    if (i.length > 0) {
      const n = t[i[0]];
      if (n !== void 0) {
        this.morphTargetInfluences = [], this.morphTargetDictionary = {};
        for (let s = 0, a = n.length; s < a; s++) {
          const r = n[s].name || String(s);
          this.morphTargetInfluences.push(0), this.morphTargetDictionary[r] = s;
        }
      }
    }
  }
  getVertexPosition(A, t) {
    const i = this.geometry, n = i.attributes.position, s = i.morphAttributes.position, a = i.morphTargetsRelative;
    t.fromBufferAttribute(n, A);
    const r = this.morphTargetInfluences;
    if (s && r) {
      by.set(0, 0, 0);
      for (let g = 0, I = s.length; g < I; g++) {
        const C = r[g], B = s[g];
        C !== 0 && (JR.fromBufferAttribute(B, A), a ? by.addScaledVector(JR, C) : by.addScaledVector(JR.sub(t), C));
      }
      t.add(by);
    }
    return t;
  }
  intersectsFrustum(A) {
    return A.intersectsObject(this);
  }
  raycast(A, t) {
    const i = this.geometry, n = this.material, s = this.matrixWorld;
    n !== void 0 && (i.boundingSphere === null && i.computeBoundingSphere(), py.copy(i.boundingSphere), py.applyMatrix4(s), uC.copy(A.ray).recast(A.near), !(py.containsPoint(uC.origin) === false && (uC.intersectSphere(py, sP) === null || uC.origin.distanceToSquared(sP) > (A.far - A.near) ** 2)) && (nP.copy(s).invert(), uC.copy(A.ray).applyMatrix4(nP), !(i.boundingBox !== null && uC.intersectsBox(i.boundingBox) === false) && this._computeIntersections(A, t, uC)));
  }
  _computeIntersections(A, t, i) {
    let n;
    const s = this.geometry, a = this.material, r = s.index, g = s.attributes.position, I = s.attributes.uv, C = s.attributes.uv1, B = s.attributes.normal, c = s.groups, E = s.drawRange;
    if (r !== null) if (Array.isArray(a)) for (let d = 0, f = c.length; d < f; d++) {
      const m = c[d], p = a[m.materialIndex], y = Math.max(m.start, E.start), S = Math.min(r.count, Math.min(m.start + m.count, E.start + E.count));
      for (let b = y, L = S; b < L; b += 3) {
        const x = r.getX(b), J = r.getX(b + 1), R = r.getX(b + 2);
        n = My(this, p, A, i, I, C, B, x, J, R), n && (n.faceIndex = Math.floor(b / 3), n.face.materialIndex = m.materialIndex, t.push(n));
      }
    }
    else {
      const d = Math.max(0, E.start), f = Math.min(r.count, E.start + E.count);
      for (let m = d, p = f; m < p; m += 3) {
        const y = r.getX(m), S = r.getX(m + 1), b = r.getX(m + 2);
        n = My(this, a, A, i, I, C, B, y, S, b), n && (n.faceIndex = Math.floor(m / 3), t.push(n));
      }
    }
    else if (g !== void 0) if (Array.isArray(a)) for (let d = 0, f = c.length; d < f; d++) {
      const m = c[d], p = a[m.materialIndex], y = Math.max(m.start, E.start), S = Math.min(g.count, Math.min(m.start + m.count, E.start + E.count));
      for (let b = y, L = S; b < L; b += 3) {
        const x = b, J = b + 1, R = b + 2;
        n = My(this, p, A, i, I, C, B, x, J, R), n && (n.faceIndex = Math.floor(b / 3), n.face.materialIndex = m.materialIndex, t.push(n));
      }
    }
    else {
      const d = Math.max(0, E.start), f = Math.min(g.count, E.start + E.count);
      for (let m = d, p = f; m < p; m += 3) {
        const y = m, S = m + 1, b = m + 2;
        n = My(this, a, A, i, I, C, B, y, S, b), n && (n.faceIndex = Math.floor(m / 3), t.push(n));
      }
    }
  }
}
function y6A(e, A, t, i, n, s, a, r) {
  let g;
  if (A.side === hs ? g = i.intersectTriangle(a, s, n, true, r) : g = i.intersectTriangle(n, s, a, A.side === Bc, r), g === null) return null;
  Sy.copy(r), Sy.applyMatrix4(e.matrixWorld);
  const I = t.ray.origin.distanceTo(Sy);
  return I < t.near || I > t.far ? null : { distance: I, point: Sy.clone(), object: e };
}
function My(e, A, t, i, n, s, a, r, g, I) {
  e.getVertexPosition(r, wy), e.getVertexPosition(g, yy), e.getVertexPosition(I, Dy);
  const C = y6A(e, A, t, i, wy, yy, Dy, aP);
  if (C) {
    const B = new uA();
    ko.getBarycoord(aP, wy, yy, Dy, B), n && (C.uv = ko.getInterpolatedAttribute(n, r, g, I, B, new oe())), s && (C.uv1 = ko.getInterpolatedAttribute(s, r, g, I, B, new oe())), a && (C.normal = ko.getInterpolatedAttribute(a, r, g, I, B, new uA()), C.normal.dot(i.direction) > 0 && C.normal.multiplyScalar(-1));
    const c = { a: r, b: g, c: I, normal: new uA(), materialIndex: 0 };
    ko.getNormal(wy, yy, Dy, c.normal), C.face = c, C.barycoord = B;
  }
  return C;
}
const xh = new Si(), oP = new Si(), rP = new Si(), D6A = new Si(), gP = new Qt(), Ly = new uA(), YR = new vg(), lP = new Qt(), TR = new xQ();
class b6A extends ue {
  constructor(A, t) {
    super(A, t), this.isSkinnedMesh = true, this.type = "SkinnedMesh", this.bindMode = GV, this.bindMatrix = new Qt(), this.bindMatrixInverse = new Qt(), this.boundingBox = null, this.boundingSphere = null;
  }
  computeBoundingBox() {
    const A = this.geometry;
    this.boundingBox === null && (this.boundingBox = new ao()), this.boundingBox.makeEmpty();
    const t = A.getAttribute("position");
    for (let i = 0; i < t.count; i++) this.getVertexPosition(i, Ly), this.boundingBox.expandByPoint(Ly);
  }
  computeBoundingSphere() {
    const A = this.geometry;
    this.boundingSphere === null && (this.boundingSphere = new vg()), this.boundingSphere.makeEmpty();
    const t = A.getAttribute("position");
    for (let i = 0; i < t.count; i++) this.getVertexPosition(i, Ly), this.boundingSphere.expandByPoint(Ly);
  }
  copy(A, t) {
    return super.copy(A, t), this.bindMode = A.bindMode, this.bindMatrix.copy(A.bindMatrix), this.bindMatrixInverse.copy(A.bindMatrixInverse), this.skeleton = A.skeleton, A.boundingBox !== null && (this.boundingBox = A.boundingBox.clone()), A.boundingSphere !== null && (this.boundingSphere = A.boundingSphere.clone()), this;
  }
  raycast(A, t) {
    const i = this.material, n = this.matrixWorld;
    i !== void 0 && (this.boundingSphere === null && this.computeBoundingSphere(), YR.copy(this.boundingSphere), YR.applyMatrix4(n), A.ray.intersectsSphere(YR) !== false && (lP.copy(n).invert(), TR.copy(A.ray).applyMatrix4(lP), !(this.boundingBox !== null && TR.intersectsBox(this.boundingBox) === false) && this._computeIntersections(A, t, TR)));
  }
  getVertexPosition(A, t) {
    return super.getVertexPosition(A, t), this.applyBoneTransform(A, t), t;
  }
  bind(A, t) {
    this.skeleton = A, t === void 0 && (this.updateMatrixWorld(true), this.skeleton.calculateInverses(), t = this.matrixWorld), this.bindMatrix.copy(t), this.bindMatrixInverse.copy(t).invert();
  }
  pose() {
    this.skeleton.pose();
  }
  normalizeSkinWeights() {
    const A = new Si(), t = this.geometry.attributes.skinWeight;
    for (let i = 0, n = t.count; i < n; i++) {
      A.fromBufferAttribute(t, i);
      const s = 1 / A.manhattanLength();
      s !== 1 / 0 ? A.multiplyScalar(s) : A.set(1, 0, 0, 0), t.setXYZW(i, A.x, A.y, A.z, A.w);
    }
  }
  updateMatrixWorld(A) {
    super.updateMatrixWorld(A), this.bindMode === GV ? this.bindMatrixInverse.copy(this.matrixWorld).invert() : this.bindMode === b4A ? this.bindMatrixInverse.copy(this.bindMatrix).invert() : et("SkinnedMesh: Unrecognized bindMode: " + this.bindMode);
  }
  applyBoneTransform(A, t) {
    const i = this.skeleton, n = this.geometry;
    oP.fromBufferAttribute(n.attributes.skinIndex, A), rP.fromBufferAttribute(n.attributes.skinWeight, A), t.isVector4 ? (xh.copy(t), t.set(0, 0, 0, 0)) : (xh.set(...t, 1), t.set(0, 0, 0)), xh.applyMatrix4(this.bindMatrix);
    for (let s = 0; s < 4; s++) {
      const a = rP.getComponent(s);
      if (a !== 0) {
        const r = oP.getComponent(s);
        gP.multiplyMatrices(i.bones[r].matrixWorld, i.boneInverses[r]), t.addScaledVector(D6A.copy(xh).applyMatrix4(gP), a);
      }
    }
    return t.isVector4 && (t.w = xh.w), t.applyMatrix4(this.bindMatrixInverse);
  }
}
class ErA extends xi {
  constructor() {
    super(), this.isBone = true, this.type = "Bone";
  }
}
class _T extends gn {
  constructor(A = null, t = 1, i = 1, n, s, a, r, g, I = Gn, C = Gn, B, c) {
    super(null, a, r, g, I, C, n, s, B, c), this.isDataTexture = true, this.image = { data: A, width: t, height: i }, this.generateMipmaps = false, this.flipY = false, this.unpackAlignment = 1;
  }
}
const IP = new Qt(), S6A = new Qt();
class WT {
  constructor(A = [], t = []) {
    this.uuid = Uo(), this.bones = A.slice(0), this.boneInverses = t, this.boneMatrices = null, this.boneTexture = null, this.init();
  }
  init() {
    const A = this.bones, t = this.boneInverses;
    if (this.boneMatrices = new Float32Array(A.length * 16), t.length === 0) this.calculateInverses();
    else if (A.length !== t.length) {
      et("Skeleton: Number of inverse bone matrices does not match amount of bones."), this.boneInverses = [];
      for (let i = 0, n = this.bones.length; i < n; i++) this.boneInverses.push(new Qt());
    }
  }
  calculateInverses() {
    this.boneInverses.length = 0;
    for (let A = 0, t = this.bones.length; A < t; A++) {
      const i = new Qt();
      this.bones[A] && i.copy(this.bones[A].matrixWorld).invert(), this.boneInverses.push(i);
    }
  }
  pose() {
    for (let A = 0, t = this.bones.length; A < t; A++) {
      const i = this.bones[A];
      i && i.matrixWorld.copy(this.boneInverses[A]).invert();
    }
    for (let A = 0, t = this.bones.length; A < t; A++) {
      const i = this.bones[A];
      i && (i.parent && i.parent.isBone ? (i.matrix.copy(i.parent.matrixWorld).invert(), i.matrix.multiply(i.matrixWorld)) : i.matrix.copy(i.matrixWorld), i.matrix.decompose(i.position, i.quaternion, i.scale));
    }
  }
  update() {
    const A = this.bones, t = this.boneInverses, i = this.boneMatrices, n = this.boneTexture;
    for (let s = 0, a = A.length; s < a; s++) {
      const r = A[s] ? A[s].matrixWorld : S6A;
      IP.multiplyMatrices(r, t[s]), IP.toArray(i, s * 16);
    }
    n !== null && (n.needsUpdate = true);
  }
  clone() {
    return new WT(this.bones, this.boneInverses);
  }
  computeBoneTexture() {
    let A = Math.sqrt(this.bones.length * 4);
    A = Math.ceil(A / 4) * 4, A = Math.max(A, 4);
    const t = new Float32Array(A * A * 4);
    t.set(this.boneMatrices);
    const i = new _T(t, A, A, xo, Fo);
    return i.needsUpdate = true, this.boneMatrices = t, this.boneTexture = i, this;
  }
  getBoneByName(A) {
    for (let t = 0, i = this.bones.length; t < i; t++) {
      const n = this.bones[t];
      if (n.name === A) return n;
    }
  }
  dispose() {
    this.boneTexture !== null && (this.boneTexture.dispose(), this.boneTexture = null);
  }
  fromJSON(A, t) {
    this.uuid = A.uuid;
    for (let i = 0, n = A.bones.length; i < n; i++) {
      const s = A.bones[i];
      let a = t[s];
      a === void 0 && (et("Skeleton: No bone found with UUID:", s), a = new ErA()), this.bones.push(a), this.boneInverses.push(new Qt().fromArray(A.boneInverses[i]));
    }
    return this.init(), this;
  }
  toJSON() {
    const A = { metadata: { version: 4.7, type: "Skeleton", generator: "Skeleton.toJSON" }, bones: [], boneInverses: [] };
    A.uuid = this.uuid;
    const t = this.bones, i = this.boneInverses;
    for (let n = 0, s = t.length; n < s; n++) {
      const a = t[n];
      A.bones.push(a.uuid);
      const r = i[n];
      A.boneInverses.push(r.toArray());
    }
    return A;
  }
}
class _b extends Da {
  constructor(A, t, i, n = 1) {
    super(A, t, i), this.isInstancedBufferAttribute = true, this.meshPerAttribute = n;
  }
  copy(A) {
    return super.copy(A), this.meshPerAttribute = A.meshPerAttribute, this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.meshPerAttribute = this.meshPerAttribute, A.isInstancedBufferAttribute = true, A;
  }
}
const AE = new Qt(), cP = new Qt(), Ny = [], CP = new ao(), M6A = new Qt(), Gh = new ue(), Uh = new vg();
class pm extends ue {
  constructor(A, t, i) {
    super(A, t), this.isInstancedMesh = true, this.instanceMatrix = new _b(new Float32Array(i * 16), 16), this.instanceColor = null, this.morphTexture = null, this.count = i, this.boundingBox = null, this.boundingSphere = null;
    for (let n = 0; n < i; n++) this.setMatrixAt(n, M6A);
  }
  computeBoundingBox() {
    const A = this.geometry, t = this.count;
    this.boundingBox === null && (this.boundingBox = new ao()), A.boundingBox === null && A.computeBoundingBox(), this.boundingBox.makeEmpty();
    for (let i = 0; i < t; i++) this.getMatrixAt(i, AE), CP.copy(A.boundingBox).applyMatrix4(AE), this.boundingBox.union(CP);
  }
  computeBoundingSphere() {
    const A = this.geometry, t = this.count;
    this.boundingSphere === null && (this.boundingSphere = new vg()), A.boundingSphere === null && A.computeBoundingSphere(), this.boundingSphere.makeEmpty();
    for (let i = 0; i < t; i++) this.getMatrixAt(i, AE), Uh.copy(A.boundingSphere).applyMatrix4(AE), this.boundingSphere.union(Uh);
  }
  copy(A, t) {
    return super.copy(A, t), this.instanceMatrix.copy(A.instanceMatrix), A.morphTexture !== null && (this.morphTexture = A.morphTexture.clone()), A.instanceColor !== null && (this.instanceColor = A.instanceColor.clone()), this.count = A.count, A.boundingBox !== null && (this.boundingBox = A.boundingBox.clone()), A.boundingSphere !== null && (this.boundingSphere = A.boundingSphere.clone()), this;
  }
  getColorAt(A, t) {
    return this.instanceColor === null ? t.setRGB(1, 1, 1) : t.fromArray(this.instanceColor.array, A * 3);
  }
  getMatrixAt(A, t) {
    return t.fromArray(this.instanceMatrix.array, A * 16);
  }
  getMorphAt(A, t) {
    const i = t.morphTargetInfluences, n = this.morphTexture.source.data.data, s = i.length + 1, a = A * s + 1;
    for (let r = 0; r < i.length; r++) i[r] = n[a + r];
  }
  raycast(A, t) {
    const i = this.matrixWorld, n = this.count;
    if (Gh.geometry = this.geometry, Gh.material = this.material, Gh.material !== void 0 && (this.boundingSphere === null && this.computeBoundingSphere(), Uh.copy(this.boundingSphere), Uh.applyMatrix4(i), A.ray.intersectsSphere(Uh) !== false)) for (let s = 0; s < n; s++) {
      this.getMatrixAt(s, AE), cP.multiplyMatrices(i, AE), Gh.matrixWorld = cP, Gh.raycast(A, Ny);
      for (let a = 0, r = Ny.length; a < r; a++) {
        const g = Ny[a];
        g.instanceId = s, g.object = this, t.push(g);
      }
      Ny.length = 0;
    }
  }
  setColorAt(A, t) {
    return this.instanceColor === null && (this.instanceColor = new _b(new Float32Array(this.instanceMatrix.count * 3).fill(1), 3)), t.toArray(this.instanceColor.array, A * 3), this;
  }
  setMatrixAt(A, t) {
    return t.toArray(this.instanceMatrix.array, A * 16), this;
  }
  setMorphAt(A, t) {
    const i = t.morphTargetInfluences, n = i.length + 1;
    this.morphTexture === null && (this.morphTexture = new _T(new Float32Array(n * this.count), n, this.count, RT, Fo));
    const s = this.morphTexture.source.data.data;
    let a = 0;
    for (let I = 0; I < i.length; I++) a += i[I];
    const r = this.geometry.morphTargetsRelative ? 1 : 1 - a, g = n * A;
    return s[g] = r, s.set(i, g + 1), this;
  }
  updateMorphTargets() {
  }
  dispose() {
    super.dispose(), this.morphTexture !== null && (this.morphTexture.dispose(), this.morphTexture = null);
  }
}
const BC = new vg(), L6A = new oe(0.5, 0.5), ky = new uA();
class KT {
  constructor(A = new lg(), t = new lg(), i = new lg(), n = new lg(), s = new lg(), a = new lg()) {
    this.planes = [A, t, i, n, s, a];
  }
  set(A, t, i, n, s, a) {
    const r = this.planes;
    return r[0].copy(A), r[1].copy(t), r[2].copy(i), r[3].copy(n), r[4].copy(s), r[5].copy(a), this;
  }
  copy(A) {
    const t = this.planes;
    for (let i = 0; i < 6; i++) t[i].copy(A.planes[i]);
    return this;
  }
  setFromProjectionMatrix(A, t = ug, i = false) {
    const n = this.planes, s = A.elements, a = s[0], r = s[1], g = s[2], I = s[3], C = s[4], B = s[5], c = s[6], E = s[7], d = s[8], f = s[9], m = s[10], p = s[11], y = s[12], S = s[13], b = s[14], L = s[15];
    if (n[0].setComponents(I - a, E - C, p - d, L - y).normalize(), n[1].setComponents(I + a, E + C, p + d, L + y).normalize(), n[2].setComponents(I + r, E + B, p + f, L + S).normalize(), n[3].setComponents(I - r, E - B, p - f, L - S).normalize(), i) n[4].setComponents(g, c, m, b).normalize(), n[5].setComponents(I - g, E - c, p - m, L - b).normalize();
    else if (n[4].setComponents(I - g, E - c, p - m, L - b).normalize(), t === ug) n[5].setComponents(I + g, E + c, p + m, L + b).normalize();
    else if (t === hm) n[5].setComponents(g, c, m, b).normalize();
    else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: " + t);
    return this;
  }
  intersectsObject(A) {
    if (A.boundingSphere !== void 0) A.boundingSphere === null && A.computeBoundingSphere(), BC.copy(A.boundingSphere).applyMatrix4(A.matrixWorld);
    else {
      const t = A.geometry;
      t.boundingSphere === null && t.computeBoundingSphere(), BC.copy(t.boundingSphere).applyMatrix4(A.matrixWorld);
    }
    return this.intersectsSphere(BC);
  }
  intersectsSprite(A) {
    BC.center.set(0, 0, 0);
    const t = L6A.distanceTo(A.center);
    return BC.radius = 0.7071067811865476 + t, BC.applyMatrix4(A.matrixWorld), this.intersectsSphere(BC);
  }
  intersectsSphere(A) {
    const t = this.planes, i = A.center, n = -A.radius;
    for (let s = 0; s < 6; s++) if (t[s].distanceToPoint(i) < n) return false;
    return true;
  }
  intersectsBox(A) {
    const t = this.planes;
    for (let i = 0; i < 6; i++) {
      const n = t[i];
      if (ky.x = n.normal.x > 0 ? A.max.x : A.min.x, ky.y = n.normal.y > 0 ? A.max.y : A.min.y, ky.z = n.normal.z > 0 ? A.max.z : A.min.z, n.distanceToPoint(ky) < 0) return false;
    }
    return true;
  }
  containsPoint(A) {
    const t = this.planes;
    for (let i = 0; i < 6; i++) if (t[i].distanceToPoint(A) < 0) return false;
    return true;
  }
  clone() {
    return new this.constructor().copy(this);
  }
}
class yM extends jo {
  constructor(A) {
    super(), this.isLineBasicMaterial = true, this.type = "LineBasicMaterial", this.color = new tt(16777215), this.map = null, this.linewidth = 1, this.linecap = "round", this.linejoin = "round", this.fog = true, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.color.copy(A.color), this.map = A.map, this.linewidth = A.linewidth, this.linecap = A.linecap, this.linejoin = A.linejoin, this.fog = A.fog, this;
  }
}
const Wb = new uA(), Kb = new uA(), uP = new Qt(), jh = new xQ(), vy = new vg(), OR = new uA(), BP = new uA();
class ZT extends xi {
  constructor(A = new ui(), t = new yM()) {
    super(), this.isLine = true, this.type = "Line", this.geometry = A, this.material = t, this.morphTargetDictionary = void 0, this.morphTargetInfluences = void 0, this.updateMorphTargets();
  }
  copy(A, t) {
    return super.copy(A, t), this.material = Array.isArray(A.material) ? A.material.slice() : A.material, this.geometry = A.geometry, this;
  }
  computeLineDistances() {
    const A = this.geometry;
    if (A.index === null) {
      const t = A.attributes.position, i = [0];
      for (let n = 1, s = t.count; n < s; n++) Wb.fromBufferAttribute(t, n - 1), Kb.fromBufferAttribute(t, n), i[n] = i[n - 1], i[n] += Wb.distanceTo(Kb);
      A.setAttribute("lineDistance", new yt(i, 1));
    } else et("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");
    return this;
  }
  intersectsFrustum(A) {
    return A.intersectsObject(this);
  }
  raycast(A, t) {
    const i = this.geometry, n = this.matrixWorld, s = A.params.Line.threshold, a = i.drawRange;
    if (i.boundingSphere === null && i.computeBoundingSphere(), vy.copy(i.boundingSphere), vy.applyMatrix4(n), vy.radius += s, A.ray.intersectsSphere(vy) === false) return;
    uP.copy(n).invert(), jh.copy(A.ray).applyMatrix4(uP);
    const r = s / ((this.scale.x + this.scale.y + this.scale.z) / 3), g = r * r, I = this.isLineSegments ? 2 : 1, C = i.index, c = i.attributes.position;
    if (C !== null) {
      const E = Math.max(0, a.start), d = Math.min(C.count, a.start + a.count);
      for (let f = E, m = d - 1; f < m; f += I) {
        const p = C.getX(f), y = C.getX(f + 1), S = Ry(this, A, jh, g, p, y, f);
        S && t.push(S);
      }
      if (this.isLineLoop) {
        const f = C.getX(d - 1), m = C.getX(E), p = Ry(this, A, jh, g, f, m, d - 1);
        p && t.push(p);
      }
    } else {
      const E = Math.max(0, a.start), d = Math.min(c.count, a.start + a.count);
      for (let f = E, m = d - 1; f < m; f += I) {
        const p = Ry(this, A, jh, g, f, f + 1, f);
        p && t.push(p);
      }
      if (this.isLineLoop) {
        const f = Ry(this, A, jh, g, d - 1, E, d - 1);
        f && t.push(f);
      }
    }
  }
  updateMorphTargets() {
    const t = this.geometry.morphAttributes, i = Object.keys(t);
    if (i.length > 0) {
      const n = t[i[0]];
      if (n !== void 0) {
        this.morphTargetInfluences = [], this.morphTargetDictionary = {};
        for (let s = 0, a = n.length; s < a; s++) {
          const r = n[s].name || String(s);
          this.morphTargetInfluences.push(0), this.morphTargetDictionary[r] = s;
        }
      }
    }
  }
}
function Ry(e, A, t, i, n, s, a) {
  const r = e.geometry.attributes.position;
  if (Wb.fromBufferAttribute(r, n), Kb.fromBufferAttribute(r, s), t.distanceSqToSegment(Wb, Kb, OR, BP) > i) return;
  OR.applyMatrix4(e.matrixWorld);
  const I = A.ray.origin.distanceTo(OR);
  if (!(I < A.near || I > A.far)) return { distance: I, point: BP.clone().applyMatrix4(e.matrixWorld), index: a, face: null, faceIndex: null, barycoord: null, object: e };
}
const EP = new uA(), QP = new uA();
class QrA extends ZT {
  constructor(A, t) {
    super(A, t), this.isLineSegments = true, this.type = "LineSegments";
  }
  computeLineDistances() {
    const A = this.geometry;
    if (A.index === null) {
      const t = A.attributes.position, i = [];
      for (let n = 0, s = t.count; n < s; n += 2) EP.fromBufferAttribute(t, n), QP.fromBufferAttribute(t, n + 1), i[n] = n === 0 ? 0 : i[n - 1], i[n + 1] = i[n] + EP.distanceTo(QP);
      A.setAttribute("lineDistance", new yt(i, 1));
    } else et("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");
    return this;
  }
}
class drA extends ZT {
  constructor(A, t) {
    super(A, t), this.isLineLoop = true, this.type = "LineLoop";
  }
}
class qT extends jo {
  constructor(A) {
    super(), this.isPointsMaterial = true, this.type = "PointsMaterial", this.color = new tt(16777215), this.map = null, this.alphaMap = null, this.size = 1, this.sizeAttenuation = true, this.fog = true, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.color.copy(A.color), this.map = A.map, this.alphaMap = A.alphaMap, this.size = A.size, this.sizeAttenuation = A.sizeAttenuation, this.fog = A.fog, this;
  }
}
const dP = new Qt(), IU = new xQ(), Fy = new vg(), xy = new uA();
class hrA extends xi {
  constructor(A = new ui(), t = new qT()) {
    super(), this.isPoints = true, this.type = "Points", this.geometry = A, this.material = t, this.morphTargetDictionary = void 0, this.morphTargetInfluences = void 0, this.updateMorphTargets();
  }
  copy(A, t) {
    return super.copy(A, t), this.material = Array.isArray(A.material) ? A.material.slice() : A.material, this.geometry = A.geometry, this;
  }
  intersectsFrustum(A) {
    return A.intersectsObject(this);
  }
  raycast(A, t) {
    const i = this.geometry, n = this.matrixWorld, s = A.params.Points.threshold, a = i.drawRange;
    if (i.boundingSphere === null && i.computeBoundingSphere(), Fy.copy(i.boundingSphere), Fy.applyMatrix4(n), Fy.radius += s, A.ray.intersectsSphere(Fy) === false) return;
    dP.copy(n).invert(), IU.copy(A.ray).applyMatrix4(dP);
    const r = s / ((this.scale.x + this.scale.y + this.scale.z) / 3), g = r * r, I = i.index, B = i.attributes.position;
    if (I !== null) {
      const c = Math.max(0, a.start), E = Math.min(I.count, a.start + a.count);
      for (let d = c, f = E; d < f; d++) {
        const m = I.getX(d);
        xy.fromBufferAttribute(B, m), hP(xy, m, g, n, A, t, this);
      }
    } else {
      const c = Math.max(0, a.start), E = Math.min(B.count, a.start + a.count);
      for (let d = c, f = E; d < f; d++) xy.fromBufferAttribute(B, d), hP(xy, d, g, n, A, t, this);
    }
  }
  updateMorphTargets() {
    const t = this.geometry.morphAttributes, i = Object.keys(t);
    if (i.length > 0) {
      const n = t[i[0]];
      if (n !== void 0) {
        this.morphTargetInfluences = [], this.morphTargetDictionary = {};
        for (let s = 0, a = n.length; s < a; s++) {
          const r = n[s].name || String(s);
          this.morphTargetInfluences.push(0), this.morphTargetDictionary[r] = s;
        }
      }
    }
  }
}
function hP(e, A, t, i, n, s, a) {
  const r = IU.distanceSqToPoint(e);
  if (r < t) {
    const g = new uA();
    IU.closestPointToPoint(e, g), g.applyMatrix4(i);
    const I = n.ray.origin.distanceTo(g);
    if (I < n.near || I > n.far) return;
    s.push({ distance: I, distanceToRay: Math.sqrt(r), point: g, index: A, face: null, faceIndex: null, barycoord: null, object: a });
  }
}
class frA extends gn {
  constructor(A = [], t = VC, i, n, s, a, r, g, I, C) {
    super(A, t, i, n, s, a, r, g, I, C), this.isCubeTexture = true, this.flipY = false;
  }
  get images() {
    return this.image;
  }
  set images(A) {
    this.image = A;
  }
}
class DM extends gn {
  constructor(A, t, i, n, s, a, r, g, I) {
    super(A, t, i, n, s, a, r, g, I), this.isCanvasTexture = true, this.needsUpdate = true;
  }
}
class wm extends gn {
  constructor(A, t, i = wg, n, s, a, r = Gn, g = Gn, I, C = Hl, B = 1) {
    if (C !== Hl && C !== DC) throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");
    const c = { width: A, height: t, depth: B };
    super(c, n, s, a, r, g, C, i, I), this.isDepthTexture = true, this.flipY = false, this.generateMipmaps = false, this.compareFunction = null;
  }
  copy(A) {
    return super.copy(A), this.source = new TT(Object.assign({}, A.image)), this.compareFunction = A.compareFunction, this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.compareFunction = this.compareFunction, t;
  }
}
class N6A extends wm {
  constructor(A, t = wg, i = VC, n, s, a = Gn, r = Gn, g, I = Hl) {
    const C = { width: A, height: A, depth: 1 }, B = [C, C, C, C, C, C];
    super(A, A, t, i, n, s, a, r, g, I), this.image = B, this.isCubeDepthTexture = true, this.isCubeTexture = true;
  }
  get images() {
    return this.image;
  }
  set images(A) {
    this.image = A;
  }
}
class mrA extends gn {
  constructor(A = null) {
    super(), this.sourceTexture = A, this.isExternalTexture = true;
  }
  copy(A) {
    return super.copy(A), this.sourceTexture = A.sourceTexture, this;
  }
}
class Ji extends ui {
  constructor(A = 1, t = 1, i = 1, n = 1, s = 1, a = 1) {
    super(), this.type = "BoxGeometry", this.parameters = { width: A, height: t, depth: i, widthSegments: n, heightSegments: s, depthSegments: a };
    const r = this;
    n = Math.floor(n), s = Math.floor(s), a = Math.floor(a);
    const g = [], I = [], C = [], B = [];
    let c = 0, E = 0;
    d("z", "y", "x", -1, -1, i, t, A, a, s, 0), d("z", "y", "x", 1, -1, i, t, -A, a, s, 1), d("x", "z", "y", 1, 1, A, i, t, n, a, 2), d("x", "z", "y", 1, -1, A, i, -t, n, a, 3), d("x", "y", "z", 1, -1, A, t, i, n, s, 4), d("x", "y", "z", -1, -1, A, t, -i, n, s, 5), this.setIndex(g), this.setAttribute("position", new yt(I, 3)), this.setAttribute("normal", new yt(C, 3)), this.setAttribute("uv", new yt(B, 2));
    function d(f, m, p, y, S, b, L, x, J, R, Y) {
      const O = b / J, P = L / R, z = b / 2, q = L / 2, H = x / 2, W = J + 1, _ = R + 1;
      let nA = 0, rA = 0;
      const CA = new uA();
      for (let BA = 0; BA < _; BA++) {
        const hA = BA * P - q;
        for (let mA = 0; mA < W; mA++) {
          const IA = mA * O - z;
          CA[f] = IA * y, CA[m] = hA * S, CA[p] = H, I.push(CA.x, CA.y, CA.z), CA[f] = 0, CA[m] = 0, CA[p] = x > 0 ? 1 : -1, C.push(CA.x, CA.y, CA.z), B.push(mA / J), B.push(1 - BA / R), nA += 1;
        }
      }
      for (let BA = 0; BA < R; BA++) for (let hA = 0; hA < J; hA++) {
        const mA = c + hA + W * BA, IA = c + hA + W * (BA + 1), V = c + (hA + 1) + W * (BA + 1), EA = c + (hA + 1) + W * BA;
        g.push(mA, IA, EA), g.push(IA, V, EA), rA += 6;
      }
      r.addGroup(E, rA, Y), E += rA, c += nA;
    }
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new Ji(A.width, A.height, A.depth, A.widthSegments, A.heightSegments, A.depthSegments);
  }
}
class VT extends ui {
  constructor(A = 1, t = 32, i = 0, n = Math.PI * 2) {
    super(), this.type = "CircleGeometry", this.parameters = { radius: A, segments: t, thetaStart: i, thetaLength: n }, t = Math.max(3, t);
    const s = [], a = [], r = [], g = [], I = new uA(), C = new oe();
    a.push(0, 0, 0), r.push(0, 0, 1), g.push(0.5, 0.5);
    for (let B = 0, c = 3; B <= t; B++, c += 3) {
      const E = i + B / t * n;
      I.x = A * Math.cos(E), I.y = A * Math.sin(E), a.push(I.x, I.y, I.z), r.push(0, 0, 1), C.x = (a[c] / A + 1) / 2, C.y = (a[c + 1] / A + 1) / 2, g.push(C.x, C.y);
    }
    for (let B = 1; B <= t; B++) s.push(B, B + 1, 0);
    this.setIndex(s), this.setAttribute("position", new yt(a, 3)), this.setAttribute("normal", new yt(r, 3)), this.setAttribute("uv", new yt(g, 2));
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new VT(A.radius, A.segments, A.thetaStart, A.thetaLength);
  }
}
class Es extends ui {
  constructor(A = 1, t = 1, i = 1, n = 32, s = 1, a = false, r = 0, g = Math.PI * 2) {
    super(), this.type = "CylinderGeometry", this.parameters = { radiusTop: A, radiusBottom: t, height: i, radialSegments: n, heightSegments: s, openEnded: a, thetaStart: r, thetaLength: g };
    const I = this;
    n = Math.floor(n), s = Math.floor(s);
    const C = [], B = [], c = [], E = [];
    let d = 0;
    const f = [], m = i / 2;
    let p = 0;
    y(), a === false && (A > 0 && S(true), t > 0 && S(false)), this.setIndex(C), this.setAttribute("position", new yt(B, 3)), this.setAttribute("normal", new yt(c, 3)), this.setAttribute("uv", new yt(E, 2));
    function y() {
      const b = new uA(), L = new uA();
      let x = 0;
      const J = (t - A) / i;
      for (let R = 0; R <= s; R++) {
        const Y = [], O = R / s, P = O * (t - A) + A;
        for (let z = 0; z <= n; z++) {
          const q = z / n, H = q * g + r, W = Math.sin(H), _ = Math.cos(H);
          L.x = P * W, L.y = -O * i + m, L.z = P * _, B.push(L.x, L.y, L.z), b.set(W, J, _).normalize(), c.push(b.x, b.y, b.z), E.push(q, 1 - O), Y.push(d++);
        }
        f.push(Y);
      }
      for (let R = 0; R < n; R++) for (let Y = 0; Y < s; Y++) {
        const O = f[Y][R], P = f[Y + 1][R], z = f[Y + 1][R + 1], q = f[Y][R + 1];
        (A > 0 || Y !== 0) && (C.push(O, P, q), x += 3), (t > 0 || Y !== s - 1) && (C.push(P, z, q), x += 3);
      }
      I.addGroup(p, x, 0), p += x;
    }
    function S(b) {
      const L = d, x = new oe(), J = new uA();
      let R = 0;
      const Y = b === true ? A : t, O = b === true ? 1 : -1;
      for (let z = 1; z <= n; z++) B.push(0, m * O, 0), c.push(0, O, 0), E.push(0.5, 0.5), d++;
      const P = d;
      for (let z = 0; z <= n; z++) {
        const H = z / n * g + r, W = Math.cos(H), _ = Math.sin(H);
        J.x = Y * _, J.y = m * O, J.z = Y * W, B.push(J.x, J.y, J.z), c.push(0, O, 0), x.x = W * 0.5 + 0.5, x.y = _ * 0.5 * O + 0.5, E.push(x.x, x.y), d++;
      }
      for (let z = 0; z < n; z++) {
        const q = L + z, H = P + z;
        b === true ? C.push(H, H + 1, q) : C.push(H + 1, H, q), R += 3;
      }
      I.addGroup(p, R, b === true ? 1 : 2), p += R;
    }
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new Es(A.radiusTop, A.radiusBottom, A.height, A.radialSegments, A.heightSegments, A.openEnded, A.thetaStart, A.thetaLength);
  }
}
class Qu extends Es {
  constructor(A = 1, t = 1, i = 32, n = 1, s = false, a = 0, r = Math.PI * 2) {
    super(0, A, t, i, n, s, a, r), this.type = "ConeGeometry", this.parameters = { radius: A, height: t, radialSegments: i, heightSegments: n, openEnded: s, thetaStart: a, thetaLength: r };
  }
  static fromJSON(A) {
    return new Qu(A.radius, A.height, A.radialSegments, A.heightSegments, A.openEnded, A.thetaStart, A.thetaLength);
  }
}
class PT extends ui {
  constructor(A = [], t = [], i = 1, n = 0) {
    super(), this.type = "PolyhedronGeometry", this.parameters = { vertices: A, indices: t, radius: i, detail: n };
    const s = [], a = [];
    r(n), I(i), C(), this.setAttribute("position", new yt(s, 3)), this.setAttribute("normal", new yt(s.slice(), 3)), this.setAttribute("uv", new yt(a, 2)), n === 0 ? this.computeVertexNormals() : this.normalizeNormals();
    function r(y) {
      const S = new uA(), b = new uA(), L = new uA();
      for (let x = 0; x < t.length; x += 3) E(t[x + 0], S), E(t[x + 1], b), E(t[x + 2], L), g(S, b, L, y);
    }
    function g(y, S, b, L) {
      const x = L + 1, J = [];
      for (let R = 0; R <= x; R++) {
        J[R] = [];
        const Y = y.clone().lerp(b, R / x), O = S.clone().lerp(b, R / x), P = x - R;
        for (let z = 0; z <= P; z++) z === 0 && R === x ? J[R][z] = Y : J[R][z] = Y.clone().lerp(O, z / P);
      }
      for (let R = 0; R < x; R++) for (let Y = 0; Y < 2 * (x - R) - 1; Y++) {
        const O = Math.floor(Y / 2);
        Y % 2 === 0 ? (c(J[R][O + 1]), c(J[R + 1][O]), c(J[R][O])) : (c(J[R][O + 1]), c(J[R + 1][O + 1]), c(J[R + 1][O]));
      }
    }
    function I(y) {
      const S = new uA();
      for (let b = 0; b < s.length; b += 3) S.x = s[b + 0], S.y = s[b + 1], S.z = s[b + 2], S.normalize().multiplyScalar(y), s[b + 0] = S.x, s[b + 1] = S.y, s[b + 2] = S.z;
    }
    function C() {
      const y = new uA();
      for (let S = 0; S < s.length; S += 3) {
        y.x = s[S + 0], y.y = s[S + 1], y.z = s[S + 2];
        const b = m(y) / 2 / Math.PI + 0.5, L = p(y) / Math.PI + 0.5;
        a.push(b, 1 - L);
      }
      d(), B();
    }
    function B() {
      for (let y = 0; y < a.length; y += 6) {
        const S = a[y + 0], b = a[y + 2], L = a[y + 4], x = Math.max(S, b, L), J = Math.min(S, b, L);
        x > 0.9 && J < 0.1 && (S < 0.2 && (a[y + 0] += 1), b < 0.2 && (a[y + 2] += 1), L < 0.2 && (a[y + 4] += 1));
      }
    }
    function c(y) {
      s.push(y.x, y.y, y.z);
    }
    function E(y, S) {
      const b = y * 3;
      S.x = A[b + 0], S.y = A[b + 1], S.z = A[b + 2];
    }
    function d() {
      const y = new uA(), S = new uA(), b = new uA(), L = new uA(), x = new oe(), J = new oe(), R = new oe();
      for (let Y = 0, O = 0; Y < s.length; Y += 9, O += 6) {
        y.set(s[Y + 0], s[Y + 1], s[Y + 2]), S.set(s[Y + 3], s[Y + 4], s[Y + 5]), b.set(s[Y + 6], s[Y + 7], s[Y + 8]), x.set(a[O + 0], a[O + 1]), J.set(a[O + 2], a[O + 3]), R.set(a[O + 4], a[O + 5]), L.copy(y).add(S).add(b).divideScalar(3);
        const P = m(L);
        f(x, O + 0, y, P), f(J, O + 2, S, P), f(R, O + 4, b, P);
      }
    }
    function f(y, S, b, L) {
      L < 0 && y.x === 1 && (a[S] = y.x - 1), b.x === 0 && b.z === 0 && (a[S] = L / 2 / Math.PI + 0.5);
    }
    function m(y) {
      return Math.atan2(y.z, -y.x);
    }
    function p(y) {
      return Math.atan2(-y.y, Math.sqrt(y.x * y.x + y.z * y.z));
    }
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new PT(A.vertices, A.indices, A.radius, A.detail);
  }
}
class Rg {
  constructor() {
    this.type = "Curve", this.arcLengthDivisions = 200, this.needsUpdate = false, this.cacheArcLengths = null;
  }
  getPoint() {
    et("Curve: .getPoint() not implemented.");
  }
  getPointAt(A, t) {
    const i = this.getUtoTmapping(A);
    return this.getPoint(i, t);
  }
  getPoints(A = 5) {
    const t = [];
    for (let i = 0; i <= A; i++) t.push(this.getPoint(i / A));
    return t;
  }
  getSpacedPoints(A = 5) {
    const t = [];
    for (let i = 0; i <= A; i++) t.push(this.getPointAt(i / A));
    return t;
  }
  getLength() {
    const A = this.getLengths();
    return A[A.length - 1];
  }
  getLengths(A = this.arcLengthDivisions) {
    if (this.cacheArcLengths && this.cacheArcLengths.length === A + 1 && !this.needsUpdate) return this.cacheArcLengths;
    this.needsUpdate = false;
    const t = [];
    let i, n = this.getPoint(0), s = 0;
    t.push(0);
    for (let a = 1; a <= A; a++) i = this.getPoint(a / A), s += i.distanceTo(n), t.push(s), n = i;
    return this.cacheArcLengths = t, t;
  }
  updateArcLengths() {
    this.needsUpdate = true, this.getLengths();
  }
  getUtoTmapping(A, t = null) {
    const i = this.getLengths();
    let n = 0;
    const s = i.length;
    let a;
    t ? a = t : a = A * i[s - 1];
    let r = 0, g = s - 1, I;
    for (; r <= g; ) if (n = Math.floor(r + (g - r) / 2), I = i[n] - a, I < 0) r = n + 1;
    else if (I > 0) g = n - 1;
    else {
      g = n;
      break;
    }
    if (n = g, i[n] === a) return n / (s - 1);
    const C = i[n], c = i[n + 1] - C, E = (a - C) / c;
    return (n + E) / (s - 1);
  }
  getTangent(A, t) {
    let n = A - 1e-4, s = A + 1e-4;
    n < 0 && (n = 0), s > 1 && (s = 1);
    const a = this.getPoint(n), r = this.getPoint(s), g = t || (a.isVector2 ? new oe() : new uA());
    return g.copy(r).sub(a).normalize(), g;
  }
  getTangentAt(A, t) {
    const i = this.getUtoTmapping(A);
    return this.getTangent(i, t);
  }
  computeFrenetFrames(A, t = false) {
    const i = new uA(), n = [], s = [], a = [], r = new uA(), g = new Qt();
    for (let E = 0; E <= A; E++) {
      const d = E / A;
      n[E] = this.getTangentAt(d, new uA());
    }
    s[0] = new uA(), a[0] = new uA();
    let I = Number.MAX_VALUE;
    const C = Math.abs(n[0].x), B = Math.abs(n[0].y), c = Math.abs(n[0].z);
    C <= I && (I = C, i.set(1, 0, 0)), B <= I && (I = B, i.set(0, 1, 0)), c <= I && i.set(0, 0, 1), r.crossVectors(n[0], i).normalize(), s[0].crossVectors(n[0], r), a[0].crossVectors(n[0], s[0]);
    for (let E = 1; E <= A; E++) {
      if (s[E] = s[E - 1].clone(), a[E] = a[E - 1].clone(), r.crossVectors(n[E - 1], n[E]), r.length() > Number.EPSILON) {
        r.normalize();
        const d = Math.acos(vt(n[E - 1].dot(n[E]), -1, 1));
        s[E].applyMatrix4(g.makeRotationAxis(r, d));
      }
      a[E].crossVectors(n[E], s[E]);
    }
    if (t === true) {
      let E = Math.acos(vt(s[0].dot(s[A]), -1, 1));
      E /= A, n[0].dot(r.crossVectors(s[0], s[A])) > 0 && (E = -E);
      for (let d = 1; d <= A; d++) s[d].applyMatrix4(g.makeRotationAxis(n[d], E * d)), a[d].crossVectors(n[d], s[d]);
    }
    return { tangents: n, normals: s, binormals: a };
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(A) {
    return this.arcLengthDivisions = A.arcLengthDivisions, this;
  }
  toJSON() {
    const A = { metadata: { version: 4.7, type: "Curve", generator: "Curve.toJSON" } };
    return A.arcLengthDivisions = this.arcLengthDivisions, A.type = this.type, A;
  }
  fromJSON(A) {
    return this.arcLengthDivisions = A.arcLengthDivisions, this;
  }
}
class zT extends Rg {
  constructor(A = 0, t = 0, i = 1, n = 1, s = 0, a = Math.PI * 2, r = false, g = 0) {
    super(), this.isEllipseCurve = true, this.type = "EllipseCurve", this.aX = A, this.aY = t, this.xRadius = i, this.yRadius = n, this.aStartAngle = s, this.aEndAngle = a, this.aClockwise = r, this.aRotation = g;
  }
  getPoint(A, t = new oe()) {
    const i = t, n = Math.PI * 2;
    let s = this.aEndAngle - this.aStartAngle;
    const a = Math.abs(s) < Number.EPSILON;
    for (; s < 0; ) s += n;
    for (; s > n; ) s -= n;
    s < Number.EPSILON && (a ? s = 0 : s = n), this.aClockwise === true && !a && (s === n ? s = -n : s = s - n);
    const r = this.aStartAngle + A * s;
    let g = this.aX + this.xRadius * Math.cos(r), I = this.aY + this.yRadius * Math.sin(r);
    if (this.aRotation !== 0) {
      const C = Math.cos(this.aRotation), B = Math.sin(this.aRotation), c = g - this.aX, E = I - this.aY;
      g = c * C - E * B + this.aX, I = c * B + E * C + this.aY;
    }
    return i.set(g, I);
  }
  copy(A) {
    return super.copy(A), this.aX = A.aX, this.aY = A.aY, this.xRadius = A.xRadius, this.yRadius = A.yRadius, this.aStartAngle = A.aStartAngle, this.aEndAngle = A.aEndAngle, this.aClockwise = A.aClockwise, this.aRotation = A.aRotation, this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.aX = this.aX, A.aY = this.aY, A.xRadius = this.xRadius, A.yRadius = this.yRadius, A.aStartAngle = this.aStartAngle, A.aEndAngle = this.aEndAngle, A.aClockwise = this.aClockwise, A.aRotation = this.aRotation, A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.aX = A.aX, this.aY = A.aY, this.xRadius = A.xRadius, this.yRadius = A.yRadius, this.aStartAngle = A.aStartAngle, this.aEndAngle = A.aEndAngle, this.aClockwise = A.aClockwise, this.aRotation = A.aRotation, this;
  }
}
class k6A extends zT {
  constructor(A, t, i, n, s, a) {
    super(A, t, i, i, n, s, a), this.isArcCurve = true, this.type = "ArcCurve";
  }
}
function XT() {
  let e = 0, A = 0, t = 0, i = 0;
  function n(s, a, r, g) {
    e = s, A = r, t = -3 * s + 3 * a - 2 * r - g, i = 2 * s - 2 * a + r + g;
  }
  return { initCatmullRom: function(s, a, r, g, I) {
    n(a, r, I * (r - s), I * (g - a));
  }, initNonuniformCatmullRom: function(s, a, r, g, I, C, B) {
    let c = (a - s) / I - (r - s) / (I + C) + (r - a) / C, E = (r - a) / C - (g - a) / (C + B) + (g - r) / B;
    c *= C, E *= C, n(a, r, c, E);
  }, calc: function(s) {
    const a = s * s, r = a * s;
    return e + A * s + t * a + i * r;
  } };
}
const fP = new uA(), mP = new uA(), HR = new XT(), _R = new XT(), WR = new XT();
class bM extends Rg {
  constructor(A = [], t = false, i = "centripetal", n = 0.5) {
    super(), this.isCatmullRomCurve3 = true, this.type = "CatmullRomCurve3", this.points = A, this.closed = t, this.curveType = i, this.tension = n;
  }
  getPoint(A, t = new uA()) {
    const i = t, n = this.points, s = n.length, a = (s - (this.closed ? 0 : 1)) * A;
    let r = Math.floor(a), g = a - r;
    this.closed ? r += r > 0 ? 0 : (Math.floor(Math.abs(r) / s) + 1) * s : g === 0 && r === s - 1 && (r = s - 2, g = 1);
    let I, C;
    this.closed || r > 0 ? I = n[(r - 1) % s] : (mP.subVectors(n[0], n[1]).add(n[0]), I = mP);
    const B = n[r % s], c = n[(r + 1) % s];
    if (this.closed || r + 2 < s ? C = n[(r + 2) % s] : (fP.subVectors(n[s - 1], n[s - 2]).add(n[s - 1]), C = fP), this.curveType === "centripetal" || this.curveType === "chordal") {
      const E = this.curveType === "chordal" ? 0.5 : 0.25;
      let d = Math.pow(I.distanceToSquared(B), E), f = Math.pow(B.distanceToSquared(c), E), m = Math.pow(c.distanceToSquared(C), E);
      f < 1e-4 && (f = 1), d < 1e-4 && (d = f), m < 1e-4 && (m = f), HR.initNonuniformCatmullRom(I.x, B.x, c.x, C.x, d, f, m), _R.initNonuniformCatmullRom(I.y, B.y, c.y, C.y, d, f, m), WR.initNonuniformCatmullRom(I.z, B.z, c.z, C.z, d, f, m);
    } else this.curveType === "catmullrom" && (HR.initCatmullRom(I.x, B.x, c.x, C.x, this.tension), _R.initCatmullRom(I.y, B.y, c.y, C.y, this.tension), WR.initCatmullRom(I.z, B.z, c.z, C.z, this.tension));
    return i.set(HR.calc(g), _R.calc(g), WR.calc(g)), i;
  }
  copy(A) {
    super.copy(A), this.points = [];
    for (let t = 0, i = A.points.length; t < i; t++) {
      const n = A.points[t];
      this.points.push(n.clone());
    }
    return this.closed = A.closed, this.curveType = A.curveType, this.tension = A.tension, this;
  }
  toJSON() {
    const A = super.toJSON();
    A.points = [];
    for (let t = 0, i = this.points.length; t < i; t++) {
      const n = this.points[t];
      A.points.push(n.toArray());
    }
    return A.closed = this.closed, A.curveType = this.curveType, A.tension = this.tension, A;
  }
  fromJSON(A) {
    super.fromJSON(A), this.points = [];
    for (let t = 0, i = A.points.length; t < i; t++) {
      const n = A.points[t];
      this.points.push(new uA().fromArray(n));
    }
    return this.closed = A.closed, this.curveType = A.curveType, this.tension = A.tension, this;
  }
}
function pP(e, A, t, i, n) {
  const s = (i - A) * 0.5, a = (n - t) * 0.5, r = e * e, g = e * r;
  return (2 * t - 2 * i + s + a) * g + (-3 * t + 3 * i - 2 * s - a) * r + s * e + t;
}
function v6A(e, A) {
  const t = 1 - e;
  return t * t * A;
}
function R6A(e, A) {
  return 2 * (1 - e) * e * A;
}
function F6A(e, A) {
  return e * e * A;
}
function Df(e, A, t, i) {
  return v6A(e, A) + R6A(e, t) + F6A(e, i);
}
function x6A(e, A) {
  const t = 1 - e;
  return t * t * t * A;
}
function G6A(e, A) {
  const t = 1 - e;
  return 3 * t * t * e * A;
}
function U6A(e, A) {
  return 3 * (1 - e) * e * e * A;
}
function j6A(e, A) {
  return e * e * e * A;
}
function bf(e, A, t, i, n) {
  return x6A(e, A) + G6A(e, t) + U6A(e, i) + j6A(e, n);
}
class prA extends Rg {
  constructor(A = new oe(), t = new oe(), i = new oe(), n = new oe()) {
    super(), this.isCubicBezierCurve = true, this.type = "CubicBezierCurve", this.v0 = A, this.v1 = t, this.v2 = i, this.v3 = n;
  }
  getPoint(A, t = new oe()) {
    const i = t, n = this.v0, s = this.v1, a = this.v2, r = this.v3;
    return i.set(bf(A, n.x, s.x, a.x, r.x), bf(A, n.y, s.y, a.y, r.y)), i;
  }
  copy(A) {
    return super.copy(A), this.v0.copy(A.v0), this.v1.copy(A.v1), this.v2.copy(A.v2), this.v3.copy(A.v3), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.v0 = this.v0.toArray(), A.v1 = this.v1.toArray(), A.v2 = this.v2.toArray(), A.v3 = this.v3.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.v0.fromArray(A.v0), this.v1.fromArray(A.v1), this.v2.fromArray(A.v2), this.v3.fromArray(A.v3), this;
  }
}
class J6A extends Rg {
  constructor(A = new uA(), t = new uA(), i = new uA(), n = new uA()) {
    super(), this.isCubicBezierCurve3 = true, this.type = "CubicBezierCurve3", this.v0 = A, this.v1 = t, this.v2 = i, this.v3 = n;
  }
  getPoint(A, t = new uA()) {
    const i = t, n = this.v0, s = this.v1, a = this.v2, r = this.v3;
    return i.set(bf(A, n.x, s.x, a.x, r.x), bf(A, n.y, s.y, a.y, r.y), bf(A, n.z, s.z, a.z, r.z)), i;
  }
  copy(A) {
    return super.copy(A), this.v0.copy(A.v0), this.v1.copy(A.v1), this.v2.copy(A.v2), this.v3.copy(A.v3), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.v0 = this.v0.toArray(), A.v1 = this.v1.toArray(), A.v2 = this.v2.toArray(), A.v3 = this.v3.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.v0.fromArray(A.v0), this.v1.fromArray(A.v1), this.v2.fromArray(A.v2), this.v3.fromArray(A.v3), this;
  }
}
class wrA extends Rg {
  constructor(A = new oe(), t = new oe()) {
    super(), this.isLineCurve = true, this.type = "LineCurve", this.v1 = A, this.v2 = t;
  }
  getPoint(A, t = new oe()) {
    const i = t;
    return A === 1 ? i.copy(this.v2) : (i.copy(this.v2).sub(this.v1), i.multiplyScalar(A).add(this.v1)), i;
  }
  getPointAt(A, t) {
    return this.getPoint(A, t);
  }
  getTangent(A, t = new oe()) {
    return t.subVectors(this.v2, this.v1).normalize();
  }
  getTangentAt(A, t) {
    return this.getTangent(A, t);
  }
  copy(A) {
    return super.copy(A), this.v1.copy(A.v1), this.v2.copy(A.v2), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.v1 = this.v1.toArray(), A.v2 = this.v2.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.v1.fromArray(A.v1), this.v2.fromArray(A.v2), this;
  }
}
class Y6A extends Rg {
  constructor(A = new uA(), t = new uA()) {
    super(), this.isLineCurve3 = true, this.type = "LineCurve3", this.v1 = A, this.v2 = t;
  }
  getPoint(A, t = new uA()) {
    const i = t;
    return A === 1 ? i.copy(this.v2) : (i.copy(this.v2).sub(this.v1), i.multiplyScalar(A).add(this.v1)), i;
  }
  getPointAt(A, t) {
    return this.getPoint(A, t);
  }
  getTangent(A, t = new uA()) {
    return t.subVectors(this.v2, this.v1).normalize();
  }
  getTangentAt(A, t) {
    return this.getTangent(A, t);
  }
  copy(A) {
    return super.copy(A), this.v1.copy(A.v1), this.v2.copy(A.v2), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.v1 = this.v1.toArray(), A.v2 = this.v2.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.v1.fromArray(A.v1), this.v2.fromArray(A.v2), this;
  }
}
class yrA extends Rg {
  constructor(A = new oe(), t = new oe(), i = new oe()) {
    super(), this.isQuadraticBezierCurve = true, this.type = "QuadraticBezierCurve", this.v0 = A, this.v1 = t, this.v2 = i;
  }
  getPoint(A, t = new oe()) {
    const i = t, n = this.v0, s = this.v1, a = this.v2;
    return i.set(Df(A, n.x, s.x, a.x), Df(A, n.y, s.y, a.y)), i;
  }
  copy(A) {
    return super.copy(A), this.v0.copy(A.v0), this.v1.copy(A.v1), this.v2.copy(A.v2), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.v0 = this.v0.toArray(), A.v1 = this.v1.toArray(), A.v2 = this.v2.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.v0.fromArray(A.v0), this.v1.fromArray(A.v1), this.v2.fromArray(A.v2), this;
  }
}
class DrA extends Rg {
  constructor(A = new uA(), t = new uA(), i = new uA()) {
    super(), this.isQuadraticBezierCurve3 = true, this.type = "QuadraticBezierCurve3", this.v0 = A, this.v1 = t, this.v2 = i;
  }
  getPoint(A, t = new uA()) {
    const i = t, n = this.v0, s = this.v1, a = this.v2;
    return i.set(Df(A, n.x, s.x, a.x), Df(A, n.y, s.y, a.y), Df(A, n.z, s.z, a.z)), i;
  }
  copy(A) {
    return super.copy(A), this.v0.copy(A.v0), this.v1.copy(A.v1), this.v2.copy(A.v2), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.v0 = this.v0.toArray(), A.v1 = this.v1.toArray(), A.v2 = this.v2.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.v0.fromArray(A.v0), this.v1.fromArray(A.v1), this.v2.fromArray(A.v2), this;
  }
}
class brA extends Rg {
  constructor(A = []) {
    super(), this.isSplineCurve = true, this.type = "SplineCurve", this.points = A;
  }
  getPoint(A, t = new oe()) {
    const i = t, n = this.points, s = (n.length - 1) * A, a = Math.floor(s), r = s - a, g = n[a === 0 ? a : a - 1], I = n[a], C = n[a > n.length - 2 ? n.length - 1 : a + 1], B = n[a > n.length - 3 ? n.length - 1 : a + 2];
    return i.set(pP(r, g.x, I.x, C.x, B.x), pP(r, g.y, I.y, C.y, B.y)), i;
  }
  copy(A) {
    super.copy(A), this.points = [];
    for (let t = 0, i = A.points.length; t < i; t++) {
      const n = A.points[t];
      this.points.push(n.clone());
    }
    return this;
  }
  toJSON() {
    const A = super.toJSON();
    A.points = [];
    for (let t = 0, i = this.points.length; t < i; t++) {
      const n = this.points[t];
      A.points.push(n.toArray());
    }
    return A;
  }
  fromJSON(A) {
    super.fromJSON(A), this.points = [];
    for (let t = 0, i = A.points.length; t < i; t++) {
      const n = A.points[t];
      this.points.push(new oe().fromArray(n));
    }
    return this;
  }
}
var Zb = Object.freeze({ __proto__: null, ArcCurve: k6A, CatmullRomCurve3: bM, CubicBezierCurve: prA, CubicBezierCurve3: J6A, EllipseCurve: zT, LineCurve: wrA, LineCurve3: Y6A, QuadraticBezierCurve: yrA, QuadraticBezierCurve3: DrA, SplineCurve: brA });
class T6A extends Rg {
  constructor() {
    super(), this.type = "CurvePath", this.curves = [], this.autoClose = false;
  }
  add(A) {
    this.curves.push(A);
  }
  closePath() {
    const A = this.curves[0].getPoint(0), t = this.curves[this.curves.length - 1].getPoint(1);
    if (!A.equals(t)) {
      const i = A.isVector2 === true ? "LineCurve" : "LineCurve3";
      this.curves.push(new Zb[i](t, A));
    }
    return this;
  }
  getPoint(A, t) {
    const i = A * this.getLength(), n = this.getCurveLengths();
    let s = 0;
    for (; s < n.length; ) {
      if (n[s] >= i) {
        const a = n[s] - i, r = this.curves[s], g = r.getLength(), I = g === 0 ? 0 : 1 - a / g;
        return r.getPointAt(I, t);
      }
      s++;
    }
    return null;
  }
  getLength() {
    const A = this.getCurveLengths();
    return A[A.length - 1];
  }
  updateArcLengths() {
    this.needsUpdate = true, this.cacheLengths = null, this.getCurveLengths();
  }
  getCurveLengths() {
    if (this.cacheLengths && this.cacheLengths.length === this.curves.length) return this.cacheLengths;
    const A = [];
    let t = 0;
    for (let i = 0, n = this.curves.length; i < n; i++) t += this.curves[i].getLength(), A.push(t);
    return this.cacheLengths = A, A;
  }
  getSpacedPoints(A = 40) {
    const t = [];
    for (let i = 0; i <= A; i++) t.push(this.getPoint(i / A));
    return this.autoClose && t.push(t[0]), t;
  }
  getPoints(A = 12) {
    const t = [];
    let i;
    for (let n = 0, s = this.curves; n < s.length; n++) {
      const a = s[n], r = a.isEllipseCurve ? A * 2 : a.isLineCurve || a.isLineCurve3 ? 1 : a.isSplineCurve ? A * a.points.length : A, g = a.getPoints(r);
      for (let I = 0; I < g.length; I++) {
        const C = g[I];
        i && i.equals(C) || (t.push(C), i = C);
      }
    }
    return this.autoClose && t.length > 1 && !t[t.length - 1].equals(t[0]) && t.push(t[0]), t;
  }
  copy(A) {
    super.copy(A), this.curves = [];
    for (let t = 0, i = A.curves.length; t < i; t++) {
      const n = A.curves[t];
      this.curves.push(n.clone());
    }
    return this.autoClose = A.autoClose, this;
  }
  toJSON() {
    const A = super.toJSON();
    A.autoClose = this.autoClose, A.curves = [];
    for (let t = 0, i = this.curves.length; t < i; t++) {
      const n = this.curves[t];
      A.curves.push(n.toJSON());
    }
    return A;
  }
  fromJSON(A) {
    super.fromJSON(A), this.autoClose = A.autoClose, this.curves = [];
    for (let t = 0, i = A.curves.length; t < i; t++) {
      const n = A.curves[t];
      this.curves.push(new Zb[n.type]().fromJSON(n));
    }
    return this;
  }
}
class qb extends T6A {
  constructor(A) {
    super(), this.type = "Path", this.currentPoint = new oe(), A && this.setFromPoints(A);
  }
  setFromPoints(A) {
    this.moveTo(A[0].x, A[0].y);
    for (let t = 1, i = A.length; t < i; t++) this.lineTo(A[t].x, A[t].y);
    return this;
  }
  moveTo(A, t) {
    return this.currentPoint.set(A, t), this;
  }
  lineTo(A, t) {
    const i = new wrA(this.currentPoint.clone(), new oe(A, t));
    return this.curves.push(i), this.currentPoint.set(A, t), this;
  }
  quadraticCurveTo(A, t, i, n) {
    const s = new yrA(this.currentPoint.clone(), new oe(A, t), new oe(i, n));
    return this.curves.push(s), this.currentPoint.set(i, n), this;
  }
  bezierCurveTo(A, t, i, n, s, a) {
    const r = new prA(this.currentPoint.clone(), new oe(A, t), new oe(i, n), new oe(s, a));
    return this.curves.push(r), this.currentPoint.set(s, a), this;
  }
  splineThru(A) {
    const t = [this.currentPoint.clone()].concat(A), i = new brA(t);
    return this.curves.push(i), this.currentPoint.copy(A[A.length - 1]), this;
  }
  arc(A, t, i, n, s, a) {
    const r = this.currentPoint.x, g = this.currentPoint.y;
    return this.absarc(A + r, t + g, i, n, s, a), this;
  }
  absarc(A, t, i, n, s, a) {
    return this.absellipse(A, t, i, i, n, s, a), this;
  }
  ellipse(A, t, i, n, s, a, r, g) {
    const I = this.currentPoint.x, C = this.currentPoint.y;
    return this.absellipse(A + I, t + C, i, n, s, a, r, g), this;
  }
  absellipse(A, t, i, n, s, a, r, g) {
    const I = new zT(A, t, i, n, s, a, r, g);
    if (this.curves.length > 0) {
      const B = I.getPoint(0);
      B.equals(this.currentPoint) || this.lineTo(B.x, B.y);
    }
    this.curves.push(I);
    const C = I.getPoint(1);
    return this.currentPoint.copy(C), this;
  }
  copy(A) {
    return super.copy(A), this.currentPoint.copy(A.currentPoint), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.currentPoint = this.currentPoint.toArray(), A;
  }
  fromJSON(A) {
    return super.fromJSON(A), this.currentPoint.fromArray(A.currentPoint), this;
  }
}
class du extends qb {
  constructor(A) {
    super(A), this.uuid = Uo(), this.type = "Shape", this.holes = [];
  }
  getPointsHoles(A) {
    const t = [];
    for (let i = 0, n = this.holes.length; i < n; i++) t[i] = this.holes[i].getPoints(A);
    return t;
  }
  extractPoints(A) {
    return { shape: this.getPoints(A), holes: this.getPointsHoles(A) };
  }
  copy(A) {
    super.copy(A), this.holes = [];
    for (let t = 0, i = A.holes.length; t < i; t++) {
      const n = A.holes[t];
      this.holes.push(n.clone());
    }
    return this;
  }
  toJSON() {
    const A = super.toJSON();
    A.uuid = this.uuid, A.holes = [];
    for (let t = 0, i = this.holes.length; t < i; t++) {
      const n = this.holes[t];
      A.holes.push(n.toJSON());
    }
    return A;
  }
  fromJSON(A) {
    super.fromJSON(A), this.uuid = A.uuid, this.holes = [];
    for (let t = 0, i = A.holes.length; t < i; t++) {
      const n = A.holes[t];
      this.holes.push(new qb().fromJSON(n));
    }
    return this;
  }
}
function O6A(e, A, t = 2) {
  const i = A && A.length, n = i ? A[0] * t : e.length;
  let s = SrA(e, 0, n, t, true);
  const a = [];
  if (!s || s.next === s.prev) return a;
  let r, g, I;
  if (i && (s = Z6A(e, A, s, t)), e.length > 80 * t) {
    r = e[0], g = e[1];
    let C = r, B = g;
    for (let c = t; c < n; c += t) {
      const E = e[c], d = e[c + 1];
      E < r && (r = E), d < g && (g = d), E > C && (C = E), d > B && (B = d);
    }
    I = Math.max(C - r, B - g), I = I !== 0 ? 32767 / I : 0;
  }
  return ym(s, a, t, r, g, I, 0), a;
}
function SrA(e, A, t, i, n) {
  let s;
  if (n === n3A(e, A, t, i) > 0) for (let a = A; a < t; a += i) s = wP(a / i | 0, e[a], e[a + 1], s);
  else for (let a = t - i; a >= A; a -= i) s = wP(a / i | 0, e[a], e[a + 1], s);
  return s && uQ(s, s.next) && (bm(s), s = s.next), s;
}
function zC(e, A) {
  if (!e) return e;
  A || (A = e);
  let t = e, i;
  do
    if (i = false, !t.steiner && (uQ(t, t.next) || zi(t.prev, t, t.next) === 0)) {
      if (bm(t), t = A = t.prev, t === t.next) break;
      i = true;
    } else t = t.next;
  while (i || t !== A);
  return A;
}
function ym(e, A, t, i, n, s, a) {
  if (!e) return;
  !a && s && X6A(e, i, n, s);
  let r = e;
  for (; e.prev !== e.next; ) {
    const g = e.prev, I = e.next;
    if (s ? _6A(e, i, n, s) : H6A(e)) {
      A.push(g.i, e.i, I.i), bm(e), e = I.next, r = I.next;
      continue;
    }
    if (e = I, e === r) {
      a ? a === 1 ? (e = W6A(zC(e), A), ym(e, A, t, i, n, s, 2)) : a === 2 && K6A(e, A, t, i, n, s) : ym(zC(e), A, t, i, n, s, 1);
      break;
    }
  }
}
function H6A(e) {
  const A = e.prev, t = e, i = e.next;
  if (zi(A, t, i) >= 0) return false;
  const n = A.x, s = t.x, a = i.x, r = A.y, g = t.y, I = i.y, C = Math.min(n, s, a), B = Math.min(r, g, I), c = Math.max(n, s, a), E = Math.max(r, g, I);
  let d = i.next;
  for (; d !== A; ) {
    if (d.x >= C && d.x <= c && d.y >= B && d.y <= E && ef(n, r, s, g, a, I, d.x, d.y) && zi(d.prev, d, d.next) >= 0) return false;
    d = d.next;
  }
  return true;
}
function _6A(e, A, t, i) {
  const n = e.prev, s = e, a = e.next;
  if (zi(n, s, a) >= 0) return false;
  const r = n.x, g = s.x, I = a.x, C = n.y, B = s.y, c = a.y, E = Math.min(r, g, I), d = Math.min(C, B, c), f = Math.max(r, g, I), m = Math.max(C, B, c), p = cU(E, d, A, t, i), y = cU(f, m, A, t, i);
  let S = e.prevZ, b = e.nextZ;
  for (; S && S.z >= p && b && b.z <= y; ) {
    if (S.x >= E && S.x <= f && S.y >= d && S.y <= m && S !== n && S !== a && ef(r, C, g, B, I, c, S.x, S.y) && zi(S.prev, S, S.next) >= 0 || (S = S.prevZ, b.x >= E && b.x <= f && b.y >= d && b.y <= m && b !== n && b !== a && ef(r, C, g, B, I, c, b.x, b.y) && zi(b.prev, b, b.next) >= 0)) return false;
    b = b.nextZ;
  }
  for (; S && S.z >= p; ) {
    if (S.x >= E && S.x <= f && S.y >= d && S.y <= m && S !== n && S !== a && ef(r, C, g, B, I, c, S.x, S.y) && zi(S.prev, S, S.next) >= 0) return false;
    S = S.prevZ;
  }
  for (; b && b.z <= y; ) {
    if (b.x >= E && b.x <= f && b.y >= d && b.y <= m && b !== n && b !== a && ef(r, C, g, B, I, c, b.x, b.y) && zi(b.prev, b, b.next) >= 0) return false;
    b = b.nextZ;
  }
  return true;
}
function W6A(e, A) {
  let t = e;
  do {
    const i = t.prev, n = t.next.next;
    !uQ(i, n) && LrA(i, t, t.next, n) && Dm(i, n) && Dm(n, i) && (A.push(i.i, t.i, n.i), bm(t), bm(t.next), t = e = n), t = t.next;
  } while (t !== e);
  return zC(t);
}
function K6A(e, A, t, i, n, s) {
  let a = e;
  do {
    let r = a.next.next;
    for (; r !== a.prev; ) {
      if (a.i !== r.i && e3A(a, r)) {
        let g = NrA(a, r);
        a = zC(a, a.next), g = zC(g, g.next), ym(a, A, t, i, n, s, 0), ym(g, A, t, i, n, s, 0);
        return;
      }
      r = r.next;
    }
    a = a.next;
  } while (a !== e);
}
function Z6A(e, A, t, i) {
  const n = [];
  for (let s = 0, a = A.length; s < a; s++) {
    const r = A[s] * i, g = s < a - 1 ? A[s + 1] * i : e.length, I = SrA(e, r, g, i, false);
    I === I.next && (I.steiner = true), n.push(A3A(I));
  }
  n.sort(q6A);
  for (let s = 0; s < n.length; s++) t = V6A(n[s], t);
  return t;
}
function q6A(e, A) {
  let t = e.x - A.x;
  if (t === 0 && (t = e.y - A.y, t === 0)) {
    const i = (e.next.y - e.y) / (e.next.x - e.x), n = (A.next.y - A.y) / (A.next.x - A.x);
    t = i - n;
  }
  return t;
}
function V6A(e, A) {
  const t = P6A(e, A);
  if (!t) return A;
  const i = NrA(t, e);
  return zC(i, i.next), zC(t, t.next);
}
function P6A(e, A) {
  let t = A;
  const i = e.x, n = e.y;
  let s = -1 / 0, a;
  if (uQ(e, t)) return t;
  do {
    if (uQ(e, t.next)) return t.next;
    if (n <= t.y && n >= t.next.y && t.next.y !== t.y) {
      const B = t.x + (n - t.y) * (t.next.x - t.x) / (t.next.y - t.y);
      if (B <= i && B > s && (s = B, a = t.x < t.next.x ? t : t.next, B === i)) return a;
    }
    t = t.next;
  } while (t !== A);
  if (!a) return null;
  const r = a, g = a.x, I = a.y;
  let C = 1 / 0;
  t = a;
  do {
    if (i >= t.x && t.x >= g && i !== t.x && MrA(n < I ? i : s, n, g, I, n < I ? s : i, n, t.x, t.y)) {
      const B = Math.abs(n - t.y) / (i - t.x);
      Dm(t, e) && (B < C || B === C && (t.x > a.x || t.x === a.x && z6A(a, t))) && (a = t, C = B);
    }
    t = t.next;
  } while (t !== r);
  return a;
}
function z6A(e, A) {
  return zi(e.prev, e, A.prev) < 0 && zi(A.next, e, e.next) < 0;
}
function X6A(e, A, t, i) {
  let n = e;
  do
    n.z === 0 && (n.z = cU(n.x, n.y, A, t, i)), n.prevZ = n.prev, n.nextZ = n.next, n = n.next;
  while (n !== e);
  n.prevZ.nextZ = null, n.prevZ = null, $6A(n);
}
function $6A(e) {
  let A, t = 1;
  do {
    let i = e, n;
    e = null;
    let s = null;
    for (A = 0; i; ) {
      A++;
      let a = i, r = 0;
      for (let I = 0; I < t && (r++, a = a.nextZ, !!a); I++) ;
      let g = t;
      for (; r > 0 || g > 0 && a; ) r !== 0 && (g === 0 || !a || i.z <= a.z) ? (n = i, i = i.nextZ, r--) : (n = a, a = a.nextZ, g--), s ? s.nextZ = n : e = n, n.prevZ = s, s = n;
      i = a;
    }
    s.nextZ = null, t *= 2;
  } while (A > 1);
  return e;
}
function cU(e, A, t, i, n) {
  return e = (e - t) * n | 0, A = (A - i) * n | 0, e = (e | e << 8) & 16711935, e = (e | e << 4) & 252645135, e = (e | e << 2) & 858993459, e = (e | e << 1) & 1431655765, A = (A | A << 8) & 16711935, A = (A | A << 4) & 252645135, A = (A | A << 2) & 858993459, A = (A | A << 1) & 1431655765, e | A << 1;
}
function A3A(e) {
  let A = e, t = e;
  do
    (A.x < t.x || A.x === t.x && A.y < t.y) && (t = A), A = A.next;
  while (A !== e);
  return t;
}
function MrA(e, A, t, i, n, s, a, r) {
  return (n - a) * (A - r) >= (e - a) * (s - r) && (e - a) * (i - r) >= (t - a) * (A - r) && (t - a) * (s - r) >= (n - a) * (i - r);
}
function ef(e, A, t, i, n, s, a, r) {
  return !(e === a && A === r) && MrA(e, A, t, i, n, s, a, r);
}
function e3A(e, A) {
  return e.next.i !== A.i && e.prev.i !== A.i && !t3A(e, A) && (Dm(e, A) && Dm(A, e) && i3A(e, A) && (zi(e.prev, e, A.prev) || zi(e, A.prev, A)) || uQ(e, A) && zi(e.prev, e, e.next) > 0 && zi(A.prev, A, A.next) > 0);
}
function zi(e, A, t) {
  return (A.y - e.y) * (t.x - A.x) - (A.x - e.x) * (t.y - A.y);
}
function uQ(e, A) {
  return e.x === A.x && e.y === A.y;
}
function LrA(e, A, t, i) {
  const n = Uy(zi(e, A, t)), s = Uy(zi(e, A, i)), a = Uy(zi(t, i, e)), r = Uy(zi(t, i, A));
  return !!(n !== s && a !== r || n === 0 && Gy(e, t, A) || s === 0 && Gy(e, i, A) || a === 0 && Gy(t, e, i) || r === 0 && Gy(t, A, i));
}
function Gy(e, A, t) {
  return A.x <= Math.max(e.x, t.x) && A.x >= Math.min(e.x, t.x) && A.y <= Math.max(e.y, t.y) && A.y >= Math.min(e.y, t.y);
}
function Uy(e) {
  return e > 0 ? 1 : e < 0 ? -1 : 0;
}
function t3A(e, A) {
  let t = e;
  do {
    if (t.i !== e.i && t.next.i !== e.i && t.i !== A.i && t.next.i !== A.i && LrA(t, t.next, e, A)) return true;
    t = t.next;
  } while (t !== e);
  return false;
}
function Dm(e, A) {
  return zi(e.prev, e, e.next) < 0 ? zi(e, A, e.next) >= 0 && zi(e, e.prev, A) >= 0 : zi(e, A, e.prev) < 0 || zi(e, e.next, A) < 0;
}
function i3A(e, A) {
  let t = e, i = false;
  const n = (e.x + A.x) / 2, s = (e.y + A.y) / 2;
  do
    t.y > s != t.next.y > s && t.next.y !== t.y && n < (t.next.x - t.x) * (s - t.y) / (t.next.y - t.y) + t.x && (i = !i), t = t.next;
  while (t !== e);
  return i;
}
function NrA(e, A) {
  const t = CU(e.i, e.x, e.y), i = CU(A.i, A.x, A.y), n = e.next, s = A.prev;
  return e.next = A, A.prev = e, t.next = n, n.prev = t, i.next = t, t.prev = i, s.next = i, i.prev = s, i;
}
function wP(e, A, t, i) {
  const n = CU(e, A, t);
  return i ? (n.next = i.next, n.prev = i, i.next.prev = n, i.next = n) : (n.prev = n, n.next = n), n;
}
function bm(e) {
  e.next.prev = e.prev, e.prev.next = e.next, e.prevZ && (e.prevZ.nextZ = e.nextZ), e.nextZ && (e.nextZ.prevZ = e.prevZ);
}
function CU(e, A, t) {
  return { i: e, x: A, y: t, prev: null, next: null, z: 0, prevZ: null, nextZ: null, steiner: false };
}
function n3A(e, A, t, i) {
  let n = 0;
  for (let s = A, a = t - i; s < t; s += i) n += (e[a] - e[s]) * (e[s + 1] + e[a + 1]), a = s;
  return n;
}
class s3A {
  static triangulate(A, t, i = 2) {
    return O6A(A, t, i);
  }
}
class ml {
  static area(A) {
    const t = A.length;
    let i = 0;
    for (let n = t - 1, s = 0; s < t; n = s++) i += A[n].x * A[s].y - A[s].x * A[n].y;
    return i * 0.5;
  }
  static isClockWise(A) {
    return ml.area(A) < 0;
  }
  static triangulateShape(A, t) {
    const i = [], n = [], s = [];
    yP(A), DP(i, A);
    let a = A.length;
    t.forEach(yP);
    for (let g = 0; g < t.length; g++) n.push(a), a += t[g].length, DP(i, t[g]);
    const r = s3A.triangulate(i, n);
    for (let g = 0; g < r.length; g += 3) s.push(r.slice(g, g + 3));
    return s;
  }
}
function yP(e) {
  const A = e.length;
  A > 2 && e[A - 1].equals(e[0]) && e.pop();
}
function DP(e, A) {
  for (let t = 0; t < A.length; t++) e.push(A[t].x), e.push(A[t].y);
}
class fp extends ui {
  constructor(A = new du([new oe(0.5, 0.5), new oe(-0.5, 0.5), new oe(-0.5, -0.5), new oe(0.5, -0.5)]), t = {}) {
    super(), this.type = "ExtrudeGeometry", this.parameters = { shapes: A, options: t }, A = Array.isArray(A) ? A : [A];
    const i = this, n = [], s = [];
    for (let r = 0, g = A.length; r < g; r++) {
      const I = A[r];
      a(I);
    }
    this.setAttribute("position", new yt(n, 3)), this.setAttribute("uv", new yt(s, 2)), this.computeVertexNormals();
    function a(r) {
      const g = [], I = t.curveSegments !== void 0 ? t.curveSegments : 12, C = t.steps !== void 0 ? t.steps : 1, B = t.depth !== void 0 ? t.depth : 1;
      let c = t.bevelEnabled !== void 0 ? t.bevelEnabled : true, E = t.bevelThickness !== void 0 ? t.bevelThickness : 0.2, d = t.bevelSize !== void 0 ? t.bevelSize : E - 0.1, f = t.bevelOffset !== void 0 ? t.bevelOffset : 0, m = t.bevelSegments !== void 0 ? t.bevelSegments : 3;
      const p = t.extrudePath, y = t.UVGenerator !== void 0 ? t.UVGenerator : a3A;
      let S, b = false, L, x, J, R;
      if (p) {
        S = p.getSpacedPoints(C), b = true, c = false;
        const VA = p.isCatmullRomCurve3 ? p.closed : false;
        L = p.computeFrenetFrames(C, VA), x = new uA(), J = new uA(), R = new uA();
      }
      c || (m = 0, E = 0, d = 0, f = 0);
      const Y = r.extractPoints(I);
      let O = Y.shape;
      const P = Y.holes;
      if (!ml.isClockWise(O)) {
        O = O.reverse();
        for (let VA = 0, DA = P.length; VA < DA; VA++) {
          const FA = P[VA];
          ml.isClockWise(FA) && (P[VA] = FA.reverse());
        }
      }
      function q(VA) {
        const FA = 10000000000000001e-36;
        let ne = VA[0];
        for (let se = 1; se <= VA.length; se++) {
          const pe = se % VA.length, de = VA[pe], Me = de.x - ne.x, Te = de.y - ne.y, yA = Me * Me + Te * Te, gA = Math.max(Math.abs(de.x), Math.abs(de.y), Math.abs(ne.x), Math.abs(ne.y)), YA = FA * gA * gA;
          if (yA <= YA) {
            VA.splice(pe, 1), se--;
            continue;
          }
          ne = de;
        }
      }
      q(O), P.forEach(q);
      const H = P.length, W = O;
      for (let VA = 0; VA < H; VA++) {
        const DA = P[VA];
        O = O.concat(DA);
      }
      function _(VA, DA, FA) {
        return DA || lt("ExtrudeGeometry: vec does not exist"), VA.clone().addScaledVector(DA, FA);
      }
      const nA = O.length;
      function rA(VA, DA, FA) {
        let ne, se, pe;
        const de = VA.x - DA.x, Me = VA.y - DA.y, Te = FA.x - VA.x, yA = FA.y - VA.y, gA = de * de + Me * Me, YA = de * yA - Me * Te;
        if (Math.abs(YA) > Number.EPSILON) {
          const eA = Math.sqrt(gA), k = Math.sqrt(Te * Te + yA * yA), v = DA.x - Me / eA, F = DA.y + de / eA, G = FA.x - yA / k, Z = FA.y + Te / k, iA = ((G - v) * yA - (Z - F) * Te) / (de * yA - Me * Te);
          ne = v + de * iA - VA.x, se = F + Me * iA - VA.y;
          const tA = ne * ne + se * se;
          if (tA <= 2) return new oe(ne, se);
          pe = Math.sqrt(tA / 2);
        } else {
          let eA = false;
          de > Number.EPSILON ? Te > Number.EPSILON && (eA = true) : de < -Number.EPSILON ? Te < -Number.EPSILON && (eA = true) : Math.sign(Me) === Math.sign(yA) && (eA = true), eA ? (ne = -Me, se = de, pe = Math.sqrt(gA)) : (ne = de, se = Me, pe = Math.sqrt(gA / 2));
        }
        return new oe(ne / pe, se / pe);
      }
      const CA = [];
      for (let VA = 0, DA = W.length, FA = DA - 1, ne = VA + 1; VA < DA; VA++, FA++, ne++) FA === DA && (FA = 0), ne === DA && (ne = 0), CA[VA] = rA(W[VA], W[FA], W[ne]);
      const BA = [];
      let hA, mA = CA.concat();
      for (let VA = 0, DA = H; VA < DA; VA++) {
        const FA = P[VA];
        hA = [];
        for (let ne = 0, se = FA.length, pe = se - 1, de = ne + 1; ne < se; ne++, pe++, de++) pe === se && (pe = 0), de === se && (de = 0), hA[ne] = rA(FA[ne], FA[pe], FA[de]);
        BA.push(hA), mA = mA.concat(hA);
      }
      let IA;
      if (m === 0) IA = ml.triangulateShape(W, P);
      else {
        const VA = [], DA = [];
        for (let FA = 0; FA < m; FA++) {
          const ne = FA / m, se = E * Math.cos(ne * Math.PI / 2), pe = d * Math.sin(ne * Math.PI / 2) + f;
          for (let de = 0, Me = W.length; de < Me; de++) {
            const Te = _(W[de], CA[de], pe);
            xA(Te.x, Te.y, -se), ne === 0 && VA.push(Te);
          }
          for (let de = 0, Me = H; de < Me; de++) {
            const Te = P[de];
            hA = BA[de];
            const yA = [];
            for (let gA = 0, YA = Te.length; gA < YA; gA++) {
              const eA = _(Te[gA], hA[gA], pe);
              xA(eA.x, eA.y, -se), ne === 0 && yA.push(eA);
            }
            ne === 0 && DA.push(yA);
          }
        }
        IA = ml.triangulateShape(VA, DA);
      }
      const V = IA.length, EA = d + f;
      for (let VA = 0; VA < nA; VA++) {
        const DA = c ? _(O[VA], mA[VA], EA) : O[VA];
        b ? (J.copy(L.normals[0]).multiplyScalar(DA.x), x.copy(L.binormals[0]).multiplyScalar(DA.y), R.copy(S[0]).add(J).add(x), xA(R.x, R.y, R.z)) : xA(DA.x, DA.y, 0);
      }
      for (let VA = 1; VA <= C; VA++) for (let DA = 0; DA < nA; DA++) {
        const FA = c ? _(O[DA], mA[DA], EA) : O[DA];
        b ? (J.copy(L.normals[VA]).multiplyScalar(FA.x), x.copy(L.binormals[VA]).multiplyScalar(FA.y), R.copy(S[VA]).add(J).add(x), xA(R.x, R.y, R.z)) : xA(FA.x, FA.y, B / C * VA);
      }
      for (let VA = m - 1; VA >= 0; VA--) {
        const DA = VA / m, FA = E * Math.cos(DA * Math.PI / 2), ne = d * Math.sin(DA * Math.PI / 2) + f;
        for (let se = 0, pe = W.length; se < pe; se++) {
          const de = _(W[se], CA[se], ne);
          xA(de.x, de.y, B + FA);
        }
        for (let se = 0, pe = P.length; se < pe; se++) {
          const de = P[se];
          hA = BA[se];
          for (let Me = 0, Te = de.length; Me < Te; Me++) {
            const yA = _(de[Me], hA[Me], ne);
            b ? xA(yA.x, yA.y + S[C - 1].y, S[C - 1].x + FA) : xA(yA.x, yA.y, B + FA);
          }
        }
      }
      cA(), aA();
      function cA() {
        const VA = n.length / 3;
        if (c) {
          let DA = 0, FA = nA * DA;
          for (let ne = 0; ne < V; ne++) {
            const se = IA[ne];
            te(se[2] + FA, se[1] + FA, se[0] + FA);
          }
          DA = C + m * 2, FA = nA * DA;
          for (let ne = 0; ne < V; ne++) {
            const se = IA[ne];
            te(se[0] + FA, se[1] + FA, se[2] + FA);
          }
        } else {
          for (let DA = 0; DA < V; DA++) {
            const FA = IA[DA];
            te(FA[2], FA[1], FA[0]);
          }
          for (let DA = 0; DA < V; DA++) {
            const FA = IA[DA];
            te(FA[0] + nA * C, FA[1] + nA * C, FA[2] + nA * C);
          }
        }
        i.addGroup(VA, n.length / 3 - VA, 0);
      }
      function aA() {
        const VA = n.length / 3;
        let DA = 0;
        dA(W, DA), DA += W.length;
        for (let FA = 0, ne = P.length; FA < ne; FA++) {
          const se = P[FA];
          dA(se, DA), DA += se.length;
        }
        i.addGroup(VA, n.length / 3 - VA, 1);
      }
      function dA(VA, DA) {
        let FA = VA.length;
        for (; --FA >= 0; ) {
          const ne = FA;
          let se = FA - 1;
          se < 0 && (se = VA.length - 1);
          for (let pe = 0, de = C + m * 2; pe < de; pe++) {
            const Me = nA * pe, Te = nA * (pe + 1), yA = DA + ne + Me, gA = DA + se + Me, YA = DA + se + Te, eA = DA + ne + Te;
            vA(yA, gA, YA, eA);
          }
        }
      }
      function xA(VA, DA, FA) {
        g.push(VA), g.push(DA), g.push(FA);
      }
      function te(VA, DA, FA) {
        Ae(VA), Ae(DA), Ae(FA);
        const ne = n.length / 3, se = y.generateTopUV(i, n, ne - 3, ne - 2, ne - 1);
        Fe(se[0]), Fe(se[1]), Fe(se[2]);
      }
      function vA(VA, DA, FA, ne) {
        Ae(VA), Ae(DA), Ae(ne), Ae(DA), Ae(FA), Ae(ne);
        const se = n.length / 3, pe = y.generateSideWallUV(i, n, se - 6, se - 3, se - 2, se - 1);
        Fe(pe[0]), Fe(pe[1]), Fe(pe[3]), Fe(pe[1]), Fe(pe[2]), Fe(pe[3]);
      }
      function Ae(VA) {
        n.push(g[VA * 3 + 0]), n.push(g[VA * 3 + 1]), n.push(g[VA * 3 + 2]);
      }
      function Fe(VA) {
        s.push(VA.x), s.push(VA.y);
      }
    }
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  toJSON() {
    const A = super.toJSON(), t = this.parameters.shapes, i = this.parameters.options;
    return o3A(t, i, A);
  }
  static fromJSON(A, t) {
    const i = [];
    for (let s = 0, a = A.shapes.length; s < a; s++) {
      const r = t[A.shapes[s]];
      i.push(r);
    }
    const n = A.options.extrudePath;
    return n !== void 0 && (A.options.extrudePath = new Zb[n.type]().fromJSON(n)), new fp(i, A.options);
  }
}
const a3A = { generateTopUV: function(e, A, t, i, n) {
  const s = A[t * 3], a = A[t * 3 + 1], r = A[i * 3], g = A[i * 3 + 1], I = A[n * 3], C = A[n * 3 + 1];
  return [new oe(s, a), new oe(r, g), new oe(I, C)];
}, generateSideWallUV: function(e, A, t, i, n, s) {
  const a = A[t * 3], r = A[t * 3 + 1], g = A[t * 3 + 2], I = A[i * 3], C = A[i * 3 + 1], B = A[i * 3 + 2], c = A[n * 3], E = A[n * 3 + 1], d = A[n * 3 + 2], f = A[s * 3], m = A[s * 3 + 1], p = A[s * 3 + 2];
  return Math.abs(r - C) < Math.abs(a - I) ? [new oe(a, 1 - g), new oe(I, 1 - B), new oe(c, 1 - d), new oe(f, 1 - p)] : [new oe(r, 1 - g), new oe(C, 1 - B), new oe(E, 1 - d), new oe(m, 1 - p)];
} };
function o3A(e, A, t) {
  if (t.shapes = [], Array.isArray(e)) for (let i = 0, n = e.length; i < n; i++) {
    const s = e[i];
    t.shapes.push(s.uuid);
  }
  else t.shapes.push(e.uuid);
  return t.options = Object.assign({}, A), A.extrudePath !== void 0 && (t.options.extrudePath = A.extrudePath.toJSON()), t;
}
class $T extends ui {
  constructor(A = [new oe(0, -0.5), new oe(0.5, 0), new oe(0, 0.5)], t = 12, i = 0, n = Math.PI * 2) {
    super(), this.type = "LatheGeometry", this.parameters = { points: A, segments: t, phiStart: i, phiLength: n }, t = Math.floor(t), n = vt(n, 0, Math.PI * 2);
    const s = [], a = [], r = [], g = [], I = [], C = 1 / t, B = new uA(), c = new oe(), E = new uA(), d = new uA(), f = new uA();
    let m = 0, p = 0;
    for (let y = 0; y <= A.length - 1; y++) switch (y) {
      case 0:
        m = A[y + 1].x - A[y].x, p = A[y + 1].y - A[y].y, E.x = p * 1, E.y = -m, E.z = p * 0, f.copy(E), E.normalize(), g.push(E.x, E.y, E.z);
        break;
      case A.length - 1:
        g.push(f.x, f.y, f.z);
        break;
      default:
        m = A[y + 1].x - A[y].x, p = A[y + 1].y - A[y].y, E.x = p * 1, E.y = -m, E.z = p * 0, d.copy(E), E.x += f.x, E.y += f.y, E.z += f.z, E.normalize(), g.push(E.x, E.y, E.z), f.copy(d);
    }
    for (let y = 0; y <= t; y++) {
      const S = i + y * C * n, b = Math.sin(S), L = Math.cos(S);
      for (let x = 0; x <= A.length - 1; x++) {
        B.x = A[x].x * b, B.y = A[x].y, B.z = A[x].x * L, a.push(B.x, B.y, B.z), c.x = y / t, c.y = x / (A.length - 1), r.push(c.x, c.y);
        const J = g[3 * x + 0] * b, R = g[3 * x + 1], Y = g[3 * x + 0] * L;
        I.push(J, R, Y);
      }
    }
    for (let y = 0; y < t; y++) for (let S = 0; S < A.length - 1; S++) {
      const b = S + y * A.length, L = b, x = b + A.length, J = b + A.length + 1, R = b + 1;
      s.push(L, x, R), s.push(J, R, x);
    }
    this.setIndex(s), this.setAttribute("position", new yt(a, 3)), this.setAttribute("uv", new yt(r, 2)), this.setAttribute("normal", new yt(I, 3));
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new $T(A.points, A.segments, A.phiStart, A.phiLength);
  }
}
class A5 extends PT {
  constructor(A = 1, t = 0) {
    const i = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1], n = [0, 2, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 3, 1, 3, 4, 1, 4, 2];
    super(i, n, A, t), this.type = "OctahedronGeometry", this.parameters = { radius: A, detail: t };
  }
  static fromJSON(A) {
    return new A5(A.radius, A.detail);
  }
}
class Mi extends ui {
  constructor(A = 1, t = 1, i = 1, n = 1) {
    super(), this.type = "PlaneGeometry", this.parameters = { width: A, height: t, widthSegments: i, heightSegments: n };
    const s = A / 2, a = t / 2, r = Math.floor(i), g = Math.floor(n), I = r + 1, C = g + 1, B = A / r, c = t / g, E = [], d = [], f = [], m = [];
    for (let p = 0; p < C; p++) {
      const y = p * c - a;
      for (let S = 0; S < I; S++) {
        const b = S * B - s;
        d.push(b, -y, 0), f.push(0, 0, 1), m.push(S / r), m.push(1 - p / g);
      }
    }
    for (let p = 0; p < g; p++) for (let y = 0; y < r; y++) {
      const S = y + I * p, b = y + I * (p + 1), L = y + 1 + I * (p + 1), x = y + 1 + I * p;
      E.push(S, b, x), E.push(b, L, x);
    }
    this.setIndex(E), this.setAttribute("position", new yt(d, 3)), this.setAttribute("normal", new yt(f, 3)), this.setAttribute("uv", new yt(m, 2));
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new Mi(A.width, A.height, A.widthSegments, A.heightSegments);
  }
}
class e5 extends ui {
  constructor(A = 0.5, t = 1, i = 32, n = 1, s = 0, a = Math.PI * 2) {
    super(), this.type = "RingGeometry", this.parameters = { innerRadius: A, outerRadius: t, thetaSegments: i, phiSegments: n, thetaStart: s, thetaLength: a }, i = Math.max(3, i), n = Math.max(1, n);
    const r = [], g = [], I = [], C = [];
    let B = A;
    const c = (t - A) / n, E = new uA(), d = new oe();
    for (let f = 0; f <= n; f++) {
      for (let m = 0; m <= i; m++) {
        const p = s + m / i * a;
        E.x = B * Math.cos(p), E.y = B * Math.sin(p), g.push(E.x, E.y, E.z), I.push(0, 0, 1), d.x = (E.x / t + 1) / 2, d.y = (E.y / t + 1) / 2, C.push(d.x, d.y);
      }
      B += c;
    }
    for (let f = 0; f < n; f++) {
      const m = f * (i + 1);
      for (let p = 0; p < i; p++) {
        const y = p + m, S = y, b = y + i + 1, L = y + i + 2, x = y + 1;
        r.push(S, b, x), r.push(b, L, x);
      }
    }
    this.setIndex(r), this.setAttribute("position", new yt(g, 3)), this.setAttribute("normal", new yt(I, 3)), this.setAttribute("uv", new yt(C, 2));
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new e5(A.innerRadius, A.outerRadius, A.thetaSegments, A.phiSegments, A.thetaStart, A.thetaLength);
  }
}
class SM extends ui {
  constructor(A = new du([new oe(0, 0.5), new oe(-0.5, -0.5), new oe(0.5, -0.5)]), t = 12) {
    super(), this.type = "ShapeGeometry", this.parameters = { shapes: A, curveSegments: t };
    const i = [], n = [], s = [], a = [];
    let r = 0, g = 0;
    if (Array.isArray(A) === false) I(A);
    else for (let C = 0; C < A.length; C++) I(A[C]), this.addGroup(r, g, C), r += g, g = 0;
    this.setIndex(i), this.setAttribute("position", new yt(n, 3)), this.setAttribute("normal", new yt(s, 3)), this.setAttribute("uv", new yt(a, 2));
    function I(C) {
      const B = n.length / 3, c = C.extractPoints(t);
      let E = c.shape;
      const d = c.holes;
      ml.isClockWise(E) === false && (E = E.reverse());
      for (let m = 0, p = d.length; m < p; m++) {
        const y = d[m];
        ml.isClockWise(y) === true && (d[m] = y.reverse());
      }
      const f = ml.triangulateShape(E, d);
      for (let m = 0, p = d.length; m < p; m++) {
        const y = d[m];
        E = E.concat(y);
      }
      for (let m = 0, p = E.length; m < p; m++) {
        const y = E[m];
        n.push(y.x, y.y, 0), s.push(0, 0, 1), a.push(y.x, y.y);
      }
      for (let m = 0, p = f.length; m < p; m++) {
        const y = f[m], S = y[0] + B, b = y[1] + B, L = y[2] + B;
        i.push(S, b, L), g += 3;
      }
    }
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  toJSON() {
    const A = super.toJSON(), t = this.parameters.shapes;
    return r3A(t, A);
  }
  static fromJSON(A, t) {
    const i = [];
    for (let n = 0, s = A.shapes.length; n < s; n++) {
      const a = t[A.shapes[n]];
      i.push(a);
    }
    return new SM(i, A.curveSegments);
  }
}
function r3A(e, A) {
  if (A.shapes = [], Array.isArray(e)) for (let t = 0, i = e.length; t < i; t++) {
    const n = e[t];
    A.shapes.push(n.uuid);
  }
  else A.shapes.push(e.uuid);
  return A;
}
class pl extends ui {
  constructor(A = 1, t = 32, i = 16, n = 0, s = Math.PI * 2, a = 0, r = Math.PI) {
    super(), this.type = "SphereGeometry", this.parameters = { radius: A, widthSegments: t, heightSegments: i, phiStart: n, phiLength: s, thetaStart: a, thetaLength: r }, t = Math.max(3, Math.floor(t)), i = Math.max(2, Math.floor(i));
    const g = Math.min(a + r, Math.PI);
    let I = 0;
    const C = [], B = new uA(), c = new uA(), E = [], d = [], f = [], m = [];
    for (let p = 0; p <= i; p++) {
      const y = [], S = p / i, b = a + S * r, L = A * Math.cos(b), x = Math.sqrt(A * A - L * L);
      let J = 0;
      p === 0 && a === 0 ? J = 0.5 / t : p === i && g === Math.PI && (J = -0.5 / t);
      for (let R = 0; R <= t; R++) {
        const Y = R / t, O = n + Y * s;
        B.x = -x * Math.cos(O), B.y = L, B.z = x * Math.sin(O), d.push(B.x, B.y, B.z), c.copy(B).normalize(), f.push(c.x, c.y, c.z), m.push(Y + J, 1 - S), y.push(I++);
      }
      C.push(y);
    }
    for (let p = 0; p < i; p++) for (let y = 0; y < t; y++) {
      const S = C[p][y + 1], b = C[p][y], L = C[p + 1][y], x = C[p + 1][y + 1];
      (p !== 0 || a > 0) && E.push(S, b, x), (p !== i - 1 || g < Math.PI) && E.push(b, L, x);
    }
    this.setIndex(E), this.setAttribute("position", new yt(d, 3)), this.setAttribute("normal", new yt(f, 3)), this.setAttribute("uv", new yt(m, 2));
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new pl(A.radius, A.widthSegments, A.heightSegments, A.phiStart, A.phiLength, A.thetaStart, A.thetaLength);
  }
}
class Ec extends ui {
  constructor(A = 1, t = 0.4, i = 12, n = 48, s = Math.PI * 2, a = 0, r = Math.PI * 2) {
    super(), this.type = "TorusGeometry", this.parameters = { radius: A, tube: t, radialSegments: i, tubularSegments: n, arc: s, thetaStart: a, thetaLength: r }, i = Math.floor(i), n = Math.floor(n);
    const g = [], I = [], C = [], B = [], c = new uA(), E = new uA(), d = new uA();
    for (let f = 0; f <= i; f++) {
      const m = a + f / i * r;
      for (let p = 0; p <= n; p++) {
        const y = p / n * s;
        E.x = (A + t * Math.cos(m)) * Math.cos(y), E.y = (A + t * Math.cos(m)) * Math.sin(y), E.z = t * Math.sin(m), I.push(E.x, E.y, E.z), c.x = A * Math.cos(y), c.y = A * Math.sin(y), d.subVectors(E, c).normalize(), C.push(d.x, d.y, d.z), B.push(p / n), B.push(f / i);
      }
    }
    for (let f = 1; f <= i; f++) for (let m = 1; m <= n; m++) {
      const p = (n + 1) * f + m - 1, y = (n + 1) * (f - 1) + m - 1, S = (n + 1) * (f - 1) + m, b = (n + 1) * f + m;
      g.push(p, y, b), g.push(y, S, b);
    }
    this.setIndex(g), this.setAttribute("position", new yt(I, 3)), this.setAttribute("normal", new yt(C, 3)), this.setAttribute("uv", new yt(B, 2));
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  static fromJSON(A) {
    return new Ec(A.radius, A.tube, A.radialSegments, A.tubularSegments, A.arc, A.thetaStart, A.thetaLength);
  }
}
class mp extends ui {
  constructor(A = new DrA(new uA(-1, -1, 0), new uA(-1, 1, 0), new uA(1, 1, 0)), t = 64, i = 1, n = 8, s = false) {
    super(), this.type = "TubeGeometry", this.parameters = { path: A, tubularSegments: t, radius: i, radialSegments: n, closed: s };
    const a = A.computeFrenetFrames(t, s);
    this.tangents = a.tangents, this.normals = a.normals, this.binormals = a.binormals;
    const r = new uA(), g = new uA(), I = new oe();
    let C = new uA();
    const B = [], c = [], E = [], d = [];
    f(), this.setIndex(d), this.setAttribute("position", new yt(B, 3)), this.setAttribute("normal", new yt(c, 3)), this.setAttribute("uv", new yt(E, 2));
    function f() {
      for (let S = 0; S < t; S++) m(S);
      m(s === false ? t : 0), y(), p();
    }
    function m(S) {
      C = A.getPointAt(S / t, C);
      const b = a.normals[S], L = a.binormals[S];
      for (let x = 0; x <= n; x++) {
        const J = x / n * Math.PI * 2, R = Math.sin(J), Y = -Math.cos(J);
        g.x = Y * b.x + R * L.x, g.y = Y * b.y + R * L.y, g.z = Y * b.z + R * L.z, g.normalize(), c.push(g.x, g.y, g.z), r.x = C.x + i * g.x, r.y = C.y + i * g.y, r.z = C.z + i * g.z, B.push(r.x, r.y, r.z);
      }
    }
    function p() {
      for (let S = 1; S <= t; S++) for (let b = 1; b <= n; b++) {
        const L = (n + 1) * (S - 1) + (b - 1), x = (n + 1) * S + (b - 1), J = (n + 1) * S + b, R = (n + 1) * (S - 1) + b;
        d.push(L, x, R), d.push(x, J, R);
      }
    }
    function y() {
      for (let S = 0; S <= t; S++) for (let b = 0; b <= n; b++) I.x = S / t, I.y = b / n, E.push(I.x, I.y);
    }
  }
  copy(A) {
    return super.copy(A), this.parameters = Object.assign({}, A.parameters), this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.path = this.parameters.path.toJSON(), A;
  }
  static fromJSON(A) {
    return new mp(new Zb[A.path.type]().fromJSON(A.path), A.tubularSegments, A.radius, A.radialSegments, A.closed);
  }
}
function BQ(e) {
  const A = {};
  for (const t in e) {
    A[t] = {};
    for (const i in e[t]) {
      const n = e[t][i];
      if (bP(n)) n.isRenderTargetTexture ? (et("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."), A[t][i] = null) : A[t][i] = n.clone();
      else if (Array.isArray(n)) if (bP(n[0])) {
        const s = [];
        for (let a = 0, r = n.length; a < r; a++) s[a] = n[a].clone();
        A[t][i] = s;
      } else A[t][i] = n.slice();
      else A[t][i] = n;
    }
  }
  return A;
}
function Ks(e) {
  const A = {};
  for (let t = 0; t < e.length; t++) {
    const i = BQ(e[t]);
    for (const n in i) A[n] = i[n];
  }
  return A;
}
function bP(e) {
  return e && (e.isColor || e.isMatrix3 || e.isMatrix4 || e.isVector2 || e.isVector3 || e.isVector4 || e.isTexture || e.isQuaternion);
}
function g3A(e) {
  const A = [];
  for (let t = 0; t < e.length; t++) A.push(e[t].clone());
  return A;
}
function krA(e) {
  const A = e.getRenderTarget();
  return A === null ? e.outputColorSpace : A.isXRRenderTarget === true ? A.texture.colorSpace : Ht.workingColorSpace;
}
const Sm = { clone: BQ, merge: Ks };
var l3A = `void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`, I3A = `void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`;
class Ls extends jo {
  constructor(A) {
    super(), this.isShaderMaterial = true, this.type = "ShaderMaterial", this.defines = {}, this.uniforms = {}, this.uniformsGroups = [], this.vertexShader = l3A, this.fragmentShader = I3A, this.linewidth = 1, this.wireframe = false, this.wireframeLinewidth = 1, this.fog = false, this.lights = false, this.clipping = false, this.forceSinglePass = true, this.extensions = { clipCullDistance: false, multiDraw: false }, this.defaultAttributeValues = { color: [1, 1, 1], uv: [0, 0], uv1: [0, 0] }, this.index0AttributeName = void 0, this.uniformsNeedUpdate = false, this.glslVersion = null, A !== void 0 && this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.fragmentShader = A.fragmentShader, this.vertexShader = A.vertexShader, this.uniforms = BQ(A.uniforms), this.uniformsGroups = g3A(A.uniformsGroups), this.defines = Object.assign({}, A.defines), this.wireframe = A.wireframe, this.wireframeLinewidth = A.wireframeLinewidth, this.fog = A.fog, this.lights = A.lights, this.clipping = A.clipping, this.extensions = Object.assign({}, A.extensions), this.glslVersion = A.glslVersion, this.defaultAttributeValues = Object.assign({}, A.defaultAttributeValues), this.index0AttributeName = A.index0AttributeName, this.uniformsNeedUpdate = A.uniformsNeedUpdate, this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    t.glslVersion = this.glslVersion, t.uniforms = {};
    for (const n in this.uniforms) {
      const a = this.uniforms[n].value;
      a && a.isTexture ? t.uniforms[n] = { type: "t", value: a.toJSON(A).uuid } : a && a.isColor ? t.uniforms[n] = { type: "c", value: a.getHex() } : a && a.isVector2 ? t.uniforms[n] = { type: "v2", value: a.toArray() } : a && a.isVector3 ? t.uniforms[n] = { type: "v3", value: a.toArray() } : a && a.isVector4 ? t.uniforms[n] = { type: "v4", value: a.toArray() } : a && a.isMatrix3 ? t.uniforms[n] = { type: "m3", value: a.toArray() } : a && a.isMatrix4 ? t.uniforms[n] = { type: "m4", value: a.toArray() } : t.uniforms[n] = { value: a };
    }
    Object.keys(this.defines).length > 0 && (t.defines = this.defines), t.vertexShader = this.vertexShader, t.fragmentShader = this.fragmentShader, t.lights = this.lights, t.clipping = this.clipping;
    const i = {};
    for (const n in this.extensions) this.extensions[n] === true && (i[n] = true);
    return Object.keys(i).length > 0 && (t.extensions = i), t;
  }
  fromJSON(A, t) {
    if (super.fromJSON(A, t), A.uniforms !== void 0) for (const i in A.uniforms) {
      const n = A.uniforms[i];
      switch (this.uniforms[i] = {}, n.type) {
        case "t":
          this.uniforms[i].value = t[n.value] || null;
          break;
        case "c":
          this.uniforms[i].value = new tt().setHex(n.value);
          break;
        case "v2":
          this.uniforms[i].value = new oe().fromArray(n.value);
          break;
        case "v3":
          this.uniforms[i].value = new uA().fromArray(n.value);
          break;
        case "v4":
          this.uniforms[i].value = new Si().fromArray(n.value);
          break;
        case "m3":
          this.uniforms[i].value = new wt().fromArray(n.value);
          break;
        case "m4":
          this.uniforms[i].value = new Qt().fromArray(n.value);
          break;
        default:
          this.uniforms[i].value = n.value;
      }
    }
    if (A.defines !== void 0 && (this.defines = A.defines), A.vertexShader !== void 0 && (this.vertexShader = A.vertexShader), A.fragmentShader !== void 0 && (this.fragmentShader = A.fragmentShader), A.glslVersion !== void 0 && (this.glslVersion = A.glslVersion), A.extensions !== void 0) for (const i in A.extensions) this.extensions[i] = A.extensions[i];
    return A.lights !== void 0 && (this.lights = A.lights), A.clipping !== void 0 && (this.clipping = A.clipping), this;
  }
}
class vrA extends Ls {
  constructor(A) {
    super(A), this.isRawShaderMaterial = true, this.type = "RawShaderMaterial";
  }
}
class qe extends jo {
  constructor(A) {
    super(), this.isMeshStandardMaterial = true, this.type = "MeshStandardMaterial", this.defines = { STANDARD: "" }, this.color = new tt(16777215), this.roughness = 1, this.metalness = 0, this.map = null, this.lightMap = null, this.lightMapIntensity = 1, this.aoMap = null, this.aoMapIntensity = 1, this.emissive = new tt(0), this.emissiveIntensity = 1, this.emissiveMap = null, this.bumpMap = null, this.bumpScale = 1, this.normalMap = null, this.normalMapType = Tb, this.normalScale = new oe(1, 1), this.displacementMap = null, this.displacementScale = 1, this.displacementBias = 0, this.roughnessMap = null, this.metalnessMap = null, this.alphaMap = null, this.envMap = null, this.envMapRotation = new yg(), this.envMapIntensity = 1, this.wireframe = false, this.wireframeLinewidth = 1, this.wireframeLinecap = "round", this.wireframeLinejoin = "round", this.flatShading = false, this.fog = true, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.defines = { STANDARD: "" }, this.color.copy(A.color), this.roughness = A.roughness, this.metalness = A.metalness, this.map = A.map, this.lightMap = A.lightMap, this.lightMapIntensity = A.lightMapIntensity, this.aoMap = A.aoMap, this.aoMapIntensity = A.aoMapIntensity, this.emissive.copy(A.emissive), this.emissiveMap = A.emissiveMap, this.emissiveIntensity = A.emissiveIntensity, this.bumpMap = A.bumpMap, this.bumpScale = A.bumpScale, this.normalMap = A.normalMap, this.normalMapType = A.normalMapType, this.normalScale.copy(A.normalScale), this.displacementMap = A.displacementMap, this.displacementScale = A.displacementScale, this.displacementBias = A.displacementBias, this.roughnessMap = A.roughnessMap, this.metalnessMap = A.metalnessMap, this.alphaMap = A.alphaMap, this.envMap = A.envMap, this.envMapRotation.copy(A.envMapRotation), this.envMapIntensity = A.envMapIntensity, this.wireframe = A.wireframe, this.wireframeLinewidth = A.wireframeLinewidth, this.wireframeLinecap = A.wireframeLinecap, this.wireframeLinejoin = A.wireframeLinejoin, this.flatShading = A.flatShading, this.fog = A.fog, this;
  }
}
class Lr extends qe {
  constructor(A) {
    super(), this.isMeshPhysicalMaterial = true, this.defines = { STANDARD: "", PHYSICAL: "" }, this.type = "MeshPhysicalMaterial", this.anisotropyRotation = 0, this.anisotropyMap = null, this.clearcoatMap = null, this.clearcoatRoughness = 0, this.clearcoatRoughnessMap = null, this.clearcoatNormalScale = new oe(1, 1), this.clearcoatNormalMap = null, this.ior = 1.5, Object.defineProperty(this, "reflectivity", { get: function() {
      return vt(2.5 * (this.ior - 1) / (this.ior + 1), 0, 1);
    }, set: function(t) {
      this.ior = (1 + 0.4 * t) / (1 - 0.4 * t);
    } }), this.iridescenceMap = null, this.iridescenceIOR = 1.3, this.iridescenceThicknessRange = [100, 400], this.iridescenceThicknessMap = null, this.sheenColor = new tt(0), this.sheenColorMap = null, this.sheenRoughness = 1, this.sheenRoughnessMap = null, this.transmissionMap = null, this.thickness = 0, this.thicknessMap = null, this.attenuationDistance = 1 / 0, this.attenuationColor = new tt(1, 1, 1), this.specularIntensity = 1, this.specularIntensityMap = null, this.specularColor = new tt(1, 1, 1), this.specularColorMap = null, this._anisotropy = 0, this._clearcoat = 0, this._dispersion = 0, this._iridescence = 0, this._retroreflectivity = 0, this._sheen = 0, this._transmission = 0, this.setValues(A);
  }
  get anisotropy() {
    return this._anisotropy;
  }
  set anisotropy(A) {
    this._anisotropy > 0 != A > 0 && this.version++, this._anisotropy = A;
  }
  get clearcoat() {
    return this._clearcoat;
  }
  set clearcoat(A) {
    this._clearcoat > 0 != A > 0 && this.version++, this._clearcoat = A;
  }
  get iridescence() {
    return this._iridescence;
  }
  set iridescence(A) {
    this._iridescence > 0 != A > 0 && this.version++, this._iridescence = A;
  }
  get dispersion() {
    return this._dispersion;
  }
  set dispersion(A) {
    this._dispersion > 0 != A > 0 && this.version++, this._dispersion = A;
  }
  get retroreflectivity() {
    return this._retroreflectivity;
  }
  set retroreflectivity(A) {
    this._retroreflectivity > 0 != A > 0 && this.version++, this._retroreflectivity = A;
  }
  get sheen() {
    return this._sheen;
  }
  set sheen(A) {
    this._sheen > 0 != A > 0 && this.version++, this._sheen = A;
  }
  get transmission() {
    return this._transmission;
  }
  set transmission(A) {
    this._transmission > 0 != A > 0 && this.version++, this._transmission = A;
  }
  copy(A) {
    return super.copy(A), this.defines = { STANDARD: "", PHYSICAL: "" }, this.anisotropy = A.anisotropy, this.anisotropyRotation = A.anisotropyRotation, this.anisotropyMap = A.anisotropyMap, this.clearcoat = A.clearcoat, this.clearcoatMap = A.clearcoatMap, this.clearcoatRoughness = A.clearcoatRoughness, this.clearcoatRoughnessMap = A.clearcoatRoughnessMap, this.clearcoatNormalMap = A.clearcoatNormalMap, this.clearcoatNormalScale.copy(A.clearcoatNormalScale), this.dispersion = A.dispersion, this.ior = A.ior, this.iridescence = A.iridescence, this.iridescenceMap = A.iridescenceMap, this.iridescenceIOR = A.iridescenceIOR, this.iridescenceThicknessRange = [...A.iridescenceThicknessRange], this.iridescenceThicknessMap = A.iridescenceThicknessMap, this.retroreflectivity = A.retroreflectivity, this.sheen = A.sheen, this.sheenColor.copy(A.sheenColor), this.sheenColorMap = A.sheenColorMap, this.sheenRoughness = A.sheenRoughness, this.sheenRoughnessMap = A.sheenRoughnessMap, this.transmission = A.transmission, this.transmissionMap = A.transmissionMap, this.thickness = A.thickness, this.thicknessMap = A.thicknessMap, this.attenuationDistance = A.attenuationDistance, this.attenuationColor.copy(A.attenuationColor), this.specularIntensity = A.specularIntensity, this.specularIntensityMap = A.specularIntensityMap, this.specularColor.copy(A.specularColor), this.specularColorMap = A.specularColorMap, this;
  }
}
class c3A extends jo {
  constructor(A) {
    super(), this.isMeshLambertMaterial = true, this.type = "MeshLambertMaterial", this.color = new tt(16777215), this.map = null, this.lightMap = null, this.lightMapIntensity = 1, this.aoMap = null, this.aoMapIntensity = 1, this.emissive = new tt(0), this.emissiveIntensity = 1, this.emissiveMap = null, this.bumpMap = null, this.bumpScale = 1, this.normalMap = null, this.normalMapType = Tb, this.normalScale = new oe(1, 1), this.displacementMap = null, this.displacementScale = 1, this.displacementBias = 0, this.specularMap = null, this.alphaMap = null, this.envMap = null, this.envMapRotation = new yg(), this.combine = wT, this.reflectivity = 1, this.envMapIntensity = 1, this.refractionRatio = 0.98, this.wireframe = false, this.wireframeLinewidth = 1, this.wireframeLinecap = "round", this.wireframeLinejoin = "round", this.flatShading = false, this.fog = true, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.color.copy(A.color), this.map = A.map, this.lightMap = A.lightMap, this.lightMapIntensity = A.lightMapIntensity, this.aoMap = A.aoMap, this.aoMapIntensity = A.aoMapIntensity, this.emissive.copy(A.emissive), this.emissiveMap = A.emissiveMap, this.emissiveIntensity = A.emissiveIntensity, this.bumpMap = A.bumpMap, this.bumpScale = A.bumpScale, this.normalMap = A.normalMap, this.normalMapType = A.normalMapType, this.normalScale.copy(A.normalScale), this.displacementMap = A.displacementMap, this.displacementScale = A.displacementScale, this.displacementBias = A.displacementBias, this.specularMap = A.specularMap, this.alphaMap = A.alphaMap, this.envMap = A.envMap, this.envMapRotation.copy(A.envMapRotation), this.combine = A.combine, this.reflectivity = A.reflectivity, this.envMapIntensity = A.envMapIntensity, this.refractionRatio = A.refractionRatio, this.wireframe = A.wireframe, this.wireframeLinewidth = A.wireframeLinewidth, this.wireframeLinecap = A.wireframeLinecap, this.wireframeLinejoin = A.wireframeLinejoin, this.flatShading = A.flatShading, this.fog = A.fog, this;
  }
}
class C3A extends jo {
  constructor(A) {
    super(), this.isMeshDepthMaterial = true, this.type = "MeshDepthMaterial", this.depthPacking = L4A, this.map = null, this.alphaMap = null, this.displacementMap = null, this.displacementScale = 1, this.displacementBias = 0, this.wireframe = false, this.wireframeLinewidth = 1, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.depthPacking = A.depthPacking, this.map = A.map, this.alphaMap = A.alphaMap, this.displacementMap = A.displacementMap, this.displacementScale = A.displacementScale, this.displacementBias = A.displacementBias, this.wireframe = A.wireframe, this.wireframeLinewidth = A.wireframeLinewidth, this;
  }
}
class u3A extends jo {
  constructor(A) {
    super(), this.isMeshDistanceMaterial = true, this.type = "MeshDistanceMaterial", this.map = null, this.alphaMap = null, this.displacementMap = null, this.displacementScale = 1, this.displacementBias = 0, this.setValues(A);
  }
  copy(A) {
    return super.copy(A), this.map = A.map, this.alphaMap = A.alphaMap, this.displacementMap = A.displacementMap, this.displacementScale = A.displacementScale, this.displacementBias = A.displacementBias, this;
  }
}
function WI(e, A) {
  return !e || e.constructor === A ? e : typeof A.BYTES_PER_ELEMENT == "number" ? new A(e) : Array.prototype.slice.call(e);
}
function pD(e) {
  return e !== void 0 && e.inTangents !== void 0 && e.outTangents !== void 0;
}
function B3A(e) {
  function A(n, s) {
    return e[n] - e[s];
  }
  const t = e.length, i = new Array(t);
  for (let n = 0; n !== t; ++n) i[n] = n;
  return i.sort(A), i;
}
function SP(e, A, t) {
  const i = e.length, n = new e.constructor(i);
  for (let s = 0, a = 0; a !== i; ++s) {
    const r = t[s] * A;
    for (let g = 0; g !== A; ++g) n[a++] = e[r + g];
  }
  return n;
}
function E3A(e, A, t, i) {
  let n = 1, s = e[0];
  for (; s !== void 0 && s[i] === void 0; ) s = e[n++];
  if (s === void 0) return;
  let a = s[i];
  if (a !== void 0) if (Array.isArray(a)) do
    a = s[i], a !== void 0 && (A.push(s.time), t.push(...a)), s = e[n++];
  while (s !== void 0);
  else if (a.toArray !== void 0) do
    a = s[i], a !== void 0 && (A.push(s.time), a.toArray(t, t.length)), s = e[n++];
  while (s !== void 0);
  else do
    a = s[i], a !== void 0 && (A.push(s.time), t.push(a)), s = e[n++];
  while (s !== void 0);
}
class GQ {
  constructor(A, t, i, n) {
    this.parameterPositions = A, this._cachedIndex = 0, this.resultBuffer = n !== void 0 ? n : new t.constructor(i), this.sampleValues = t, this.valueSize = i, this.settings = null, this.DefaultSettings_ = {};
  }
  evaluate(A) {
    const t = this.parameterPositions;
    let i = this._cachedIndex, n = t[i], s = t[i - 1];
    A: {
      e: {
        let a;
        t: {
          i: if (!(A < n)) {
            for (let r = i + 2; ; ) {
              if (n === void 0) {
                if (A < s) break i;
                return i = t.length, this._cachedIndex = i, this.copySampleValue_(i - 1);
              }
              if (i === r) break;
              if (s = n, n = t[++i], A < n) break e;
            }
            a = t.length;
            break t;
          }
          if (!(A >= s)) {
            const r = t[1];
            A < r && (i = 2, s = r);
            for (let g = i - 2; ; ) {
              if (s === void 0) return this._cachedIndex = 0, this.copySampleValue_(0);
              if (i === g) break;
              if (n = s, s = t[--i - 1], A >= s) break e;
            }
            a = i, i = 0;
            break t;
          }
          break A;
        }
        for (; i < a; ) {
          const r = i + a >>> 1;
          A < t[r] ? a = r : i = r + 1;
        }
        if (n = t[i], s = t[i - 1], s === void 0) return this._cachedIndex = 0, this.copySampleValue_(0);
        if (n === void 0) return i = t.length, this._cachedIndex = i, this.copySampleValue_(i - 1);
      }
      this._cachedIndex = i, this.intervalChanged_(i, s, n);
    }
    return this.interpolate_(i, s, A, n);
  }
  getSettings_() {
    return this.settings || this.DefaultSettings_;
  }
  copySampleValue_(A) {
    const t = this.resultBuffer, i = this.sampleValues, n = this.valueSize, s = A * n;
    for (let a = 0; a !== n; ++a) t[a] = i[s + a];
    return t;
  }
  interpolate_() {
    throw new Error("THREE.Interpolant: Call to abstract method.");
  }
  intervalChanged_() {
  }
}
class Q3A extends GQ {
  constructor(A, t, i, n) {
    super(A, t, i, n), this._weightPrev = -0, this._offsetPrev = -0, this._weightNext = -0, this._offsetNext = -0, this.DefaultSettings_ = { endingStart: jV, endingEnd: jV };
  }
  intervalChanged_(A, t, i) {
    const n = this.parameterPositions;
    let s = A - 2, a = A + 1, r = n[s], g = n[a];
    if (r === void 0) switch (this.getSettings_().endingStart) {
      case JV:
        s = A, r = 2 * t - i;
        break;
      case YV:
        s = n.length - 2, r = t + n[s] - n[s + 1];
        break;
      default:
        s = A, r = i;
    }
    if (g === void 0) switch (this.getSettings_().endingEnd) {
      case JV:
        a = A, g = 2 * i - t;
        break;
      case YV:
        a = 1, g = i + n[1] - n[0];
        break;
      default:
        a = A - 1, g = t;
    }
    const I = (i - t) * 0.5, C = this.valueSize;
    this._weightPrev = I / (t - r), this._weightNext = I / (g - i), this._offsetPrev = s * C, this._offsetNext = a * C;
  }
  interpolate_(A, t, i, n) {
    const s = this.resultBuffer, a = this.sampleValues, r = this.valueSize, g = A * r, I = g - r, C = this._offsetPrev, B = this._offsetNext, c = this._weightPrev, E = this._weightNext, d = (i - t) / (n - t), f = d * d, m = f * d, p = -c * m + 2 * c * f - c * d, y = (1 + c) * m + (-1.5 - 2 * c) * f + (-0.5 + c) * d + 1, S = (-1 - E) * m + (1.5 + E) * f + 0.5 * d, b = E * m - E * f;
    for (let L = 0; L !== r; ++L) s[L] = p * a[C + L] + y * a[I + L] + S * a[g + L] + b * a[B + L];
    return s;
  }
}
class d3A extends GQ {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
  interpolate_(A, t, i, n) {
    const s = this.resultBuffer, a = this.sampleValues, r = this.valueSize, g = A * r, I = g - r, C = (i - t) / (n - t), B = 1 - C;
    for (let c = 0; c !== r; ++c) s[c] = a[I + c] * B + a[g + c] * C;
    return s;
  }
}
class h3A extends GQ {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
  interpolate_(A) {
    return this.copySampleValue_(A - 1);
  }
}
class f3A extends GQ {
  interpolate_(A, t, i, n) {
    const s = this.resultBuffer, a = this.sampleValues, r = this.valueSize, g = A * r, I = g - r, C = this.inTangents, B = this.outTangents;
    if (!C || !B) {
      const d = (i - t) / (n - t), f = 1 - d;
      for (let m = 0; m !== r; ++m) s[m] = a[I + m] * f + a[g + m] * d;
      return s;
    }
    const c = r * 2, E = A - 1;
    for (let d = 0; d !== r; ++d) {
      const f = a[I + d], m = a[g + d], p = E * c + d * 2, y = B[p], S = B[p + 1], b = A * c + d * 2, L = C[b], x = C[b + 1], J = p3A(i, t, y, L, n);
      s[d] = RrA(J, f, S, x, m);
    }
    return s;
  }
}
function RrA(e, A, t, i, n) {
  const s = 1 - e;
  return s * s * s * A + 3 * s * s * e * t + 3 * s * e * e * i + e * e * e * n;
}
function m3A(e, A, t, i, n) {
  const s = 1 - e;
  return 3 * s * s * (t - A) + 6 * s * e * (i - t) + 3 * e * e * (n - i);
}
function p3A(e, A, t, i, n) {
  let s = (e - A) / (n - A);
  for (let a = 0; a < 8; a++) {
    const r = RrA(s, A, t, i, n) - e;
    if (Math.abs(r) < 1e-10) break;
    const g = m3A(s, A, t, i, n);
    if (Math.abs(g) < 1e-10) break;
    s = Math.max(0, Math.min(1, s - r / g));
  }
  return s;
}
class Nr {
  constructor(A, t, i, n) {
    if (A === void 0) throw new Error("THREE.KeyframeTrack: track name is undefined");
    if (t === void 0 || t.length === 0) throw new Error("THREE.KeyframeTrack: no keyframes in track named " + A);
    this.name = A, this.times = WI(t, this.TimeBufferType), this.values = WI(i, this.ValueBufferType), this.setInterpolation(n || this.DefaultInterpolation);
  }
  static toJSON(A) {
    const t = A.constructor;
    let i;
    if (t.toJSON !== this.toJSON) i = t.toJSON(A);
    else {
      i = { name: A.name, times: WI(A.times, Array), values: WI(A.values, Array) };
      const n = A.getInterpolation();
      n !== A.DefaultInterpolation && (i.interpolation = n), pD(A.settings) && (i.settings = { inTangents: WI(A.settings.inTangents, Array), outTangents: WI(A.settings.outTangents, Array) });
    }
    return i.type = A.ValueTypeName, i;
  }
  InterpolantFactoryMethodDiscrete(A) {
    return new h3A(this.times, this.values, this.getValueSize(), A);
  }
  InterpolantFactoryMethodLinear(A) {
    return new d3A(this.times, this.values, this.getValueSize(), A);
  }
  InterpolantFactoryMethodSmooth(A) {
    return new Q3A(this.times, this.values, this.getValueSize(), A);
  }
  InterpolantFactoryMethodBezier(A) {
    const t = new f3A(this.times, this.values, this.getValueSize(), A);
    return this.settings && (t.inTangents = this.settings.inTangents, t.outTangents = this.settings.outTangents), t;
  }
  setInterpolation(A) {
    let t;
    switch (A) {
      case Qm:
        t = this.InterpolantFactoryMethodDiscrete;
        break;
      case dm:
        t = this.InterpolantFactoryMethodLinear;
        break;
      case QR:
        t = this.InterpolantFactoryMethodSmooth;
        break;
      case UV:
        t = this.InterpolantFactoryMethodBezier;
        break;
    }
    if (t === void 0) {
      const i = "unsupported interpolation for " + this.ValueTypeName + " keyframe track named " + this.name;
      if (this.createInterpolant === void 0) if (A !== this.DefaultInterpolation) this.setInterpolation(this.DefaultInterpolation);
      else throw new Error(i);
      return et("KeyframeTrack:", i), this;
    }
    return this.createInterpolant = t, this;
  }
  getInterpolation() {
    switch (this.createInterpolant) {
      case this.InterpolantFactoryMethodDiscrete:
        return Qm;
      case this.InterpolantFactoryMethodLinear:
        return dm;
      case this.InterpolantFactoryMethodSmooth:
        return QR;
      case this.InterpolantFactoryMethodBezier:
        return UV;
    }
  }
  getValueSize() {
    return this.values.length / this.times.length;
  }
  shift(A) {
    if (A !== 0) {
      const t = this.times;
      for (let i = 0, n = t.length; i !== n; ++i) t[i] += A;
    }
    return this;
  }
  scale(A) {
    if (A !== 1) {
      const t = this.times;
      for (let i = 0, n = t.length; i !== n; ++i) t[i] *= A;
      pD(this.settings) && (MP(this.settings.inTangents, A), MP(this.settings.outTangents, A));
    }
    return this;
  }
  trim(A, t) {
    const i = this.times, n = i.length;
    let s = 0, a = n - 1;
    for (; s !== n && i[s] < A; ) ++s;
    for (; a !== -1 && i[a] > t; ) --a;
    if (++a, s !== 0 || a !== n) {
      s >= a && (a = Math.max(a, 1), s = a - 1);
      const r = this.getValueSize();
      this.times = i.slice(s, a), this.values = this.values.slice(s * r, a * r);
    }
    return this;
  }
  validate() {
    let A = true;
    const t = this.getValueSize();
    t - Math.floor(t) !== 0 && (lt("KeyframeTrack: Invalid value size in track.", this), A = false);
    const i = this.times, n = this.values, s = i.length;
    s === 0 && (lt("KeyframeTrack: Track is empty.", this), A = false);
    let a = null;
    for (let r = 0; r !== s; r++) {
      const g = i[r];
      if (typeof g == "number" && isNaN(g)) {
        lt("KeyframeTrack: Time is not a valid number.", this, r, g), A = false;
        break;
      }
      if (a !== null && a > g) {
        lt("KeyframeTrack: Out of order keys.", this, r, g, a), A = false;
        break;
      }
      a = g;
    }
    if (n !== void 0 && J4A(n)) for (let r = 0, g = n.length; r !== g; ++r) {
      const I = n[r];
      if (isNaN(I)) {
        lt("KeyframeTrack: Value is not a valid number.", this, r, I), A = false;
        break;
      }
    }
    return A;
  }
  optimize() {
    const A = this.times.slice(), t = this.values.slice(), i = this.getValueSize(), n = this.getInterpolation() === QR, s = A.length - 1;
    let a = 1;
    for (let r = 1; r < s; ++r) {
      let g = false;
      const I = A[r], C = A[r + 1];
      if (I !== C && (r !== 1 || I !== A[0])) if (n) g = true;
      else {
        const B = r * i, c = B - i, E = B + i;
        for (let d = 0; d !== i; ++d) {
          const f = t[B + d];
          if (f !== t[c + d] || f !== t[E + d]) {
            g = true;
            break;
          }
        }
      }
      if (g) {
        if (r !== a) {
          A[a] = A[r];
          const B = r * i, c = a * i;
          for (let E = 0; E !== i; ++E) t[c + E] = t[B + E];
        }
        ++a;
      }
    }
    if (s > 0) {
      A[a] = A[s];
      for (let r = s * i, g = a * i, I = 0; I !== i; ++I) t[g + I] = t[r + I];
      ++a;
    }
    return a !== A.length ? (this.times = A.slice(0, a), this.values = t.slice(0, a * i)) : (this.times = A, this.values = t), this;
  }
  clone() {
    const A = this.times.slice(), t = this.values.slice(), i = this.constructor, n = new i(this.name, A, t);
    return n.createInterpolant = this.createInterpolant, pD(this.settings) && (n.settings = { inTangents: this.settings.inTangents.slice(), outTangents: this.settings.outTangents.slice() }), n;
  }
}
function MP(e, A) {
  for (let t = 0, i = e.length; t !== i; t += 2) e[t] *= A;
}
Nr.prototype.ValueTypeName = "";
Nr.prototype.TimeBufferType = Float32Array;
Nr.prototype.ValueBufferType = Float32Array;
Nr.prototype.DefaultInterpolation = dm;
class UQ extends Nr {
  constructor(A, t, i) {
    super(A, t, i);
  }
}
UQ.prototype.ValueTypeName = "bool";
UQ.prototype.ValueBufferType = Array;
UQ.prototype.DefaultInterpolation = Qm;
UQ.prototype.InterpolantFactoryMethodLinear = void 0;
UQ.prototype.InterpolantFactoryMethodSmooth = void 0;
class FrA extends Nr {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
}
FrA.prototype.ValueTypeName = "color";
class Mm extends Nr {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
}
Mm.prototype.ValueTypeName = "number";
class w3A extends GQ {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
  interpolate_(A, t, i, n) {
    const s = this.resultBuffer, a = this.sampleValues, r = this.valueSize, g = (i - t) / (n - t);
    let I = A * r;
    for (let C = I + r; I !== C; I += 4) Sa.slerpFlat(s, 0, a, I - r, a, I, g);
    return s;
  }
}
class Lm extends Nr {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
  InterpolantFactoryMethodLinear(A) {
    return new w3A(this.times, this.values, this.getValueSize(), A);
  }
}
Lm.prototype.ValueTypeName = "quaternion";
Lm.prototype.InterpolantFactoryMethodSmooth = void 0;
class jQ extends Nr {
  constructor(A, t, i) {
    super(A, t, i);
  }
}
jQ.prototype.ValueTypeName = "string";
jQ.prototype.ValueBufferType = Array;
jQ.prototype.DefaultInterpolation = Qm;
jQ.prototype.InterpolantFactoryMethodLinear = void 0;
jQ.prototype.InterpolantFactoryMethodSmooth = void 0;
class Vb extends Nr {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
}
Vb.prototype.ValueTypeName = "vector";
class y3A {
  constructor(A = "", t = -1, i = [], n = S4A) {
    this.name = A, this.tracks = i, this.duration = t, this.blendMode = n, this.uuid = Uo(), this.userData = {}, this.duration < 0 && this.resetDuration();
  }
  static parse(A) {
    const t = [], i = A.tracks, n = 1 / (A.fps || 1);
    for (let a = 0, r = i.length; a !== r; ++a) t.push(b3A(i[a]).scale(n));
    const s = new this(A.name, A.duration, t, A.blendMode);
    return s.uuid = A.uuid, s.userData = JSON.parse(A.userData || "{}"), s;
  }
  static toJSON(A) {
    const t = [], i = A.tracks, n = { name: A.name, duration: A.duration, tracks: t, uuid: A.uuid, blendMode: A.blendMode, userData: JSON.stringify(A.userData) };
    for (let s = 0, a = i.length; s !== a; ++s) t.push(Nr.toJSON(i[s]));
    return n;
  }
  static CreateFromMorphTargetSequence(A, t, i, n) {
    const s = t.length, a = [];
    for (let r = 0; r < s; r++) {
      let g = [], I = [];
      g.push((r + s - 1) % s, r, (r + 1) % s), I.push(0, 1, 0);
      const C = B3A(g);
      g = SP(g, 1, C), I = SP(I, 1, C), !n && g[0] === 0 && (g.push(s), I.push(I[0])), a.push(new Mm(".morphTargetInfluences[" + t[r].name + "]", g, I).scale(1 / i));
    }
    return new this(A, -1, a);
  }
  static findByName(A, t) {
    let i = A;
    if (!Array.isArray(A)) {
      const n = A;
      i = n.geometry && n.geometry.animations || n.animations;
    }
    for (let n = 0; n < i.length; n++) if (i[n].name === t) return i[n];
    return null;
  }
  static CreateClipsFromMorphTargetSequences(A, t, i) {
    const n = {}, s = /^([\w-]*?)([\d]+)$/;
    for (let r = 0, g = A.length; r < g; r++) {
      const I = A[r], C = I.name.match(s);
      if (C && C.length > 1) {
        const B = C[1];
        let c = n[B];
        c || (n[B] = c = []), c.push(I);
      }
    }
    const a = [];
    for (const r in n) a.push(this.CreateFromMorphTargetSequence(r, n[r], t, i));
    return a;
  }
  resetDuration() {
    const A = this.tracks;
    let t = 0;
    for (let i = 0, n = A.length; i !== n; ++i) {
      const s = this.tracks[i];
      t = Math.max(t, s.times[s.times.length - 1]);
    }
    return this.duration = t, this;
  }
  trim() {
    for (let A = 0; A < this.tracks.length; A++) this.tracks[A].trim(0, this.duration);
    return this;
  }
  validate() {
    let A = true;
    for (let t = 0; t < this.tracks.length; t++) A = A && this.tracks[t].validate();
    return A;
  }
  optimize() {
    for (let A = 0; A < this.tracks.length; A++) this.tracks[A].optimize();
    return this;
  }
  clone() {
    const A = [];
    for (let i = 0; i < this.tracks.length; i++) A.push(this.tracks[i].clone());
    const t = new this.constructor(this.name, this.duration, A, this.blendMode);
    return t.userData = JSON.parse(JSON.stringify(this.userData)), t;
  }
  toJSON() {
    return this.constructor.toJSON(this);
  }
}
function D3A(e) {
  switch (e.toLowerCase()) {
    case "scalar":
    case "double":
    case "float":
    case "number":
    case "integer":
      return Mm;
    case "vector":
    case "vector2":
    case "vector3":
    case "vector4":
      return Vb;
    case "color":
      return FrA;
    case "quaternion":
      return Lm;
    case "bool":
    case "boolean":
      return UQ;
    case "string":
      return jQ;
  }
  throw new Error("THREE.KeyframeTrack: Unsupported typeName: " + e);
}
function b3A(e) {
  if (e.type === void 0) throw new Error("THREE.KeyframeTrack: track type undefined, can not parse");
  const A = D3A(e.type);
  if (e.times === void 0) {
    const i = [], n = [];
    E3A(e.keys, i, n, "value"), e.times = i, e.values = n;
  }
  let t;
  return A.parse !== void 0 ? t = A.parse(e) : t = new A(e.name, e.times, e.values, e.interpolation), pD(e.settings) && (t.settings = { inTangents: WI(e.settings.inTangents, Float32Array), outTangents: WI(e.settings.outTangents, Float32Array) }), t;
}
const wl = { enabled: false, files: {}, add: function(e, A) {
  this.enabled !== false && (LP(e) || (this.files[e] = A));
}, get: function(e) {
  if (this.enabled !== false && !LP(e)) return this.files[e];
}, remove: function(e) {
  delete this.files[e];
}, clear: function() {
  this.files = {};
} };
function LP(e) {
  try {
    const A = e.slice(e.indexOf(":") + 1);
    return new URL(A).protocol === "blob:";
  } catch {
    return false;
  }
}
class S3A {
  constructor(A, t, i) {
    const n = this;
    let s = false, a = 0, r = 0, g;
    const I = [];
    this.onStart = void 0, this.onLoad = A, this.onProgress = t, this.onError = i, this._abortController = null, this.itemStart = function(C) {
      r++, s === false && n.onStart !== void 0 && n.onStart(C, a, r), s = true;
    }, this.itemEnd = function(C) {
      a++, n.onProgress !== void 0 && n.onProgress(C, a, r), a === r && (s = false, n.onLoad !== void 0 && n.onLoad());
    }, this.itemError = function(C) {
      n.onError !== void 0 && n.onError(C);
    }, this.resolveURL = function(C) {
      return C = C.normalize("NFC"), g ? g(C) : C;
    }, this.setURLModifier = function(C) {
      return g = C, this;
    }, this.addHandler = function(C, B) {
      return I.push(C, B), this;
    }, this.removeHandler = function(C) {
      const B = I.indexOf(C);
      return B !== -1 && I.splice(B, 2), this;
    }, this.getHandler = function(C) {
      for (let B = 0, c = I.length; B < c; B += 2) {
        const E = I[B], d = I[B + 1];
        if (E.global && (E.lastIndex = 0), E.test(C)) return d;
      }
      return null;
    }, this.abort = function() {
      return this.abortController.abort(), this._abortController = null, this;
    };
  }
  get abortController() {
    return this._abortController || (this._abortController = new AbortController()), this._abortController;
  }
}
const M3A = new S3A();
class JQ {
  constructor(A) {
    this.manager = A !== void 0 ? A : M3A, this.crossOrigin = "anonymous", this.withCredentials = false, this.path = "", this.resourcePath = "", this.requestHeader = {}, typeof __THREE_DEVTOOLS__ < "u" && __THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe", { detail: this }));
  }
  load() {
  }
  loadAsync(A, t) {
    const i = this;
    return new Promise(function(n, s) {
      i.load(A, n, t, s);
    });
  }
  parse() {
  }
  setCrossOrigin(A) {
    return this.crossOrigin = A, this;
  }
  setWithCredentials(A) {
    return this.withCredentials = A, this;
  }
  setPath(A) {
    return this.path = A, this;
  }
  setResourcePath(A) {
    return this.resourcePath = A, this;
  }
  setRequestHeader(A) {
    return this.requestHeader = A, this;
  }
  abort() {
    return this;
  }
}
JQ.DEFAULT_MATERIAL_NAME = "__DEFAULT";
const rl = {};
class L3A extends Error {
  constructor(A, t) {
    super(A), this.response = t;
  }
}
class xrA extends JQ {
  constructor(A) {
    super(A), this.mimeType = "", this.responseType = "", this._abortController = new AbortController();
  }
  load(A, t, i, n) {
    A === void 0 && (A = ""), this.path !== void 0 && (A = this.path + A), A = this.manager.resolveURL(A);
    const s = wl.get(`file:${A}`);
    if (s !== void 0) {
      this.manager.itemStart(A), setTimeout(() => {
        t && t(s), this.manager.itemEnd(A);
      }, 0);
      return;
    }
    if (rl[A] !== void 0) {
      rl[A].push({ onLoad: t, onProgress: i, onError: n });
      return;
    }
    rl[A] = [], rl[A].push({ onLoad: t, onProgress: i, onError: n });
    const a = new Request(A, { headers: new Headers(this.requestHeader), credentials: this.withCredentials ? "include" : "same-origin", signal: typeof AbortSignal.any == "function" ? AbortSignal.any([this._abortController.signal, this.manager.abortController.signal]) : this._abortController.signal }), r = this.mimeType, g = this.responseType;
    fetch(a).then((I) => {
      if (I.status === 200 || I.status === 0) {
        if (I.status === 0 && et("FileLoader: HTTP Status 0 received."), typeof ReadableStream > "u" || I.body === void 0 || I.body.getReader === void 0) return I;
        const C = rl[A], B = I.body.getReader(), c = I.headers.get("X-File-Size") || I.headers.get("Content-Length"), E = c ? parseInt(c) : 0, d = E !== 0;
        let f = 0;
        const m = new ReadableStream({ start(p) {
          y();
          function y() {
            B.read().then(({ done: S, value: b }) => {
              if (S) p.close();
              else {
                f += b.byteLength;
                const L = new ProgressEvent("progress", { lengthComputable: d, loaded: f, total: E });
                for (let x = 0, J = C.length; x < J; x++) {
                  const R = C[x];
                  R.onProgress && R.onProgress(L);
                }
                p.enqueue(b), y();
              }
            }, (S) => {
              p.error(S);
            });
          }
        } });
        return new Response(m);
      } else throw new L3A(`fetch for "${I.url}" responded with ${I.status}: ${I.statusText}`, I);
    }).then((I) => {
      switch (g) {
        case "arraybuffer":
          return I.arrayBuffer();
        case "blob":
          return I.blob();
        case "document":
          return I.text().then((C) => new DOMParser().parseFromString(C, r));
        case "json":
          return I.json();
        default:
          if (r === "") return I.text();
          {
            const B = /charset="?([^;"\s]*)"?/i.exec(r), c = B && B[1] ? B[1].toLowerCase() : void 0, E = new TextDecoder(c);
            return I.arrayBuffer().then((d) => E.decode(d));
          }
      }
    }).then((I) => {
      wl.add(`file:${A}`, I);
      const C = rl[A];
      delete rl[A];
      for (let B = 0, c = C.length; B < c; B++) {
        const E = C[B];
        E.onLoad && E.onLoad(I);
      }
    }).catch((I) => {
      const C = rl[A];
      if (C === void 0) throw this.manager.itemError(A), I;
      delete rl[A];
      for (let B = 0, c = C.length; B < c; B++) {
        const E = C[B];
        E.onError && E.onError(I);
      }
      this.manager.itemError(A);
    }).finally(() => {
      this.manager.itemEnd(A);
    }), this.manager.itemStart(A);
  }
  setResponseType(A) {
    return this.responseType = A, this;
  }
  setMimeType(A) {
    return this.mimeType = A, this;
  }
  abort() {
    return this._abortController.abort(), this._abortController = new AbortController(), this;
  }
}
const eE = /* @__PURE__ */ new WeakMap();
class N3A extends JQ {
  constructor(A) {
    super(A);
  }
  load(A, t, i, n) {
    this.path !== void 0 && (A = this.path + A), A = this.manager.resolveURL(A);
    const s = this, a = wl.get(`image:${A}`);
    if (a !== void 0) {
      if (a.complete === true) s.manager.itemStart(A), setTimeout(function() {
        t && t(a), s.manager.itemEnd(A);
      }, 0);
      else {
        let B = eE.get(a);
        B === void 0 && (B = [], eE.set(a, B)), B.push({ onLoad: t, onError: n });
      }
      return a;
    }
    const r = fm("img");
    function g() {
      C(), t && t(this);
      const B = eE.get(this) || [];
      for (let c = 0; c < B.length; c++) {
        const E = B[c];
        E.onLoad && E.onLoad(this);
      }
      eE.delete(this), s.manager.itemEnd(A);
    }
    function I(B) {
      C(), n && n(B), wl.remove(`image:${A}`);
      const c = eE.get(this) || [];
      for (let E = 0; E < c.length; E++) {
        const d = c[E];
        d.onError && d.onError(B);
      }
      eE.delete(this), s.manager.itemError(A), s.manager.itemEnd(A);
    }
    function C() {
      r.removeEventListener("load", g, false), r.removeEventListener("error", I, false);
    }
    return r.addEventListener("load", g, false), r.addEventListener("error", I, false), A.slice(0, 5) !== "data:" && this.crossOrigin !== void 0 && (r.crossOrigin = this.crossOrigin), wl.add(`image:${A}`, r), s.manager.itemStart(A), r.src = A, r;
  }
}
class k3A extends JQ {
  constructor(A) {
    super(A);
  }
  load(A, t, i, n) {
    const s = new gn(), a = new N3A(this.manager);
    return a.setCrossOrigin(this.crossOrigin), a.setPath(this.path), a.load(A, function(r) {
      s.image = r, s.needsUpdate = true, t !== void 0 && t(s);
    }, i, n), s;
  }
}
class pp extends xi {
  constructor(A, t = 1) {
    super(), this.isLight = true, this.type = "Light", this.color = new tt(A), this.intensity = t;
  }
  copy(A, t) {
    return super.copy(A, t), this.color.copy(A.color), this.intensity = A.intensity, this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.color = this.color.getHex(), t.object.intensity = this.intensity, t;
  }
}
class GrA extends pp {
  constructor(A, t, i) {
    super(A, i), this.isHemisphereLight = true, this.type = "HemisphereLight", this.position.copy(xi.DEFAULT_UP), this.updateMatrix(), this.groundColor = new tt(t);
  }
  copy(A, t) {
    return super.copy(A, t), this.groundColor.copy(A.groundColor), this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.groundColor = this.groundColor.getHex(), t;
  }
}
const KR = new Qt(), NP = new uA(), kP = new uA();
class t5 {
  constructor(A) {
    this.camera = A, this.intensity = 1, this.bias = 0, this.biasNode = null, this.normalBias = 0, this.radius = 1, this.blurSamples = 8, this.mapSize = new oe(512, 512), this.mapType = Xa, this.map = null, this.mapPass = null, this.matrix = new Qt(), this.autoUpdate = true, this.needsUpdate = false, this._frustum = new KT(), this._frameExtents = new oe(1, 1), this._viewportCount = 1, this._viewports = [new Si(0, 0, 1, 1)];
  }
  getViewportCount() {
    return this._viewportCount;
  }
  getCamera() {
    return this.camera;
  }
  getFrustum() {
    return this._frustum;
  }
  updateMatrices(A) {
    const t = this.camera;
    NP.setFromMatrixPosition(A.matrixWorld), t.position.copy(NP), kP.setFromMatrixPosition(A.target.matrixWorld), t.lookAt(kP), t.updateMatrixWorld(), this._updateMatrix(t, this.matrix, this._frustum);
  }
  _updateMatrix(A, t, i, n) {
    KR.multiplyMatrices(A.projectionMatrix, A.matrixWorldInverse), i.setFromProjectionMatrix(KR, A.coordinateSystem, A.reversedDepth);
    const s = this._frameExtents, a = n ? n.z / s.x : 1, r = n ? n.w / s.y : 1, g = n ? n.x / s.x : 0, I = n ? n.y / s.y : 0;
    A.coordinateSystem === hm || A.reversedDepth ? t.set(0.5 * a, 0, 0, 0.5 * a + g, 0, 0.5 * r, 0, 0.5 * r + I, 0, 0, 1, 0, 0, 0, 0, 1) : t.set(0.5 * a, 0, 0, 0.5 * a + g, 0, 0.5 * r, 0, 0.5 * r + I, 0, 0, 0.5, 0.5, 0, 0, 0, 1), t.multiply(KR);
  }
  getViewport(A) {
    return this._viewports[A];
  }
  getFrameExtents() {
    return this._frameExtents;
  }
  dispose() {
    this.map && this.map.dispose(), this.mapPass && this.mapPass.dispose();
  }
  copy(A) {
    return this.camera = A.camera.clone(), this.intensity = A.intensity, this.bias = A.bias, this.radius = A.radius, this.autoUpdate = A.autoUpdate, this.needsUpdate = A.needsUpdate, this.normalBias = A.normalBias, this.blurSamples = A.blurSamples, this.mapSize.copy(A.mapSize), this.biasNode = A.biasNode, this;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  toJSON() {
    const A = {};
    return A.intensity = this.intensity, A.bias = this.bias, A.normalBias = this.normalBias, A.radius = this.radius, A.blurSamples = this.blurSamples, A.mapSize = this.mapSize.toArray(), A.camera = this.camera.toJSON(false).object, delete A.camera.matrix, A;
  }
}
const jy = new uA(), Jy = new Sa(), tg = new uA();
class UrA extends xi {
  constructor() {
    super(), this.isCamera = true, this.type = "Camera", this.matrixWorldInverse = new Qt(), this.projectionMatrix = new Qt(), this.projectionMatrixInverse = new Qt(), this.coordinateSystem = ug, this._reversedDepth = false;
  }
  get reversedDepth() {
    return this._reversedDepth;
  }
  copy(A, t) {
    return super.copy(A, t), this.matrixWorldInverse.copy(A.matrixWorldInverse), this.projectionMatrix.copy(A.projectionMatrix), this.projectionMatrixInverse.copy(A.projectionMatrixInverse), this.coordinateSystem = A.coordinateSystem, this;
  }
  getWorldDirection(A) {
    return super.getWorldDirection(A).negate();
  }
  updateMatrixWorld(A) {
    super.updateMatrixWorld(A), this.matrixWorld.decompose(jy, Jy, tg), tg.x === 1 && tg.y === 1 && tg.z === 1 ? this.matrixWorldInverse.copy(this.matrixWorld).invert() : this.matrixWorldInverse.compose(jy, Jy, tg.set(1, 1, 1)).invert();
  }
  updateWorldMatrix(A, t, i = false) {
    super.updateWorldMatrix(A, t, i), this.matrixWorld.decompose(jy, Jy, tg), tg.x === 1 && tg.y === 1 && tg.z === 1 ? this.matrixWorldInverse.copy(this.matrixWorld).invert() : this.matrixWorldInverse.compose(jy, Jy, tg.set(1, 1, 1)).invert();
  }
  clone() {
    return new this.constructor().copy(this);
  }
}
const TI = new uA(), vP = new oe(), RP = new oe();
class us extends UrA {
  constructor(A = 50, t = 1, i = 0.1, n = 2e3) {
    super(), this.isPerspectiveCamera = true, this.type = "PerspectiveCamera", this.fov = A, this.zoom = 1, this.near = i, this.far = n, this.focus = 10, this.aspect = t, this.view = null, this.filmGauge = 35, this.filmOffset = 0, this.updateProjectionMatrix();
  }
  copy(A, t) {
    return super.copy(A, t), this.fov = A.fov, this.zoom = A.zoom, this.near = A.near, this.far = A.far, this.focus = A.focus, this.aspect = A.aspect, this.view = A.view === null ? null : Object.assign({}, A.view), this.filmGauge = A.filmGauge, this.filmOffset = A.filmOffset, this;
  }
  setFocalLength(A) {
    const t = 0.5 * this.getFilmHeight() / A;
    this.fov = CQ * 2 * Math.atan(t), this.updateProjectionMatrix();
  }
  getFocalLength() {
    const A = Math.tan(wf * 0.5 * this.fov);
    return 0.5 * this.getFilmHeight() / A;
  }
  getEffectiveFOV() {
    return CQ * 2 * Math.atan(Math.tan(wf * 0.5 * this.fov) / this.zoom);
  }
  getFilmWidth() {
    return this.filmGauge * Math.min(this.aspect, 1);
  }
  getFilmHeight() {
    return this.filmGauge / Math.max(this.aspect, 1);
  }
  getViewBounds(A, t, i) {
    TI.set(-1, -1, 0.5).applyMatrix4(this.projectionMatrixInverse), t.set(TI.x, TI.y).multiplyScalar(-A / TI.z), TI.set(1, 1, 0.5).applyMatrix4(this.projectionMatrixInverse), i.set(TI.x, TI.y).multiplyScalar(-A / TI.z);
  }
  getViewSize(A, t) {
    return this.getViewBounds(A, vP, RP), t.subVectors(RP, vP);
  }
  setViewOffset(A, t, i, n, s, a) {
    this.aspect = A / t, this.view === null && (this.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 }), this.view.enabled = true, this.view.fullWidth = A, this.view.fullHeight = t, this.view.offsetX = i, this.view.offsetY = n, this.view.width = s, this.view.height = a, this.updateProjectionMatrix();
  }
  clearViewOffset() {
    this.view !== null && (this.view.enabled = false), this.updateProjectionMatrix();
  }
  updateProjectionMatrix() {
    const A = this.near;
    let t = A * Math.tan(wf * 0.5 * this.fov) / this.zoom, i = 2 * t, n = this.aspect * i, s = -0.5 * n;
    const a = this.view;
    if (this.view !== null && this.view.enabled) {
      const g = a.fullWidth, I = a.fullHeight;
      s += a.offsetX * n / g, t -= a.offsetY * i / I, n *= a.width / g, i *= a.height / I;
    }
    const r = this.filmOffset;
    r !== 0 && (s += A * r / this.getFilmWidth()), this.projectionMatrix.makePerspective(s, s + n, t, t - i, A, this.far, this.coordinateSystem, this.reversedDepth), this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.fov = this.fov, t.object.zoom = this.zoom, t.object.near = this.near, t.object.far = this.far, t.object.focus = this.focus, t.object.aspect = this.aspect, this.view !== null && (t.object.view = Object.assign({}, this.view)), t.object.filmGauge = this.filmGauge, t.object.filmOffset = this.filmOffset, t;
  }
}
class v3A extends t5 {
  constructor() {
    super(new us(50, 1, 0.5, 500)), this.isSpotLightShadow = true, this.focus = 1, this.aspect = 1;
  }
  updateMatrices(A) {
    const t = this.camera, i = CQ * 2 * A.angle * this.focus, n = this.mapSize.width / this.mapSize.height * this.aspect, s = A.distance || t.far;
    (i !== t.fov || n !== t.aspect || s !== t.far) && (t.fov = i, t.aspect = n, t.far = s, t.updateProjectionMatrix()), super.updateMatrices(A);
  }
  copy(A) {
    return super.copy(A), this.focus = A.focus, this.aspect = A.aspect, this;
  }
  toJSON() {
    const A = super.toJSON();
    return A.focus = this.focus, A.aspect = this.aspect, A;
  }
}
class R3A extends pp {
  constructor(A, t, i = 0, n = Math.PI / 3, s = 0, a = 2) {
    super(A, t), this.isSpotLight = true, this.type = "SpotLight", this.position.copy(xi.DEFAULT_UP), this.updateMatrix(), this.target = new xi(), this.distance = i, this.angle = n, this.penumbra = s, this.decay = a, this.map = null, this.shadow = new v3A();
  }
  get power() {
    return this.intensity * Math.PI;
  }
  set power(A) {
    this.intensity = A / Math.PI;
  }
  dispose() {
    super.dispose(), this.shadow.dispose();
  }
  copy(A, t) {
    return super.copy(A, t), this.distance = A.distance, this.angle = A.angle, this.penumbra = A.penumbra, this.decay = A.decay, this.target = A.target.clone(), this.map = A.map, this.shadow = A.shadow.clone(), this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.distance = this.distance, t.object.angle = this.angle, t.object.decay = this.decay, t.object.penumbra = this.penumbra, t.object.target = this.target.uuid, this.map && this.map.isTexture && (t.object.map = this.map.toJSON(A).uuid), t.object.shadow = this.shadow.toJSON(), t;
  }
}
class F3A extends t5 {
  constructor() {
    super(new us(90, 1, 0.5, 500)), this.isPointLightShadow = true;
  }
}
class oo extends pp {
  constructor(A, t, i = 0, n = 2) {
    super(A, t), this.isPointLight = true, this.type = "PointLight", this.distance = i, this.decay = n, this.shadow = new F3A();
  }
  get power() {
    return this.intensity * 4 * Math.PI;
  }
  set power(A) {
    this.intensity = A / (4 * Math.PI);
  }
  dispose() {
    super.dispose(), this.shadow.dispose();
  }
  copy(A, t) {
    return super.copy(A, t), this.distance = A.distance, this.decay = A.decay, this.shadow = A.shadow.clone(), this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.distance = this.distance, t.object.decay = this.decay, t.object.shadow = this.shadow.toJSON(), t;
  }
}
class wp extends UrA {
  constructor(A = -1, t = 1, i = 1, n = -1, s = 0.1, a = 2e3) {
    super(), this.isOrthographicCamera = true, this.type = "OrthographicCamera", this.zoom = 1, this.view = null, this.left = A, this.right = t, this.top = i, this.bottom = n, this.near = s, this.far = a, this.updateProjectionMatrix();
  }
  copy(A, t) {
    return super.copy(A, t), this.left = A.left, this.right = A.right, this.top = A.top, this.bottom = A.bottom, this.near = A.near, this.far = A.far, this.zoom = A.zoom, this.view = A.view === null ? null : Object.assign({}, A.view), this;
  }
  setViewOffset(A, t, i, n, s, a) {
    this.view === null && (this.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 }), this.view.enabled = true, this.view.fullWidth = A, this.view.fullHeight = t, this.view.offsetX = i, this.view.offsetY = n, this.view.width = s, this.view.height = a, this.updateProjectionMatrix();
  }
  clearViewOffset() {
    this.view !== null && (this.view.enabled = false), this.updateProjectionMatrix();
  }
  updateProjectionMatrix() {
    const A = (this.right - this.left) / (2 * this.zoom), t = (this.top - this.bottom) / (2 * this.zoom), i = (this.right + this.left) / 2, n = (this.top + this.bottom) / 2;
    let s = i - A, a = i + A, r = n + t, g = n - t;
    if (this.view !== null && this.view.enabled) {
      const I = (this.right - this.left) / this.view.fullWidth / this.zoom, C = (this.top - this.bottom) / this.view.fullHeight / this.zoom;
      s += I * this.view.offsetX, a = s + I * this.view.width, r -= C * this.view.offsetY, g = r - C * this.view.height;
    }
    this.projectionMatrix.makeOrthographic(s, a, r, g, this.near, this.far, this.coordinateSystem, this.reversedDepth), this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.zoom = this.zoom, t.object.left = this.left, t.object.right = this.right, t.object.top = this.top, t.object.bottom = this.bottom, t.object.near = this.near, t.object.far = this.far, this.view !== null && (t.object.view = Object.assign({}, this.view)), t;
  }
}
class x3A extends t5 {
  constructor() {
    super(new wp(-5, 5, 5, -5, 0.5, 500)), this.isDirectionalLightShadow = true;
  }
}
class Nm extends pp {
  constructor(A, t) {
    super(A, t), this.isDirectionalLight = true, this.type = "DirectionalLight", this.position.copy(xi.DEFAULT_UP), this.updateMatrix(), this.target = new xi(), this.shadow = new x3A();
  }
  dispose() {
    super.dispose(), this.shadow.dispose();
  }
  copy(A) {
    return super.copy(A), this.target = A.target.clone(), this.shadow = A.shadow.clone(), this;
  }
  toJSON(A) {
    const t = super.toJSON(A);
    return t.object.shadow = this.shadow.toJSON(), t.object.target = this.target.uuid, t;
  }
}
class G3A extends pp {
  constructor(A, t) {
    super(A, t), this.isAmbientLight = true, this.type = "AmbientLight";
  }
}
class Sf {
  static extractUrlBase(A) {
    const t = A.lastIndexOf("/");
    return t === -1 ? "./" : A.slice(0, t + 1);
  }
  static resolveURL(A, t) {
    return typeof A != "string" || A === "" ? "" : (/^https?:\/\//i.test(t) && /^\//.test(A) && (t = t.replace(/(^https?:\/\/[^\/]+).*/i, "$1")), /^(https?:)?\/\//i.test(A) || /^data:.*,.*$/i.test(A) || /^blob:.*$/i.test(A) ? A : t + A);
  }
}
const ZR = /* @__PURE__ */ new WeakMap();
class U3A extends JQ {
  constructor(A) {
    super(A), this.isImageBitmapLoader = true, typeof createImageBitmap > "u" && et("ImageBitmapLoader: createImageBitmap() not supported."), typeof fetch > "u" && et("ImageBitmapLoader: fetch() not supported."), this.options = { premultiplyAlpha: "none" }, this._abortController = new AbortController();
  }
  setOptions(A) {
    return this.options = A, this;
  }
  load(A, t, i, n) {
    A === void 0 && (A = ""), this.path !== void 0 && (A = this.path + A), A = this.manager.resolveURL(A);
    const s = this, a = wl.get(`image-bitmap:${A}`);
    if (a !== void 0) {
      if (s.manager.itemStart(A), a.then) {
        a.then((I) => {
          ZR.has(a) === true ? (n && n(ZR.get(a)), s.manager.itemError(A), s.manager.itemEnd(A)) : (t && t(I), s.manager.itemEnd(A));
        });
        return;
      }
      setTimeout(function() {
        t && t(a), s.manager.itemEnd(A);
      }, 0);
      return;
    }
    const r = {};
    r.credentials = this.crossOrigin === "anonymous" ? "same-origin" : "include", r.headers = this.requestHeader, r.signal = typeof AbortSignal.any == "function" ? AbortSignal.any([this._abortController.signal, this.manager.abortController.signal]) : this._abortController.signal;
    const g = fetch(A, r).then(function(I) {
      return I.blob();
    }).then(function(I) {
      return createImageBitmap(I, Object.assign({}, s.options, { colorSpaceConversion: "none" }));
    }).then(function(I) {
      return wl.add(`image-bitmap:${A}`, I), t && t(I), s.manager.itemEnd(A), I;
    }).catch(function(I) {
      n && n(I), ZR.set(g, I), wl.remove(`image-bitmap:${A}`), s.manager.itemError(A), s.manager.itemEnd(A);
    });
    wl.add(`image-bitmap:${A}`, g), s.manager.itemStart(A);
  }
  abort() {
    return this._abortController.abort(), this._abortController = new AbortController(), this;
  }
}
const tE = -90, iE = 1;
class j3A extends xi {
  constructor(A, t, i) {
    super(), this.type = "CubeCamera", this.renderTarget = i, this.coordinateSystem = null, this.activeMipmapLevel = 0;
    const n = new us(tE, iE, A, t);
    n.layers = this.layers, this.add(n);
    const s = new us(tE, iE, A, t);
    s.layers = this.layers, this.add(s);
    const a = new us(tE, iE, A, t);
    a.layers = this.layers, this.add(a);
    const r = new us(tE, iE, A, t);
    r.layers = this.layers, this.add(r);
    const g = new us(tE, iE, A, t);
    g.layers = this.layers, this.add(g);
    const I = new us(tE, iE, A, t);
    I.layers = this.layers, this.add(I);
  }
  updateCoordinateSystem() {
    const A = this.coordinateSystem, t = this.children.concat(), [i, n, s, a, r, g] = t;
    for (const I of t) this.remove(I);
    if (A === ug) i.up.set(0, 1, 0), i.lookAt(1, 0, 0), n.up.set(0, 1, 0), n.lookAt(-1, 0, 0), s.up.set(0, 0, -1), s.lookAt(0, 1, 0), a.up.set(0, 0, 1), a.lookAt(0, -1, 0), r.up.set(0, 1, 0), r.lookAt(0, 0, 1), g.up.set(0, 1, 0), g.lookAt(0, 0, -1);
    else if (A === hm) i.up.set(0, -1, 0), i.lookAt(-1, 0, 0), n.up.set(0, -1, 0), n.lookAt(1, 0, 0), s.up.set(0, 0, 1), s.lookAt(0, 1, 0), a.up.set(0, 0, -1), a.lookAt(0, -1, 0), r.up.set(0, -1, 0), r.lookAt(0, 0, 1), g.up.set(0, -1, 0), g.lookAt(0, 0, -1);
    else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: " + A);
    for (const I of t) this.add(I), I.updateMatrixWorld();
  }
  update(A, t) {
    this.parent === null && this.updateMatrixWorld();
    const { renderTarget: i, activeMipmapLevel: n } = this;
    this.coordinateSystem !== A.coordinateSystem && (this.coordinateSystem = A.coordinateSystem, this.updateCoordinateSystem());
    const [s, a, r, g, I, C] = this.children, B = A.getRenderTarget(), c = A.getActiveCubeFace(), E = A.getActiveMipmapLevel(), d = A.xr.enabled;
    A.xr.enabled = false;
    const f = i.texture.generateMipmaps;
    i.texture.generateMipmaps = false;
    let m = false;
    A.isWebGLRenderer === true ? m = A.state.buffers.depth.getReversed() : m = A.reversedDepthBuffer, A.setRenderTarget(i, 0, n), m && A.autoClear === false && A.clearDepth(), A.render(t, s), A.setRenderTarget(i, 1, n), m && A.autoClear === false && A.clearDepth(), A.render(t, a), A.setRenderTarget(i, 2, n), m && A.autoClear === false && A.clearDepth(), A.render(t, r), A.setRenderTarget(i, 3, n), m && A.autoClear === false && A.clearDepth(), A.render(t, g), A.setRenderTarget(i, 4, n), m && A.autoClear === false && A.clearDepth(), A.render(t, I), i.texture.generateMipmaps = f, A.setRenderTarget(i, 5, n), m && A.autoClear === false && A.clearDepth(), A.render(t, C), A.setRenderTarget(B, c, E), A.xr.enabled = d, i.texture.needsPMREMUpdate = true;
  }
}
class J3A extends us {
  constructor(A = []) {
    super(), this.isArrayCamera = true, this.isMultiViewCamera = false, this.cameras = A;
  }
}
class i5 {
  constructor() {
    this._previousTime = 0, this._currentTime = 0, this._startTime = performance.now(), this._delta = 0, this._elapsed = 0, this._timescale = 1, this._document = null, this._pageVisibilityHandler = null;
  }
  connect(A) {
    this._document = A, A.hidden !== void 0 && (this._pageVisibilityHandler = Y3A.bind(this), A.addEventListener("visibilitychange", this._pageVisibilityHandler, false));
  }
  disconnect() {
    this._pageVisibilityHandler !== null && (this._document.removeEventListener("visibilitychange", this._pageVisibilityHandler), this._pageVisibilityHandler = null), this._document = null;
  }
  getDelta() {
    return this._delta / 1e3;
  }
  getElapsed() {
    return this._elapsed / 1e3;
  }
  getTimescale() {
    return this._timescale;
  }
  setTimescale(A) {
    return this._timescale = A, this;
  }
  reset() {
    return this._currentTime = performance.now() - this._startTime, this;
  }
  dispose() {
    this.disconnect();
  }
  update(A) {
    return this._pageVisibilityHandler !== null && this._document.hidden === true ? this._delta = 0 : (this._previousTime = this._currentTime, this._currentTime = (A !== void 0 ? A : performance.now()) - this._startTime, this._delta = (this._currentTime - this._previousTime) * this._timescale, this._elapsed += this._delta), this;
  }
}
function Y3A() {
  this._document.hidden === false && this.reset();
}
const n5 = "\\[\\]\\.:\\/", T3A = new RegExp("[" + n5 + "]", "g"), s5 = "[^" + n5 + "]", O3A = "[^" + n5.replace("\\.", "") + "]", H3A = /((?:WC+[\/:])*)/.source.replace("WC", s5), _3A = /(WCOD+)?/.source.replace("WCOD", O3A), W3A = /(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC", s5), K3A = /\.(WC+)(?:\[(.+)\])?/.source.replace("WC", s5), Z3A = new RegExp("^" + H3A + _3A + W3A + K3A + "$"), q3A = ["material", "materials", "bones", "map"];
class V3A {
  constructor(A, t, i) {
    const n = i || hi.parseTrackName(t);
    this._targetGroup = A, this._bindings = A.subscribe_(t, n);
  }
  getValue(A, t) {
    this.bind();
    const i = this._targetGroup.nCachedObjects_, n = this._bindings[i];
    n !== void 0 && n.getValue(A, t);
  }
  setValue(A, t) {
    const i = this._bindings;
    for (let n = this._targetGroup.nCachedObjects_, s = i.length; n !== s; ++n) i[n].setValue(A, t);
  }
  bind() {
    const A = this._bindings;
    for (let t = this._targetGroup.nCachedObjects_, i = A.length; t !== i; ++t) A[t].bind();
  }
  unbind() {
    const A = this._bindings;
    for (let t = this._targetGroup.nCachedObjects_, i = A.length; t !== i; ++t) A[t].unbind();
  }
}
class hi {
  constructor(A, t, i) {
    this.path = t, this.parsedPath = i || hi.parseTrackName(t), this.node = hi.findNode(A, this.parsedPath.nodeName), this.rootNode = A, this.getValue = this._getValue_unbound, this.setValue = this._setValue_unbound;
  }
  static create(A, t, i) {
    return A && A.isAnimationObjectGroup ? new hi.Composite(A, t, i) : new hi(A, t, i);
  }
  static sanitizeNodeName(A) {
    return A.replace(/\s/g, "_").replace(T3A, "");
  }
  static parseTrackName(A) {
    const t = Z3A.exec(A);
    if (t === null) throw new Error("THREE.PropertyBinding: Cannot parse trackName: " + A);
    const i = { nodeName: t[2], objectName: t[3], objectIndex: t[4], propertyName: t[5], propertyIndex: t[6] }, n = i.nodeName && i.nodeName.lastIndexOf(".");
    if (n !== void 0 && n !== -1) {
      const s = i.nodeName.substring(n + 1);
      q3A.indexOf(s) !== -1 && (i.nodeName = i.nodeName.substring(0, n), i.objectName = s);
    }
    if (i.propertyName === null || i.propertyName.length === 0) throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: " + A);
    return i;
  }
  static findNode(A, t) {
    if (t === void 0 || t === "" || t === "." || t === -1 || t === A.name || t === A.uuid) return A;
    if (A.skeleton) {
      const i = A.skeleton.getBoneByName(t);
      if (i !== void 0) return i;
    }
    if (A.children) {
      const i = function(s) {
        for (let a = 0; a < s.length; a++) {
          const r = s[a];
          if (r.name === t || r.uuid === t) return r;
          const g = i(r.children);
          if (g) return g;
        }
        return null;
      }, n = i(A.children);
      if (n) return n;
    }
    return null;
  }
  _getValue_unavailable() {
  }
  _setValue_unavailable() {
  }
  _getValue_direct(A, t) {
    A[t] = this.targetObject[this.propertyName];
  }
  _getValue_array(A, t) {
    const i = this.resolvedProperty;
    for (let n = 0, s = i.length; n !== s; ++n) A[t++] = i[n];
  }
  _getValue_arrayElement(A, t) {
    A[t] = this.resolvedProperty[this.propertyIndex];
  }
  _getValue_toArray(A, t) {
    this.resolvedProperty.toArray(A, t);
  }
  _setValue_direct(A, t) {
    this.targetObject[this.propertyName] = A[t];
  }
  _setValue_direct_setNeedsUpdate(A, t) {
    this.targetObject[this.propertyName] = A[t], this.targetObject.needsUpdate = true;
  }
  _setValue_direct_setMatrixWorldNeedsUpdate(A, t) {
    this.targetObject[this.propertyName] = A[t], this.targetObject.matrixWorldNeedsUpdate = true;
  }
  _setValue_array(A, t) {
    const i = this.resolvedProperty;
    for (let n = 0, s = i.length; n !== s; ++n) i[n] = A[t++];
  }
  _setValue_array_setNeedsUpdate(A, t) {
    const i = this.resolvedProperty;
    for (let n = 0, s = i.length; n !== s; ++n) i[n] = A[t++];
    this.targetObject.needsUpdate = true;
  }
  _setValue_array_setMatrixWorldNeedsUpdate(A, t) {
    const i = this.resolvedProperty;
    for (let n = 0, s = i.length; n !== s; ++n) i[n] = A[t++];
    this.targetObject.matrixWorldNeedsUpdate = true;
  }
  _setValue_arrayElement(A, t) {
    this.resolvedProperty[this.propertyIndex] = A[t];
  }
  _setValue_arrayElement_setNeedsUpdate(A, t) {
    this.resolvedProperty[this.propertyIndex] = A[t], this.targetObject.needsUpdate = true;
  }
  _setValue_arrayElement_setMatrixWorldNeedsUpdate(A, t) {
    this.resolvedProperty[this.propertyIndex] = A[t], this.targetObject.matrixWorldNeedsUpdate = true;
  }
  _setValue_fromArray(A, t) {
    this.resolvedProperty.fromArray(A, t);
  }
  _setValue_fromArray_setNeedsUpdate(A, t) {
    this.resolvedProperty.fromArray(A, t), this.targetObject.needsUpdate = true;
  }
  _setValue_fromArray_setMatrixWorldNeedsUpdate(A, t) {
    this.resolvedProperty.fromArray(A, t), this.targetObject.matrixWorldNeedsUpdate = true;
  }
  _getValue_unbound(A, t) {
    this.bind(), this.getValue(A, t);
  }
  _setValue_unbound(A, t) {
    this.bind(), this.setValue(A, t);
  }
  bind() {
    let A = this.node;
    const t = this.parsedPath, i = t.objectName, n = t.propertyName;
    let s = t.propertyIndex;
    if (A || (A = hi.findNode(this.rootNode, t.nodeName), this.node = A), this.getValue = this._getValue_unavailable, this.setValue = this._setValue_unavailable, !A) {
      et("PropertyBinding: No target node found for track: " + this.path + ".");
      return;
    }
    if (i) {
      let I = t.objectIndex;
      switch (i) {
        case "materials":
          if (!A.material) {
            lt("PropertyBinding: Can not bind to material as node does not have a material.", this);
            return;
          }
          if (!A.material.materials) {
            lt("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.", this);
            return;
          }
          A = A.material.materials;
          break;
        case "bones":
          if (!A.skeleton) {
            lt("PropertyBinding: Can not bind to bones as node does not have a skeleton.", this);
            return;
          }
          A = A.skeleton.bones;
          for (let C = 0; C < A.length; C++) if (A[C].name === I) {
            I = C;
            break;
          }
          break;
        case "map":
          if ("map" in A) {
            A = A.map;
            break;
          }
          if (!A.material) {
            lt("PropertyBinding: Can not bind to material as node does not have a material.", this);
            return;
          }
          if (!A.material.map) {
            lt("PropertyBinding: Can not bind to material.map as node.material does not have a map.", this);
            return;
          }
          A = A.material.map;
          break;
        default:
          if (A[i] === void 0) {
            lt("PropertyBinding: Can not bind to objectName of node undefined.", this);
            return;
          }
          A = A[i];
      }
      if (I !== void 0) {
        if (A[I] === void 0) {
          lt("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.", this, A);
          return;
        }
        A = A[I];
      }
    }
    const a = A[n];
    if (a === void 0) {
      const I = t.nodeName;
      lt("PropertyBinding: Trying to update property for track: " + I + "." + n + " but it wasn't found.", A);
      return;
    }
    let r = this.Versioning.None;
    this.targetObject = A, A.isMaterial === true ? r = this.Versioning.NeedsUpdate : A.isObject3D === true && (r = this.Versioning.MatrixWorldNeedsUpdate);
    let g = this.BindingType.Direct;
    if (s !== void 0) {
      if (n === "morphTargetInfluences") {
        if (!A.geometry) {
          lt("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.", this);
          return;
        }
        if (!A.geometry.morphAttributes) {
          lt("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.", this);
          return;
        }
        A.morphTargetDictionary[s] !== void 0 && (s = A.morphTargetDictionary[s]);
      }
      g = this.BindingType.ArrayElement, this.resolvedProperty = a, this.propertyIndex = s;
    } else a.fromArray !== void 0 && a.toArray !== void 0 ? (g = this.BindingType.HasFromToArray, this.resolvedProperty = a) : Array.isArray(a) ? (g = this.BindingType.EntireArray, this.resolvedProperty = a) : this.propertyName = n;
    this.getValue = this.GetterByBindingType[g], this.setValue = this.SetterByBindingTypeAndVersioning[g][r];
  }
  unbind() {
    this.node = null, this.getValue = this._getValue_unbound, this.setValue = this._setValue_unbound;
  }
}
hi.Composite = V3A;
hi.prototype.BindingType = { Direct: 0, EntireArray: 1, ArrayElement: 2, HasFromToArray: 3 };
hi.prototype.Versioning = { None: 0, NeedsUpdate: 1, MatrixWorldNeedsUpdate: 2 };
hi.prototype.GetterByBindingType = [hi.prototype._getValue_direct, hi.prototype._getValue_array, hi.prototype._getValue_arrayElement, hi.prototype._getValue_toArray];
hi.prototype.SetterByBindingTypeAndVersioning = [[hi.prototype._setValue_direct, hi.prototype._setValue_direct_setNeedsUpdate, hi.prototype._setValue_direct_setMatrixWorldNeedsUpdate], [hi.prototype._setValue_array, hi.prototype._setValue_array_setNeedsUpdate, hi.prototype._setValue_array_setMatrixWorldNeedsUpdate], [hi.prototype._setValue_arrayElement, hi.prototype._setValue_arrayElement_setNeedsUpdate, hi.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate], [hi.prototype._setValue_fromArray, hi.prototype._setValue_fromArray_setNeedsUpdate, hi.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];
const FP = new Qt();
class jrA {
  constructor(A, t, i = 0, n = 1 / 0) {
    this.ray = new xQ(A, t), this.near = i, this.far = n, this.camera = null, this.layers = new OT(), this.params = { Mesh: {}, Line: { threshold: 1 }, LOD: {}, Points: { threshold: 1 }, Sprite: {} };
  }
  set(A, t) {
    this.ray.set(A, t);
  }
  setFromCamera(A, t) {
    t.isPerspectiveCamera ? (this.ray.origin.setFromMatrixPosition(t.matrixWorld), this.ray.direction.set(A.x, A.y, 0.5).unproject(t).sub(this.ray.origin).normalize(), this.camera = t) : t.isOrthographicCamera ? (this.ray.origin.set(A.x, A.y, t.projectionMatrix.elements[14]).unproject(t), this.ray.direction.set(0, 0, -1).transformDirection(t.matrixWorld), this.camera = t) : lt("Raycaster: Unsupported camera type: " + t.type);
  }
  setFromXRController(A) {
    return FP.identity().extractRotation(A.matrixWorld), this.ray.origin.setFromMatrixPosition(A.matrixWorld), this.ray.direction.set(0, 0, -1).applyMatrix4(FP), this;
  }
  intersectObject(A, t = true, i = []) {
    return uU(A, this, i, t), i.sort(xP), i;
  }
  intersectObjects(A, t = true, i = []) {
    for (let n = 0, s = A.length; n < s; n++) uU(A[n], this, i, t);
    return i.sort(xP), i;
  }
}
function xP(e, A) {
  return e.distance - A.distance;
}
function uU(e, A, t, i) {
  let n = true;
  if (e.layers.test(A.layers) && e.raycast(A, t) === false && (n = false), n === true && i === true) {
    const s = e.children;
    for (let a = 0, r = s.length; a < r; a++) uU(s[a], A, t, true);
  }
}
class GP {
  constructor(A = 1, t = 0, i = 0) {
    this.radius = A, this.phi = t, this.theta = i;
  }
  set(A, t, i) {
    return this.radius = A, this.phi = t, this.theta = i, this;
  }
  copy(A) {
    return this.radius = A.radius, this.phi = A.phi, this.theta = A.theta, this;
  }
  makeSafe() {
    return this.phi = vt(this.phi, 1e-6, Math.PI - 1e-6), this;
  }
  setFromVector3(A) {
    return this.setFromCartesianCoords(A.x, A.y, A.z);
  }
  setFromCartesianCoords(A, t, i) {
    return this.radius = Math.sqrt(A * A + t * t + i * i), this.radius === 0 ? (this.theta = 0, this.phi = 0) : (this.theta = Math.atan2(A, i), this.phi = Math.acos(vt(t / this.radius, -1, 1))), this;
  }
  clone() {
    return new this.constructor().copy(this);
  }
}
const _JrA = class _JrA {
  constructor(A, t, i, n) {
    this.elements = [1, 0, 0, 1], A !== void 0 && this.set(A, t, i, n);
  }
  identity() {
    return this.set(1, 0, 0, 1), this;
  }
  fromArray(A, t = 0) {
    for (let i = 0; i < 4; i++) this.elements[i] = A[i + t];
    return this;
  }
  set(A, t, i, n) {
    const s = this.elements;
    return s[0] = A, s[2] = t, s[1] = i, s[3] = n, this;
  }
};
_JrA.prototype.isMatrix2 = true;
let JrA = _JrA;
class P3A extends Lc {
  constructor(A, t = null) {
    super(), this.object = A, this.domElement = t, this.enabled = true, this.state = -1, this.keys = {}, this.mouseButtons = { LEFT: null, MIDDLE: null, RIGHT: null }, this.touches = { ONE: null, TWO: null };
  }
  connect(A) {
    this.domElement !== null && this.disconnect(), this.domElement = A;
  }
  disconnect() {
  }
  dispose() {
  }
  update() {
  }
}
function UP(e, A, t, i) {
  const n = z3A(i);
  switch (t) {
    case srA:
      return e * A;
    case RT:
      return e * A / n.components * n.byteLength;
    case FT:
      return e * A / n.components * n.byteLength;
    case PC:
      return e * A * 2 / n.components * n.byteLength;
    case xT:
      return e * A * 2 / n.components * n.byteLength;
    case arA:
      return e * A * 3 / n.components * n.byteLength;
    case xo:
      return e * A * 4 / n.components * n.byteLength;
    case GT:
      return e * A * 4 / n.components * n.byteLength;
    case dD:
    case hD:
      return Math.floor((e + 3) / 4) * Math.floor((A + 3) / 4) * 8;
    case fD:
    case mD:
      return Math.floor((e + 3) / 4) * Math.floor((A + 3) / 4) * 16;
    case FG:
    case GG:
      return Math.max(e, 16) * Math.max(A, 8) / 4;
    case RG:
    case xG:
      return Math.max(e, 8) * Math.max(A, 8) / 2;
    case UG:
    case jG:
    case YG:
    case TG:
      return Math.floor((e + 3) / 4) * Math.floor((A + 3) / 4) * 8;
    case JG:
    case Jb:
    case OG:
      return Math.floor((e + 3) / 4) * Math.floor((A + 3) / 4) * 16;
    case HG:
      return Math.floor((e + 3) / 4) * Math.floor((A + 3) / 4) * 16;
    case _G:
      return Math.floor((e + 4) / 5) * Math.floor((A + 3) / 4) * 16;
    case WG:
      return Math.floor((e + 4) / 5) * Math.floor((A + 4) / 5) * 16;
    case KG:
      return Math.floor((e + 5) / 6) * Math.floor((A + 4) / 5) * 16;
    case ZG:
      return Math.floor((e + 5) / 6) * Math.floor((A + 5) / 6) * 16;
    case qG:
      return Math.floor((e + 7) / 8) * Math.floor((A + 4) / 5) * 16;
    case VG:
      return Math.floor((e + 7) / 8) * Math.floor((A + 5) / 6) * 16;
    case PG:
      return Math.floor((e + 7) / 8) * Math.floor((A + 7) / 8) * 16;
    case zG:
      return Math.floor((e + 9) / 10) * Math.floor((A + 4) / 5) * 16;
    case XG:
      return Math.floor((e + 9) / 10) * Math.floor((A + 5) / 6) * 16;
    case $G:
      return Math.floor((e + 9) / 10) * Math.floor((A + 7) / 8) * 16;
    case AU:
      return Math.floor((e + 9) / 10) * Math.floor((A + 9) / 10) * 16;
    case eU:
      return Math.floor((e + 11) / 12) * Math.floor((A + 9) / 10) * 16;
    case tU:
      return Math.floor((e + 11) / 12) * Math.floor((A + 11) / 12) * 16;
    case iU:
    case nU:
    case sU:
      return Math.ceil(e / 4) * Math.ceil(A / 4) * 16;
    case aU:
    case oU:
      return Math.ceil(e / 4) * Math.ceil(A / 4) * 8;
    case Yb:
    case rU:
      return Math.ceil(e / 4) * Math.ceil(A / 4) * 16;
  }
  throw new Error(`Unable to determine texture byte length for ${t} format.`);
}
function z3A(e) {
  switch (e) {
    case Xa:
    case erA:
      return { byteLength: 1, components: 1 };
    case Bm:
    case trA:
    case ya:
      return { byteLength: 2, components: 1 };
    case kT:
    case vT:
      return { byteLength: 2, components: 4 };
    case wg:
    case NT:
    case Fo:
      return { byteLength: 4, components: 1 };
    case irA:
    case nrA:
      return { byteLength: 4, components: 3 };
  }
  throw new Error(`THREE.TextureUtils: Unknown texture type ${e}.`);
}
typeof __THREE_DEVTOOLS__ < "u" && __THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register", { detail: { revision: pT } }));
typeof window < "u" && (window.__THREE__ ? et("WARNING: Multiple instances of Three.js being imported.") : window.__THREE__ = pT);
function YrA() {
  let e = null, A = false, t = null, i = null;
  function n(s, a) {
    i = e.requestAnimationFrame(n), t(s, a);
  }
  return { start: function() {
    A !== true && t !== null && e !== null && (i = e.requestAnimationFrame(n), A = true);
  }, stop: function() {
    e !== null && e.cancelAnimationFrame(i), A = false;
  }, setAnimationLoop: function(s) {
    t = s;
  }, setContext: function(s) {
    e = s;
  } };
}
function X3A(e) {
  const A = /* @__PURE__ */ new WeakMap();
  function t(r, g) {
    const I = r.array, C = r.usage, B = I.byteLength, c = e.createBuffer();
    e.bindBuffer(g, c), e.bufferData(g, I, C), r.onUploadCallback();
    let E;
    if (I instanceof Float32Array) E = e.FLOAT;
    else if (typeof Float16Array < "u" && I instanceof Float16Array) E = e.HALF_FLOAT;
    else if (I instanceof Uint16Array) r.isFloat16BufferAttribute ? E = e.HALF_FLOAT : E = e.UNSIGNED_SHORT;
    else if (I instanceof Int16Array) E = e.SHORT;
    else if (I instanceof Uint32Array) E = e.UNSIGNED_INT;
    else if (I instanceof Int32Array) E = e.INT;
    else if (I instanceof Int8Array) E = e.BYTE;
    else if (I instanceof Uint8Array) E = e.UNSIGNED_BYTE;
    else if (I instanceof Uint8ClampedArray) E = e.UNSIGNED_BYTE;
    else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: " + I);
    return { buffer: c, type: E, bytesPerElement: I.BYTES_PER_ELEMENT, version: r.version, size: B };
  }
  function i(r, g, I) {
    const C = g.array, B = g.updateRanges;
    if (e.bindBuffer(I, r), B.length === 0) e.bufferSubData(I, 0, C);
    else {
      B.sort((E, d) => E.start - d.start);
      let c = 0;
      for (let E = 1; E < B.length; E++) {
        const d = B[c], f = B[E];
        f.start <= d.start + d.count + 1 ? d.count = Math.max(d.count, f.start + f.count - d.start) : (++c, B[c] = f);
      }
      B.length = c + 1;
      for (let E = 0, d = B.length; E < d; E++) {
        const f = B[E];
        e.bufferSubData(I, f.start * C.BYTES_PER_ELEMENT, C, f.start, f.count);
      }
      g.clearUpdateRanges();
    }
    g.onUploadCallback();
  }
  function n(r) {
    return r.isInterleavedBufferAttribute && (r = r.data), A.get(r);
  }
  function s(r) {
    r.isInterleavedBufferAttribute && (r = r.data);
    const g = A.get(r);
    g && (e.deleteBuffer(g.buffer), A.delete(r));
  }
  function a(r, g) {
    if (r.isInterleavedBufferAttribute && (r = r.data), r.isGLBufferAttribute) {
      const C = A.get(r);
      (!C || C.version < r.version) && A.set(r, { buffer: r.buffer, type: r.type, bytesPerElement: r.elementSize, version: r.version });
      return;
    }
    const I = A.get(r);
    if (I === void 0) A.set(r, t(r, g));
    else if (I.version < r.version) {
      if (I.size !== r.array.byteLength) throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");
      i(I.buffer, r, g), I.version = r.version;
    }
  }
  return { get: n, remove: s, update: a };
}
var $3A = `#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`, AZA = `#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`, eZA = `#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`, tZA = `#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`, iZA = `#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`, nZA = `#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`, sZA = `#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`, aZA = `#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`, oZA = `#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`, rZA = `#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`, gZA = `vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`, lZA = `vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`, IZA = `float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`, cZA = `#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`, CZA = `#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`, uZA = `#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`, BZA = `#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`, EZA = `#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`, QZA = `#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`, dZA = `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`, hZA = `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`, fZA = `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`, mZA = `#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`, pZA = `#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`, wZA = `#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`, yZA = `vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`, DZA = `#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`, bZA = `#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`, SZA = `#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`, MZA = `#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`, LZA = "gl_FragColor = linearToOutputTexel( gl_FragColor );", NZA = `vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`, kZA = `#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`, vZA = `#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
#endif`, RZA = `#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`, FZA = `#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`, xZA = `#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`, GZA = `#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`, UZA = `#ifdef USE_FOG
	varying float vFogDepth;
#endif`, jZA = `#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`, JZA = `#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`, YZA = `#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`, TZA = `#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`, OZA = `LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`, HZA = `varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`, _ZA = `uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`, WZA = `#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureCubeUV( envMap, envMapRotation * retroVec, roughness );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_CUBE_UV
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`, KZA = `ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`, ZZA = `varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`, qZA = `BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`, VZA = `varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`, PZA = `PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`, zZA = `uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`, XZA = `
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#ifdef USE_LIGHT_PROBES_GRID
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		irradiance += getLightProbeGridIrradiance( probeWorldPos, probeWorldNormal );
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`, $ZA = `#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`, AqA = `#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`, eqA = `#ifdef USE_LIGHT_PROBES_GRID
uniform highp sampler3D probesSH;
uniform vec3 probesMin;
uniform vec3 probesMax;
uniform vec3 probesResolution;
vec3 getLightProbeGridIrradiance( vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 resMinusOne = res - 1.0;
	vec3 probeSpacing = gridRange / resMinusOne;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.0, 1.0 );
	uvw = uvw * resMinusOne / res + 0.5 / res;
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`, tqA = `#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`, iqA = `#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`, nqA = `#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`, sqA = `#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`, aqA = `#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`, oqA = `#ifdef USE_MAP
	uniform sampler2D map;
#endif`, rqA = `#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`, gqA = `#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`, lqA = `float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`, IqA = `#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`, cqA = `#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`, CqA = `#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`, uqA = `#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`, BqA = `#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`, EqA = `#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`, QqA = `float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`, dqA = `#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`, hqA = `#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`, fqA = `#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`, mqA = `#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`, pqA = `#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`, wqA = `#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`, yqA = `#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`, DqA = `#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`, bqA = `#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`, SqA = `#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`, MqA = `vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER
	
		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	
	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`, LqA = `#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`, NqA = `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`, kqA = `#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`, vqA = `#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`, RqA = `float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`, FqA = `#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`, xqA = `#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float radius = shadowRadius * texelSize.x;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float dp = ( shadowCameraNear * ( shadowCameraFar - viewSpaceZ ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp -= shadowBias;
			#else
				float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
				dp += shadowBias;
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			vec2 sample0 = vogelDiskSample( 0, 5, phi );
			vec2 sample1 = vogelDiskSample( 1, 5, phi );
			vec2 sample2 = vogelDiskSample( 2, 5, phi );
			vec2 sample3 = vogelDiskSample( 3, 5, phi );
			vec2 sample4 = vogelDiskSample( 4, 5, phi );
			shadow = (
				texture( shadowMap, vec4( bd3D + ( tangent * sample0.x + bitangent * sample0.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample1.x + bitangent * sample1.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample2.x + bitangent * sample2.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample3.x + bitangent * sample3.y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * sample4.x + bitangent * sample4.y ) * texelSize, dp ) )
			) * 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`, GqA = `#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`, UqA = `#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`, jqA = `float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`, JqA = `#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`, YqA = `#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`, TqA = `#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`, OqA = `#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`, HqA = `float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`, _qA = `#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`, WqA = `#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`, KqA = `#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`, ZqA = `#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`, qqA = `#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`, VqA = `#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`, PqA = `#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`, zqA = `#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`, XqA = `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;
const $qA = `varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`, A8A = `uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`, e8A = `varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`, t8A = `#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`, i8A = `varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`, n8A = `uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`, s8A = `#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`, a8A = `#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`, o8A = `#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`, r8A = `#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`, g8A = `varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`, l8A = `uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`, I8A = `uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`, c8A = `uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`, C8A = `#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`, u8A = `uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`, B8A = `#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`, E8A = `#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`, Q8A = `#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`, d8A = `#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`, h8A = `#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`, f8A = `#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`, m8A = `#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`, p8A = `#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`, w8A = `#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`, y8A = `#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`, D8A = `#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`, b8A = `#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`, S8A = `uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`, M8A = `uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`, L8A = `#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`, N8A = `uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`, k8A = `uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`, v8A = `uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`, Gt = { alphahash_fragment: $3A, alphahash_pars_fragment: AZA, alphamap_fragment: eZA, alphamap_pars_fragment: tZA, alphatest_fragment: iZA, alphatest_pars_fragment: nZA, aomap_fragment: sZA, aomap_pars_fragment: aZA, batching_pars_vertex: oZA, batching_vertex: rZA, begin_vertex: gZA, beginnormal_vertex: lZA, bsdfs: IZA, iridescence_fragment: cZA, bumpmap_pars_fragment: CZA, clipping_planes_fragment: uZA, clipping_planes_pars_fragment: BZA, clipping_planes_pars_vertex: EZA, clipping_planes_vertex: QZA, color_fragment: dZA, color_pars_fragment: hZA, color_pars_vertex: fZA, color_vertex: mZA, common: pZA, cube_uv_reflection_fragment: wZA, defaultnormal_vertex: yZA, displacementmap_pars_vertex: DZA, displacementmap_vertex: bZA, emissivemap_fragment: SZA, emissivemap_pars_fragment: MZA, colorspace_fragment: LZA, colorspace_pars_fragment: NZA, envmap_fragment: kZA, envmap_common_pars_fragment: vZA, envmap_pars_fragment: RZA, envmap_pars_vertex: FZA, envmap_physical_pars_fragment: WZA, envmap_vertex: xZA, fog_vertex: GZA, fog_pars_vertex: UZA, fog_fragment: jZA, fog_pars_fragment: JZA, gradientmap_pars_fragment: YZA, lightmap_pars_fragment: TZA, lights_lambert_fragment: OZA, lights_lambert_pars_fragment: HZA, lights_pars_begin: _ZA, lights_toon_fragment: KZA, lights_toon_pars_fragment: ZZA, lights_phong_fragment: qZA, lights_phong_pars_fragment: VZA, lights_physical_fragment: PZA, lights_physical_pars_fragment: zZA, lights_fragment_begin: XZA, lights_fragment_maps: $ZA, lights_fragment_end: AqA, lightprobes_pars_fragment: eqA, logdepthbuf_fragment: tqA, logdepthbuf_pars_fragment: iqA, logdepthbuf_pars_vertex: nqA, logdepthbuf_vertex: sqA, map_fragment: aqA, map_pars_fragment: oqA, map_particle_fragment: rqA, map_particle_pars_fragment: gqA, metalnessmap_fragment: lqA, metalnessmap_pars_fragment: IqA, morphinstance_vertex: cqA, morphcolor_vertex: CqA, morphnormal_vertex: uqA, morphtarget_pars_vertex: BqA, morphtarget_vertex: EqA, normal_fragment_begin: QqA, normal_fragment_maps: dqA, normal_pars_fragment: hqA, normal_pars_vertex: fqA, normal_vertex: mqA, normalmap_pars_fragment: pqA, clearcoat_normal_fragment_begin: wqA, clearcoat_normal_fragment_maps: yqA, clearcoat_pars_fragment: DqA, iridescence_pars_fragment: bqA, opaque_fragment: SqA, packing: MqA, premultiplied_alpha_fragment: LqA, project_vertex: NqA, dithering_fragment: kqA, dithering_pars_fragment: vqA, roughnessmap_fragment: RqA, roughnessmap_pars_fragment: FqA, shadowmap_pars_fragment: xqA, shadowmap_pars_vertex: GqA, shadowmap_vertex: UqA, shadowmask_pars_fragment: jqA, skinbase_vertex: JqA, skinning_pars_vertex: YqA, skinning_vertex: TqA, skinnormal_vertex: OqA, specularmap_fragment: HqA, specularmap_pars_fragment: _qA, tonemapping_fragment: WqA, tonemapping_pars_fragment: KqA, transmission_fragment: ZqA, transmission_pars_fragment: qqA, uv_pars_fragment: VqA, uv_pars_vertex: PqA, uv_vertex: zqA, worldpos_vertex: XqA, background_vert: $qA, background_frag: A8A, backgroundCube_vert: e8A, backgroundCube_frag: t8A, cube_vert: i8A, cube_frag: n8A, depth_vert: s8A, depth_frag: a8A, distance_vert: o8A, distance_frag: r8A, equirect_vert: g8A, equirect_frag: l8A, linedashed_vert: I8A, linedashed_frag: c8A, meshbasic_vert: C8A, meshbasic_frag: u8A, meshlambert_vert: B8A, meshlambert_frag: E8A, meshmatcap_vert: Q8A, meshmatcap_frag: d8A, meshnormal_vert: h8A, meshnormal_frag: f8A, meshphong_vert: m8A, meshphong_frag: p8A, meshphysical_vert: w8A, meshphysical_frag: y8A, meshtoon_vert: D8A, meshtoon_frag: b8A, points_vert: S8A, points_frag: M8A, shadow_vert: L8A, shadow_frag: N8A, sprite_vert: k8A, sprite_frag: v8A }, Je = { common: { diffuse: { value: new tt(16777215) }, opacity: { value: 1 }, map: { value: null }, mapTransform: { value: new wt() }, alphaMap: { value: null }, alphaMapTransform: { value: new wt() }, alphaTest: { value: 0 } }, specularmap: { specularMap: { value: null }, specularMapTransform: { value: new wt() } }, envmap: { envMap: { value: null }, envMapRotation: { value: new wt() }, reflectivity: { value: 1 }, ior: { value: 1.5 }, refractionRatio: { value: 0.98 }, dfgLUT: { value: null } }, aomap: { aoMap: { value: null }, aoMapIntensity: { value: 1 }, aoMapTransform: { value: new wt() } }, lightmap: { lightMap: { value: null }, lightMapIntensity: { value: 1 }, lightMapTransform: { value: new wt() } }, bumpmap: { bumpMap: { value: null }, bumpMapTransform: { value: new wt() }, bumpScale: { value: 1 } }, normalmap: { normalMap: { value: null }, normalMapTransform: { value: new wt() }, normalScale: { value: new oe(1, 1) } }, displacementmap: { displacementMap: { value: null }, displacementMapTransform: { value: new wt() }, displacementScale: { value: 1 }, displacementBias: { value: 0 } }, emissivemap: { emissiveMap: { value: null }, emissiveMapTransform: { value: new wt() } }, metalnessmap: { metalnessMap: { value: null }, metalnessMapTransform: { value: new wt() } }, roughnessmap: { roughnessMap: { value: null }, roughnessMapTransform: { value: new wt() } }, gradientmap: { gradientMap: { value: null } }, fog: { fogDensity: { value: 25e-5 }, fogNear: { value: 1 }, fogFar: { value: 2e3 }, fogColor: { value: new tt(16777215) } }, lights: { ambientLightColor: { value: [] }, lightProbe: { value: [] }, sunLights: { value: [], properties: { direction: {}, color: {} } }, sunLightShadows: { value: [], properties: { shadowIntensity: 1, shadowBias: {}, shadowNormalBias: {}, shadowRadius: {}, shadowMapSize: {} } }, sunShadowMatrix: { value: [] }, sunShadowCascade: { value: [] }, directionalLights: { value: [], properties: { direction: {}, color: {} } }, directionalLightShadows: { value: [], properties: { shadowIntensity: 1, shadowBias: {}, shadowNormalBias: {}, shadowRadius: {}, shadowMapSize: {} } }, directionalShadowMatrix: { value: [] }, spotLights: { value: [], properties: { color: {}, position: {}, direction: {}, distance: {}, coneCos: {}, penumbraCos: {}, decay: {} } }, spotLightShadows: { value: [], properties: { shadowIntensity: 1, shadowBias: {}, shadowNormalBias: {}, shadowRadius: {}, shadowMapSize: {} } }, spotLightMap: { value: [] }, spotLightMatrix: { value: [] }, pointLights: { value: [], properties: { color: {}, position: {}, decay: {}, distance: {} } }, pointLightShadows: { value: [], properties: { shadowIntensity: 1, shadowBias: {}, shadowNormalBias: {}, shadowRadius: {}, shadowMapSize: {}, shadowCameraNear: {}, shadowCameraFar: {} } }, pointShadowMatrix: { value: [] }, hemisphereLights: { value: [], properties: { direction: {}, skyColor: {}, groundColor: {} } }, rectAreaLights: { value: [], properties: { color: {}, position: {}, width: {}, height: {} } }, ltc_1: { value: null }, ltc_2: { value: null }, probesSH: { value: null }, probesMin: { value: new uA() }, probesMax: { value: new uA() }, probesResolution: { value: new uA() } }, points: { diffuse: { value: new tt(16777215) }, opacity: { value: 1 }, size: { value: 1 }, scale: { value: 1 }, map: { value: null }, alphaMap: { value: null }, alphaMapTransform: { value: new wt() }, alphaTest: { value: 0 }, uvTransform: { value: new wt() } }, sprite: { diffuse: { value: new tt(16777215) }, opacity: { value: 1 }, center: { value: new oe(0.5, 0.5) }, rotation: { value: 0 }, map: { value: null }, mapTransform: { value: new wt() }, alphaMap: { value: null }, alphaMapTransform: { value: new wt() }, alphaTest: { value: 0 } } }, Ig = { basic: { uniforms: Ks([Je.common, Je.specularmap, Je.envmap, Je.aomap, Je.lightmap, Je.fog]), vertexShader: Gt.meshbasic_vert, fragmentShader: Gt.meshbasic_frag }, lambert: { uniforms: Ks([Je.common, Je.specularmap, Je.envmap, Je.aomap, Je.lightmap, Je.emissivemap, Je.bumpmap, Je.normalmap, Je.displacementmap, Je.fog, Je.lights, { emissive: { value: new tt(0) }, envMapIntensity: { value: 1 } }]), vertexShader: Gt.meshlambert_vert, fragmentShader: Gt.meshlambert_frag }, phong: { uniforms: Ks([Je.common, Je.specularmap, Je.envmap, Je.aomap, Je.lightmap, Je.emissivemap, Je.bumpmap, Je.normalmap, Je.displacementmap, Je.fog, Je.lights, { emissive: { value: new tt(0) }, specular: { value: new tt(1118481) }, shininess: { value: 30 }, envMapIntensity: { value: 1 } }]), vertexShader: Gt.meshphong_vert, fragmentShader: Gt.meshphong_frag }, standard: { uniforms: Ks([Je.common, Je.envmap, Je.aomap, Je.lightmap, Je.emissivemap, Je.bumpmap, Je.normalmap, Je.displacementmap, Je.roughnessmap, Je.metalnessmap, Je.fog, Je.lights, { emissive: { value: new tt(0) }, roughness: { value: 1 }, metalness: { value: 0 }, envMapIntensity: { value: 1 } }]), vertexShader: Gt.meshphysical_vert, fragmentShader: Gt.meshphysical_frag }, toon: { uniforms: Ks([Je.common, Je.aomap, Je.lightmap, Je.emissivemap, Je.bumpmap, Je.normalmap, Je.displacementmap, Je.gradientmap, Je.fog, Je.lights, { emissive: { value: new tt(0) } }]), vertexShader: Gt.meshtoon_vert, fragmentShader: Gt.meshtoon_frag }, matcap: { uniforms: Ks([Je.common, Je.bumpmap, Je.normalmap, Je.displacementmap, Je.fog, { matcap: { value: null } }]), vertexShader: Gt.meshmatcap_vert, fragmentShader: Gt.meshmatcap_frag }, points: { uniforms: Ks([Je.points, Je.fog]), vertexShader: Gt.points_vert, fragmentShader: Gt.points_frag }, dashed: { uniforms: Ks([Je.common, Je.fog, { scale: { value: 1 }, dashSize: { value: 1 }, totalSize: { value: 2 } }]), vertexShader: Gt.linedashed_vert, fragmentShader: Gt.linedashed_frag }, depth: { uniforms: Ks([Je.common, Je.displacementmap]), vertexShader: Gt.depth_vert, fragmentShader: Gt.depth_frag }, normal: { uniforms: Ks([Je.common, Je.bumpmap, Je.normalmap, Je.displacementmap, { opacity: { value: 1 } }]), vertexShader: Gt.meshnormal_vert, fragmentShader: Gt.meshnormal_frag }, sprite: { uniforms: Ks([Je.sprite, Je.fog]), vertexShader: Gt.sprite_vert, fragmentShader: Gt.sprite_frag }, background: { uniforms: { uvTransform: { value: new wt() }, t2D: { value: null }, backgroundIntensity: { value: 1 } }, vertexShader: Gt.background_vert, fragmentShader: Gt.background_frag }, backgroundCube: { uniforms: { envMap: { value: null }, backgroundBlurriness: { value: 0 }, backgroundIntensity: { value: 1 }, backgroundRotation: { value: new wt() } }, vertexShader: Gt.backgroundCube_vert, fragmentShader: Gt.backgroundCube_frag }, cube: { uniforms: { tCube: { value: null }, tFlip: { value: -1 }, opacity: { value: 1 } }, vertexShader: Gt.cube_vert, fragmentShader: Gt.cube_frag }, equirect: { uniforms: { tEquirect: { value: null } }, vertexShader: Gt.equirect_vert, fragmentShader: Gt.equirect_frag }, distance: { uniforms: Ks([Je.common, Je.displacementmap, { referencePosition: { value: new uA() }, nearDistance: { value: 1 }, farDistance: { value: 1e3 } }]), vertexShader: Gt.distance_vert, fragmentShader: Gt.distance_frag }, shadow: { uniforms: Ks([Je.lights, Je.fog, { color: { value: new tt(0) }, opacity: { value: 1 } }]), vertexShader: Gt.shadow_vert, fragmentShader: Gt.shadow_frag } };
Ig.physical = { uniforms: Ks([Ig.standard.uniforms, { clearcoat: { value: 0 }, clearcoatMap: { value: null }, clearcoatMapTransform: { value: new wt() }, clearcoatNormalMap: { value: null }, clearcoatNormalMapTransform: { value: new wt() }, clearcoatNormalScale: { value: new oe(1, 1) }, clearcoatRoughness: { value: 0 }, clearcoatRoughnessMap: { value: null }, clearcoatRoughnessMapTransform: { value: new wt() }, dispersion: { value: 0 }, retroreflectivity: { value: 0 }, iridescence: { value: 0 }, iridescenceMap: { value: null }, iridescenceMapTransform: { value: new wt() }, iridescenceIOR: { value: 1.3 }, iridescenceThicknessMinimum: { value: 100 }, iridescenceThicknessMaximum: { value: 400 }, iridescenceThicknessMap: { value: null }, iridescenceThicknessMapTransform: { value: new wt() }, sheen: { value: 0 }, sheenColor: { value: new tt(0) }, sheenColorMap: { value: null }, sheenColorMapTransform: { value: new wt() }, sheenRoughness: { value: 1 }, sheenRoughnessMap: { value: null }, sheenRoughnessMapTransform: { value: new wt() }, transmission: { value: 0 }, transmissionMap: { value: null }, transmissionMapTransform: { value: new wt() }, transmissionSamplerSize: { value: new oe() }, transmissionSamplerMap: { value: null }, thickness: { value: 0 }, thicknessMap: { value: null }, thicknessMapTransform: { value: new wt() }, attenuationDistance: { value: 0 }, attenuationColor: { value: new tt(0) }, specularColor: { value: new tt(1, 1, 1) }, specularColorMap: { value: null }, specularColorMapTransform: { value: new wt() }, specularIntensity: { value: 1 }, specularIntensityMap: { value: null }, specularIntensityMapTransform: { value: new wt() }, anisotropyVector: { value: new oe() }, anisotropyMap: { value: null }, anisotropyMapTransform: { value: new wt() } }]), vertexShader: Gt.meshphysical_vert, fragmentShader: Gt.meshphysical_frag };
const Yy = { r: 0, b: 0, g: 0 }, R8A = new Qt(), TrA = new wt();
TrA.set(-1, 0, 0, 0, 1, 0, 0, 0, 1);
function F8A(e, A, t, i, n, s) {
  const a = new tt(0);
  let r = n === true ? 0 : 1, g, I, C = null, B = 0, c = null;
  function E(y) {
    let S = y.isScene === true ? y.background : null;
    if (S && S.isTexture) {
      const b = y.backgroundBlurriness > 0;
      S = A.get(S, b);
    }
    return S;
  }
  function d(y) {
    let S = false;
    const b = E(y);
    b === null ? m(a, r) : b && b.isColor && (m(b, 1), S = true);
    const L = e.xr.getEnvironmentBlendMode();
    L === "additive" ? t.buffers.color.setClear(0, 0, 0, 1, s) : L === "alpha-blend" && t.buffers.color.setClear(0, 0, 0, 0, s), (e.autoClear || S) && (t.buffers.depth.setTest(true), t.buffers.depth.setMask(true), t.buffers.color.setMask(true), e.clear(e.autoClearColor, e.autoClearDepth, e.autoClearStencil));
  }
  function f(y, S) {
    const b = E(S);
    b && (b.isCubeTexture || b.mapping === pM) ? (I === void 0 && (I = new ue(new Ji(1, 1, 1), new Ls({ name: "BackgroundCubeMaterial", uniforms: BQ(Ig.backgroundCube.uniforms), vertexShader: Ig.backgroundCube.vertexShader, fragmentShader: Ig.backgroundCube.fragmentShader, side: hs, depthTest: false, depthWrite: false, fog: false, allowOverride: false })), I.geometry.deleteAttribute("normal"), I.geometry.deleteAttribute("uv"), I.onBeforeRender = function(L, x, J) {
      this.matrixWorld.copyPosition(J.matrixWorld);
    }, Object.defineProperty(I.material, "envMap", { get: function() {
      return this.uniforms.envMap.value;
    } }), i.update(I)), I.material.uniforms.envMap.value = b, I.material.uniforms.backgroundBlurriness.value = S.backgroundBlurriness, I.material.uniforms.backgroundIntensity.value = S.backgroundIntensity, I.material.uniforms.backgroundRotation.value.setFromMatrix4(R8A.makeRotationFromEuler(S.backgroundRotation)).transpose(), b.isCubeTexture && b.isRenderTargetTexture === false && I.material.uniforms.backgroundRotation.value.premultiply(TrA), I.material.toneMapped = Ht.getTransfer(b.colorSpace) !== ci, (C !== b || B !== b.version || c !== e.toneMapping) && (I.material.needsUpdate = true, C = b, B = b.version, c = e.toneMapping), I.layers.enableAll(), y.unshift(I, I.geometry, I.material, 0, 0, null)) : b && b.isTexture && (g === void 0 && (g = new ue(new Mi(2, 2), new Ls({ name: "BackgroundMaterial", uniforms: BQ(Ig.background.uniforms), vertexShader: Ig.background.vertexShader, fragmentShader: Ig.background.fragmentShader, side: Bc, depthTest: false, depthWrite: false, fog: false, allowOverride: false })), g.geometry.deleteAttribute("normal"), Object.defineProperty(g.material, "map", { get: function() {
      return this.uniforms.t2D.value;
    } }), i.update(g)), g.material.uniforms.t2D.value = b, g.material.uniforms.backgroundIntensity.value = S.backgroundIntensity, g.material.toneMapped = Ht.getTransfer(b.colorSpace) !== ci, b.matrixAutoUpdate === true && b.updateMatrix(), g.material.uniforms.uvTransform.value.copy(b.matrix), (C !== b || B !== b.version || c !== e.toneMapping) && (g.material.needsUpdate = true, C = b, B = b.version, c = e.toneMapping), g.layers.enableAll(), y.unshift(g, g.geometry, g.material, 0, 0, null));
  }
  function m(y, S) {
    y.getRGB(Yy, krA(e)), t.buffers.color.setClear(Yy.r, Yy.g, Yy.b, S, s);
  }
  function p() {
    I !== void 0 && (I.geometry.dispose(), I.material.dispose(), I = void 0), g !== void 0 && (g.geometry.dispose(), g.material.dispose(), g = void 0);
  }
  return { getClearColor: function() {
    return a;
  }, setClearColor: function(y, S = 1) {
    a.set(y), r = S, m(a, r);
  }, getClearAlpha: function() {
    return r;
  }, setClearAlpha: function(y) {
    r = y, m(a, r);
  }, render: d, addToRenderList: f, dispose: p };
}
function x8A(e, A) {
  const t = e.getParameter(e.MAX_VERTEX_ATTRIBS), i = {}, n = c(null);
  let s = n, a = false;
  function r(P, z, q, H, W) {
    let _ = false;
    const nA = B(P, H, q, z);
    s !== nA && (s = nA, I(s.object)), _ = E(P, H, q, W), _ && d(P, H, q, W), W !== null && A.update(W, e.ELEMENT_ARRAY_BUFFER), (_ || a) && (a = false, b(P, z, q, H), W !== null && e.bindBuffer(e.ELEMENT_ARRAY_BUFFER, A.get(W).buffer));
  }
  function g() {
    return e.createVertexArray();
  }
  function I(P) {
    return e.bindVertexArray(P);
  }
  function C(P) {
    return e.deleteVertexArray(P);
  }
  function B(P, z, q, H) {
    const W = H.wireframe === true;
    let _ = i[z.id];
    _ === void 0 && (_ = {}, i[z.id] = _);
    const nA = P.isInstancedMesh === true ? P.id : 0;
    let rA = _[nA];
    rA === void 0 && (rA = {}, _[nA] = rA);
    let CA = rA[q.id];
    CA === void 0 && (CA = {}, rA[q.id] = CA);
    let BA = CA[W];
    return BA === void 0 && (BA = c(g()), CA[W] = BA), BA;
  }
  function c(P) {
    const z = [], q = [], H = [];
    for (let W = 0; W < t; W++) z[W] = 0, q[W] = 0, H[W] = 0;
    return { geometry: null, program: null, wireframe: false, newAttributes: z, enabledAttributes: q, attributeDivisors: H, object: P, attributes: {}, index: null };
  }
  function E(P, z, q, H) {
    const W = s.attributes, _ = z.attributes;
    let nA = 0;
    const rA = q.getAttributes();
    for (const CA in rA) if (rA[CA].location >= 0) {
      const hA = W[CA];
      let mA = _[CA];
      if (mA === void 0 && (CA === "instanceMatrix" && P.instanceMatrix && (mA = P.instanceMatrix), CA === "instanceColor" && P.instanceColor && (mA = P.instanceColor)), hA === void 0 || hA.attribute !== mA || mA && hA.data !== mA.data) return true;
      nA++;
    }
    return s.attributesNum !== nA || s.index !== H;
  }
  function d(P, z, q, H) {
    const W = {}, _ = z.attributes;
    let nA = 0;
    const rA = q.getAttributes();
    for (const CA in rA) if (rA[CA].location >= 0) {
      let hA = _[CA];
      hA === void 0 && (CA === "instanceMatrix" && P.instanceMatrix && (hA = P.instanceMatrix), CA === "instanceColor" && P.instanceColor && (hA = P.instanceColor));
      const mA = {};
      mA.attribute = hA, hA && hA.data && (mA.data = hA.data), W[CA] = mA, nA++;
    }
    s.attributes = W, s.attributesNum = nA, s.index = H;
  }
  function f() {
    const P = s.newAttributes;
    for (let z = 0, q = P.length; z < q; z++) P[z] = 0;
  }
  function m(P) {
    p(P, 0);
  }
  function p(P, z) {
    const q = s.newAttributes, H = s.enabledAttributes, W = s.attributeDivisors;
    q[P] = 1, H[P] === 0 && (e.enableVertexAttribArray(P), H[P] = 1), W[P] !== z && (e.vertexAttribDivisor(P, z), W[P] = z);
  }
  function y() {
    const P = s.newAttributes, z = s.enabledAttributes;
    for (let q = 0, H = z.length; q < H; q++) z[q] !== P[q] && (e.disableVertexAttribArray(q), z[q] = 0);
  }
  function S(P, z, q, H, W, _, nA) {
    nA === true ? e.vertexAttribIPointer(P, z, q, W, _) : e.vertexAttribPointer(P, z, q, H, W, _);
  }
  function b(P, z, q, H) {
    f();
    const W = H.attributes, _ = q.getAttributes(), nA = z.defaultAttributeValues;
    for (const rA in _) {
      const CA = _[rA];
      if (CA.location >= 0) {
        let BA = W[rA];
        if (BA === void 0 && (rA === "instanceMatrix" && P.instanceMatrix && (BA = P.instanceMatrix), rA === "instanceColor" && P.instanceColor && (BA = P.instanceColor)), BA !== void 0) {
          const hA = BA.normalized, mA = BA.itemSize, IA = A.get(BA);
          if (IA === void 0) continue;
          const V = IA.buffer, EA = IA.type, cA = IA.bytesPerElement, aA = EA === e.INT || EA === e.UNSIGNED_INT || BA.gpuType === NT;
          if (BA.isInterleavedBufferAttribute) {
            const dA = BA.data, xA = dA.stride, te = BA.offset;
            if (dA.isInstancedInterleavedBuffer) {
              for (let vA = 0; vA < CA.locationSize; vA++) p(CA.location + vA, dA.meshPerAttribute);
              P.isInstancedMesh !== true && H._maxInstanceCount === void 0 && (H._maxInstanceCount = dA.meshPerAttribute * dA.count);
            } else for (let vA = 0; vA < CA.locationSize; vA++) m(CA.location + vA);
            e.bindBuffer(e.ARRAY_BUFFER, V);
            for (let vA = 0; vA < CA.locationSize; vA++) S(CA.location + vA, mA / CA.locationSize, EA, hA, xA * cA, (te + mA / CA.locationSize * vA) * cA, aA);
          } else {
            if (BA.isInstancedBufferAttribute) {
              for (let dA = 0; dA < CA.locationSize; dA++) p(CA.location + dA, BA.meshPerAttribute);
              P.isInstancedMesh !== true && H._maxInstanceCount === void 0 && (H._maxInstanceCount = BA.meshPerAttribute * BA.count);
            } else for (let dA = 0; dA < CA.locationSize; dA++) m(CA.location + dA);
            e.bindBuffer(e.ARRAY_BUFFER, V);
            for (let dA = 0; dA < CA.locationSize; dA++) S(CA.location + dA, mA / CA.locationSize, EA, hA, mA * cA, mA / CA.locationSize * dA * cA, aA);
          }
        } else if (nA !== void 0) {
          const hA = nA[rA];
          if (hA !== void 0) switch (hA.length) {
            case 2:
              e.vertexAttrib2fv(CA.location, hA);
              break;
            case 3:
              e.vertexAttrib3fv(CA.location, hA);
              break;
            case 4:
              e.vertexAttrib4fv(CA.location, hA);
              break;
            default:
              e.vertexAttrib1fv(CA.location, hA);
          }
        }
      }
    }
    y();
  }
  function L() {
    Y();
    for (const P in i) {
      const z = i[P];
      for (const q in z) {
        const H = z[q];
        for (const W in H) {
          const _ = H[W];
          for (const nA in _) C(_[nA].object), delete _[nA];
          delete H[W];
        }
      }
      delete i[P];
    }
  }
  function x(P) {
    if (i[P.id] === void 0) return;
    const z = i[P.id];
    for (const q in z) {
      const H = z[q];
      for (const W in H) {
        const _ = H[W];
        for (const nA in _) C(_[nA].object), delete _[nA];
        delete H[W];
      }
    }
    delete i[P.id];
  }
  function J(P) {
    for (const z in i) {
      const q = i[z];
      for (const H in q) {
        const W = q[H];
        if (W[P.id] === void 0) continue;
        const _ = W[P.id];
        for (const nA in _) C(_[nA].object), delete _[nA];
        delete W[P.id];
      }
    }
  }
  function R(P) {
    for (const z in i) {
      const q = i[z], H = P.isInstancedMesh === true ? P.id : 0, W = q[H];
      if (W !== void 0) {
        for (const _ in W) {
          const nA = W[_];
          for (const rA in nA) C(nA[rA].object), delete nA[rA];
          delete W[_];
        }
        delete q[H], Object.keys(q).length === 0 && delete i[z];
      }
    }
  }
  function Y() {
    O(), a = true, s !== n && (s = n, I(s.object));
  }
  function O() {
    n.geometry = null, n.program = null, n.wireframe = false;
  }
  return { setup: r, reset: Y, resetDefaultState: O, dispose: L, releaseStatesOfGeometry: x, releaseStatesOfObject: R, releaseStatesOfProgram: J, initAttributes: f, enableAttribute: m, disableUnusedAttributes: y };
}
function G8A(e, A, t) {
  let i;
  function n(g) {
    i = g;
  }
  function s(g, I) {
    e.drawArrays(i, g, I), t.update(I, i, 1);
  }
  function a(g, I, C) {
    C !== 0 && (e.drawArraysInstanced(i, g, I, C), t.update(I, i, C));
  }
  function r(g, I, C) {
    if (C === 0) return;
    A.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i, g, 0, I, 0, C);
    let c = 0;
    for (let E = 0; E < C; E++) c += I[E];
    t.update(c, i, 1);
  }
  this.setMode = n, this.render = s, this.renderInstances = a, this.renderMultiDraw = r;
}
function U8A(e, A, t, i) {
  let n;
  function s() {
    if (n !== void 0) return n;
    if (A.has("EXT_texture_filter_anisotropic") === true) {
      const J = A.get("EXT_texture_filter_anisotropic");
      n = e.getParameter(J.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
    } else n = 0;
    return n;
  }
  function a(J) {
    return !(J !== xo && i.convert(J) !== e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT));
  }
  function r(J) {
    const R = J === ya && (A.has("EXT_color_buffer_half_float") || A.has("EXT_color_buffer_float"));
    return !(J !== Xa && J !== Fo && !R && i.convert(J) !== e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE));
  }
  function g(J) {
    if (J === "highp") {
      if (e.getShaderPrecisionFormat(e.VERTEX_SHADER, e.HIGH_FLOAT).precision > 0 && e.getShaderPrecisionFormat(e.FRAGMENT_SHADER, e.HIGH_FLOAT).precision > 0) return "highp";
      J = "mediump";
    }
    return J === "mediump" && e.getShaderPrecisionFormat(e.VERTEX_SHADER, e.MEDIUM_FLOAT).precision > 0 && e.getShaderPrecisionFormat(e.FRAGMENT_SHADER, e.MEDIUM_FLOAT).precision > 0 ? "mediump" : "lowp";
  }
  let I = t.precision !== void 0 ? t.precision : "highp";
  const C = g(I);
  C !== I && (et("WebGLRenderer:", I, "not supported, using", C, "instead."), I = C);
  const B = t.logarithmicDepthBuffer === true, c = t.reversedDepthBuffer === true && A.has("EXT_clip_control");
  t.reversedDepthBuffer === true && c === false && et("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer.");
  const E = e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS), d = e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS), f = e.getParameter(e.MAX_TEXTURE_SIZE), m = e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE), p = e.getParameter(e.MAX_VERTEX_ATTRIBS), y = e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS), S = e.getParameter(e.MAX_VARYING_VECTORS), b = e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS), L = e.getParameter(e.MAX_SAMPLES), x = e.getParameter(e.SAMPLES);
  return { isWebGL2: true, getMaxAnisotropy: s, getMaxPrecision: g, textureFormatReadable: a, textureTypeReadable: r, precision: I, logarithmicDepthBuffer: B, reversedDepthBuffer: c, maxTextures: E, maxVertexTextures: d, maxTextureSize: f, maxCubemapSize: m, maxAttributes: p, maxVertexUniforms: y, maxVaryings: S, maxFragmentUniforms: b, maxSamples: L, samples: x };
}
function j8A(e) {
  const A = this;
  let t = null, i = 0, n = false, s = false;
  const a = new lg(), r = new wt(), g = { value: null, needsUpdate: false };
  this.uniform = g, this.numPlanes = 0, this.numIntersection = 0, this.init = function(B, c) {
    const E = B.length !== 0 || c || i !== 0 || n;
    return n = c, i = B.length, E;
  }, this.beginShadows = function() {
    s = true, C(null);
  }, this.endShadows = function() {
    s = false;
  }, this.setGlobalState = function(B, c) {
    t = C(B, c, 0);
  }, this.setState = function(B, c, E) {
    const d = B.clippingPlanes, f = B.clipIntersection, m = B.clipShadows, p = e.get(B);
    if (!n || d === null || d.length === 0 || s && !m) s ? C(null) : I();
    else {
      const y = s ? 0 : i, S = y * 4;
      let b = p.clippingState || null;
      g.value = b, b = C(d, c, S, E);
      for (let L = 0; L !== S; ++L) b[L] = t[L];
      p.clippingState = b, this.numIntersection = f ? this.numPlanes : 0, this.numPlanes += y;
    }
  };
  function I() {
    g.value !== t && (g.value = t, g.needsUpdate = i > 0), A.numPlanes = i, A.numIntersection = 0;
  }
  function C(B, c, E, d) {
    const f = B !== null ? B.length : 0;
    let m = null;
    if (f !== 0) {
      if (m = g.value, d !== true || m === null) {
        const p = E + f * 4, y = c.matrixWorldInverse;
        r.getNormalMatrix(y), (m === null || m.length < p) && (m = new Float32Array(p));
        for (let S = 0, b = E; S !== f; ++S, b += 4) a.copy(B[S]).applyMatrix4(y, r), a.normal.toArray(m, b), m[b + 3] = a.constant;
      }
      g.value = m, g.needsUpdate = true;
    }
    return A.numPlanes = f, A.numIntersection = 0, m;
  }
}
const fE = 4, J8A = 6, Y8A = 20, T8A = 256, Jh = new wp(), jP = new tt();
let qR = null, VR = 0, PR = 0, zR = false;
const O8A = new uA(), EC = new uA();
class Pb {
  constructor(A) {
    this._renderer = A, this._pingPongRenderTarget = null, this._lodMax = 0, this._cubeSize = 0, this._sizeLods = [], this._lodMeshes = [], this._backgroundBox = null, this._cubemapMaterial = null, this._equirectMaterial = null, this._blurMaterial = null, this._ggxMaterial = null;
  }
  fromScene(A, t = 0, i = 0.1, n = 100, s = {}) {
    const { size: a = 256, position: r = O8A } = s;
    qR = this._renderer.getRenderTarget(), VR = this._renderer.getActiveCubeFace(), PR = this._renderer.getActiveMipmapLevel(), zR = this._renderer.xr.enabled, this._renderer.xr.enabled = false, this._setSize(a);
    const g = this._allocateTargets();
    return g.depthBuffer = true, this._sceneToCubeUV(A, i, n, g, r), t > 0 && this._blur(g, 0, 0, t), this._applyPMREM(g), this._cleanup(g), g;
  }
  fromEquirectangular(A, t = null) {
    return this._fromTexture(A, t);
  }
  fromCubemap(A, t = null) {
    return this._fromTexture(A, t);
  }
  compileCubemapShader() {
    this._cubemapMaterial === null && (this._cubemapMaterial = TP(), this._compileMaterial(this._cubemapMaterial));
  }
  compileEquirectangularShader() {
    this._equirectMaterial === null && (this._equirectMaterial = YP(), this._compileMaterial(this._equirectMaterial));
  }
  dispose() {
    this._dispose(), this._cubemapMaterial !== null && this._cubemapMaterial.dispose(), this._equirectMaterial !== null && this._equirectMaterial.dispose(), this._backgroundBox !== null && (this._backgroundBox.geometry.dispose(), this._backgroundBox.material.dispose());
  }
  _setSize(A) {
    this._lodMax = Math.floor(Math.log2(A)), this._cubeSize = Math.pow(2, this._lodMax);
  }
  _dispose() {
    this._blurMaterial !== null && this._blurMaterial.dispose(), this._ggxMaterial !== null && this._ggxMaterial.dispose(), this._pingPongRenderTarget !== null && this._pingPongRenderTarget.dispose();
    for (let A = 0; A < this._lodMeshes.length; A++) this._lodMeshes[A].geometry.dispose();
  }
  _cleanup(A) {
    this._renderer.setRenderTarget(qR, VR, PR), this._renderer.xr.enabled = zR, A.scissorTest = false, nE(A, 0, 0, A.width, A.height);
  }
  _fromTexture(A, t) {
    A.mapping === VC || A.mapping === cQ ? this._setSize(A.image.length === 0 ? 16 : A.image[0].width || A.image[0].image.width) : this._setSize(A.image.width / 4), qR = this._renderer.getRenderTarget(), VR = this._renderer.getActiveCubeFace(), PR = this._renderer.getActiveMipmapLevel(), zR = this._renderer.xr.enabled, this._renderer.xr.enabled = false;
    const i = t || this._allocateTargets();
    return this._textureToCubeUV(A, i), this._applyPMREM(i), this._cleanup(i), i;
  }
  _allocateTargets() {
    const A = 3 * Math.max(this._cubeSize, 112), t = 4 * this._cubeSize, i = { magFilter: Un, minFilter: Un, generateMipmaps: false, type: ya, format: xo, colorSpace: lo, depthBuffer: false }, n = JP(A, t, i);
    if (this._pingPongRenderTarget === null || this._pingPongRenderTarget.width !== A || this._pingPongRenderTarget.height !== t) {
      this._pingPongRenderTarget !== null && this._dispose(), this._pingPongRenderTarget = JP(A, t, i);
      const { _lodMax: s } = this;
      ({ lodMeshes: this._lodMeshes, sizeLods: this._sizeLods } = H8A(s)), this._blurMaterial = W8A(s, A, t), this._ggxMaterial = _8A(s, A, t);
    }
    return n;
  }
  _compileMaterial(A) {
    const t = new ue(new ui(), A);
    this._renderer.compile(t, Jh);
  }
  _sceneToCubeUV(A, t, i, n, s) {
    const g = new us(90, 1, t, i), I = [1, -1, 1, 1, 1, 1], C = [1, 1, 1, -1, -1, -1], B = this._renderer, c = B.autoClear, E = B.toneMapping;
    B.getClearColor(jP), B.toneMapping = dg, B.autoClear = false, B.state.buffers.depth.getReversed() && (B.setRenderTarget(n), B.clearDepth(), B.setRenderTarget(null)), this._backgroundBox === null && (this._backgroundBox = new ue(new Ji(), new an({ name: "PMREM.Background", side: hs, depthWrite: false, depthTest: false })));
    const f = this._backgroundBox, m = f.material;
    let p = false;
    const y = A.background;
    y ? y.isColor && (m.color.copy(y), A.background = null, p = true) : (m.color.copy(jP), p = true);
    for (let S = 0; S < 6; S++) {
      const b = S % 3;
      b === 0 ? (g.up.set(0, I[S], 0), g.position.set(s.x, s.y, s.z), g.lookAt(s.x + C[S], s.y, s.z)) : b === 1 ? (g.up.set(0, 0, I[S]), g.position.set(s.x, s.y, s.z), g.lookAt(s.x, s.y + C[S], s.z)) : (g.up.set(0, I[S], 0), g.position.set(s.x, s.y, s.z), g.lookAt(s.x, s.y, s.z + C[S]));
      const L = this._cubeSize;
      nE(n, b * L, S > 2 ? L : 0, L, L), B.setRenderTarget(n), p && B.render(f, g), B.render(A, g);
    }
    B.toneMapping = E, B.autoClear = c, A.background = y;
  }
  _textureToCubeUV(A, t) {
    const i = this._renderer, n = A.mapping === VC || A.mapping === cQ;
    n ? (this._cubemapMaterial === null && (this._cubemapMaterial = TP()), this._cubemapMaterial.uniforms.flipEnvMap.value = A.isRenderTargetTexture === false ? -1 : 1) : this._equirectMaterial === null && (this._equirectMaterial = YP());
    const s = n ? this._cubemapMaterial : this._equirectMaterial, a = this._lodMeshes[0];
    a.material = s;
    const r = s.uniforms;
    r.envMap.value = A;
    const g = this._cubeSize;
    nE(t, 0, 0, 3 * g, 2 * g), i.setRenderTarget(t), i.render(a, Jh);
  }
  _applyPMREM(A) {
    const t = this._renderer, i = t.autoClear;
    t.autoClear = false;
    const n = this._lodMeshes.length;
    for (let s = 1; s < n; s++) this._applyGGXFilter(A, s - 1, s);
    t.autoClear = i;
  }
  _applyGGXFilter(A, t, i) {
    const n = this._renderer, s = this._pingPongRenderTarget, a = this._ggxMaterial, r = this._lodMeshes[i];
    r.material = a;
    const g = a.uniforms, I = i / (this._lodMeshes.length - 1), C = t / (this._lodMeshes.length - 1), B = Math.sqrt(I * I - C * C), c = I * 1.25, E = B * c, { _lodMax: d } = this, f = this._sizeLods[i], m = 3 * f * (i > d - fE ? i - d + fE : 0), p = 4 * (this._cubeSize - f);
    g.envMap.value = A.texture, g.roughness.value = E, g.mipInt.value = d - t, nE(s, m, p, 3 * f, 2 * f), n.setRenderTarget(s), n.render(r, Jh), g.envMap.value = s.texture, g.roughness.value = 0, g.mipInt.value = d - i, nE(A, m, p, 3 * f, 2 * f), n.setRenderTarget(A), n.render(r, Jh);
  }
  _blur(A, t, i, n) {
    const s = this._pingPongRenderTarget, a = Math.min(n, Math.PI) / Math.SQRT2;
    this._blurPass(A, s, t, i, a), this._blurPass(s, A, i, i, a);
  }
  _blurPass(A, t, i, n, s) {
    const a = this._renderer, r = this._blurMaterial, g = this._lodMeshes[n];
    g.material = r;
    const I = r.uniforms;
    I.envMap.value = A.texture, I.sigma.value = s, I.mipInt.value = this._lodMax - i;
    const C = this._sizeLods[n], B = 3 * C * (n > this._lodMax - fE ? n - this._lodMax + fE : 0), c = 4 * (this._cubeSize - C);
    nE(t, B, c, 3 * C, 2 * C), a.setRenderTarget(t), a.render(g, Jh);
  }
}
function H8A(e) {
  const A = [], t = [];
  let i = e;
  const n = e - fE + 1 + J8A;
  for (let s = 0; s < n; s++) {
    const a = Math.pow(2, i);
    A.push(a);
    const r = 1 / (a - 2), g = -r, I = 1 + r, C = [g, g, I, g, I, I, g, g, I, I, g, I], B = 6, c = 6, E = 3, d = new Float32Array(E * c * B), f = new Float32Array(E * c * B);
    for (let p = 0; p < B; p++) {
      const y = p % 3 * 2 / 3 - 1, S = p > 2 ? 0 : -1, b = [y, S, 0, y + 2 / 3, S, 0, y + 2 / 3, S + 1, 0, y, S, 0, y + 2 / 3, S + 1, 0, y, S + 1, 0];
      d.set(b, E * c * p);
      for (let L = 0; L < c; L++) {
        const x = C[L * 2] * 2 - 1, J = C[L * 2 + 1] * 2 - 1;
        p === 0 ? EC.set(1, J, x) : p === 1 ? EC.set(-x, 1, -J) : p === 2 ? EC.set(-x, J, 1) : p === 3 ? EC.set(-1, J, -x) : p === 4 ? EC.set(-x, -1, J) : EC.set(x, J, -1), EC.toArray(f, (p * c + L) * E);
      }
    }
    const m = new ui();
    m.setAttribute("position", new Da(d, E)), m.setAttribute("outputDirection", new Da(f, E)), t.push(new ue(m, null)), i > fE && i--;
  }
  return { lodMeshes: t, sizeLods: A };
}
function JP(e, A, t) {
  const i = new Ps(e, A, t);
  return i.texture.mapping = pM, i.texture.name = "PMREM.cubeUv", i.scissorTest = true, i;
}
function nE(e, A, t, i, n) {
  e.viewport.set(A, t, i, n), e.scissor.set(A, t, i, n);
}
function _8A(e, A, t) {
  return new Ls({ name: "PMREMGGXConvolution", defines: { GGX_SAMPLES: T8A, CUBEUV_TEXEL_WIDTH: 1 / A, CUBEUV_TEXEL_HEIGHT: 1 / t, CUBEUV_MAX_MIP: `${e}.0` }, uniforms: { envMap: { value: null }, roughness: { value: 0 }, mipInt: { value: 0 } }, vertexShader: MM(), fragmentShader: `

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float roughness;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359

			// Van der Corput radical inverse
			float radicalInverse_VdC(uint bits) {
				bits = (bits << 16u) | (bits >> 16u);
				bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
				bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
				bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
				bits = ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
				return float(bits) * 2.3283064365386963e-10; // / 0x100000000
			}

			// Hammersley sequence
			vec2 hammersley(uint i, uint N) {
				return vec2(float(i) / float(N), radicalInverse_VdC(i));
			}

			// GGX VNDF importance sampling (Eric Heitz 2018)
			// "Sampling the GGX Distribution of Visible Normals"
			// https://jcgt.org/published/0007/04/01/
			vec3 importanceSampleGGX_VNDF(vec2 Xi, vec3 V, float roughness) {
				float alpha = roughness * roughness;

				// Section 4.1: Orthonormal basis
				vec3 T1 = vec3(1.0, 0.0, 0.0);
				vec3 T2 = cross(V, T1);

				// Section 4.2: Parameterization of projected area
				float r = sqrt(Xi.x);
				float phi = 2.0 * PI * Xi.y;
				float t1 = r * cos(phi);
				float t2 = r * sin(phi);
				float s = 0.5 * (1.0 + V.z);
				t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;

				// Section 4.3: Reprojection onto hemisphere
				vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * V;

				// Section 3.4: Transform back to ellipsoid configuration
				return normalize(vec3(alpha * Nh.x, alpha * Nh.y, max(0.0, Nh.z)));
			}

			void main() {
				vec3 N = normalize(vOutputDirection);
				vec3 V = N; // Assume view direction equals normal for pre-filtering

				vec3 prefilteredColor = vec3(0.0);
				float totalWeight = 0.0;

				// For very low roughness, just sample the environment directly
				if (roughness < 0.001) {
					gl_FragColor = vec4(bilinearCubeUV(envMap, N, mipInt), 1.0);
					return;
				}

				// Tangent space basis for VNDF sampling
				vec3 up = abs(N.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
				vec3 tangent = normalize(cross(up, N));
				vec3 bitangent = cross(N, tangent);

				for(uint i = 0u; i < uint(GGX_SAMPLES); i++) {
					vec2 Xi = hammersley(i, uint(GGX_SAMPLES));

					// For PMREM, V = N, so in tangent space V is always (0, 0, 1)
					vec3 H_tangent = importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness);

					// Transform H back to world space
					vec3 H = normalize(tangent * H_tangent.x + bitangent * H_tangent.y + N * H_tangent.z);
					vec3 L = normalize(2.0 * dot(V, H) * H - V);

					float NdotL = max(dot(N, L), 0.0);

					if(NdotL > 0.0) {
						// Sample environment at fixed mip level
						// VNDF importance sampling handles the distribution filtering
						vec3 sampleColor = bilinearCubeUV(envMap, L, mipInt);

						// Weight by NdotL for the split-sum approximation
						// VNDF PDF naturally accounts for the visible microfacet distribution
						prefilteredColor += sampleColor * NdotL;
						totalWeight += NdotL;
					}
				}

				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / totalWeight;
				}

				gl_FragColor = vec4(prefilteredColor, 1.0);
			}
		`, blending: Qg, depthTest: false, depthWrite: false });
}
function W8A(e, A, t) {
  return new Ls({ name: "SphericalGaussianBlur", defines: { SAMPLES: Y8A, CUBEUV_TEXEL_WIDTH: 1 / A, CUBEUV_TEXEL_HEIGHT: 1 / t, CUBEUV_MAX_MIP: `${e}.0` }, uniforms: { envMap: { value: null }, sigma: { value: 0 }, mipInt: { value: 0 } }, vertexShader: MM(), fragmentShader: `

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float sigma;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359
			#define GOLDEN_ANGLE 2.39996322973

			void main() {

				if ( sigma == 0.0 ) {

					gl_FragColor = vec4( bilinearCubeUV( envMap, vOutputDirection, mipInt ), 1.0 );
					return;

				}

				vec3 outputDirection = normalize( vOutputDirection );

				vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, outputDirection ) );
				vec3 bitangent = cross( outputDirection, tangent );

				// Truncate the kernel at three standard deviations or at the antipode.
				float thetaMax = min( 3.0 * sigma, PI );
				float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

				vec3 accumColor = vec3( 0.0 );
				float accumWeight = 0.0;

				for ( int i = 0; i < SAMPLES; i ++ ) {

					// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
					float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
					float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
					float phi = float( i ) * GOLDEN_ANGLE;

					vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
					vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

					// Correct the planar sample density to solid angle.
					float weight = sin( theta ) / theta;

					accumColor += weight * bilinearCubeUV( envMap, sampleDirection, mipInt );
					accumWeight += weight;

				}

				gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

			}
		`, blending: Qg, depthTest: false, depthWrite: false });
}
function YP() {
  return new Ls({ name: "EquirectangularToCubeUV", uniforms: { envMap: { value: null } }, vertexShader: MM(), fragmentShader: `

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`, blending: Qg, depthTest: false, depthWrite: false });
}
function TP() {
  return new Ls({ name: "CubemapToCubeUV", uniforms: { envMap: { value: null }, flipEnvMap: { value: -1 } }, vertexShader: MM(), fragmentShader: `

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`, blending: Qg, depthTest: false, depthWrite: false });
}
function MM() {
  return `

		precision mediump float;
		precision mediump int;

		attribute vec3 outputDirection;

		varying vec3 vOutputDirection;

		void main() {

			vOutputDirection = outputDirection;
			gl_Position = vec4( position, 1.0 );

		}
	`;
}
class OrA extends Ps {
  constructor(A = 1, t = {}) {
    super(A, A, t), this.isWebGLCubeRenderTarget = true;
    const i = { width: A, height: A, depth: 1 }, n = [i, i, i, i, i, i];
    this.texture = new frA(n), this._setTextureOptions(t), this.texture.isRenderTargetTexture = true;
  }
  fromEquirectangularTexture(A, t) {
    this.texture.type = t.type, this.texture.colorSpace = t.colorSpace, this.texture.generateMipmaps = t.generateMipmaps, this.texture.minFilter = t.minFilter, this.texture.magFilter = t.magFilter;
    const i = { uniforms: { tEquirect: { value: null } }, vertexShader: `

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`, fragmentShader: `

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			` }, n = new Ji(5, 5, 5), s = new Ls({ name: "CubemapFromEquirect", uniforms: BQ(i.uniforms), vertexShader: i.vertexShader, fragmentShader: i.fragmentShader, side: hs, blending: Qg });
    s.uniforms.tEquirect.value = t;
    const a = new ue(n, s), r = t.minFilter;
    return t.minFilter === fl && (t.minFilter = Un), new j3A(1, 10, this).update(A, a), t.minFilter = r, a.geometry.dispose(), a.material.dispose(), this;
  }
  clear(A, t = true, i = true, n = true) {
    const s = A.getRenderTarget();
    for (let a = 0; a < 6; a++) A.setRenderTarget(this, a), A.clear(t, i, n);
    A.setRenderTarget(s);
  }
}
function K8A(e) {
  let A = /* @__PURE__ */ new WeakMap(), t = /* @__PURE__ */ new WeakMap(), i = null;
  function n(c, E = false) {
    return c == null ? null : E ? a(c) : s(c);
  }
  function s(c) {
    if (c && c.isTexture) {
      const E = c.mapping;
      if (E === BR || E === ER) if (A.has(c)) {
        const d = A.get(c).texture;
        return r(d, c.mapping);
      } else {
        const d = c.image;
        if (d && d.height > 0) {
          const f = new OrA(d.height);
          return f.fromEquirectangularTexture(e, c), A.set(c, f), c.addEventListener("dispose", I), r(f.texture, c.mapping);
        } else return null;
      }
    }
    return c;
  }
  function a(c) {
    if (c && c.isTexture) {
      const E = c.mapping, d = E === BR || E === ER, f = E === VC || E === cQ;
      if (d || f) {
        let m = t.get(c);
        const p = m !== void 0 ? m.texture.pmremVersion : 0;
        if (c.isRenderTargetTexture && c.pmremVersion !== p) return i === null && (i = new Pb(e)), m = d ? i.fromEquirectangular(c, m) : i.fromCubemap(c, m), m.texture.pmremVersion = c.pmremVersion, t.set(c, m), m.texture;
        if (m !== void 0) return m.texture;
        {
          const y = c.image;
          return d && y && y.height > 0 || f && y && g(y) ? (i === null && (i = new Pb(e)), m = d ? i.fromEquirectangular(c) : i.fromCubemap(c), m.texture.pmremVersion = c.pmremVersion, t.set(c, m), c.addEventListener("dispose", C), m.texture) : null;
        }
      }
    }
    return c;
  }
  function r(c, E) {
    return E === BR ? c.mapping = VC : E === ER && (c.mapping = cQ), c;
  }
  function g(c) {
    let E = 0;
    const d = 6;
    for (let f = 0; f < d; f++) c[f] !== void 0 && E++;
    return E === d;
  }
  function I(c) {
    const E = c.target;
    E.removeEventListener("dispose", I);
    const d = A.get(E);
    d !== void 0 && (A.delete(E), d.dispose());
  }
  function C(c) {
    const E = c.target;
    E.removeEventListener("dispose", C);
    const d = t.get(E);
    d !== void 0 && (t.delete(E), d.dispose());
  }
  function B() {
    A = /* @__PURE__ */ new WeakMap(), t = /* @__PURE__ */ new WeakMap(), i !== null && (i.dispose(), i = null);
  }
  return { get: n, dispose: B };
}
function Z8A(e) {
  const A = {};
  function t(i) {
    if (A[i] !== void 0) return A[i];
    const n = e.getExtension(i);
    return A[i] = n, n;
  }
  return { has: function(i) {
    return t(i) !== null;
  }, init: function() {
    t("EXT_color_buffer_float"), t("WEBGL_clip_cull_distance"), t("OES_texture_float_linear"), t("EXT_color_buffer_half_float"), t("WEBGL_multisampled_render_to_texture"), t("WEBGL_render_shared_exponent");
  }, get: function(i) {
    const n = t(i);
    return n === null && GE("WebGLRenderer: " + i + " extension not supported."), n;
  } };
}
function q8A(e, A, t, i) {
  const n = {}, s = /* @__PURE__ */ new WeakMap();
  function a(B) {
    const c = B.target;
    c.index !== null && A.remove(c.index);
    for (const d in c.attributes) A.remove(c.attributes[d]);
    c.removeEventListener("dispose", a), delete n[c.id];
    const E = s.get(c);
    E && (A.remove(E), s.delete(c)), i.releaseStatesOfGeometry(c), c.isInstancedBufferGeometry === true && delete c._maxInstanceCount, t.memory.geometries--;
  }
  function r(B, c) {
    return n[c.id] === true || (c.addEventListener("dispose", a), n[c.id] = true, t.memory.geometries++), c;
  }
  function g(B) {
    const c = B.attributes;
    for (const E in c) A.update(c[E], e.ARRAY_BUFFER);
  }
  function I(B) {
    const c = [], E = B.index, d = B.attributes.position;
    let f = 0;
    if (d === void 0) return;
    if (E !== null) {
      const y = E.array;
      f = E.version;
      for (let S = 0, b = y.length; S < b; S += 3) {
        const L = y[S + 0], x = y[S + 1], J = y[S + 2];
        c.push(L, x, x, J, J, L);
      }
    } else {
      const y = d.array;
      f = d.version;
      for (let S = 0, b = y.length / 3 - 1; S < b; S += 3) {
        const L = S + 0, x = S + 1, J = S + 2;
        c.push(L, x, x, J, J, L);
      }
    }
    const m = new (d.count >= 65535 ? CrA : crA)(c, 1);
    m.version = f;
    const p = s.get(B);
    p && A.remove(p), s.set(B, m);
  }
  function C(B) {
    const c = s.get(B);
    if (c) {
      const E = B.index;
      E !== null && c.version < E.version && I(B);
    } else I(B);
    return s.get(B);
  }
  return { get: r, update: g, getWireframeAttribute: C };
}
function V8A(e, A, t) {
  let i;
  function n(B) {
    i = B;
  }
  let s, a;
  function r(B) {
    s = B.type, a = B.bytesPerElement;
  }
  function g(B, c) {
    e.drawElements(i, c, s, B * a), t.update(c, i, 1);
  }
  function I(B, c, E) {
    E !== 0 && (e.drawElementsInstanced(i, c, s, B * a, E), t.update(c, i, E));
  }
  function C(B, c, E) {
    if (E === 0) return;
    A.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i, c, 0, s, B, 0, E);
    let f = 0;
    for (let m = 0; m < E; m++) f += c[m];
    t.update(f, i, 1);
  }
  this.setMode = n, this.setIndex = r, this.render = g, this.renderInstances = I, this.renderMultiDraw = C;
}
function P8A(e) {
  const A = { geometries: 0, textures: 0 }, t = { frame: 0, calls: 0, triangles: 0, points: 0, lines: 0 };
  function i(s, a, r) {
    switch (t.calls++, a) {
      case e.TRIANGLES:
        t.triangles += r * (s / 3);
        break;
      case e.LINES:
        t.lines += r * (s / 2);
        break;
      case e.LINE_STRIP:
        t.lines += r * (s - 1);
        break;
      case e.LINE_LOOP:
        t.lines += r * s;
        break;
      case e.POINTS:
        t.points += r * s;
        break;
      default:
        lt("WebGLInfo: Unknown draw mode:", a);
        break;
    }
  }
  function n() {
    t.calls = 0, t.triangles = 0, t.points = 0, t.lines = 0;
  }
  return { memory: A, render: t, programs: null, autoReset: true, reset: n, update: i };
}
function z8A(e, A, t) {
  const i = /* @__PURE__ */ new WeakMap(), n = new Si();
  function s(a, r, g) {
    const I = a.morphTargetInfluences, C = r.morphAttributes.position || r.morphAttributes.normal || r.morphAttributes.color, B = C !== void 0 ? C.length : 0;
    let c = i.get(r);
    if (c === void 0 || c.count !== B) {
      let Y = function() {
        J.dispose(), i.delete(r), r.removeEventListener("dispose", Y);
      };
      c !== void 0 && c.texture.dispose();
      const E = r.morphAttributes.position !== void 0, d = r.morphAttributes.normal !== void 0, f = r.morphAttributes.color !== void 0, m = r.morphAttributes.position || [], p = r.morphAttributes.normal || [], y = r.morphAttributes.color || [];
      let S = 0;
      E === true && (S = 1), d === true && (S = 2), f === true && (S = 3);
      let b = r.attributes.position.count * S, L = 1;
      b > A.maxTextureSize && (L = Math.ceil(b / A.maxTextureSize), b = A.maxTextureSize);
      const x = new Float32Array(b * L * 4 * B), J = new lrA(x, b, L, B);
      J.type = Fo, J.needsUpdate = true;
      const R = S * 4;
      for (let O = 0; O < B; O++) {
        const P = m[O], z = p[O], q = y[O], H = b * L * 4 * O;
        for (let W = 0; W < P.count; W++) {
          const _ = W * R;
          E === true && (n.fromBufferAttribute(P, W), x[H + _ + 0] = n.x, x[H + _ + 1] = n.y, x[H + _ + 2] = n.z, x[H + _ + 3] = 0), d === true && (n.fromBufferAttribute(z, W), x[H + _ + 4] = n.x, x[H + _ + 5] = n.y, x[H + _ + 6] = n.z, x[H + _ + 7] = 0), f === true && (n.fromBufferAttribute(q, W), x[H + _ + 8] = n.x, x[H + _ + 9] = n.y, x[H + _ + 10] = n.z, x[H + _ + 11] = q.itemSize === 4 ? n.w : 1);
        }
      }
      c = { count: B, texture: J, size: new oe(b, L) }, i.set(r, c), r.addEventListener("dispose", Y);
    }
    if (a.isInstancedMesh === true && a.morphTexture !== null) g.getUniforms().setValue(e, "morphTexture", a.morphTexture, t);
    else {
      let E = 0;
      for (let f = 0; f < I.length; f++) E += I[f];
      const d = r.morphTargetsRelative ? 1 : 1 - E;
      g.getUniforms().setValue(e, "morphTargetBaseInfluence", d), g.getUniforms().setValue(e, "morphTargetInfluences", I);
    }
    g.getUniforms().setValue(e, "morphTargetsTexture", c.texture, t), g.getUniforms().setValue(e, "morphTargetsTextureSize", c.size);
  }
  return { update: s };
}
function X8A(e, A, t, i, n) {
  let s = /* @__PURE__ */ new WeakMap();
  function a(I) {
    const C = n.render.frame, B = I.geometry, c = A.get(I, B);
    if (s.get(c) !== C && (A.update(c), s.set(c, C)), I.isInstancedMesh && (I.hasEventListener("dispose", g) === false && I.addEventListener("dispose", g), s.get(I) !== C && (t.update(I.instanceMatrix, e.ARRAY_BUFFER), I.instanceColor !== null && t.update(I.instanceColor, e.ARRAY_BUFFER), s.set(I, C))), I.isSkinnedMesh) {
      const E = I.skeleton;
      s.get(E) !== C && (E.update(), s.set(E, C));
    }
    return c;
  }
  function r() {
    s = /* @__PURE__ */ new WeakMap();
  }
  function g(I) {
    const C = I.target;
    C.removeEventListener("dispose", g), i.releaseStatesOfObject(C), t.remove(C.instanceMatrix), C.instanceColor !== null && t.remove(C.instanceColor);
  }
  return { update: a, dispose: r };
}
const $8A = { [yT]: "LINEAR_TONE_MAPPING", [DT]: "REINHARD_TONE_MAPPING", [bT]: "CINEON_TONE_MAPPING", [FQ]: "ACES_FILMIC_TONE_MAPPING", [MT]: "AGX_TONE_MAPPING", [LT]: "NEUTRAL_TONE_MAPPING", [ST]: "CUSTOM_TONE_MAPPING" };
function AVA(e, A, t, i, n, s) {
  const a = new Ps(A, t, { type: e, depthBuffer: n, stencilBuffer: s, samples: i ? 4 : 0, storeMultisampledDepthBuffer: false, storeMultisampledStencilBuffer: false, resolveDepthBuffer: false, resolveStencilBuffer: false });
  let r = null, g = null;
  const I = new ui();
  I.setAttribute("position", new yt([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)), I.setAttribute("uv", new yt([0, 2, 0, 0, 2, 0], 2));
  const C = new vrA({ uniforms: { tDiffuse: { value: null } }, vertexShader: `
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`, fragmentShader: `
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`, depthTest: false, depthWrite: false }), B = new ue(I, C), c = new wp(-1, 1, 1, -1, 0, 1);
  let E = null, d = null, f = false, m, p = null, y = [], S = false;
  this.setSize = function(b, L) {
    a.setSize(b, L), r !== null && r.setSize(b, L), g !== null && g.setSize(b, L);
    for (let x = 0; x < y.length; x++) {
      const J = y[x];
      J.setSize && J.setSize(b, L);
    }
  }, this.setEffects = function(b) {
    y = b, S = y.length > 0 && y[0].isRenderPass === true;
    const L = a.width, x = a.height;
    y.length > 0 && r === null && (r = new Ps(L, x, { type: ya, depthBuffer: false, stencilBuffer: false }), g = new Ps(L, x, { type: ya, depthBuffer: false, stencilBuffer: false }));
    for (let J = 0; J < y.length; J++) {
      const R = y[J];
      R.setSize && R.setSize(L, x);
    }
  }, this.begin = function(b, L) {
    if (f || b.toneMapping === dg && y.length === 0) return false;
    if (p = L, L !== null) {
      const x = L.width, J = L.height;
      (a.width !== x || a.height !== J) && this.setSize(x, J);
    }
    return S === false && b.setRenderTarget(a), m = b.toneMapping, b.toneMapping = dg, true;
  }, this.hasRenderPass = function() {
    return S;
  }, this.end = function(b, L) {
    b.toneMapping = m, f = true;
    let x = a, J = r;
    for (let R = 0; R < y.length; R++) {
      const Y = y[R];
      Y.enabled !== false && (Y.render(b, J, x, L), Y.needsSwap !== false && (x = J, J = J === r ? g : r));
    }
    if (E !== b.outputColorSpace || d !== b.toneMapping) {
      E = b.outputColorSpace, d = b.toneMapping, C.defines = {}, Ht.getTransfer(E) === ci && (C.defines.SRGB_TRANSFER = "");
      const R = $8A[d];
      R && (C.defines[R] = ""), C.needsUpdate = true;
    }
    C.uniforms.tDiffuse.value = x.texture, b.setRenderTarget(p), b.render(B, c), p = null, f = false;
  }, this.isCompositing = function() {
    return f;
  }, this.dispose = function() {
    a.dispose(), r !== null && r.dispose(), g !== null && g.dispose(), I.dispose(), C.dispose();
  };
}
const HrA = new gn(), BU = new wm(1, 1), _rA = new lrA(), WrA = new l6A(), KrA = new frA(), OP = [], HP = [], _P = new Float32Array(16), WP = new Float32Array(9), KP = new Float32Array(4);
function YQ(e, A, t) {
  const i = e[0];
  if (i <= 0 || i > 0) return e;
  const n = A * t;
  let s = OP[n];
  if (s === void 0 && (s = new Float32Array(n), OP[n] = s), A !== 0) {
    i.toArray(s, 0);
    for (let a = 1, r = 0; a !== A; ++a) r += t, e[a].toArray(s, r);
  }
  return s;
}
function Yn(e, A) {
  if (e.length !== A.length) return false;
  for (let t = 0, i = e.length; t < i; t++) if (e[t] !== A[t]) return false;
  return true;
}
function Tn(e, A) {
  for (let t = 0, i = A.length; t < i; t++) e[t] = A[t];
}
function LM(e, A) {
  let t = HP[A];
  t === void 0 && (t = new Int32Array(A), HP[A] = t);
  for (let i = 0; i !== A; ++i) t[i] = e.allocateTextureUnit();
  return t;
}
function eVA(e, A) {
  const t = this.cache;
  t[0] !== A && (e.uniform1f(this.addr, A), t[0] = A);
}
function tVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y) && (e.uniform2f(this.addr, A.x, A.y), t[0] = A.x, t[1] = A.y);
  else {
    if (Yn(t, A)) return;
    e.uniform2fv(this.addr, A), Tn(t, A);
  }
}
function iVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y || t[2] !== A.z) && (e.uniform3f(this.addr, A.x, A.y, A.z), t[0] = A.x, t[1] = A.y, t[2] = A.z);
  else if (A.r !== void 0) (t[0] !== A.r || t[1] !== A.g || t[2] !== A.b) && (e.uniform3f(this.addr, A.r, A.g, A.b), t[0] = A.r, t[1] = A.g, t[2] = A.b);
  else {
    if (Yn(t, A)) return;
    e.uniform3fv(this.addr, A), Tn(t, A);
  }
}
function nVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y || t[2] !== A.z || t[3] !== A.w) && (e.uniform4f(this.addr, A.x, A.y, A.z, A.w), t[0] = A.x, t[1] = A.y, t[2] = A.z, t[3] = A.w);
  else {
    if (Yn(t, A)) return;
    e.uniform4fv(this.addr, A), Tn(t, A);
  }
}
function sVA(e, A) {
  const t = this.cache, i = A.elements;
  if (i === void 0) {
    if (Yn(t, A)) return;
    e.uniformMatrix2fv(this.addr, false, A), Tn(t, A);
  } else {
    if (Yn(t, i)) return;
    KP.set(i), e.uniformMatrix2fv(this.addr, false, KP), Tn(t, i);
  }
}
function aVA(e, A) {
  const t = this.cache, i = A.elements;
  if (i === void 0) {
    if (Yn(t, A)) return;
    e.uniformMatrix3fv(this.addr, false, A), Tn(t, A);
  } else {
    if (Yn(t, i)) return;
    WP.set(i), e.uniformMatrix3fv(this.addr, false, WP), Tn(t, i);
  }
}
function oVA(e, A) {
  const t = this.cache, i = A.elements;
  if (i === void 0) {
    if (Yn(t, A)) return;
    e.uniformMatrix4fv(this.addr, false, A), Tn(t, A);
  } else {
    if (Yn(t, i)) return;
    _P.set(i), e.uniformMatrix4fv(this.addr, false, _P), Tn(t, i);
  }
}
function rVA(e, A) {
  const t = this.cache;
  t[0] !== A && (e.uniform1i(this.addr, A), t[0] = A);
}
function gVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y) && (e.uniform2i(this.addr, A.x, A.y), t[0] = A.x, t[1] = A.y);
  else {
    if (Yn(t, A)) return;
    e.uniform2iv(this.addr, A), Tn(t, A);
  }
}
function lVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y || t[2] !== A.z) && (e.uniform3i(this.addr, A.x, A.y, A.z), t[0] = A.x, t[1] = A.y, t[2] = A.z);
  else {
    if (Yn(t, A)) return;
    e.uniform3iv(this.addr, A), Tn(t, A);
  }
}
function IVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y || t[2] !== A.z || t[3] !== A.w) && (e.uniform4i(this.addr, A.x, A.y, A.z, A.w), t[0] = A.x, t[1] = A.y, t[2] = A.z, t[3] = A.w);
  else {
    if (Yn(t, A)) return;
    e.uniform4iv(this.addr, A), Tn(t, A);
  }
}
function cVA(e, A) {
  const t = this.cache;
  t[0] !== A && (e.uniform1ui(this.addr, A), t[0] = A);
}
function CVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y) && (e.uniform2ui(this.addr, A.x, A.y), t[0] = A.x, t[1] = A.y);
  else {
    if (Yn(t, A)) return;
    e.uniform2uiv(this.addr, A), Tn(t, A);
  }
}
function uVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y || t[2] !== A.z) && (e.uniform3ui(this.addr, A.x, A.y, A.z), t[0] = A.x, t[1] = A.y, t[2] = A.z);
  else {
    if (Yn(t, A)) return;
    e.uniform3uiv(this.addr, A), Tn(t, A);
  }
}
function BVA(e, A) {
  const t = this.cache;
  if (A.x !== void 0) (t[0] !== A.x || t[1] !== A.y || t[2] !== A.z || t[3] !== A.w) && (e.uniform4ui(this.addr, A.x, A.y, A.z, A.w), t[0] = A.x, t[1] = A.y, t[2] = A.z, t[3] = A.w);
  else {
    if (Yn(t, A)) return;
    e.uniform4uiv(this.addr, A), Tn(t, A);
  }
}
function EVA(e, A, t) {
  const i = this.cache, n = t.allocateTextureUnit();
  i[0] !== n && (e.uniform1i(this.addr, n), i[0] = n);
  let s;
  this.type === e.SAMPLER_2D_SHADOW ? (BU.compareFunction = t.isReversedDepthBuffer() ? jT : UT, s = BU) : s = HrA, t.setTexture2D(A || s, n);
}
function QVA(e, A, t) {
  const i = this.cache, n = t.allocateTextureUnit();
  i[0] !== n && (e.uniform1i(this.addr, n), i[0] = n), t.setTexture3D(A || WrA, n);
}
function dVA(e, A, t) {
  const i = this.cache, n = t.allocateTextureUnit();
  i[0] !== n && (e.uniform1i(this.addr, n), i[0] = n), t.setTextureCube(A || KrA, n);
}
function hVA(e, A, t) {
  const i = this.cache, n = t.allocateTextureUnit();
  i[0] !== n && (e.uniform1i(this.addr, n), i[0] = n), t.setTexture2DArray(A || _rA, n);
}
function fVA(e) {
  switch (e) {
    case 5126:
      return eVA;
    case 35664:
      return tVA;
    case 35665:
      return iVA;
    case 35666:
      return nVA;
    case 35674:
      return sVA;
    case 35675:
      return aVA;
    case 35676:
      return oVA;
    case 5124:
    case 35670:
      return rVA;
    case 35667:
    case 35671:
      return gVA;
    case 35668:
    case 35672:
      return lVA;
    case 35669:
    case 35673:
      return IVA;
    case 5125:
      return cVA;
    case 36294:
      return CVA;
    case 36295:
      return uVA;
    case 36296:
      return BVA;
    case 35678:
    case 36198:
    case 36298:
    case 36306:
    case 35682:
      return EVA;
    case 35679:
    case 36299:
    case 36307:
      return QVA;
    case 35680:
    case 36300:
    case 36308:
    case 36293:
      return dVA;
    case 36289:
    case 36303:
    case 36311:
    case 36292:
      return hVA;
  }
}
function mVA(e, A) {
  e.uniform1fv(this.addr, A);
}
function pVA(e, A) {
  const t = YQ(A, this.size, 2);
  e.uniform2fv(this.addr, t);
}
function wVA(e, A) {
  const t = YQ(A, this.size, 3);
  e.uniform3fv(this.addr, t);
}
function yVA(e, A) {
  const t = YQ(A, this.size, 4);
  e.uniform4fv(this.addr, t);
}
function DVA(e, A) {
  const t = YQ(A, this.size, 4);
  e.uniformMatrix2fv(this.addr, false, t);
}
function bVA(e, A) {
  const t = YQ(A, this.size, 9);
  e.uniformMatrix3fv(this.addr, false, t);
}
function SVA(e, A) {
  const t = YQ(A, this.size, 16);
  e.uniformMatrix4fv(this.addr, false, t);
}
function MVA(e, A) {
  e.uniform1iv(this.addr, A);
}
function LVA(e, A) {
  e.uniform2iv(this.addr, A);
}
function NVA(e, A) {
  e.uniform3iv(this.addr, A);
}
function kVA(e, A) {
  e.uniform4iv(this.addr, A);
}
function vVA(e, A) {
  e.uniform1uiv(this.addr, A);
}
function RVA(e, A) {
  e.uniform2uiv(this.addr, A);
}
function FVA(e, A) {
  e.uniform3uiv(this.addr, A);
}
function xVA(e, A) {
  e.uniform4uiv(this.addr, A);
}
function GVA(e, A, t) {
  const i = this.cache, n = A.length, s = LM(t, n);
  Yn(i, s) || (e.uniform1iv(this.addr, s), Tn(i, s));
  let a;
  this.type === e.SAMPLER_2D_SHADOW ? a = BU : a = HrA;
  for (let r = 0; r !== n; ++r) t.setTexture2D(A[r] || a, s[r]);
}
function UVA(e, A, t) {
  const i = this.cache, n = A.length, s = LM(t, n);
  Yn(i, s) || (e.uniform1iv(this.addr, s), Tn(i, s));
  for (let a = 0; a !== n; ++a) t.setTexture3D(A[a] || WrA, s[a]);
}
function jVA(e, A, t) {
  const i = this.cache, n = A.length, s = LM(t, n);
  Yn(i, s) || (e.uniform1iv(this.addr, s), Tn(i, s));
  for (let a = 0; a !== n; ++a) t.setTextureCube(A[a] || KrA, s[a]);
}
function JVA(e, A, t) {
  const i = this.cache, n = A.length, s = LM(t, n);
  Yn(i, s) || (e.uniform1iv(this.addr, s), Tn(i, s));
  for (let a = 0; a !== n; ++a) t.setTexture2DArray(A[a] || _rA, s[a]);
}
function YVA(e) {
  switch (e) {
    case 5126:
      return mVA;
    case 35664:
      return pVA;
    case 35665:
      return wVA;
    case 35666:
      return yVA;
    case 35674:
      return DVA;
    case 35675:
      return bVA;
    case 35676:
      return SVA;
    case 5124:
    case 35670:
      return MVA;
    case 35667:
    case 35671:
      return LVA;
    case 35668:
    case 35672:
      return NVA;
    case 35669:
    case 35673:
      return kVA;
    case 5125:
      return vVA;
    case 36294:
      return RVA;
    case 36295:
      return FVA;
    case 36296:
      return xVA;
    case 35678:
    case 36198:
    case 36298:
    case 36306:
    case 35682:
      return GVA;
    case 35679:
    case 36299:
    case 36307:
      return UVA;
    case 35680:
    case 36300:
    case 36308:
    case 36293:
      return jVA;
    case 36289:
    case 36303:
    case 36311:
    case 36292:
      return JVA;
  }
}
class TVA {
  constructor(A, t, i) {
    this.id = A, this.addr = i, this.cache = [], this.type = t.type, this.setValue = fVA(t.type);
  }
}
class OVA {
  constructor(A, t, i) {
    this.id = A, this.addr = i, this.cache = [], this.type = t.type, this.size = t.size, this.setValue = YVA(t.type);
  }
}
class HVA {
  constructor(A) {
    this.id = A, this.seq = [], this.map = {};
  }
  setValue(A, t, i) {
    const n = this.seq;
    for (let s = 0, a = n.length; s !== a; ++s) {
      const r = n[s];
      r.setValue(A, t[r.id], i);
    }
  }
}
const XR = /(\w+)(\])?(\[|\.)?/g;
function ZP(e, A) {
  e.seq.push(A), e.map[A.id] = A;
}
function _VA(e, A, t) {
  const i = e.name, n = i.length;
  for (XR.lastIndex = 0; ; ) {
    const s = XR.exec(i), a = XR.lastIndex;
    let r = s[1];
    const g = s[2] === "]", I = s[3];
    if (g && (r = r | 0), I === void 0 || I === "[" && a + 2 === n) {
      ZP(t, I === void 0 ? new TVA(r, e, A) : new OVA(r, e, A));
      break;
    } else {
      let B = t.map[r];
      B === void 0 && (B = new HVA(r), ZP(t, B)), t = B;
    }
  }
}
class wD {
  constructor(A, t) {
    this.seq = [], this.map = {};
    const i = A.getProgramParameter(t, A.ACTIVE_UNIFORMS);
    for (let a = 0; a < i; ++a) {
      const r = A.getActiveUniform(t, a), g = A.getUniformLocation(t, r.name);
      _VA(r, g, this);
    }
    const n = [], s = [];
    for (const a of this.seq) a.type === A.SAMPLER_2D_SHADOW || a.type === A.SAMPLER_CUBE_SHADOW || a.type === A.SAMPLER_2D_ARRAY_SHADOW ? n.push(a) : s.push(a);
    n.length > 0 && (this.seq = n.concat(s));
  }
  setValue(A, t, i, n) {
    const s = this.map[t];
    s !== void 0 && s.setValue(A, i, n);
  }
  setOptional(A, t, i) {
    const n = t[i];
    n !== void 0 && this.setValue(A, i, n);
  }
  static upload(A, t, i, n) {
    for (let s = 0, a = t.length; s !== a; ++s) {
      const r = t[s], g = i[r.id];
      g.needsUpdate !== false && r.setValue(A, g.value, n);
    }
  }
  static seqWithValue(A, t) {
    const i = [];
    for (let n = 0, s = A.length; n !== s; ++n) {
      const a = A[n];
      a.id in t && i.push(a);
    }
    return i;
  }
}
function qP(e, A, t) {
  const i = e.createShader(A);
  return e.shaderSource(i, t), e.compileShader(i), i;
}
const WVA = 37297;
let KVA = 0;
function ZVA(e, A) {
  const t = e.split(`
`), i = [], n = Math.max(A - 6, 0), s = Math.min(A + 6, t.length);
  for (let a = n; a < s; a++) {
    const r = a + 1;
    i.push(`${r === A ? ">" : " "} ${r}: ${t[a]}`);
  }
  return i.join(`
`);
}
const VP = new wt();
function qVA(e) {
  Ht._getMatrix(VP, Ht.workingColorSpace, e);
  const A = `mat3( ${VP.elements.map((t) => t.toFixed(4))} )`;
  switch (Ht.getTransfer(e)) {
    case Ob:
      return [A, "LinearTransferOETF"];
    case ci:
      return [A, "sRGBTransferOETF"];
    default:
      return et("WebGLProgram: Unsupported color space: ", e), [A, "LinearTransferOETF"];
  }
}
function PP(e, A, t) {
  const i = e.getShaderParameter(A, e.COMPILE_STATUS), s = (e.getShaderInfoLog(A) || "").trim();
  if (i && s === "") return "";
  const a = /ERROR: 0:(\d+)/.exec(s);
  if (a) {
    const r = parseInt(a[1]);
    return t.toUpperCase() + `

` + s + `

` + ZVA(e.getShaderSource(A), r);
  } else return s;
}
function VVA(e, A) {
  const t = qVA(A);
  return [`vec4 ${e}( vec4 value ) {`, `	return ${t[1]}( vec4( value.rgb * ${t[0]}, value.a ) );`, "}"].join(`
`);
}
const PVA = { [yT]: "Linear", [DT]: "Reinhard", [bT]: "Cineon", [FQ]: "ACESFilmic", [MT]: "AgX", [LT]: "Neutral", [ST]: "Custom" };
function zVA(e, A) {
  const t = PVA[A];
  return t === void 0 ? (et("WebGLProgram: Unsupported toneMapping:", A), "vec3 " + e + "( vec3 color ) { return LinearToneMapping( color ); }") : "vec3 " + e + "( vec3 color ) { return " + t + "ToneMapping( color ); }";
}
const Ty = new uA();
function XVA() {
  Ht.getLuminanceCoefficients(Ty);
  const e = Ty.x.toFixed(4), A = Ty.y.toFixed(4), t = Ty.z.toFixed(4);
  return ["float luminance( const in vec3 rgb ) {", `	const vec3 weights = vec3( ${e}, ${A}, ${t} );`, "	return dot( weights, rgb );", "}"].join(`
`);
}
function $VA(e) {
  return [e.extensionClipCullDistance ? "#extension GL_ANGLE_clip_cull_distance : require" : "", e.extensionMultiDraw ? "#extension GL_ANGLE_multi_draw : require" : ""].filter(tf).join(`
`);
}
function APA(e) {
  const A = [];
  for (const t in e) {
    const i = e[t];
    i !== false && A.push("#define " + t + " " + i);
  }
  return A.join(`
`);
}
function ePA(e, A) {
  const t = {}, i = e.getProgramParameter(A, e.ACTIVE_ATTRIBUTES);
  for (let n = 0; n < i; n++) {
    const s = e.getActiveAttrib(A, n), a = s.name;
    let r = 1;
    s.type === e.FLOAT_MAT2 && (r = 2), s.type === e.FLOAT_MAT3 && (r = 3), s.type === e.FLOAT_MAT4 && (r = 4), t[a] = { type: s.type, location: e.getAttribLocation(A, a), locationSize: r };
  }
  return t;
}
function tf(e) {
  return e !== "";
}
function zP(e, A) {
  const t = A.numSpotLightShadows + A.numSpotLightMaps - A.numSpotLightShadowsWithMaps;
  return e.replace(/NUM_SUN_LIGHTS/g, A.numSunLights).replace(/NUM_DIR_LIGHTS/g, A.numDirLights).replace(/NUM_SPOT_LIGHTS/g, A.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g, A.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g, t).replace(/NUM_RECT_AREA_LIGHTS/g, A.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g, A.numPointLights).replace(/NUM_HEMI_LIGHTS/g, A.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g, A.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g, A.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g, A.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g, A.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g, A.numPointLightShadows);
}
function XP(e, A) {
  return e.replace(/NUM_CLIPPING_PLANES/g, A.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g, A.numClippingPlanes - A.numClipIntersection);
}
const tPA = /^[ \t]*#include +<([\w\d./]+)>/gm;
function EU(e) {
  return e.replace(tPA, nPA);
}
const iPA = /* @__PURE__ */ new Map();
function nPA(e, A) {
  let t = Gt[A];
  if (t === void 0) {
    const i = iPA.get(A);
    if (i !== void 0) t = Gt[i], et('WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.', A, i);
    else throw new Error("THREE.WebGLProgram: Can not resolve #include <" + A + ">");
  }
  return EU(t);
}
const sPA = /#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;
function $P(e) {
  return e.replace(sPA, aPA);
}
function aPA(e, A, t, i) {
  let n = "";
  for (let s = parseInt(A); s < parseInt(t); s++) n += i.replace(/\[\s*i\s*\]/g, "[ " + s + " ]").replace(/UNROLLED_LOOP_INDEX/g, s);
  return n;
}
function Az(e) {
  let A = `precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;
  return e.precision === "highp" ? A += `
#define HIGH_PRECISION` : e.precision === "mediump" ? A += `
#define MEDIUM_PRECISION` : e.precision === "lowp" && (A += `
#define LOW_PRECISION`), A;
}
const oPA = { [mf]: "SHADOWMAP_TYPE_PCF", [$h]: "SHADOWMAP_TYPE_VSM" };
function rPA(e) {
  return oPA[e.shadowMapType] || "SHADOWMAP_TYPE_BASIC";
}
const gPA = { [VC]: "ENVMAP_TYPE_CUBE", [cQ]: "ENVMAP_TYPE_CUBE", [pM]: "ENVMAP_TYPE_CUBE_UV" };
function lPA(e) {
  return e.envMap === false ? "ENVMAP_TYPE_CUBE" : gPA[e.envMapMode] || "ENVMAP_TYPE_CUBE";
}
const IPA = { [cQ]: "ENVMAP_MODE_REFRACTION" };
function cPA(e) {
  return e.envMap === false ? "ENVMAP_MODE_REFLECTION" : IPA[e.envMapMode] || "ENVMAP_MODE_REFLECTION";
}
const CPA = { [wT]: "ENVMAP_BLENDING_MULTIPLY", [y4A]: "ENVMAP_BLENDING_MIX", [D4A]: "ENVMAP_BLENDING_ADD" };
function uPA(e) {
  return e.envMap === false ? "ENVMAP_BLENDING_NONE" : CPA[e.combine] || "ENVMAP_BLENDING_NONE";
}
function BPA(e) {
  const A = e.envMapCubeUVHeight;
  if (A === null) return null;
  const t = Math.log2(A) - 2, i = 1 / A;
  return { texelWidth: 1 / (3 * Math.max(Math.pow(2, t), 112)), texelHeight: i, maxMip: t };
}
function EPA(e, A, t, i) {
  const n = e.getContext(), s = t.defines;
  let a = t.vertexShader, r = t.fragmentShader;
  const g = rPA(t), I = lPA(t), C = cPA(t), B = uPA(t), c = BPA(t), E = $VA(t), d = APA(s), f = n.createProgram();
  let m, p, y = t.glslVersion ? "#version " + t.glslVersion + `
` : "";
  t.isRawShaderMaterial ? (m = ["#define SHADER_TYPE " + t.shaderType, "#define SHADER_NAME " + t.shaderName, d].filter(tf).join(`
`), m.length > 0 && (m += `
`), p = ["#define SHADER_TYPE " + t.shaderType, "#define SHADER_NAME " + t.shaderName, d].filter(tf).join(`
`), p.length > 0 && (p += `
`)) : (m = [Az(t), "#define SHADER_TYPE " + t.shaderType, "#define SHADER_NAME " + t.shaderName, d, t.extensionClipCullDistance ? "#define USE_CLIP_DISTANCE" : "", t.batching ? "#define USE_BATCHING" : "", t.batchingColor ? "#define USE_BATCHING_COLOR" : "", t.instancing ? "#define USE_INSTANCING" : "", t.instancingColor ? "#define USE_INSTANCING_COLOR" : "", t.instancingMorph ? "#define USE_INSTANCING_MORPH" : "", t.useFog && t.fog ? "#define USE_FOG" : "", t.useFog && t.fogExp2 ? "#define FOG_EXP2" : "", t.map ? "#define USE_MAP" : "", t.envMap ? "#define USE_ENVMAP" : "", t.envMap ? "#define " + C : "", t.lightMap ? "#define USE_LIGHTMAP" : "", t.aoMap ? "#define USE_AOMAP" : "", t.bumpMap ? "#define USE_BUMPMAP" : "", t.normalMap ? "#define USE_NORMALMAP" : "", t.normalMapObjectSpace ? "#define USE_NORMALMAP_OBJECTSPACE" : "", t.normalMapTangentSpace ? "#define USE_NORMALMAP_TANGENTSPACE" : "", t.displacementMap ? "#define USE_DISPLACEMENTMAP" : "", t.emissiveMap ? "#define USE_EMISSIVEMAP" : "", t.anisotropy ? "#define USE_ANISOTROPY" : "", t.anisotropyMap ? "#define USE_ANISOTROPYMAP" : "", t.clearcoatMap ? "#define USE_CLEARCOATMAP" : "", t.clearcoatRoughnessMap ? "#define USE_CLEARCOAT_ROUGHNESSMAP" : "", t.clearcoatNormalMap ? "#define USE_CLEARCOAT_NORMALMAP" : "", t.iridescenceMap ? "#define USE_IRIDESCENCEMAP" : "", t.iridescenceThicknessMap ? "#define USE_IRIDESCENCE_THICKNESSMAP" : "", t.specularMap ? "#define USE_SPECULARMAP" : "", t.specularColorMap ? "#define USE_SPECULAR_COLORMAP" : "", t.specularIntensityMap ? "#define USE_SPECULAR_INTENSITYMAP" : "", t.roughnessMap ? "#define USE_ROUGHNESSMAP" : "", t.metalnessMap ? "#define USE_METALNESSMAP" : "", t.alphaMap ? "#define USE_ALPHAMAP" : "", t.alphaHash ? "#define USE_ALPHAHASH" : "", t.transmission ? "#define USE_TRANSMISSION" : "", t.transmissionMap ? "#define USE_TRANSMISSIONMAP" : "", t.thicknessMap ? "#define USE_THICKNESSMAP" : "", t.sheenColorMap ? "#define USE_SHEEN_COLORMAP" : "", t.sheenRoughnessMap ? "#define USE_SHEEN_ROUGHNESSMAP" : "", t.mapUv ? "#define MAP_UV " + t.mapUv : "", t.alphaMapUv ? "#define ALPHAMAP_UV " + t.alphaMapUv : "", t.lightMapUv ? "#define LIGHTMAP_UV " + t.lightMapUv : "", t.aoMapUv ? "#define AOMAP_UV " + t.aoMapUv : "", t.emissiveMapUv ? "#define EMISSIVEMAP_UV " + t.emissiveMapUv : "", t.bumpMapUv ? "#define BUMPMAP_UV " + t.bumpMapUv : "", t.normalMapUv ? "#define NORMALMAP_UV " + t.normalMapUv : "", t.displacementMapUv ? "#define DISPLACEMENTMAP_UV " + t.displacementMapUv : "", t.metalnessMapUv ? "#define METALNESSMAP_UV " + t.metalnessMapUv : "", t.roughnessMapUv ? "#define ROUGHNESSMAP_UV " + t.roughnessMapUv : "", t.anisotropyMapUv ? "#define ANISOTROPYMAP_UV " + t.anisotropyMapUv : "", t.clearcoatMapUv ? "#define CLEARCOATMAP_UV " + t.clearcoatMapUv : "", t.clearcoatNormalMapUv ? "#define CLEARCOAT_NORMALMAP_UV " + t.clearcoatNormalMapUv : "", t.clearcoatRoughnessMapUv ? "#define CLEARCOAT_ROUGHNESSMAP_UV " + t.clearcoatRoughnessMapUv : "", t.iridescenceMapUv ? "#define IRIDESCENCEMAP_UV " + t.iridescenceMapUv : "", t.iridescenceThicknessMapUv ? "#define IRIDESCENCE_THICKNESSMAP_UV " + t.iridescenceThicknessMapUv : "", t.sheenColorMapUv ? "#define SHEEN_COLORMAP_UV " + t.sheenColorMapUv : "", t.sheenRoughnessMapUv ? "#define SHEEN_ROUGHNESSMAP_UV " + t.sheenRoughnessMapUv : "", t.specularMapUv ? "#define SPECULARMAP_UV " + t.specularMapUv : "", t.specularColorMapUv ? "#define SPECULAR_COLORMAP_UV " + t.specularColorMapUv : "", t.specularIntensityMapUv ? "#define SPECULAR_INTENSITYMAP_UV " + t.specularIntensityMapUv : "", t.transmissionMapUv ? "#define TRANSMISSIONMAP_UV " + t.transmissionMapUv : "", t.thicknessMapUv ? "#define THICKNESSMAP_UV " + t.thicknessMapUv : "", t.vertexTangents && t.flatShading === false ? "#define USE_TANGENT" : "", t.vertexNormals ? "#define HAS_NORMAL" : "", t.vertexColors ? "#define USE_COLOR" : "", t.vertexAlphas ? "#define USE_COLOR_ALPHA" : "", t.vertexUv1s ? "#define USE_UV1" : "", t.vertexUv2s ? "#define USE_UV2" : "", t.vertexUv3s ? "#define USE_UV3" : "", t.pointsUvs ? "#define USE_POINTS_UV" : "", t.flatShading ? "#define FLAT_SHADED" : "", t.skinning ? "#define USE_SKINNING" : "", t.morphTargets ? "#define USE_MORPHTARGETS" : "", t.morphNormals && t.flatShading === false ? "#define USE_MORPHNORMALS" : "", t.morphColors ? "#define USE_MORPHCOLORS" : "", t.morphTargetsCount > 0 ? "#define MORPHTARGETS_TEXTURE_STRIDE " + t.morphTextureStride : "", t.morphTargetsCount > 0 ? "#define MORPHTARGETS_COUNT " + t.morphTargetsCount : "", t.doubleSided ? "#define DOUBLE_SIDED" : "", t.flipSided ? "#define FLIP_SIDED" : "", t.shadowMapEnabled ? "#define USE_SHADOWMAP" : "", t.shadowMapEnabled ? "#define " + g : "", t.sizeAttenuation ? "#define USE_SIZEATTENUATION" : "", t.numLightProbes > 0 ? "#define USE_LIGHT_PROBES" : "", t.logarithmicDepthBuffer ? "#define USE_LOGARITHMIC_DEPTH_BUFFER" : "", t.reversedDepthBuffer ? "#define USE_REVERSED_DEPTH_BUFFER" : "", "uniform mat4 modelMatrix;", "uniform mat4 modelViewMatrix;", "uniform mat4 projectionMatrix;", "uniform mat4 viewMatrix;", "uniform mat3 normalMatrix;", "uniform vec3 cameraPosition;", "uniform bool isOrthographic;", "#ifdef USE_INSTANCING", "	attribute mat4 instanceMatrix;", "#endif", "#ifdef USE_INSTANCING_COLOR", "	attribute vec3 instanceColor;", "#endif", "#ifdef USE_INSTANCING_MORPH", "	uniform sampler2D morphTexture;", "#endif", "attribute vec3 position;", "attribute vec3 normal;", "attribute vec2 uv;", "#ifdef USE_UV1", "	attribute vec2 uv1;", "#endif", "#ifdef USE_UV2", "	attribute vec2 uv2;", "#endif", "#ifdef USE_UV3", "	attribute vec2 uv3;", "#endif", "#ifdef USE_TANGENT", "	attribute vec4 tangent;", "#endif", "#if defined( USE_COLOR_ALPHA )", "	attribute vec4 color;", "#elif defined( USE_COLOR )", "	attribute vec3 color;", "#endif", "#ifdef USE_SKINNING", "	attribute vec4 skinIndex;", "	attribute vec4 skinWeight;", "#endif", `
`].filter(tf).join(`
`), p = [Az(t), "#define SHADER_TYPE " + t.shaderType, "#define SHADER_NAME " + t.shaderName, d, t.useFog && t.fog ? "#define USE_FOG" : "", t.useFog && t.fogExp2 ? "#define FOG_EXP2" : "", t.alphaToCoverage ? "#define ALPHA_TO_COVERAGE" : "", t.map ? "#define USE_MAP" : "", t.matcap ? "#define USE_MATCAP" : "", t.envMap ? "#define USE_ENVMAP" : "", t.envMap ? "#define " + I : "", t.envMap ? "#define " + C : "", t.envMap ? "#define " + B : "", c ? "#define CUBEUV_TEXEL_WIDTH " + c.texelWidth : "", c ? "#define CUBEUV_TEXEL_HEIGHT " + c.texelHeight : "", c ? "#define CUBEUV_MAX_MIP " + c.maxMip + ".0" : "", t.lightMap ? "#define USE_LIGHTMAP" : "", t.aoMap ? "#define USE_AOMAP" : "", t.bumpMap ? "#define USE_BUMPMAP" : "", t.normalMap ? "#define USE_NORMALMAP" : "", t.normalMapObjectSpace ? "#define USE_NORMALMAP_OBJECTSPACE" : "", t.normalMapTangentSpace ? "#define USE_NORMALMAP_TANGENTSPACE" : "", t.packedNormalMap ? "#define USE_PACKED_NORMALMAP" : "", t.emissiveMap ? "#define USE_EMISSIVEMAP" : "", t.anisotropy ? "#define USE_ANISOTROPY" : "", t.anisotropyMap ? "#define USE_ANISOTROPYMAP" : "", t.clearcoat ? "#define USE_CLEARCOAT" : "", t.clearcoatMap ? "#define USE_CLEARCOATMAP" : "", t.clearcoatRoughnessMap ? "#define USE_CLEARCOAT_ROUGHNESSMAP" : "", t.clearcoatNormalMap ? "#define USE_CLEARCOAT_NORMALMAP" : "", t.dispersion ? "#define USE_DISPERSION" : "", t.retroreflection ? "#define USE_RETROREFLECTION" : "", t.iridescence ? "#define USE_IRIDESCENCE" : "", t.iridescenceMap ? "#define USE_IRIDESCENCEMAP" : "", t.iridescenceThicknessMap ? "#define USE_IRIDESCENCE_THICKNESSMAP" : "", t.specularMap ? "#define USE_SPECULARMAP" : "", t.specularColorMap ? "#define USE_SPECULAR_COLORMAP" : "", t.specularIntensityMap ? "#define USE_SPECULAR_INTENSITYMAP" : "", t.roughnessMap ? "#define USE_ROUGHNESSMAP" : "", t.metalnessMap ? "#define USE_METALNESSMAP" : "", t.alphaMap ? "#define USE_ALPHAMAP" : "", t.alphaTest ? "#define USE_ALPHATEST" : "", t.alphaHash ? "#define USE_ALPHAHASH" : "", t.sheen ? "#define USE_SHEEN" : "", t.sheenColorMap ? "#define USE_SHEEN_COLORMAP" : "", t.sheenRoughnessMap ? "#define USE_SHEEN_ROUGHNESSMAP" : "", t.transmission ? "#define USE_TRANSMISSION" : "", t.transmissionMap ? "#define USE_TRANSMISSIONMAP" : "", t.thicknessMap ? "#define USE_THICKNESSMAP" : "", t.vertexTangents && t.flatShading === false ? "#define USE_TANGENT" : "", t.vertexColors || t.instancingColor ? "#define USE_COLOR" : "", t.vertexAlphas || t.batchingColor ? "#define USE_COLOR_ALPHA" : "", t.vertexUv1s ? "#define USE_UV1" : "", t.vertexUv2s ? "#define USE_UV2" : "", t.vertexUv3s ? "#define USE_UV3" : "", t.pointsUvs ? "#define USE_POINTS_UV" : "", t.gradientMap ? "#define USE_GRADIENTMAP" : "", t.flatShading ? "#define FLAT_SHADED" : "", t.doubleSided ? "#define DOUBLE_SIDED" : "", t.flipSided ? "#define FLIP_SIDED" : "", t.shadowMapEnabled ? "#define USE_SHADOWMAP" : "", t.shadowMapEnabled ? "#define " + g : "", t.premultipliedAlpha ? "#define PREMULTIPLIED_ALPHA" : "", t.numLightProbes > 0 ? "#define USE_LIGHT_PROBES" : "", t.numLightProbeGrids > 0 ? "#define USE_LIGHT_PROBES_GRID" : "", t.decodeVideoTexture ? "#define DECODE_VIDEO_TEXTURE" : "", t.decodeVideoTextureEmissive ? "#define DECODE_VIDEO_TEXTURE_EMISSIVE" : "", t.logarithmicDepthBuffer ? "#define USE_LOGARITHMIC_DEPTH_BUFFER" : "", t.reversedDepthBuffer ? "#define USE_REVERSED_DEPTH_BUFFER" : "", "uniform mat4 viewMatrix;", "uniform vec3 cameraPosition;", "uniform bool isOrthographic;", t.toneMapping !== dg ? "#define TONE_MAPPING" : "", t.toneMapping !== dg ? Gt.tonemapping_pars_fragment : "", t.toneMapping !== dg ? zVA("toneMapping", t.toneMapping) : "", t.dithering ? "#define DITHERING" : "", t.opaque ? "#define OPAQUE" : "", Gt.colorspace_pars_fragment, VVA("linearToOutputTexel", t.outputColorSpace), XVA(), t.useDepthPacking ? "#define DEPTH_PACKING " + t.depthPacking : "", `
`].filter(tf).join(`
`)), a = EU(a), a = zP(a, t), a = XP(a, t), r = EU(r), r = zP(r, t), r = XP(r, t), a = $P(a), r = $P(r), t.isRawShaderMaterial !== true && (y = `#version 300 es
`, m = [E, "#define attribute in", "#define varying out", "#define texture2D texture"].join(`
`) + `
` + m, p = ["#define varying in", t.glslVersion === TV ? "" : "layout(location = 0) out highp vec4 pc_fragColor;", t.glslVersion === TV ? "" : "#define gl_FragColor pc_fragColor", "#define gl_FragDepthEXT gl_FragDepth", "#define texture2D texture", "#define textureCube texture", "#define texture2DProj textureProj", "#define texture2DLodEXT textureLod", "#define texture2DProjLodEXT textureProjLod", "#define textureCubeLodEXT textureLod", "#define texture2DGradEXT textureGrad", "#define texture2DProjGradEXT textureProjGrad", "#define textureCubeGradEXT textureGrad"].join(`
`) + `
` + p);
  const S = y + m + a, b = y + p + r, L = qP(n, n.VERTEX_SHADER, S), x = qP(n, n.FRAGMENT_SHADER, b);
  n.attachShader(f, L), n.attachShader(f, x), t.index0AttributeName !== void 0 ? n.bindAttribLocation(f, 0, t.index0AttributeName) : t.hasPositionAttribute === true && n.bindAttribLocation(f, 0, "position"), n.linkProgram(f);
  function J(P) {
    if (e.debug.checkShaderErrors) {
      const z = n.getProgramInfoLog(f) || "", q = n.getShaderInfoLog(L) || "", H = n.getShaderInfoLog(x) || "", W = z.trim(), _ = q.trim(), nA = H.trim();
      let rA = true, CA = true;
      if (n.getProgramParameter(f, n.LINK_STATUS) === false) if (rA = false, typeof e.debug.onShaderError == "function") e.debug.onShaderError(n, f, L, x);
      else {
        const BA = PP(n, L, "vertex"), hA = PP(n, x, "fragment");
        lt("WebGLProgram: Shader Error " + n.getError() + " - VALIDATE_STATUS " + n.getProgramParameter(f, n.VALIDATE_STATUS) + `

Material Name: ` + P.name + `
Material Type: ` + P.type + `

Program Info Log: ` + W + `
` + BA + `
` + hA);
      }
      else W !== "" ? et("WebGLProgram: Program Info Log:", W) : (_ === "" || nA === "") && (CA = false);
      CA && (P.diagnostics = { runnable: rA, programLog: W, vertexShader: { log: _, prefix: m }, fragmentShader: { log: nA, prefix: p } });
    }
    n.deleteShader(L), n.deleteShader(x), R = new wD(n, f), Y = ePA(n, f);
  }
  let R;
  this.getUniforms = function() {
    return R === void 0 && J(this), R;
  };
  let Y;
  this.getAttributes = function() {
    return Y === void 0 && J(this), Y;
  };
  let O = t.rendererExtensionParallelShaderCompile === false;
  return this.isReady = function() {
    return O === false && (O = n.getProgramParameter(f, WVA)), O;
  }, this.destroy = function() {
    i.releaseStatesOfProgram(this), n.deleteProgram(f), this.program = void 0;
  }, this.type = t.shaderType, this.name = t.shaderName, this.id = KVA++, this.cacheKey = A, this.usedTimes = 1, this.program = f, this.vertexShader = L, this.fragmentShader = x, this;
}
let QPA = 0;
class dPA {
  constructor() {
    this.shaderCache = /* @__PURE__ */ new Map(), this.materialCache = /* @__PURE__ */ new Map();
  }
  update(A, t, i) {
    const n = this._getShaderCacheForMaterial(A);
    return n.has(t) === false && (n.add(t), t.usedTimes++), n.has(i) === false && (n.add(i), i.usedTimes++), this;
  }
  remove(A) {
    const t = this.materialCache.get(A);
    for (const i of t) i.usedTimes--, i.usedTimes === 0 && this.shaderCache.delete(i.code);
    return this.materialCache.delete(A), this;
  }
  getVertexShaderStage(A) {
    return this._getShaderStage(A.vertexShader);
  }
  getFragmentShaderStage(A) {
    return this._getShaderStage(A.fragmentShader);
  }
  dispose() {
    this.shaderCache.clear(), this.materialCache.clear();
  }
  _getShaderCacheForMaterial(A) {
    const t = this.materialCache;
    let i = t.get(A);
    return i === void 0 && (i = /* @__PURE__ */ new Set(), t.set(A, i)), i;
  }
  _getShaderStage(A) {
    const t = this.shaderCache;
    let i = t.get(A);
    return i === void 0 && (i = new hPA(A), t.set(A, i)), i;
  }
}
class hPA {
  constructor(A) {
    this.id = QPA++, this.code = A, this.usedTimes = 0;
  }
}
function fPA(e) {
  return e === PC || e === Jb || e === Yb;
}
function mPA(e, A, t, i, n, s) {
  const a = new OT(), r = new dPA(), g = /* @__PURE__ */ new Set(), I = [], C = /* @__PURE__ */ new Map(), B = i.logarithmicDepthBuffer;
  let c = i.precision;
  const E = { MeshDepthMaterial: "depth", MeshDistanceMaterial: "distance", MeshNormalMaterial: "normal", MeshBasicMaterial: "basic", MeshLambertMaterial: "lambert", MeshPhongMaterial: "phong", MeshToonMaterial: "toon", MeshStandardMaterial: "physical", MeshPhysicalMaterial: "physical", MeshMatcapMaterial: "matcap", LineBasicMaterial: "basic", LineDashedMaterial: "dashed", PointsMaterial: "points", ShadowMaterial: "shadow", SpriteMaterial: "sprite" };
  function d(R) {
    return g.add(R), R === 0 ? "uv" : `uv${R}`;
  }
  function f(R, Y, O, P, z, q) {
    const H = P.fog, W = z.geometry, _ = R.isMeshStandardMaterial || R.isMeshLambertMaterial || R.isMeshPhongMaterial ? P.environment : null, nA = R.isMeshStandardMaterial || R.isMeshLambertMaterial && !R.envMap || R.isMeshPhongMaterial && !R.envMap, rA = A.get(R.envMap || _, nA), CA = rA && rA.mapping === pM ? rA.image.height : null, BA = E[R.type];
    R.precision !== null && (c = i.getMaxPrecision(R.precision), c !== R.precision && et("WebGLProgram.getParameters:", R.precision, "not supported, using", c, "instead."));
    const hA = W.morphAttributes.position || W.morphAttributes.normal || W.morphAttributes.color, mA = hA !== void 0 ? hA.length : 0;
    let IA = 0;
    W.morphAttributes.position !== void 0 && (IA = 1), W.morphAttributes.normal !== void 0 && (IA = 2), W.morphAttributes.color !== void 0 && (IA = 3);
    let V, EA, cA, aA;
    if (BA) {
      const Ge = Ig[BA];
      V = Ge.vertexShader, EA = Ge.fragmentShader;
    } else {
      V = R.vertexShader, EA = R.fragmentShader;
      const Ge = r.getVertexShaderStage(R), he = r.getFragmentShaderStage(R);
      r.update(R, Ge, he), cA = Ge.id, aA = he.id;
    }
    const dA = e.getRenderTarget(), xA = e.state.buffers.depth.getReversed(), te = z.isInstancedMesh === true, vA = z.isBatchedMesh === true, Ae = !!R.map, Fe = !!R.matcap, VA = !!rA, DA = !!R.aoMap, FA = !!R.lightMap, ne = !!R.bumpMap && R.wireframe === false, se = !!R.normalMap, pe = !!R.displacementMap, de = !!R.emissiveMap, Me = !!R.metalnessMap, Te = !!R.roughnessMap, yA = R.anisotropy > 0, gA = R.clearcoat > 0, YA = R.dispersion > 0, eA = R.retroreflectivity > 0, k = R.iridescence > 0, v = R.sheen > 0, F = R.transmission > 0, G = yA && !!R.anisotropyMap, Z = gA && !!R.clearcoatMap, iA = gA && !!R.clearcoatNormalMap, tA = gA && !!R.clearcoatRoughnessMap, fA = k && !!R.iridescenceMap, XA = k && !!R.iridescenceThicknessMap, ie = v && !!R.sheenColorMap, $A = v && !!R.sheenRoughnessMap, ZA = !!R.specularMap, Be = !!R.specularColorMap, Le = !!R.specularIntensityMap, Oe = F && !!R.transmissionMap, LA = F && !!R.thicknessMap, Ee = !!R.gradientMap, NA = !!R.alphaMap, we = R.alphaTest > 0, Ne = !!R.alphaHash, ge = !!R.extensions;
    let _e = dg;
    R.toneMapped && (dA === null || dA.isXRRenderTarget === true) && (_e = e.toneMapping);
    const kA = { shaderID: BA, shaderType: R.type, shaderName: R.name, vertexShader: V, fragmentShader: EA, defines: R.defines, customVertexShaderID: cA, customFragmentShaderID: aA, isRawShaderMaterial: R.isRawShaderMaterial === true, glslVersion: R.glslVersion, precision: c, batching: vA, batchingColor: vA && z._colorsTexture !== null, instancing: te, instancingColor: te && z.instanceColor !== null, instancingMorph: te && z.morphTexture !== null, outputColorSpace: dA === null ? e.outputColorSpace : dA.isXRRenderTarget === true ? dA.texture.colorSpace : Ht.workingColorSpace, alphaToCoverage: !!R.alphaToCoverage, map: Ae, matcap: Fe, envMap: VA, envMapMode: VA && rA.mapping, envMapCubeUVHeight: CA, aoMap: DA, lightMap: FA, bumpMap: ne, normalMap: se, displacementMap: pe, emissiveMap: de, normalMapObjectSpace: se && R.normalMapType === N4A, normalMapTangentSpace: se && R.normalMapType === Tb, packedNormalMap: se && R.normalMapType === Tb && fPA(R.normalMap.format), metalnessMap: Me, roughnessMap: Te, anisotropy: yA, anisotropyMap: G, clearcoat: gA, clearcoatMap: Z, clearcoatNormalMap: iA, clearcoatRoughnessMap: tA, dispersion: YA, retroreflection: eA, iridescence: k, iridescenceMap: fA, iridescenceThicknessMap: XA, sheen: v, sheenColorMap: ie, sheenRoughnessMap: $A, specularMap: ZA, specularColorMap: Be, specularIntensityMap: Le, transmission: F, transmissionMap: Oe, thicknessMap: LA, gradientMap: Ee, opaque: R.transparent === false && R.blending === pf && R.alphaToCoverage === false, alphaMap: NA, alphaTest: we, alphaHash: Ne, combine: R.combine, mapUv: Ae && d(R.map.channel), aoMapUv: DA && d(R.aoMap.channel), lightMapUv: FA && d(R.lightMap.channel), bumpMapUv: ne && d(R.bumpMap.channel), normalMapUv: se && d(R.normalMap.channel), displacementMapUv: pe && d(R.displacementMap.channel), emissiveMapUv: de && d(R.emissiveMap.channel), metalnessMapUv: Me && d(R.metalnessMap.channel), roughnessMapUv: Te && d(R.roughnessMap.channel), anisotropyMapUv: G && d(R.anisotropyMap.channel), clearcoatMapUv: Z && d(R.clearcoatMap.channel), clearcoatNormalMapUv: iA && d(R.clearcoatNormalMap.channel), clearcoatRoughnessMapUv: tA && d(R.clearcoatRoughnessMap.channel), iridescenceMapUv: fA && d(R.iridescenceMap.channel), iridescenceThicknessMapUv: XA && d(R.iridescenceThicknessMap.channel), sheenColorMapUv: ie && d(R.sheenColorMap.channel), sheenRoughnessMapUv: $A && d(R.sheenRoughnessMap.channel), specularMapUv: ZA && d(R.specularMap.channel), specularColorMapUv: Be && d(R.specularColorMap.channel), specularIntensityMapUv: Le && d(R.specularIntensityMap.channel), transmissionMapUv: Oe && d(R.transmissionMap.channel), thicknessMapUv: LA && d(R.thicknessMap.channel), alphaMapUv: NA && d(R.alphaMap.channel), vertexTangents: !!W.attributes.tangent && (se || yA), vertexNormals: !!W.attributes.normal, vertexColors: R.vertexColors, vertexAlphas: R.vertexColors === true && !!W.attributes.color && W.attributes.color.itemSize === 4, pointsUvs: z.isPoints === true && !!W.attributes.uv && (Ae || NA), fog: !!H, useFog: R.fog === true, fogExp2: !!H && H.isFogExp2, flatShading: R.wireframe === false && (R.flatShading === true || W.attributes.normal === void 0 && se === false && (R.isMeshLambertMaterial || R.isMeshPhongMaterial || R.isMeshStandardMaterial || R.isMeshPhysicalMaterial)), sizeAttenuation: R.sizeAttenuation === true, logarithmicDepthBuffer: B, reversedDepthBuffer: xA, skinning: z.isSkinnedMesh === true, hasPositionAttribute: W.attributes.position !== void 0, morphTargets: W.morphAttributes.position !== void 0, morphNormals: W.morphAttributes.normal !== void 0, morphColors: W.morphAttributes.color !== void 0, morphTargetsCount: mA, morphTextureStride: IA, numSunLights: Y.sun.length, numDirLights: Y.directional.length, numPointLights: Y.point.length, numSpotLights: Y.spot.length, numSpotLightMaps: Y.spotLightMap.length, numRectAreaLights: Y.rectArea.length, numHemiLights: Y.hemi.length, numSunLightShadows: Y.sunShadowMap.length, numDirLightShadows: Y.directionalShadowMap.length, numPointLightShadows: Y.pointShadowMap.length, numSpotLightShadows: Y.spotShadowMap.length, numSpotLightShadowsWithMaps: Y.numSpotLightShadowsWithMaps, numLightProbes: Y.numLightProbes, numLightProbeGrids: q.length, numClippingPlanes: s.numPlanes, numClipIntersection: s.numIntersection, dithering: R.dithering, shadowMapEnabled: e.shadowMap.enabled && O.length > 0, shadowMapType: e.shadowMap.type, toneMapping: _e, decodeVideoTexture: Ae && R.map.isVideoTexture === true && Ht.getTransfer(R.map.colorSpace) === ci, decodeVideoTextureEmissive: de && R.emissiveMap.isVideoTexture === true && Ht.getTransfer(R.emissiveMap.colorSpace) === ci, premultipliedAlpha: R.premultipliedAlpha, doubleSided: R.side === As, flipSided: R.side === hs, useDepthPacking: R.depthPacking >= 0, depthPacking: R.depthPacking || 0, index0AttributeName: R.index0AttributeName, extensionClipCullDistance: ge && R.extensions.clipCullDistance === true && t.has("WEBGL_clip_cull_distance"), extensionMultiDraw: (ge && R.extensions.multiDraw === true || vA) && t.has("WEBGL_multi_draw"), rendererExtensionParallelShaderCompile: t.has("KHR_parallel_shader_compile"), customProgramCacheKey: R.customProgramCacheKey() };
    return kA.vertexUv1s = g.has(1), kA.vertexUv2s = g.has(2), kA.vertexUv3s = g.has(3), g.clear(), kA;
  }
  function m(R) {
    const Y = [];
    if (R.shaderID ? Y.push(R.shaderID) : (Y.push(R.customVertexShaderID), Y.push(R.customFragmentShaderID)), R.defines !== void 0) for (const O in R.defines) Y.push(O), Y.push(R.defines[O]);
    return R.isRawShaderMaterial === false && (p(Y, R), y(Y, R), Y.push(e.outputColorSpace)), Y.push(R.customProgramCacheKey), Y.join();
  }
  function p(R, Y) {
    R.push(Y.precision), R.push(Y.outputColorSpace), R.push(Y.envMapMode), R.push(Y.envMapCubeUVHeight), R.push(Y.mapUv), R.push(Y.alphaMapUv), R.push(Y.lightMapUv), R.push(Y.aoMapUv), R.push(Y.bumpMapUv), R.push(Y.normalMapUv), R.push(Y.displacementMapUv), R.push(Y.emissiveMapUv), R.push(Y.metalnessMapUv), R.push(Y.roughnessMapUv), R.push(Y.anisotropyMapUv), R.push(Y.clearcoatMapUv), R.push(Y.clearcoatNormalMapUv), R.push(Y.clearcoatRoughnessMapUv), R.push(Y.iridescenceMapUv), R.push(Y.iridescenceThicknessMapUv), R.push(Y.sheenColorMapUv), R.push(Y.sheenRoughnessMapUv), R.push(Y.specularMapUv), R.push(Y.specularColorMapUv), R.push(Y.specularIntensityMapUv), R.push(Y.transmissionMapUv), R.push(Y.thicknessMapUv), R.push(Y.combine), R.push(Y.fogExp2), R.push(Y.sizeAttenuation), R.push(Y.morphTargetsCount), R.push(Y.morphAttributeCount), R.push(Y.numSunLights), R.push(Y.numDirLights), R.push(Y.numPointLights), R.push(Y.numSpotLights), R.push(Y.numSpotLightMaps), R.push(Y.numHemiLights), R.push(Y.numRectAreaLights), R.push(Y.numSunLightShadows), R.push(Y.numDirLightShadows), R.push(Y.numPointLightShadows), R.push(Y.numSpotLightShadows), R.push(Y.numSpotLightShadowsWithMaps), R.push(Y.numLightProbes), R.push(Y.shadowMapType), R.push(Y.toneMapping), R.push(Y.numClippingPlanes), R.push(Y.numClipIntersection), R.push(Y.depthPacking);
  }
  function y(R, Y) {
    a.disableAll(), Y.instancing && a.enable(0), Y.instancingColor && a.enable(1), Y.instancingMorph && a.enable(2), Y.matcap && a.enable(3), Y.envMap && a.enable(4), Y.normalMapObjectSpace && a.enable(5), Y.normalMapTangentSpace && a.enable(6), Y.clearcoat && a.enable(7), Y.iridescence && a.enable(8), Y.alphaTest && a.enable(9), Y.vertexColors && a.enable(10), Y.vertexAlphas && a.enable(11), Y.vertexUv1s && a.enable(12), Y.vertexUv2s && a.enable(13), Y.vertexUv3s && a.enable(14), Y.vertexTangents && a.enable(15), Y.anisotropy && a.enable(16), Y.alphaHash && a.enable(17), Y.batching && a.enable(18), Y.dispersion && a.enable(19), Y.retroreflection && a.enable(24), Y.batchingColor && a.enable(20), Y.gradientMap && a.enable(21), Y.packedNormalMap && a.enable(22), Y.vertexNormals && a.enable(23), R.push(a.mask), a.disableAll(), Y.fog && a.enable(0), Y.useFog && a.enable(1), Y.flatShading && a.enable(2), Y.logarithmicDepthBuffer && a.enable(3), Y.reversedDepthBuffer && a.enable(4), Y.skinning && a.enable(5), Y.morphTargets && a.enable(6), Y.morphNormals && a.enable(7), Y.morphColors && a.enable(8), Y.premultipliedAlpha && a.enable(9), Y.shadowMapEnabled && a.enable(10), Y.doubleSided && a.enable(11), Y.flipSided && a.enable(12), Y.useDepthPacking && a.enable(13), Y.dithering && a.enable(14), Y.transmission && a.enable(15), Y.sheen && a.enable(16), Y.opaque && a.enable(17), Y.pointsUvs && a.enable(18), Y.decodeVideoTexture && a.enable(19), Y.decodeVideoTextureEmissive && a.enable(20), Y.alphaToCoverage && a.enable(21), Y.numLightProbeGrids > 0 && a.enable(22), Y.hasPositionAttribute && a.enable(23), R.push(a.mask);
  }
  function S(R) {
    const Y = E[R.type];
    let O;
    if (Y) {
      const P = Ig[Y];
      O = Sm.clone(P.uniforms);
    } else O = R.uniforms;
    return O;
  }
  function b(R, Y) {
    let O = C.get(Y);
    return O !== void 0 ? ++O.usedTimes : (O = new EPA(e, Y, R, n), I.push(O), C.set(Y, O)), O;
  }
  function L(R) {
    if (--R.usedTimes === 0) {
      const Y = I.indexOf(R);
      I[Y] = I[I.length - 1], I.pop(), C.delete(R.cacheKey), R.destroy();
    }
  }
  function x(R) {
    r.remove(R);
  }
  function J() {
    r.dispose();
  }
  return { getParameters: f, getProgramCacheKey: m, getUniforms: S, acquireProgram: b, releaseProgram: L, releaseShaderCache: x, programs: I, dispose: J };
}
function pPA() {
  let e = /* @__PURE__ */ new WeakMap();
  function A(a) {
    return e.has(a);
  }
  function t(a) {
    let r = e.get(a);
    return r === void 0 && (r = {}, e.set(a, r)), r;
  }
  function i(a) {
    e.delete(a);
  }
  function n(a, r, g) {
    e.get(a)[r] = g;
  }
  function s() {
    e = /* @__PURE__ */ new WeakMap();
  }
  return { has: A, get: t, remove: i, update: n, dispose: s };
}
function wPA(e, A) {
  return e.groupOrder !== A.groupOrder ? e.groupOrder - A.groupOrder : e.renderOrder !== A.renderOrder ? e.renderOrder - A.renderOrder : e.material.id !== A.material.id ? e.material.id - A.material.id : e.materialVariant !== A.materialVariant ? e.materialVariant - A.materialVariant : e.z !== A.z ? e.z - A.z : e.id - A.id;
}
function ez(e, A) {
  return e.groupOrder !== A.groupOrder ? e.groupOrder - A.groupOrder : e.renderOrder !== A.renderOrder ? e.renderOrder - A.renderOrder : e.z !== A.z ? A.z - e.z : e.id - A.id;
}
function tz() {
  const e = [];
  let A = 0;
  const t = [], i = [], n = [];
  function s() {
    A = 0, t.length = 0, i.length = 0, n.length = 0;
  }
  function a(c) {
    let E = 0;
    return c.isInstancedMesh && (E += 2), c.isSkinnedMesh && (E += 1), E;
  }
  function r(c, E, d, f, m, p) {
    let y = e[A];
    return y === void 0 ? (y = { id: c.id, object: c, geometry: E, material: d, materialVariant: a(c), groupOrder: f, renderOrder: c.renderOrder, z: m, group: p }, e[A] = y) : (y.id = c.id, y.object = c, y.geometry = E, y.material = d, y.materialVariant = a(c), y.groupOrder = f, y.renderOrder = c.renderOrder, y.z = m, y.group = p), A++, y;
  }
  function g(c, E, d, f, m, p, y) {
    y.reversedDepth === true && (m = -m);
    const S = r(c, E, d, f, m, p);
    d.transmission > 0 ? i.push(S) : d.transparent === true ? n.push(S) : t.push(S);
  }
  function I(c, E, d, f, m, p) {
    const y = r(c, E, d, f, m, p);
    d.transmission > 0 ? i.unshift(y) : d.transparent === true ? n.unshift(y) : t.unshift(y);
  }
  function C(c, E) {
    t.length > 1 && t.sort(c || wPA), i.length > 1 && i.sort(E || ez), n.length > 1 && n.sort(E || ez);
  }
  function B() {
    for (let c = A, E = e.length; c < E; c++) {
      const d = e[c];
      if (d.id === null) break;
      d.id = null, d.object = null, d.geometry = null, d.material = null, d.group = null;
    }
  }
  return { opaque: t, transmissive: i, transparent: n, init: s, push: g, unshift: I, finish: B, sort: C };
}
function yPA() {
  let e = /* @__PURE__ */ new WeakMap();
  function A(i, n) {
    const s = e.get(i);
    let a;
    return s === void 0 ? (a = new tz(), e.set(i, [a])) : n >= s.length ? (a = new tz(), s.push(a)) : a = s[n], a;
  }
  function t() {
    e = /* @__PURE__ */ new WeakMap();
  }
  return { get: A, dispose: t };
}
function DPA() {
  const e = {};
  return { get: function(A) {
    if (e[A.id] !== void 0) return e[A.id];
    let t;
    switch (A.type) {
      case "SunLight":
      case "DirectionalLight":
        t = { direction: new uA(), color: new tt() };
        break;
      case "SpotLight":
        t = { position: new uA(), direction: new uA(), color: new tt(), distance: 0, coneCos: 0, penumbraCos: 0, decay: 0 };
        break;
      case "PointLight":
        t = { position: new uA(), color: new tt(), distance: 0, decay: 0 };
        break;
      case "HemisphereLight":
        t = { direction: new uA(), skyColor: new tt(), groundColor: new tt() };
        break;
      case "RectAreaLight":
        t = { color: new tt(), position: new uA(), halfWidth: new uA(), halfHeight: new uA() };
        break;
    }
    return e[A.id] = t, t;
  } };
}
function bPA() {
  const e = {};
  return { get: function(A) {
    if (e[A.id] !== void 0) return e[A.id];
    let t;
    switch (A.type) {
      case "SunLight":
      case "DirectionalLight":
        t = { shadowIntensity: 1, shadowBias: 0, shadowNormalBias: 0, shadowRadius: 1, shadowMapSize: new oe() };
        break;
      case "SpotLight":
        t = { shadowIntensity: 1, shadowBias: 0, shadowNormalBias: 0, shadowRadius: 1, shadowMapSize: new oe() };
        break;
      case "PointLight":
        t = { shadowIntensity: 1, shadowBias: 0, shadowNormalBias: 0, shadowRadius: 1, shadowMapSize: new oe(), shadowCameraNear: 1, shadowCameraFar: 1e3 };
        break;
    }
    return e[A.id] = t, t;
  } };
}
let SPA = 0;
function MPA(e, A) {
  return (A.castShadow ? 2 : 0) - (e.castShadow ? 2 : 0) + (A.map ? 1 : 0) - (e.map ? 1 : 0);
}
function LPA(e) {
  const A = new DPA(), t = bPA(), i = { version: 0, hash: { sunLength: -1, directionalLength: -1, pointLength: -1, spotLength: -1, rectAreaLength: -1, hemiLength: -1, numSunShadows: -1, numDirectionalShadows: -1, numPointShadows: -1, numSpotShadows: -1, numSpotMaps: -1, numLightProbes: -1 }, ambient: [0, 0, 0], probe: [], sun: [], sunShadow: [], sunShadowMap: [], sunShadowMatrix: [], sunShadowCascade: [], directional: [], directionalShadow: [], directionalShadowMap: [], directionalShadowMatrix: [], spot: [], spotLightMap: [], spotShadow: [], spotShadowMap: [], spotLightMatrix: [], rectArea: [], rectAreaLTC1: null, rectAreaLTC2: null, point: [], pointShadow: [], pointShadowMap: [], pointShadowMatrix: [], hemi: [], numSpotLightShadowsWithMaps: 0, numLightProbes: 0 };
  for (let I = 0; I < 9; I++) i.probe.push(new uA());
  const n = new uA(), s = new Qt(), a = new Qt();
  function r(I) {
    let C = 0, B = 0, c = 0;
    for (let z = 0; z < 9; z++) i.probe[z].set(0, 0, 0);
    let E = 0, d = 0, f = 0, m = 0, p = 0, y = 0, S = 0, b = 0, L = 0, x = 0, J = 0, R = 0, Y = 0, O = 0;
    I.sort(MPA);
    for (let z = 0, q = I.length; z < q; z++) {
      const H = I[z], W = H.color, _ = H.intensity, nA = H.distance;
      let rA = null;
      if (H.shadow && H.shadow.map && (H.shadow.map.texture.format === PC ? rA = H.shadow.map.texture : rA = H.shadow.map.depthTexture || H.shadow.map.texture), H.isAmbientLight) C += W.r * _, B += W.g * _, c += W.b * _;
      else if (H.isLightProbe) {
        for (let CA = 0; CA < 9; CA++) i.probe[CA].addScaledVector(H.sh.coefficients[CA], _);
        O++;
      } else if (H.isSunLight) {
        const CA = A.get(H);
        if (CA.color.copy(H.color).multiplyScalar(H.intensity), H.castShadow) {
          const BA = H.shadow, hA = t.get(H);
          hA.shadowIntensity = BA.intensity, hA.shadowBias = BA.bias, hA.shadowNormalBias = BA.normalBias, hA.shadowRadius = BA.radius, hA.shadowMapSize.copy(BA.mapSize).multiply(BA.getFrameExtents()), i.sunShadow[d] = hA, i.sunShadowMap[d] = rA;
          const mA = BA.getViewportCount();
          for (let IA = 0; IA < mA; IA++) i.sunShadowMatrix[f + IA] = BA.getMatrix(IA), i.sunShadowCascade[f + IA] = BA._cascadeData[IA];
          f += mA, d++;
        }
        i.sun[E] = CA, E++;
      } else if (H.isDirectionalLight) {
        const CA = A.get(H);
        if (CA.color.copy(H.color).multiplyScalar(H.intensity), H.castShadow) {
          const BA = H.shadow, hA = t.get(H);
          hA.shadowIntensity = BA.intensity, hA.shadowBias = BA.bias, hA.shadowNormalBias = BA.normalBias, hA.shadowRadius = BA.radius, hA.shadowMapSize = BA.mapSize, i.directionalShadow[m] = hA, i.directionalShadowMap[m] = rA, i.directionalShadowMatrix[m] = H.shadow.matrix, L++;
        }
        i.directional[m] = CA, m++;
      } else if (H.isSpotLight) {
        const CA = A.get(H);
        CA.position.setFromMatrixPosition(H.matrixWorld), CA.color.copy(W).multiplyScalar(_), CA.distance = nA, CA.coneCos = Math.cos(H.angle), CA.penumbraCos = Math.cos(H.angle * (1 - H.penumbra)), CA.decay = H.decay, i.spot[y] = CA;
        const BA = H.shadow;
        if (H.map && (i.spotLightMap[R] = H.map, R++, BA.updateMatrices(H), H.castShadow && Y++), i.spotLightMatrix[y] = BA.matrix, H.castShadow) {
          const hA = t.get(H);
          hA.shadowIntensity = BA.intensity, hA.shadowBias = BA.bias, hA.shadowNormalBias = BA.normalBias, hA.shadowRadius = BA.radius, hA.shadowMapSize = BA.mapSize, i.spotShadow[y] = hA, i.spotShadowMap[y] = rA, J++;
        }
        y++;
      } else if (H.isRectAreaLight) {
        const CA = A.get(H);
        CA.color.copy(W).multiplyScalar(_), CA.halfWidth.set(H.width * 0.5, 0, 0), CA.halfHeight.set(0, H.height * 0.5, 0), i.rectArea[S] = CA, S++;
      } else if (H.isPointLight) {
        const CA = A.get(H);
        if (CA.color.copy(H.color).multiplyScalar(H.intensity), CA.distance = H.distance, CA.decay = H.decay, H.castShadow) {
          const BA = H.shadow, hA = t.get(H);
          hA.shadowIntensity = BA.intensity, hA.shadowBias = BA.bias, hA.shadowNormalBias = BA.normalBias, hA.shadowRadius = BA.radius, hA.shadowMapSize = BA.mapSize, hA.shadowCameraNear = BA.camera.near, hA.shadowCameraFar = BA.camera.far, i.pointShadow[p] = hA, i.pointShadowMap[p] = rA, i.pointShadowMatrix[p] = H.shadow.matrix, x++;
        }
        i.point[p] = CA, p++;
      } else if (H.isHemisphereLight) {
        const CA = A.get(H);
        CA.skyColor.copy(H.color).multiplyScalar(_), CA.groundColor.copy(H.groundColor).multiplyScalar(_), i.hemi[b] = CA, b++;
      }
    }
    S > 0 && (e.has("OES_texture_float_linear") === true ? (i.rectAreaLTC1 = Je.LTC_FLOAT_1, i.rectAreaLTC2 = Je.LTC_FLOAT_2) : (i.rectAreaLTC1 = Je.LTC_HALF_1, i.rectAreaLTC2 = Je.LTC_HALF_2)), i.ambient[0] = C, i.ambient[1] = B, i.ambient[2] = c;
    const P = i.hash;
    (P.sunLength !== E || P.directionalLength !== m || P.pointLength !== p || P.spotLength !== y || P.rectAreaLength !== S || P.hemiLength !== b || P.numSunShadows !== d || P.numDirectionalShadows !== L || P.numPointShadows !== x || P.numSpotShadows !== J || P.numSpotMaps !== R || P.numLightProbes !== O) && (i.sun.length = E, i.directional.length = m, i.spot.length = y, i.rectArea.length = S, i.point.length = p, i.hemi.length = b, i.sunShadow.length = d, i.sunShadowMap.length = d, i.sunShadowMatrix.length = f, i.sunShadowCascade.length = f, i.directionalShadow.length = L, i.directionalShadowMap.length = L, i.directionalShadowMatrix.length = L, i.pointShadow.length = x, i.pointShadowMap.length = x, i.pointShadowMatrix.length = x, i.spotShadow.length = J, i.spotShadowMap.length = J, i.spotLightMatrix.length = J + R - Y, i.spotLightMap.length = R, i.numSpotLightShadowsWithMaps = Y, i.numLightProbes = O, P.sunLength = E, P.directionalLength = m, P.pointLength = p, P.spotLength = y, P.rectAreaLength = S, P.hemiLength = b, P.numSunShadows = d, P.numDirectionalShadows = L, P.numPointShadows = x, P.numSpotShadows = J, P.numSpotMaps = R, P.numLightProbes = O, i.version = SPA++);
  }
  function g(I, C) {
    let B = 0, c = 0, E = 0, d = 0, f = 0, m = 0;
    const p = C.matrixWorldInverse;
    for (let y = 0, S = I.length; y < S; y++) {
      const b = I[y];
      if (b.isSunLight) {
        const L = i.sun[B];
        L.direction.setFromMatrixPosition(b.matrixWorld), L.direction.transformDirection(p), B++;
      } else if (b.isDirectionalLight) {
        const L = i.directional[c];
        L.direction.setFromMatrixPosition(b.matrixWorld), n.setFromMatrixPosition(b.target.matrixWorld), L.direction.sub(n), L.direction.transformDirection(p), c++;
      } else if (b.isSpotLight) {
        const L = i.spot[d];
        L.position.setFromMatrixPosition(b.matrixWorld), L.position.applyMatrix4(p), L.direction.setFromMatrixPosition(b.matrixWorld), n.setFromMatrixPosition(b.target.matrixWorld), L.direction.sub(n), L.direction.transformDirection(p), d++;
      } else if (b.isRectAreaLight) {
        const L = i.rectArea[f];
        L.position.setFromMatrixPosition(b.matrixWorld), L.position.applyMatrix4(p), a.identity(), s.copy(b.matrixWorld), s.premultiply(p), a.extractRotation(s), L.halfWidth.set(b.width * 0.5, 0, 0), L.halfHeight.set(0, b.height * 0.5, 0), L.halfWidth.applyMatrix4(a), L.halfHeight.applyMatrix4(a), f++;
      } else if (b.isPointLight) {
        const L = i.point[E];
        L.position.setFromMatrixPosition(b.matrixWorld), L.position.applyMatrix4(p), E++;
      } else if (b.isHemisphereLight) {
        const L = i.hemi[m];
        L.direction.setFromMatrixPosition(b.matrixWorld), L.direction.transformDirection(p), m++;
      }
    }
  }
  return { setup: r, setupView: g, state: i };
}
function iz(e) {
  const A = new LPA(e), t = [], i = [], n = [];
  function s(c) {
    B.camera = c, t.length = 0, i.length = 0, n.length = 0;
  }
  function a(c) {
    t.push(c);
  }
  function r(c) {
    i.push(c);
  }
  function g(c) {
    n.push(c);
  }
  function I() {
    A.setup(t);
  }
  function C(c) {
    A.setupView(t, c);
  }
  const B = { lightsArray: t, shadowsArray: i, lightProbeGridArray: n, camera: null, lights: A, transmissionRenderTarget: {}, textureUnits: 0 };
  return { init: s, state: B, setupLights: I, setupLightsView: C, pushLight: a, pushShadow: r, pushLightProbeGrid: g };
}
function NPA(e) {
  let A = /* @__PURE__ */ new WeakMap();
  function t(n, s = 0) {
    const a = A.get(n);
    let r;
    return a === void 0 ? (r = new iz(e), A.set(n, [r])) : s >= a.length ? (r = new iz(e), a.push(r)) : r = a[s], r;
  }
  function i() {
    A = /* @__PURE__ */ new WeakMap();
  }
  return { get: t, dispose: i };
}
const kPA = `void main() {
	gl_Position = vec4( position, 1.0 );
}`, vPA = `uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`, RPA = [new uA(1, 0, 0), new uA(-1, 0, 0), new uA(0, 1, 0), new uA(0, -1, 0), new uA(0, 0, 1), new uA(0, 0, -1)], FPA = [new uA(0, -1, 0), new uA(0, -1, 0), new uA(0, 0, 1), new uA(0, 0, -1), new uA(0, -1, 0), new uA(0, -1, 0)], nz = new Qt(), Yh = new uA(), $R = new uA();
function xPA(e, A, t) {
  let i = new KT();
  const n = new oe(), s = new oe(), a = new Si(), r = new C3A(), g = new u3A(), I = {}, C = t.maxTextureSize, B = { [Bc]: hs, [hs]: Bc, [As]: As }, c = new Ls({ defines: { VSM_SAMPLES: 8 }, uniforms: { shadow_pass: { value: null }, resolution: { value: new oe() }, radius: { value: 4 } }, vertexShader: kPA, fragmentShader: vPA }), E = c.clone();
  E.defines.HORIZONTAL_PASS = 1;
  const d = new ui();
  d.setAttribute("position", new Da(new Float32Array([-1, -1, 0.5, 3, -1, 0.5, -1, 3, 0.5]), 3));
  const f = new ue(d, c), m = this;
  this.enabled = false, this.autoUpdate = true, this.needsUpdate = false, this.type = mf;
  let p = this.type;
  this.render = function(x, J, R) {
    if (m.enabled === false || m.autoUpdate === false && m.needsUpdate === false || x.length === 0) return;
    this.type === s4A && (et("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."), this.type = mf);
    const Y = e.getRenderTarget(), O = e.getActiveCubeFace(), P = e.getActiveMipmapLevel(), z = e.state;
    z.setBlending(Qg), z.buffers.depth.getReversed() === true ? z.buffers.color.setClear(0, 0, 0, 0) : z.buffers.color.setClear(1, 1, 1, 1), z.buffers.depth.setTest(true), z.setScissorTest(false);
    const q = p !== this.type;
    q && J.traverse(function(H) {
      H.material && (Array.isArray(H.material) ? H.material.forEach((W) => W.needsUpdate = true) : H.material.needsUpdate = true);
    });
    for (let H = 0, W = x.length; H < W; H++) {
      const _ = x[H], nA = _.shadow;
      if (nA === void 0) {
        et("WebGLShadowMap:", _, "has no shadow.");
        continue;
      }
      if (nA.autoUpdate === false && nA.needsUpdate === false) continue;
      n.copy(nA.mapSize);
      const rA = nA.getFrameExtents();
      n.multiply(rA), s.copy(nA.mapSize), (n.x > C || n.y > C) && (n.x > C && (s.x = Math.floor(C / rA.x), n.x = s.x * rA.x, nA.mapSize.x = s.x), n.y > C && (s.y = Math.floor(C / rA.y), n.y = s.y * rA.y, nA.mapSize.y = s.y));
      const CA = e.state.buffers.depth.getReversed();
      if (nA.camera._reversedDepth = CA, nA.map === null || q === true) {
        if (nA.map !== null && (nA.map.depthTexture !== null && (nA.map.depthTexture.dispose(), nA.map.depthTexture = null), nA.map.dispose()), this.type === $h) {
          if (_.isPointLight) {
            et("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");
            continue;
          }
          nA.map = new Ps(n.x, n.y, { format: PC, type: ya, minFilter: Un, magFilter: Un, generateMipmaps: false }), nA.map.texture.name = _.name + ".shadowMap", nA.map.depthTexture = new wm(n.x, n.y, Fo), nA.map.depthTexture.name = _.name + ".shadowMapDepth", nA.map.depthTexture.format = Hl, nA.map.depthTexture.compareFunction = null, nA.map.depthTexture.minFilter = Gn, nA.map.depthTexture.magFilter = Gn;
        } else _.isPointLight ? (nA.map = new OrA(n.x), nA.map.depthTexture = new N6A(n.x, wg)) : (nA.map = new Ps(n.x, n.y), nA.map.depthTexture = new wm(n.x, n.y, wg)), nA.map.depthTexture.name = _.name + ".shadowMap", nA.map.depthTexture.format = Hl, this.type === mf ? (nA.map.depthTexture.compareFunction = CA ? jT : UT, nA.map.depthTexture.minFilter = Un, nA.map.depthTexture.magFilter = Un) : (nA.map.depthTexture.compareFunction = null, nA.map.depthTexture.minFilter = Gn, nA.map.depthTexture.magFilter = Gn);
        nA.camera.updateProjectionMatrix();
      }
      nA.map.isWebGLCubeRenderTarget !== true && (nA.map.width !== n.x || nA.map.height !== n.y) && nA.map.setSize(n.x, n.y);
      const BA = nA.map.isWebGLCubeRenderTarget ? 6 : nA.getViewportCount();
      _.isPointLight !== true && nA.updateMatrices(_, R);
      for (let hA = 0; hA < BA; hA++) {
        const mA = nA.getCamera(hA);
        if (_.isPointLight) {
          const IA = nA.camera, V = nA.matrix, EA = _.distance || IA.far;
          EA !== IA.far && (IA.far = EA, IA.updateProjectionMatrix()), Yh.setFromMatrixPosition(_.matrixWorld), IA.position.copy(Yh), $R.copy(IA.position), $R.add(RPA[hA]), IA.up.copy(FPA[hA]), IA.lookAt($R), IA.updateMatrixWorld(), V.makeTranslation(-Yh.x, -Yh.y, -Yh.z), nz.multiplyMatrices(IA.projectionMatrix, IA.matrixWorldInverse), nA._frustum.setFromProjectionMatrix(nz, IA.coordinateSystem, IA.reversedDepth);
        }
        if (nA.map.isWebGLCubeRenderTarget) e.setRenderTarget(nA.map, hA), e.clear();
        else {
          hA === 0 && (e.setRenderTarget(nA.map), e.clear());
          const IA = nA.getViewport(hA);
          a.set(s.x * IA.x, s.y * IA.y, s.x * IA.z, s.y * IA.w), z.viewport(a);
        }
        i = nA.getFrustum(hA), b(J, R, mA, _, this.type);
      }
      nA.isPointLightShadow !== true && this.type === $h && y(nA, R), nA.needsUpdate = false;
    }
    p = this.type, m.needsUpdate = false, e.setRenderTarget(Y, O, P);
  };
  function y(x, J) {
    const R = A.update(f);
    c.defines.VSM_SAMPLES !== x.blurSamples && (c.defines.VSM_SAMPLES = x.blurSamples, E.defines.VSM_SAMPLES = x.blurSamples, c.needsUpdate = true, E.needsUpdate = true), x.mapPass === null ? x.mapPass = new Ps(n.x, n.y, { format: PC, type: ya }) : (x.mapPass.width !== x.map.width || x.mapPass.height !== x.map.height) && x.mapPass.setSize(x.map.width, x.map.height), c.uniforms.shadow_pass.value = x.map.depthTexture, c.uniforms.resolution.value.set(x.map.width, x.map.height), c.uniforms.radius.value = x.radius, e.setRenderTarget(x.mapPass), e.clear(), e.renderBufferDirect(J, null, R, c, f, null), E.uniforms.shadow_pass.value = x.mapPass.texture, E.uniforms.resolution.value.set(x.map.width, x.map.height), E.uniforms.radius.value = x.radius, e.setRenderTarget(x.map), e.clear(), e.renderBufferDirect(J, null, R, E, f, null);
  }
  function S(x, J, R, Y) {
    let O = null;
    const P = R.isPointLight === true ? x.customDistanceMaterial : x.customDepthMaterial;
    if (P !== void 0) O = P;
    else if (O = R.isPointLight === true ? g : r, e.localClippingEnabled && J.clipShadows === true && Array.isArray(J.clippingPlanes) && J.clippingPlanes.length !== 0 || J.displacementMap && J.displacementScale !== 0 || J.alphaMap && J.alphaTest > 0 || J.map && J.alphaTest > 0 || J.alphaToCoverage === true) {
      const z = O.uuid, q = J.uuid;
      let H = I[z];
      H === void 0 && (H = {}, I[z] = H);
      let W = H[q];
      W === void 0 && (W = O.clone(), H[q] = W, J.addEventListener("dispose", L)), O = W;
    }
    if (O.visible = J.visible, O.wireframe = J.wireframe, Y === $h ? O.side = J.shadowSide !== null ? J.shadowSide : J.side : O.side = J.shadowSide !== null ? J.shadowSide : B[J.side], O.alphaMap = J.alphaMap, O.alphaTest = J.alphaToCoverage === true ? 0.5 : J.alphaTest, O.map = J.map, O.clipShadows = J.clipShadows, O.clippingPlanes = J.clippingPlanes, O.clipIntersection = J.clipIntersection, O.displacementMap = J.displacementMap, O.displacementScale = J.displacementScale, O.displacementBias = J.displacementBias, O.wireframeLinewidth = J.wireframeLinewidth, O.linewidth = J.linewidth, R.isPointLight === true && O.isMeshDistanceMaterial === true) {
      const z = e.properties.get(O);
      z.light = R;
    }
    return O;
  }
  function b(x, J, R, Y, O) {
    if (x.visible === false) return;
    if (x.layers.test(J.layers) && (x.isMesh || x.isLine || x.isPoints) && (x.castShadow || x.receiveShadow && O === $h) && (!x.frustumCulled || x.intersectsFrustum(i))) {
      x.modelViewMatrix.multiplyMatrices(R.matrixWorldInverse, x.matrixWorld);
      const q = A.update(x), H = x.material;
      if (Array.isArray(H)) {
        const W = q.groups;
        for (let _ = 0, nA = W.length; _ < nA; _++) {
          const rA = W[_], CA = H[rA.materialIndex];
          if (CA && CA.visible) {
            const BA = S(x, CA, Y, O);
            x.onBeforeShadow(e, x, J, R, q, BA, rA), e.renderBufferDirect(R, null, q, BA, x, rA), x.onAfterShadow(e, x, J, R, q, BA, rA);
          }
        }
      } else if (H.visible) {
        const W = S(x, H, Y, O);
        x.onBeforeShadow(e, x, J, R, q, W, null), e.renderBufferDirect(R, null, q, W, x, null), x.onAfterShadow(e, x, J, R, q, W, null);
      }
    }
    const z = x.children;
    for (let q = 0, H = z.length; q < H; q++) b(z[q], J, R, Y, O);
  }
  function L(x) {
    x.target.removeEventListener("dispose", L);
    for (const R in I) {
      const Y = I[R], O = x.target.uuid;
      O in Y && (Y[O].dispose(), delete Y[O]);
    }
  }
}
function GPA(e, A) {
  function t() {
    let LA = false;
    const Ee = new Si();
    let NA = null;
    const we = new Si(0, 0, 0, 0);
    return { setMask: function(Ne) {
      NA !== Ne && !LA && (e.colorMask(Ne, Ne, Ne, Ne), NA = Ne);
    }, setLocked: function(Ne) {
      LA = Ne;
    }, setClear: function(Ne, ge, _e, kA, Ge) {
      Ge === true && (Ne *= kA, ge *= kA, _e *= kA), Ee.set(Ne, ge, _e, kA), we.equals(Ee) === false && (e.clearColor(Ne, ge, _e, kA), we.copy(Ee));
    }, reset: function() {
      LA = false, NA = null, we.set(-1, 0, 0, 0);
    } };
  }
  function i() {
    let LA = false, Ee = false, NA = null, we = null, Ne = null;
    return { setReversed: function(ge) {
      if (Ee !== ge) {
        const _e = A.get("EXT_clip_control");
        ge ? _e.clipControlEXT(_e.LOWER_LEFT_EXT, _e.ZERO_TO_ONE_EXT) : _e.clipControlEXT(_e.LOWER_LEFT_EXT, _e.NEGATIVE_ONE_TO_ONE_EXT), Ee = ge;
        const kA = Ne;
        Ne = null, this.setClear(kA);
      }
    }, getReversed: function() {
      return Ee;
    }, setTest: function(ge) {
      ge ? dA(e.DEPTH_TEST) : xA(e.DEPTH_TEST);
    }, setMask: function(ge) {
      NA !== ge && !LA && (e.depthMask(ge), NA = ge);
    }, setFunc: function(ge) {
      if (Ee && (ge = O4A[ge]), we !== ge) {
        switch (ge) {
          case bG:
            e.depthFunc(e.NEVER);
            break;
          case SG:
            e.depthFunc(e.ALWAYS);
            break;
          case MG:
            e.depthFunc(e.LESS);
            break;
          case um:
            e.depthFunc(e.LEQUAL);
            break;
          case LG:
            e.depthFunc(e.EQUAL);
            break;
          case NG:
            e.depthFunc(e.GEQUAL);
            break;
          case kG:
            e.depthFunc(e.GREATER);
            break;
          case vG:
            e.depthFunc(e.NOTEQUAL);
            break;
          default:
            e.depthFunc(e.LEQUAL);
        }
        we = ge;
      }
    }, setLocked: function(ge) {
      LA = ge;
    }, setClear: function(ge) {
      Ne !== ge && (Ne = ge, Ee && (ge = 1 - ge), e.clearDepth(ge));
    }, reset: function() {
      LA = false, NA = null, we = null, Ne = null, Ee = false;
    } };
  }
  function n() {
    let LA = false, Ee = null, NA = null, we = null, Ne = null, ge = null, _e = null, kA = null, Ge = null;
    return { setTest: function(he) {
      LA || (he ? dA(e.STENCIL_TEST) : xA(e.STENCIL_TEST));
    }, setMask: function(he) {
      Ee !== he && !LA && (e.stencilMask(he), Ee = he);
    }, setFunc: function(he, it, ut) {
      (NA !== he || we !== it || Ne !== ut) && (e.stencilFunc(he, it, ut), NA = he, we = it, Ne = ut);
    }, setOp: function(he, it, ut) {
      (ge !== he || _e !== it || kA !== ut) && (e.stencilOp(he, it, ut), ge = he, _e = it, kA = ut);
    }, setLocked: function(he) {
      LA = he;
    }, setClear: function(he) {
      Ge !== he && (e.clearStencil(he), Ge = he);
    }, reset: function() {
      LA = false, Ee = null, NA = null, we = null, Ne = null, ge = null, _e = null, kA = null, Ge = null;
    } };
  }
  const s = new t(), a = new i(), r = new n(), g = /* @__PURE__ */ new WeakMap(), I = /* @__PURE__ */ new WeakMap();
  let C = {}, B = {}, c = {}, E = /* @__PURE__ */ new WeakMap(), d = [], f = null, m = false, p = null, y = null, S = null, b = null, L = null, x = null, J = null, R = new tt(0, 0, 0), Y = 0, O = false, P = null, z = null, q = null, H = null, W = null;
  const _ = e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
  let nA = false, rA = 0;
  const CA = e.getParameter(e.VERSION);
  CA.indexOf("WebGL") !== -1 ? (rA = parseFloat(/^WebGL (\d)/.exec(CA)[1]), nA = rA >= 1) : CA.indexOf("OpenGL ES") !== -1 && (rA = parseFloat(/^OpenGL ES (\d)/.exec(CA)[1]), nA = rA >= 2);
  let BA = null, hA = {};
  const mA = e.getParameter(e.SCISSOR_BOX), IA = e.getParameter(e.VIEWPORT), V = new Si().fromArray(mA), EA = new Si().fromArray(IA);
  function cA(LA, Ee, NA, we) {
    const Ne = new Uint8Array(4), ge = e.createTexture();
    e.bindTexture(LA, ge), e.texParameteri(LA, e.TEXTURE_MIN_FILTER, e.NEAREST), e.texParameteri(LA, e.TEXTURE_MAG_FILTER, e.NEAREST);
    for (let _e = 0; _e < NA; _e++) LA === e.TEXTURE_3D || LA === e.TEXTURE_2D_ARRAY ? e.texImage3D(Ee, 0, e.RGBA, 1, 1, we, 0, e.RGBA, e.UNSIGNED_BYTE, Ne) : e.texImage2D(Ee + _e, 0, e.RGBA, 1, 1, 0, e.RGBA, e.UNSIGNED_BYTE, Ne);
    return ge;
  }
  const aA = {};
  aA[e.TEXTURE_2D] = cA(e.TEXTURE_2D, e.TEXTURE_2D, 1), aA[e.TEXTURE_CUBE_MAP] = cA(e.TEXTURE_CUBE_MAP, e.TEXTURE_CUBE_MAP_POSITIVE_X, 6), aA[e.TEXTURE_2D_ARRAY] = cA(e.TEXTURE_2D_ARRAY, e.TEXTURE_2D_ARRAY, 1, 1), aA[e.TEXTURE_3D] = cA(e.TEXTURE_3D, e.TEXTURE_3D, 1, 1), s.setClear(0, 0, 0, 1), a.setClear(1), r.setClear(0), dA(e.DEPTH_TEST), a.setFunc(um), ne(false), se(RV), dA(e.CULL_FACE), DA(Qg);
  function dA(LA) {
    C[LA] !== true && (e.enable(LA), C[LA] = true);
  }
  function xA(LA) {
    C[LA] !== false && (e.disable(LA), C[LA] = false);
  }
  function te(LA, Ee) {
    return c[LA] !== Ee ? (e.bindFramebuffer(LA, Ee), c[LA] = Ee, LA === e.DRAW_FRAMEBUFFER && (c[e.FRAMEBUFFER] = Ee), LA === e.FRAMEBUFFER && (c[e.DRAW_FRAMEBUFFER] = Ee), true) : false;
  }
  function vA(LA, Ee) {
    let NA = d, we = false;
    if (LA) {
      NA = E.get(Ee), NA === void 0 && (NA = [], E.set(Ee, NA));
      const Ne = LA.textures;
      if (NA.length !== Ne.length || NA[0] !== e.COLOR_ATTACHMENT0) {
        for (let ge = 0, _e = Ne.length; ge < _e; ge++) NA[ge] = e.COLOR_ATTACHMENT0 + ge;
        NA.length = Ne.length, we = true;
      }
    } else NA[0] !== e.BACK && (NA[0] = e.BACK, we = true);
    we && e.drawBuffers(NA);
  }
  function Ae(LA) {
    return f !== LA ? (e.useProgram(LA), f = LA, true) : false;
  }
  const Fe = { [CE]: e.FUNC_ADD, [o4A]: e.FUNC_SUBTRACT, [r4A]: e.FUNC_REVERSE_SUBTRACT };
  Fe[g4A] = e.MIN, Fe[l4A] = e.MAX;
  const VA = { [I4A]: e.ZERO, [c4A]: e.ONE, [C4A]: e.SRC_COLOR, [zoA]: e.SRC_ALPHA, [h4A]: e.SRC_ALPHA_SATURATE, [Q4A]: e.DST_COLOR, [B4A]: e.DST_ALPHA, [u4A]: e.ONE_MINUS_SRC_COLOR, [XoA]: e.ONE_MINUS_SRC_ALPHA, [d4A]: e.ONE_MINUS_DST_COLOR, [E4A]: e.ONE_MINUS_DST_ALPHA, [f4A]: e.CONSTANT_COLOR, [m4A]: e.ONE_MINUS_CONSTANT_COLOR, [p4A]: e.CONSTANT_ALPHA, [w4A]: e.ONE_MINUS_CONSTANT_ALPHA };
  function DA(LA, Ee, NA, we, Ne, ge, _e, kA, Ge, he) {
    if (LA === Qg) {
      m === true && (xA(e.BLEND), m = false);
      return;
    }
    if (m === false && (dA(e.BLEND), m = true), LA !== a4A) {
      if (LA !== p || he !== O) {
        if ((y !== CE || L !== CE) && (e.blendEquation(e.FUNC_ADD), y = CE, L = CE), he) switch (LA) {
          case pf:
            e.blendFuncSeparate(e.ONE, e.ONE_MINUS_SRC_ALPHA, e.ONE, e.ONE_MINUS_SRC_ALPHA);
            break;
          case DG:
            e.blendFunc(e.ONE, e.ONE);
            break;
          case FV:
            e.blendFuncSeparate(e.ZERO, e.ONE_MINUS_SRC_COLOR, e.ZERO, e.ONE);
            break;
          case xV:
            e.blendFuncSeparate(e.DST_COLOR, e.ONE_MINUS_SRC_ALPHA, e.ZERO, e.ONE);
            break;
          default:
            lt("WebGLState: Invalid blending: ", LA);
            break;
        }
        else switch (LA) {
          case pf:
            e.blendFuncSeparate(e.SRC_ALPHA, e.ONE_MINUS_SRC_ALPHA, e.ONE, e.ONE_MINUS_SRC_ALPHA);
            break;
          case DG:
            e.blendFuncSeparate(e.SRC_ALPHA, e.ONE, e.ONE, e.ONE);
            break;
          case FV:
            lt("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");
            break;
          case xV:
            lt("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");
            break;
          default:
            lt("WebGLState: Invalid blending: ", LA);
            break;
        }
        S = null, b = null, x = null, J = null, R.set(0, 0, 0), Y = 0, p = LA, O = he;
      }
      return;
    }
    Ne = Ne || Ee, ge = ge || NA, _e = _e || we, (Ee !== y || Ne !== L) && (e.blendEquationSeparate(Fe[Ee], Fe[Ne]), y = Ee, L = Ne), (NA !== S || we !== b || ge !== x || _e !== J) && (e.blendFuncSeparate(VA[NA], VA[we], VA[ge], VA[_e]), S = NA, b = we, x = ge, J = _e), (kA.equals(R) === false || Ge !== Y) && (e.blendColor(kA.r, kA.g, kA.b, Ge), R.copy(kA), Y = Ge), p = LA, O = false;
  }
  function FA(LA, Ee) {
    LA.side === As ? xA(e.CULL_FACE) : dA(e.CULL_FACE);
    let NA = LA.side === hs;
    Ee && (NA = !NA), ne(NA), LA.blending === pf && LA.transparent === false ? DA(Qg) : DA(LA.blending, LA.blendEquation, LA.blendSrc, LA.blendDst, LA.blendEquationAlpha, LA.blendSrcAlpha, LA.blendDstAlpha, LA.blendColor, LA.blendAlpha, LA.premultipliedAlpha), a.setFunc(LA.depthFunc), a.setTest(LA.depthTest), a.setMask(LA.depthWrite), s.setMask(LA.colorWrite);
    const we = LA.stencilWrite;
    r.setTest(we), we && (r.setMask(LA.stencilWriteMask), r.setFunc(LA.stencilFunc, LA.stencilRef, LA.stencilFuncMask), r.setOp(LA.stencilFail, LA.stencilZFail, LA.stencilZPass)), de(LA.polygonOffset, LA.polygonOffsetFactor, LA.polygonOffsetUnits), LA.alphaToCoverage === true ? dA(e.SAMPLE_ALPHA_TO_COVERAGE) : xA(e.SAMPLE_ALPHA_TO_COVERAGE);
  }
  function ne(LA) {
    P !== LA && (LA ? e.frontFace(e.CW) : e.frontFace(e.CCW), P = LA);
  }
  function se(LA) {
    LA !== i4A ? (dA(e.CULL_FACE), LA !== z && (LA === RV ? e.cullFace(e.BACK) : LA === n4A ? e.cullFace(e.FRONT) : e.cullFace(e.FRONT_AND_BACK))) : xA(e.CULL_FACE), z = LA;
  }
  function pe(LA) {
    LA !== q && (nA && e.lineWidth(LA), q = LA);
  }
  function de(LA, Ee, NA) {
    LA ? (dA(e.POLYGON_OFFSET_FILL), (H !== Ee || W !== NA) && (H = Ee, W = NA, a.getReversed() && (Ee = -Ee), e.polygonOffset(Ee, NA))) : xA(e.POLYGON_OFFSET_FILL);
  }
  function Me(LA) {
    LA ? dA(e.SCISSOR_TEST) : xA(e.SCISSOR_TEST);
  }
  function Te(LA) {
    LA === void 0 && (LA = e.TEXTURE0 + _ - 1), BA !== LA && (e.activeTexture(LA), BA = LA);
  }
  function yA(LA, Ee, NA) {
    NA === void 0 && (BA === null ? NA = e.TEXTURE0 + _ - 1 : NA = BA);
    let we = hA[NA];
    we === void 0 && (we = { type: void 0, texture: void 0 }, hA[NA] = we), (we.type !== LA || we.texture !== Ee) && (BA !== NA && (e.activeTexture(NA), BA = NA), e.bindTexture(LA, Ee || aA[LA]), we.type = LA, we.texture = Ee);
  }
  function gA() {
    const LA = hA[BA];
    LA !== void 0 && LA.type !== void 0 && (e.bindTexture(LA.type, null), LA.type = void 0, LA.texture = void 0);
  }
  function YA() {
    try {
      e.compressedTexImage2D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function eA() {
    try {
      e.compressedTexImage3D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function k() {
    try {
      e.texSubImage2D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function v() {
    try {
      e.texSubImage3D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function F() {
    try {
      e.compressedTexSubImage2D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function G() {
    try {
      e.compressedTexSubImage3D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function Z() {
    try {
      e.texStorage2D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function iA() {
    try {
      e.texStorage3D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function tA() {
    try {
      e.texImage2D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function fA() {
    try {
      e.texImage3D(...arguments);
    } catch (LA) {
      lt("WebGLState:", LA);
    }
  }
  function XA(LA) {
    return B[LA] !== void 0 ? B[LA] : e.getParameter(LA);
  }
  function ie(LA, Ee) {
    B[LA] !== Ee && (e.pixelStorei(LA, Ee), B[LA] = Ee);
  }
  function $A(LA) {
    V.equals(LA) === false && (e.scissor(LA.x, LA.y, LA.z, LA.w), V.copy(LA));
  }
  function ZA(LA) {
    EA.equals(LA) === false && (e.viewport(LA.x, LA.y, LA.z, LA.w), EA.copy(LA));
  }
  function Be(LA, Ee) {
    let NA = I.get(Ee);
    NA === void 0 && (NA = /* @__PURE__ */ new WeakMap(), I.set(Ee, NA));
    let we = NA.get(LA);
    we === void 0 && (we = e.getUniformBlockIndex(Ee, LA.name), NA.set(LA, we));
  }
  function Le(LA, Ee) {
    const we = I.get(Ee).get(LA);
    g.get(Ee) !== we && (e.uniformBlockBinding(Ee, we, LA.__bindingPointIndex), g.set(Ee, we));
  }
  function Oe() {
    e.disable(e.BLEND), e.disable(e.CULL_FACE), e.disable(e.DEPTH_TEST), e.disable(e.POLYGON_OFFSET_FILL), e.disable(e.SCISSOR_TEST), e.disable(e.STENCIL_TEST), e.disable(e.SAMPLE_ALPHA_TO_COVERAGE), e.blendEquation(e.FUNC_ADD), e.blendFunc(e.ONE, e.ZERO), e.blendFuncSeparate(e.ONE, e.ZERO, e.ONE, e.ZERO), e.blendColor(0, 0, 0, 0), e.colorMask(true, true, true, true), e.clearColor(0, 0, 0, 0), e.depthMask(true), e.depthFunc(e.LESS), a.setReversed(false), e.clearDepth(1), e.stencilMask(4294967295), e.stencilFunc(e.ALWAYS, 0, 4294967295), e.stencilOp(e.KEEP, e.KEEP, e.KEEP), e.clearStencil(0), e.cullFace(e.BACK), e.frontFace(e.CCW), e.polygonOffset(0, 0), e.activeTexture(e.TEXTURE0), e.bindFramebuffer(e.FRAMEBUFFER, null), e.bindFramebuffer(e.DRAW_FRAMEBUFFER, null), e.bindFramebuffer(e.READ_FRAMEBUFFER, null), e.useProgram(null), e.lineWidth(1), e.scissor(0, 0, e.canvas.width, e.canvas.height), e.viewport(0, 0, e.canvas.width, e.canvas.height), e.pixelStorei(e.PACK_ALIGNMENT, 4), e.pixelStorei(e.UNPACK_ALIGNMENT, 4), e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL, false), e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL, e.BROWSER_DEFAULT_WEBGL), e.pixelStorei(e.PACK_ROW_LENGTH, 0), e.pixelStorei(e.PACK_SKIP_PIXELS, 0), e.pixelStorei(e.PACK_SKIP_ROWS, 0), e.pixelStorei(e.UNPACK_ROW_LENGTH, 0), e.pixelStorei(e.UNPACK_IMAGE_HEIGHT, 0), e.pixelStorei(e.UNPACK_SKIP_PIXELS, 0), e.pixelStorei(e.UNPACK_SKIP_ROWS, 0), e.pixelStorei(e.UNPACK_SKIP_IMAGES, 0), C = {}, B = {}, BA = null, hA = {}, c = {}, E = /* @__PURE__ */ new WeakMap(), d = [], f = null, m = false, p = null, y = null, S = null, b = null, L = null, x = null, J = null, R = new tt(0, 0, 0), Y = 0, O = false, P = null, z = null, q = null, H = null, W = null, V.set(0, 0, e.canvas.width, e.canvas.height), EA.set(0, 0, e.canvas.width, e.canvas.height), s.reset(), a.reset(), r.reset();
  }
  return { buffers: { color: s, depth: a, stencil: r }, enable: dA, disable: xA, bindFramebuffer: te, drawBuffers: vA, useProgram: Ae, setBlending: DA, setMaterial: FA, setFlipSided: ne, setCullFace: se, setLineWidth: pe, setPolygonOffset: de, setScissorTest: Me, activeTexture: Te, bindTexture: yA, unbindTexture: gA, compressedTexImage2D: YA, compressedTexImage3D: eA, texImage2D: tA, texImage3D: fA, pixelStorei: ie, getParameter: XA, updateUBOMapping: Be, uniformBlockBinding: Le, texStorage2D: Z, texStorage3D: iA, texSubImage2D: k, texSubImage3D: v, compressedTexSubImage2D: F, compressedTexSubImage3D: G, scissor: $A, viewport: ZA, reset: Oe };
}
function UPA(e, A, t, i, n, s, a) {
  const r = A.has("WEBGL_multisampled_render_to_texture") ? A.get("WEBGL_multisampled_render_to_texture") : null, g = typeof navigator > "u" ? false : /OculusBrowser/g.test(navigator.userAgent), I = new oe(), C = /* @__PURE__ */ new WeakMap(), B = /* @__PURE__ */ new Set();
  let c;
  const E = /* @__PURE__ */ new WeakMap();
  let d = false;
  try {
    d = typeof OffscreenCanvas < "u" && new OffscreenCanvas(1, 1).getContext("2d") !== null;
  } catch {
  }
  function f(eA, k) {
    return d ? new OffscreenCanvas(eA, k) : fm("canvas");
  }
  function m(eA, k, v) {
    let F = 1;
    const G = YA(eA);
    if ((G.width > v || G.height > v) && (F = v / Math.max(G.width, G.height)), F < 1) if (typeof HTMLImageElement < "u" && eA instanceof HTMLImageElement || typeof HTMLCanvasElement < "u" && eA instanceof HTMLCanvasElement || typeof ImageBitmap < "u" && eA instanceof ImageBitmap || typeof VideoFrame < "u" && eA instanceof VideoFrame) {
      const Z = Math.floor(F * G.width), iA = Math.floor(F * G.height);
      c === void 0 && (c = f(Z, iA));
      const tA = k ? f(Z, iA) : c;
      return tA.width = Z, tA.height = iA, tA.getContext("2d").drawImage(eA, 0, 0, Z, iA), et("WebGLRenderer: Texture has been resized from (" + G.width + "x" + G.height + ") to (" + Z + "x" + iA + ")."), tA;
    } else return "data" in eA && et("WebGLRenderer: Image in DataTexture is too big (" + G.width + "x" + G.height + ")."), eA;
    return eA;
  }
  function p(eA) {
    return eA.generateMipmaps;
  }
  function y(eA) {
    e.generateMipmap(eA);
  }
  function S(eA) {
    return eA.isWebGLCubeRenderTarget ? e.TEXTURE_CUBE_MAP : eA.isWebGL3DRenderTarget ? e.TEXTURE_3D : eA.isWebGLArrayRenderTarget || eA.isCompressedArrayTexture ? e.TEXTURE_2D_ARRAY : e.TEXTURE_2D;
  }
  function b(eA, k, v, F, G, Z = false) {
    if (eA !== null) {
      if (e[eA] !== void 0) return e[eA];
      et("WebGLRenderer: Attempt to use non-existing WebGL internal format '" + eA + "'");
    }
    let iA;
    F && (iA = A.get("EXT_texture_norm16"), iA || et("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));
    let tA = k;
    if (k === e.RED && (v === e.FLOAT && (tA = e.R32F), v === e.HALF_FLOAT && (tA = e.R16F), v === e.UNSIGNED_BYTE && (tA = e.R8), v === e.UNSIGNED_SHORT && iA && (tA = iA.R16_EXT), v === e.SHORT && iA && (tA = iA.R16_SNORM_EXT)), k === e.RED_INTEGER && (v === e.UNSIGNED_BYTE && (tA = e.R8UI), v === e.UNSIGNED_SHORT && (tA = e.R16UI), v === e.UNSIGNED_INT && (tA = e.R32UI), v === e.BYTE && (tA = e.R8I), v === e.SHORT && (tA = e.R16I), v === e.INT && (tA = e.R32I)), k === e.RG && (v === e.FLOAT && (tA = e.RG32F), v === e.HALF_FLOAT && (tA = e.RG16F), v === e.UNSIGNED_BYTE && (tA = e.RG8), v === e.UNSIGNED_SHORT && iA && (tA = iA.RG16_EXT), v === e.SHORT && iA && (tA = iA.RG16_SNORM_EXT)), k === e.RG_INTEGER && (v === e.UNSIGNED_BYTE && (tA = e.RG8UI), v === e.UNSIGNED_SHORT && (tA = e.RG16UI), v === e.UNSIGNED_INT && (tA = e.RG32UI), v === e.BYTE && (tA = e.RG8I), v === e.SHORT && (tA = e.RG16I), v === e.INT && (tA = e.RG32I)), k === e.RGB_INTEGER && (v === e.UNSIGNED_BYTE && (tA = e.RGB8UI), v === e.UNSIGNED_SHORT && (tA = e.RGB16UI), v === e.UNSIGNED_INT && (tA = e.RGB32UI), v === e.BYTE && (tA = e.RGB8I), v === e.SHORT && (tA = e.RGB16I), v === e.INT && (tA = e.RGB32I)), k === e.RGBA_INTEGER && (v === e.UNSIGNED_BYTE && (tA = e.RGBA8UI), v === e.UNSIGNED_SHORT && (tA = e.RGBA16UI), v === e.UNSIGNED_INT && (tA = e.RGBA32UI), v === e.BYTE && (tA = e.RGBA8I), v === e.SHORT && (tA = e.RGBA16I), v === e.INT && (tA = e.RGBA32I)), k === e.RGB && (v === e.UNSIGNED_SHORT && iA && (tA = iA.RGB16_EXT), v === e.SHORT && iA && (tA = iA.RGB16_SNORM_EXT), v === e.UNSIGNED_INT_5_9_9_9_REV && (tA = e.RGB9_E5), v === e.UNSIGNED_INT_10F_11F_11F_REV && (tA = e.R11F_G11F_B10F)), k === e.RGBA) {
      const fA = Z ? Ob : Ht.getTransfer(G);
      v === e.FLOAT && (tA = e.RGBA32F), v === e.HALF_FLOAT && (tA = e.RGBA16F), v === e.UNSIGNED_BYTE && (tA = fA === ci ? e.SRGB8_ALPHA8 : e.RGBA8), v === e.UNSIGNED_SHORT && iA && (tA = iA.RGBA16_EXT), v === e.SHORT && iA && (tA = iA.RGBA16_SNORM_EXT), v === e.UNSIGNED_SHORT_4_4_4_4 && (tA = e.RGBA4), v === e.UNSIGNED_SHORT_5_5_5_1 && (tA = e.RGB5_A1);
    }
    return (tA === e.R16F || tA === e.R32F || tA === e.RG16F || tA === e.RG32F || tA === e.RGBA16F || tA === e.RGBA32F) && A.get("EXT_color_buffer_float"), tA;
  }
  function L(eA, k) {
    let v;
    return eA ? k === null || k === wg || k === Em ? v = e.DEPTH24_STENCIL8 : k === Fo ? v = e.DEPTH32F_STENCIL8 : k === Bm && (v = e.DEPTH24_STENCIL8, et("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")) : k === null || k === wg || k === Em ? v = e.DEPTH_COMPONENT24 : k === Fo ? v = e.DEPTH_COMPONENT32F : k === Bm && (v = e.DEPTH_COMPONENT16), v;
  }
  function x(eA, k) {
    return p(eA) === true || eA.isFramebufferTexture && eA.minFilter !== Gn && eA.minFilter !== Un ? Math.log2(Math.max(k.width, k.height)) + 1 : eA.mipmaps !== void 0 && eA.mipmaps.length > 0 ? eA.mipmaps.length : eA.isCompressedTexture && Array.isArray(eA.image) ? k.mipmaps.length : 1;
  }
  function J(eA) {
    const k = eA.target;
    k.removeEventListener("dispose", J), Y(k), k.isVideoTexture && C.delete(k), k.isHTMLTexture && B.delete(k);
  }
  function R(eA) {
    const k = eA.target;
    k.removeEventListener("dispose", R), P(k);
  }
  function Y(eA) {
    const k = i.get(eA);
    if (k.__webglInit === void 0) return;
    const v = eA.source, F = E.get(v);
    if (F) {
      const G = F[k.__cacheKey];
      G.usedTimes--, G.usedTimes === 0 && O(eA), Object.keys(F).length === 0 && E.delete(v);
    }
    i.remove(eA);
  }
  function O(eA) {
    const k = i.get(eA);
    e.deleteTexture(k.__webglTexture);
    const v = eA.source, F = E.get(v);
    delete F[k.__cacheKey], a.memory.textures--;
  }
  function P(eA) {
    const k = i.get(eA);
    if (eA.depthTexture && (eA.depthTexture.dispose(), i.remove(eA.depthTexture)), eA.isWebGLCubeRenderTarget) for (let F = 0; F < 6; F++) {
      if (Array.isArray(k.__webglFramebuffer[F])) for (let G = 0; G < k.__webglFramebuffer[F].length; G++) e.deleteFramebuffer(k.__webglFramebuffer[F][G]);
      else e.deleteFramebuffer(k.__webglFramebuffer[F]);
      k.__webglDepthbuffer && e.deleteRenderbuffer(k.__webglDepthbuffer[F]);
    }
    else {
      if (Array.isArray(k.__webglFramebuffer)) for (let F = 0; F < k.__webglFramebuffer.length; F++) e.deleteFramebuffer(k.__webglFramebuffer[F]);
      else e.deleteFramebuffer(k.__webglFramebuffer);
      if (k.__webglDepthbuffer && e.deleteRenderbuffer(k.__webglDepthbuffer), k.__webglMultisampledFramebuffer && e.deleteFramebuffer(k.__webglMultisampledFramebuffer), k.__webglColorRenderbuffer) for (let F = 0; F < k.__webglColorRenderbuffer.length; F++) k.__webglColorRenderbuffer[F] && e.deleteRenderbuffer(k.__webglColorRenderbuffer[F]);
      k.__webglDepthRenderbuffer && e.deleteRenderbuffer(k.__webglDepthRenderbuffer);
    }
    const v = eA.textures;
    for (let F = 0, G = v.length; F < G; F++) {
      const Z = i.get(v[F]);
      Z.__webglTexture && (e.deleteTexture(Z.__webglTexture), a.memory.textures--), i.remove(v[F]);
    }
    i.remove(eA);
  }
  let z = 0;
  function q() {
    z = 0;
  }
  function H() {
    return z;
  }
  function W(eA) {
    z = eA;
  }
  function _() {
    const eA = z;
    return eA >= n.maxTextures && et("WebGLTextures: Trying to use " + (eA + 1) + " texture units while this GPU supports only " + n.maxTextures), z += 1, eA;
  }
  function nA(eA) {
    const k = [];
    return k.push(eA.wrapS), k.push(eA.wrapT), k.push(eA.wrapR || 0), k.push(eA.magFilter), k.push(eA.minFilter), k.push(eA.anisotropy), k.push(eA.internalFormat), k.push(eA.format), k.push(eA.type), k.push(eA.generateMipmaps), k.push(eA.premultiplyAlpha), k.push(eA.flipY), k.push(eA.unpackAlignment), k.push(eA.colorSpace), k.join();
  }
  function rA(eA, k) {
    const v = i.get(eA);
    if (eA.isVideoTexture && yA(eA), eA.isRenderTargetTexture === false && eA.isExternalTexture !== true && eA.version > 0 && v.__version !== eA.version) {
      const F = eA.image;
      if (F === null) et("WebGLRenderer: Texture marked for update but no image data found.");
      else if (F.complete === false) et("WebGLRenderer: Texture marked for update but image is incomplete");
      else {
        xA(v, eA, k);
        return;
      }
    } else eA.isExternalTexture && (v.__webglTexture = eA.sourceTexture ? eA.sourceTexture : null);
    t.bindTexture(e.TEXTURE_2D, v.__webglTexture, e.TEXTURE0 + k);
  }
  function CA(eA, k) {
    const v = i.get(eA);
    if (eA.isRenderTargetTexture === false && eA.version > 0 && v.__version !== eA.version) {
      xA(v, eA, k);
      return;
    } else eA.isExternalTexture && (v.__webglTexture = eA.sourceTexture ? eA.sourceTexture : null);
    t.bindTexture(e.TEXTURE_2D_ARRAY, v.__webglTexture, e.TEXTURE0 + k);
  }
  function BA(eA, k) {
    const v = i.get(eA);
    if (eA.isRenderTargetTexture === false && eA.version > 0 && v.__version !== eA.version) {
      xA(v, eA, k);
      return;
    }
    t.bindTexture(e.TEXTURE_3D, v.__webglTexture, e.TEXTURE0 + k);
  }
  function hA(eA, k) {
    const v = i.get(eA);
    if (eA.isCubeDepthTexture !== true && eA.version > 0 && v.__version !== eA.version) {
      te(v, eA, k);
      return;
    }
    t.bindTexture(e.TEXTURE_CUBE_MAP, v.__webglTexture, e.TEXTURE0 + k);
  }
  const mA = { [pg]: e.REPEAT, [Cg]: e.CLAMP_TO_EDGE, [jb]: e.MIRRORED_REPEAT }, IA = { [Gn]: e.NEAREST, [ArA]: e.NEAREST_MIPMAP_NEAREST, [Af]: e.NEAREST_MIPMAP_LINEAR, [Un]: e.LINEAR, [QD]: e.LINEAR_MIPMAP_NEAREST, [fl]: e.LINEAR_MIPMAP_LINEAR }, V = { [v4A]: e.NEVER, [U4A]: e.ALWAYS, [R4A]: e.LESS, [UT]: e.LEQUAL, [F4A]: e.EQUAL, [jT]: e.GEQUAL, [x4A]: e.GREATER, [G4A]: e.NOTEQUAL };
  function EA(eA, k) {
    if (k.type === Fo && A.has("OES_texture_float_linear") === false && (k.magFilter === Un || k.magFilter === QD || k.magFilter === Af || k.magFilter === fl || k.minFilter === Un || k.minFilter === QD || k.minFilter === Af || k.minFilter === fl) && et("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."), e.texParameteri(eA, e.TEXTURE_WRAP_S, mA[k.wrapS]), e.texParameteri(eA, e.TEXTURE_WRAP_T, mA[k.wrapT]), (eA === e.TEXTURE_3D || eA === e.TEXTURE_2D_ARRAY) && e.texParameteri(eA, e.TEXTURE_WRAP_R, mA[k.wrapR]), e.texParameteri(eA, e.TEXTURE_MAG_FILTER, IA[k.magFilter]), e.texParameteri(eA, e.TEXTURE_MIN_FILTER, IA[k.minFilter]), k.compareFunction && (e.texParameteri(eA, e.TEXTURE_COMPARE_MODE, e.COMPARE_REF_TO_TEXTURE), e.texParameteri(eA, e.TEXTURE_COMPARE_FUNC, V[k.compareFunction])), A.has("EXT_texture_filter_anisotropic") === true) {
      if (k.magFilter === Gn || k.minFilter !== Af && k.minFilter !== fl || k.type === Fo && A.has("OES_texture_float_linear") === false) return;
      if (k.anisotropy > 1 || i.get(k).__currentAnisotropy) {
        const v = A.get("EXT_texture_filter_anisotropic");
        e.texParameterf(eA, v.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(k.anisotropy, n.getMaxAnisotropy())), i.get(k).__currentAnisotropy = k.anisotropy;
      }
    }
  }
  function cA(eA, k) {
    let v = false;
    eA.__webglInit === void 0 && (eA.__webglInit = true, k.addEventListener("dispose", J));
    const F = k.source;
    let G = E.get(F);
    G === void 0 && (G = {}, E.set(F, G));
    const Z = nA(k);
    if (Z !== eA.__cacheKey) {
      G[Z] === void 0 && (G[Z] = { texture: e.createTexture(), usedTimes: 0 }, a.memory.textures++, v = true), G[Z].usedTimes++;
      const iA = G[eA.__cacheKey];
      iA !== void 0 && (G[eA.__cacheKey].usedTimes--, iA.usedTimes === 0 && O(k)), eA.__cacheKey = Z, eA.__webglTexture = G[Z].texture;
    }
    return v;
  }
  function aA(eA, k, v) {
    return Math.floor(Math.floor(eA / v) / k);
  }
  function dA(eA, k, v, F) {
    const Z = eA.updateRanges;
    if (Z.length === 0) t.texSubImage2D(e.TEXTURE_2D, 0, 0, 0, k.width, k.height, v, F, k.data);
    else {
      Z.sort((ie, $A) => ie.start - $A.start);
      let iA = 0;
      for (let ie = 1; ie < Z.length; ie++) {
        const $A = Z[iA], ZA = Z[ie], Be = $A.start + $A.count, Le = aA(ZA.start, k.width, 4), Oe = aA($A.start, k.width, 4);
        ZA.start <= Be + 1 && Le === Oe && aA(ZA.start + ZA.count - 1, k.width, 4) === Le ? $A.count = Math.max($A.count, ZA.start + ZA.count - $A.start) : (++iA, Z[iA] = ZA);
      }
      Z.length = iA + 1;
      const tA = t.getParameter(e.UNPACK_ROW_LENGTH), fA = t.getParameter(e.UNPACK_SKIP_PIXELS), XA = t.getParameter(e.UNPACK_SKIP_ROWS);
      t.pixelStorei(e.UNPACK_ROW_LENGTH, k.width);
      for (let ie = 0, $A = Z.length; ie < $A; ie++) {
        const ZA = Z[ie], Be = Math.floor(ZA.start / 4), Le = Math.ceil(ZA.count / 4), Oe = Be % k.width, LA = Math.floor(Be / k.width), Ee = Le, NA = 1;
        t.pixelStorei(e.UNPACK_SKIP_PIXELS, Oe), t.pixelStorei(e.UNPACK_SKIP_ROWS, LA), t.texSubImage2D(e.TEXTURE_2D, 0, Oe, LA, Ee, NA, v, F, k.data);
      }
      eA.clearUpdateRanges(), t.pixelStorei(e.UNPACK_ROW_LENGTH, tA), t.pixelStorei(e.UNPACK_SKIP_PIXELS, fA), t.pixelStorei(e.UNPACK_SKIP_ROWS, XA);
    }
  }
  function xA(eA, k, v) {
    let F = e.TEXTURE_2D;
    (k.isDataArrayTexture || k.isCompressedArrayTexture) && (F = e.TEXTURE_2D_ARRAY), k.isData3DTexture && (F = e.TEXTURE_3D);
    const G = cA(eA, k), Z = k.source;
    t.bindTexture(F, eA.__webglTexture, e.TEXTURE0 + v);
    const iA = i.get(Z);
    if (Z.version !== iA.__version || G === true) {
      if (t.activeTexture(e.TEXTURE0 + v), (typeof ImageBitmap < "u" && k.image instanceof ImageBitmap) === false) {
        const NA = Ht.getPrimaries(Ht.workingColorSpace), we = k.colorSpace === qI ? null : Ht.getPrimaries(k.colorSpace), Ne = k.colorSpace === qI || NA === we ? e.NONE : e.BROWSER_DEFAULT_WEBGL;
        t.pixelStorei(e.UNPACK_FLIP_Y_WEBGL, k.flipY), t.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL, k.premultiplyAlpha), t.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL, Ne);
      }
      t.pixelStorei(e.UNPACK_ALIGNMENT, k.unpackAlignment);
      let fA = m(k.image, false, n.maxTextureSize);
      fA = gA(k, fA);
      const XA = s.convert(k.format, k.colorSpace), ie = s.convert(k.type);
      let $A = b(k.internalFormat, XA, ie, k.normalized, k.colorSpace, k.isVideoTexture);
      EA(F, k);
      let ZA;
      const Be = k.mipmaps, Le = k.isVideoTexture !== true, Oe = iA.__version === void 0 || G === true, LA = Z.dataReady, Ee = x(k, fA);
      if (k.isDepthTexture) $A = L(k.format === DC, k.type), Oe && (Le ? t.texStorage2D(e.TEXTURE_2D, 1, $A, fA.width, fA.height) : t.texImage2D(e.TEXTURE_2D, 0, $A, fA.width, fA.height, 0, XA, ie, null));
      else if (k.isDataTexture) if (Be.length > 0) {
        Le && Oe && t.texStorage2D(e.TEXTURE_2D, Ee, $A, Be[0].width, Be[0].height);
        for (let NA = 0, we = Be.length; NA < we; NA++) ZA = Be[NA], Le ? LA && t.texSubImage2D(e.TEXTURE_2D, NA, 0, 0, ZA.width, ZA.height, XA, ie, ZA.data) : t.texImage2D(e.TEXTURE_2D, NA, $A, ZA.width, ZA.height, 0, XA, ie, ZA.data);
        k.generateMipmaps = false;
      } else Le ? (Oe && t.texStorage2D(e.TEXTURE_2D, Ee, $A, fA.width, fA.height), LA && dA(k, fA, XA, ie)) : t.texImage2D(e.TEXTURE_2D, 0, $A, fA.width, fA.height, 0, XA, ie, fA.data);
      else if (k.isCompressedTexture) if (k.isCompressedArrayTexture) {
        Le && Oe && t.texStorage3D(e.TEXTURE_2D_ARRAY, Ee, $A, Be[0].width, Be[0].height, fA.depth);
        for (let NA = 0, we = Be.length; NA < we; NA++) if (ZA = Be[NA], k.format !== xo) if (XA !== null) if (Le) {
          if (LA) if (k.layerUpdates.size > 0) {
            const Ne = UP(ZA.width, ZA.height, k.format, k.type);
            for (const ge of k.layerUpdates) {
              const _e = ZA.data.subarray(ge * Ne / ZA.data.BYTES_PER_ELEMENT, (ge + 1) * Ne / ZA.data.BYTES_PER_ELEMENT);
              t.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY, NA, 0, 0, ge, ZA.width, ZA.height, 1, XA, _e);
            }
          } else t.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY, NA, 0, 0, 0, ZA.width, ZA.height, fA.depth, XA, ZA.data);
        } else t.compressedTexImage3D(e.TEXTURE_2D_ARRAY, NA, $A, ZA.width, ZA.height, fA.depth, 0, ZA.data, 0, 0);
        else et("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");
        else Le ? LA && t.texSubImage3D(e.TEXTURE_2D_ARRAY, NA, 0, 0, 0, ZA.width, ZA.height, fA.depth, XA, ie, ZA.data) : t.texImage3D(e.TEXTURE_2D_ARRAY, NA, $A, ZA.width, ZA.height, fA.depth, 0, XA, ie, ZA.data);
        k.layerUpdates.size > 0 && k.clearLayerUpdates();
      } else {
        Le && Oe && t.texStorage2D(e.TEXTURE_2D, Ee, $A, Be[0].width, Be[0].height);
        for (let NA = 0, we = Be.length; NA < we; NA++) ZA = Be[NA], k.format !== xo ? XA !== null ? Le ? LA && t.compressedTexSubImage2D(e.TEXTURE_2D, NA, 0, 0, ZA.width, ZA.height, XA, ZA.data) : t.compressedTexImage2D(e.TEXTURE_2D, NA, $A, ZA.width, ZA.height, 0, ZA.data) : et("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()") : Le ? LA && t.texSubImage2D(e.TEXTURE_2D, NA, 0, 0, ZA.width, ZA.height, XA, ie, ZA.data) : t.texImage2D(e.TEXTURE_2D, NA, $A, ZA.width, ZA.height, 0, XA, ie, ZA.data);
      }
      else if (k.isDataArrayTexture) if (Le) {
        if (Oe && t.texStorage3D(e.TEXTURE_2D_ARRAY, Ee, $A, fA.width, fA.height, fA.depth), LA) if (k.layerUpdates.size > 0) {
          const NA = UP(fA.width, fA.height, k.format, k.type);
          for (const we of k.layerUpdates) {
            const Ne = fA.data.subarray(we * NA / fA.data.BYTES_PER_ELEMENT, (we + 1) * NA / fA.data.BYTES_PER_ELEMENT);
            t.texSubImage3D(e.TEXTURE_2D_ARRAY, 0, 0, 0, we, fA.width, fA.height, 1, XA, ie, Ne);
          }
          k.clearLayerUpdates();
        } else t.texSubImage3D(e.TEXTURE_2D_ARRAY, 0, 0, 0, 0, fA.width, fA.height, fA.depth, XA, ie, fA.data);
      } else t.texImage3D(e.TEXTURE_2D_ARRAY, 0, $A, fA.width, fA.height, fA.depth, 0, XA, ie, fA.data);
      else if (k.isData3DTexture) Le ? (Oe && t.texStorage3D(e.TEXTURE_3D, Ee, $A, fA.width, fA.height, fA.depth), LA && t.texSubImage3D(e.TEXTURE_3D, 0, 0, 0, 0, fA.width, fA.height, fA.depth, XA, ie, fA.data)) : t.texImage3D(e.TEXTURE_3D, 0, $A, fA.width, fA.height, fA.depth, 0, XA, ie, fA.data);
      else if (k.isFramebufferTexture) {
        if (Oe) if (Le) t.texStorage2D(e.TEXTURE_2D, Ee, $A, fA.width, fA.height);
        else {
          let NA = fA.width, we = fA.height;
          for (let Ne = 0; Ne < Ee; Ne++) t.texImage2D(e.TEXTURE_2D, Ne, $A, NA, we, 0, XA, ie, null), NA >>= 1, we >>= 1;
        }
      } else if (k.isHTMLTexture) {
        if ("texElementImage2D" in e) {
          const NA = e.canvas;
          if (NA.hasAttribute("layoutsubtree") || NA.setAttribute("layoutsubtree", "true"), fA.parentNode !== NA) {
            NA.appendChild(fA), B.add(k), NA.onpaint = (we) => {
              const Ne = we.changedElements;
              for (const ge of B) Ne.includes(ge.image) && (ge.needsUpdate = true);
            }, NA.requestPaint();
            return;
          }
          if (e.texElementImage2D.length === 3) e.texElementImage2D(e.TEXTURE_2D, e.RGBA8, fA);
          else {
            const Ne = e.RGBA, ge = e.RGBA, _e = e.UNSIGNED_BYTE;
            e.texElementImage2D(e.TEXTURE_2D, 0, Ne, ge, _e, fA);
          }
          e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MIN_FILTER, e.LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_S, e.CLAMP_TO_EDGE), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_T, e.CLAMP_TO_EDGE);
        }
      } else if (Be.length > 0) {
        if (Le && Oe) {
          const NA = YA(Be[0]);
          t.texStorage2D(e.TEXTURE_2D, Ee, $A, NA.width, NA.height);
        }
        for (let NA = 0, we = Be.length; NA < we; NA++) ZA = Be[NA], Le ? LA && t.texSubImage2D(e.TEXTURE_2D, NA, 0, 0, XA, ie, ZA) : t.texImage2D(e.TEXTURE_2D, NA, $A, XA, ie, ZA);
        k.generateMipmaps = false;
      } else if (Le) {
        if (Oe) {
          const NA = YA(fA);
          t.texStorage2D(e.TEXTURE_2D, Ee, $A, NA.width, NA.height);
        }
        LA && t.texSubImage2D(e.TEXTURE_2D, 0, 0, 0, XA, ie, fA);
      } else t.texImage2D(e.TEXTURE_2D, 0, $A, XA, ie, fA);
      p(k) && y(F), iA.__version = Z.version, k.onUpdate && k.onUpdate(k);
    }
    eA.__version = k.version;
  }
  function te(eA, k, v) {
    if (k.image.length !== 6) return;
    const F = cA(eA, k), G = k.source;
    t.bindTexture(e.TEXTURE_CUBE_MAP, eA.__webglTexture, e.TEXTURE0 + v);
    const Z = i.get(G);
    if (G.version !== Z.__version || F === true) {
      t.activeTexture(e.TEXTURE0 + v);
      const iA = Ht.getPrimaries(Ht.workingColorSpace), tA = k.colorSpace === qI ? null : Ht.getPrimaries(k.colorSpace), fA = k.colorSpace === qI || iA === tA ? e.NONE : e.BROWSER_DEFAULT_WEBGL;
      t.pixelStorei(e.UNPACK_FLIP_Y_WEBGL, k.flipY), t.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL, k.premultiplyAlpha), t.pixelStorei(e.UNPACK_ALIGNMENT, k.unpackAlignment), t.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL, fA);
      const XA = k.isCompressedTexture || k.image[0].isCompressedTexture, ie = k.image[0] && k.image[0].isDataTexture, $A = [];
      for (let ge = 0; ge < 6; ge++) !XA && !ie ? $A[ge] = m(k.image[ge], true, n.maxCubemapSize) : $A[ge] = ie ? k.image[ge].image : k.image[ge], $A[ge] = gA(k, $A[ge]);
      const ZA = $A[0], Be = s.convert(k.format, k.colorSpace), Le = s.convert(k.type), Oe = b(k.internalFormat, Be, Le, k.normalized, k.colorSpace), LA = k.isVideoTexture !== true, Ee = Z.__version === void 0 || F === true, NA = G.dataReady;
      let we = x(k, ZA);
      EA(e.TEXTURE_CUBE_MAP, k);
      let Ne;
      if (XA) {
        LA && Ee && t.texStorage2D(e.TEXTURE_CUBE_MAP, we, Oe, ZA.width, ZA.height);
        for (let ge = 0; ge < 6; ge++) {
          Ne = $A[ge].mipmaps;
          for (let _e = 0; _e < Ne.length; _e++) {
            const kA = Ne[_e];
            k.format !== xo ? Be !== null ? LA ? NA && t.compressedTexSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e, 0, 0, kA.width, kA.height, Be, kA.data) : t.compressedTexImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e, Oe, kA.width, kA.height, 0, kA.data) : et("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()") : LA ? NA && t.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e, 0, 0, kA.width, kA.height, Be, Le, kA.data) : t.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e, Oe, kA.width, kA.height, 0, Be, Le, kA.data);
          }
        }
      } else {
        if (Ne = k.mipmaps, LA && Ee) {
          Ne.length > 0 && we++;
          const ge = YA($A[0]);
          t.texStorage2D(e.TEXTURE_CUBE_MAP, we, Oe, ge.width, ge.height);
        }
        for (let ge = 0; ge < 6; ge++) if (ie) {
          LA ? NA && t.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, 0, 0, 0, $A[ge].width, $A[ge].height, Be, Le, $A[ge].data) : t.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, 0, Oe, $A[ge].width, $A[ge].height, 0, Be, Le, $A[ge].data);
          for (let _e = 0; _e < Ne.length; _e++) {
            const Ge = Ne[_e].image[ge].image;
            LA ? NA && t.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e + 1, 0, 0, Ge.width, Ge.height, Be, Le, Ge.data) : t.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e + 1, Oe, Ge.width, Ge.height, 0, Be, Le, Ge.data);
          }
        } else {
          LA ? NA && t.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, 0, 0, 0, Be, Le, $A[ge]) : t.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, 0, Oe, Be, Le, $A[ge]);
          for (let _e = 0; _e < Ne.length; _e++) {
            const kA = Ne[_e];
            LA ? NA && t.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e + 1, 0, 0, Be, Le, kA.image[ge]) : t.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ge, _e + 1, Oe, Be, Le, kA.image[ge]);
          }
        }
      }
      p(k) && y(e.TEXTURE_CUBE_MAP), Z.__version = G.version, k.onUpdate && k.onUpdate(k);
    }
    eA.__version = k.version;
  }
  function vA(eA, k, v, F, G, Z) {
    const iA = s.convert(v.format, v.colorSpace), tA = s.convert(v.type), fA = b(v.internalFormat, iA, tA, v.normalized, v.colorSpace), XA = i.get(k), ie = i.get(v);
    if (ie.__renderTarget = k, !XA.__hasExternalTextures) {
      const $A = Math.max(1, k.width >> Z), ZA = Math.max(1, k.height >> Z);
      G === e.TEXTURE_3D || G === e.TEXTURE_2D_ARRAY ? t.texImage3D(G, Z, fA, $A, ZA, k.depth, 0, iA, tA, null) : t.texImage2D(G, Z, fA, $A, ZA, 0, iA, tA, null);
    }
    t.bindFramebuffer(e.FRAMEBUFFER, eA), Te(k) ? r.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER, F, G, ie.__webglTexture, 0, Me(k)) : (G === e.TEXTURE_2D || G >= e.TEXTURE_CUBE_MAP_POSITIVE_X && G <= e.TEXTURE_CUBE_MAP_NEGATIVE_Z) && e.framebufferTexture2D(e.FRAMEBUFFER, F, G, ie.__webglTexture, Z), t.bindFramebuffer(e.FRAMEBUFFER, null);
  }
  function Ae(eA, k, v) {
    if (e.bindRenderbuffer(e.RENDERBUFFER, eA), k.depthBuffer) {
      const F = k.depthTexture, G = F && F.isDepthTexture ? F.type : null, Z = L(k.stencilBuffer, G), iA = k.stencilBuffer ? e.DEPTH_STENCIL_ATTACHMENT : e.DEPTH_ATTACHMENT;
      Te(k) ? r.renderbufferStorageMultisampleEXT(e.RENDERBUFFER, Me(k), Z, k.width, k.height) : v ? e.renderbufferStorageMultisample(e.RENDERBUFFER, Me(k), Z, k.width, k.height) : e.renderbufferStorage(e.RENDERBUFFER, Z, k.width, k.height), e.framebufferRenderbuffer(e.FRAMEBUFFER, iA, e.RENDERBUFFER, eA);
    } else {
      const F = k.textures;
      for (let G = 0; G < F.length; G++) {
        const Z = F[G], iA = s.convert(Z.format, Z.colorSpace), tA = s.convert(Z.type), fA = b(Z.internalFormat, iA, tA, Z.normalized, Z.colorSpace);
        Te(k) ? r.renderbufferStorageMultisampleEXT(e.RENDERBUFFER, Me(k), fA, k.width, k.height) : v ? e.renderbufferStorageMultisample(e.RENDERBUFFER, Me(k), fA, k.width, k.height) : e.renderbufferStorage(e.RENDERBUFFER, fA, k.width, k.height);
      }
    }
    e.bindRenderbuffer(e.RENDERBUFFER, null);
  }
  function Fe(eA, k, v) {
    const F = k.isWebGLCubeRenderTarget === true;
    if (t.bindFramebuffer(e.FRAMEBUFFER, eA), !(k.depthTexture && k.depthTexture.isDepthTexture)) throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");
    const G = i.get(k.depthTexture);
    if (G.__renderTarget = k, (!G.__webglTexture || k.depthTexture.image.width !== k.width || k.depthTexture.image.height !== k.height) && (k.depthTexture.image.width = k.width, k.depthTexture.image.height = k.height, k.depthTexture.needsUpdate = true), F) {
      if (G.__webglInit === void 0 && (G.__webglInit = true, k.depthTexture.addEventListener("dispose", J)), G.__webglTexture === void 0) {
        G.__webglTexture = e.createTexture(), t.bindTexture(e.TEXTURE_CUBE_MAP, G.__webglTexture), EA(e.TEXTURE_CUBE_MAP, k.depthTexture);
        const XA = s.convert(k.depthTexture.format), ie = s.convert(k.depthTexture.type);
        let $A;
        k.depthTexture.format === Hl ? $A = e.DEPTH_COMPONENT24 : k.depthTexture.format === DC && ($A = e.DEPTH24_STENCIL8);
        for (let ZA = 0; ZA < 6; ZA++) e.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X + ZA, 0, $A, k.width, k.height, 0, XA, ie, null);
      }
    } else rA(k.depthTexture, 0);
    const Z = G.__webglTexture, iA = Me(k), tA = F ? e.TEXTURE_CUBE_MAP_POSITIVE_X + v : e.TEXTURE_2D, fA = k.depthTexture.format === DC ? e.DEPTH_STENCIL_ATTACHMENT : e.DEPTH_ATTACHMENT;
    if (k.depthTexture.format === Hl) Te(k) ? r.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER, fA, tA, Z, 0, iA) : e.framebufferTexture2D(e.FRAMEBUFFER, fA, tA, Z, 0);
    else if (k.depthTexture.format === DC) Te(k) ? r.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER, fA, tA, Z, 0, iA) : e.framebufferTexture2D(e.FRAMEBUFFER, fA, tA, Z, 0);
    else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.");
  }
  function VA(eA) {
    const k = i.get(eA), v = eA.isWebGLCubeRenderTarget === true;
    if (k.__boundDepthTexture !== eA.depthTexture) {
      const F = eA.depthTexture;
      if (k.__depthDisposeCallback && k.__depthDisposeCallback(), F) {
        const G = () => {
          delete k.__boundDepthTexture, delete k.__depthDisposeCallback, F.removeEventListener("dispose", G);
        };
        F.addEventListener("dispose", G), k.__depthDisposeCallback = G;
      }
      k.__boundDepthTexture = F;
    }
    if (eA.depthTexture && !k.__autoAllocateDepthBuffer) if (v) for (let F = 0; F < 6; F++) Fe(k.__webglFramebuffer[F], eA, F);
    else {
      const F = eA.texture.mipmaps;
      F && F.length > 0 ? Fe(k.__webglFramebuffer[0], eA, 0) : Fe(k.__webglFramebuffer, eA, 0);
    }
    else if (v) {
      k.__webglDepthbuffer = [];
      for (let F = 0; F < 6; F++) if (t.bindFramebuffer(e.FRAMEBUFFER, k.__webglFramebuffer[F]), k.__webglDepthbuffer[F] === void 0) k.__webglDepthbuffer[F] = e.createRenderbuffer(), Ae(k.__webglDepthbuffer[F], eA, false);
      else {
        const G = eA.stencilBuffer ? e.DEPTH_STENCIL_ATTACHMENT : e.DEPTH_ATTACHMENT, Z = k.__webglDepthbuffer[F];
        e.bindRenderbuffer(e.RENDERBUFFER, Z), e.framebufferRenderbuffer(e.FRAMEBUFFER, G, e.RENDERBUFFER, Z);
      }
    } else {
      const F = eA.texture.mipmaps;
      if (F && F.length > 0 ? t.bindFramebuffer(e.FRAMEBUFFER, k.__webglFramebuffer[0]) : t.bindFramebuffer(e.FRAMEBUFFER, k.__webglFramebuffer), k.__webglDepthbuffer === void 0) k.__webglDepthbuffer = e.createRenderbuffer(), Ae(k.__webglDepthbuffer, eA, false);
      else {
        const G = eA.stencilBuffer ? e.DEPTH_STENCIL_ATTACHMENT : e.DEPTH_ATTACHMENT, Z = k.__webglDepthbuffer;
        e.bindRenderbuffer(e.RENDERBUFFER, Z), e.framebufferRenderbuffer(e.FRAMEBUFFER, G, e.RENDERBUFFER, Z);
      }
    }
    t.bindFramebuffer(e.FRAMEBUFFER, null);
  }
  function DA(eA, k, v) {
    const F = i.get(eA);
    k !== void 0 && vA(F.__webglFramebuffer, eA, eA.texture, e.COLOR_ATTACHMENT0, e.TEXTURE_2D, 0), v !== void 0 && VA(eA);
  }
  function FA(eA) {
    const k = eA.texture, v = i.get(eA), F = i.get(k);
    eA.addEventListener("dispose", R);
    const G = eA.textures, Z = eA.isWebGLCubeRenderTarget === true, iA = G.length > 1;
    if (iA || (F.__webglTexture === void 0 && (F.__webglTexture = e.createTexture()), F.__version = k.version, a.memory.textures++), Z) {
      v.__webglFramebuffer = [];
      for (let tA = 0; tA < 6; tA++) if (k.mipmaps && k.mipmaps.length > 0) {
        v.__webglFramebuffer[tA] = [];
        for (let fA = 0; fA < k.mipmaps.length; fA++) v.__webglFramebuffer[tA][fA] = e.createFramebuffer();
      } else v.__webglFramebuffer[tA] = e.createFramebuffer();
    } else {
      if (k.mipmaps && k.mipmaps.length > 0) {
        v.__webglFramebuffer = [];
        for (let tA = 0; tA < k.mipmaps.length; tA++) v.__webglFramebuffer[tA] = e.createFramebuffer();
      } else v.__webglFramebuffer = e.createFramebuffer();
      if (iA) for (let tA = 0, fA = G.length; tA < fA; tA++) {
        const XA = i.get(G[tA]);
        XA.__webglTexture === void 0 && (XA.__webglTexture = e.createTexture(), a.memory.textures++);
      }
      if (eA.samples > 0 && Te(eA) === false) {
        v.__webglMultisampledFramebuffer = e.createFramebuffer(), v.__webglColorRenderbuffer = [], t.bindFramebuffer(e.FRAMEBUFFER, v.__webglMultisampledFramebuffer);
        for (let tA = 0; tA < G.length; tA++) {
          const fA = G[tA];
          v.__webglColorRenderbuffer[tA] = e.createRenderbuffer(), e.bindRenderbuffer(e.RENDERBUFFER, v.__webglColorRenderbuffer[tA]);
          const XA = s.convert(fA.format, fA.colorSpace), ie = s.convert(fA.type), $A = b(fA.internalFormat, XA, ie, fA.normalized, fA.colorSpace, eA.isXRRenderTarget === true), ZA = Me(eA);
          e.renderbufferStorageMultisample(e.RENDERBUFFER, ZA, $A, eA.width, eA.height), e.framebufferRenderbuffer(e.FRAMEBUFFER, e.COLOR_ATTACHMENT0 + tA, e.RENDERBUFFER, v.__webglColorRenderbuffer[tA]);
        }
        e.bindRenderbuffer(e.RENDERBUFFER, null), eA.depthBuffer && (v.__webglDepthRenderbuffer = e.createRenderbuffer(), Ae(v.__webglDepthRenderbuffer, eA, true)), t.bindFramebuffer(e.FRAMEBUFFER, null);
      }
    }
    if (Z) {
      t.bindTexture(e.TEXTURE_CUBE_MAP, F.__webglTexture), EA(e.TEXTURE_CUBE_MAP, k);
      for (let tA = 0; tA < 6; tA++) if (k.mipmaps && k.mipmaps.length > 0) for (let fA = 0; fA < k.mipmaps.length; fA++) vA(v.__webglFramebuffer[tA][fA], eA, k, e.COLOR_ATTACHMENT0, e.TEXTURE_CUBE_MAP_POSITIVE_X + tA, fA);
      else vA(v.__webglFramebuffer[tA], eA, k, e.COLOR_ATTACHMENT0, e.TEXTURE_CUBE_MAP_POSITIVE_X + tA, 0);
      p(k) && y(e.TEXTURE_CUBE_MAP), t.unbindTexture();
    } else if (iA) {
      for (let tA = 0, fA = G.length; tA < fA; tA++) {
        const XA = G[tA], ie = i.get(XA);
        let $A = e.TEXTURE_2D;
        (eA.isWebGL3DRenderTarget || eA.isWebGLArrayRenderTarget) && ($A = eA.isWebGL3DRenderTarget ? e.TEXTURE_3D : e.TEXTURE_2D_ARRAY), t.bindTexture($A, ie.__webglTexture), EA($A, XA), vA(v.__webglFramebuffer, eA, XA, e.COLOR_ATTACHMENT0 + tA, $A, 0), p(XA) && y($A);
      }
      t.unbindTexture();
    } else {
      let tA = e.TEXTURE_2D;
      if ((eA.isWebGL3DRenderTarget || eA.isWebGLArrayRenderTarget) && (tA = eA.isWebGL3DRenderTarget ? e.TEXTURE_3D : e.TEXTURE_2D_ARRAY), t.bindTexture(tA, F.__webglTexture), EA(tA, k), k.mipmaps && k.mipmaps.length > 0) for (let fA = 0; fA < k.mipmaps.length; fA++) vA(v.__webglFramebuffer[fA], eA, k, e.COLOR_ATTACHMENT0, tA, fA);
      else vA(v.__webglFramebuffer, eA, k, e.COLOR_ATTACHMENT0, tA, 0);
      p(k) && y(tA), t.unbindTexture();
    }
    eA.depthBuffer && VA(eA);
  }
  function ne(eA) {
    const k = eA.textures;
    for (let v = 0, F = k.length; v < F; v++) {
      const G = k[v];
      if (p(G)) {
        const Z = S(eA), iA = i.get(G).__webglTexture;
        t.bindTexture(Z, iA), y(Z), t.unbindTexture();
      }
    }
  }
  const se = [], pe = [];
  function de(eA) {
    if (eA.samples > 0) {
      if (Te(eA) === false) {
        const k = eA.textures, v = eA.width, F = eA.height;
        let G = e.COLOR_BUFFER_BIT;
        const Z = eA.stencilBuffer ? e.DEPTH_STENCIL_ATTACHMENT : e.DEPTH_ATTACHMENT, iA = i.get(eA), tA = k.length > 1;
        if (tA) for (let XA = 0; XA < k.length; XA++) t.bindFramebuffer(e.FRAMEBUFFER, iA.__webglMultisampledFramebuffer), e.framebufferRenderbuffer(e.FRAMEBUFFER, e.COLOR_ATTACHMENT0 + XA, e.RENDERBUFFER, null), t.bindFramebuffer(e.FRAMEBUFFER, iA.__webglFramebuffer), e.framebufferTexture2D(e.DRAW_FRAMEBUFFER, e.COLOR_ATTACHMENT0 + XA, e.TEXTURE_2D, null, 0);
        t.bindFramebuffer(e.READ_FRAMEBUFFER, iA.__webglMultisampledFramebuffer);
        const fA = eA.texture.mipmaps;
        fA && fA.length > 0 ? t.bindFramebuffer(e.DRAW_FRAMEBUFFER, iA.__webglFramebuffer[0]) : t.bindFramebuffer(e.DRAW_FRAMEBUFFER, iA.__webglFramebuffer);
        for (let XA = 0; XA < k.length; XA++) {
          if (eA.resolveDepthBuffer && (eA.depthBuffer && (G |= e.DEPTH_BUFFER_BIT), eA.stencilBuffer && eA.resolveStencilBuffer && (G |= e.STENCIL_BUFFER_BIT)), tA) {
            e.framebufferRenderbuffer(e.READ_FRAMEBUFFER, e.COLOR_ATTACHMENT0, e.RENDERBUFFER, iA.__webglColorRenderbuffer[XA]);
            const ie = i.get(k[XA]).__webglTexture;
            e.framebufferTexture2D(e.DRAW_FRAMEBUFFER, e.COLOR_ATTACHMENT0, e.TEXTURE_2D, ie, 0);
          }
          e.blitFramebuffer(0, 0, v, F, 0, 0, v, F, G, e.NEAREST), g === true && (se.length = 0, pe.length = 0, se.push(e.COLOR_ATTACHMENT0 + XA), eA.depthBuffer && eA.storeMultisampledDepthBuffer === false && (se.push(Z), pe.push(Z), e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER, pe)), e.invalidateFramebuffer(e.READ_FRAMEBUFFER, se));
        }
        if (t.bindFramebuffer(e.READ_FRAMEBUFFER, null), t.bindFramebuffer(e.DRAW_FRAMEBUFFER, null), tA) for (let XA = 0; XA < k.length; XA++) {
          t.bindFramebuffer(e.FRAMEBUFFER, iA.__webglMultisampledFramebuffer), e.framebufferRenderbuffer(e.FRAMEBUFFER, e.COLOR_ATTACHMENT0 + XA, e.RENDERBUFFER, iA.__webglColorRenderbuffer[XA]);
          const ie = i.get(k[XA]).__webglTexture;
          t.bindFramebuffer(e.FRAMEBUFFER, iA.__webglFramebuffer), e.framebufferTexture2D(e.DRAW_FRAMEBUFFER, e.COLOR_ATTACHMENT0 + XA, e.TEXTURE_2D, ie, 0);
        }
        t.bindFramebuffer(e.DRAW_FRAMEBUFFER, iA.__webglMultisampledFramebuffer);
      } else if (eA.depthBuffer && eA.storeMultisampledDepthBuffer === false && g) {
        const k = eA.stencilBuffer ? e.DEPTH_STENCIL_ATTACHMENT : e.DEPTH_ATTACHMENT;
        e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER, [k]);
      }
    }
  }
  function Me(eA) {
    return Math.min(n.maxSamples, eA.samples);
  }
  function Te(eA) {
    const k = i.get(eA);
    return eA.samples > 0 && A.has("WEBGL_multisampled_render_to_texture") === true && k.__useRenderToTexture !== false;
  }
  function yA(eA) {
    const k = a.render.frame;
    C.get(eA) !== k && (C.set(eA, k), eA.update());
  }
  function gA(eA, k) {
    const v = eA.colorSpace, F = eA.format, G = eA.type;
    return eA.isCompressedTexture === true || eA.isVideoTexture === true || v !== lo && v !== qI && (Ht.getTransfer(v) === ci ? (F !== xo || G !== Xa) && et("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType.") : lt("WebGLTextures: Unsupported texture color space:", v)), k;
  }
  function YA(eA) {
    return typeof HTMLImageElement < "u" && eA instanceof HTMLImageElement ? (I.width = eA.naturalWidth || eA.width, I.height = eA.naturalHeight || eA.height) : typeof VideoFrame < "u" && eA instanceof VideoFrame ? (I.width = eA.displayWidth, I.height = eA.displayHeight) : (I.width = eA.width, I.height = eA.height), I;
  }
  this.allocateTextureUnit = _, this.resetTextureUnits = q, this.getTextureUnits = H, this.setTextureUnits = W, this.setTexture2D = rA, this.setTexture2DArray = CA, this.setTexture3D = BA, this.setTextureCube = hA, this.rebindTextures = DA, this.setupRenderTarget = FA, this.updateRenderTargetMipmap = ne, this.updateMultisampleRenderTarget = de, this.setupDepthRenderbuffer = VA, this.setupFrameBufferTexture = vA, this.useMultisampledRTT = Te, this.isReversedDepthBuffer = function() {
    return t.buffers.depth.getReversed();
  };
}
function jPA(e, A) {
  function t(i, n = qI) {
    let s;
    const a = Ht.getTransfer(n);
    if (i === Xa) return e.UNSIGNED_BYTE;
    if (i === kT) return e.UNSIGNED_SHORT_4_4_4_4;
    if (i === vT) return e.UNSIGNED_SHORT_5_5_5_1;
    if (i === irA) return e.UNSIGNED_INT_5_9_9_9_REV;
    if (i === nrA) return e.UNSIGNED_INT_10F_11F_11F_REV;
    if (i === erA) return e.BYTE;
    if (i === trA) return e.SHORT;
    if (i === Bm) return e.UNSIGNED_SHORT;
    if (i === NT) return e.INT;
    if (i === wg) return e.UNSIGNED_INT;
    if (i === Fo) return e.FLOAT;
    if (i === ya) return e.HALF_FLOAT;
    if (i === srA) return e.ALPHA;
    if (i === arA) return e.RGB;
    if (i === xo) return e.RGBA;
    if (i === Hl) return e.DEPTH_COMPONENT;
    if (i === DC) return e.DEPTH_STENCIL;
    if (i === RT) return e.RED;
    if (i === FT) return e.RED_INTEGER;
    if (i === PC) return e.RG;
    if (i === xT) return e.RG_INTEGER;
    if (i === GT) return e.RGBA_INTEGER;
    if (i === dD || i === hD || i === fD || i === mD) if (a === ci) if (s = A.get("WEBGL_compressed_texture_s3tc_srgb"), s !== null) {
      if (i === dD) return s.COMPRESSED_SRGB_S3TC_DXT1_EXT;
      if (i === hD) return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;
      if (i === fD) return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;
      if (i === mD) return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT;
    } else return null;
    else if (s = A.get("WEBGL_compressed_texture_s3tc"), s !== null) {
      if (i === dD) return s.COMPRESSED_RGB_S3TC_DXT1_EXT;
      if (i === hD) return s.COMPRESSED_RGBA_S3TC_DXT1_EXT;
      if (i === fD) return s.COMPRESSED_RGBA_S3TC_DXT3_EXT;
      if (i === mD) return s.COMPRESSED_RGBA_S3TC_DXT5_EXT;
    } else return null;
    if (i === RG || i === FG || i === xG || i === GG) if (s = A.get("WEBGL_compressed_texture_pvrtc"), s !== null) {
      if (i === RG) return s.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;
      if (i === FG) return s.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;
      if (i === xG) return s.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;
      if (i === GG) return s.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG;
    } else return null;
    if (i === UG || i === jG || i === JG || i === YG || i === TG || i === Jb || i === OG) if (s = A.get("WEBGL_compressed_texture_etc"), s !== null) {
      if (i === UG || i === jG) return a === ci ? s.COMPRESSED_SRGB8_ETC2 : s.COMPRESSED_RGB8_ETC2;
      if (i === JG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC : s.COMPRESSED_RGBA8_ETC2_EAC;
      if (i === YG) return s.COMPRESSED_R11_EAC;
      if (i === TG) return s.COMPRESSED_SIGNED_R11_EAC;
      if (i === Jb) return s.COMPRESSED_RG11_EAC;
      if (i === OG) return s.COMPRESSED_SIGNED_RG11_EAC;
    } else return null;
    if (i === HG || i === _G || i === WG || i === KG || i === ZG || i === qG || i === VG || i === PG || i === zG || i === XG || i === $G || i === AU || i === eU || i === tU) if (s = A.get("WEBGL_compressed_texture_astc"), s !== null) {
      if (i === HG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR : s.COMPRESSED_RGBA_ASTC_4x4_KHR;
      if (i === _G) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR : s.COMPRESSED_RGBA_ASTC_5x4_KHR;
      if (i === WG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR : s.COMPRESSED_RGBA_ASTC_5x5_KHR;
      if (i === KG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR : s.COMPRESSED_RGBA_ASTC_6x5_KHR;
      if (i === ZG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR : s.COMPRESSED_RGBA_ASTC_6x6_KHR;
      if (i === qG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR : s.COMPRESSED_RGBA_ASTC_8x5_KHR;
      if (i === VG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR : s.COMPRESSED_RGBA_ASTC_8x6_KHR;
      if (i === PG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR : s.COMPRESSED_RGBA_ASTC_8x8_KHR;
      if (i === zG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR : s.COMPRESSED_RGBA_ASTC_10x5_KHR;
      if (i === XG) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR : s.COMPRESSED_RGBA_ASTC_10x6_KHR;
      if (i === $G) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR : s.COMPRESSED_RGBA_ASTC_10x8_KHR;
      if (i === AU) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR : s.COMPRESSED_RGBA_ASTC_10x10_KHR;
      if (i === eU) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR : s.COMPRESSED_RGBA_ASTC_12x10_KHR;
      if (i === tU) return a === ci ? s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR : s.COMPRESSED_RGBA_ASTC_12x12_KHR;
    } else return null;
    if (i === iU || i === nU || i === sU) if (s = A.get("EXT_texture_compression_bptc"), s !== null) {
      if (i === iU) return a === ci ? s.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : s.COMPRESSED_RGBA_BPTC_UNORM_EXT;
      if (i === nU) return s.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;
      if (i === sU) return s.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT;
    } else return null;
    if (i === aU || i === oU || i === Yb || i === rU) if (s = A.get("EXT_texture_compression_rgtc"), s !== null) {
      if (i === aU) return s.COMPRESSED_RED_RGTC1_EXT;
      if (i === oU) return s.COMPRESSED_SIGNED_RED_RGTC1_EXT;
      if (i === Yb) return s.COMPRESSED_RED_GREEN_RGTC2_EXT;
      if (i === rU) return s.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT;
    } else return null;
    return i === Em ? e.UNSIGNED_INT_24_8 : e[i] !== void 0 ? e[i] : null;
  }
  return { convert: t };
}
const JPA = `
void main() {

	gl_Position = vec4( position, 1.0 );

}`, YPA = `
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;
class TPA {
  constructor() {
    this.texture = null, this.mesh = null, this.depthNear = 0, this.depthFar = 0;
  }
  init(A, t) {
    if (this.texture === null) {
      const i = new mrA(A.texture);
      (A.depthNear !== t.depthNear || A.depthFar !== t.depthFar) && (this.depthNear = A.depthNear, this.depthFar = A.depthFar), this.texture = i;
    }
  }
  getMesh(A) {
    if (this.texture !== null && this.mesh === null) {
      const t = A.cameras[0].viewport, i = new Ls({ vertexShader: JPA, fragmentShader: YPA, uniforms: { depthColor: { value: this.texture }, depthWidth: { value: t.z }, depthHeight: { value: t.w } } });
      this.mesh = new ue(new Mi(20, 20), i);
    }
    return this.mesh;
  }
  reset() {
    this.texture = null, this.mesh = null;
  }
  getDepthTexture() {
    return this.texture;
  }
}
class OPA extends Lc {
  constructor(A, t) {
    super();
    const i = this;
    let n = null, s = 1, a = null, r = "local-floor", g = 1, I = null, C = null, B = null, c = null, E = null, d = null;
    const f = typeof XRWebGLBinding < "u", m = new TPA(), p = {}, y = t.getContextAttributes();
    let S = null, b = null;
    const L = [], x = [], J = new oe();
    let R = null, Y = null;
    const O = new us();
    O.viewport = new Si();
    const P = new us();
    P.viewport = new Si();
    const z = [O, P], q = new J3A();
    let H = null, W = null;
    this.cameraAutoUpdate = true, this.enabled = false, this.isPresenting = false, this.getController = function(aA) {
      let dA = L[aA];
      return dA === void 0 && (dA = new yR(), L[aA] = dA), dA.getTargetRaySpace();
    }, this.getControllerGrip = function(aA) {
      let dA = L[aA];
      return dA === void 0 && (dA = new yR(), L[aA] = dA), dA.getGripSpace();
    }, this.getHand = function(aA) {
      let dA = L[aA];
      return dA === void 0 && (dA = new yR(), L[aA] = dA), dA.getHandSpace();
    };
    function _(aA) {
      const dA = x.indexOf(aA.inputSource);
      if (dA === -1) return;
      const xA = L[dA];
      xA !== void 0 && (xA.update(aA.inputSource, aA.frame, I || a), xA.dispatchEvent({ type: aA.type, data: aA.inputSource }));
    }
    function nA() {
      n.removeEventListener("select", _), n.removeEventListener("selectstart", _), n.removeEventListener("selectend", _), n.removeEventListener("squeeze", _), n.removeEventListener("squeezestart", _), n.removeEventListener("squeezeend", _), n.removeEventListener("end", nA), n.removeEventListener("inputsourceschange", rA);
      for (let aA = 0; aA < L.length; aA++) {
        const dA = x[aA];
        dA !== null && (x[aA] = null, L[aA].disconnect(dA));
      }
      H = null, W = null, m.reset();
      for (const aA in p) delete p[aA];
      if (A.setRenderTarget(S), E = null, c = null, B = null, n = null, b = null, cA.stop(), i.isPresenting = false, A.setPixelRatio(R), A.setSize(J.width, J.height, false), Y !== null) {
        const aA = Y.camera;
        aA.fov = Y.fov, aA.zoom = Y.zoom, aA.updateProjectionMatrix(), Y = null;
      }
      i.dispatchEvent({ type: "sessionend" });
    }
    this.setFramebufferScaleFactor = function(aA) {
      s = aA, i.isPresenting === true && et("WebXRManager: Cannot change framebuffer scale while presenting.");
    }, this.setReferenceSpaceType = function(aA) {
      r = aA, i.isPresenting === true && et("WebXRManager: Cannot change reference space type while presenting.");
    }, this.getReferenceSpace = function() {
      return I || a;
    }, this.setReferenceSpace = function(aA) {
      I = aA;
    }, this.getBaseLayer = function() {
      return c !== null ? c : E;
    }, this.getBinding = function() {
      return B === null && f && (B = new XRWebGLBinding(n, t)), B;
    }, this.getFrame = function() {
      return d;
    }, this.getSession = function() {
      return n;
    }, this.setSession = async function(aA) {
      if (n = aA, n !== null) {
        if (S = A.getRenderTarget(), n.addEventListener("select", _), n.addEventListener("selectstart", _), n.addEventListener("selectend", _), n.addEventListener("squeeze", _), n.addEventListener("squeezestart", _), n.addEventListener("squeezeend", _), n.addEventListener("end", nA), n.addEventListener("inputsourceschange", rA), y.xrCompatible !== true && await t.makeXRCompatible(), R = A.getPixelRatio(), A.getSize(J), f && "createProjectionLayer" in XRWebGLBinding.prototype) {
          let xA = null, te = null, vA = null;
          y.depth && (vA = y.stencil ? t.DEPTH24_STENCIL8 : t.DEPTH_COMPONENT24, xA = y.stencil ? DC : Hl, te = y.stencil ? Em : wg);
          const Ae = { colorFormat: t.RGBA8, depthFormat: vA, scaleFactor: s };
          B = this.getBinding(), c = B.createProjectionLayer(Ae), n.updateRenderState({ layers: [c] }), A.setPixelRatio(1), A.setSize(c.textureWidth, c.textureHeight, false), b = new Ps(c.textureWidth, c.textureHeight, { format: xo, type: Xa, depthTexture: new wm(c.textureWidth, c.textureHeight, te, void 0, void 0, void 0, void 0, void 0, void 0, xA), stencilBuffer: y.stencil, colorSpace: A.outputColorSpace, samples: y.antialias ? 4 : 0, resolveDepthBuffer: c.ignoreDepthValues === false, resolveStencilBuffer: c.ignoreDepthValues === false, storeMultisampledDepthBuffer: c.ignoreDepthValues === false, storeMultisampledStencilBuffer: c.ignoreDepthValues === false });
        } else {
          const xA = { antialias: y.antialias, alpha: true, depth: y.depth, stencil: y.stencil, framebufferScaleFactor: s };
          E = new XRWebGLLayer(n, t, xA), n.updateRenderState({ baseLayer: E }), A.setPixelRatio(1), A.setSize(E.framebufferWidth, E.framebufferHeight, false), b = new Ps(E.framebufferWidth, E.framebufferHeight, { format: xo, type: Xa, colorSpace: A.outputColorSpace, stencilBuffer: y.stencil, resolveDepthBuffer: E.ignoreDepthValues === false, resolveStencilBuffer: E.ignoreDepthValues === false, storeMultisampledDepthBuffer: E.ignoreDepthValues === false, storeMultisampledStencilBuffer: E.ignoreDepthValues === false });
        }
        b.isXRRenderTarget = true, this.setFoveation(g), I = null, a = await n.requestReferenceSpace(r), cA.setContext(n), cA.start(), i.isPresenting = true, i.dispatchEvent({ type: "sessionstart" });
      }
    }, this.getEnvironmentBlendMode = function() {
      if (n !== null) return n.environmentBlendMode;
    }, this.getDepthTexture = function() {
      return m.getDepthTexture();
    };
    function rA(aA) {
      for (let dA = 0; dA < aA.removed.length; dA++) {
        const xA = aA.removed[dA], te = x.indexOf(xA);
        te >= 0 && (x[te] = null, L[te].disconnect(xA));
      }
      for (let dA = 0; dA < aA.added.length; dA++) {
        const xA = aA.added[dA];
        let te = x.indexOf(xA);
        if (te === -1) {
          for (let Ae = 0; Ae < L.length; Ae++) if (Ae >= x.length) {
            x.push(xA), te = Ae;
            break;
          } else if (x[Ae] === null) {
            x[Ae] = xA, te = Ae;
            break;
          }
          if (te === -1) break;
        }
        const vA = L[te];
        vA && vA.connect(xA);
      }
    }
    const CA = new uA(), BA = new uA();
    function hA(aA, dA, xA) {
      CA.setFromMatrixPosition(dA.matrixWorld), BA.setFromMatrixPosition(xA.matrixWorld);
      const te = CA.distanceTo(BA), vA = dA.projectionMatrix.elements, Ae = xA.projectionMatrix.elements, Fe = vA[14] / (vA[10] - 1), VA = vA[14] / (vA[10] + 1), DA = (vA[9] + 1) / vA[5], FA = (vA[9] - 1) / vA[5], ne = (vA[8] - 1) / vA[0], se = (Ae[8] + 1) / Ae[0], pe = Fe * ne, de = Fe * se, Me = te / (-ne + se), Te = Me * -ne;
      if (dA.matrixWorld.decompose(aA.position, aA.quaternion, aA.scale), aA.translateX(Te), aA.translateZ(Me), aA.matrixWorld.compose(aA.position, aA.quaternion, aA.scale), aA.matrixWorldInverse.copy(aA.matrixWorld).invert(), vA[10] === -1) aA.projectionMatrix.copy(dA.projectionMatrix), aA.projectionMatrixInverse.copy(dA.projectionMatrixInverse);
      else {
        const yA = Fe + Me, gA = VA + Me, YA = pe - Te, eA = de + (te - Te), k = DA * VA / gA * yA, v = FA * VA / gA * yA;
        aA.projectionMatrix.makePerspective(YA, eA, k, v, yA, gA), aA.projectionMatrixInverse.copy(aA.projectionMatrix).invert();
      }
    }
    function mA(aA, dA) {
      dA === null ? aA.matrixWorld.copy(aA.matrix) : aA.matrixWorld.multiplyMatrices(dA.matrixWorld, aA.matrix), aA.matrixWorldInverse.copy(aA.matrixWorld).invert();
    }
    this.updateCamera = function(aA) {
      if (n === null) return;
      let dA = aA.near, xA = aA.far;
      m.texture !== null && (m.depthNear > 0 && (dA = m.depthNear), m.depthFar > 0 && (xA = m.depthFar)), q.near = P.near = O.near = dA, q.far = P.far = O.far = xA, (H !== q.near || W !== q.far) && (n.updateRenderState({ depthNear: q.near, depthFar: q.far }), H = q.near, W = q.far), q.layers.mask = aA.layers.mask | 6, O.layers.mask = q.layers.mask & -5, P.layers.mask = q.layers.mask & -3;
      const te = aA.parent, vA = q.cameras;
      mA(q, te);
      for (let Ae = 0; Ae < vA.length; Ae++) mA(vA[Ae], te);
      vA.length === 2 ? hA(q, O, P) : q.projectionMatrix.copy(O.projectionMatrix), Y === null && aA.isPerspectiveCamera && (Y = { camera: aA, fov: aA.fov, zoom: aA.zoom }), IA(aA, q, te);
    };
    function IA(aA, dA, xA) {
      xA === null ? aA.matrix.copy(dA.matrixWorld) : (aA.matrix.copy(xA.matrixWorld), aA.matrix.invert(), aA.matrix.multiply(dA.matrixWorld)), aA.matrix.decompose(aA.position, aA.quaternion, aA.scale), aA.updateMatrixWorld(true), aA.projectionMatrix.copy(dA.projectionMatrix), aA.projectionMatrixInverse.copy(dA.projectionMatrixInverse), aA.isPerspectiveCamera && (aA.fov = CQ * 2 * Math.atan(1 / aA.projectionMatrix.elements[5]), aA.zoom = 1);
    }
    this.getCamera = function() {
      return q;
    }, this.getFoveation = function() {
      if (!(c === null && E === null)) return g;
    }, this.setFoveation = function(aA) {
      g = aA, c !== null && (c.fixedFoveation = aA), E !== null && E.fixedFoveation !== void 0 && (E.fixedFoveation = aA);
    }, this.hasDepthSensing = function() {
      return m.texture !== null;
    }, this.getDepthSensingMesh = function() {
      return m.getMesh(q);
    }, this.getCameraTexture = function(aA) {
      return p[aA];
    };
    let V = null;
    function EA(aA, dA) {
      if (C = dA.getViewerPose(I || a), d = dA, C !== null) {
        const xA = C.views;
        E !== null && (A.setRenderTargetFramebuffer(b, E.framebuffer), A.setRenderTarget(b));
        let te = false;
        xA.length !== q.cameras.length && (q.cameras.length = 0, te = true);
        for (let VA = 0; VA < xA.length; VA++) {
          const DA = xA[VA];
          let FA = null;
          if (E !== null) FA = E.getViewport(DA);
          else {
            const se = B.getViewSubImage(c, DA);
            FA = se.viewport, VA === 0 && (A.setRenderTargetTextures(b, se.colorTexture, se.depthStencilTexture), A.setRenderTarget(b));
          }
          let ne = z[VA];
          ne === void 0 && (ne = new us(), ne.layers.enable(VA), ne.viewport = new Si(), z[VA] = ne), ne.matrix.fromArray(DA.transform.matrix), ne.matrix.decompose(ne.position, ne.quaternion, ne.scale), ne.projectionMatrix.fromArray(DA.projectionMatrix), ne.projectionMatrixInverse.copy(ne.projectionMatrix).invert(), ne.viewport.set(FA.x, FA.y, FA.width, FA.height), VA === 0 && (q.matrix.copy(ne.matrix), q.matrix.decompose(q.position, q.quaternion, q.scale)), te === true && q.cameras.push(ne);
        }
        const vA = n.enabledFeatures;
        if (vA && vA.includes("depth-sensing") && n.depthUsage == "gpu-optimized" && f) {
          B = i.getBinding();
          const VA = B.getDepthInformation(xA[0]);
          VA && VA.isValid && VA.texture && m.init(VA, n.renderState);
        }
        if (vA && vA.includes("camera-access") && f) {
          A.state.unbindTexture(), B = i.getBinding();
          for (let VA = 0; VA < xA.length; VA++) {
            const DA = xA[VA].camera;
            if (DA) {
              let FA = p[DA];
              FA || (FA = new mrA(), p[DA] = FA);
              const ne = B.getCameraImage(DA);
              FA.sourceTexture = ne;
            }
          }
        }
      }
      for (let xA = 0; xA < L.length; xA++) {
        const te = x[xA], vA = L[xA];
        te !== null && vA !== void 0 && vA.update(te, dA, I || a);
      }
      V && V(aA, dA), dA.detectedPlanes && i.dispatchEvent({ type: "planesdetected", data: dA }), d = null;
    }
    const cA = new YrA();
    cA.setAnimationLoop(EA), this.setAnimationLoop = function(aA) {
      V = aA;
    }, this.dispose = function() {
    };
  }
}
const HPA = new Qt(), ZrA = new wt();
ZrA.set(-1, 0, 0, 0, 1, 0, 0, 0, 1);
function _PA(e, A) {
  function t(m, p) {
    m.matrixAutoUpdate === true && m.updateMatrix(), p.value.copy(m.matrix);
  }
  function i(m, p) {
    p.color.getRGB(m.fogColor.value, krA(e)), p.isFog ? (m.fogNear.value = p.near, m.fogFar.value = p.far) : p.isFogExp2 && (m.fogDensity.value = p.density);
  }
  function n(m, p, y, S, b) {
    p.isNodeMaterial ? p.uniformsNeedUpdate = false : p.isMeshBasicMaterial ? s(m, p) : p.isMeshLambertMaterial ? (s(m, p), p.envMap && (m.envMapIntensity.value = p.envMapIntensity)) : p.isMeshToonMaterial ? (s(m, p), B(m, p)) : p.isMeshPhongMaterial ? (s(m, p), C(m, p), p.envMap && (m.envMapIntensity.value = p.envMapIntensity)) : p.isMeshStandardMaterial ? (s(m, p), c(m, p), p.isMeshPhysicalMaterial && E(m, p, b)) : p.isMeshMatcapMaterial ? (s(m, p), d(m, p)) : p.isMeshDepthMaterial ? s(m, p) : p.isMeshDistanceMaterial ? (s(m, p), f(m, p)) : p.isMeshNormalMaterial ? s(m, p) : p.isLineBasicMaterial ? (a(m, p), p.isLineDashedMaterial && r(m, p)) : p.isPointsMaterial ? g(m, p, y, S) : p.isSpriteMaterial ? I(m, p) : p.isShadowMaterial ? (m.color.value.copy(p.color), m.opacity.value = p.opacity) : p.isShaderMaterial && (p.uniformsNeedUpdate = false);
  }
  function s(m, p) {
    m.opacity.value = p.opacity, p.color && m.diffuse.value.copy(p.color), p.emissive && m.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity), p.map && (m.map.value = p.map, t(p.map, m.mapTransform)), p.alphaMap && (m.alphaMap.value = p.alphaMap, t(p.alphaMap, m.alphaMapTransform)), p.bumpMap && (m.bumpMap.value = p.bumpMap, t(p.bumpMap, m.bumpMapTransform), m.bumpScale.value = p.bumpScale, p.side === hs && (m.bumpScale.value *= -1)), p.normalMap && (m.normalMap.value = p.normalMap, t(p.normalMap, m.normalMapTransform), m.normalScale.value.copy(p.normalScale), p.side === hs && m.normalScale.value.negate()), p.displacementMap && (m.displacementMap.value = p.displacementMap, t(p.displacementMap, m.displacementMapTransform), m.displacementScale.value = p.displacementScale, m.displacementBias.value = p.displacementBias), p.emissiveMap && (m.emissiveMap.value = p.emissiveMap, t(p.emissiveMap, m.emissiveMapTransform)), p.specularMap && (m.specularMap.value = p.specularMap, t(p.specularMap, m.specularMapTransform)), p.alphaTest > 0 && (m.alphaTest.value = p.alphaTest);
    const y = A.get(p), S = y.envMap, b = y.envMapRotation;
    S && (m.envMap.value = S, m.envMapRotation.value.setFromMatrix4(HPA.makeRotationFromEuler(b)).transpose(), S.isCubeTexture && S.isRenderTargetTexture === false && m.envMapRotation.value.premultiply(ZrA), m.reflectivity.value = p.reflectivity, m.ior.value = p.ior, m.refractionRatio.value = p.refractionRatio), p.lightMap && (m.lightMap.value = p.lightMap, m.lightMapIntensity.value = p.lightMapIntensity, t(p.lightMap, m.lightMapTransform)), p.aoMap && (m.aoMap.value = p.aoMap, m.aoMapIntensity.value = p.aoMapIntensity, t(p.aoMap, m.aoMapTransform));
  }
  function a(m, p) {
    m.diffuse.value.copy(p.color), m.opacity.value = p.opacity, p.map && (m.map.value = p.map, t(p.map, m.mapTransform));
  }
  function r(m, p) {
    m.dashSize.value = p.dashSize, m.totalSize.value = p.dashSize + p.gapSize, m.scale.value = p.scale;
  }
  function g(m, p, y, S) {
    m.diffuse.value.copy(p.color), m.opacity.value = p.opacity, m.size.value = p.size * y, m.scale.value = S * 0.5, p.map && (m.map.value = p.map, t(p.map, m.uvTransform)), p.alphaMap && (m.alphaMap.value = p.alphaMap, t(p.alphaMap, m.alphaMapTransform)), p.alphaTest > 0 && (m.alphaTest.value = p.alphaTest);
  }
  function I(m, p) {
    m.diffuse.value.copy(p.color), m.opacity.value = p.opacity, m.rotation.value = p.rotation, p.map && (m.map.value = p.map, t(p.map, m.mapTransform)), p.alphaMap && (m.alphaMap.value = p.alphaMap, t(p.alphaMap, m.alphaMapTransform)), p.alphaTest > 0 && (m.alphaTest.value = p.alphaTest);
  }
  function C(m, p) {
    m.specular.value.copy(p.specular), m.shininess.value = Math.max(p.shininess, 1e-4);
  }
  function B(m, p) {
    p.gradientMap && (m.gradientMap.value = p.gradientMap);
  }
  function c(m, p) {
    m.metalness.value = p.metalness, p.metalnessMap && (m.metalnessMap.value = p.metalnessMap, t(p.metalnessMap, m.metalnessMapTransform)), m.roughness.value = p.roughness, p.roughnessMap && (m.roughnessMap.value = p.roughnessMap, t(p.roughnessMap, m.roughnessMapTransform)), p.envMap && (m.envMapIntensity.value = p.envMapIntensity);
  }
  function E(m, p, y) {
    m.ior.value = p.ior, p.sheen > 0 && (m.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen), m.sheenRoughness.value = p.sheenRoughness, p.sheenColorMap && (m.sheenColorMap.value = p.sheenColorMap, t(p.sheenColorMap, m.sheenColorMapTransform)), p.sheenRoughnessMap && (m.sheenRoughnessMap.value = p.sheenRoughnessMap, t(p.sheenRoughnessMap, m.sheenRoughnessMapTransform))), p.clearcoat > 0 && (m.clearcoat.value = p.clearcoat, m.clearcoatRoughness.value = p.clearcoatRoughness, p.clearcoatMap && (m.clearcoatMap.value = p.clearcoatMap, t(p.clearcoatMap, m.clearcoatMapTransform)), p.clearcoatRoughnessMap && (m.clearcoatRoughnessMap.value = p.clearcoatRoughnessMap, t(p.clearcoatRoughnessMap, m.clearcoatRoughnessMapTransform)), p.clearcoatNormalMap && (m.clearcoatNormalMap.value = p.clearcoatNormalMap, t(p.clearcoatNormalMap, m.clearcoatNormalMapTransform), m.clearcoatNormalScale.value.copy(p.clearcoatNormalScale), p.side === hs && m.clearcoatNormalScale.value.negate())), p.dispersion > 0 && (m.dispersion.value = p.dispersion), p.retroreflectivity > 0 && (m.retroreflectivity.value = p.retroreflectivity), p.iridescence > 0 && (m.iridescence.value = p.iridescence, m.iridescenceIOR.value = p.iridescenceIOR, m.iridescenceThicknessMinimum.value = p.iridescenceThicknessRange[0], m.iridescenceThicknessMaximum.value = p.iridescenceThicknessRange[1], p.iridescenceMap && (m.iridescenceMap.value = p.iridescenceMap, t(p.iridescenceMap, m.iridescenceMapTransform)), p.iridescenceThicknessMap && (m.iridescenceThicknessMap.value = p.iridescenceThicknessMap, t(p.iridescenceThicknessMap, m.iridescenceThicknessMapTransform))), p.transmission > 0 && (m.transmission.value = p.transmission, m.transmissionSamplerMap.value = y.texture, m.transmissionSamplerSize.value.set(y.width, y.height), p.transmissionMap && (m.transmissionMap.value = p.transmissionMap, t(p.transmissionMap, m.transmissionMapTransform)), m.thickness.value = p.thickness, p.thicknessMap && (m.thicknessMap.value = p.thicknessMap, t(p.thicknessMap, m.thicknessMapTransform)), m.attenuationDistance.value = p.attenuationDistance, m.attenuationColor.value.copy(p.attenuationColor)), p.anisotropy > 0 && (m.anisotropyVector.value.set(p.anisotropy * Math.cos(p.anisotropyRotation), p.anisotropy * Math.sin(p.anisotropyRotation)), p.anisotropyMap && (m.anisotropyMap.value = p.anisotropyMap, t(p.anisotropyMap, m.anisotropyMapTransform))), m.specularIntensity.value = p.specularIntensity, m.specularColor.value.copy(p.specularColor), p.specularColorMap && (m.specularColorMap.value = p.specularColorMap, t(p.specularColorMap, m.specularColorMapTransform)), p.specularIntensityMap && (m.specularIntensityMap.value = p.specularIntensityMap, t(p.specularIntensityMap, m.specularIntensityMapTransform));
  }
  function d(m, p) {
    p.matcap && (m.matcap.value = p.matcap);
  }
  function f(m, p) {
    const y = A.get(p).light;
    m.referencePosition.value.setFromMatrixPosition(y.matrixWorld), m.nearDistance.value = y.shadow.camera.near, m.farDistance.value = y.shadow.camera.far;
  }
  return { refreshFogUniforms: i, refreshMaterialUniforms: n };
}
function WPA(e, A, t, i) {
  let n = {}, s = {}, a = [];
  const r = e.getParameter(e.MAX_UNIFORM_BUFFER_BINDINGS);
  function g(b, L) {
    const x = L.program;
    i.uniformBlockBinding(b, x);
  }
  function I(b, L) {
    let x = n[b.id];
    x === void 0 && (m(b), x = C(b), n[b.id] = x, b.addEventListener("dispose", y));
    const J = L.program;
    i.updateUBOMapping(b, J);
    const R = A.render.frame;
    s[b.id] !== R && (c(b), s[b.id] = R);
  }
  function C(b) {
    const L = B();
    b.__bindingPointIndex = L;
    const x = e.createBuffer(), J = b.__size, R = b.usage;
    return e.bindBuffer(e.UNIFORM_BUFFER, x), e.bufferData(e.UNIFORM_BUFFER, J, R), e.bindBuffer(e.UNIFORM_BUFFER, null), e.bindBufferBase(e.UNIFORM_BUFFER, L, x), x;
  }
  function B() {
    for (let b = 0; b < r; b++) if (a.indexOf(b) === -1) return a.push(b), b;
    return lt("WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."), 0;
  }
  function c(b) {
    const L = n[b.id], x = b.uniforms, J = b.__cache;
    e.bindBuffer(e.UNIFORM_BUFFER, L);
    for (let R = 0, Y = x.length; R < Y; R++) {
      const O = x[R];
      if (Array.isArray(O)) for (let P = 0, z = O.length; P < z; P++) E(O[P], R, P, J);
      else E(O, R, 0, J);
    }
    e.bindBuffer(e.UNIFORM_BUFFER, null);
  }
  function E(b, L, x, J) {
    if (f(b, L, x, J) === true) {
      const R = b.__offset, Y = b.value;
      if (Array.isArray(Y)) {
        let O = 0;
        for (let P = 0; P < Y.length; P++) {
          const z = Y[P], q = p(z);
          d(z, b.__data, O), typeof z != "number" && typeof z != "boolean" && !z.isMatrix3 && !ArrayBuffer.isView(z) && (O += q.storage / Float32Array.BYTES_PER_ELEMENT);
        }
      } else d(Y, b.__data, 0);
      e.bufferSubData(e.UNIFORM_BUFFER, R, b.__data);
    }
  }
  function d(b, L, x) {
    typeof b == "number" || typeof b == "boolean" ? L[0] = b : b.isMatrix3 ? (L[0] = b.elements[0], L[1] = b.elements[1], L[2] = b.elements[2], L[3] = 0, L[4] = b.elements[3], L[5] = b.elements[4], L[6] = b.elements[5], L[7] = 0, L[8] = b.elements[6], L[9] = b.elements[7], L[10] = b.elements[8], L[11] = 0) : ArrayBuffer.isView(b) ? L.set(new b.constructor(b.buffer, b.byteOffset, L.length)) : b.toArray(L, x);
  }
  function f(b, L, x, J) {
    const R = b.value, Y = L + "_" + x;
    if (J[Y] === void 0) return typeof R == "number" || typeof R == "boolean" ? J[Y] = R : ArrayBuffer.isView(R) ? J[Y] = R.slice() : J[Y] = R.clone(), true;
    {
      const O = J[Y];
      if (typeof R == "number" || typeof R == "boolean") {
        if (O !== R) return J[Y] = R, true;
      } else {
        if (ArrayBuffer.isView(R)) return true;
        if (O.equals(R) === false) return O.copy(R), true;
      }
    }
    return false;
  }
  function m(b) {
    const L = b.uniforms;
    let x = 0;
    const J = 16;
    for (let Y = 0, O = L.length; Y < O; Y++) {
      const P = Array.isArray(L[Y]) ? L[Y] : [L[Y]];
      for (let z = 0, q = P.length; z < q; z++) {
        const H = P[z], W = Array.isArray(H.value) ? H.value : [H.value];
        for (let _ = 0, nA = W.length; _ < nA; _++) {
          const rA = W[_], CA = p(rA), BA = x % J, hA = BA % CA.boundary, mA = BA + hA;
          x += hA, mA !== 0 && J - mA < CA.storage && (x += J - mA), H.__data = new Float32Array(CA.storage / Float32Array.BYTES_PER_ELEMENT), H.__offset = x, x += CA.storage;
        }
      }
    }
    const R = x % J;
    return R > 0 && (x += J - R), b.__size = x, b.__cache = {}, this;
  }
  function p(b) {
    const L = { boundary: 0, storage: 0 };
    return typeof b == "number" || typeof b == "boolean" ? (L.boundary = 4, L.storage = 4) : b.isVector2 ? (L.boundary = 8, L.storage = 8) : b.isVector3 || b.isColor ? (L.boundary = 16, L.storage = 12) : b.isVector4 ? (L.boundary = 16, L.storage = 16) : b.isMatrix3 ? (L.boundary = 48, L.storage = 48) : b.isMatrix4 ? (L.boundary = 64, L.storage = 64) : b.isTexture ? et("WebGLRenderer: Texture samplers can not be part of an uniforms group.") : ArrayBuffer.isView(b) ? (L.boundary = 16, L.storage = b.byteLength) : et("WebGLRenderer: Unsupported uniform value type.", b), L;
  }
  function y(b) {
    const L = b.target;
    L.removeEventListener("dispose", y);
    const x = a.indexOf(L.__bindingPointIndex);
    a.splice(x, 1), e.deleteBuffer(n[L.id]), delete n[L.id], delete s[L.id];
  }
  function S() {
    for (const b in n) e.deleteBuffer(n[b]);
    a = [], n = {}, s = {};
  }
  return { bind: g, update: I, dispose: S };
}
const KPA = new Uint16Array([12469, 15057, 12620, 14925, 13266, 14620, 13807, 14376, 14323, 13990, 14545, 13625, 14713, 13328, 14840, 12882, 14931, 12528, 14996, 12233, 15039, 11829, 15066, 11525, 15080, 11295, 15085, 10976, 15082, 10705, 15073, 10495, 13880, 14564, 13898, 14542, 13977, 14430, 14158, 14124, 14393, 13732, 14556, 13410, 14702, 12996, 14814, 12596, 14891, 12291, 14937, 11834, 14957, 11489, 14958, 11194, 14943, 10803, 14921, 10506, 14893, 10278, 14858, 9960, 14484, 14039, 14487, 14025, 14499, 13941, 14524, 13740, 14574, 13468, 14654, 13106, 14743, 12678, 14818, 12344, 14867, 11893, 14889, 11509, 14893, 11180, 14881, 10751, 14852, 10428, 14812, 10128, 14765, 9754, 14712, 9466, 14764, 13480, 14764, 13475, 14766, 13440, 14766, 13347, 14769, 13070, 14786, 12713, 14816, 12387, 14844, 11957, 14860, 11549, 14868, 11215, 14855, 10751, 14825, 10403, 14782, 10044, 14729, 9651, 14666, 9352, 14599, 9029, 14967, 12835, 14966, 12831, 14963, 12804, 14954, 12723, 14936, 12564, 14917, 12347, 14900, 11958, 14886, 11569, 14878, 11247, 14859, 10765, 14828, 10401, 14784, 10011, 14727, 9600, 14660, 9289, 14586, 8893, 14508, 8533, 15111, 12234, 15110, 12234, 15104, 12216, 15092, 12156, 15067, 12010, 15028, 11776, 14981, 11500, 14942, 11205, 14902, 10752, 14861, 10393, 14812, 9991, 14752, 9570, 14682, 9252, 14603, 8808, 14519, 8445, 14431, 8145, 15209, 11449, 15208, 11451, 15202, 11451, 15190, 11438, 15163, 11384, 15117, 11274, 15055, 10979, 14994, 10648, 14932, 10343, 14871, 9936, 14803, 9532, 14729, 9218, 14645, 8742, 14556, 8381, 14461, 8020, 14365, 7603, 15273, 10603, 15272, 10607, 15267, 10619, 15256, 10631, 15231, 10614, 15182, 10535, 15118, 10389, 15042, 10167, 14963, 9787, 14883, 9447, 14800, 9115, 14710, 8665, 14615, 8318, 14514, 7911, 14411, 7507, 14279, 7198, 15314, 9675, 15313, 9683, 15309, 9712, 15298, 9759, 15277, 9797, 15229, 9773, 15166, 9668, 15084, 9487, 14995, 9274, 14898, 8910, 14800, 8539, 14697, 8234, 14590, 7790, 14479, 7409, 14367, 7067, 14178, 6621, 15337, 8619, 15337, 8631, 15333, 8677, 15325, 8769, 15305, 8871, 15264, 8940, 15202, 8909, 15119, 8775, 15022, 8565, 14916, 8328, 14804, 8009, 14688, 7614, 14569, 7287, 14448, 6888, 14321, 6483, 14088, 6171, 15350, 7402, 15350, 7419, 15347, 7480, 15340, 7613, 15322, 7804, 15287, 7973, 15229, 8057, 15148, 8012, 15046, 7846, 14933, 7611, 14810, 7357, 14682, 7069, 14552, 6656, 14421, 6316, 14251, 5948, 14007, 5528, 15356, 5942, 15356, 5977, 15353, 6119, 15348, 6294, 15332, 6551, 15302, 6824, 15249, 7044, 15171, 7122, 15070, 7050, 14949, 6861, 14818, 6611, 14679, 6349, 14538, 6067, 14398, 5651, 14189, 5311, 13935, 4958, 15359, 4123, 15359, 4153, 15356, 4296, 15353, 4646, 15338, 5160, 15311, 5508, 15263, 5829, 15188, 6042, 15088, 6094, 14966, 6001, 14826, 5796, 14678, 5543, 14527, 5287, 14377, 4985, 14133, 4586, 13869, 4257, 15360, 1563, 15360, 1642, 15358, 2076, 15354, 2636, 15341, 3350, 15317, 4019, 15273, 4429, 15203, 4732, 15105, 4911, 14981, 4932, 14836, 4818, 14679, 4621, 14517, 4386, 14359, 4156, 14083, 3795, 13808, 3437, 15360, 122, 15360, 137, 15358, 285, 15355, 636, 15344, 1274, 15322, 2177, 15281, 2765, 15215, 3223, 15120, 3451, 14995, 3569, 14846, 3567, 14681, 3466, 14511, 3305, 14344, 3121, 14037, 2800, 13753, 2467, 15360, 0, 15360, 1, 15359, 21, 15355, 89, 15346, 253, 15325, 479, 15287, 796, 15225, 1148, 15133, 1492, 15008, 1749, 14856, 1882, 14685, 1886, 14506, 1783, 14324, 1608, 13996, 1398, 13702, 1183]);
let ig = null;
function ZPA() {
  return ig === null && (ig = new _T(KPA, 16, 16, PC, ya), ig.name = "DFG_LUT", ig.minFilter = Un, ig.magFilter = Un, ig.wrapS = Cg, ig.wrapT = Cg, ig.generateMipmaps = false, ig.needsUpdate = true), ig;
}
class a5 {
  constructor(A = {}) {
    const { canvas: t = Y4A(), context: i = null, depth: n = true, stencil: s = false, alpha: a = false, antialias: r = false, premultipliedAlpha: g = true, preserveDrawingBuffer: I = false, powerPreference: C = "default", failIfMajorPerformanceCaveat: B = false, reversedDepthBuffer: c = false, outputBufferType: E = Xa } = A;
    this.isWebGLRenderer = true;
    let d;
    if (i !== null) {
      if (typeof WebGLRenderingContext < "u" && i instanceof WebGLRenderingContext) throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");
      d = i.getContextAttributes().alpha;
    } else d = a;
    const f = E, m = /* @__PURE__ */ new Set([GT, xT, FT]), p = /* @__PURE__ */ new Set([Xa, wg, Bm, Em, kT, vT]), y = new Uint32Array(4), S = new Int32Array(4), b = new uA();
    let L = null, x = null;
    const J = [], R = [];
    let Y = null;
    this.domElement = t, this.debug = { checkShaderErrors: true, diagnostics: { keywords: false }, onShaderError: null }, this.autoClear = true, this.autoClearColor = true, this.autoClearDepth = true, this.autoClearStencil = true, this.sortObjects = true, this.clippingPlanes = [], this.localClippingEnabled = false, this.toneMapping = dg, this.toneMappingExposure = 1, this.transmissionResolutionScale = 1;
    const O = this;
    let P = false, z = null, q = null, H = null, W = null;
    this._outputColorSpace = Oi;
    let _ = 0, nA = 0, rA = null, CA = -1, BA = null;
    const hA = new Si(), mA = new Si();
    let IA = null;
    const V = new tt(0);
    let EA = 0, cA = t.width, aA = t.height, dA = 1, xA = null, te = null;
    const vA = new Si(0, 0, cA, aA), Ae = new Si(0, 0, cA, aA);
    let Fe = false;
    const VA = new KT();
    let DA = false, FA = false;
    const ne = new Qt(), se = new uA(), pe = new Si(), de = { background: null, fog: null, environment: null, overrideMaterial: null, isScene: true };
    let Me = false;
    function Te() {
      return rA === null ? dA : 1;
    }
    let yA = i;
    function gA($, SA) {
      return t.getContext($, SA);
    }
    let YA, eA, k, v, F, G, Z, iA, tA, fA, XA, ie, $A, ZA, Be, Le, Oe, LA, Ee, NA, we, Ne, ge;
    try {
      const $ = { alpha: true, depth: n, stencil: s, antialias: r, premultipliedAlpha: g, preserveDrawingBuffer: I, powerPreference: C, failIfMajorPerformanceCaveat: B };
      if ("setAttribute" in t && t.setAttribute("data-engine", `three.js r${pT}`), t.addEventListener("webglcontextlost", Ge, false), t.addEventListener("webglcontextrestored", he, false), t.addEventListener("webglcontextcreationerror", it, false), yA === null) {
        const SA = "webgl2";
        if (yA = gA(SA, $), yA === null) throw gA(SA) ? new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes.") : new Error("THREE.WebGLRenderer: Error creating WebGL context.");
      }
      _e();
    } catch ($) {
      throw t.removeEventListener("webglcontextlost", Ge, false), t.removeEventListener("webglcontextrestored", he, false), t.removeEventListener("webglcontextcreationerror", it, false), lt("WebGLRenderer: " + $.message), $;
    }
    function _e() {
      YA = new Z8A(yA), YA.init(), we = new jPA(yA, YA), eA = new U8A(yA, YA, A, we), k = new GPA(yA, YA), eA.reversedDepthBuffer && c && k.buffers.depth.setReversed(true), q = yA.createFramebuffer(), H = yA.createFramebuffer(), W = yA.createFramebuffer(), v = new P8A(yA), F = new pPA(), G = new UPA(yA, YA, k, F, eA, we, v), Z = new K8A(O), iA = new X3A(yA), Ne = new x8A(yA, iA), tA = new q8A(yA, iA, v, Ne), fA = new X8A(yA, tA, iA, Ne, v), LA = new z8A(yA, eA, G), Be = new j8A(F), XA = new mPA(O, Z, YA, eA, Ne, Be), ie = new _PA(O, F), $A = new yPA(), ZA = new NPA(YA), Oe = new F8A(O, Z, k, fA, d, g), Le = new xPA(O, fA, eA), ge = new WPA(yA, v, eA, k), Ee = new G8A(yA, YA, v), NA = new V8A(yA, YA, v), v.programs = XA.programs, O.capabilities = eA, O.extensions = YA, O.properties = F, O.renderLists = $A, O.shadowMap = Le, O.state = k, O.info = v;
    }
    f !== Xa && (Y = new AVA(f, t.width, t.height, r, n, s));
    const kA = new OPA(O, yA);
    this.xr = kA, this.getContext = function() {
      return yA;
    }, this.getContextAttributes = function() {
      return yA.getContextAttributes();
    }, this.forceContextLoss = function() {
      const $ = YA.get("WEBGL_lose_context");
      $ && $.loseContext();
    }, this.forceContextRestore = function() {
      const $ = YA.get("WEBGL_lose_context");
      $ && $.restoreContext();
    }, this.getPixelRatio = function() {
      return dA;
    }, this.setPixelRatio = function($) {
      $ !== void 0 && (dA = $, this.setSize(cA, aA, false));
    }, this.getSize = function($) {
      return $.set(cA, aA);
    }, this.setSize = function($, SA, KA = true) {
      if (kA.isPresenting) {
        et("WebGLRenderer: Can't change size while VR device is presenting.");
        return;
      }
      cA = $, aA = SA, t.width = Math.floor($ * dA), t.height = Math.floor(SA * dA), KA === true && (t.style.width = $ + "px", t.style.height = SA + "px"), Y !== null && Y.setSize(t.width, t.height), this.setViewport(0, 0, $, SA);
    }, this.getDrawingBufferSize = function($) {
      return $.set(cA * dA, aA * dA).floor();
    }, this.setDrawingBufferSize = function($, SA, KA) {
      cA = $, aA = SA, dA = KA, t.width = Math.floor($ * KA), t.height = Math.floor(SA * KA), this.setViewport(0, 0, $, SA);
    }, this.setEffects = function($) {
      if (f === Xa) {
        lt("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");
        return;
      }
      if ($) {
        for (let SA = 0; SA < $.length; SA++) if ($[SA].isOutputPass === true) {
          et("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");
          break;
        }
      }
      Y.setEffects($ || []);
    }, this.getCurrentViewport = function($) {
      return $.copy(hA);
    }, this.getViewport = function($) {
      return $.copy(vA);
    }, this.setViewport = function($, SA, KA, TA) {
      $.isVector4 ? vA.set($.x, $.y, $.z, $.w) : vA.set($, SA, KA, TA), k.viewport(hA.copy(vA).multiplyScalar(dA).round());
    }, this.getScissor = function($) {
      return $.copy(Ae);
    }, this.setScissor = function($, SA, KA, TA) {
      $.isVector4 ? Ae.set($.x, $.y, $.z, $.w) : Ae.set($, SA, KA, TA), k.scissor(mA.copy(Ae).multiplyScalar(dA).round());
    }, this.getScissorTest = function() {
      return Fe;
    }, this.setScissorTest = function($) {
      k.setScissorTest(Fe = $);
    }, this.setOpaqueSort = function($) {
      xA = $;
    }, this.setTransparentSort = function($) {
      te = $;
    }, this.getClearColor = function($) {
      return $.copy(Oe.getClearColor());
    }, this.setClearColor = function() {
      Oe.setClearColor(...arguments);
    }, this.getClearAlpha = function() {
      return Oe.getClearAlpha();
    }, this.setClearAlpha = function() {
      Oe.setClearAlpha(...arguments);
    }, this.clear = function($ = true, SA = true, KA = true) {
      let TA = 0;
      if ($) {
        let JA = false;
        if (rA !== null) {
          const ke = rA.texture.format;
          JA = m.has(ke);
        }
        if (JA) {
          const ke = rA.texture.type, fe = p.has(ke), me = Oe.getClearColor(), xe = Oe.getClearAlpha(), Qe = me.r, Xe = me.g, rt = me.b;
          fe ? (y[0] = Qe, y[1] = Xe, y[2] = rt, y[3] = xe, yA.clearBufferuiv(yA.COLOR, 0, y)) : (S[0] = Qe, S[1] = Xe, S[2] = rt, S[3] = xe, yA.clearBufferiv(yA.COLOR, 0, S));
        } else TA |= yA.COLOR_BUFFER_BIT;
      }
      SA && (TA |= yA.DEPTH_BUFFER_BIT, this.state.buffers.depth.setMask(true)), KA && (TA |= yA.STENCIL_BUFFER_BIT, this.state.buffers.stencil.setMask(4294967295)), TA !== 0 && yA.clear(TA);
    }, this.clearColor = function() {
      this.clear(true, false, false);
    }, this.clearDepth = function() {
      this.clear(false, true, false);
    }, this.clearStencil = function() {
      this.clear(false, false, true);
    }, this.setNodesHandler = function($) {
      $.setRenderer(this), z = $;
    }, this.dispose = function() {
      t.removeEventListener("webglcontextlost", Ge, false), t.removeEventListener("webglcontextrestored", he, false), t.removeEventListener("webglcontextcreationerror", it, false), Oe.dispose(), $A.dispose(), ZA.dispose(), F.dispose(), Z.dispose(), fA.dispose(), Ne.dispose(), ge.dispose(), XA.dispose(), kA.dispose(), kA.removeEventListener("sessionstart", ni), kA.removeEventListener("sessionend", ws), is.stop();
    };
    function Ge($) {
      $.preventDefault(), Hb("WebGLRenderer: Context Lost."), P = true;
    }
    function he() {
      Hb("WebGLRenderer: Context Restored."), P = false;
      const $ = v.autoReset, SA = Le.enabled, KA = Le.autoUpdate, TA = Le.needsUpdate, JA = Le.type;
      _e(), v.autoReset = $, Le.enabled = SA, Le.autoUpdate = KA, Le.needsUpdate = TA, Le.type = JA;
    }
    function it($) {
      lt("WebGLRenderer: A WebGL context could not be created. Reason: ", $.statusMessage);
    }
    function ut($) {
      const SA = $.target;
      SA.removeEventListener("dispose", ut), On(SA);
    }
    function On($) {
      ps($), F.remove($);
    }
    function ps($) {
      const SA = F.get($).programs;
      SA !== void 0 && (SA.forEach(function(KA) {
        XA.releaseProgram(KA);
      }), $.isShaderMaterial && XA.releaseShaderCache($));
    }
    this.renderBufferDirect = function($, SA, KA, TA, JA, ke) {
      SA === null && (SA = de);
      const fe = JA.isMesh && JA.matrixWorld.determinantAffine() < 0, me = kr($, SA, KA, TA, JA);
      k.setMaterial(TA, fe);
      let xe = KA.index, Qe = 1;
      if (TA.wireframe === true) {
        if (xe = tA.getWireframeAttribute(KA), xe === void 0) return;
        Qe = 2;
      }
      const Xe = KA.drawRange, rt = KA.attributes.position;
      let je = Xe.start * Qe, ft = (Xe.start + Xe.count) * Qe;
      ke !== null && (je = Math.max(je, ke.start * Qe), ft = Math.min(ft, (ke.start + ke.count) * Qe)), xe !== null ? (je = Math.max(je, 0), ft = Math.min(ft, xe.count)) : rt != null && (je = Math.max(je, 0), ft = Math.min(ft, rt.count));
      const dt = ft - je;
      if (dt < 0 || dt === 1 / 0) return;
      Ne.setup(JA, TA, me, KA, xe);
      let Vt, Xt = Ee;
      if (xe !== null && (Vt = iA.get(xe), Xt = NA, Xt.setIndex(Vt)), JA.isMesh) TA.wireframe === true ? (k.setLineWidth(TA.wireframeLinewidth * Te()), Xt.setMode(yA.LINES)) : Xt.setMode(yA.TRIANGLES);
      else if (JA.isLine) {
        let yi = TA.linewidth;
        yi === void 0 && (yi = 1), k.setLineWidth(yi * Te()), JA.isLineSegments ? Xt.setMode(yA.LINES) : JA.isLineLoop ? Xt.setMode(yA.LINE_LOOP) : Xt.setMode(yA.LINE_STRIP);
      } else JA.isPoints ? Xt.setMode(yA.POINTS) : JA.isSprite && Xt.setMode(yA.TRIANGLES);
      if (JA.isBatchedMesh) if (YA.get("WEBGL_multi_draw")) Xt.renderMultiDraw(JA._multiDrawStarts, JA._multiDrawCounts, JA._multiDrawCount);
      else {
        const yi = JA._multiDrawStarts, ye = JA._multiDrawCounts, Li = JA._multiDrawCount, Dt = xe ? iA.get(xe).bytesPerElement : 1, An = F.get(TA).currentProgram.getUniforms();
        for (let ln = 0; ln < Li; ln++) An.setValue(yA, "_gl_DrawID", ln), Xt.render(yi[ln] / Dt, ye[ln]);
      }
      else if (JA.isInstancedMesh) Xt.renderInstances(je, dt, JA.count);
      else if (KA.isInstancedBufferGeometry) {
        const yi = KA._maxInstanceCount !== void 0 ? KA._maxInstanceCount : 1 / 0, ye = Math.min(KA.instanceCount, yi);
        Xt.renderInstances(je, dt, ye);
      } else Xt.render(je, dt);
    };
    function Ma($, SA, KA, TA) {
      z !== null && $.isNodeMaterial && z.setObject(TA, $), DA === true && Be.setState($, KA, false), $.transparent === true && $.side === As && $.forceSinglePass === false ? ($.side = hs, $.needsUpdate = true, Po($, SA, TA), $.side = Bc, $.needsUpdate = true, Po($, SA, TA), $.side = As) : Po($, SA, TA);
    }
    this.compile = function($, SA, KA = null) {
      KA === null && (KA = $), z !== null && z.renderStart($, SA, KA), x = ZA.get(KA), x.init(SA), R.push(x), KA.traverseVisible(function(JA) {
        JA.isLight && JA.layers.test(SA.layers) && (x.pushLight(JA), JA.castShadow && x.pushShadow(JA));
      }), $ !== KA && $.traverseVisible(function(JA) {
        JA.isLight && JA.layers.test(SA.layers) && (x.pushLight(JA), JA.castShadow && x.pushShadow(JA));
      }), x.setupLights(), z !== null && z.updateLights(x.state.lightsArray), FA = this.localClippingEnabled, DA = Be.init(this.clippingPlanes, FA), DA === true && Be.setGlobalState(this.clippingPlanes, SA), z !== null && Le.render(x.state.shadowsArray, KA, SA);
      const TA = /* @__PURE__ */ new Set();
      return $.traverse(function(JA) {
        if (!(JA.isMesh || JA.isPoints || JA.isLine || JA.isSprite)) return;
        const ke = JA.material;
        if (ke) if (Array.isArray(ke)) for (let fe = 0; fe < ke.length; fe++) {
          const me = ke[fe];
          Ma(me, KA, SA, JA), TA.add(me);
        }
        else Ma(ke, KA, SA, JA), TA.add(ke);
      }), x = R.pop(), z !== null && z.renderEnd(), TA;
    }, this.compileAsync = function($, SA, KA = null) {
      const TA = this.compile($, SA, KA);
      return new Promise((JA) => {
        function ke() {
          if (TA.forEach(function(fe) {
            const xe = F.get(fe).currentProgram;
            (xe === void 0 || xe.isReady()) && TA.delete(fe);
          }), TA.size === 0) {
            JA($);
            return;
          }
          setTimeout(ke, 10);
        }
        YA.get("KHR_parallel_shader_compile") !== null ? ke() : setTimeout(ke, 10);
      });
    };
    let ts = null;
    function Ln($) {
      ts && ts($);
    }
    function ni() {
      is.stop();
    }
    function ws() {
      is.start();
    }
    const is = new YrA();
    is.setAnimationLoop(Ln), typeof self < "u" && is.setContext(self), this.setAnimationLoop = function($) {
      ts = $, kA.setAnimationLoop($), $ === null ? is.stop() : is.start();
    }, kA.addEventListener("sessionstart", ni), kA.addEventListener("sessionend", ws), this.render = function($, SA) {
      if (SA !== void 0 && SA.isCamera !== true) {
        lt("WebGLRenderer.render: camera is not an instance of THREE.Camera.");
        return;
      }
      if (P === true) return;
      z !== null && z.renderStart($, SA);
      const KA = kA.enabled === true && kA.isPresenting === true, TA = Y !== null && (rA === null || KA) && Y.begin(O, rA);
      if ($.matrixWorldAutoUpdate === true && $.updateMatrixWorld(), SA.parent === null && SA.matrixWorldAutoUpdate === true && SA.updateMatrixWorld(), kA.enabled === true && kA.isPresenting === true && (Y === null || Y.isCompositing() === false) && (kA.cameraAutoUpdate === true && kA.updateCamera(SA), SA = kA.getCamera()), $.isScene === true && $.onBeforeRender(O, $, SA, rA), x = ZA.get($, R.length), x.init(SA), x.state.textureUnits = G.getTextureUnits(), R.push(x), ne.multiplyMatrices(SA.projectionMatrix, SA.matrixWorldInverse), VA.setFromProjectionMatrix(ne, ug, SA.reversedDepth), FA = this.localClippingEnabled, DA = Be.init(this.clippingPlanes, FA), L = $A.get($, J.length), L.init(), J.push(L), kA.enabled === true && kA.isPresenting === true) {
        const fe = O.xr.getDepthSensingMesh();
        fe !== null && qo(fe, SA, -1 / 0, O.sortObjects);
      }
      qo($, SA, 0, O.sortObjects), L.finish(), z !== null && z.updateLights(x.state.lightsArray), O.sortObjects === true && L.sort(xA, te), Me = kA.enabled === false || kA.isPresenting === false || kA.hasDepthSensing() === false, Me && Oe.addToRenderList(L, $), this.info.render.frame++, this.info.autoReset === true && this.info.reset(), DA === true && Be.beginShadows();
      const JA = x.state.shadowsArray;
      if (Le.render(JA, $, SA), DA === true && Be.endShadows(), (TA && Y.hasRenderPass()) === false) {
        const fe = L.opaque, me = L.transmissive;
        if (x.setupLights(), SA.isArrayCamera) {
          const xe = SA.cameras;
          if (me.length > 0) for (let Qe = 0, Xe = xe.length; Qe < Xe; Qe++) {
            const rt = xe[Qe];
            La(fe, me, $, rt);
          }
          Me && Oe.render($);
          for (let Qe = 0, Xe = xe.length; Qe < Xe; Qe++) {
            const rt = xe[Qe];
            Fg(L, $, rt, rt.viewport);
          }
        } else me.length > 0 && La(fe, me, $, SA), Me && Oe.render($), Fg(L, $, SA);
      }
      rA !== null && nA === 0 && (G.updateMultisampleRenderTarget(rA), G.updateRenderTargetMipmap(rA)), TA && Y.end(O), $.isScene === true && $.onAfterRender(O, $, SA), Ne.resetDefaultState(), CA = -1, BA = null, R.pop(), R.length > 0 ? (x = R[R.length - 1], G.setTextureUnits(x.state.textureUnits), DA === true && Be.setGlobalState(O.clippingPlanes, x.state.camera)) : x = null, J.pop(), J.length > 0 ? L = J[J.length - 1] : L = null, z !== null && z.renderEnd();
    };
    function qo($, SA, KA, TA) {
      if ($.visible === false) return;
      if ($.layers.test(SA.layers)) {
        if ($.isGroup) KA = $.renderOrder;
        else if ($.isLOD) $.autoUpdate === true && $.update(SA);
        else if ($.isLightProbeGrid) x.pushLightProbeGrid($);
        else if ($.isLight) x.pushLight($), $.castShadow && x.pushShadow($);
        else if ($.isSprite) {
          if (!$.frustumCulled || $.intersectsFrustum(VA)) {
            TA && pe.setFromMatrixPosition($.matrixWorld).applyMatrix4(ne);
            const fe = fA.update($), me = $.material;
            me.visible && L.push($, fe, me, KA, pe.z, null, SA);
          }
        } else if (($.isMesh || $.isLine || $.isPoints) && (!$.frustumCulled || $.intersectsFrustum(VA))) {
          const fe = fA.update($), me = $.material;
          if (TA && ($.boundingSphere !== void 0 ? ($.boundingSphere === null && $.computeBoundingSphere(), pe.copy($.boundingSphere.center)) : (fe.boundingSphere === null && fe.computeBoundingSphere(), pe.copy(fe.boundingSphere.center)), pe.applyMatrix4($.matrixWorld).applyMatrix4(ne)), Array.isArray(me)) {
            const xe = fe.groups;
            for (let Qe = 0, Xe = xe.length; Qe < Xe; Qe++) {
              const rt = xe[Qe], je = me[rt.materialIndex];
              je && je.visible && L.push($, fe, je, KA, pe.z, rt, SA);
            }
          } else me.visible && L.push($, fe, me, KA, pe.z, null, SA);
        }
      }
      const ke = $.children;
      for (let fe = 0, me = ke.length; fe < me; fe++) qo(ke[fe], SA, KA, TA);
    }
    function Fg($, SA, KA, TA) {
      const { opaque: JA, transmissive: ke, transparent: fe } = $;
      x.setupLightsView(KA), DA === true && Be.setGlobalState(O.clippingPlanes, KA), TA && k.viewport(hA.copy(TA)), JA.length > 0 && Hn(JA, SA, KA), ke.length > 0 && Hn(ke, SA, KA), fe.length > 0 && Hn(fe, SA, KA), k.buffers.depth.setTest(true), k.buffers.depth.setMask(true), k.buffers.color.setMask(true), k.setPolygonOffset(false);
    }
    function La($, SA, KA, TA) {
      if ((KA.isScene === true ? KA.overrideMaterial : null) !== null) return;
      if (x.state.transmissionRenderTarget[TA.id] === void 0) {
        const je = YA.has("EXT_color_buffer_half_float") || YA.has("EXT_color_buffer_float");
        x.state.transmissionRenderTarget[TA.id] = new Ps(1, 1, { generateMipmaps: true, type: je ? ya : Xa, minFilter: fl, samples: Math.max(4, eA.samples), stencilBuffer: s, resolveDepthBuffer: false, resolveStencilBuffer: false, storeMultisampledDepthBuffer: false, storeMultisampledStencilBuffer: false, colorSpace: Ht.workingColorSpace });
      }
      const ke = x.state.transmissionRenderTarget[TA.id], fe = TA.viewport || hA;
      ke.setSize(fe.z * O.transmissionResolutionScale, fe.w * O.transmissionResolutionScale);
      const me = O.getRenderTarget(), xe = O.getActiveCubeFace(), Qe = O.getActiveMipmapLevel();
      O.setRenderTarget(ke), O.getClearColor(V), EA = O.getClearAlpha(), EA < 1 && O.setClearColor(16777215, 0.5), O.clear(), Me && Oe.render(KA);
      const Xe = O.toneMapping;
      O.toneMapping = dg;
      const rt = TA.viewport;
      if (TA.viewport !== void 0 && (TA.viewport = void 0), x.setupLightsView(TA), DA === true && Be.setGlobalState(O.clippingPlanes, TA), Hn($, KA, TA), G.updateMultisampleRenderTarget(ke), G.updateRenderTargetMipmap(ke), YA.has("WEBGL_multisampled_render_to_texture") === false) {
        let je = false;
        for (let ft = 0, dt = SA.length; ft < dt; ft++) {
          const Vt = SA[ft], { object: Xt, geometry: yi, material: ye, group: Li } = Vt;
          if (ye.side === As && Xt.layers.test(TA.layers)) {
            const Dt = ye.side;
            ye.side = hs, ye.needsUpdate = true, Vo(Xt, KA, TA, yi, ye, Li), ye.side = Dt, ye.needsUpdate = true, je = true;
          }
        }
        je === true && (G.updateMultisampleRenderTarget(ke), G.updateRenderTargetMipmap(ke));
      }
      O.setRenderTarget(me, xe, Qe), O.setClearColor(V, EA), rt !== void 0 && (TA.viewport = rt), O.toneMapping = Xe;
    }
    function Hn($, SA, KA) {
      const TA = SA.isScene === true ? SA.overrideMaterial : null;
      for (let JA = 0, ke = $.length; JA < ke; JA++) {
        const fe = $[JA], { object: me, geometry: xe, group: Qe } = fe;
        let Xe = fe.material;
        Xe.allowOverride === true && TA !== null && (Xe = TA), me.layers.test(KA.layers) && Vo(me, SA, KA, xe, Xe, Qe);
      }
    }
    function Vo($, SA, KA, TA, JA, ke) {
      z !== null && JA.isNodeMaterial && z.setObject($, JA), $.onBeforeRender(O, SA, KA, TA, JA, ke), $.modelViewMatrix.multiplyMatrices(KA.matrixWorldInverse, $.matrixWorld), $.normalMatrix.getNormalMatrix($.modelViewMatrix), JA.onBeforeRender(O, SA, KA, TA, $, ke), JA.transparent === true && JA.side === As && JA.forceSinglePass === false ? (JA.side = hs, JA.needsUpdate = true, O.renderBufferDirect(KA, SA, TA, JA, $, ke), JA.side = Bc, JA.needsUpdate = true, O.renderBufferDirect(KA, SA, TA, JA, $, ke), JA.side = As) : O.renderBufferDirect(KA, SA, TA, JA, $, ke), $.onAfterRender(O, SA, KA, TA, JA, ke);
    }
    function Po($, SA, KA) {
      SA.isScene !== true && (SA = de);
      const TA = F.get($), JA = x.state.lights, ke = x.state.shadowsArray, fe = JA.state.version, me = XA.getParameters($, JA.state, ke, SA, KA, x.state.lightProbeGridArray), xe = XA.getProgramCacheKey(me);
      let Qe = TA.programs;
      TA.environment = $.isMeshStandardMaterial || $.isMeshLambertMaterial || $.isMeshPhongMaterial ? SA.environment : null, TA.fog = SA.fog;
      const Xe = $.isMeshStandardMaterial || $.isMeshLambertMaterial && !$.envMap || $.isMeshPhongMaterial && !$.envMap;
      TA.envMap = Z.get($.envMap || TA.environment, Xe), TA.envMapRotation = TA.environment !== null && $.envMap === null ? SA.environmentRotation : $.envMapRotation, Qe === void 0 && ($.addEventListener("dispose", ut), Qe = /* @__PURE__ */ new Map(), TA.programs = Qe);
      let rt = Qe.get(xe);
      if (rt !== void 0) {
        if (TA.currentProgram === rt && TA.lightsStateVersion === fe) return Ki($, me), rt;
      } else me.uniforms = XA.getUniforms($), z !== null && $.isNodeMaterial && z.build($, KA, me), $.onBeforeCompile(me, O), rt = XA.acquireProgram(me, xe), Qe.set(xe, rt), TA.uniforms = me.uniforms;
      const je = TA.uniforms;
      return (!$.isShaderMaterial && !$.isRawShaderMaterial || $.clipping === true) && (je.clippingPlanes = Be.uniform), Ki($, me), TA.needsLights = Na($), TA.lightsStateVersion = fe, TA.needsLights && (je.ambientLightColor.value = JA.state.ambient, je.lightProbe.value = JA.state.probe, je.sunLights.value = JA.state.sun, je.sunLightShadows.value = JA.state.sunShadow, je.directionalLights.value = JA.state.directional, je.directionalLightShadows.value = JA.state.directionalShadow, je.spotLights.value = JA.state.spot, je.spotLightShadows.value = JA.state.spotShadow, je.rectAreaLights.value = JA.state.rectArea, je.ltc_1.value = JA.state.rectAreaLTC1, je.ltc_2.value = JA.state.rectAreaLTC2, je.pointLights.value = JA.state.point, je.pointLightShadows.value = JA.state.pointShadow, je.hemisphereLights.value = JA.state.hemi, je.sunShadowMatrix.value = JA.state.sunShadowMatrix, je.sunShadowCascade.value = JA.state.sunShadowCascade, je.directionalShadowMatrix.value = JA.state.directionalShadowMatrix, je.spotLightMatrix.value = JA.state.spotLightMatrix, je.spotLightMap.value = JA.state.spotLightMap, je.pointShadowMatrix.value = JA.state.pointShadowMatrix), TA.lightProbeGrid = x.state.lightProbeGridArray.length > 0, TA.currentProgram = rt, TA.uniformsList = null, rt;
    }
    function Nn($) {
      if ($.uniformsList === null) {
        const SA = $.currentProgram.getUniforms();
        $.uniformsList = wD.seqWithValue(SA.seq, $.uniforms);
      }
      return $.uniformsList;
    }
    function Ki($, SA) {
      const KA = F.get($);
      KA.outputColorSpace = SA.outputColorSpace, KA.batching = SA.batching, KA.batchingColor = SA.batchingColor, KA.instancing = SA.instancing, KA.instancingColor = SA.instancingColor, KA.instancingMorph = SA.instancingMorph, KA.skinning = SA.skinning, KA.morphTargets = SA.morphTargets, KA.morphNormals = SA.morphNormals, KA.morphColors = SA.morphColors, KA.morphTargetsCount = SA.morphTargetsCount, KA.numClippingPlanes = SA.numClippingPlanes, KA.numIntersection = SA.numClipIntersection, KA.vertexAlphas = SA.vertexAlphas, KA.vertexTangents = SA.vertexTangents, KA.toneMapping = SA.toneMapping;
    }
    function na($, SA) {
      if ($.length === 0) return null;
      if ($.length === 1) return $[0].texture !== null ? $[0] : null;
      b.setFromMatrixPosition(SA.matrixWorld);
      for (let KA = 0, TA = $.length; KA < TA; KA++) {
        const JA = $[KA];
        if (JA.texture !== null && JA.boundingBox.containsPoint(b)) return JA;
      }
      return null;
    }
    function kr($, SA, KA, TA, JA) {
      SA.isScene !== true && (SA = de), G.resetTextureUnits();
      const ke = SA.fog, fe = TA.isMeshStandardMaterial || TA.isMeshLambertMaterial || TA.isMeshPhongMaterial ? SA.environment : null, me = rA === null ? O.outputColorSpace : rA.isXRRenderTarget === true ? rA.texture.colorSpace : Ht.workingColorSpace, xe = TA.isMeshStandardMaterial || TA.isMeshLambertMaterial && !TA.envMap || TA.isMeshPhongMaterial && !TA.envMap, Qe = Z.get(TA.envMap || fe, xe), Xe = TA.vertexColors === true && !!KA.attributes.color && KA.attributes.color.itemSize === 4, rt = !!KA.attributes.tangent && (!!TA.normalMap || TA.anisotropy > 0), je = !!KA.morphAttributes.position, ft = !!KA.morphAttributes.normal, dt = !!KA.morphAttributes.color;
      let Vt = dg;
      TA.toneMapped && (rA === null || rA.isXRRenderTarget === true) && (Vt = O.toneMapping);
      const Xt = KA.morphAttributes.position || KA.morphAttributes.normal || KA.morphAttributes.color, yi = Xt !== void 0 ? Xt.length : 0, ye = F.get(TA), Li = x.state.lights;
      if (DA === true && (FA === true || $ !== BA)) {
        const He = $ === BA && TA.id === CA;
        Be.setState(TA, $, He);
      }
      let Dt = false;
      TA.version === ye.__version ? (ye.needsLights && ye.lightsStateVersion !== Li.state.version || ye.outputColorSpace !== me || JA.isBatchedMesh && ye.batching === false || !JA.isBatchedMesh && ye.batching === true || JA.isBatchedMesh && ye.batchingColor === true && JA._colorsTexture === null || JA.isBatchedMesh && ye.batchingColor === false && JA._colorsTexture !== null || JA.isInstancedMesh && ye.instancing === false || !JA.isInstancedMesh && ye.instancing === true || JA.isSkinnedMesh && ye.skinning === false || !JA.isSkinnedMesh && ye.skinning === true || JA.isInstancedMesh && ye.instancingColor === true && JA.instanceColor === null || JA.isInstancedMesh && ye.instancingColor === false && JA.instanceColor !== null || JA.isInstancedMesh && ye.instancingMorph === true && JA.morphTexture === null || JA.isInstancedMesh && ye.instancingMorph === false && JA.morphTexture !== null || ye.envMap !== Qe || TA.fog === true && ye.fog !== ke || ye.numClippingPlanes !== void 0 && (ye.numClippingPlanes !== Be.numPlanes || ye.numIntersection !== Be.numIntersection) || ye.vertexAlphas !== Xe || ye.vertexTangents !== rt || ye.morphTargets !== je || ye.morphNormals !== ft || ye.morphColors !== dt || ye.toneMapping !== Vt || ye.morphTargetsCount !== yi || !!ye.lightProbeGrid != x.state.lightProbeGridArray.length > 0) && (Dt = true) : (Dt = true, ye.__version = TA.version);
      let An = ye.currentProgram;
      Dt === true && (An = Po(TA, SA, JA), z && TA.isNodeMaterial && z.onUpdateProgram(TA, An, ye));
      let ln = false, _n = false, ct = false;
      const lA = An.getUniforms(), ce = ye.uniforms;
      if (k.useProgram(An.program) && (ln = true, _n = true, ct = true), TA.id !== CA && (CA = TA.id, _n = true), ye.needsLights) {
        const He = na(x.state.lightProbeGridArray, JA);
        ye.lightProbeGrid !== He && (ye.lightProbeGrid = He, _n = true);
      }
      if (ln || BA !== $) {
        k.buffers.depth.getReversed() && $.reversedDepth !== true && ($._reversedDepth = true, $.updateProjectionMatrix()), lA.setValue(yA, "projectionMatrix", $.projectionMatrix), lA.setValue(yA, "viewMatrix", $.matrixWorldInverse);
        const We = lA.map.cameraPosition;
        We !== void 0 && We.setValue(yA, se.setFromMatrixPosition($.matrixWorld)), eA.logarithmicDepthBuffer && lA.setValue(yA, "logDepthBufFC", 2 / (Math.log($.far + 1) / Math.LN2)), (TA.isMeshPhongMaterial || TA.isMeshToonMaterial || TA.isMeshLambertMaterial || TA.isMeshBasicMaterial || TA.isMeshStandardMaterial || TA.isShaderMaterial) && lA.setValue(yA, "isOrthographic", $.isOrthographicCamera === true), BA !== $ && (BA = $, _n = true, ct = true);
      }
      if (ye.needsLights && (Li.state.sunShadowMap.length > 0 && lA.setValue(yA, "sunShadowMap", Li.state.sunShadowMap, G), Li.state.directionalShadowMap.length > 0 && lA.setValue(yA, "directionalShadowMap", Li.state.directionalShadowMap, G), Li.state.spotShadowMap.length > 0 && lA.setValue(yA, "spotShadowMap", Li.state.spotShadowMap, G), Li.state.pointShadowMap.length > 0 && lA.setValue(yA, "pointShadowMap", Li.state.pointShadowMap, G)), JA.isSkinnedMesh) {
        lA.setOptional(yA, JA, "bindMatrix"), lA.setOptional(yA, JA, "bindMatrixInverse");
        const He = JA.skeleton;
        He && (He.boneTexture === null && He.computeBoneTexture(), lA.setValue(yA, "boneTexture", He.boneTexture, G));
      }
      JA.isBatchedMesh && (lA.setOptional(yA, JA, "batchingTexture"), lA.setValue(yA, "batchingTexture", JA._matricesTexture, G), lA.setOptional(yA, JA, "batchingIdTexture"), lA.setValue(yA, "batchingIdTexture", JA._indirectTexture, G), lA.setOptional(yA, JA, "batchingColorTexture"), JA._colorsTexture !== null && lA.setValue(yA, "batchingColorTexture", JA._colorsTexture, G));
      const be = KA.morphAttributes;
      if ((be.position !== void 0 || be.normal !== void 0 || be.color !== void 0) && LA.update(JA, KA, An), (_n || ye.receiveShadow !== JA.receiveShadow) && (ye.receiveShadow = JA.receiveShadow, lA.setValue(yA, "receiveShadow", JA.receiveShadow)), (TA.isMeshStandardMaterial || TA.isMeshLambertMaterial || TA.isMeshPhongMaterial) && TA.envMap === null && SA.environment !== null && (ce.envMapIntensity.value = SA.environmentIntensity), ce.dfgLUT !== void 0 && (ce.dfgLUT.value = ZPA()), _n) {
        if (lA.setValue(yA, "toneMappingExposure", O.toneMappingExposure), ye.needsLights && vr(ce, ct), ke && TA.fog === true && ie.refreshFogUniforms(ce, ke), ie.refreshMaterialUniforms(ce, TA, dA, aA, x.state.transmissionRenderTarget[$.id]), ye.needsLights && ye.lightProbeGrid) {
          const He = ye.lightProbeGrid;
          ce.probesSH.value = He.texture, ce.probesMin.value.copy(He.boundingBox.min), ce.probesMax.value.copy(He.boundingBox.max), ce.probesResolution.value.copy(He.resolution);
        }
        wD.upload(yA, Nn(ye), ce, G);
      }
      if (TA.isShaderMaterial && TA.uniformsNeedUpdate === true && (wD.upload(yA, Nn(ye), ce, G), TA.uniformsNeedUpdate = false), TA.isSpriteMaterial && lA.setValue(yA, "center", JA.center), lA.setValue(yA, "modelViewMatrix", JA.modelViewMatrix), lA.setValue(yA, "normalMatrix", JA.normalMatrix), lA.setValue(yA, "modelMatrix", JA.matrixWorld), TA.uniformsGroups !== void 0) {
        const He = TA.uniformsGroups;
        for (let We = 0, ti = He.length; We < ti; We++) {
          const ns = He[We];
          ge.update(ns, An), ge.bind(ns, An);
        }
      }
      return An;
    }
    function vr($, SA) {
      $.ambientLightColor.needsUpdate = SA, $.lightProbe.needsUpdate = SA, $.sunLights.needsUpdate = SA, $.sunLightShadows.needsUpdate = SA, $.directionalLights.needsUpdate = SA, $.directionalLightShadows.needsUpdate = SA, $.pointLights.needsUpdate = SA, $.pointLightShadows.needsUpdate = SA, $.spotLights.needsUpdate = SA, $.spotLightShadows.needsUpdate = SA, $.rectAreaLights.needsUpdate = SA, $.hemisphereLights.needsUpdate = SA;
    }
    function Na($) {
      return $.isMeshLambertMaterial || $.isMeshToonMaterial || $.isMeshPhongMaterial || $.isMeshStandardMaterial || $.isShadowMaterial || $.isShaderMaterial && $.lights === true;
    }
    this.getActiveCubeFace = function() {
      return _;
    }, this.getActiveMipmapLevel = function() {
      return nA;
    }, this.getRenderTarget = function() {
      return rA;
    }, this.setRenderTargetTextures = function($, SA, KA) {
      const TA = F.get($);
      TA.__autoAllocateDepthBuffer = $.resolveDepthBuffer === false, TA.__autoAllocateDepthBuffer === false && (TA.__useRenderToTexture = false), F.get($.texture).__webglTexture = SA, F.get($.depthTexture).__webglTexture = TA.__autoAllocateDepthBuffer ? void 0 : KA, TA.__hasExternalTextures = true;
    }, this.setRenderTargetFramebuffer = function($, SA) {
      const KA = F.get($);
      KA.__webglFramebuffer = SA, KA.__useDefaultFramebuffer = SA === void 0;
    }, this.setRenderTarget = function($, SA = 0, KA = 0) {
      rA = $, _ = SA, nA = KA;
      let TA = null, JA = false, ke = false;
      if ($) {
        const me = F.get($);
        if (me.__useDefaultFramebuffer !== void 0) {
          k.bindFramebuffer(yA.FRAMEBUFFER, me.__webglFramebuffer), hA.copy($.viewport), mA.copy($.scissor), IA = $.scissorTest, k.viewport(hA), k.scissor(mA), k.setScissorTest(IA), CA = -1;
          return;
        } else if (me.__webglFramebuffer === void 0) G.setupRenderTarget($);
        else if (me.__hasExternalTextures) G.rebindTextures($, F.get($.texture).__webglTexture, F.get($.depthTexture).__webglTexture);
        else if ($.depthBuffer) {
          const Xe = $.depthTexture;
          if (me.__boundDepthTexture !== Xe) {
            if (Xe !== null && F.has(Xe) && ($.width !== Xe.image.width || $.height !== Xe.image.height)) throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");
            G.setupDepthRenderbuffer($);
          }
        }
        const xe = $.texture;
        (xe.isData3DTexture || xe.isDataArrayTexture || xe.isCompressedArrayTexture) && (ke = true);
        const Qe = F.get($).__webglFramebuffer;
        $.isWebGLCubeRenderTarget ? (Array.isArray(Qe[SA]) ? TA = Qe[SA][KA] : TA = Qe[SA], JA = true) : $.samples > 0 && G.useMultisampledRTT($) === false ? TA = F.get($).__webglMultisampledFramebuffer : Array.isArray(Qe) ? TA = Qe[KA] : TA = Qe, hA.copy($.viewport), mA.copy($.scissor), IA = $.scissorTest;
      } else hA.copy(vA).multiplyScalar(dA).floor(), mA.copy(Ae).multiplyScalar(dA).floor(), IA = Fe;
      if (KA !== 0 && (TA = q), k.bindFramebuffer(yA.FRAMEBUFFER, TA) && k.drawBuffers($, TA), k.viewport(hA), k.scissor(mA), k.setScissorTest(IA), JA) {
        const me = F.get($.texture);
        yA.framebufferTexture2D(yA.FRAMEBUFFER, yA.COLOR_ATTACHMENT0, yA.TEXTURE_CUBE_MAP_POSITIVE_X + SA, me.__webglTexture, KA);
      } else if (ke) {
        const me = SA;
        for (let xe = 0; xe < $.textures.length; xe++) {
          const Qe = F.get($.textures[xe]);
          yA.framebufferTextureLayer(yA.FRAMEBUFFER, yA.COLOR_ATTACHMENT0 + xe, Qe.__webglTexture, KA, me);
        }
      } else if ($ !== null && KA !== 0) {
        const me = F.get($.texture);
        yA.framebufferTexture2D(yA.FRAMEBUFFER, yA.COLOR_ATTACHMENT0, yA.TEXTURE_2D, me.__webglTexture, KA);
      }
      CA = -1;
    };
    function kn($) {
      const SA = F.get($);
      return (SA.__readFormat !== $.format || SA.__readType !== $.type) && (SA.__readFormat = $.format, SA.__readType = $.type, SA.__formatReadable = eA.textureFormatReadable($.format), SA.__typeReadable = eA.textureTypeReadable($.type)), SA;
    }
    this.readRenderTargetPixels = function($, SA, KA, TA, JA, ke, fe, me = 0) {
      if (!($ && $.isWebGLRenderTarget)) {
        lt("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");
        return;
      }
      let xe = F.get($).__webglFramebuffer;
      if ($.isWebGLCubeRenderTarget && fe !== void 0 && (xe = xe[fe]), xe) {
        k.bindFramebuffer(yA.FRAMEBUFFER, xe);
        try {
          const Qe = $.textures[me], Xe = Qe.format, rt = Qe.type;
          $.textures.length > 1 && yA.readBuffer(yA.COLOR_ATTACHMENT0 + me);
          const je = kn(Qe);
          if (je.__formatReadable === false) {
            lt("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");
            return;
          }
          if (je.__typeReadable === false) {
            lt("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");
            return;
          }
          SA >= 0 && SA <= $.width - TA && KA >= 0 && KA <= $.height - JA && yA.readPixels(SA, KA, TA, JA, we.convert(Xe), we.convert(rt), ke);
        } finally {
          const Qe = rA !== null ? F.get(rA).__webglFramebuffer : null;
          k.bindFramebuffer(yA.FRAMEBUFFER, Qe);
        }
      }
    }, this.readRenderTargetPixelsAsync = async function($, SA, KA, TA, JA, ke, fe, me = 0) {
      if (!($ && $.isWebGLRenderTarget)) throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");
      let xe = F.get($).__webglFramebuffer;
      if ($.isWebGLCubeRenderTarget && fe !== void 0 && (xe = xe[fe]), xe) if (SA >= 0 && SA <= $.width - TA && KA >= 0 && KA <= $.height - JA) {
        k.bindFramebuffer(yA.FRAMEBUFFER, xe);
        const Qe = $.textures[me], Xe = Qe.format, rt = Qe.type;
        $.textures.length > 1 && yA.readBuffer(yA.COLOR_ATTACHMENT0 + me);
        const je = kn(Qe);
        if (je.__formatReadable === false) throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");
        if (je.__typeReadable === false) throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");
        const ft = yA.createBuffer();
        yA.bindBuffer(yA.PIXEL_PACK_BUFFER, ft), yA.bufferData(yA.PIXEL_PACK_BUFFER, ke.byteLength, yA.STREAM_READ), yA.readPixels(SA, KA, TA, JA, we.convert(Xe), we.convert(rt), 0), yA.bindBuffer(yA.PIXEL_PACK_BUFFER, null);
        const dt = rA !== null ? F.get(rA).__webglFramebuffer : null;
        k.bindFramebuffer(yA.FRAMEBUFFER, dt);
        const Vt = yA.fenceSync(yA.SYNC_GPU_COMMANDS_COMPLETE, 0);
        return yA.flush(), await T4A(yA, Vt, 4), yA.bindBuffer(yA.PIXEL_PACK_BUFFER, ft), yA.getBufferSubData(yA.PIXEL_PACK_BUFFER, 0, ke), yA.bindBuffer(yA.PIXEL_PACK_BUFFER, null), yA.deleteBuffer(ft), yA.deleteSync(Vt), ke;
      } else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.");
    }, this.copyFramebufferToTexture = function($, SA = null, KA = 0) {
      const TA = Math.pow(2, -KA), JA = Math.floor($.image.width * TA), ke = Math.floor($.image.height * TA), fe = SA !== null ? SA.x : 0, me = SA !== null ? SA.y : 0;
      G.setTexture2D($, 0), yA.copyTexSubImage2D(yA.TEXTURE_2D, KA, 0, 0, fe, me, JA, ke), k.unbindTexture();
    }, this.copyTextureToTexture = function($, SA, KA = null, TA = null, JA = 0, ke = 0) {
      let fe, me, xe, Qe, Xe, rt, je, ft, dt;
      const Vt = $.isCompressedTexture ? $.mipmaps[ke] : $.image;
      if (KA !== null) fe = KA.max.x - KA.min.x, me = KA.max.y - KA.min.y, xe = KA.isBox3 ? KA.max.z - KA.min.z : 1, Qe = KA.min.x, Xe = KA.min.y, rt = KA.isBox3 ? KA.min.z : 0;
      else {
        const ce = Math.pow(2, -JA);
        fe = Math.floor(Vt.width * ce), me = Math.floor(Vt.height * ce), $.isDataArrayTexture ? xe = Vt.depth : $.isData3DTexture ? xe = Math.floor(Vt.depth * ce) : xe = 1, Qe = 0, Xe = 0, rt = 0;
      }
      TA !== null ? (je = TA.x, ft = TA.y, dt = TA.z) : (je = 0, ft = 0, dt = 0);
      const Xt = we.convert(SA.format), yi = we.convert(SA.type);
      let ye;
      SA.isData3DTexture ? (G.setTexture3D(SA, 0), ye = yA.TEXTURE_3D) : SA.isDataArrayTexture || SA.isCompressedArrayTexture ? (G.setTexture2DArray(SA, 0), ye = yA.TEXTURE_2D_ARRAY) : (G.setTexture2D(SA, 0), ye = yA.TEXTURE_2D), k.activeTexture(yA.TEXTURE0), k.pixelStorei(yA.UNPACK_FLIP_Y_WEBGL, SA.flipY), k.pixelStorei(yA.UNPACK_PREMULTIPLY_ALPHA_WEBGL, SA.premultiplyAlpha), k.pixelStorei(yA.UNPACK_ALIGNMENT, SA.unpackAlignment);
      const Li = k.getParameter(yA.UNPACK_ROW_LENGTH), Dt = k.getParameter(yA.UNPACK_IMAGE_HEIGHT), An = k.getParameter(yA.UNPACK_SKIP_PIXELS), ln = k.getParameter(yA.UNPACK_SKIP_ROWS), _n = k.getParameter(yA.UNPACK_SKIP_IMAGES);
      k.pixelStorei(yA.UNPACK_ROW_LENGTH, Vt.width), k.pixelStorei(yA.UNPACK_IMAGE_HEIGHT, Vt.height), k.pixelStorei(yA.UNPACK_SKIP_PIXELS, Qe), k.pixelStorei(yA.UNPACK_SKIP_ROWS, Xe), k.pixelStorei(yA.UNPACK_SKIP_IMAGES, rt);
      const ct = $.isDataArrayTexture || $.isData3DTexture, lA = SA.isDataArrayTexture || SA.isData3DTexture;
      if ($.isDepthTexture) {
        const ce = F.get($), be = F.get(SA), He = F.get(ce.__renderTarget), We = F.get(be.__renderTarget);
        k.bindFramebuffer(yA.READ_FRAMEBUFFER, He.__webglFramebuffer), k.bindFramebuffer(yA.DRAW_FRAMEBUFFER, We.__webglFramebuffer);
        for (let ti = 0; ti < xe; ti++) ct && (yA.framebufferTextureLayer(yA.READ_FRAMEBUFFER, yA.COLOR_ATTACHMENT0, F.get($).__webglTexture, JA, rt + ti), yA.framebufferTextureLayer(yA.DRAW_FRAMEBUFFER, yA.COLOR_ATTACHMENT0, F.get(SA).__webglTexture, ke, dt + ti)), yA.blitFramebuffer(Qe, Xe, fe, me, je, ft, fe, me, yA.DEPTH_BUFFER_BIT, yA.NEAREST);
        k.bindFramebuffer(yA.READ_FRAMEBUFFER, null), k.bindFramebuffer(yA.DRAW_FRAMEBUFFER, null);
      } else if (JA !== 0 || $.isRenderTargetTexture || F.has($)) {
        const ce = F.get($), be = F.get(SA);
        k.bindFramebuffer(yA.READ_FRAMEBUFFER, H), k.bindFramebuffer(yA.DRAW_FRAMEBUFFER, W);
        for (let He = 0; He < xe; He++) ct ? yA.framebufferTextureLayer(yA.READ_FRAMEBUFFER, yA.COLOR_ATTACHMENT0, ce.__webglTexture, JA, rt + He) : yA.framebufferTexture2D(yA.READ_FRAMEBUFFER, yA.COLOR_ATTACHMENT0, yA.TEXTURE_2D, ce.__webglTexture, JA), lA ? yA.framebufferTextureLayer(yA.DRAW_FRAMEBUFFER, yA.COLOR_ATTACHMENT0, be.__webglTexture, ke, dt + He) : yA.framebufferTexture2D(yA.DRAW_FRAMEBUFFER, yA.COLOR_ATTACHMENT0, yA.TEXTURE_2D, be.__webglTexture, ke), JA !== 0 ? yA.blitFramebuffer(Qe, Xe, fe, me, je, ft, fe, me, yA.COLOR_BUFFER_BIT, yA.NEAREST) : lA ? yA.copyTexSubImage3D(ye, ke, je, ft, dt + He, Qe, Xe, fe, me) : yA.copyTexSubImage2D(ye, ke, je, ft, Qe, Xe, fe, me);
        k.bindFramebuffer(yA.READ_FRAMEBUFFER, null), k.bindFramebuffer(yA.DRAW_FRAMEBUFFER, null);
      } else lA ? $.isDataTexture || $.isData3DTexture ? yA.texSubImage3D(ye, ke, je, ft, dt, fe, me, xe, Xt, yi, Vt.data) : SA.isCompressedArrayTexture ? yA.compressedTexSubImage3D(ye, ke, je, ft, dt, fe, me, xe, Xt, Vt.data) : yA.texSubImage3D(ye, ke, je, ft, dt, fe, me, xe, Xt, yi, Vt) : $.isDataTexture ? yA.texSubImage2D(yA.TEXTURE_2D, ke, je, ft, fe, me, Xt, yi, Vt.data) : $.isCompressedTexture ? yA.compressedTexSubImage2D(yA.TEXTURE_2D, ke, je, ft, Vt.width, Vt.height, Xt, Vt.data) : yA.texSubImage2D(yA.TEXTURE_2D, ke, je, ft, fe, me, Xt, yi, Vt);
      k.pixelStorei(yA.UNPACK_ROW_LENGTH, Li), k.pixelStorei(yA.UNPACK_IMAGE_HEIGHT, Dt), k.pixelStorei(yA.UNPACK_SKIP_PIXELS, An), k.pixelStorei(yA.UNPACK_SKIP_ROWS, ln), k.pixelStorei(yA.UNPACK_SKIP_IMAGES, _n), ke === 0 && SA.generateMipmaps && yA.generateMipmap(ye), k.unbindTexture();
    }, this.initRenderTarget = function($) {
      F.get($).__webglFramebuffer === void 0 && G.setupRenderTarget($);
    }, this.initTexture = function($) {
      $.isCubeTexture ? G.setTextureCube($, 0) : $.isData3DTexture ? G.setTexture3D($, 0) : $.isDataArrayTexture || $.isCompressedArrayTexture ? G.setTexture2DArray($, 0) : G.setTexture2D($, 0), k.unbindTexture();
    }, this.resetState = function() {
      _ = 0, nA = 0, rA = null, k.reset(), Ne.reset();
    }, typeof __THREE_DEVTOOLS__ < "u" && __THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe", { detail: this }));
  }
  get coordinateSystem() {
    return ug;
  }
  get outputColorSpace() {
    return this._outputColorSpace;
  }
  set outputColorSpace(A) {
    this._outputColorSpace = A;
    const t = this.getContext();
    t.drawingBufferColorSpace = Ht._getDrawingBufferColorSpace(A), t.unpackColorSpace = Ht._getUnpackColorSpace();
  }
}
function sz(e, A) {
  if (A === M4A) return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."), e;
  if (A === gU || A === orA) {
    let t = e.getIndex();
    if (t === null) {
      const s = [], a = e.getAttribute("position");
      if (a !== void 0) {
        for (let r = 0; r < a.count; r++) s.push(r);
        e.setIndex(s), t = e.getIndex();
      } else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."), e;
    }
    const i = t.count - 2, n = [];
    if (A === gU) for (let s = 1; s <= i; s++) n.push(t.getX(0)), n.push(t.getX(s)), n.push(t.getX(s + 1));
    else for (let s = 0; s < i; s++) s % 2 === 0 ? (n.push(t.getX(s)), n.push(t.getX(s + 1)), n.push(t.getX(s + 2))) : (n.push(t.getX(s + 2)), n.push(t.getX(s + 1)), n.push(t.getX(s)));
    return n.length / 3 !== i && console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles."), e.setIndex(n), e.clearGroups(), e;
  } else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:", A), e;
}
function qPA(e) {
  const A = /* @__PURE__ */ new Map(), t = /* @__PURE__ */ new Map(), i = e.clone();
  return qrA(e, i, function(n, s) {
    A.set(s, n), t.set(n, s);
  }), i.traverse(function(n) {
    if (!n.isSkinnedMesh) return;
    const s = n, a = A.get(n), r = a.skeleton.bones;
    s.skeleton = a.skeleton.clone(), s.bindMatrix.copy(a.bindMatrix), s.skeleton.bones = r.map(function(g) {
      return t.get(g);
    }), s.bind(s.skeleton, s.bindMatrix);
  }), i;
}
function qrA(e, A, t) {
  t(e, A);
  for (let i = 0; i < e.children.length; i++) qrA(e.children[i], A.children[i], t);
}
class VPA extends JQ {
  constructor(A) {
    super(A), this.dracoLoader = null, this.ktx2Loader = null, this.meshoptDecoder = null, this.pluginCallbacks = [], this.register(function(t) {
      return new AzA(t);
    }), this.register(function(t) {
      return new ezA(t);
    }), this.register(function(t) {
      return new lzA(t);
    }), this.register(function(t) {
      return new IzA(t);
    }), this.register(function(t) {
      return new czA(t);
    }), this.register(function(t) {
      return new izA(t);
    }), this.register(function(t) {
      return new nzA(t);
    }), this.register(function(t) {
      return new szA(t);
    }), this.register(function(t) {
      return new azA(t);
    }), this.register(function(t) {
      return new $PA(t);
    }), this.register(function(t) {
      return new ozA(t);
    }), this.register(function(t) {
      return new tzA(t);
    }), this.register(function(t) {
      return new gzA(t);
    }), this.register(function(t) {
      return new rzA(t);
    }), this.register(function(t) {
      return new zPA(t);
    }), this.register(function(t) {
      return new az(t, _t.EXT_MESHOPT_COMPRESSION);
    }), this.register(function(t) {
      return new az(t, _t.KHR_MESHOPT_COMPRESSION);
    }), this.register(function(t) {
      return new CzA(t);
    });
  }
  load(A, t, i, n) {
    const s = this;
    let a;
    if (this.resourcePath !== "") a = this.resourcePath;
    else if (this.path !== "") {
      const I = Sf.extractUrlBase(A);
      a = Sf.resolveURL(I, this.path);
    } else a = Sf.extractUrlBase(A);
    this.manager.itemStart(A);
    const r = function(I) {
      n ? n(I) : console.error(I), s.manager.itemError(A), s.manager.itemEnd(A);
    }, g = new xrA(this.manager);
    g.setPath(this.path), g.setResponseType("arraybuffer"), g.setRequestHeader(this.requestHeader), g.setWithCredentials(this.withCredentials), g.load(A, function(I) {
      try {
        s.parse(I, a, function(C) {
          t(C), s.manager.itemEnd(A);
        }, r);
      } catch (C) {
        r(C);
      }
    }, i, r);
  }
  setDRACOLoader(A) {
    return this.dracoLoader = A, this;
  }
  setKTX2Loader(A) {
    return this.ktx2Loader = A, this;
  }
  setMeshoptDecoder(A) {
    return this.meshoptDecoder = A, this;
  }
  register(A) {
    return this.pluginCallbacks.indexOf(A) === -1 && this.pluginCallbacks.push(A), this;
  }
  unregister(A) {
    return this.pluginCallbacks.indexOf(A) !== -1 && this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(A), 1), this;
  }
  parse(A, t, i, n) {
    let s;
    const a = {}, r = {}, g = new TextDecoder();
    if (typeof A == "string") s = JSON.parse(A);
    else if (A instanceof ArrayBuffer) if (g.decode(new Uint8Array(A, 0, 4)) === VrA) {
      try {
        a[_t.KHR_BINARY_GLTF] = new uzA(A);
      } catch (B) {
        n && n(B);
        return;
      }
      s = JSON.parse(a[_t.KHR_BINARY_GLTF].content);
    } else s = JSON.parse(g.decode(A));
    else s = A;
    if (s.asset === void 0 || s.asset.version[0] < 2) {
      n && n(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));
      return;
    }
    const I = new SzA(s, { path: t || this.resourcePath || "", crossOrigin: this.crossOrigin, requestHeader: this.requestHeader, manager: this.manager, ktx2Loader: this.ktx2Loader, meshoptDecoder: this.meshoptDecoder });
    I.fileLoader.setRequestHeader(this.requestHeader);
    for (let C = 0; C < this.pluginCallbacks.length; C++) {
      const B = this.pluginCallbacks[C](I);
      B.name || console.error("THREE.GLTFLoader: Invalid plugin found: missing name"), r[B.name] = B, a[B.name] = true;
    }
    if (s.extensionsUsed) for (let C = 0; C < s.extensionsUsed.length; ++C) {
      const B = s.extensionsUsed[C], c = s.extensionsRequired || [];
      switch (B) {
        case _t.KHR_MATERIALS_UNLIT:
          a[B] = new XPA();
          break;
        case _t.KHR_DRACO_MESH_COMPRESSION:
          a[B] = new BzA(s, this.dracoLoader);
          break;
        case _t.KHR_TEXTURE_TRANSFORM:
          a[B] = new EzA();
          break;
        case _t.KHR_MESH_QUANTIZATION:
          a[B] = new QzA();
          break;
        default:
          c.indexOf(B) >= 0 && r[B] === void 0 && console.warn('THREE.GLTFLoader: Unknown extension "' + B + '".');
      }
    }
    I.setExtensions(a), I.setPlugins(r), I.parse(i, n);
  }
  parseAsync(A, t) {
    const i = this;
    return new Promise(function(n, s) {
      i.parse(A, t, n, s);
    });
  }
}
function PPA() {
  let e = {};
  return { get: function(A) {
    return e[A];
  }, add: function(A, t) {
    e[A] = t;
  }, remove: function(A) {
    delete e[A];
  }, removeAll: function() {
    e = {};
  } };
}
function Qn(e, A, t) {
  const i = e.json.materials[A];
  return i.extensions && i.extensions[t] ? i.extensions[t] : null;
}
const _t = { KHR_BINARY_GLTF: "KHR_binary_glTF", KHR_DRACO_MESH_COMPRESSION: "KHR_draco_mesh_compression", KHR_LIGHTS_PUNCTUAL: "KHR_lights_punctual", KHR_MATERIALS_CLEARCOAT: "KHR_materials_clearcoat", KHR_MATERIALS_DISPERSION: "KHR_materials_dispersion", KHR_MATERIALS_IOR: "KHR_materials_ior", KHR_MATERIALS_SHEEN: "KHR_materials_sheen", KHR_MATERIALS_SPECULAR: "KHR_materials_specular", KHR_MATERIALS_TRANSMISSION: "KHR_materials_transmission", KHR_MATERIALS_IRIDESCENCE: "KHR_materials_iridescence", KHR_MATERIALS_ANISOTROPY: "KHR_materials_anisotropy", KHR_MATERIALS_UNLIT: "KHR_materials_unlit", KHR_MATERIALS_VOLUME: "KHR_materials_volume", KHR_TEXTURE_BASISU: "KHR_texture_basisu", KHR_TEXTURE_TRANSFORM: "KHR_texture_transform", KHR_MESH_QUANTIZATION: "KHR_mesh_quantization", KHR_MATERIALS_EMISSIVE_STRENGTH: "KHR_materials_emissive_strength", EXT_MATERIALS_BUMP: "EXT_materials_bump", EXT_TEXTURE_WEBP: "EXT_texture_webp", EXT_TEXTURE_AVIF: "EXT_texture_avif", EXT_MESHOPT_COMPRESSION: "EXT_meshopt_compression", KHR_MESHOPT_COMPRESSION: "KHR_meshopt_compression", EXT_MESH_GPU_INSTANCING: "EXT_mesh_gpu_instancing" };
class zPA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_LIGHTS_PUNCTUAL, this.cache = { refs: {}, uses: {} };
  }
  _markDefs() {
    const A = this.parser, t = this.parser.json.nodes || [];
    for (let i = 0, n = t.length; i < n; i++) {
      const s = t[i];
      s.extensions && s.extensions[this.name] && s.extensions[this.name].light !== void 0 && A._addNodeRef(this.cache, s.extensions[this.name].light);
    }
  }
  _loadLight(A) {
    const t = this.parser, i = "light:" + A;
    let n = t.cache.get(i);
    if (n) return n;
    const s = t.json, g = ((s.extensions && s.extensions[this.name] || {}).lights || [])[A];
    let I;
    const C = new tt(16777215);
    g.color !== void 0 && C.setRGB(g.color[0], g.color[1], g.color[2], lo);
    const B = g.range !== void 0 ? g.range : 0;
    switch (g.type) {
      case "directional":
        I = new Nm(C), I.target.position.set(0, 0, -1), I.add(I.target);
        break;
      case "point":
        I = new oo(C), I.distance = B;
        break;
      case "spot":
        I = new R3A(C), I.distance = B, g.spot = g.spot || {}, g.spot.innerConeAngle = g.spot.innerConeAngle !== void 0 ? g.spot.innerConeAngle : 0, g.spot.outerConeAngle = g.spot.outerConeAngle !== void 0 ? g.spot.outerConeAngle : Math.PI / 4, I.angle = g.spot.outerConeAngle, I.penumbra = 1 - g.spot.innerConeAngle / g.spot.outerConeAngle, I.target.position.set(0, 0, -1), I.add(I.target);
        break;
      default:
        throw new Error("THREE.GLTFLoader: Unexpected light type: " + g.type);
    }
    return I.position.set(0, 0, 0), sg(I, g), g.intensity !== void 0 && (I.intensity = g.intensity), I.name = t.createUniqueName(g.name || "light_" + A), n = Promise.resolve(I), t.cache.add(i, n), n;
  }
  getDependency(A, t) {
    if (A === "light") return this._loadLight(t);
  }
  createNodeAttachment(A) {
    const t = this, i = this.parser, s = i.json.nodes[A], r = (s.extensions && s.extensions[this.name] || {}).light;
    return r === void 0 ? null : this._loadLight(r).then(function(g) {
      return i._getNodeRef(t.cache, r, g);
    });
  }
}
class XPA {
  constructor() {
    this.name = _t.KHR_MATERIALS_UNLIT;
  }
  getMaterialType() {
    return an;
  }
  extendParams(A, t, i) {
    const n = [];
    A.color = new tt(1, 1, 1), A.opacity = 1;
    const s = t.pbrMetallicRoughness;
    if (s) {
      if (Array.isArray(s.baseColorFactor)) {
        const a = s.baseColorFactor;
        A.color.setRGB(a[0], a[1], a[2], lo), A.opacity = a[3];
      }
      s.baseColorTexture !== void 0 && n.push(i.assignTexture(A, "map", s.baseColorTexture, Oi));
    }
    return Promise.all(n);
  }
}
class $PA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_EMISSIVE_STRENGTH;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    return i === null || i.emissiveStrength !== void 0 && (t.emissiveIntensity = i.emissiveStrength), Promise.resolve();
  }
}
class AzA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_CLEARCOAT;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    if (i.clearcoatFactor !== void 0 && (t.clearcoat = i.clearcoatFactor), i.clearcoatTexture !== void 0 && n.push(this.parser.assignTexture(t, "clearcoatMap", i.clearcoatTexture)), i.clearcoatRoughnessFactor !== void 0 && (t.clearcoatRoughness = i.clearcoatRoughnessFactor), i.clearcoatRoughnessTexture !== void 0 && n.push(this.parser.assignTexture(t, "clearcoatRoughnessMap", i.clearcoatRoughnessTexture)), i.clearcoatNormalTexture !== void 0 && (n.push(this.parser.assignTexture(t, "clearcoatNormalMap", i.clearcoatNormalTexture)), i.clearcoatNormalTexture.scale !== void 0)) {
      const s = i.clearcoatNormalTexture.scale;
      t.clearcoatNormalScale = new oe(s, s);
    }
    return Promise.all(n);
  }
}
class ezA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_DISPERSION;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    return i === null || (t.dispersion = i.dispersion !== void 0 ? i.dispersion : 0), Promise.resolve();
  }
}
class tzA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_IRIDESCENCE;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    return i.iridescenceFactor !== void 0 && (t.iridescence = i.iridescenceFactor), i.iridescenceTexture !== void 0 && n.push(this.parser.assignTexture(t, "iridescenceMap", i.iridescenceTexture)), i.iridescenceIor !== void 0 && (t.iridescenceIOR = i.iridescenceIor), t.iridescenceThicknessRange === void 0 && (t.iridescenceThicknessRange = [100, 400]), i.iridescenceThicknessMinimum !== void 0 && (t.iridescenceThicknessRange[0] = i.iridescenceThicknessMinimum), i.iridescenceThicknessMaximum !== void 0 && (t.iridescenceThicknessRange[1] = i.iridescenceThicknessMaximum), i.iridescenceThicknessTexture !== void 0 && n.push(this.parser.assignTexture(t, "iridescenceThicknessMap", i.iridescenceThicknessTexture)), Promise.all(n);
  }
}
class izA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_SHEEN;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    if (t.sheenColor = new tt(0, 0, 0), t.sheenRoughness = 0, t.sheen = 1, i.sheenColorFactor !== void 0) {
      const s = i.sheenColorFactor;
      t.sheenColor.setRGB(s[0], s[1], s[2], lo);
    }
    return i.sheenRoughnessFactor !== void 0 && (t.sheenRoughness = i.sheenRoughnessFactor), i.sheenColorTexture !== void 0 && n.push(this.parser.assignTexture(t, "sheenColorMap", i.sheenColorTexture, Oi)), i.sheenRoughnessTexture !== void 0 && n.push(this.parser.assignTexture(t, "sheenRoughnessMap", i.sheenRoughnessTexture)), Promise.all(n);
  }
}
class nzA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_TRANSMISSION;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    return i.transmissionFactor !== void 0 && (t.transmission = i.transmissionFactor), i.transmissionTexture !== void 0 && n.push(this.parser.assignTexture(t, "transmissionMap", i.transmissionTexture)), Promise.all(n);
  }
}
class szA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_VOLUME;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    t.thickness = i.thicknessFactor !== void 0 ? i.thicknessFactor : 0, i.thicknessTexture !== void 0 && n.push(this.parser.assignTexture(t, "thicknessMap", i.thicknessTexture)), t.attenuationDistance = i.attenuationDistance || 1 / 0;
    const s = i.attenuationColor || [1, 1, 1];
    return t.attenuationColor = new tt().setRGB(s[0], s[1], s[2], lo), Promise.all(n);
  }
}
class azA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_IOR;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    return i === null || (t.ior = i.ior !== void 0 ? i.ior : 1.5, t.ior === 0 && (t.ior = 1e3)), Promise.resolve();
  }
}
class ozA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_SPECULAR;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    t.specularIntensity = i.specularFactor !== void 0 ? i.specularFactor : 1, i.specularTexture !== void 0 && n.push(this.parser.assignTexture(t, "specularIntensityMap", i.specularTexture));
    const s = i.specularColorFactor || [1, 1, 1];
    return t.specularColor = new tt().setRGB(s[0], s[1], s[2], lo), i.specularColorTexture !== void 0 && n.push(this.parser.assignTexture(t, "specularColorMap", i.specularColorTexture, Oi)), Promise.all(n);
  }
}
class rzA {
  constructor(A) {
    this.parser = A, this.name = _t.EXT_MATERIALS_BUMP;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    return t.bumpScale = i.bumpFactor !== void 0 ? i.bumpFactor : 1, i.bumpTexture !== void 0 && n.push(this.parser.assignTexture(t, "bumpMap", i.bumpTexture)), Promise.all(n);
  }
}
class gzA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_MATERIALS_ANISOTROPY;
  }
  getMaterialType(A) {
    return Qn(this.parser, A, this.name) !== null ? Lr : null;
  }
  extendMaterialParams(A, t) {
    const i = Qn(this.parser, A, this.name);
    if (i === null) return Promise.resolve();
    const n = [];
    return i.anisotropyStrength !== void 0 && (t.anisotropy = i.anisotropyStrength), i.anisotropyRotation !== void 0 && (t.anisotropyRotation = i.anisotropyRotation), i.anisotropyTexture !== void 0 && n.push(this.parser.assignTexture(t, "anisotropyMap", i.anisotropyTexture)), Promise.all(n);
  }
}
class lzA {
  constructor(A) {
    this.parser = A, this.name = _t.KHR_TEXTURE_BASISU;
  }
  loadTexture(A) {
    const t = this.parser, i = t.json, n = i.textures[A];
    if (!n.extensions || !n.extensions[this.name]) return null;
    const s = n.extensions[this.name], a = t.options.ktx2Loader;
    if (!a) {
      if (i.extensionsRequired && i.extensionsRequired.indexOf(this.name) >= 0) throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");
      return null;
    }
    return t.loadTextureImage(A, s.source, a);
  }
}
class IzA {
  constructor(A) {
    this.parser = A, this.name = _t.EXT_TEXTURE_WEBP;
  }
  loadTexture(A) {
    const t = this.name, i = this.parser, n = i.json, s = n.textures[A];
    if (!s.extensions || !s.extensions[t]) return null;
    const a = s.extensions[t], r = n.images[a.source];
    let g = i.textureLoader;
    if (r.uri) {
      const I = i.options.manager.getHandler(r.uri);
      I !== null && (g = I);
    }
    return i.loadTextureImage(A, a.source, g);
  }
}
class czA {
  constructor(A) {
    this.parser = A, this.name = _t.EXT_TEXTURE_AVIF;
  }
  loadTexture(A) {
    const t = this.name, i = this.parser, n = i.json, s = n.textures[A];
    if (!s.extensions || !s.extensions[t]) return null;
    const a = s.extensions[t], r = n.images[a.source];
    let g = i.textureLoader;
    if (r.uri) {
      const I = i.options.manager.getHandler(r.uri);
      I !== null && (g = I);
    }
    return i.loadTextureImage(A, a.source, g);
  }
}
class az {
  constructor(A, t) {
    this.name = t, this.parser = A;
  }
  loadBufferView(A) {
    const t = this.parser.json, i = t.bufferViews[A];
    if (i.extensions && i.extensions[this.name]) {
      const n = i.extensions[this.name], s = this.parser.getDependency("buffer", n.buffer), a = this.parser.options.meshoptDecoder;
      if (!a || !a.supported) {
        if (t.extensionsRequired && t.extensionsRequired.indexOf(this.name) >= 0) throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");
        return null;
      }
      return s.then(function(r) {
        const g = n.byteOffset || 0, I = n.byteLength || 0, C = n.count, B = n.byteStride, c = new Uint8Array(r, g, I);
        return a.decodeGltfBufferAsync ? a.decodeGltfBufferAsync(C, B, c, n.mode, n.filter).then(function(E) {
          return E.buffer;
        }) : a.ready.then(function() {
          const E = new ArrayBuffer(C * B);
          return a.decodeGltfBuffer(new Uint8Array(E), C, B, c, n.mode, n.filter), E;
        });
      });
    } else return null;
  }
}
class CzA {
  constructor(A) {
    this.name = _t.EXT_MESH_GPU_INSTANCING, this.parser = A;
  }
  createNodeMesh(A) {
    const t = this.parser.json, i = t.nodes[A];
    if (!i.extensions || !i.extensions[this.name] || i.mesh === void 0) return null;
    const n = t.meshes[i.mesh];
    for (const I of n.primitives) if (I.mode !== So.TRIANGLES && I.mode !== So.TRIANGLE_STRIP && I.mode !== So.TRIANGLE_FAN && I.mode !== void 0) return null;
    const a = i.extensions[this.name].attributes, r = [], g = {};
    for (const I in a) r.push(this.parser.getDependency("accessor", a[I]).then((C) => (g[I] = C, g[I])));
    return r.length < 1 ? null : (r.push(this.parser.createNodeMesh(A)), Promise.all(r).then((I) => {
      const C = I.pop(), B = C.isGroup ? C.children : [C], c = I[0].count, E = [];
      for (const d of B) {
        const f = new Qt(), m = new uA(), p = new Sa(), y = new uA(1, 1, 1), S = new pm(d.geometry, d.material, c);
        for (let L = 0; L < c; L++) g.TRANSLATION && m.fromBufferAttribute(g.TRANSLATION, L), g.ROTATION && p.fromBufferAttribute(g.ROTATION, L), g.SCALE && y.fromBufferAttribute(g.SCALE, L), S.setMatrixAt(L, f.compose(m, p, y));
        let b = null;
        for (const L in g) if (L === "_COLOR_0") {
          const x = g[L];
          S.instanceColor = new _b(x.array, x.itemSize, x.normalized);
        } else if (L !== "TRANSLATION" && L !== "ROTATION" && L !== "SCALE") {
          if (b === null) {
            const J = S.geometry;
            b = new ui(), b.name = J.name;
            for (const R in J.attributes) b.setAttribute(R, J.attributes[R]);
            for (const R in J.morphAttributes) b.morphAttributes[R] = J.morphAttributes[R];
            J.index !== null && b.setIndex(J.index), b.morphTargetsRelative = J.morphTargetsRelative;
            for (const R of J.groups) b.addGroup(R.start, R.count, R.materialIndex);
            J.boundingBox !== null && (b.boundingBox = J.boundingBox.clone()), J.boundingSphere !== null && (b.boundingSphere = J.boundingSphere.clone()), b.drawRange.start = J.drawRange.start, b.drawRange.count = J.drawRange.count, b.userData = Object.assign({}, J.userData), S.geometry = b;
          }
          const x = g[L];
          b.setAttribute(L, new _b(x.array, x.itemSize, x.normalized));
        }
        xi.prototype.copy.call(S, d), this.parser.assignFinalMaterial(S), E.push(S);
      }
      return C.isGroup ? (C.clear(), C.add(...E), C) : E[0];
    }));
  }
}
const VrA = "glTF", Th = 12, oz = { JSON: 1313821514, BIN: 5130562 };
class uzA {
  constructor(A) {
    this.name = _t.KHR_BINARY_GLTF, this.content = null, this.body = null;
    const t = new DataView(A, 0, Th), i = new TextDecoder();
    if (this.header = { magic: i.decode(new Uint8Array(A.slice(0, 4))), version: t.getUint32(4, true), length: t.getUint32(8, true) }, this.header.magic !== VrA) throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");
    if (this.header.version < 2) throw new Error("THREE.GLTFLoader: Legacy binary file detected.");
    const n = this.header.length - Th, s = new DataView(A, Th);
    let a = 0;
    for (; a < n; ) {
      const r = s.getUint32(a, true);
      a += 4;
      const g = s.getUint32(a, true);
      if (a += 4, g === oz.JSON) {
        const I = new Uint8Array(A, Th + a, r);
        this.content = i.decode(I);
      } else if (g === oz.BIN) {
        const I = Th + a;
        this.body = A.slice(I, I + r);
      }
      a += r;
    }
    if (this.content === null) throw new Error("THREE.GLTFLoader: JSON content not found.");
  }
}
class BzA {
  constructor(A, t) {
    if (!t) throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");
    this.name = _t.KHR_DRACO_MESH_COMPRESSION, this.json = A, this.dracoLoader = t, this.dracoLoader.preload();
  }
  decodePrimitive(A, t) {
    const i = this.json, n = this.dracoLoader, s = A.extensions[this.name].bufferView, a = A.extensions[this.name].attributes, r = {}, g = {}, I = {};
    for (const C in a) {
      const B = QU[C] || C.toLowerCase();
      r[B] = a[C];
    }
    for (const C in A.attributes) {
      const B = QU[C] || C.toLowerCase();
      if (a[C] !== void 0) {
        const c = i.accessors[A.attributes[C]], E = jE[c.componentType];
        I[B] = E.name, g[B] = c.normalized === true;
      }
    }
    return t.getDependency("bufferView", s).then(function(C) {
      return new Promise(function(B, c) {
        n.decodeDracoFile(C, function(E) {
          for (const d in E.attributes) {
            const f = E.attributes[d], m = g[d];
            m !== void 0 && (f.normalized = m);
          }
          B(E);
        }, r, I, lo, c);
      });
    });
  }
}
class EzA {
  constructor() {
    this.name = _t.KHR_TEXTURE_TRANSFORM;
  }
  extendTexture(A, t) {
    if ((t.texCoord === void 0 || t.texCoord === A.channel) && t.offset === void 0 && t.rotation === void 0 && t.scale === void 0) return A;
    if (A = A.clone(), t.texCoord !== void 0 && (A.channel = t.texCoord), t.offset !== void 0 && A.offset.fromArray(t.offset), t.rotation !== void 0 && (A.rotation = t.rotation), t.scale !== void 0 && A.repeat.fromArray(t.scale), t.rotation !== void 0) {
      const i = Math.cos(A.rotation), n = Math.sin(A.rotation);
      A.matrix.set(A.repeat.x * i, A.repeat.y * n, A.offset.x, -A.repeat.x * n, A.repeat.y * i, A.offset.y, 0, 0, 1), A.matrixAutoUpdate = false;
    }
    return A.needsUpdate = true, A;
  }
}
class QzA {
  constructor() {
    this.name = _t.KHR_MESH_QUANTIZATION;
  }
}
class PrA extends GQ {
  constructor(A, t, i, n) {
    super(A, t, i, n);
  }
  copySampleValue_(A) {
    const t = this.resultBuffer, i = this.sampleValues, n = this.valueSize, s = A * n * 3 + n;
    for (let a = 0; a !== n; a++) t[a] = i[s + a];
    return t;
  }
  interpolate_(A, t, i, n) {
    const s = this.resultBuffer, a = this.sampleValues, r = this.valueSize, g = r * 2, I = r * 3, C = n - t, B = (i - t) / C, c = B * B, E = c * B, d = A * I, f = d - I, m = -2 * E + 3 * c, p = E - c, y = 1 - m, S = p - c + B;
    for (let b = 0; b !== r; b++) {
      const L = a[f + b + r], x = a[f + b + g] * C, J = a[d + b + r], R = a[d + b] * C;
      s[b] = y * L + S * x + m * J + p * R;
    }
    return s;
  }
}
const dzA = new Sa();
class hzA extends PrA {
  interpolate_(A, t, i, n) {
    const s = super.interpolate_(A, t, i, n);
    return dzA.fromArray(s).normalize().toArray(s), s;
  }
}
const So = { POINTS: 0, LINES: 1, LINE_LOOP: 2, LINE_STRIP: 3, TRIANGLES: 4, TRIANGLE_STRIP: 5, TRIANGLE_FAN: 6 }, jE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, rz = { 9728: Gn, 9729: Un, 9984: ArA, 9985: QD, 9986: Af, 9987: fl }, gz = { 33071: Cg, 33648: jb, 10497: pg }, AF = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }, QU = { POSITION: "position", NORMAL: "normal", TANGENT: "tangent", TEXCOORD_0: "uv", TEXCOORD_1: "uv1", TEXCOORD_2: "uv2", TEXCOORD_3: "uv3", COLOR_0: "color", WEIGHTS_0: "skinWeight", JOINTS_0: "skinIndex" }, OI = { scale: "scale", translation: "position", rotation: "quaternion", weights: "morphTargetInfluences" }, fzA = { CUBICSPLINE: void 0, LINEAR: dm, STEP: Qm }, eF = { OPAQUE: "OPAQUE", MASK: "MASK", BLEND: "BLEND" };
function mzA(e) {
  return e.DefaultMaterial === void 0 && (e.DefaultMaterial = new qe({ color: 16777215, emissive: 0, metalness: 1, roughness: 1, transparent: false, depthTest: true, side: Bc })), e.DefaultMaterial;
}
function QC(e, A, t) {
  for (const i in t.extensions) e[i] === void 0 && (A.userData.gltfExtensions = A.userData.gltfExtensions || {}, A.userData.gltfExtensions[i] = t.extensions[i]);
}
function sg(e, A) {
  A.extras !== void 0 && (typeof A.extras == "object" ? Object.assign(e.userData, A.extras) : console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, " + A.extras));
}
function pzA(e, A, t) {
  let i = false, n = false, s = false;
  for (let I = 0, C = A.length; I < C; I++) {
    const B = A[I];
    if (B.POSITION !== void 0 && (i = true), B.NORMAL !== void 0 && (n = true), B.COLOR_0 !== void 0 && (s = true), i && n && s) break;
  }
  if (!i && !n && !s) return Promise.resolve(e);
  const a = [], r = [], g = [];
  for (let I = 0, C = A.length; I < C; I++) {
    const B = A[I];
    if (i) {
      const c = B.POSITION !== void 0 ? t.getDependency("accessor", B.POSITION) : e.attributes.position;
      a.push(c);
    }
    if (n) {
      const c = B.NORMAL !== void 0 ? t.getDependency("accessor", B.NORMAL) : e.attributes.normal;
      r.push(c);
    }
    if (s) {
      const c = B.COLOR_0 !== void 0 ? t.getDependency("accessor", B.COLOR_0) : e.attributes.color;
      g.push(c);
    }
  }
  return Promise.all([Promise.all(a), Promise.all(r), Promise.all(g)]).then(function(I) {
    const C = I[0], B = I[1], c = I[2];
    return i && (e.morphAttributes.position = C), n && (e.morphAttributes.normal = B), s && (e.morphAttributes.color = c), e.morphTargetsRelative = true, e;
  });
}
function wzA(e, A) {
  if (e.updateMorphTargets(), A.weights !== void 0) for (let t = 0, i = A.weights.length; t < i; t++) e.morphTargetInfluences[t] = A.weights[t];
  if (A.extras && Array.isArray(A.extras.targetNames)) {
    const t = A.extras.targetNames;
    if (e.morphTargetInfluences.length === t.length) {
      e.morphTargetDictionary = {};
      for (let i = 0, n = t.length; i < n; i++) e.morphTargetDictionary[t[i]] = i;
    } else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.");
  }
}
function yzA(e) {
  let A;
  const t = e.extensions && e.extensions[_t.KHR_DRACO_MESH_COMPRESSION];
  if (t ? A = "draco:" + t.bufferView + ":" + t.indices + ":" + tF(t.attributes) : A = e.indices + ":" + tF(e.attributes) + ":" + e.mode, e.targets !== void 0) for (let i = 0, n = e.targets.length; i < n; i++) A += ":" + tF(e.targets[i]);
  return A;
}
function tF(e) {
  let A = "";
  const t = Object.keys(e).sort();
  for (let i = 0, n = t.length; i < n; i++) A += t[i] + ":" + e[t[i]] + ";";
  return A;
}
function dU(e) {
  switch (e) {
    case Int8Array:
      return 1 / 127;
    case Uint8Array:
      return 1 / 255;
    case Int16Array:
      return 1 / 32767;
    case Uint16Array:
      return 1 / 65535;
    default:
      throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.");
  }
}
function DzA(e) {
  return e.search(/\.jpe?g($|\?)/i) > 0 || e.search(/^data\:image\/jpeg/) === 0 ? "image/jpeg" : e.search(/\.webp($|\?)/i) > 0 || e.search(/^data\:image\/webp/) === 0 ? "image/webp" : e.search(/\.ktx2($|\?)/i) > 0 || e.search(/^data\:image\/ktx2/) === 0 ? "image/ktx2" : "image/png";
}
const bzA = new Qt();
class SzA {
  constructor(A = {}, t = {}) {
    this.json = A, this.extensions = {}, this.plugins = {}, this.options = t, this.cache = new PPA(), this.associations = /* @__PURE__ */ new Map(), this.primitiveCache = {}, this.nodeCache = {}, this.meshCache = { refs: {}, uses: {} }, this.cameraCache = { refs: {}, uses: {} }, this.lightCache = { refs: {}, uses: {} }, this.sourceCache = {}, this.textureCache = {}, this.nodeNamesUsed = {};
    let i = false, n = -1, s = false, a = -1;
    if (typeof navigator < "u" && typeof navigator.userAgent < "u") {
      const r = navigator.userAgent;
      i = /^((?!chrome|android).)*safari/i.test(r) === true;
      const g = r.match(/Version\/(\d+)/);
      n = i && g ? parseInt(g[1], 10) : -1, s = r.indexOf("Firefox") > -1, a = s ? r.match(/Firefox\/([0-9]+)\./)[1] : -1;
    }
    typeof createImageBitmap > "u" || i && n < 17 || s && a < 98 ? this.textureLoader = new k3A(this.options.manager) : this.textureLoader = new U3A(this.options.manager), this.textureLoader.setCrossOrigin(this.options.crossOrigin), this.textureLoader.setRequestHeader(this.options.requestHeader), this.fileLoader = new xrA(this.options.manager), this.fileLoader.setResponseType("arraybuffer"), this.options.crossOrigin === "use-credentials" && this.fileLoader.setWithCredentials(true);
  }
  setExtensions(A) {
    this.extensions = A;
  }
  setPlugins(A) {
    this.plugins = A;
  }
  parse(A, t) {
    const i = this, n = this.json, s = this.extensions;
    this.cache.removeAll(), this.nodeCache = {}, this._invokeAll(function(a) {
      return a._markDefs && a._markDefs();
    }), Promise.all(this._invokeAll(function(a) {
      return a.beforeRoot && a.beforeRoot();
    })).then(function() {
      return Promise.all([i.getDependencies("scene"), i.getDependencies("animation"), i.getDependencies("camera")]);
    }).then(function(a) {
      const r = { scene: a[0][n.scene || 0], scenes: a[0], animations: a[1], cameras: a[2], asset: n.asset, parser: i, userData: {} };
      return QC(s, r, n), sg(r, n), Promise.all(i._invokeAll(function(g) {
        return g.afterRoot && g.afterRoot(r);
      })).then(function() {
        for (const g of r.scenes) g.updateMatrixWorld();
        A(r);
      });
    }).catch(t);
  }
  _markDefs() {
    const A = this.json.nodes || [], t = this.json.skins || [], i = this.json.meshes || [];
    for (let n = 0, s = t.length; n < s; n++) {
      const a = t[n].joints;
      for (let r = 0, g = a.length; r < g; r++) A[a[r]].isBone = true;
    }
    for (let n = 0, s = A.length; n < s; n++) {
      const a = A[n];
      a.mesh !== void 0 && (this._addNodeRef(this.meshCache, a.mesh), a.skin !== void 0 && (i[a.mesh].isSkinnedMesh = true)), a.camera !== void 0 && this._addNodeRef(this.cameraCache, a.camera);
    }
  }
  _addNodeRef(A, t) {
    t !== void 0 && (A.refs[t] === void 0 && (A.refs[t] = A.uses[t] = 0), A.refs[t]++);
  }
  _getNodeRef(A, t, i) {
    if (A.refs[t] <= 1) return i;
    const n = i.clone(), s = (a, r) => {
      const g = this.associations.get(a);
      g != null && this.associations.set(r, g);
      for (const [I, C] of a.children.entries()) s(C, r.children[I]);
    };
    return s(i, n), n.name += "_instance_" + A.uses[t]++, n;
  }
  _invokeOne(A) {
    const t = Object.values(this.plugins);
    t.push(this);
    for (let i = 0; i < t.length; i++) {
      const n = A(t[i]);
      if (n) return n;
    }
    return null;
  }
  _invokeAll(A) {
    const t = Object.values(this.plugins);
    t.unshift(this);
    const i = [];
    for (let n = 0; n < t.length; n++) {
      const s = A(t[n]);
      s && i.push(s);
    }
    return i;
  }
  getDependency(A, t) {
    const i = A + ":" + t;
    let n = this.cache.get(i);
    if (!n) {
      switch (A) {
        case "scene":
          n = this.loadScene(t);
          break;
        case "node":
          n = this._invokeOne(function(s) {
            return s.loadNode && s.loadNode(t);
          });
          break;
        case "mesh":
          n = this._invokeOne(function(s) {
            return s.loadMesh && s.loadMesh(t);
          });
          break;
        case "accessor":
          n = this.loadAccessor(t);
          break;
        case "bufferView":
          n = this._invokeOne(function(s) {
            return s.loadBufferView && s.loadBufferView(t);
          });
          break;
        case "buffer":
          n = this.loadBuffer(t);
          break;
        case "material":
          n = this._invokeOne(function(s) {
            return s.loadMaterial && s.loadMaterial(t);
          });
          break;
        case "texture":
          n = this._invokeOne(function(s) {
            return s.loadTexture && s.loadTexture(t);
          });
          break;
        case "skin":
          n = this.loadSkin(t);
          break;
        case "animation":
          n = this._invokeOne(function(s) {
            return s.loadAnimation && s.loadAnimation(t);
          });
          break;
        case "camera":
          n = this.loadCamera(t);
          break;
        default:
          if (n = this._invokeOne(function(s) {
            return s != this && s.getDependency && s.getDependency(A, t);
          }), !n) throw new Error("Unknown type: " + A);
          break;
      }
      this.cache.add(i, n);
    }
    return n;
  }
  getDependencies(A) {
    let t = this.cache.get(A);
    if (!t) {
      const i = this, n = this.json[A + (A === "mesh" ? "es" : "s")] || [];
      t = Promise.all(n.map(function(s, a) {
        return i.getDependency(A, a);
      })), this.cache.add(A, t);
    }
    return t;
  }
  loadBuffer(A) {
    const t = this.json.buffers[A], i = this.fileLoader;
    if (t.type && t.type !== "arraybuffer") throw new Error("THREE.GLTFLoader: " + t.type + " buffer type is not supported.");
    if (t.uri === void 0 && A === 0) return Promise.resolve(this.extensions[_t.KHR_BINARY_GLTF].body);
    const n = this.options;
    return new Promise(function(s, a) {
      i.load(Sf.resolveURL(t.uri, n.path), s, void 0, function() {
        a(new Error('THREE.GLTFLoader: Failed to load buffer "' + t.uri + '".'));
      });
    });
  }
  loadBufferView(A) {
    const t = this.json.bufferViews[A];
    return this.getDependency("buffer", t.buffer).then(function(i) {
      const n = t.byteLength || 0, s = t.byteOffset || 0;
      return i.slice(s, s + n);
    });
  }
  loadAccessor(A) {
    const t = this, i = this.json, n = this.json.accessors[A];
    if (n.bufferView === void 0 && n.sparse === void 0) {
      const a = AF[n.type], r = jE[n.componentType], g = n.normalized === true, I = new r(n.count * a);
      return Promise.resolve(new Da(I, a, g));
    }
    const s = [];
    return n.bufferView !== void 0 ? s.push(this.getDependency("bufferView", n.bufferView)) : s.push(null), n.sparse !== void 0 && (s.push(this.getDependency("bufferView", n.sparse.indices.bufferView)), s.push(this.getDependency("bufferView", n.sparse.values.bufferView))), Promise.all(s).then(function(a) {
      const r = a[0], g = AF[n.type], I = jE[n.componentType], C = I.BYTES_PER_ELEMENT, B = C * g, c = n.byteOffset || 0, E = n.bufferView !== void 0 ? i.bufferViews[n.bufferView].byteStride : void 0, d = n.normalized === true;
      let f, m;
      if (E && E !== B) {
        const p = Math.floor(c / E), y = "InterleavedBuffer:" + n.bufferView + ":" + n.componentType + ":" + p + ":" + n.count;
        let S = t.cache.get(y);
        S || (f = new I(r, p * E, n.count * E / C), S = new urA(f, E / C), t.cache.add(y, S)), m = new mm(S, g, c % E / C, d);
      } else r === null ? f = new I(n.count * g) : f = new I(r, c, n.count * g), m = new Da(f, g, d);
      if (n.sparse !== void 0) {
        const p = AF.SCALAR, y = jE[n.sparse.indices.componentType], S = n.sparse.indices.byteOffset || 0, b = n.sparse.values.byteOffset || 0, L = new y(a[1], S, n.sparse.count * p), x = new I(a[2], b, n.sparse.count * g);
        r !== null && (m = new Da(m.array.slice(), m.itemSize, m.normalized)), m.normalized = false;
        for (let J = 0, R = L.length; J < R; J++) {
          const Y = L[J];
          if (m.setX(Y, x[J * g]), g >= 2 && m.setY(Y, x[J * g + 1]), g >= 3 && m.setZ(Y, x[J * g + 2]), g >= 4 && m.setW(Y, x[J * g + 3]), g >= 5) throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.");
        }
        m.normalized = d;
      }
      return m;
    });
  }
  loadTexture(A) {
    const t = this.json, i = this.options, s = t.textures[A].source, a = t.images[s];
    let r = this.textureLoader;
    if (a.uri) {
      const g = i.manager.getHandler(a.uri);
      g !== null && (r = g);
    }
    return this.loadTextureImage(A, s, r);
  }
  loadTextureImage(A, t, i) {
    const n = this, s = this.json, a = s.textures[A], r = s.images[t], g = (r.uri || r.bufferView) + ":" + a.sampler;
    if (this.textureCache[g]) return this.textureCache[g];
    const I = this.loadImageSource(t, i).then(function(C) {
      C.flipY = false, C.name = a.name || r.name || "", C.name === "" && typeof r.uri == "string" && r.uri.startsWith("data:image/") === false && (C.name = r.uri);
      const c = (s.samplers || {})[a.sampler] || {};
      return C.magFilter = rz[c.magFilter] || Un, C.minFilter = rz[c.minFilter] || fl, C.wrapS = gz[c.wrapS] || pg, C.wrapT = gz[c.wrapT] || pg, C.generateMipmaps = !C.isCompressedTexture && C.minFilter !== Gn && C.minFilter !== Un, n.associations.set(C, { textures: A }), C;
    }).catch(function() {
      return null;
    });
    return this.textureCache[g] = I, I;
  }
  loadImageSource(A, t) {
    const i = this, n = this.json, s = this.options;
    if (this.sourceCache[A] !== void 0) return this.sourceCache[A].then((B) => B.clone());
    const a = n.images[A], r = self.URL || self.webkitURL;
    let g = a.uri || "", I = false;
    if (a.bufferView !== void 0) g = i.getDependency("bufferView", a.bufferView).then(function(B) {
      I = true;
      const c = new Blob([B], { type: a.mimeType });
      return g = r.createObjectURL(c), g;
    });
    else if (a.uri === void 0) throw new Error("THREE.GLTFLoader: Image " + A + " is missing URI and bufferView");
    const C = Promise.resolve(g).then(function(B) {
      return new Promise(function(c, E) {
        let d = c;
        t.isImageBitmapLoader === true && (d = function(f) {
          const m = new gn(f);
          m.needsUpdate = true, c(m);
        }), t.load(Sf.resolveURL(B, s.path), d, void 0, E);
      });
    }).then(function(B) {
      return I === true && r.revokeObjectURL(g), sg(B, a), B.userData.mimeType = a.mimeType || DzA(a.uri), B;
    }).catch(function(B) {
      throw console.error("THREE.GLTFLoader: Couldn't load texture", g), B;
    });
    return this.sourceCache[A] = C, C;
  }
  assignTexture(A, t, i, n) {
    const s = this;
    return this.getDependency("texture", i.index).then(function(a) {
      if (!a) return null;
      if (i.texCoord !== void 0 && i.texCoord > 0 && (a = a.clone(), a.channel = i.texCoord), s.extensions[_t.KHR_TEXTURE_TRANSFORM]) {
        const r = i.extensions !== void 0 ? i.extensions[_t.KHR_TEXTURE_TRANSFORM] : void 0;
        if (r) {
          const g = s.associations.get(a);
          a = s.extensions[_t.KHR_TEXTURE_TRANSFORM].extendTexture(a, r), s.associations.set(a, g);
        }
      }
      return n !== void 0 && (a.colorSpace = n), A[t] = a, a;
    });
  }
  assignFinalMaterial(A) {
    const t = A.geometry;
    let i = A.material;
    const n = t.attributes.tangent === void 0, s = t.attributes.color !== void 0, a = t.attributes.normal === void 0;
    if (A.isPoints) {
      const r = "PointsMaterial:" + i.uuid;
      let g = this.cache.get(r);
      g || (g = new qT(), jo.prototype.copy.call(g, i), g.color.copy(i.color), g.map = i.map, g.sizeAttenuation = false, this.cache.add(r, g)), i = g;
    } else if (A.isLine) {
      const r = "LineBasicMaterial:" + i.uuid;
      let g = this.cache.get(r);
      g || (g = new yM(), jo.prototype.copy.call(g, i), g.color.copy(i.color), g.map = i.map, this.cache.add(r, g)), i = g;
    }
    if (n || s || a) {
      let r = "ClonedMaterial:" + i.uuid + ":";
      n && (r += "derivative-tangents:"), s && (r += "vertex-colors:"), a && (r += "flat-shading:");
      let g = this.cache.get(r);
      g || (g = i.clone(), s && (g.vertexColors = true), a && (g.flatShading = true), n && (g.normalScale && (g.normalScale.y *= -1), g.clearcoatNormalScale && (g.clearcoatNormalScale.y *= -1)), this.cache.add(r, g), this.associations.set(g, this.associations.get(i))), i = g;
    }
    A.material = i;
  }
  getMaterialType() {
    return qe;
  }
  loadMaterial(A) {
    const t = this, i = this.json, n = this.extensions, s = i.materials[A];
    let a;
    const r = {}, g = s.extensions || {}, I = [];
    if (g[_t.KHR_MATERIALS_UNLIT]) {
      const B = n[_t.KHR_MATERIALS_UNLIT];
      a = B.getMaterialType(), I.push(B.extendParams(r, s, t));
    } else {
      const B = s.pbrMetallicRoughness || {};
      if (r.color = new tt(1, 1, 1), r.opacity = 1, Array.isArray(B.baseColorFactor)) {
        const c = B.baseColorFactor;
        r.color.setRGB(c[0], c[1], c[2], lo), r.opacity = c[3];
      }
      B.baseColorTexture !== void 0 && I.push(t.assignTexture(r, "map", B.baseColorTexture, Oi)), r.metalness = B.metallicFactor !== void 0 ? B.metallicFactor : 1, r.roughness = B.roughnessFactor !== void 0 ? B.roughnessFactor : 1, B.metallicRoughnessTexture !== void 0 && (I.push(t.assignTexture(r, "metalnessMap", B.metallicRoughnessTexture)), I.push(t.assignTexture(r, "roughnessMap", B.metallicRoughnessTexture))), a = this._invokeOne(function(c) {
        return c.getMaterialType && c.getMaterialType(A);
      }), I.push(Promise.all(this._invokeAll(function(c) {
        return c.extendMaterialParams && c.extendMaterialParams(A, r);
      })));
    }
    s.doubleSided === true && (r.side = As);
    const C = s.alphaMode || eF.OPAQUE;
    if (C === eF.BLEND ? (r.transparent = true, r.depthWrite = false) : (r.transparent = false, C === eF.MASK && (r.alphaTest = s.alphaCutoff !== void 0 ? s.alphaCutoff : 0.5)), s.normalTexture !== void 0 && a !== an && (I.push(t.assignTexture(r, "normalMap", s.normalTexture)), r.normalScale = new oe(1, 1), s.normalTexture.scale !== void 0)) {
      const B = s.normalTexture.scale;
      r.normalScale.set(B, B);
    }
    if (s.occlusionTexture !== void 0 && a !== an && (I.push(t.assignTexture(r, "aoMap", s.occlusionTexture)), s.occlusionTexture.strength !== void 0 && (r.aoMapIntensity = s.occlusionTexture.strength)), s.emissiveFactor !== void 0 && a !== an) {
      const B = s.emissiveFactor;
      r.emissive = new tt().setRGB(B[0], B[1], B[2], lo);
    }
    return s.emissiveTexture !== void 0 && a !== an && I.push(t.assignTexture(r, "emissiveMap", s.emissiveTexture, Oi)), Promise.all(I).then(function() {
      const B = new a(r);
      return s.name && (B.name = s.name), sg(B, s), t.associations.set(B, { materials: A }), s.extensions && QC(n, B, s), B;
    });
  }
  createUniqueName(A) {
    const t = hi.sanitizeNodeName(A || "");
    return t in this.nodeNamesUsed ? t + "_" + ++this.nodeNamesUsed[t] : (this.nodeNamesUsed[t] = 0, t);
  }
  loadGeometries(A) {
    const t = this, i = this.extensions, n = this.primitiveCache;
    function s(r) {
      return i[_t.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(r, t).then(function(g) {
        return lz(g, r, t);
      });
    }
    const a = [];
    for (let r = 0, g = A.length; r < g; r++) {
      const I = A[r], C = yzA(I), B = n[C];
      if (B) a.push(B.promise);
      else {
        let c;
        I.extensions && I.extensions[_t.KHR_DRACO_MESH_COMPRESSION] ? c = s(I) : c = lz(new ui(), I, t), I.mode === So.TRIANGLE_STRIP ? c = c.then((E) => sz(E, orA)) : I.mode === So.TRIANGLE_FAN && (c = c.then((E) => sz(E, gU))), n[C] = { primitive: I, promise: c }, a.push(c);
      }
    }
    return Promise.all(a);
  }
  loadMesh(A) {
    const t = this, i = this.json, n = this.extensions, s = i.meshes[A], a = s.primitives, r = [];
    for (let g = 0, I = a.length; g < I; g++) {
      const C = a[g].material === void 0 ? mzA(this.cache) : this.getDependency("material", a[g].material);
      r.push(C);
    }
    return r.push(t.loadGeometries(a)), Promise.all(r).then(async function(g) {
      const I = g.slice(0, g.length - 1), C = g[g.length - 1], B = [];
      for (let E = 0, d = C.length; E < d; E++) {
        const f = C[E], m = a[E];
        let p;
        const y = I[E];
        if (m.mode === So.TRIANGLES || m.mode === So.TRIANGLE_STRIP || m.mode === So.TRIANGLE_FAN || m.mode === void 0) {
          const S = s.isSkinnedMesh === true, b = f.hasAttribute("skinIndex") && f.hasAttribute("skinWeight");
          S && b === false && console.warn("THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled."), p = S && b ? new b6A(f, y) : new ue(f, y), p.isSkinnedMesh === true && p.normalizeSkinWeights();
        } else if (m.mode === So.LINES) p = new QrA(f, y);
        else if (m.mode === So.LINE_STRIP) p = new ZT(f, y);
        else if (m.mode === So.LINE_LOOP) p = new drA(f, y);
        else if (m.mode === So.POINTS) p = new hrA(f, y);
        else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: " + m.mode);
        Object.keys(p.geometry.morphAttributes).length > 0 && wzA(p, s), p.name = t.createUniqueName(s.name || "mesh_" + A), sg(p, s), m.extensions && QC(n, p, m), t.assignFinalMaterial(p), B.push(p);
      }
      for (let E = 0, d = B.length; E < d; E++) t.associations.set(B[E], { meshes: A, primitives: E });
      if (B.length === 1) return s.extensions && QC(n, B[0], s), B[0];
      const c = new At();
      s.extensions && QC(n, c, s), t.associations.set(c, { meshes: A });
      for (let E = 0, d = B.length; E < d; E++) c.add(B[E]);
      return c;
    });
  }
  loadCamera(A) {
    let t;
    const i = this.json.cameras[A], n = i[i.type];
    if (!n) {
      console.warn("THREE.GLTFLoader: Missing camera parameters.");
      return;
    }
    return i.type === "perspective" ? t = new us(YT.radToDeg(n.yfov), n.aspectRatio || 1, n.znear || 1, n.zfar || 2e6) : i.type === "orthographic" && (t = new wp(-n.xmag, n.xmag, n.ymag, -n.ymag, n.znear, n.zfar)), i.name && (t.name = this.createUniqueName(i.name)), sg(t, i), Promise.resolve(t);
  }
  loadSkin(A) {
    const t = this.json.skins[A], i = [];
    for (let n = 0, s = t.joints.length; n < s; n++) i.push(this._loadNodeShallow(t.joints[n]));
    return t.inverseBindMatrices !== void 0 ? i.push(this.getDependency("accessor", t.inverseBindMatrices)) : i.push(null), Promise.all(i).then(function(n) {
      const s = n.pop(), a = n, r = [], g = [];
      for (let I = 0, C = a.length; I < C; I++) {
        const B = a[I];
        if (B) {
          r.push(B);
          const c = new Qt();
          s !== null && c.fromArray(s.array, I * 16), g.push(c);
        } else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.', t.joints[I]);
      }
      return new WT(r, g);
    });
  }
  loadAnimation(A) {
    const t = this.json, i = this, n = t.animations[A], s = n.name ? n.name : "animation_" + A, a = [], r = [], g = [], I = [], C = [];
    for (let B = 0, c = n.channels.length; B < c; B++) {
      const E = n.channels[B], d = n.samplers[E.sampler], f = E.target, m = f.node, p = n.parameters !== void 0 ? n.parameters[d.input] : d.input, y = n.parameters !== void 0 ? n.parameters[d.output] : d.output;
      f.node !== void 0 && (a.push(this.getDependency("node", m)), r.push(this.getDependency("accessor", p)), g.push(this.getDependency("accessor", y)), I.push(d), C.push(f));
    }
    return Promise.all([Promise.all(a), Promise.all(r), Promise.all(g), Promise.all(I), Promise.all(C)]).then(function(B) {
      const c = B[0], E = B[1], d = B[2], f = B[3], m = B[4], p = [];
      for (let S = 0, b = c.length; S < b; S++) {
        const L = c[S], x = E[S], J = d[S], R = f[S], Y = m[S];
        if (L === void 0) continue;
        L.updateMatrix && L.updateMatrix();
        const O = i._createAnimationTracks(L, x, J, R, Y);
        if (O) for (let P = 0; P < O.length; P++) p.push(O[P]);
      }
      const y = new y3A(s, void 0, p);
      return sg(y, n), y;
    });
  }
  createNodeMesh(A) {
    const t = this.json, i = this, n = t.nodes[A];
    return n.mesh === void 0 ? null : i.getDependency("mesh", n.mesh).then(function(s) {
      const a = i._getNodeRef(i.meshCache, n.mesh, s);
      return n.weights !== void 0 && a.traverse(function(r) {
        if (r.isMesh) for (let g = 0, I = n.weights.length; g < I; g++) r.morphTargetInfluences[g] = n.weights[g];
      }), a;
    });
  }
  loadNode(A) {
    const t = this.json, i = this, n = t.nodes[A], s = i._loadNodeShallow(A), a = [], r = n.children || [];
    for (let I = 0, C = r.length; I < C; I++) a.push(i.getDependency("node", r[I]));
    const g = n.skin === void 0 ? Promise.resolve(null) : i.getDependency("skin", n.skin);
    return Promise.all([s, Promise.all(a), g]).then(function(I) {
      const C = I[0], B = I[1], c = I[2];
      c !== null && C.traverse(function(E) {
        E.isSkinnedMesh && E.bind(c, bzA);
      });
      for (let E = 0, d = B.length; E < d; E++) C.add(B[E]);
      if (C.userData.pivot !== void 0 && B.length > 0) {
        const E = C.userData.pivot, d = B[0];
        C.pivot = new uA().fromArray(E), C.position.x -= E[0], C.position.y -= E[1], C.position.z -= E[2], d.position.set(0, 0, 0), delete C.userData.pivot;
      }
      return C;
    });
  }
  _loadNodeShallow(A) {
    const t = this.json, i = this.extensions, n = this;
    if (this.nodeCache[A] !== void 0) return this.nodeCache[A];
    const s = t.nodes[A], a = s.name ? n.createUniqueName(s.name) : "", r = [], g = n._invokeOne(function(I) {
      return I.createNodeMesh && I.createNodeMesh(A);
    });
    return g && r.push(g), s.camera !== void 0 && r.push(n.getDependency("camera", s.camera).then(function(I) {
      return n._getNodeRef(n.cameraCache, s.camera, I);
    })), n._invokeAll(function(I) {
      return I.createNodeAttachment && I.createNodeAttachment(A);
    }).forEach(function(I) {
      r.push(I);
    }), this.nodeCache[A] = Promise.all(r).then(function(I) {
      let C;
      if (s.isBone === true ? C = new ErA() : I.length > 1 ? C = new At() : I.length === 1 ? C = I[0] : C = new xi(), C !== I[0]) for (let B = 0, c = I.length; B < c; B++) C.add(I[B]);
      if (s.name && (C.userData.name = s.name, C.name = a), sg(C, s), s.extensions && QC(i, C, s), s.matrix !== void 0) {
        const B = new Qt();
        B.fromArray(s.matrix), C.applyMatrix4(B);
      } else s.translation !== void 0 && C.position.fromArray(s.translation), s.rotation !== void 0 && C.quaternion.fromArray(s.rotation), s.scale !== void 0 && C.scale.fromArray(s.scale);
      if (!n.associations.has(C)) n.associations.set(C, {});
      else if (s.mesh !== void 0 && n.meshCache.refs[s.mesh] > 1) {
        const B = n.associations.get(C);
        n.associations.set(C, { ...B });
      }
      return n.associations.get(C).nodes = A, C;
    }), this.nodeCache[A];
  }
  loadScene(A) {
    const t = this.extensions, i = this.json.scenes[A], n = this, s = new At();
    i.name && (s.name = n.createUniqueName(i.name)), sg(s, i), i.extensions && QC(t, s, i);
    const a = i.nodes || [], r = [];
    for (let g = 0, I = a.length; g < I; g++) r.push(n.getDependency("node", a[g]));
    return Promise.all(r).then(function(g) {
      for (let C = 0, B = g.length; C < B; C++) {
        const c = g[C];
        c.parent !== null ? s.add(qPA(c)) : s.add(c);
      }
      const I = (C) => {
        const B = /* @__PURE__ */ new Map();
        for (const [c, E] of n.associations) (c instanceof jo || c instanceof gn) && B.set(c, E);
        return C.traverse((c) => {
          const E = n.associations.get(c);
          E != null && B.set(c, E);
        }), B;
      };
      return n.associations = I(s), s;
    });
  }
  _createAnimationTracks(A, t, i, n, s) {
    const a = [], r = A.name ? A.name : A.uuid, g = [];
    function I(E) {
      E.morphTargetInfluences && g.push(E.name ? E.name : E.uuid);
    }
    OI[s.path] === OI.weights ? (I(A), A.isGroup && A.children.forEach(I)) : g.push(r);
    let C;
    switch (OI[s.path]) {
      case OI.weights:
        C = Mm;
        break;
      case OI.rotation:
        C = Lm;
        break;
      case OI.translation:
      case OI.scale:
        C = Vb;
        break;
      default:
        i.itemSize === 1 ? C = Mm : C = Vb;
        break;
    }
    const B = n.interpolation !== void 0 ? fzA[n.interpolation] : dm, c = this._getArrayFromAccessor(i);
    for (let E = 0, d = g.length; E < d; E++) {
      const f = new C(g[E] + "." + OI[s.path], t.array, c, B);
      n.interpolation === "CUBICSPLINE" && this._createCubicSplineTrackInterpolant(f), a.push(f);
    }
    return a;
  }
  _getArrayFromAccessor(A) {
    let t = A.array;
    if (A.normalized) {
      const i = dU(t.constructor), n = new Float32Array(t.length);
      for (let s = 0, a = t.length; s < a; s++) n[s] = t[s] * i;
      t = n;
    }
    return t;
  }
  _createCubicSplineTrackInterpolant(A) {
    A.createInterpolant = function(i) {
      const n = this instanceof Lm ? hzA : PrA;
      return new n(this.times, this.values, this.getValueSize() / 3, i);
    }, A.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline = true;
  }
}
function MzA(e, A, t) {
  const i = A.attributes, n = new ao();
  if (i.POSITION !== void 0) {
    const r = t.json.accessors[i.POSITION], g = r.min, I = r.max;
    if (g !== void 0 && I !== void 0) {
      if (n.set(new uA(g[0], g[1], g[2]), new uA(I[0], I[1], I[2])), r.normalized) {
        const C = dU(jE[r.componentType]);
        n.min.multiplyScalar(C), n.max.multiplyScalar(C);
      }
    } else {
      console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");
      return;
    }
  } else return;
  const s = A.targets;
  if (s !== void 0) {
    const r = new uA(), g = new uA();
    for (let I = 0, C = s.length; I < C; I++) {
      const B = s[I];
      if (B.POSITION !== void 0) {
        const c = t.json.accessors[B.POSITION], E = c.min, d = c.max;
        if (E !== void 0 && d !== void 0) {
          if (g.setX(Math.max(Math.abs(E[0]), Math.abs(d[0]))), g.setY(Math.max(Math.abs(E[1]), Math.abs(d[1]))), g.setZ(Math.max(Math.abs(E[2]), Math.abs(d[2]))), c.normalized) {
            const f = dU(jE[c.componentType]);
            g.multiplyScalar(f);
          }
          r.max(g);
        } else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");
      }
    }
    n.expandByVector(r);
  }
  e.boundingBox = n;
  const a = new vg();
  n.getCenter(a.center), a.radius = n.min.distanceTo(n.max) / 2, e.boundingSphere = a;
}
function lz(e, A, t) {
  const i = A.attributes, n = [];
  function s(a, r) {
    return t.getDependency("accessor", a).then(function(g) {
      e.setAttribute(r, g);
    });
  }
  for (const a in i) {
    const r = QU[a] || a.toLowerCase();
    r in e.attributes || n.push(s(i[a], r));
  }
  if (A.indices !== void 0 && !e.index) {
    const a = t.getDependency("accessor", A.indices).then(function(r) {
      e.setIndex(r);
    });
    n.push(a);
  }
  return Ht.workingColorSpace !== lo && "COLOR_0" in i && console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${Ht.workingColorSpace}" not supported.`), sg(e, A), MzA(e, A, t), Promise.all(n).then(function() {
    return A.targets !== void 0 ? pzA(e, A.targets, t) : e;
  });
}
class zrA extends wM {
  constructor() {
    super(), this.name = "RoomEnvironment", this.position.y = -3.5;
    const A = new Ji();
    A.deleteAttribute("uv");
    const t = new qe({ side: hs }), i = new qe(), n = new oo(16777215, 900, 28, 2);
    n.position.set(0.418, 16.199, 0.3), this.add(n);
    const s = new ue(A, t);
    s.position.set(-0.757, 13.219, 0.717), s.scale.set(31.713, 28.305, 28.591), this.add(s);
    const a = new pm(A, i, 6), r = new xi();
    r.position.set(-10.906, 2.009, 1.846), r.rotation.set(0, -0.195, 0), r.scale.set(2.328, 7.905, 4.651), r.updateMatrix(), a.setMatrixAt(0, r.matrix), r.position.set(-5.607, -0.754, -0.758), r.rotation.set(0, 0.994, 0), r.scale.set(1.97, 1.534, 3.955), r.updateMatrix(), a.setMatrixAt(1, r.matrix), r.position.set(6.167, 0.857, 7.803), r.rotation.set(0, 0.561, 0), r.scale.set(3.927, 6.285, 3.687), r.updateMatrix(), a.setMatrixAt(2, r.matrix), r.position.set(-2.017, 0.018, 6.124), r.rotation.set(0, 0.333, 0), r.scale.set(2.002, 4.566, 2.064), r.updateMatrix(), a.setMatrixAt(3, r.matrix), r.position.set(2.291, -0.756, -2.621), r.rotation.set(0, -0.286, 0), r.scale.set(1.546, 1.552, 1.496), r.updateMatrix(), a.setMatrixAt(4, r.matrix), r.position.set(-2.193, -0.369, -5.547), r.rotation.set(0, 0.516, 0), r.scale.set(3.875, 3.487, 2.986), r.updateMatrix(), a.setMatrixAt(5, r.matrix), this.add(a);
    const g = new ue(A, sE(50));
    g.position.set(-16.116, 14.37, 8.208), g.scale.set(0.1, 2.428, 2.739), this.add(g);
    const I = new ue(A, sE(50));
    I.position.set(-16.109, 18.021, -8.207), I.scale.set(0.1, 2.425, 2.751), this.add(I);
    const C = new ue(A, sE(17));
    C.position.set(14.904, 12.198, -1.832), C.scale.set(0.15, 4.265, 6.331), this.add(C);
    const B = new ue(A, sE(43));
    B.position.set(-0.462, 8.89, 14.52), B.scale.set(4.38, 5.441, 0.088), this.add(B);
    const c = new ue(A, sE(20));
    c.position.set(3.235, 11.486, -12.541), c.scale.set(2.5, 2, 0.1), this.add(c);
    const E = new ue(A, sE(100));
    E.position.set(0, 20, 0), E.scale.set(1, 0.1, 1), this.add(E);
  }
  dispose() {
    const A = /* @__PURE__ */ new Set();
    this.traverse((t) => {
      t.isMesh && (A.add(t.geometry), A.add(t.material));
    });
    for (const t of A) t.dispose();
  }
}
function sE(e) {
  return new c3A({ color: 0, emissive: 16777215, emissiveIntensity: e });
}

export { $T, A5, As, At, DG, DM, DT, Ec, Es, FQ, G3A, GP, GrA, HT, Ht, Ji, LT, Lr, Ls, MT, Mi, Nm, Oi, P3A, Pb, Ps, Qg, QrA, Qt, Qu, SM, ST, Sa, Sm, UP, VPA, VT, YT, a5, an, ao, bM, bT, ci, drA, du, e5, fp, gn, hE, hrA, hs, i5, iP, jrA, lU, lg, mf, mp, oe, oo, pg, pl, pm, qT, qb, qe, tt, uA, ue, ui, us, vrA, wM, wp, xE, xQ, yM, yT, ya, yg, yt, zrA };
