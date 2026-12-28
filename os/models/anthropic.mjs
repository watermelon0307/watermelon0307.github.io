// Anthropic client bundled with WARMTH. Same SDK and browser shims as the entry script.
function jA(e, A, t, i, n) {
  if (typeof A == "function" ? e !== A || true : !A.has(e)) throw new TypeError("Cannot write private member to an object whose class did not declare it");
  return A.set(e, t), t;
}
function U(e, A, t, i) {
  if (t === "a" && !i) throw new TypeError("Private accessor was defined without a getter");
  if (typeof A == "function" ? e !== A || !i : !A.has(e)) throw new TypeError("Cannot read private member from an object whose class did not declare it");
  return t === "m" ? i : t === "a" ? i.call(e) : i ? i.value : A.get(e);
}
function xC(e) {
  return typeof e == "object" && e !== null && ("name" in e && e.name === "AbortError" || "message" in e && String(e.message).includes("FetchRequestCanceledException"));
}
const nf = (e) => {
  if (e instanceof Error) return e;
  if (typeof e == "object" && e !== null) {
    try {
      const A = Object.prototype.toString.call(e);
      if (A === "[object Error]" || A === "[object DOMException]") {
        const t = new Error(e.message, e.cause ? { cause: e.cause } : {});
        return e.stack && (t.stack = e.stack), e.cause && !t.cause && (t.cause = e.cause), e.name && (t.name = e.name), t;
      }
    } catch {
    }
    try {
      return new Error(JSON.stringify(e));
    } catch {
    }
  }
  return new Error(e);
};
var Ue = (() => {
  class e extends Error {
    constructor(t, i) {
      super(t, i), Object.defineProperty(this, "name", { value: new.target._errorName, writable: true, configurable: true });
    }
  }
  return e._errorName = "AnthropicError", e;
})(), Gi = (() => {
  class e extends Ue {
    constructor(t, i, n, s, a) {
      super(`${e.makeMessage(t, i, n)}`), this.status = t, this.headers = s, this.requestID = s?.get("request-id"), this.workspaceID = s?.get("anthropic-workspace-id"), this.error = i;
      const r = i ?? {};
      this.apiMessage = r.error?.message ?? null, this.type = a ?? r.error?.type ?? null;
      const g = r.error?.details?.error_code;
      this.errorCode = typeof g == "string" ? g : null, this.details = r.error?.details ?? null;
    }
    static makeMessage(t, i, n) {
      const s = i?.message ? typeof i.message == "string" ? i.message : JSON.stringify(i.message) : i ? JSON.stringify(i) : n;
      return t && s ? `${t} ${s}` : t ? `${t} status code (no body)` : s || "(no status code or body)";
    }
    static generate(t, i, n, s) {
      if (!t || !s) return new YE({ message: n, cause: nf(i) });
      const a = i, r = fCA.get(t);
      return r ? new r(t, a, n, s) : t >= 500 ? new QQ(t, a, n, s) : new e(t, a, n, s);
    }
  }
  return e._errorName = "APIError", e;
})(), $a = (() => {
  class e extends Gi {
    constructor({ message: t } = {}) {
      super(void 0, void 0, t || "Request was aborted.", void 0);
    }
  }
  return e._errorName = "APIUserAbortError", e;
})(), YE = (() => {
  class e extends Gi {
    constructor({ message: t, cause: i }) {
      super(void 0, void 0, t || "Connection error.", void 0), i && (this.cause = i);
    }
  }
  return e._errorName = "APIConnectionError", e;
})(), uF = (() => {
  class e extends YE {
    constructor({ message: t } = {}) {
      super({ message: t ?? "Request timed out." });
    }
  }
  return e._errorName = "APIConnectionTimeoutError", e;
})(), hCA = (() => {
  class e extends Ue {
    constructor(t, { cause: i } = {}) {
      super(t ?? "Retryable error."), i !== void 0 && (this.cause = i);
    }
  }
  return e._errorName = "RetryableError", e;
})(), ve = (() => {
  class e extends Gi {
  }
  return e._errorName = "BadRequestError", e;
})(), AX = (() => {
  class e extends Gi {
  }
  return e._errorName = "AuthenticationError", e;
})(), tS = (() => {
  class e extends Gi {
  }
  return e._errorName = "PaymentRequiredError", e;
})(), Rs = (() => {
  class e extends Gi {
  }
  return e._errorName = "PermissionDeniedError", e;
})(), _l = (() => {
  class e extends Gi {
  }
  return e._errorName = "NotFoundError", e;
})(), eX = (() => {
  class e extends Gi {
  }
  return e._errorName = "RequestTimeoutError", e;
})(), Io = (() => {
  class e extends Gi {
  }
  return e._errorName = "ConflictError", e;
})(), SU = (() => {
  class e extends Gi {
  }
  return e._errorName = "PreconditionFailedError", e;
})(), MU = (() => {
  class e extends Gi {
  }
  return e._errorName = "ContentTooLargeError", e;
})(), tX = (() => {
  class e extends Gi {
  }
  return e._errorName = "UnprocessableEntityError", e;
})(), km = (() => {
  class e extends Gi {
  }
  return e._errorName = "RateLimitError", e;
})(), iX = (() => {
  class e extends Gi {
  }
  return e._errorName = "RequestHeaderFieldsTooLargeError", e;
})(), nX = (() => {
  class e extends Gi {
  }
  return e._errorName = "ClientClosedRequestError", e;
})(), QQ = (() => {
  class e extends Gi {
  }
  return e._errorName = "InternalServerError", e;
})(), sX = (() => {
  class e extends QQ {
  }
  return e._errorName = "NotImplementedError", e;
})(), Qc = (() => {
  class e extends QQ {
  }
  return e._errorName = "ServiceUnavailableError", e;
})(), aX = (() => {
  class e extends QQ {
  }
  return e._errorName = "GatewayTimeoutError", e;
})(), LU = (() => {
  class e extends QQ {
  }
  return e._errorName = "OverloadedError", e;
})();
const fCA = /* @__PURE__ */ new Map([[400, ve], [401, AX], [402, tS], [403, Rs], [404, _l], [408, eX], [409, Io], [412, SU], [413, MU], [422, tX], [429, km], [431, iX], [499, nX], [501, sX], [503, Qc], [504, aX], [529, LU]]), mCA = /^[a-z][a-z0-9+.-]*:/i, pCA = (e) => mCA.test(e);
let da = (e) => (da = Array.isArray, da(e)), BF = da;
function vf(e) {
  return typeof e != "object" ? {} : e ?? {};
}
function DW(e) {
  if (!e) return true;
  for (const A in e) return false;
  return true;
}
function wCA(e, A) {
  return Object.prototype.hasOwnProperty.call(e, A);
}
function Ns(e) {
  return e != null && typeof e == "object" && !Array.isArray(e);
}
const Qk = (e, A) => {
  if (typeof A != "number" || !Number.isInteger(A)) throw new Ue(`${e} must be an integer`);
  if (A < 0) throw new Ue(`${e} must be a positive integer`);
  return A;
}, gB = ["apiKey", "authToken", "credentials", "config", "profile"], oX = (e) => {
  try {
    return JSON.parse(e);
  } catch {
    return;
  }
};
const bC = (e, A) => new Promise((t) => {
  if (A?.aborted) return t();
  const i = () => {
    clearTimeout(n), t();
  }, n = setTimeout(() => {
    A?.removeEventListener("abort", i), t();
  }, e);
  A?.addEventListener("abort", i, { once: true });
}), Bl = "1.13.0", yCA = () => typeof window < "u" && typeof window.document < "u" && typeof navigator < "u";
function DCA() {
  return typeof Deno < "u" && Deno.build != null ? "deno" : typeof EdgeRuntime < "u" ? "edge" : Object.prototype.toString.call(typeof globalThis.process < "u" ? globalThis.process : 0) === "[object process]" ? "node" : "unknown";
}
const bCA = () => {
  const e = DCA();
  if (e === "deno") return { "X-Stainless-Lang": "js", "X-Stainless-Package-Version": Bl, "X-Stainless-OS": SW(Deno.build.os), "X-Stainless-Arch": bW(Deno.build.arch), "X-Stainless-Runtime": "deno", "X-Stainless-Runtime-Version": typeof Deno.version == "string" ? Deno.version : Deno.version?.deno ?? "unknown" };
  if (typeof EdgeRuntime < "u") return { "X-Stainless-Lang": "js", "X-Stainless-Package-Version": Bl, "X-Stainless-OS": "Unknown", "X-Stainless-Arch": `other:${EdgeRuntime}`, "X-Stainless-Runtime": "edge", "X-Stainless-Runtime-Version": globalThis.process?.version ?? "unknown" };
  if (e === "node") return { "X-Stainless-Lang": "js", "X-Stainless-Package-Version": Bl, "X-Stainless-OS": SW(globalThis.process.platform ?? "unknown"), "X-Stainless-Arch": bW(globalThis.process.arch ?? "unknown"), "X-Stainless-Runtime": "node", "X-Stainless-Runtime-Version": globalThis.process.version ?? "unknown" };
  const A = SCA();
  return A ? { "X-Stainless-Lang": "js", "X-Stainless-Package-Version": Bl, "X-Stainless-OS": "Unknown", "X-Stainless-Arch": "unknown", "X-Stainless-Runtime": `browser:${A.browser}`, "X-Stainless-Runtime-Version": A.version } : { "X-Stainless-Lang": "js", "X-Stainless-Package-Version": Bl, "X-Stainless-OS": "Unknown", "X-Stainless-Arch": "unknown", "X-Stainless-Runtime": "unknown", "X-Stainless-Runtime-Version": "unknown" };
};
function SCA() {
  if (typeof navigator > "u" || !navigator) return null;
  const e = [{ key: "edge", pattern: /Edge(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ }, { key: "ie", pattern: /MSIE(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ }, { key: "ie", pattern: /Trident(?:.*rv\:(\d+)\.(\d+)(?:\.(\d+))?)?/ }, { key: "chrome", pattern: /Chrome(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ }, { key: "firefox", pattern: /Firefox(?:\W+(\d+)\.(\d+)(?:\.(\d+))?)?/ }, { key: "safari", pattern: /(?:Version\W+(\d+)\.(\d+)(?:\.(\d+))?)?(?:\W+Mobile\S*)?\W+Safari/ }];
  for (const { key: A, pattern: t } of e) {
    const i = t.exec(navigator.userAgent);
    if (i) {
      const n = i[1] || 0, s = i[2] || 0, a = i[3] || 0;
      return { browser: A, version: `${n}.${s}.${a}` };
    }
  }
  return null;
}
const bW = (e) => e === "x32" ? "x32" : e === "x86_64" || e === "x64" ? "x64" : e === "arm" ? "arm" : e === "aarch64" || e === "arm64" ? "arm64" : e ? `other:${e}` : "unknown", SW = (e) => (e = e.toLowerCase(), e.includes("ios") ? "iOS" : e === "android" ? "Android" : e === "darwin" ? "MacOS" : e === "win32" ? "Windows" : e === "freebsd" ? "FreeBSD" : e === "openbsd" ? "OpenBSD" : e === "linux" ? "Linux" : e ? `Other:${e}` : "Unknown");
let MW;
const NU = () => MW ?? (MW = bCA()), vD = /* @__PURE__ */ new WeakMap(), rX = typeof globalThis.FinalizationRegistry == "function" ? new globalThis.FinalizationRegistry((e) => SC(e)) : null;
function MCA(e, A) {
  return () => e.removeEventListener("abort", A);
}
function LCA(e, A, t) {
  vD.set(e, MCA(A, t));
}
function NCA(e, A) {
  vD.has(A) && rX?.register(e, A, A);
}
function SC(e) {
  const A = vD.get(e);
  A && (vD.delete(e), rX?.unregister(e), A());
}
function kCA() {
  if (typeof fetch < "u") return fetch;
  throw new Error("`fetch` is not defined as a global; Either pass `fetch` to the client, `new Anthropic({ fetch })` or polyfill the global, `globalThis.fetch = fetch`");
}
function gX(...e) {
  const A = globalThis.ReadableStream;
  if (typeof A > "u") throw new Error("`ReadableStream` is not defined as a global; You will need to polyfill it, `globalThis.ReadableStream = ReadableStream`");
  return new A(...e);
}
function lX(e) {
  let A = Symbol.asyncIterator in e ? e[Symbol.asyncIterator]() : e[Symbol.iterator]();
  return gX({ start() {
  }, async pull(t) {
    const { done: i, value: n } = await A.next();
    i ? t.close() : t.enqueue(n);
  }, async cancel() {
    await A.return?.();
  } });
}
function vCA(e) {
  if (e[Symbol.asyncIterator]) return e[Symbol.asyncIterator]();
  const A = e.getReader();
  return { async next() {
    try {
      const t = await A.read();
      return t?.done && A.releaseLock(), t;
    } catch (t) {
      throw A.releaseLock(), t;
    }
  }, async return() {
    const t = A.cancel();
    return A.releaseLock(), await t, { done: true, value: void 0 };
  } };
}
const LW = typeof FinalizationRegistry > "u" ? void 0 : new FinalizationRegistry(async (e) => {
  try {
    await e.return?.();
  } catch {
  }
});
async function* kU(e) {
  const A = vCA(e), t = {};
  LW?.register(t, A, t);
  try {
    for await (const i of { [Symbol.asyncIterator]: () => A }) yield i;
  } finally {
    LW?.unregister(t);
  }
}
async function RCA(e) {
  if (e === null || typeof e != "object") return;
  if (e[Symbol.asyncIterator]) {
    await e[Symbol.asyncIterator]().return?.();
    return;
  }
  const A = e.getReader(), t = A.cancel();
  A.releaseLock(), await t;
}
const FCA = ({ headers: e, body: A }) => ({ bodyHeaders: { "content-type": "application/json" }, body: JSON.stringify(A) }), TE = "1.10.0", NW = /^(\d+)\.(\d+)\.(\d+)(-(.+))?$/;
function xCA(e) {
  const A = /* @__PURE__ */ new Set([e]), t = /* @__PURE__ */ new Set(), i = e.match(NW);
  if (!i) return () => false;
  const n = { major: +i[1], minor: +i[2], patch: +i[3], prerelease: i[4] };
  if (n.prerelease != null) return function(g) {
    return g === e;
  };
  function s(r) {
    return t.add(r), false;
  }
  function a(r) {
    return A.add(r), true;
  }
  return function(g) {
    if (A.has(g)) return true;
    if (t.has(g)) return false;
    const I = g.match(NW);
    if (!I) return s(g);
    const C = { major: +I[1], minor: +I[2], patch: +I[3], prerelease: I[4] };
    return C.prerelease != null || n.major !== C.major ? s(g) : n.major === 0 ? n.minor === C.minor && n.patch <= C.patch ? a(g) : s(g) : n.minor <= C.minor ? a(g) : s(g);
  };
}
const GCA = xCA(TE), UCA = TE.split(".")[0], RD = Symbol.for(`opentelemetry.js.api.${UCA}`), FD = typeof globalThis == "object" ? globalThis : typeof self == "object" ? self : typeof window == "object" ? window : typeof global == "object" ? global : {};
function jCA() {
  return Object.defineProperty({}, "version", { value: TE, enumerable: true, writable: false, configurable: false });
}
function dQ(e, A, t, i = false) {
  var n;
  const s = FD[RD] = (n = FD[RD]) !== null && n !== void 0 ? n : jCA();
  if (!i && s[e]) {
    const a = new Error(`@opentelemetry/api: Attempted duplicate registration of API: ${e}`);
    return t.error(a.stack || a.message), false;
  }
  if (s.version !== "1.10.0") {
    const a = new Error(`@opentelemetry/api: Registration of version v${s.version} for ${e} does not match previously registered API v${TE}`);
    return t.error(a.stack || a.message), false;
  }
  return s[e] = A, t.debug(`@opentelemetry/api: Registered a global for ${e} v${TE}.`), true;
}
let kW;
function rc(e) {
  const A = FD[RD];
  if (A != null) {
    if (A !== kW) {
      if (!A.version || !GCA(A.version)) return;
      kW = A;
    }
    return A[e];
  }
}
function hQ(e, A) {
  A.debug(`@opentelemetry/api: Unregistering a global for ${e} v${TE}.`);
  const t = FD[RD];
  t && delete t[e];
}
var JCA = class {
  constructor(e) {
    this._namespace = e.namespace || "DiagComponentLogger";
  }
  debug(...e) {
    return Gd("debug", this._namespace, e);
  }
  error(...e) {
    return Gd("error", this._namespace, e);
  }
  info(...e) {
    return Gd("info", this._namespace, e);
  }
  warn(...e) {
    return Gd("warn", this._namespace, e);
  }
  verbose(...e) {
    return Gd("verbose", this._namespace, e);
  }
};
function Gd(e, A, t) {
  const i = rc("diag");
  if (i) return i[e](A, ...t);
}
function YCA(e, A) {
  e < 0 ? e = 0 : e > 9999 && (e = 9999), A = A || {};
  function t(i, n) {
    const s = A[i];
    return typeof s == "function" && e >= n ? s.bind(A) : function() {
    };
  }
  return { error: t("error", 30), warn: t("warn", 50), info: t("info", 60), debug: t("debug", 70), verbose: t("verbose", 80) };
}
const TCA = "diag";
var eo = class IX {
  static instance() {
    return this._instance || (this._instance = new IX()), this._instance;
  }
  constructor() {
    function A(n) {
      return function(...s) {
        const a = rc("diag");
        if (a) return a[n](...s);
      };
    }
    const t = this, i = (n, s = { logLevel: 60 }) => {
      var a;
      if (n === t) {
        var r;
        const B = new Error("Cannot use diag as the logger for itself. Please use a DiagLogger implementation like ConsoleDiagLogger or a custom implementation");
        return t.error((r = B.stack) !== null && r !== void 0 ? r : B.message), false;
      }
      typeof s == "number" && (s = { logLevel: s });
      const g = rc("diag"), I = YCA((a = s.logLevel) !== null && a !== void 0 ? a : 60, n);
      if (g && !s.suppressOverrideMessage) {
        var C;
        const B = (C = new Error().stack) !== null && C !== void 0 ? C : "<failed to generate stacktrace>";
        g.warn(`Current logger will be overwritten from ${B}`), I.warn(`Current logger will overwrite one already registered from ${B}`);
      }
      return dQ("diag", I, t, true);
    };
    t.setLogger = i, t.disable = () => {
      hQ(TCA, t);
    }, t.createComponentLogger = (n) => new JCA(n), t.verbose = A("verbose"), t.debug = A("debug"), t.info = A("info"), t.warn = A("warn"), t.error = A("error");
  }
}, OCA = class Wh {
  constructor(A) {
    this._entries = A ? new Map(A) : /* @__PURE__ */ new Map();
  }
  getEntry(A) {
    const t = this._entries.get(A);
    if (t) return Object.assign({}, t);
  }
  getAllEntries() {
    return Array.from(this._entries.entries());
  }
  setEntry(A, t) {
    const i = new Wh(this._entries);
    return i._entries.set(A, t), i;
  }
  removeEntry(A) {
    const t = new Wh(this._entries);
    return t._entries.delete(A), t;
  }
  removeEntries(...A) {
    const t = new Wh(this._entries);
    for (const i of A) t._entries.delete(i);
    return t;
  }
  clear() {
    return new Wh();
  }
};
eo.instance();
function HCA(e = {}) {
  return new OCA(new Map(Object.entries(e)));
}
function cX(e) {
  return Symbol.for(e);
}
const _CA = new class EF {
  constructor(A) {
    const t = this;
    t._currentContext = A ? new Map(A) : /* @__PURE__ */ new Map(), t.getValue = (i) => t._currentContext.get(i), t.setValue = (i, n) => {
      const s = new EF(t._currentContext);
      return s._currentContext.set(i, n), s;
    }, t.deleteValue = (i) => {
      const n = new EF(t._currentContext);
      return n._currentContext.delete(i), n;
    };
  }
}();
var WCA = class {
  constructor() {
  }
  createGauge(e, A) {
    return euA;
  }
  createHistogram(e, A) {
    return tuA;
  }
  createCounter(e, A) {
    return AuA;
  }
  createUpDownCounter(e, A) {
    return iuA;
  }
  createObservableGauge(e, A) {
    return suA;
  }
  createObservableCounter(e, A) {
    return nuA;
  }
  createObservableUpDownCounter(e, A) {
    return auA;
  }
  addBatchObservableCallback(e, A) {
  }
  removeBatchObservableCallback(e) {
  }
}, iS = class {
}, KCA = class extends iS {
  add(e, A) {
  }
}, ZCA = class extends iS {
  add(e, A) {
  }
}, qCA = class extends iS {
  record(e, A) {
  }
}, VCA = class extends iS {
  record(e, A) {
  }
}, vU = class {
  addCallback(e) {
  }
  removeCallback(e) {
  }
}, PCA = class extends vU {
}, zCA = class extends vU {
}, XCA = class extends vU {
};
const $CA = new WCA(), AuA = new KCA(), euA = new qCA(), tuA = new VCA(), iuA = new ZCA(), nuA = new PCA(), suA = new zCA(), auA = new XCA();
var CX = class {
  emit(e) {
  }
  enabled() {
    return false;
  }
};
const ouA = new CX(), ruA = { get(e, A) {
  if (e != null) return e[A];
}, keys(e) {
  return e == null ? [] : Object.keys(e);
} }, guA = { set(e, A, t) {
  e != null && (e[A] = t);
} }, luA = "0000000000000000", IuA = "00000000000000000000000000000000", cuA = { traceId: IuA, spanId: luA, traceFlags: 0 };
var sf = class {
  constructor(e = cuA) {
    this._spanContext = e;
  }
  spanContext() {
    return this._spanContext;
  }
  setAttribute(e, A) {
    return this;
  }
  setAttributes(e) {
    return this;
  }
  addEvent(e, A) {
    return this;
  }
  addLink(e) {
    return this;
  }
  addLinks(e) {
    return this;
  }
  setStatus(e) {
    return this;
  }
  updateName(e) {
    return this;
  }
  end(e) {
  }
  isRecording() {
    return false;
  }
  recordException(e, A) {
  }
};
const z0 = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
function uX(e, A) {
  if (typeof e != "string" || e.length !== A) return false;
  let t = 0;
  for (let i = 0; i < e.length; i += 4) t += (z0[e.charCodeAt(i)] | 0) + (z0[e.charCodeAt(i + 1)] | 0) + (z0[e.charCodeAt(i + 2)] | 0) + (z0[e.charCodeAt(i + 3)] | 0);
  return t === A;
}
function CuA(e) {
  return uX(e, 32) && e !== "00000000000000000000000000000000";
}
function uuA(e) {
  return uX(e, 16) && e !== "0000000000000000";
}
function BX(e) {
  return CuA(e.traceId) && uuA(e.spanId);
}
function BuA(e) {
  return new sf(e);
}
var EuA = class {
  active() {
    return _CA;
  }
  with(e, A, t, ...i) {
    return A.call(t, ...i);
  }
  bind(e, A) {
    return A;
  }
  enable() {
    return this;
  }
  disable() {
    return this;
  }
  attach(e) {
    return { dispose() {
    } };
  }
};
const dk = "context", QuA = new EuA(), duA = Object.freeze({ dispose: () => {
} });
var nS = class EX {
  constructor() {
    this._attachUnsupportedWarned = false;
  }
  static getInstance() {
    return this._instance || (this._instance = new EX()), this._instance;
  }
  setGlobalContextManager(A) {
    return dQ(dk, A, eo.instance());
  }
  active() {
    return this._getContextManager().active();
  }
  with(A, t, i, ...n) {
    return this._getContextManager().with(A, t, i, ...n);
  }
  bind(A, t) {
    return this._getContextManager().bind(A, t);
  }
  attach(A) {
    const t = this._getContextManager();
    return t.attach ? t.attach(A) : (this._attachUnsupportedWarned || (this._attachUnsupportedWarned = true, eo.instance().warn("The current ContextManager does not implement attach(). The context will not be attached. Use a ContextManager that supports attach() (e.g. AsyncLocalStorageContextManager) or use with()/bind() instead.")), duA);
  }
  _getContextManager() {
    return rc(dk) || QuA;
  }
  disable() {
    this._getContextManager().disable(), hQ(dk, eo.instance());
  }
};
const RU = cX("OpenTelemetry Context Key SPAN");
function FU(e) {
  return e.getValue(RU) || void 0;
}
function huA() {
  return FU(nS.getInstance().active());
}
function xU(e, A) {
  return e.setValue(RU, A);
}
function fuA(e) {
  return e.deleteValue(RU);
}
function muA(e, A) {
  return xU(e, new sf(A));
}
function QX(e) {
  var A;
  return (A = FU(e)) === null || A === void 0 ? void 0 : A.spanContext();
}
const hk = nS.getInstance();
var dX = class {
  startSpan(e, A, t = hk.active()) {
    if (A?.root) return new sf();
    const i = t && QX(t);
    return puA(i) && BX(i) ? new sf(i) : new sf();
  }
  startActiveSpan(e, A, t, i) {
    var n;
    let s, a, r;
    if (arguments.length < 2) return;
    arguments.length === 2 ? r = A : arguments.length === 3 ? (s = A, r = t) : (s = A, a = t, r = i);
    const g = (n = a) !== null && n !== void 0 ? n : hk.active(), I = this.startSpan(e, s, g), C = xU(g, I);
    return hk.with(C, r, void 0, I);
  }
};
function puA(e) {
  return e !== null && typeof e == "object" && "spanId" in e && typeof e.spanId == "string" && "traceId" in e && typeof e.traceId == "string" && "traceFlags" in e && typeof e.traceFlags == "number";
}
const wuA = new dX();
var yuA = class {
  constructor(e, A, t, i) {
    this._provider = e, this.name = A, this.version = t, this.options = i;
  }
  startSpan(e, A, t) {
    return this._getTracer().startSpan(e, A, t);
  }
  startActiveSpan(e, A, t, i) {
    const n = this._getTracer();
    return Reflect.apply(n.startActiveSpan, n, arguments);
  }
  _getTracer() {
    if (this._delegate) return this._delegate;
    const e = this._provider.getDelegateTracer(this.name, this.version, this.options);
    return e ? (this._delegate = e, this._delegate) : wuA;
  }
};
let sS = function(e) {
  return e[e.INTERNAL = 0] = "INTERNAL", e[e.SERVER = 1] = "SERVER", e[e.CLIENT = 2] = "CLIENT", e[e.PRODUCER = 3] = "PRODUCER", e[e.CONSUMER = 4] = "CONSUMER", e;
}({}), Au = function(e) {
  return e[e.UNSET = 0] = "UNSET", e[e.OK = 1] = "OK", e[e.ERROR = 2] = "ERROR", e;
}({});
var DuA = class {
  getTracer(e, A, t) {
    return new dX();
  }
};
const buA = new DuA();
var vW = class {
  getTracer(e, A, t) {
    var i;
    return (i = this.getDelegateTracer(e, A, t)) !== null && i !== void 0 ? i : new yuA(this, e, A, t);
  }
  getDelegate() {
    var e;
    return (e = this._delegate) !== null && e !== void 0 ? e : buA;
  }
  setDelegate(e) {
    this._delegate = e;
  }
  getDelegateTracer(e, A, t) {
    var i;
    return (i = this._delegate) === null || i === void 0 ? void 0 : i.getTracer(e, A, t);
  }
};
const to = nS.getInstance();
eo.instance();
var SuA = class {
  getLogger(e, A, t) {
    return new CX();
  }
};
const MuA = new SuA();
var LuA = class {
  constructor(e, A, t, i) {
    this._provider = e, this.name = A, this.version = t, this.options = i;
  }
  emit(e) {
    this._getLogger().emit(e);
  }
  enabled(e) {
    return this._getLogger().enabled(e);
  }
  _getLogger() {
    if (this._delegate) return this._delegate;
    const e = this._provider._getDelegateLogger(this.name, this.version, this.options);
    return e ? (this._delegate = e, this._delegate) : ouA;
  }
}, RW = class {
  getLogger(e, A, t) {
    var i;
    return (i = this._getDelegateLogger(e, A, t)) !== null && i !== void 0 ? i : new LuA(this, e, A, t);
  }
  _getDelegate() {
    var e;
    return (e = this._delegate) !== null && e !== void 0 ? e : MuA;
  }
  _setDelegate(e) {
    this._delegate = e;
  }
  _getDelegateLogger(e, A, t) {
    var i;
    return (i = this._delegate) === null || i === void 0 ? void 0 : i.getLogger(e, A, t);
  }
};
const fk = "logs";
var NuA = class hX {
  constructor() {
    this._proxyLoggerProvider = new RW();
  }
  static getInstance() {
    return this._instance || (this._instance = new hX()), this._instance;
  }
  setGlobalLoggerProvider(A) {
    const t = dQ(fk, A, eo.instance());
    return t && this._proxyLoggerProvider._setDelegate(A), t;
  }
  getLoggerProvider() {
    return rc(fk) || this._proxyLoggerProvider;
  }
  getLogger(A, t, i) {
    return this.getLoggerProvider().getLogger(A, t, i);
  }
  disable() {
    hQ(fk, eo.instance()), this._proxyLoggerProvider = new RW();
  }
};
NuA.getInstance();
var kuA = class {
  getMeter(e, A, t) {
    return $CA;
  }
};
const vuA = new kuA(), mk = "metrics";
var RuA = class fX {
  constructor() {
  }
  static getInstance() {
    return this._instance || (this._instance = new fX()), this._instance;
  }
  setGlobalMeterProvider(A) {
    return dQ(mk, A, eo.instance());
  }
  getMeterProvider() {
    return rc(mk) || vuA;
  }
  getMeter(A, t, i) {
    return this.getMeterProvider().getMeter(A, t, i);
  }
  disable() {
    hQ(mk, eo.instance());
  }
};
RuA.getInstance();
var FuA = class {
  inject(e, A) {
  }
  extract(e, A) {
    return e;
  }
  fields() {
    return [];
  }
};
const GU = cX("OpenTelemetry Baggage Key");
function mX(e) {
  return e.getValue(GU) || void 0;
}
function xuA() {
  return mX(nS.getInstance().active());
}
function GuA(e, A) {
  return e.setValue(GU, A);
}
function UuA(e) {
  return e.deleteValue(GU);
}
const pk = "propagation", juA = new FuA();
var JuA = class pX {
  constructor() {
    this.createBaggage = HCA, this.getBaggage = mX, this.getActiveBaggage = xuA, this.setBaggage = GuA, this.deleteBaggage = UuA;
  }
  static getInstance() {
    return this._instance || (this._instance = new pX()), this._instance;
  }
  setGlobalPropagator(A) {
    return dQ(pk, A, eo.instance());
  }
  inject(A, t, i = guA) {
    return this._getGlobalPropagator().inject(A, t, i);
  }
  extract(A, t, i = ruA) {
    return this._getGlobalPropagator().extract(A, t, i);
  }
  fields() {
    return this._getGlobalPropagator().fields();
  }
  disable() {
    hQ(pk, eo.instance());
  }
  _getGlobalPropagator() {
    return rc(pk) || juA;
  }
};
const wX = JuA.getInstance(), wk = "trace";
var YuA = class yX {
  constructor() {
    this._proxyTracerProvider = new vW(), this.wrapSpanContext = BuA, this.isSpanContextValid = BX, this.deleteSpan = fuA, this.getSpan = FU, this.getActiveSpan = huA, this.getSpanContext = QX, this.setSpan = xU, this.setSpanContext = muA;
  }
  static getInstance() {
    return this._instance || (this._instance = new yX()), this._instance;
  }
  setGlobalTracerProvider(A) {
    const t = dQ(wk, this._proxyTracerProvider, eo.instance());
    return t && this._proxyTracerProvider.setDelegate(A), t;
  }
  getTracerProvider() {
    return rc(wk) || this._proxyTracerProvider;
  }
  getTracer(A, t) {
    return this.getTracerProvider().getTracer(A, t);
  }
  disable() {
    hQ(wk, eo.instance()), this._proxyTracerProvider = new vW();
  }
};
const eu = YuA.getInstance();
function TuA(e) {
  let A = 0;
  for (const n of e) A += n.length;
  const t = new Uint8Array(A);
  let i = 0;
  for (const n of e) t.set(n, i), i += n.length;
  return t;
}
let FW;
function UU(e) {
  let A;
  return (FW ?? (A = new globalThis.TextEncoder(), FW = A.encode.bind(A)))(e);
}
let xW;
function QF(e) {
  let A;
  return (xW ?? (A = new globalThis.TextDecoder(), xW = A.decode.bind(A)))(e);
}
var Ya, Ta, DX = (() => {
  class e {
    constructor() {
      Ya.set(this, void 0), Ta.set(this, void 0), jA(this, Ya, new Uint8Array()), jA(this, Ta, null);
    }
    decode(t) {
      if (t == null) return [];
      const i = t instanceof ArrayBuffer ? new Uint8Array(t) : typeof t == "string" ? UU(t) : t;
      jA(this, Ya, TuA([U(this, Ya, "f"), i]));
      const n = [];
      let s;
      for (; (s = OuA(U(this, Ya, "f"), U(this, Ta, "f"))) != null; ) {
        if (s.carriage && U(this, Ta, "f") == null) {
          jA(this, Ta, s.index);
          continue;
        }
        if (U(this, Ta, "f") != null && (s.index !== U(this, Ta, "f") + 1 || s.carriage)) {
          n.push(QF(U(this, Ya, "f").subarray(0, U(this, Ta, "f") - 1))), jA(this, Ya, U(this, Ya, "f").subarray(U(this, Ta, "f"))), jA(this, Ta, null);
          continue;
        }
        const a = U(this, Ta, "f") !== null ? s.preceding - 1 : s.preceding, r = QF(U(this, Ya, "f").subarray(0, a));
        n.push(r), jA(this, Ya, U(this, Ya, "f").subarray(s.index)), jA(this, Ta, null);
      }
      return n;
    }
    flush() {
      return U(this, Ya, "f").length ? this.decode(`
`) : [];
    }
  }
  return Ya = /* @__PURE__ */ new WeakMap(), Ta = /* @__PURE__ */ new WeakMap(), e.NEWLINE_CHARS = /* @__PURE__ */ new Set([`
`, "\r"]), e.NEWLINE_REGEXP = /\r\n|[\n\r]/g, e;
})();
function OuA(e, A) {
  for (let n = A ?? 0; n < e.length; n++) {
    if (e[n] === 10) return { preceding: n, index: n + 1, carriage: false };
    if (e[n] === 13) return { preceding: n, index: n + 1, carriage: true };
  }
  return null;
}
var HuA = {};
const Jt = (e) => {
  if (typeof globalThis.process < "u") return HuA?.[e]?.trim() || void 0;
  if (typeof globalThis.Deno < "u") return globalThis.Deno.env?.get?.(e)?.trim() || void 0;
}, xD = "warn", GD = { off: 0, error: 200, warn: 300, info: 400, debug: 500 }, dF = (e, A, t) => {
  if (e) {
    if (wCA(GD, e)) return e;
    t.warn(`${A} was set to ${JSON.stringify(e)}, expected one of ${JSON.stringify(Object.keys(GD))}`);
  }
};
function uE() {
}
function X0(e, A, t) {
  return !A || GD[e] > GD[t] ? uE : A[e].bind(A);
}
const _uA = { error: uE, warn: uE, info: uE, debug: uE };
let GW = /* @__PURE__ */ new WeakMap();
function hF(e, A) {
  const t = GW.get(e);
  if (t && t[0] === A) return t[1];
  const i = { error: X0("error", e, A), warn: X0("warn", e, A), info: X0("info", e, A), debug: X0("debug", e, A) };
  return GW.set(e, [A, i]), i;
}
function jt(e) {
  const A = e.logger, t = e.logLevel ?? "off";
  return A ? hF(A, t) : _uA;
}
let UW, yk;
function bX() {
  const e = Jt("ANTHROPIC_LOG");
  return (!yk || e !== UW) && (UW = e, yk = hF(console, dF(e, "process.env['ANTHROPIC_LOG']", hF(console, xD)) ?? xD)), yk;
}
function HI(e, A, t) {
  e.debug !== uE && e.debug(A, WuA(t));
}
const WuA = (e) => (e.options && (e.options = { ...e.options }, delete e.options.headers, delete e.options.__span), e.headers && (e.headers = Object.fromEntries((e.headers instanceof Headers ? [...e.headers] : Object.entries(e.headers)).map(([A, t]) => [A, A.toLowerCase() === "authorization" || A.toLowerCase() === "proxy-authorization" || A.toLowerCase() === "api-key" || A.toLowerCase() === "x-api-key" || A.toLowerCase() === "x-amz-security-token" || A.toLowerCase() === "cookie" || A.toLowerCase() === "set-cookie" ? "***" : t]))), "retryOfRequestLogID" in e && (e.retryOfRequestLogID && (e.retryOf = e.retryOfRequestLogID), delete e.retryOfRequestLogID), e);
var Ud, kl = (() => {
  class e {
    constructor(t, i, n) {
      this.iterator = t, Ud.set(this, void 0), this.controller = i, jA(this, Ud, n);
    }
    static rawEvents(t, i = new AbortController()) {
      return jW(t, i);
    }
    static fromSSEResponse(t, i, n) {
      let s = false;
      const a = n ? jt(n) : console;
      async function* r() {
        if (s) throw new Ue("Cannot iterate over a consumed stream, use `.tee()` to split the stream.");
        s = true;
        let g = false;
        try {
          for await (const I of jW(t, i)) if (I.event !== "ping" && I.event !== null) if (I.event === "error") {
            const C = oX(I.data) ?? I.data, B = C?.error?.type;
            throw new Gi(void 0, C, void 0, t.headers, B);
          } else {
            if (!I.data) continue;
            try {
              yield JSON.parse(I.data);
            } catch (C) {
              throw a.error("Could not parse message into JSON:", I.data), a.error("From chunk:", I.raw), C;
            }
          }
          g = true;
        } catch (I) {
          if (xC(I)) return;
          throw I;
        } finally {
          g || i.abort(), SC(i);
        }
      }
      return new e(r, i, n);
    }
    static fromReadableStream(t, i, n) {
      let s = false;
      async function* a() {
        const g = new DX(), I = kU(t);
        for await (const C of I) for (const B of g.decode(C)) yield B;
        for (const C of g.flush()) yield C;
      }
      async function* r() {
        if (s) throw new Ue("Cannot iterate over a consumed stream, use `.tee()` to split the stream.");
        s = true;
        let g = false;
        try {
          for await (const I of a()) g || I && (yield JSON.parse(I));
          g = true;
        } catch (I) {
          if (xC(I)) return;
          throw I;
        } finally {
          g || i.abort(), SC(i);
        }
      }
      return new e(r, i, n);
    }
    [(Ud = /* @__PURE__ */ new WeakMap(), Symbol.asyncIterator)]() {
      return this.iterator();
    }
    tee() {
      const t = [], i = [], n = this[Symbol.asyncIterator](), s = (a) => ({ next: () => {
        if (a.length === 0) {
          const r = n.next();
          t.push(r), i.push(r);
        }
        return a.shift();
      } });
      return [new e(() => s(t), this.controller, U(this, Ud, "f")), new e(() => s(i), this.controller, U(this, Ud, "f"))];
    }
    toReadableStream() {
      const t = this;
      let i;
      return gX({ async start() {
        i = t[Symbol.asyncIterator]();
      }, async pull(n) {
        try {
          const { value: s, done: a } = await i.next();
          if (a) return n.close();
          const r = UU(JSON.stringify(s) + `
`);
          n.enqueue(r);
        } catch (s) {
          n.error(s);
        }
      }, async cancel() {
        await i.return?.();
      } });
    }
  }
  return e;
})();
async function* jW(e, A) {
  if (!e.body) throw A.abort(), typeof globalThis.navigator < "u" && globalThis.navigator.product === "ReactNative" ? new Ue("The default react-native fetch implementation does not support streaming. Please use expo/fetch: https://docs.expo.dev/versions/latest/sdk/expo/#expofetch-api") : new Ue("Attempted to iterate over a response with no body");
  const t = new TextDecoder("utf-8", { ignoreBOM: true });
  let i = "", n = false, s = null, a = [], r = [];
  const g = (I) => {
    if (I.charCodeAt(0) === 65279 && (I = I.slice(1)), !I) {
      if (!s && !a.length) return null;
      const E = { event: s, data: a.join(`
`), raw: r };
      return s = null, a = [], r = [], E;
    }
    r.push(I);
    const C = I.indexOf(":");
    if (C === 0) return null;
    const B = C === -1 ? I : I.slice(0, C);
    if (B !== "event" && B !== "data") return null;
    const c = C === -1 ? "" : I.slice(I.charCodeAt(C + 1) === 32 ? C + 2 : C + 1);
    return B === "event" ? s = c : a.push(c), null;
  };
  for await (const I of kU(e.body)) {
    if (I == null) continue;
    const C = t.decode(typeof I == "string" ? UU(I) : I, { stream: true });
    if (i += C, !n && !C.includes(`
`) && !C.includes("\r")) continue;
    let B = 0;
    if (i.includes("\r")) for (let c = 0; c < i.length; c++) {
      const E = i[c];
      if (E !== `
` && E !== "\r") continue;
      if (E === "\r" && c + 1 === i.length) break;
      const d = g(i.slice(B, c));
      E === "\r" && i[c + 1] === `
` && c++, B = c + 1, d && (yield d);
    }
    else {
      let c;
      for (; (c = i.indexOf(`
`, B)) !== -1; ) {
        const E = g(i.slice(B, c));
        B = c + 1, E && (yield E);
      }
    }
    i = i.slice(B), n = i.endsWith("\r");
  }
  if (i += t.decode(), i) for (const I of i.replace(/\r$/, "").split(/\r\n|[\n\r]/)) {
    const C = g(I);
    C && (yield C);
  }
}
const SX = Symbol.for("brand.privateNullableHeaders");
function* KuA(e) {
  if (!e) return;
  if (SX in e) {
    const { values: i, nulls: n } = e;
    yield* i.entries();
    for (const s of n) yield [s, null];
    return;
  }
  let A = false, t;
  e instanceof Headers ? t = e.entries() : BF(e) ? t = e : (A = true, t = Object.entries(e ?? {}));
  for (let i of t) {
    const n = i[0];
    if (typeof n != "string") throw new TypeError("expected header name to be a string");
    const s = BF(i[1]) ? i[1] : [i[1]];
    let a = false;
    for (const r of s) r !== void 0 && (A && !a && (a = true, yield [n, Zy]), yield [n, r]);
  }
}
const Zy = Symbol("clear"), ZuA = /* @__PURE__ */ new Set(["x-stainless-helper"]), MX = (e, A) => {
  const t = e ? e.split(",").map((i) => i.trim()).filter(Boolean) : [];
  for (const i of A.split(",").map((n) => n.trim())) i && !t.includes(i) && t.push(i);
  return t.join(", ");
}, QA = (e) => {
  const A = new Headers(), t = /* @__PURE__ */ new Set();
  for (const i of e) {
    const n = /* @__PURE__ */ new Set();
    for (const [s, a] of KuA(i)) {
      const r = s.toLowerCase();
      if (ZuA.has(r)) {
        if (a === Zy) continue;
        a === null ? (A.delete(s), t.add(r)) : (A.set(s, MX(A.get(s), a)), t.delete(r));
        continue;
      }
      (a === Zy || !n.has(r)) && (A.delete(s), n.add(r), a === Zy) || (a === null ? (A.delete(s), t.add(r)) : (A.append(s, a), t.delete(r)));
    }
  }
  return { [SX]: true, values: A, nulls: t };
}, JW = "com.anthropic.sdk.typescript", quA = "error.type", jU = "gen_ai.conversation.id", aS = "gen_ai.provider.name", VuA = "http.request.method", PuA = "http.request.resend_count", JU = "http.response.status_code", zuA = "http.route", XuA = "server.address", $uA = "server.port", ABA = "url.full", eBA = "url.path", tBA = "url.query", iBA = "url.scheme", nBA = "anthropic.session.thread.id", sBA = 75e4;
function aBA(e) {
  const { tracerProvider: A, propagation: t, traces: i } = e === false ? { traces: false } : e ?? oBA(), { enabled: n, contentMode: s, maxContentBytes: a } = typeof i == "boolean" ? { enabled: i } : i ?? {};
  return Object.freeze({ tracerProvider: A, propagation: t ?? true, traces: Object.freeze({ enabled: n ?? true, contentMode: s === "content" ? "content" : "metadata_only", maxContentBytes: a !== void 0 && Number.isInteger(a) && a >= 1 ? a : sBA }) });
}
function oBA() {
  return { propagation: Jt("ANTHROPIC_OPEN_TELEMETRY_PROPAGATION")?.toLowerCase() !== "false", traces: { enabled: Jt("ANTHROPIC_OPEN_TELEMETRY")?.toLowerCase() !== "false", contentMode: Jt("ANTHROPIC_OPEN_TELEMETRY_TRACES_CONTENT_MODE")?.toLowerCase() === "content" ? "content" : "metadata_only", maxContentBytes: Number(/^\d+$/.exec(Jt("ANTHROPIC_OPEN_TELEMETRY_TRACES_MAX_CONTENT_BYTES") ?? "")?.[0] ?? NaN) } };
}
function rBA(e, A, t) {
  if (!e.traces.enabled) return;
  const i = t !== void 0 ? `${JW}.${t}` : JW;
  return (e.tracerProvider ?? eu.getTracerProvider()).getTracer(i, A);
}
function bi(e, A) {
  try {
    return A();
  } catch (t) {
    e && jt(e).debug("could not record telemetry", t);
    return;
  }
}
function X(e, A, t, i) {
  if (t?.__span) return t.__span;
  const n = e._tracer;
  if (n) return bi(e, () => {
    const s = Date.now(), a = i?.attributes?.[nBA], r = t?.openTelemetry?.conversationId ?? (typeof a == "string" ? a : void 0), g = n.startSpan(A, { kind: sS.CLIENT, attributes: { [aS]: e._genAIProviderName, ...cBA(e.baseURL), ...r != null ? { [jU]: r } : void 0, ...i?.route != null ? { [zuA]: i.route } : void 0, ...lBA(e, A, i?.request), ...i?.attributes } });
    if (!g.isRecording() && !(e.openTelemetry.propagation ? Object.keys(vX(g)).length > 0 : eu.isSpanContextValid(g.spanContext()))) return;
    const { request: I, ...C } = i ?? {};
    return { ...C, span: g, name: A, startTime: s };
  });
}
function gBA(e, A) {
  if (e.createdIDAttribute === void 0 || typeof A != "object" || A === null) return;
  const t = A[e.createdIDField ?? "id"];
  typeof t == "string" && e.span.setAttribute(e.createdIDAttribute, t);
}
const YU = { "anthropic.messages.create": { constants: { "gen_ai.operation.name": "chat" }, request: [["gen_ai.request.model", ["model"], "string"], ["gen_ai.request.max_tokens", ["max_tokens"], "integer"], ["gen_ai.request.reasoning.level", ["output_config", "effort"], "string"], ["anthropic.request.service_tier", ["service_tier"], "string"], ["anthropic.thinking.type", ["thinking", "type"], "string"], ["anthropic.thinking.budget_tokens", ["thinking", "budget_tokens"], "integer"]], requestHeaders: [["anthropic.beta", "anthropic-beta", { array: "string" }]], stream: "gen_ai.request.stream", response: [["gen_ai.response.id", ["id"], "string"], ["gen_ai.response.model", ["model"], "string"], ["gen_ai.usage.cache_write.input_tokens", ["usage", "cache_creation_input_tokens"], "integer"], ["gen_ai.usage.cache_read.input_tokens", ["usage", "cache_read_input_tokens"], "integer"], ["anthropic.usage.cache_creation.ephemeral_5m_input_tokens", ["usage", "cache_creation", "ephemeral_5m_input_tokens"], "integer"], ["anthropic.usage.cache_creation.ephemeral_1h_input_tokens", ["usage", "cache_creation", "ephemeral_1h_input_tokens"], "integer"], ["anthropic.response.service_tier", ["usage", "service_tier"], "string"], ["gen_ai.usage.output_tokens", ["usage", "output_tokens"], "integer"], ["gen_ai.usage.reasoning.output_tokens", ["usage", "output_tokens_details", "thinking_tokens"], "integer"], ["anthropic.message.stop_reason", ["stop_reason"], "string"]] }, "anthropic.messages.count_tokens": { request: [["gen_ai.request.model", ["model"], "string"]], response: [["anthropic.message.count_tokens.input_tokens", ["input_tokens"], "integer"]] }, "anthropic.sessions.create": { request: [["anthropic.session.environment.id", ["environment_id"], "string"]], response: [["gen_ai.agent.name", ["agent", "name"], "string"], ["gen_ai.request.model", ["agent", "model", "id"], "string"]] } };
function lBA(e, A, t) {
  const i = YU[A];
  if (!i) return {};
  const n = { ...i.constants };
  for (const [a, r, g] of i.request ?? []) {
    const I = bi(e, () => TU(NX(t?.body, r), g));
    I !== void 0 && (n[a] = I);
  }
  const { requestHeaders: s } = i;
  return s && bi(e, () => {
    const a = QA([e._options.defaultHeaders, t?.headers]).values;
    for (const [r, g, I] of s) {
      const C = IBA(a.get(g), I);
      C !== void 0 && (n[r] = C);
    }
  }), i.stream !== void 0 && t?.stream && (n[i.stream] = true), n;
}
function LX(e, A, t) {
  for (const [i, n, s] of YU[A]?.response ?? []) try {
    const a = TU(NX(t, n), s);
    a !== void 0 && e.setAttribute(i, a);
  } catch {
  }
}
function NX(e, A) {
  let t = e;
  for (const i of A) {
    if (typeof t != "object" || t === null) return;
    t = t[i];
  }
  return t;
}
function TU(e, A) {
  if (typeof A == "object") return Array.isArray(e) && e.every((t) => TU(t, A.array) !== void 0) ? [...e] : void 0;
  switch (typeof e) {
    case "string":
      return A === "string" || A === "unknown" ? e : void 0;
    case "boolean":
      return A === "boolean" || A === "unknown" ? e : void 0;
    case "number":
      return A === "integer" || A === "number" || A === "unknown" ? e : void 0;
    default:
      return;
  }
}
function IBA(e, A) {
  const t = (e ?? "").split(",").map((i) => i.trim()).filter(Boolean);
  if (!(e == null || t.length === 0)) return typeof A == "object" ? t : e;
}
function cBA(e) {
  try {
    const { hostname: A, port: t, protocol: i } = new URL(e);
    return { [XuA]: A.replace(/^\[(.*)\]$/, "$1"), [$uA]: t ? Number(t) : i === "http:" ? 80 : 443 };
  } catch {
    return {};
  }
}
function CBA(e, A, t, i = false) {
  if (e.attempts = (e.attempts ?? 0) + 1, e.attempts > 1) {
    e.span.setAttribute(PuA, e.attempts - 1);
    return;
  }
  e.span.setAttribute(VuA, A);
  try {
    const { protocol: n, host: s, pathname: a, search: r } = new URL(t), g = BBA(r.slice(1), e.queryParams, e.contentQueryParams);
    if (e.span.setAttributes({ [iBA]: n.slice(0, -1), [eBA]: a }), g?.content && !i) return;
    e.span.setAttributes({ ...g !== void 0 ? { [tBA]: g.value } : void 0, [ABA]: `${n}//${s}${a}${g !== void 0 ? `?${g.value}` : ""}` });
  } catch {
  }
}
const uBA = ["email", "path_prefix", "expected_content_sha256"];
function BBA(e, A, t) {
  if (!e || !A?.length) return;
  let i = false;
  const n = e.split("&").filter((s) => {
    try {
      const a = decodeURIComponent(s.split("=", 1)[0]), r = A.includes(a) || !a.endsWith("[]") ? a : a.slice(0, -2);
      return A.includes(r) ? (i || (i = uBA.includes(r) || !!t?.includes(r)), true) : false;
    } catch {
      return false;
    }
  });
  return n.length ? { value: n.join("&"), content: i } : void 0;
}
function EBA(e, A) {
  const t = QA([A]).values;
  for (const [i, n] of Object.entries(vX(e))) t.set(i, n);
  return t;
}
function af(e, A) {
  if (e.isRecording()) try {
    switch (dBA(e, A), OU(e, A.response ?? (A.status === "error" && A.error instanceof Gi ? A.error : void 0)), A.status) {
      case "success":
        A.options.__span && LX(e, A.options.__span.name, A.data), e.setStatus({ code: Au.OK });
        break;
      case "error":
        $I(e, A.error);
        break;
    }
  } finally {
    e.end();
  }
}
function kX(e, A, t) {
  const i = e[Symbol.asyncIterator];
  let n = false;
  const s = (g) => {
    if (!n) {
      n = true, A.removeEventListener("abort", a);
      try {
        t.onEnd(g);
      } catch {
      }
    }
  }, a = () => s({ reason: "canceled" });
  if (A.aborted) return a();
  A.addEventListener("abort", a, { once: true });
  let r = false;
  e[Symbol.asyncIterator] = function() {
    const g = i.call(this);
    if (r) return g;
    r = true, A.removeEventListener("abort", a);
    const I = { async next() {
      let C;
      try {
        C = await g.next();
      } catch (B) {
        throw s({ reason: "failed", error: B }), B;
      }
      if (C.done) s({ reason: A.aborted ? "canceled" : "completed" });
      else if (!n) try {
        t.onItem?.(C.value);
      } catch {
      }
      return C;
    }, async return(C) {
      return a(), await g.return?.(C) ?? { done: true, value: C };
    }, async throw(C) {
      if (a(), g.throw) return g.throw(C);
      throw C;
    }, [Symbol.asyncIterator]: () => I };
    return I;
  };
}
function QBA(e, A, t) {
  if (!e.isRecording()) return;
  e.setAttribute(JU, t.response.status), OU(e, t.response);
  const i = A instanceof kl;
  kX(A, t.controller.signal, { onEnd(n) {
    n.reason === "failed" ? $I(e, n.error) : n.reason === "completed" && !i && e.setStatus({ code: Au.OK }), e.end();
  } });
}
function dBA(e, A) {
  const t = A.response?.status ?? (A.status === "error" && A.error instanceof Gi ? A.error.status : void 0);
  t !== void 0 && e.setAttribute(JU, t);
}
const hBA = [["anthropic.request.id", "request-id"], ["anthropic.organization.id", "anthropic-organization-id"], ["anthropic.workspace.id", "anthropic-workspace-id"]];
function OU(e, A) {
  let t;
  try {
    t = A?.headers;
  } catch {
    return;
  }
  for (const [i, n] of hBA) try {
    const s = t?.get(n);
    s && e.setAttribute(i, s);
  } catch {
  }
}
function $I(e, A, t) {
  A instanceof $a || xC(A) || (e.setStatus({ code: Au.ERROR }), e.setAttribute(quA, t ?? fBA(A)));
}
function vX(e) {
  const A = {};
  return wX.inject(eu.setSpan(to.active(), e), A), A;
}
function fBA(e) {
  if (e instanceof uF) return "client_timeout_error";
  if (e instanceof YE) return "connection_error";
  if (e instanceof Gi) {
    if (e.type) return e.type;
    if (e.status !== void 0) return String(e.status);
  }
  return "client_error";
}
const RX = "RFC3986", FX = (e) => String(e), YW = { RFC1738: (e) => String(e).replace(/%20/g, "+"), RFC3986: FX }, mBA = "RFC1738";
let fF = (e, A) => (fF = Object.hasOwn ?? Function.prototype.call.bind(Object.prototype.hasOwnProperty), fF(e, A));
const Zr = (() => {
  const e = [];
  for (let A = 0; A < 256; ++A) e.push("%" + ((A < 16 ? "0" : "") + A.toString(16)).toUpperCase());
  return e;
})(), Dk = 1024, pBA = (e, A, t, i, n) => {
  if (e.length === 0) return e;
  let s = e;
  if (typeof e == "symbol" ? s = Symbol.prototype.toString.call(e) : typeof e != "string" && (s = String(e)), t === "iso-8859-1") return escape(s).replace(/%u[0-9a-f]{4}/gi, function(r) {
    return "%26%23" + parseInt(r.slice(2), 16) + "%3B";
  });
  let a = "";
  for (let r = 0; r < s.length; r += Dk) {
    const g = s.length >= Dk ? s.slice(r, r + Dk) : s, I = [];
    for (let C = 0; C < g.length; ++C) {
      let B = g.charCodeAt(C);
      if (B === 45 || B === 46 || B === 95 || B === 126 || B >= 48 && B <= 57 || B >= 65 && B <= 90 || B >= 97 && B <= 122 || n === mBA && (B === 40 || B === 41)) {
        I[I.length] = g.charAt(C);
        continue;
      }
      if (B < 128) {
        I[I.length] = Zr[B];
        continue;
      }
      if (B < 2048) {
        I[I.length] = Zr[192 | B >> 6] + Zr[128 | B & 63];
        continue;
      }
      if (B < 55296 || B >= 57344) {
        I[I.length] = Zr[224 | B >> 12] + Zr[128 | B >> 6 & 63] + Zr[128 | B & 63];
        continue;
      }
      C += 1, B = 65536 + ((B & 1023) << 10 | g.charCodeAt(C) & 1023), I[I.length] = Zr[240 | B >> 18] + Zr[128 | B >> 12 & 63] + Zr[128 | B >> 6 & 63] + Zr[128 | B & 63];
    }
    a += I.join("");
  }
  return a;
};
function wBA(e) {
  return !e || typeof e != "object" ? false : !!(e.constructor && e.constructor.isBuffer && e.constructor.isBuffer(e));
}
function TW(e, A) {
  if (da(e)) {
    const t = [];
    for (let i = 0; i < e.length; i += 1) t.push(A(e[i]));
    return t;
  }
  return A(e);
}
const xX = { brackets(e) {
  return String(e) + "[]";
}, comma: "comma", indices(e, A) {
  return String(e) + "[" + A + "]";
}, repeat(e) {
  return String(e);
} }, GX = function(e, A) {
  Array.prototype.push.apply(e, da(A) ? A : [A]);
};
let OW;
const Fn = { addQueryPrefix: false, allowDots: false, allowEmptyArrays: false, arrayFormat: "indices", charset: "utf-8", charsetSentinel: false, delimiter: "&", encode: true, encodeDotInKeys: false, encoder: pBA, encodeValuesOnly: false, format: RX, formatter: FX, indices: false, serializeDate(e) {
  return (OW ?? (OW = Function.prototype.call.bind(Date.prototype.toISOString)))(e);
}, skipNulls: false, strictNullHandling: false };
function yBA(e) {
  return typeof e == "string" || typeof e == "number" || typeof e == "boolean" || typeof e == "symbol" || typeof e == "bigint";
}
const bk = {};
function UX(e, A, t, i, n, s, a, r, g, I, C, B, c, E, d, f, m, p) {
  let y = e, S = p, b = 0, L = false;
  for (; (S = S.get(bk)) !== void 0 && !L; ) {
    const O = S.get(e);
    if (b += 1, typeof O < "u") {
      if (O === b) throw new RangeError("Cyclic object value");
      L = true;
    }
    typeof S.get(bk) > "u" && (b = 0);
  }
  if (typeof I == "function" ? y = I(A, y) : y instanceof Date ? y = c?.(y) : t === "comma" && da(y) && (y = TW(y, function(O) {
    return O instanceof Date ? c?.(O) : O;
  })), y === null) {
    if (s) return g && !f ? g(A, Fn.encoder, m, "key", E) : A;
    y = "";
  }
  if (yBA(y) || wBA(y)) {
    if (g) {
      const O = f ? A : g(A, Fn.encoder, m, "key", E);
      return [d?.(O) + "=" + d?.(g(y, Fn.encoder, m, "value", E))];
    }
    return [d?.(A) + "=" + d?.(String(y))];
  }
  const x = [];
  if (typeof y > "u") return x;
  let J;
  if (t === "comma" && da(y)) f && g && (y = TW(y, g)), J = [{ value: y.length > 0 ? y.join(",") || null : void 0 }];
  else if (da(I)) J = I;
  else {
    const O = Object.keys(y);
    J = C ? O.sort(C) : O;
  }
  const R = r ? String(A).replace(/\./g, "%2E") : String(A), Y = i && da(y) && y.length === 1 ? R + "[]" : R;
  if (n && da(y) && y.length === 0) return Y + "[]";
  for (let O = 0; O < J.length; ++O) {
    const P = J[O], z = typeof P == "object" && typeof P.value < "u" ? P.value : y[P];
    if (a && z === null) continue;
    const q = B && r ? P.replace(/\./g, "%2E") : P, H = da(y) ? typeof t == "function" ? t(Y, q) : Y : Y + (B ? "." + q : "[" + q + "]");
    p.set(e, b);
    const W = /* @__PURE__ */ new WeakMap();
    W.set(bk, p), GX(x, UX(z, H, t, i, n, s, a, r, t === "comma" && f && da(y) ? null : g, I, C, B, c, E, d, f, m, W));
  }
  return x;
}
function DBA(e = Fn) {
  if (typeof e.allowEmptyArrays < "u" && typeof e.allowEmptyArrays != "boolean") throw new TypeError("`allowEmptyArrays` option can only be `true` or `false`, when provided");
  if (typeof e.encodeDotInKeys < "u" && typeof e.encodeDotInKeys != "boolean") throw new TypeError("`encodeDotInKeys` option can only be `true` or `false`, when provided");
  if (e.encoder !== null && typeof e.encoder < "u" && typeof e.encoder != "function") throw new TypeError("Encoder has to be a function.");
  const A = e.charset || Fn.charset;
  if (typeof e.charset < "u" && e.charset !== "utf-8" && e.charset !== "iso-8859-1") throw new TypeError("The charset option must be either utf-8, iso-8859-1, or undefined");
  let t = RX;
  if (typeof e.format < "u") {
    if (!fF(YW, e.format)) throw new TypeError("Unknown format option provided.");
    t = e.format;
  }
  const i = YW[t];
  let n = Fn.filter;
  (typeof e.filter == "function" || da(e.filter)) && (n = e.filter);
  let s;
  if (e.arrayFormat && e.arrayFormat in xX ? s = e.arrayFormat : "indices" in e ? s = e.indices ? "indices" : "repeat" : s = Fn.arrayFormat, "commaRoundTrip" in e && typeof e.commaRoundTrip != "boolean") throw new TypeError("`commaRoundTrip` must be a boolean, or absent");
  const a = typeof e.allowDots > "u" ? e.encodeDotInKeys ? true : Fn.allowDots : !!e.allowDots;
  return { addQueryPrefix: typeof e.addQueryPrefix == "boolean" ? e.addQueryPrefix : Fn.addQueryPrefix, allowDots: a, allowEmptyArrays: typeof e.allowEmptyArrays == "boolean" ? !!e.allowEmptyArrays : Fn.allowEmptyArrays, arrayFormat: s, charset: A, charsetSentinel: typeof e.charsetSentinel == "boolean" ? e.charsetSentinel : Fn.charsetSentinel, commaRoundTrip: !!e.commaRoundTrip, delimiter: typeof e.delimiter > "u" ? Fn.delimiter : e.delimiter, encode: typeof e.encode == "boolean" ? e.encode : Fn.encode, encodeDotInKeys: typeof e.encodeDotInKeys == "boolean" ? e.encodeDotInKeys : Fn.encodeDotInKeys, encoder: typeof e.encoder == "function" ? e.encoder : Fn.encoder, encodeValuesOnly: typeof e.encodeValuesOnly == "boolean" ? e.encodeValuesOnly : Fn.encodeValuesOnly, filter: n, format: t, formatter: i, serializeDate: typeof e.serializeDate == "function" ? e.serializeDate : Fn.serializeDate, skipNulls: typeof e.skipNulls == "boolean" ? e.skipNulls : Fn.skipNulls, sort: typeof e.sort == "function" ? e.sort : null, strictNullHandling: typeof e.strictNullHandling == "boolean" ? e.strictNullHandling : Fn.strictNullHandling };
}
function bBA(e, A = {}) {
  let t = e;
  const i = DBA(A);
  let n, s;
  typeof i.filter == "function" ? (s = i.filter, t = s("", t)) : da(i.filter) && (s = i.filter, n = s);
  const a = [];
  if (typeof t != "object" || t === null) return "";
  const r = xX[i.arrayFormat], g = r === "comma" && i.commaRoundTrip;
  n || (n = Object.keys(t)), i.sort && n.sort(i.sort);
  const I = /* @__PURE__ */ new WeakMap();
  for (let c = 0; c < n.length; ++c) {
    const E = n[c];
    i.skipNulls && t[E] === null || GX(a, UX(t[E], E, r, g, i.allowEmptyArrays, i.strictNullHandling, i.skipNulls, i.encodeDotInKeys, i.encode ? i.encoder : null, i.filter, i.sort, i.allowDots, i.serializeDate, i.format, i.formatter, i.encodeValuesOnly, i.charset, I));
  }
  const C = a.join(i.delimiter);
  let B = i.addQueryPrefix === true ? "?" : "";
  return i.charsetSentinel && (i.charset === "iso-8859-1" ? B += "utf8=%26%2310003%3B&" : B += "utf8=%E2%9C%93&"), C.length > 0 ? B + C : "";
}
function SBA(e) {
  return bBA(e, { arrayFormat: "brackets" });
}
class ae {
  constructor(A) {
    this._client = A;
  }
}
async function jX(e, A) {
  const { response: t, requestLogID: i, retryOfRequestLogID: n, startTime: s } = A, a = await (async () => {
    if (A.options.stream) return jt(e).debug("response", t.status, t.url, t.headers, t.body), kl.fromSSEResponse(t, A.controller, e);
    if (t.status === 204) return null;
    if (A.options.__binaryResponse) return t;
    const g = t.headers.get("content-type")?.split(";")[0]?.trim();
    if (g?.includes("application/json") || g?.endsWith("+json")) {
      if (t.headers.get("content-length") === "0") return;
      const c = await t.json();
      return oS(c, t);
    }
    return await t.text();
  })().finally(() => {
    !A.options.stream && !A.options.__binaryResponse && SC(A.controller);
  });
  return HI(jt(e), `[${i}] response parsed`, { retryOfRequestLogID: n, url: t.url, status: t.status, body: a, durationMs: Date.now() - s }), a;
}
function oS(e, A) {
  return !e || typeof e != "object" || Array.isArray(e) ? e : Object.defineProperties(e, { _request_id: { value: A.headers.get("request-id"), enumerable: false }, _workspace_id: { value: A.headers.get("anthropic-workspace-id"), enumerable: false } });
}
const JX = () => {
  if (typeof File > "u") {
    const { process: e } = globalThis, A = typeof e?.versions?.node == "string" && parseInt(e.versions.node.split(".")) < 20;
    throw new Error("`File` is not defined as a global, which is required for file uploads." + (A ? " Update to Node 20 LTS or newer, or set `globalThis.File` to `import('node:buffer').File`." : ""));
  }
};
function pE(e, A, t) {
  return JX(), new File(e, A ?? "", t);
}
function qy(e, A) {
  const t = typeof e == "object" && e !== null && ("name" in e && e.name && String(e.name) || "url" in e && e.url && String(e.url) || "filename" in e && e.filename && String(e.filename) || "path" in e && e.path && String(e.path)) || "";
  return A ? t.split(/[\\/]/).pop() || void 0 : t;
}
const HU = (e) => e != null && typeof e == "object" && typeof e[Symbol.asyncIterator] == "function", Wl = async (e, A, t = true) => {
  try {
    return { ...e, body: await LBA(e.body, A, t) };
  } catch (i) {
    const n = e.__span?.span;
    throw n && bi(typeof A == "function" ? void 0 : A, () => af(n, { status: "error", options: e, error: i })), i;
  }
}, HW = /* @__PURE__ */ new WeakMap();
function MBA(e) {
  const A = typeof e == "function" ? e : e.fetch, t = HW.get(A);
  if (t) return t;
  const i = (async () => {
    try {
      const n = "Response" in A ? A.Response : (await A("data:,")).constructor, s = new FormData();
      return s.toString() !== await new n(s).text();
    } catch {
      return true;
    }
  })();
  return HW.set(A, i), i;
}
const LBA = async (e, A, t = true) => {
  if (!await MBA(A)) throw new TypeError("The provided fetch function does not support file uploads with the current global FormData class.");
  const i = new FormData();
  return await Promise.all(Object.entries(e || {}).map(([n, s]) => mF(i, n, s, t))), i;
}, mF = async (e, A, t, i) => {
  if (t !== void 0) {
    if (t == null) throw new TypeError(`Received null for "${A}"; to pass null in FormData, you must use the string 'null'`);
    if (typeof t == "string" || typeof t == "number" || typeof t == "boolean") e.append(A, String(t));
    else if (t instanceof Response) {
      let n = {};
      const s = t.headers.get("Content-Type");
      s && (n = { type: s }), e.append(A, pE([await t.blob()], qy(t, i), n));
    } else if (HU(t)) e.append(A, pE([await new Response(lX(t)).blob()], qy(t, i)));
    else if (t instanceof Blob) {
      const s = typeof File < "u" && t instanceof File ? t.name : qy(t, i);
      e.append(A, pE([t], s, { type: t.type }));
    } else if (Array.isArray(t)) await Promise.all(t.map((n) => mF(e, A + "[]", n, i)));
    else {
      if (typeof t.then == "function") throw new TypeError(`Received a Promise for "${A}"; await it first, e.g. \`await toFile(...)\``);
      if (t instanceof ArrayBuffer || ArrayBuffer.isView(t)) throw new TypeError(`Received ${t.constructor.name} for "${A}"; to upload raw bytes, wrap them with \`await toFile(bytes, 'filename')\``);
      if (typeof t == "object") await Promise.all(Object.entries(t).map(([n, s]) => mF(e, `${A}[${n}]`, s, i)));
      else throw new TypeError(`Invalid value given to form, expected a string, number, boolean, object, Array, File or Blob but got ${t} instead`);
    }
  }
}, NBA = "gen_ai.agent.id", Rf = "gen_ai.input.messages", YX = "gen_ai.operation.name", OE = "gen_ai.output.messages", TX = "gen_ai.output.type", kBA = "gen_ai.request.model", pF = "gen_ai.request.stop_sequences", vBA = "gen_ai.response.time_to_first_chunk", Ff = "gen_ai.system_instructions", RBA = "gen_ai.tool.call.arguments", FBA = "gen_ai.tool.call.id", xBA = "gen_ai.tool.description", GBA = "gen_ai.tool.name", UBA = "gen_ai.tool.type", jBA = "gen_ai.usage.input_tokens", JBA = "execute_tool", YBA = "invoke_agent", OX = "json", TBA = "function", OBA = "anthropic.content.truncated", wF = "anthropic.tool_result.content", HBA = "anthropic.toolset.name", _BA = "anthropic.usage.compaction.input_tokens", WBA = "anthropic.usage.compaction.output_tokens";
function _U(e, A, t, i) {
  const n = e.span, s = e.requestContentSize;
  if (t !== void 0 && s !== void 0) {
    const r = JSON.stringify([{ role: "assistant", parts: $0(t) }]);
    if (s + 3 * r.length <= i || s + rS(r) <= i) {
      n.setAttribute(OE, r);
      return;
    }
  }
  const a = _X(n, { [pF]: A.stop_sequences?.length ? [...A.stop_sequences] : void 0, [Ff]: A.system === void 0 ? void 0 : $0(A.system), [Rf]: A.messages.map((r) => ({ role: r.role, parts: $0(r.content) })), [OE]: t === void 0 ? void 0 : [{ role: "assistant", parts: $0(t) }] }, i);
  t === void 0 && (e.requestContentSize = a);
}
function $0(e) {
  return typeof e == "string" ? [{ type: "text", content: e }] : e?.map(KBA) ?? [];
}
function KBA(e) {
  switch (e.type) {
    case "text":
      return { type: "text", content: e.text };
    case "thinking":
      return { type: "reasoning", content: e.thinking };
    case "tool_use":
      return { type: "tool_call", id: e.id, name: e.name, arguments: e.input, ...typeof e.toolset_name == "string" ? { anthropic_toolset_name: e.toolset_name } : void 0 };
    case "server_tool_use":
      return { type: "tool_call", id: e.id, name: e.name, arguments: e.input };
    case "mcp_tool_use":
      return { type: "tool_call", id: e.id, name: e.name, arguments: e.input, anthropic_mcp_server_name: e.server_name };
    case "tool_result":
      return { type: "tool_call_response", id: e.tool_use_id, response: HX(e.content) };
    default:
      return typeof e.type != "string" ? { type: "anthropic_unknown" } : e.type.endsWith("_tool_result") && "tool_use_id" in e ? { type: "tool_call_response", id: e.tool_use_id, response: ZBA(e.content) } : { type: `anthropic_${e.type}` };
  }
}
function HX(e) {
  return e == null ? [] : typeof e == "string" ? [{ type: "text", text: e }] : e.map((A) => A.type === "text" || A.type === "search_result" ? xf(A) : typeof A.type != "string" ? { type: "unknown" } : { type: A.type });
}
function ZBA(e) {
  return e == null ? [] : typeof e == "string" ? [{ type: "text", text: e }] : Array.isArray(e) ? e.map((A) => A.type === "text" || A.type === "search_result" || A.type === "web_search_result" ? xf(A) : typeof A.type != "string" ? { type: "unknown" } : { type: A.type }) : [xf(e)];
}
function xf(e) {
  if (Array.isArray(e)) return e.map(xf);
  if (typeof e != "object" || e === null) return e;
  const { type: A, file_type: t } = e;
  if (A === "image" || A === "document") return { type: A };
  const i = A === "text_editor_code_execution_view_result" && (t === "image" || t === "pdf");
  return Object.fromEntries(Object.entries(e).filter(([n]) => !n.startsWith("encrypted_") && !(n === "content" && i)).map(([n, s]) => [n, xf(s)]));
}
function _X(e, A, t) {
  const { [pF]: i, [Ff]: n, [Rf]: s, [OE]: a, [wF]: r, ...g } = A, I = { [Ff]: n, [Rf]: s, [OE]: a }, C = {}, B = r?.map((b) => JSON.stringify(b)), E = 3 * ([...i ?? [], ...B ?? []].reduce((b, L) => b + L.length + 1, 2) + Sk(g, C) + Sk(I, C)) <= t ? (b) => 3 * b.length : rS, d = () => Object.keys(I).reduce((b, L) => b + E(C[L] ?? ""), 0), f = i?.reduce((b, L) => b + E(L), 0) ?? 0, m = i !== void 0 && f <= t;
  let p = m ? f : 0, y = i !== void 0 && !m;
  for (const b of Object.keys(g)) {
    const L = E(C[b] ?? "");
    L > t ? (delete C[b], y = true) : p += L;
  }
  let S = d();
  if (p + S > t) {
    const { truncated: b, ...L } = qBA(I, p + S - t);
    y || (y = b), Sk(L, C), S = d();
  }
  if (p += S, B !== void 0) {
    const b = PBA(B, t - p, E);
    C[wF] = b.json, p += b.size, y || (y = b.truncated);
  }
  y && e.setAttribute(OBA, true), m && e.setAttribute(pF, i);
  for (const [b, L] of Object.entries(C)) e.setAttribute(b, L);
  return p;
}
function Sk(e, A) {
  let t = 0;
  for (const [i, n] of Object.entries(e)) n !== void 0 && (A[i] = JSON.stringify(n), t += A[i].length);
  return t;
}
function qBA(e, A) {
  const t = (I) => I?.map((C) => ({ ...C, parts: [...C.parts] })), i = e[Ff]?.slice(), n = t(e[Rf]), s = t(e[OE]), a = [i ?? [], ...[...n ?? [], ...s ?? []].map(({ parts: I }) => I)];
  let r = a.reduce((I, C) => I + C.length, 0), g = false;
  for (const I of a) {
    let C = 0;
    for (; A > 0 && C < I.length; ) {
      const B = I[C], c = rS(JSON.stringify(B)), E = B.content;
      if (r === 1 && B.type === "text" && typeof E == "string") {
        const d = VBA(B, E, c - A);
        d !== E && (I[C] = { ...B, content: d }, g = true);
        break;
      }
      A -= c + (C + 1 < I.length ? 1 : 0), C++, r--, g = true;
    }
    I.splice(0, C);
  }
  return { [Ff]: i, [Rf]: n, [OE]: s, truncated: g };
}
function VBA(e, A, t) {
  const i = t - rS(JSON.stringify({ ...e, content: "" })), n = A.slice(0, Math.max(i, 0)), s = JSON.stringify(n);
  let a = 0, r = 0, g = 0;
  for (; a < n.length; ) {
    const I = s.codePointAt(1 + r), C = I > 65535 ? 2 : 1, B = I !== 92 ? C : s[2 + r] === "u" ? 6 : 2;
    if (g += I < 128 ? B : I < 2048 ? 2 : I < 65536 ? 3 : 4, g > i) break;
    r += B, a += C;
  }
  return A.slice(0, a);
}
function PBA(e, A, t) {
  const i = [];
  let n = 2;
  for (const s of e) {
    const a = n + (i.length === 0 ? 0 : 1) + t(s);
    if (a > A) break;
    i.push(s), n = a;
  }
  return { json: "[" + i.join(",") + "]", size: n, truncated: i.length < e.length };
}
function rS(e) {
  let A = 0;
  for (let t = 0; t < e.length; t++) {
    const i = e.charCodeAt(t);
    i < 128 ? A += 1 : i < 2048 ? A += 2 : i >= 55296 && i < 56320 && (e.charCodeAt(t + 1) & 64512) === 56320 ? (A += 4, t++) : A += 3;
  }
  return A;
}
function WX(e, A, t) {
  if (!Ns(A) || (typeof A.input_tokens == "number" && e.setAttribute(jBA, _W(A)), !t)) return;
  const n = (Array.isArray(A.iterations) ? A.iterations : []).filter((s) => Ns(s) && s.type === "compaction");
  n.length > 0 && (e.setAttribute(_BA, n.reduce((s, a) => s + _W(a), 0)), e.setAttribute(WBA, n.reduce((s, a) => s + KX(a, "output_tokens"), 0)));
}
const zBA = ["input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"];
function _W(e) {
  return zBA.reduce((A, t) => A + KX(e, t), 0);
}
function KX(e, A) {
  const t = e[A];
  return typeof t == "number" ? t : 0;
}
function gS(e, A) {
  const t = bi(e, () => {
    const i = Ns(A.body) ? A.body.output_config : void 0, n = Ns(i) ? i.format : void 0;
    return Ns(n) && n.type === "json_schema" ? { [TX]: OX } : {};
  });
  return { route: "/v1/messages", request: A, attributes: t };
}
function XBA(e) {
  return bi(void 0, () => {
    const A = Ns(e) ? e.agent : void 0, t = Ns(A) ? A.id : A;
    return typeof t == "string" ? { [NBA]: t } : {};
  });
}
function ZX(e, A, t) {
  if (!A?.span.isRecording()) return A;
  try {
    const { contentMode: i, maxContentBytes: n } = e.openTelemetry.traces;
    i === "content" && _U(A, t, void 0, n);
  } catch (i) {
    jt(e).debug("could not record the request on its span", i);
  }
  return A;
}
function qX(e, A, t, i) {
  if (!(!A?.span.isRecording() || i instanceof kl)) try {
    WX(A.span, i.usage, true);
    const { contentMode: n, maxContentBytes: s } = e.openTelemetry.traces;
    n === "content" && _U(A, t, i.content, s);
  } catch (n) {
    jt(e).debug("could not record the response on its span", n);
  }
}
function $BA() {
  const e = /* @__PURE__ */ new Set(["traceparent", "tracestate", "baggage"]);
  try {
    for (const A of wX.fields()) e.add(A.toLowerCase());
  } catch (A) {
    bX().debug("could not record telemetry", A);
  }
  return e;
}
function VX(e) {
  const A = $BA(), t = Array.from(e.entries()).filter(([i]) => A.has(i));
  for (const [i] of t) e.delete(i);
  return t;
}
function AEA(e) {
  return (A, t, i) => {
    const n = new Headers(A.headers), s = VX(n);
    return e({ ...A, headers: n }, (a) => {
      const r = new Headers(a.headers);
      for (const [g, I] of s) r.set(g, I);
      return t({ ...a, headers: r });
    }, i);
  };
}
function WU(e, A, t, i) {
  if (!(!A.span.isRecording() || e.openTelemetry.traces.contentMode !== "content")) try {
    _U(A, t, i.content, e.openTelemetry.traces.maxContentBytes);
  } catch (n) {
    jt(e).debug("could not record the streamed message on its span", n);
  }
}
function eEA(e, A, t, i) {
  i.options.__span?.name === "anthropic.messages.create" && t instanceof kl ? tEA(e, A, t, i) : QBA(A, t, i);
}
function tEA(e, A, t, i) {
  if (!A.isRecording()) return;
  A.setAttribute(JU, i.response.status), OU(A, i.response);
  const n = i.options.__span, s = n?.startTime;
  let a, r, g = false, I = false, C = false;
  kX(t, i.controller.signal, { onItem(B) {
    try {
      switch (B.type) {
        case "message_start": {
          const c = { ...B.message };
          r = { ...B.message.usage }, a = {};
          for (const [, [E]] of YU[n?.name ?? ""]?.response ?? []) E !== void 0 && E !== "usage" && (a[E] = c[E]);
          break;
        }
        case "content_block_start": {
          const c = B.content_block;
          a && Ns(c) && c.type === "fallback" && Ns(c.to) && (a.model = c.to.model);
          break;
        }
        case "message_delta":
          if (a && r) {
            const c = Ns(B.usage) ? B.usage : {};
            r.output_tokens = c.output_tokens;
            for (const E of nEA) c[E] != null && (r[E] = c[E]);
            B.delta.stop_reason != null && (a.stop_reason = B.delta.stop_reason), I = true;
          }
          break;
        case "message_stop":
          C = true;
          break;
        case "content_block_delta":
          !g && s !== void 0 && A.setAttribute(vBA, (Date.now() - s) / 1e3), g = true;
          break;
        case "content_block_stop":
          break;
        default:
      }
    } catch (c) {
      jt(e).debug("could not record the stream on its span", c);
    }
  }, onEnd(B) {
    try {
      if (a && r && n) {
        const E = I || C;
        let d = { ...a, usage: r };
        if (!E) for (const f of iEA) d = PX(d, f);
        LX(A, n.name, d), WX(A, r, E);
      }
    } catch (E) {
      jt(e).debug("could not record the stream on its span", E);
    }
    const c = n?.failure;
    !C && n?.streamed && c === void 0 && WU(e, n, n.streamed.body, n.streamed.message), B.reason === "failed" ? $I(A, B.error) : c !== void 0 ? $I(A, c, "client_error") : B.reason === "completed" && (C ? A.setStatus({ code: Au.OK }) : $I(A, new Ue("The stream ended before message_stop."), "api_error")), bi(e, () => A.end());
  } });
}
const iEA = [["stop_reason"], ["usage", "output_tokens"], ["usage", "output_tokens_details"]], nEA = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens_details", "iterations"];
function PX(e, A) {
  const [t, ...i] = A;
  if (t === void 0 || !(t in e)) return e;
  if (i.length === 0) {
    const { [t]: s, ...a } = e;
    return a;
  }
  const n = e[t];
  return Ns(n) ? { ...e, [t]: PX(n, i) } : e;
}
function sEA(e, A, t) {
  return e._tracer?.startSpan("anthropic.environment.work", { kind: sS.INTERNAL, attributes: { [aS]: e._genAIProviderName, "anthropic.environment.id": A.environment_id, "anthropic.environment.work.id": A.id, "anthropic.session.id": A.data.id } }, t);
}
function zX(e, A) {
  e?.isRecording() && (A.aborted || e.setStatus({ code: Au.OK }), e.end());
}
function XX(e, A, t) {
  e?.isRecording() && (A.aborted || $I(e, t), e.end());
}
async function aEA(e, A, t, i) {
  if (!A) return i();
  try {
    await to.with(eu.setSpan(to.active(), A), i);
  } catch (n) {
    throw bi(e, () => XX(A, t, n)), n;
  }
  bi(e, () => zX(A, t));
}
const vm = "x-stainless-helper", KU = "x-stainless-helper-method";
function ZU(e) {
  return { [vm]: e };
}
const dl = Symbol("anthropic.sdk.stainlessHelper");
function wC(e) {
  return typeof e == "object" && e !== null && dl in e;
}
function $X(e, A) {
  const t = /* @__PURE__ */ new Set();
  if (e) for (const i of e) wC(i) && t.add(i[dl]);
  if (A) for (const i of A) {
    wC(i) && t.add(i[dl]);
    const n = i.content;
    if (Array.isArray(n)) for (const s of n) {
      wC(s) && t.add(s[dl]);
      const a = s?.tool?.definition;
      wC(a) && t.add(a[dl]);
    }
  }
  return Array.from(t);
}
function A9(e, A) {
  const t = $X(e, A);
  return t.length === 0 ? {} : { [vm]: t.join(", ") };
}
function e9(e) {
  return wC(e) ? { [vm]: e[dl] } : {};
}
function oEA(e, A, t) {
  if (!e._tracer) return;
  const i = A.output_config?.format?.type === "json_schema" || A.output_format?.type === "json_schema";
  return e._tracer.startSpan("anthropic.messages.tool_runner", { kind: sS.INTERNAL, attributes: { [YX]: YBA, [aS]: e._genAIProviderName, [kBA]: A.model, ...i ? { [TX]: OX } : void 0, ...t != null ? { [jU]: t } : void 0 } });
}
async function qU(e, A, t, i, n) {
  const s = e._tracer;
  if (!s) return n();
  const { signal: a, conversationId: r, sessionID: g, parentContext: I = to.active() } = i, C = "description" in A ? A.description : void 0, B = { [YX]: JBA, [aS]: e._genAIProviderName, [GBA]: t.name, ..."toolset_name" in t && typeof t.toolset_name == "string" ? { [HBA]: t.toolset_name } : void 0, ...C ? { [xBA]: C } : void 0, [FBA]: t.id, [UBA]: TBA, ...r != null ? { [jU]: r } : void 0, ...g != null ? { "anthropic.session.id": g } : void 0, ..."session_thread_id" in t && t.session_thread_id != null ? { "anthropic.session.thread.id": t.session_thread_id } : void 0 }, c = t.type === "agent.tool_use" ? "anthropic.tool_use" : wC(A) && A[dl] === "mcpTool" ? "anthropic.mcp_tool_use" : "anthropic.custom_tool_use", E = bi(e, () => s.startSpan(`${c} ${t.name}`, { kind: sS.INTERNAL, attributes: B }, I));
  if (!E) return n();
  let d;
  try {
    return d = await to.with(eu.setSpan(I, E), n), d;
  } finally {
    const f = d !== void 0 && !d.isError, m = !f && a?.aborted === true, { contentMode: p, maxContentBytes: y } = e.openTelemetry.traces;
    if (p === "content" && E.isRecording()) try {
      _X(E, { [RBA]: t.input, [wF]: d && !m ? HX(d.content) : void 0 }, y);
    } catch (S) {
      jt(e).debug("could not record the tool run on its span", S);
    }
    bi(e, () => {
      f ? E.setStatus({ code: Au.OK }) : m || $I(E, d, "tool_error"), E.end();
    });
  }
}
var mo, Gf = (() => {
  class e extends Promise {
    constructor(t, i, n = jX) {
      super((s) => {
        s(null);
      }), this.responsePromise = i, this.parseResponse = n, mo.set(this, void 0), jA(this, mo, t);
    }
    _responseProps() {
      return this.responsePromise;
    }
    _thenUnwrap(t) {
      return new e(U(this, mo, "f"), this.responsePromise, async (i, n) => oS(t(await this.parseResponse(i, n), n), n.response));
    }
    asResponse() {
      return this.responsePromise.then((t) => {
        const i = t.options.__span?.span;
        if (i && !this.parsedPromise) {
          const n = { status: "success", ...t, data: void 0 };
          bi(U(this, mo, "f"), () => af(i, n));
        }
        return t.response;
      });
    }
    async withResponse() {
      const [t, i] = await Promise.all([this.parse(), this.asResponse()]);
      return { data: t, response: i, request_id: i.headers.get("request-id"), workspace_id: i.headers.get("anthropic-workspace-id") };
    }
    parse() {
      return this.parsedPromise || (this.parsedPromise = this.responsePromise.then((t) => this.parseResponseTraced(t))), this.parsedPromise;
    }
    async parseResponseTraced(t) {
      const i = t.options.__span;
      if (!i) return this.parseResponse(U(this, mo, "f"), t);
      const { span: n } = i;
      let s;
      try {
        s = await this.parseResponse(U(this, mo, "f"), t);
      } catch (r) {
        const g = { status: "error", ...t, error: r };
        throw bi(U(this, mo, "f"), () => af(n, g)), r;
      }
      const a = { status: "success", ...t, data: s };
      return bi(U(this, mo, "f"), () => gBA(i, s)), t.options.stream && HU(s) ? bi(U(this, mo, "f"), () => eEA(U(this, mo, "f"), n, s, t)) : bi(U(this, mo, "f"), () => af(n, a)), s;
    }
    then(t, i) {
      return this.parse().then(t, i);
    }
    catch(t) {
      return this.parse().catch(t);
    }
    finally(t) {
      return this.parse().finally(t);
    }
  }
  return mo = /* @__PURE__ */ new WeakMap(), e;
})(), jd, lS = (() => {
  class e {
    constructor(t, i, n, s) {
      jd.set(this, void 0), jA(this, jd, t), this.options = s, this.response = i, this.body = n;
    }
    hasNextPage() {
      return this.getPaginatedItems().length ? this.nextPageRequestOptions() != null : false;
    }
    async getNextPage() {
      const t = this.nextPageRequestOptions();
      if (!t) throw new Ue("No next page expected; please check `.hasNextPage()` before calling `.getNextPage()`.");
      const i = this.options.__span;
      return await U(this, jd, "f").requestAPIList(this.constructor, { ...t, __span: i && X(U(this, jd, "f"), i.name, { openTelemetry: this.options.openTelemetry }, { route: i.route, queryParams: i.queryParams, contentQueryParams: i.contentQueryParams, attributes: i.attributes, request: t }) });
    }
    async *iterPages() {
      let t = this;
      for (yield t; t.hasNextPage(); ) t = await t.getNextPage(), yield t;
    }
    async *[(jd = /* @__PURE__ */ new WeakMap(), Symbol.asyncIterator)]() {
      for await (const t of this.iterPages()) for (const i of t.getPaginatedItems()) yield i;
    }
  }
  return e;
})(), WW = /* @__PURE__ */ (() => {
  class e extends Gf {
    constructor(t, i, n) {
      super(t, i, async (s, a) => new n(s, a.response, await jX(s, a), a.options));
    }
    async *[Symbol.asyncIterator]() {
      const t = await this;
      for await (const i of t) yield i;
    }
  }
  return e;
})();
let Aa = class extends lS {
  constructor(A, t, i, n) {
    super(A, t, i, n), this.data = i.data || [], this.has_more = i.has_more || false, this.first_id = i.first_id || null, this.last_id = i.last_id || null;
  }
  getPaginatedItems() {
    return this.data ?? [];
  }
  hasNextPage() {
    return this.has_more === false ? false : super.hasNextPage();
  }
  nextPageRequestOptions() {
    if (this.options.query?.before_id) {
      const t = this.first_id;
      return t ? { ...this.options, query: { ...vf(this.options.query), before_id: t } } : null;
    }
    const A = this.last_id;
    return A ? { ...this.options, query: { ...vf(this.options.query), after_id: A } } : null;
  }
};
class Se extends lS {
  constructor(A, t, i, n) {
    super(A, t, i, n), this.data = i.data || [], this.next_page = i.next_page || null;
  }
  getPaginatedItems() {
    return this.data ?? [];
  }
  hasNextPage() {
    return this.nextPageRequestOptions() != null;
  }
  nextPageRequestOptions() {
    const A = this.next_page;
    return A ? { ...this.options, query: { ...vf(this.options.query), page: A } } : null;
  }
}
class rEA extends lS {
  constructor(A, t, i, n) {
    super(A, t, i, n), this.data = i.data || [], this.next_page = i.next_page || null, this.prev_page = i.prev_page || null;
  }
  getPaginatedItems() {
    return this.data ?? [];
  }
  hasNextPage() {
    return this.nextPageRequestOptions() != null;
  }
  nextPageRequestOptions() {
    const A = this.next_page;
    return A ? { ...this.options, query: { ...vf(this.options.query), page: A } } : null;
  }
}
class fQ extends lS {
  constructor(A, t, i, n) {
    super(A, t, i, n), this.data = i.data || [], this.next_page = i.next_page || null, this.has_more = i.has_more || false, this.data_refreshed_at = i.data_refreshed_at || null;
  }
  getPaginatedItems() {
    return this.data ?? [];
  }
  hasNextPage() {
    return this.has_more === false ? false : this.nextPageRequestOptions() != null;
  }
  nextPageRequestOptions() {
    const A = this.next_page;
    return A ? { ...this.options, query: { ...vf(this.options.query), page: A } } : null;
  }
}
function t9(e) {
  return e.replace(/[^A-Za-z0-9\-._~!$&'()*+,;=:@]+/g, encodeURIComponent);
}
const KW = Object.freeze(/* @__PURE__ */ Object.create(null)), gEA = (e = t9) => function(t, ...i) {
  if (t.length === 1) return t[0];
  let n = false;
  const s = [], a = t.reduce((C, B, c) => {
    /[?#]/.test(B) && (n = true);
    const E = i[c];
    let d = (n ? encodeURIComponent : e)("" + E);
    return c !== i.length && (E == null || typeof E == "object" && E.toString === Object.getPrototypeOf(Object.getPrototypeOf(E.hasOwnProperty ?? KW) ?? KW)?.toString) && (d = E + "", s.push({ start: C.length + B.length, length: d.length, error: `Value of type ${Object.prototype.toString.call(E).slice(8, -1)} is not a valid path parameter` })), !n && (d === "" || d.startsWith(";")) && s.push({ start: C.length + B.length, length: d.length, error: `Value "${d}" can't be safely passed as a path parameter` }), C + B + (c === i.length ? "" : d);
  }, ""), r = a.split(/[?#]/, 1)[0], g = new RegExp("(?<=^|\\/)(?:\\.|%2e){1,2}(?:;[^/]*)?(?=\\/|$)", "gi");
  let I;
  for (; (I = g.exec(r)) !== null; ) s.push({ start: I.index, length: I[0].length, error: `Value "${I[0]}" can't be safely passed as a path parameter` });
  if (s.sort((C, B) => C.start - B.start), s.length > 0) {
    const C = [];
    for (const c of s) for (let E = c.start; E < c.start + Math.max(1, c.length); E++) C[E] = "^";
    const B = Array.from(C, (c) => c ?? " ").join("");
    throw new Ue(`Path parameters result in path with invalid segments:
${s.map((c) => c.error).join(`
`)}
${a}
${B}`);
  }
  return a;
}, pA = gEA(t9);
var VU = (() => {
  class e extends ve {
  }
  return e._errorName = "FileNotDownloadableError", e;
})(), PU = (() => {
  class e extends ve {
  }
  return e._errorName = "StorageQuotaExceededError", e;
})(), zU = (() => {
  class e extends _l {
  }
  return e._errorName = "FileExpiredError", e;
})(), ZW = (() => {
  class e extends ae {
    list(t = {}, i) {
      const { workspace_id: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/files", Se, { query: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.files.list", i, { route: "/v1/files", queryParams: ["ids", "limit", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.delete(pA`/v1/files/${t}`, { ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.files.delete", n, { route: "/v1/files/{file_id}", attributes: { "anthropic.file.id": t } }) });
    }
    download(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.get(pA`/v1/files/${t}/content`, { ...n, headers: QA([{ Accept: "application/binary", ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __binaryResponse: true, __span: X(this._client, "anthropic.files.download", n, { route: "/v1/files/{file_id}/content", attributes: { "anthropic.file.id": t } }) });
    }
    retrieveMetadata(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.get(pA`/v1/files/${t}`, { ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.files.retrieve_metadata", n, { route: "/v1/files/{file_id}", attributes: { "anthropic.file.id": t } }) });
    }
    upload(t, i) {
      const { workspace_id: n, ...s } = t;
      return this._client.post("/v1/files", Wl({ body: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, e9(s.file), i?.headers]), __span: X(this._client, "anthropic.files.upload", i, { route: "/v1/files", createdIDAttribute: "anthropic.file.id" }) }, this._client));
    }
  }
  return e.FileNotDownloadableError = VU, e.StorageQuotaExceededError = PU, e.FileExpiredError = zU, e;
})(), i9 = (() => {
  class e extends ve {
  }
  return e._errorName = "ClaudeCodeKeyCreatorNotMemberError", e;
})(), n9 = (() => {
  class e extends ve {
  }
  return e._errorName = "ClaudeCodeVersionTooOldError", e;
})(), s9 = (() => {
  class e extends ve {
  }
  return e._errorName = "CMEKKeyDisabledError", e;
})(), a9 = (() => {
  class e extends ve {
  }
  return e._errorName = "CMEKKeyNetworkBlockedError", e;
})(), o9 = (() => {
  class e extends ve {
  }
  return e._errorName = "OrganizationOnHoldError", e;
})(), r9 = (() => {
  class e extends ve {
  }
  return e._errorName = "OrganizationTypeNotSupportedError", e;
})(), g9 = (() => {
  class e extends ve {
  }
  return e._errorName = "ParentOrganizationRequiredError", e;
})(), l9 = (() => {
  class e extends ve {
  }
  return e._errorName = "RequestBodyEncodingInvalidError", e;
})(), I9 = (() => {
  class e extends ve {
  }
  return e._errorName = "RequestBodyEncodingUnsupportedError", e;
})(), c9 = (() => {
  class e extends ve {
  }
  return e._errorName = "WorkspaceHumanReviewDisabledError", e;
})(), C9 = (() => {
  class e extends tS {
  }
  return e._errorName = "LinkedOrganizationBillingUnavailableError", e;
})(), u9 = (() => {
  class e extends tS {
  }
  return e._errorName = "LinkedOrganizationSpendLimitReachedError", e;
})(), B9 = (() => {
  class e extends Rs {
  }
  return e._errorName = "SandboxEgressRestrictedError", e;
})(), E9 = (() => {
  class e extends MU {
  }
  return e._errorName = "RequestBodyTooLargeAfterDecodingError", e;
})(), Q9 = (() => {
  class e extends km {
  }
  return e._errorName = "ContractSpendLimitReachedError", e;
})(), d9 = (() => {
  class e extends km {
  }
  return e._errorName = "EnforcedSpendLimitReachedError", e;
})(), h9 = (() => {
  class e extends km {
  }
  return e._errorName = "RampLimitExceededError", e;
})(), f9 = (() => {
  class e extends Qc {
  }
  return e._errorName = "CMEKContextUnavailableError", e;
})(), m9 = (() => {
  class e extends Qc {
  }
  return e._errorName = "CMEKKeyUnreachableError", e;
})();
class qW extends ae {
  retrieve(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/deployment_runs/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployment_runs.retrieve", i, { route: "/v1/deployment_runs/{deployment_run_id}", attributes: { "anthropic.deployment_run.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, workspace_id: n, ...s } = A ?? {};
    return this._client.getAPIList("/v1/deployment_runs", Se, { query: s, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "managed-agents-2026-04-01"].toString(), ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployment_runs.list", t, { route: "/v1/deployment_runs", queryParams: ["created_at[gt]", "created_at[gte]", "created_at[lt]", "created_at[lte]", "deployment_id", "has_error", "limit", "page", "trigger_type"] }) });
  }
}
class VW extends ae {
  create(A, t) {
    const { betas: i, workspace_id: n, ...s } = A;
    return this._client.post("/v1/deployments", { body: s, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "managed-agents-2026-04-01"].toString(), ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.create", t, { route: "/v1/deployments", createdIDAttribute: "anthropic.deployment.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/deployments/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.retrieve", i, { route: "/v1/deployments/{deployment_id}", attributes: { "anthropic.deployment.id": A } }) });
  }
  update(A, t, i) {
    const { betas: n, workspace_id: s, ...a } = t;
    return this._client.post(pA`/v1/deployments/${A}`, { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.update", i, { route: "/v1/deployments/{deployment_id}", attributes: { "anthropic.deployment.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, workspace_id: n, ...s } = A ?? {};
    return this._client.getAPIList("/v1/deployments", Se, { query: s, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "managed-agents-2026-04-01"].toString(), ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.list", t, { route: "/v1/deployments", queryParams: ["agent_id", "created_at[gte]", "created_at[lte]", "include_archived", "limit", "page", "status"] }) });
  }
  archive(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/deployments/${A}/archive`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.archive", i, { route: "/v1/deployments/{deployment_id}/archive", attributes: { "anthropic.deployment.id": A } }) });
  }
  pause(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/deployments/${A}/pause`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.pause", i, { route: "/v1/deployments/{deployment_id}/pause", attributes: { "anthropic.deployment.id": A } }) });
  }
  run(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/deployments/${A}/run`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.run", i, { route: "/v1/deployments/{deployment_id}/run", attributes: { "anthropic.deployment.id": A } }) });
  }
  unpause(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/deployments/${A}/unpause`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.deployments.unpause", i, { route: "/v1/deployments/{deployment_id}/unpause", attributes: { "anthropic.deployment.id": A } }) });
  }
}
class PW extends ae {
  create(A, t) {
    const { betas: i, workspace_id: n, ...s } = A;
    return this._client.post("/v1/dreams", { body: s, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "dreaming-2026-04-21"].toString(), ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.dreams.create", t, { route: "/v1/dreams", createdIDAttribute: "anthropic.dream.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/dreams/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "dreaming-2026-04-21"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.dreams.retrieve", i, { route: "/v1/dreams/{dream_id}", attributes: { "anthropic.dream.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, workspace_id: n, ...s } = A ?? {};
    return this._client.getAPIList("/v1/dreams", Se, { query: s, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "dreaming-2026-04-21"].toString(), ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.dreams.list", t, { route: "/v1/dreams", queryParams: ["created_at[gt]", "created_at[lt]", "include_archived", "limit", "page", "statuses"] }) });
  }
  archive(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/dreams/${A}/archive`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "dreaming-2026-04-21"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.dreams.archive", i, { route: "/v1/dreams/{dream_id}/archive", attributes: { "anthropic.dream.id": A } }) });
  }
  cancel(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/dreams/${A}/cancel`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "dreaming-2026-04-21"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.dreams.cancel", i, { route: "/v1/dreams/{dream_id}/cancel", attributes: { "anthropic.dream.id": A } }) });
  }
}
class zW extends ae {
  list(A = {}, t) {
    const { betas: i, workspace_id: n, ...s } = A ?? {};
    return this._client.getAPIList("/v1/files", Se, { query: s, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0, ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.files.list", t, { route: "/v1/files", queryParams: ["ids", "limit", "page", "scope_id"] }) });
  }
  delete(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.delete(pA`/v1/files/${A}`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.files.delete", i, { route: "/v1/files/{file_id}", attributes: { "anthropic.file.id": A } }) });
  }
  download(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/files/${A}/content`, { ...i, headers: QA([{ Accept: "application/binary", ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __binaryResponse: true, __span: X(this._client, "anthropic.files.download", i, { route: "/v1/files/{file_id}/content", attributes: { "anthropic.file.id": A } }) });
  }
  retrieveMetadata(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/files/${A}`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.files.retrieve_metadata", i, { route: "/v1/files/{file_id}", attributes: { "anthropic.file.id": A } }) });
  }
  upload(A, t) {
    const { betas: i, workspace_id: n, ...s } = A;
    return this._client.post("/v1/files", Wl({ body: s, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0, ...n != null ? { "anthropic-workspace-id": n } : void 0 }, e9(s.file), t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.files.upload", t, { route: "/v1/files", createdIDAttribute: "anthropic.file.id" }) }, this._client));
  }
}
let XW = class extends ae {
  retrieve(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/models/${A}`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.models.retrieve", i, { route: "/v1/models/{model_id}", attributes: { "anthropic.model.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, workspace_id: n, ...s } = A ?? {};
    return this._client.getAPIList("/v1/models", Aa, { query: s, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0, ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.models.list", t, { route: "/v1/models", queryParams: ["after_id", "before_id", "lifecycle", "limit"] }) });
  }
};
var eC = {}, la = {}, $W;
function lEA() {
  if ($W) return la;
  $W = 1;
  var e = la && la.__extends || /* @__PURE__ */ function() {
    var C = function(B, c) {
      return C = Object.setPrototypeOf || { __proto__: [] } instanceof Array && function(E, d) {
        E.__proto__ = d;
      } || function(E, d) {
        for (var f in d) d.hasOwnProperty(f) && (E[f] = d[f]);
      }, C(B, c);
    };
    return function(B, c) {
      C(B, c);
      function E() {
        this.constructor = B;
      }
      B.prototype = c === null ? Object.create(c) : (E.prototype = c.prototype, new E());
    };
  }();
  Object.defineProperty(la, "__esModule", { value: true });
  var A = 256, t = function() {
    function C(B) {
      B === void 0 && (B = "="), this._paddingCharacter = B;
    }
    return C.prototype.encodedLength = function(B) {
      return this._paddingCharacter ? (B + 2) / 3 * 4 | 0 : (B * 8 + 5) / 6 | 0;
    }, C.prototype.encode = function(B) {
      for (var c = "", E = 0; E < B.length - 2; E += 3) {
        var d = B[E] << 16 | B[E + 1] << 8 | B[E + 2];
        c += this._encodeByte(d >>> 18 & 63), c += this._encodeByte(d >>> 12 & 63), c += this._encodeByte(d >>> 6 & 63), c += this._encodeByte(d >>> 0 & 63);
      }
      var f = B.length - E;
      if (f > 0) {
        var d = B[E] << 16 | (f === 2 ? B[E + 1] << 8 : 0);
        c += this._encodeByte(d >>> 18 & 63), c += this._encodeByte(d >>> 12 & 63), f === 2 ? c += this._encodeByte(d >>> 6 & 63) : c += this._paddingCharacter || "", c += this._paddingCharacter || "";
      }
      return c;
    }, C.prototype.maxDecodedLength = function(B) {
      return this._paddingCharacter ? B / 4 * 3 | 0 : (B * 6 + 7) / 8 | 0;
    }, C.prototype.decodedLength = function(B) {
      return this.maxDecodedLength(B.length - this._getPaddingLength(B));
    }, C.prototype.decode = function(B) {
      if (B.length === 0) return new Uint8Array(0);
      for (var c = this._getPaddingLength(B), E = B.length - c, d = new Uint8Array(this.maxDecodedLength(E)), f = 0, m = 0, p = 0, y = 0, S = 0, b = 0, L = 0; m < E - 4; m += 4) y = this._decodeChar(B.charCodeAt(m + 0)), S = this._decodeChar(B.charCodeAt(m + 1)), b = this._decodeChar(B.charCodeAt(m + 2)), L = this._decodeChar(B.charCodeAt(m + 3)), d[f++] = y << 2 | S >>> 4, d[f++] = S << 4 | b >>> 2, d[f++] = b << 6 | L, p |= y & A, p |= S & A, p |= b & A, p |= L & A;
      if (m < E - 1 && (y = this._decodeChar(B.charCodeAt(m)), S = this._decodeChar(B.charCodeAt(m + 1)), d[f++] = y << 2 | S >>> 4, p |= y & A, p |= S & A), m < E - 2 && (b = this._decodeChar(B.charCodeAt(m + 2)), d[f++] = S << 4 | b >>> 2, p |= b & A), m < E - 3 && (L = this._decodeChar(B.charCodeAt(m + 3)), d[f++] = b << 6 | L, p |= L & A), p !== 0) throw new Error("Base64Coder: incorrect characters for decoding");
      return d;
    }, C.prototype._encodeByte = function(B) {
      var c = B;
      return c += 65, c += 25 - B >>> 8 & 6, c += 51 - B >>> 8 & -75, c += 61 - B >>> 8 & -15, c += 62 - B >>> 8 & 3, String.fromCharCode(c);
    }, C.prototype._decodeChar = function(B) {
      var c = A;
      return c += (42 - B & B - 44) >>> 8 & -A + B - 43 + 62, c += (46 - B & B - 48) >>> 8 & -A + B - 47 + 63, c += (47 - B & B - 58) >>> 8 & -A + B - 48 + 52, c += (64 - B & B - 91) >>> 8 & -A + B - 65 + 0, c += (96 - B & B - 123) >>> 8 & -A + B - 97 + 26, c;
    }, C.prototype._getPaddingLength = function(B) {
      var c = 0;
      if (this._paddingCharacter) {
        for (var E = B.length - 1; E >= 0 && B[E] === this._paddingCharacter; E--) c++;
        if (B.length < 4 || c > 2) throw new Error("Base64Coder: incorrect padding");
      }
      return c;
    }, C;
  }();
  la.Coder = t;
  var i = new t();
  function n(C) {
    return i.encode(C);
  }
  la.encode = n;
  function s(C) {
    return i.decode(C);
  }
  la.decode = s;
  var a = function(C) {
    e(B, C);
    function B() {
      return C !== null && C.apply(this, arguments) || this;
    }
    return B.prototype._encodeByte = function(c) {
      var E = c;
      return E += 65, E += 25 - c >>> 8 & 6, E += 51 - c >>> 8 & -75, E += 61 - c >>> 8 & -13, E += 62 - c >>> 8 & 49, String.fromCharCode(E);
    }, B.prototype._decodeChar = function(c) {
      var E = A;
      return E += (44 - c & c - 46) >>> 8 & -A + c - 45 + 62, E += (94 - c & c - 96) >>> 8 & -A + c - 95 + 63, E += (47 - c & c - 58) >>> 8 & -A + c - 48 + 52, E += (64 - c & c - 91) >>> 8 & -A + c - 65 + 0, E += (96 - c & c - 123) >>> 8 & -A + c - 97 + 26, E;
    }, B;
  }(t);
  la.URLSafeCoder = a;
  var r = new a();
  function g(C) {
    return r.encode(C);
  }
  la.encodeURLSafe = g;
  function I(C) {
    return r.decode(C);
  }
  return la.decodeURLSafe = I, la.encodedLength = function(C) {
    return i.encodedLength(C);
  }, la.maxDecodedLength = function(C) {
    return i.maxDecodedLength(C);
  }, la.decodedLength = function(C) {
    return i.decodedLength(C);
  }, la;
}
var Vy = { exports: {} }, IEA = Vy.exports, AK;
function cEA() {
  return AK || (AK = 1, function(e) {
    (function(A, t) {
      var i = {};
      t(i);
      var n = i.default;
      for (var s in i) n[s] = i[s];
      e.exports = n;
    })(IEA, function(A) {
      A.__esModule = true, A.digestLength = 32, A.blockSize = 64;
      var t = new Uint32Array([1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221, 3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580, 3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986, 2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895, 666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037, 2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344, 430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779, 1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298]);
      function i(c, E, d, f, m) {
        for (var p, y, S, b, L, x, J, R, Y, O, P, z, q; m >= 64; ) {
          for (p = E[0], y = E[1], S = E[2], b = E[3], L = E[4], x = E[5], J = E[6], R = E[7], O = 0; O < 16; O++) P = f + O * 4, c[O] = (d[P] & 255) << 24 | (d[P + 1] & 255) << 16 | (d[P + 2] & 255) << 8 | d[P + 3] & 255;
          for (O = 16; O < 64; O++) Y = c[O - 2], z = (Y >>> 17 | Y << 15) ^ (Y >>> 19 | Y << 13) ^ Y >>> 10, Y = c[O - 15], q = (Y >>> 7 | Y << 25) ^ (Y >>> 18 | Y << 14) ^ Y >>> 3, c[O] = (z + c[O - 7] | 0) + (q + c[O - 16] | 0);
          for (O = 0; O < 64; O++) z = (((L >>> 6 | L << 26) ^ (L >>> 11 | L << 21) ^ (L >>> 25 | L << 7)) + (L & x ^ ~L & J) | 0) + (R + (t[O] + c[O] | 0) | 0) | 0, q = ((p >>> 2 | p << 30) ^ (p >>> 13 | p << 19) ^ (p >>> 22 | p << 10)) + (p & y ^ p & S ^ y & S) | 0, R = J, J = x, x = L, L = b + z | 0, b = S, S = y, y = p, p = z + q | 0;
          E[0] += p, E[1] += y, E[2] += S, E[3] += b, E[4] += L, E[5] += x, E[6] += J, E[7] += R, f += 64, m -= 64;
        }
        return f;
      }
      var n = function() {
        function c() {
          this.digestLength = A.digestLength, this.blockSize = A.blockSize, this.state = new Int32Array(8), this.temp = new Int32Array(64), this.buffer = new Uint8Array(128), this.bufferLength = 0, this.bytesHashed = 0, this.finished = false, this.reset();
        }
        return c.prototype.reset = function() {
          return this.state[0] = 1779033703, this.state[1] = 3144134277, this.state[2] = 1013904242, this.state[3] = 2773480762, this.state[4] = 1359893119, this.state[5] = 2600822924, this.state[6] = 528734635, this.state[7] = 1541459225, this.bufferLength = 0, this.bytesHashed = 0, this.finished = false, this;
        }, c.prototype.clean = function() {
          for (var E = 0; E < this.buffer.length; E++) this.buffer[E] = 0;
          for (var E = 0; E < this.temp.length; E++) this.temp[E] = 0;
          this.reset();
        }, c.prototype.update = function(E, d) {
          if (d === void 0 && (d = E.length), this.finished) throw new Error("SHA256: can't update because hash was finished.");
          var f = 0;
          if (this.bytesHashed += d, this.bufferLength > 0) {
            for (; this.bufferLength < 64 && d > 0; ) this.buffer[this.bufferLength++] = E[f++], d--;
            this.bufferLength === 64 && (i(this.temp, this.state, this.buffer, 0, 64), this.bufferLength = 0);
          }
          for (d >= 64 && (f = i(this.temp, this.state, E, f, d), d %= 64); d > 0; ) this.buffer[this.bufferLength++] = E[f++], d--;
          return this;
        }, c.prototype.finish = function(E) {
          if (!this.finished) {
            var d = this.bytesHashed, f = this.bufferLength, m = d / 536870912 | 0, p = d << 3, y = d % 64 < 56 ? 64 : 128;
            this.buffer[f] = 128;
            for (var S = f + 1; S < y - 8; S++) this.buffer[S] = 0;
            this.buffer[y - 8] = m >>> 24 & 255, this.buffer[y - 7] = m >>> 16 & 255, this.buffer[y - 6] = m >>> 8 & 255, this.buffer[y - 5] = m >>> 0 & 255, this.buffer[y - 4] = p >>> 24 & 255, this.buffer[y - 3] = p >>> 16 & 255, this.buffer[y - 2] = p >>> 8 & 255, this.buffer[y - 1] = p >>> 0 & 255, i(this.temp, this.state, this.buffer, 0, y), this.finished = true;
          }
          for (var S = 0; S < 8; S++) E[S * 4 + 0] = this.state[S] >>> 24 & 255, E[S * 4 + 1] = this.state[S] >>> 16 & 255, E[S * 4 + 2] = this.state[S] >>> 8 & 255, E[S * 4 + 3] = this.state[S] >>> 0 & 255;
          return this;
        }, c.prototype.digest = function() {
          var E = new Uint8Array(this.digestLength);
          return this.finish(E), E;
        }, c.prototype._saveState = function(E) {
          for (var d = 0; d < this.state.length; d++) E[d] = this.state[d];
        }, c.prototype._restoreState = function(E, d) {
          for (var f = 0; f < this.state.length; f++) this.state[f] = E[f];
          this.bytesHashed = d, this.finished = false, this.bufferLength = 0;
        }, c;
      }();
      A.Hash = n;
      var s = function() {
        function c(E) {
          this.inner = new n(), this.outer = new n(), this.blockSize = this.inner.blockSize, this.digestLength = this.inner.digestLength;
          var d = new Uint8Array(this.blockSize);
          if (E.length > this.blockSize) new n().update(E).finish(d).clean();
          else for (var f = 0; f < E.length; f++) d[f] = E[f];
          for (var f = 0; f < d.length; f++) d[f] ^= 54;
          this.inner.update(d);
          for (var f = 0; f < d.length; f++) d[f] ^= 106;
          this.outer.update(d), this.istate = new Uint32Array(8), this.ostate = new Uint32Array(8), this.inner._saveState(this.istate), this.outer._saveState(this.ostate);
          for (var f = 0; f < d.length; f++) d[f] = 0;
        }
        return c.prototype.reset = function() {
          return this.inner._restoreState(this.istate, this.inner.blockSize), this.outer._restoreState(this.ostate, this.outer.blockSize), this;
        }, c.prototype.clean = function() {
          for (var E = 0; E < this.istate.length; E++) this.ostate[E] = this.istate[E] = 0;
          this.inner.clean(), this.outer.clean();
        }, c.prototype.update = function(E) {
          return this.inner.update(E), this;
        }, c.prototype.finish = function(E) {
          return this.outer.finished ? this.outer.finish(E) : (this.inner.finish(E), this.outer.update(E, this.digestLength).finish(E)), this;
        }, c.prototype.digest = function() {
          var E = new Uint8Array(this.digestLength);
          return this.finish(E), E;
        }, c;
      }();
      A.HMAC = s;
      function a(c) {
        var E = new n().update(c), d = E.digest();
        return E.clean(), d;
      }
      A.hash = a, A.default = a;
      function r(c, E) {
        var d = new s(c).update(E), f = d.digest();
        return d.clean(), f;
      }
      A.hmac = r;
      function g(c, E, d, f) {
        var m = f[0];
        if (m === 0) throw new Error("hkdf: cannot expand more");
        E.reset(), m > 1 && E.update(c), d && E.update(d), E.update(f), E.finish(c), f[0]++;
      }
      var I = new Uint8Array(A.digestLength);
      function C(c, E, d, f) {
        E === void 0 && (E = I), f === void 0 && (f = 32);
        for (var m = new Uint8Array([1]), p = r(E, c), y = new s(p), S = new Uint8Array(y.digestLength), b = S.length, L = new Uint8Array(f), x = 0; x < f; x++) b === S.length && (g(S, y, d, m), b = 0), L[x] = S[b++];
        return y.clean(), S.fill(0), m.fill(0), L;
      }
      A.hkdf = C;
      function B(c, E, d, f) {
        for (var m = new s(c), p = m.digestLength, y = new Uint8Array(4), S = new Uint8Array(p), b = new Uint8Array(p), L = new Uint8Array(f), x = 0; x * p < f; x++) {
          var J = x + 1;
          y[0] = J >>> 24 & 255, y[1] = J >>> 16 & 255, y[2] = J >>> 8 & 255, y[3] = J >>> 0 & 255, m.reset(), m.update(E), m.update(y), m.finish(b);
          for (var R = 0; R < p; R++) S[R] = b[R];
          for (var R = 2; R <= d; R++) {
            m.reset(), m.update(b).finish(b);
            for (var Y = 0; Y < p; Y++) S[Y] ^= b[Y];
          }
          for (var R = 0; R < p && x * p + R < f; R++) L[x * p + R] = S[R];
        }
        for (var x = 0; x < p; x++) S[x] = b[x] = 0;
        for (var x = 0; x < 4; x++) y[x] = 0;
        return m.clean(), L;
      }
      A.pbkdf2 = B;
    });
  }(Vy)), Vy.exports;
}
var Aw = {}, eK;
function CEA() {
  if (eK) return Aw;
  eK = 1, Object.defineProperty(Aw, "__esModule", { value: true }), Aw.timingSafeEqual = A;
  function e(t, i = "") {
    if (!t) throw new Error(i);
  }
  function A(t, i) {
    if (t.byteLength !== i.byteLength) return false;
    t instanceof DataView || (t = new DataView(ArrayBuffer.isView(t) ? t.buffer : t)), i instanceof DataView || (i = new DataView(ArrayBuffer.isView(i) ? i.buffer : i)), e(t instanceof DataView), e(i instanceof DataView);
    const n = t.byteLength;
    let s = 0, a = -1;
    for (; ++a < n; ) s |= t.getUint8(a) ^ i.getUint8(a);
    return s === 0;
  }
  return Aw;
}
var tK;
function uEA() {
  if (tK) return eC;
  tK = 1, Object.defineProperty(eC, "__esModule", { value: true }), eC.Webhook = eC.WebhookVerificationError = void 0;
  const e = lEA(), A = cEA(), t = CEA(), i = 300;
  class n extends Error {
    constructor(I) {
      super(I), Object.setPrototypeOf(this, n.prototype), this.name = "ExtendableError", this.stack = new Error(I).stack;
    }
  }
  class s extends n {
    constructor(I) {
      super(I), Object.setPrototypeOf(this, s.prototype), this.name = "WebhookVerificationError";
    }
  }
  eC.WebhookVerificationError = s;
  function a(g) {
    if (typeof g == "string") return new TextEncoder().encode(g);
    if (ArrayBuffer.isView(g) && g.BYTES_PER_ELEMENT === 1) return new Uint8Array(g.buffer, g.byteOffset, g.byteLength);
    throw new Error("Expected payload to be of type string, Buffer or Uint8Array.");
  }
  class r {
    constructor(I, C) {
      if (C?.format === "raw") I instanceof Uint8Array ? this.key = I : this.key = Uint8Array.from(I, (B) => B.charCodeAt(0));
      else {
        if (typeof I != "string") throw new Error("Expected secret to be of type string");
        I.startsWith(r.prefix) && (I = I.substring(r.prefix.length)), this.key = e.decode(I);
      }
      if (this.key.length === 0) throw new Error("Secret can't be empty.");
    }
    verify(I, C, B) {
      var c;
      const E = (c = B?.jsonParse) !== null && c !== void 0 ? c : true, d = {};
      for (const J of Object.keys(C)) d[J.toLowerCase()] = C[J];
      const f = d["webhook-id"], m = d["webhook-signature"], p = d["webhook-timestamp"];
      if (!m || !f || !p) throw new s("Missing required headers");
      const y = this.verifyTimestamp(p), S = a(I), b = new globalThis.TextEncoder(), L = b.encode(this.sign(f, y, S));
      if (!m.split(" ").some((J) => (0, t.timingSafeEqual)(b.encode(J), L))) throw new s("No matching signature found");
      if (S.length !== 0 && E) return JSON.parse(typeof I == "string" ? I : new TextDecoder().decode(S));
    }
    sign(I, C, B) {
      const c = a(B), E = Math.floor(C.getTime() / 1e3), d = new TextEncoder().encode(`${I}.${E}.`), f = new Uint8Array(d.length + c.length);
      return f.set(d), f.set(c, d.length), `v1,${e.encode(A.hmac(this.key, f))}`;
    }
    endpointVerificationResponse(I) {
      const C = new TextEncoder(), B = A.hmac(this.key, C.encode("wev-v1"));
      return `v1,${e.encode(A.hmac(B, C.encode(I)))}`;
    }
    verifyEndpointVerificationResponse(I, C) {
      if (!C) throw new s("Missing challenge response");
      const B = new globalThis.TextEncoder(), c = B.encode(this.endpointVerificationResponse(I));
      if (!(0, t.timingSafeEqual)(B.encode(C), c)) throw new s("No matching signature found");
    }
    verifyTimestamp(I) {
      const C = Math.floor(Date.now() / 1e3), B = parseInt(I, 10);
      if (Number.isNaN(B)) throw new s("Invalid Signature Headers");
      if (C - B > i) throw new s("Message timestamp too old");
      if (B > C + i) throw new s("Message timestamp too new");
      return new Date(B * 1e3);
    }
  }
  return eC.Webhook = r, r.prefix = "whsec_", eC;
}
var BEA = uEA();
let iK = class extends ae {
  parseUnverified(A) {
    return JSON.parse(A);
  }
  unwrap(A, t) {
    const i = t?.headers;
    if (i == null) throw new Error("Webhook headers are required in order to verify the signature");
    const n = t.key === void 0 ? this._client.webhookKey : t.key;
    if (!n) throw new Error("Webhook key must not be null or empty in order to unwrap");
    return new BEA.Webhook(n).verify(A, i), JSON.parse(A);
  }
}, nK = class extends ae {
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/agents/${A}/versions`, Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.agents.versions.list", i, { route: "/v1/agents/{agent_id}/versions", queryParams: ["limit", "page"], attributes: { "gen_ai.agent.id": A } }) });
  }
};
var sK = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.versions = new nK(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/agents", { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.agents.create", i, { route: "/v1/agents", createdIDAttribute: "gen_ai.agent.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a, ...r } = i ?? {};
      return this._client.get(pA`/v1/agents/${t}`, { query: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.agents.retrieve", n, { route: "/v1/agents/{agent_id}", queryParams: ["version"], attributes: { "gen_ai.agent.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/agents/${t}`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.agents.update", n, { route: "/v1/agents/{agent_id}", attributes: { "gen_ai.agent.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/agents", Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.agents.list", i, { route: "/v1/agents", queryParams: ["created_at[gte]", "created_at[lte]", "include_archived", "limit", "page"] }) });
    }
    archive(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/agents/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.agents.archive", n, { route: "/v1/agents/{agent_id}/archive", attributes: { "gen_ai.agent.id": t } }) });
    }
  }
  return e.Versions = nK, e;
})();
let yF = function() {
  const { crypto: e } = globalThis;
  if (e?.randomUUID) return yF = e.randomUUID.bind(e), e.randomUUID();
  const A = new Uint8Array(1), t = e ? () => e.getRandomValues(A)[0] : () => Math.random() * 255 & 255;
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (i) => (+i ^ t() & 15 >> +i / 4).toString(16));
};
function Uf(e, A) {
  if (!e) return () => {
  };
  if (e.aborted) return A.abort(), () => {
  };
  const t = () => A.abort();
  return e.addEventListener("abort", t), () => e.removeEventListener("abort", t);
}
function wE(e, A) {
  return e instanceof Gi && e.status === A;
}
function EEA(e) {
  return e instanceof Gi && typeof e.status == "number" && e.status >= 400 && e.status < 500;
}
function UD(e) {
  return EEA(e) && !wE(e, 408) && !wE(e, 409) && !wE(e, 429);
}
function p9(e, A, t) {
  return Math.min(A * 2 ** e, t);
}
function QEA(e, A) {
  return e + Math.random() * (A - e);
}
function w9(e) {
  return e * (1 - Math.random() * 0.25);
}
function y9(e, { authToken: A, helper: t }) {
  if (!A) throw new Ue(`copyClientForHelper: expected a non-empty authToken but received ${JSON.stringify(A)}`);
  const i = e._options.defaultHeaders, n = e._authState?.extraHeaders, s = n ? Object.fromEntries(Object.entries(n).filter(([r]) => {
    const g = r.toLowerCase();
    return g !== "authorization" && g !== "x-api-key";
  })) : void 0, a = QA([s, i, { [vm]: t }]);
  return a.values.delete("x-api-key"), a.values.delete("authorization"), a.nulls.delete("authorization"), e.withOptions({ authToken: A, baseURL: e.baseURL, defaultHeaders: a });
}
var dEA = {}, lB, ew, Ia, tw, iw, nw, Jd, Yd, IB, cB, sw, CB, Td;
const hEA = 999, fEA = 1e3, mEA = 6e4, pEA = 3e5;
var DF = (() => {
  class e {
    constructor(t) {
      lB.set(this, void 0), ew.set(this, false), Ia.set(this, void 0), tw.set(this, void 0), iw.set(this, void 0), nw.set(this, void 0), Jd.set(this, void 0), Yd.set(this, void 0), IB.set(this, void 0), this.client = t.client, this.environmentId = t.environmentId, this.environmentKey = t.environmentKey, this.workerId = t.workerId ?? DEA(), jA(this, lB, y9(t.client, { authToken: t.environmentKey, helper: "environments-work-poller" })), jA(this, iw, t.autoStop ?? true), jA(this, nw, t.drain ?? false), jA(this, Jd, t.blockMs === void 0 ? hEA : t.blockMs), jA(this, Yd, t.reclaimOlderThanMs ?? null), jA(this, IB, t.requestOptions), jA(this, Ia, new AbortController()), jA(this, tw, Uf(t.signal, U(this, Ia, "f")));
    }
    get signal() {
      return U(this, Ia, "f").signal;
    }
    abort() {
      U(this, Ia, "f").abort();
    }
    async *[(lB = /* @__PURE__ */ new WeakMap(), ew = /* @__PURE__ */ new WeakMap(), Ia = /* @__PURE__ */ new WeakMap(), tw = /* @__PURE__ */ new WeakMap(), iw = /* @__PURE__ */ new WeakMap(), nw = /* @__PURE__ */ new WeakMap(), Jd = /* @__PURE__ */ new WeakMap(), Yd = /* @__PURE__ */ new WeakMap(), IB = /* @__PURE__ */ new WeakMap(), Symbol.asyncIterator)]() {
      if (U(this, ew, "f")) throw new Ue("Cannot iterate over a consumed WorkPoller");
      jA(this, ew, true);
      let t = to.active();
      const i = jt(this.client);
      i.info("poller starting", { component: "work-poller", environment_id: this.environmentId });
      const n = new yEA(i, this.environmentId);
      try {
        let s = 0;
        for (; !U(this, Ia, "f").signal.aborted; ) {
          let a;
          try {
            a = await U(this, lB, "f").beta.environments.work.poll(this.environmentId, { "Anthropic-Worker-ID": this.workerId, ...U(this, Jd, "f") !== null ? { block_ms: U(this, Jd, "f") } : {}, ...U(this, Yd, "f") !== null ? { reclaim_older_than_ms: U(this, Yd, "f") } : {} }, { headers: QA([U(this, IB, "f")?.headers]), signal: U(this, Ia, "f").signal });
          } catch (r) {
            if (U(this, Ia, "f").signal.aborted) return;
            if (UD(r)) throw i.error("poll failed permanently, stopping poller", { error: String(r) }), r;
            const g = w9(wEA(s));
            i.warn("poll failed, backing off", { error: String(r), backoff_ms: g }), s++, await bC(g, U(this, Ia, "f").signal);
            continue;
          }
          if (s = 0, a == null) {
            if (U(this, nw, "f")) return;
            n.onEmptyPoll(), await bC(QEA(1e3, 3e3), U(this, Ia, "f").signal);
            continue;
          }
          n.onClaim(), this._workSpan = bi(this.client, () => sEA(this.client, a, t)), i.info("claimed work", { component: "work-poller", environment_id: this.environmentId, work_id: a.id, work_type: a.data.type });
          try {
            await U(this, lB, "f").beta.environments.work.ack(a.id, { environment_id: a.environment_id }, { headers: QA([U(this, IB, "f")?.headers]), signal: U(this, Ia, "f").signal });
          } catch (r) {
            i.error("ack failed", { work_id: a.id, error: String(r) }), bi(this.client, () => XX(this._workSpan, U(this, Ia, "f").signal, r));
            continue;
          }
          try {
            yield a, t = to.active();
          } finally {
            if (U(this, iw, "f")) try {
              await U(this, lB, "f").beta.environments.work.stop(a.id, { environment_id: a.environment_id }, { headers: QA([U(this, IB, "f")?.headers]) });
            } catch (r) {
              wE(r, 409) || i.warn("stop failed", { work_id: a.id, error: String(r) });
            }
            bi(this.client, () => zX(this._workSpan, U(this, Ia, "f").signal));
          }
        }
      } finally {
        U(this, tw, "f").call(this);
      }
    }
  }
  return e;
})();
function wEA(e) {
  return p9(e, fEA, mEA);
}
var yEA = (() => {
  class e {
    constructor(t, i) {
      cB.set(this, void 0), sw.set(this, void 0), CB.set(this, void 0), Td.set(this, 0), jA(this, cB, t), jA(this, sw, i);
    }
    onEmptyPoll() {
      const t = Date.now(), i = { component: "work-poller", environment_id: U(this, sw, "f") };
      U(this, CB, "f") === void 0 ? (jA(this, CB, jA(this, Td, t, "f")), U(this, cB, "f").info("idle; polling for work", i)) : t - U(this, Td, "f") >= pEA ? (jA(this, Td, t), U(this, cB, "f").info(`still polling; idle for ${Math.round((t - U(this, CB, "f")) / 1e3)}s`, i)) : U(this, cB, "f").debug("poll returned no work", i);
    }
    onClaim() {
      jA(this, CB, void 0);
    }
  }
  return cB = /* @__PURE__ */ new WeakMap(), sw = /* @__PURE__ */ new WeakMap(), CB = /* @__PURE__ */ new WeakMap(), Td = /* @__PURE__ */ new WeakMap(), e;
})();
function DEA() {
  const A = dEA?.HOSTNAME;
  return A ? `${A}-${yF()}` : yF();
}
const bEA = "modulepreload", SEA = function(e, A) {
  return new URL(e, A).href;
}, aK = {}, _i = function(A, t, i) {
  let n = Promise.resolve();
  if (t && t.length > 0) {
    let I = function(C) {
      return Promise.all(C.map((B) => Promise.resolve(B).then((c) => ({ status: "fulfilled", value: c }), (c) => ({ status: "rejected", reason: c }))));
    };
    const a = document.getElementsByTagName("link"), r = document.querySelector("meta[property=csp-nonce]"), g = r?.nonce || r?.getAttribute("nonce");
    n = I(t.map((C) => {
      if (C = SEA(C, i), C in aK) return;
      aK[C] = true;
      const B = C.endsWith(".css"), c = B ? '[rel="stylesheet"]' : "";
      if (i) for (let d = a.length - 1; d >= 0; d--) {
        const f = a[d];
        if (f.href === C && (!B || f.rel === "stylesheet")) return;
      }
      else if (document.querySelector(`link[href="${C}"]${c}`)) return;
      const E = document.createElement("link");
      if (E.rel = B ? "stylesheet" : bEA, B || (E.as = "script"), E.crossOrigin = "", E.href = C, g && E.setAttribute("nonce", g), document.head.appendChild(E), B) return new Promise((d, f) => {
        E.addEventListener("load", d), E.addEventListener("error", () => f(new Error(`Unable to preload CSS for ${C}`)));
      });
    }));
  }
  function s(a) {
    const r = new Event("vite:preloadError", { cancelable: true });
    if (r.payload = a, window.dispatchEvent(r), !r.defaultPrevented) throw a;
  }
  return n.then((a) => {
    for (const r of a || []) r.status === "rejected" && s(r.reason);
    return A().catch(s);
  });
}, MEA = (e) => {
  if (typeof globalThis.Buffer < "u") {
    const A = globalThis.Buffer.from(e, "base64");
    return new Uint8Array(A.buffer, A.byteOffset, A.byteLength);
  }
  if (typeof atob < "u") {
    const A = atob(e), t = new Uint8Array(A.length);
    for (let i = 0; i < A.length; i++) t[i] = A.charCodeAt(i);
    return t;
  }
  throw new Ue("Cannot decode base64 string; Expected `Buffer` or `atob` to be defined");
};
var uB, MI, BB, LEA = (() => {
  class e {
    constructor() {
      uB.set(this, []), MI.set(this, []), BB.set(this, false);
    }
    push(t) {
      if (U(this, BB, "f")) return false;
      const i = U(this, MI, "f").shift();
      return i ? i({ done: false, value: t }) : U(this, uB, "f").push(t), true;
    }
    close() {
      if (!U(this, BB, "f")) for (jA(this, BB, true); U(this, MI, "f").length > 0; ) U(this, MI, "f").shift()({ done: true, value: void 0 });
    }
    next(t) {
      return U(this, uB, "f").length > 0 ? Promise.resolve({ done: false, value: U(this, uB, "f").shift() }) : U(this, BB, "f") || t?.aborted ? Promise.resolve({ done: true, value: void 0 }) : new Promise((i) => {
        const n = (a) => {
          t?.removeEventListener("abort", s), i(a);
        }, s = () => {
          const a = U(this, MI, "f").indexOf(n);
          a >= 0 && U(this, MI, "f").splice(a, 1), i({ done: true, value: void 0 });
        };
        U(this, MI, "f").push(n), t?.addEventListener("abort", s, { once: true });
      });
    }
    tryShift() {
      return U(this, uB, "f").shift();
    }
  }
  return uB = /* @__PURE__ */ new WeakMap(), MI = /* @__PURE__ */ new WeakMap(), BB = /* @__PURE__ */ new WeakMap(), e;
})(), XU = /* @__PURE__ */ (() => {
  class e extends Error {
    constructor(t) {
      const i = typeof t == "string" ? t : t.map((n) => n.type === "text" ? n.text : `[${n.type}]`).join(" ");
      super(i), this.name = "ToolError", this.content = t;
    }
  }
  return e;
})();
const NEA = "\\x00-\\x1f\\x7f-\\x9f\\u061c\\u200e\\u200f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069", kEA = new RegExp(`[${NEA}]+`, "g"), vEA = /[\uD800-\uDFFF]/gu;
function jD(e) {
  return e.replace(vEA, "�");
}
const D9 = 4096, REA = 200;
function FEA(e, A = D9) {
  return S9(jD(e).replace(kEA, " ").trim(), A);
}
function xEA(e) {
  return FEA(e, REA);
}
function Ac(e) {
  return xEA(e).replace(/[' ]+/g, " ").trim();
}
function b9(e) {
  return `Error: ${e instanceof Error ? e.message : String(e)}`;
}
function GEA(e) {
  return S9(jD(b9(e)), D9);
}
function S9(e, A) {
  if (e.length <= A) return e;
  let t = 0, i = 0;
  for (const n of e) {
    if (i === A) break;
    i += 1, t += n.length;
  }
  return e.slice(0, t);
}
function UEA(e) {
  return typeof e == "string" ? jD(e) : e.filter((A) => A.type === "text" && A.text !== "").map((A) => ({ ...A, text: jD(A.text) }));
}
function oK(e) {
  return "name" in e ? e.name : "mcp_server_name" in e ? e.mcp_server_name : e.type;
}
function jEA(e) {
  return e instanceof XU ? e.content : b9(e);
}
async function M9(e, A, t) {
  try {
    const i = e.parse ? e.parse(A) : A;
    return { content: await e.run(i, t), isError: false };
  } catch (i) {
    return { content: jEA(i), isError: true };
  }
}
var Od, aw, EB, tC, QB, nr, Ii, ow, Vn, rw, dB, gw, nn, hB, Oa, fB, qr, Hd, mB, Pg, lw, _d, Ds, Iw, Wd, Kd, cw, rK, gK, lK, Mk, IK, Cw, uw, Lk, cK, Bw, Ew, Nk, CK, uK;
const BK = 500, JEA = 1e4, YEA = 12e4, TEA = 3e4, OEA = 1e3, HEA = 3e4, _EA = 5 * 6e4, WEA = 6e4;
function L9(e) {
  return e.type !== "session.status_idle" ? false : e.stop_reason?.type !== "requires_action";
}
function N9(e) {
  return e.type === "user.tool_confirmation" || e.type === "session.thread_status_terminated";
}
var KEA = (() => {
  class e {
    constructor(t, i) {
      Od.set(this, void 0), aw.set(this, void 0), EB.set(this, /* @__PURE__ */ new Set()), tC.set(this, false), QB.set(this, false), nr.set(this, void 0), jA(this, Od, t), jA(this, aw, i);
    }
    noteEvent(t) {
      U(this, QB, "f") && t.type === "session.thread_status_terminated" && this.disarm(), !N9(t) && (jA(this, QB, false), L9(t) ? this.arm() : this.disarm());
    }
    noteHistoryRead(t) {
      jA(this, QB, !t);
    }
    block(t) {
      U(this, EB, "f").add(t), U(this, nr, "f") !== void 0 && (jA(this, tC, true), clearTimeout(U(this, nr, "f")), jA(this, nr, void 0));
    }
    unblock(t) {
      U(this, EB, "f").delete(t), U(this, EB, "f").size === 0 && U(this, tC, "f") && this.arm();
    }
    abandon(t) {
      U(this, QB, "f") && this.disarm(), this.unblock(t);
    }
    arm() {
      if (!(U(this, Od, "f") <= 0)) {
        if (U(this, EB, "f").size > 0) {
          jA(this, tC, true);
          return;
        }
        jA(this, tC, false), U(this, nr, "f") !== void 0 && clearTimeout(U(this, nr, "f")), jA(this, nr, setTimeout(U(this, aw, "f"), U(this, Od, "f")));
      }
    }
    disarm() {
      jA(this, tC, false), U(this, nr, "f") !== void 0 && (clearTimeout(U(this, nr, "f")), jA(this, nr, void 0));
    }
  }
  return Od = /* @__PURE__ */ new WeakMap(), aw = /* @__PURE__ */ new WeakMap(), EB = /* @__PURE__ */ new WeakMap(), tC = /* @__PURE__ */ new WeakMap(), QB = /* @__PURE__ */ new WeakMap(), nr = /* @__PURE__ */ new WeakMap(), e;
})(), bF = (() => {
  class e {
    constructor(t, i) {
      Ii.add(this), ow.set(this, false), Vn.set(this, void 0), rw.set(this, void 0), dB.set(this, void 0), gw.set(this, void 0), nn.set(this, void 0), hB.set(this, /* @__PURE__ */ new Set()), Oa.set(this, /* @__PURE__ */ new Set()), fB.set(this, /* @__PURE__ */ new Map()), qr.set(this, /* @__PURE__ */ new Map()), Hd.set(this, /* @__PURE__ */ new Set()), mB.set(this, new LEA()), Pg.set(this, 0), lw.set(this, _EA), _d.set(this, null), Ds.set(this, void 0), Iw.set(this, void 0), Wd.set(this, void 0), Kd.set(this, false), this.client = i.client, this.sessionId = t, this.tools = i.tools, this.maxIdleMs = i.maxIdleMs ?? WEA, jA(this, nn, jt(i.client)), jA(this, gw, new Map(i.tools.map((n) => [oK(n), n]))), jA(this, Vn, new AbortController()), jA(this, rw, Uf(i.signal, U(this, Vn, "f"))), jA(this, dB, i.requestOptions), jA(this, Ds, new KEA(this.maxIdleMs, () => {
        U(this, nn, "f").info("session idle after its turn ended; stopping", { component: "session-tool-runner", session_id: this.sessionId, max_idle_ms: this.maxIdleMs }), U(this, Vn, "f").abort();
      }));
    }
    get signal() {
      return U(this, Vn, "f").signal;
    }
    abort() {
      U(this, Vn, "f").abort();
    }
    _setSendRetryWindow(t) {
      jA(this, lw, t);
    }
    async *[(ow = /* @__PURE__ */ new WeakMap(), Vn = /* @__PURE__ */ new WeakMap(), rw = /* @__PURE__ */ new WeakMap(), dB = /* @__PURE__ */ new WeakMap(), gw = /* @__PURE__ */ new WeakMap(), nn = /* @__PURE__ */ new WeakMap(), hB = /* @__PURE__ */ new WeakMap(), Oa = /* @__PURE__ */ new WeakMap(), fB = /* @__PURE__ */ new WeakMap(), qr = /* @__PURE__ */ new WeakMap(), Hd = /* @__PURE__ */ new WeakMap(), mB = /* @__PURE__ */ new WeakMap(), Pg = /* @__PURE__ */ new WeakMap(), lw = /* @__PURE__ */ new WeakMap(), _d = /* @__PURE__ */ new WeakMap(), Ds = /* @__PURE__ */ new WeakMap(), Iw = /* @__PURE__ */ new WeakMap(), Wd = /* @__PURE__ */ new WeakMap(), Kd = /* @__PURE__ */ new WeakMap(), Ii = /* @__PURE__ */ new WeakSet(), Symbol.asyncIterator)]() {
      if (U(this, ow, "f")) throw new Ue("Cannot iterate over a consumed SessionToolRunner");
      jA(this, ow, true), jA(this, Iw, this.client._tracer ? to.active() : void 0), U(this, nn, "f").info("session tool runner starting", { component: "session-tool-runner", session_id: this.sessionId });
      const t = U(this, Ii, "m", rK).call(this).catch((i) => {
        U(this, Vn, "f").signal.aborted || U(this, nn, "f").error("stream loop failed", { error: String(i) }), U(this, Vn, "f").abort();
      });
      try {
        for (; ; ) {
          const n = await U(this, mB, "f").next(U(this, Vn, "f").signal);
          if (n.done) break;
          yield n.value;
        }
        await t;
        let i;
        for (; (i = U(this, mB, "f").tryShift()) !== void 0; ) yield i;
      } finally {
        U(this, Vn, "f").abort(), U(this, Ds, "f").disarm(), await t;
        try {
          await U(this, Ii, "m", uK).call(this);
        } catch (i) {
          U(this, nn, "f").warn("drain failed", { error: String(i) });
        }
        U(this, mB, "f").close();
        for (const i of this.tools) try {
          await i.close?.();
        } catch (n) {
          U(this, nn, "f").warn("tool.close failed", { tool: oK(i), error: String(n) });
        }
        U(this, rw, "f").call(this);
      }
    }
  }
  return cw = function() {
    return { ...U(this, dB, "f"), headers: QA([ZU("session-tool-runner"), U(this, dB, "f")?.headers]), signal: U(this, Vn, "f").signal };
  }, rK = async function() {
    const t = U(this, Vn, "f");
    let i = BK;
    for (; !t.signal.aborted; ) {
      try {
        const n = await this.client.beta.sessions.events.stream(this.sessionId, {}, U(this, Ii, "m", cw).call(this));
        await U(this, Ii, "m", gK).call(this);
        for await (const s of n) if (i = BK, await U(this, Ii, "m", IK).call(this, s)) return;
      } catch (n) {
        if (t.signal.throwIfAborted(), UD(n)) throw U(this, nn, "f").error("permanent stream failure, shutting down", { error: String(n) }), t.abort(), n;
        U(this, nn, "f").warn("stream disconnected, reconnecting", { error: String(n), backoff_ms: i });
      }
      t.signal.throwIfAborted(), await bC(i, t.signal), i = Math.min(i * 2, JEA);
    }
  }, gK = async function() {
    const t = U(this, Vn, "f"), i = [];
    let n = false;
    jA(this, Kd, false);
    try {
      for await (const r of this.client.beta.sessions.events.list(this.sessionId, { limit: 1e3 }, U(this, Ii, "m", cw).call(this))) U(this, Ii, "m", lK).call(this, r, i), N9(r) || (n = L9(r));
    } catch (r) {
      t.signal.throwIfAborted(), U(this, nn, "f").warn("reconcile list failed", { error: String(r) });
      for (const g of i) U(this, hB, "f").delete(g.id);
      U(this, Ds, "f").noteHistoryRead(false), U(this, Ii, "m", uw).call(this);
      return;
    }
    jA(this, Kd, true), U(this, Ds, "f").noteHistoryRead(true), U(this, Ii, "m", uw).call(this);
    const s = i.filter((r) => !U(this, Oa, "f").has(r.id));
    U(this, Ds, "f").disarm();
    for (const r of s) await U(this, Ii, "m", Lk).call(this, r);
    for (const r of [...U(this, qr, "f").values()]) {
      const g = U(this, fB, "f").get(r.id);
      g !== void 0 && await U(this, Ii, "m", Bw).call(this, r, g);
    }
    const a = s.filter((r) => !U(this, Oa, "f").has(r.id) && !U(this, Ii, "m", Cw).call(this, r) && !U(this, qr, "f").has(r.id));
    n && a.length === 0 ? U(this, Ds, "f").arm() : U(this, Ds, "f").disarm();
  }, lK = function(t, i) {
    U(this, Ii, "m", Mk).call(this, t), t.type === "agent.tool_use" || t.type === "agent.custom_tool_use" ? (U(this, hB, "f").add(t.id), U(this, Oa, "f").has(t.id) || i.push(t)) : t.type === "user.tool_result" ? U(this, Oa, "f").add(t.tool_use_id) : t.type === "user.custom_tool_result" ? U(this, Oa, "f").add(t.custom_tool_use_id) : t.type === "user.tool_confirmation" ? U(this, Oa, "f").has(t.tool_use_id) || U(this, fB, "f").set(t.tool_use_id, t.result) : t.type === "session.thread_status_terminated" && U(this, Hd, "f").add(t.session_thread_id);
  }, Mk = function(t) {
    if (!(!this.client._tracer || U(this, Wd, "f") !== void 0)) switch (t.type) {
      case "session.thread_status_running":
      case "session.thread_status_idle":
      case "session.thread_status_rescheduled":
      case "session.thread_status_terminated":
        jA(this, Wd, t.session_thread_id);
    }
  }, IK = async function(t) {
    switch (U(this, Ds, "f").noteEvent(t), U(this, Kd, "f") && U(this, Ii, "m", Mk).call(this, t), t.type) {
      case "agent.tool_use":
      case "agent.custom_tool_use":
        return U(this, hB, "f").has(t.id) || (U(this, hB, "f").add(t.id), await U(this, Ii, "m", Lk).call(this, t)), false;
      case "user.tool_confirmation":
        return await U(this, Ii, "m", cK).call(this, t), false;
      case "user.tool_result":
        return U(this, Oa, "f").add(t.tool_use_id), false;
      case "user.custom_tool_result":
        return U(this, Oa, "f").add(t.custom_tool_use_id), false;
      case "session.thread_status_terminated":
        return U(this, Hd, "f").add(t.session_thread_id), U(this, Ii, "m", uw).call(this), false;
      case "session.status_terminated":
      case "session.deleted":
        return U(this, nn, "f").info("session terminated", { component: "session-tool-runner", session_id: this.sessionId }), U(this, Vn, "f").abort(), true;
      default:
        return false;
    }
  }, Cw = function(t) {
    return !!t.session_thread_id && U(this, Hd, "f").has(t.session_thread_id);
  }, uw = function() {
    for (const t of U(this, qr, "f").values()) U(this, Ii, "m", Cw).call(this, t) && (U(this, nn, "f").info("session thread terminated; not executing", { component: "session-tool-runner", session_id: this.sessionId, session_thread_id: t.session_thread_id, tool: t.name, tool_use_id: t.id }), U(this, qr, "f").delete(t.id), U(this, Ds, "f").abandon(t.id));
  }, Lk = async function(t) {
    if (U(this, Ii, "m", Cw).call(this, t)) {
      U(this, nn, "f").debug("session thread terminated; not executing", { component: "session-tool-runner", session_id: this.sessionId, session_thread_id: t.session_thread_id, tool: t.name, tool_use_id: t.id });
      return;
    }
    const i = t.evaluated_permission, n = i === "deny" ? "deny" : U(this, fB, "f").get(t.id);
    if (n === void 0) {
      i === void 0 || i === "allow" ? await U(this, Ii, "m", Nk).call(this, t, void 0) : U(this, qr, "f").has(t.id) || (U(this, nn, "f").info("tool call awaiting confirmation; holding", { component: "session-tool-runner", session_id: this.sessionId, tool: t.name, tool_use_id: t.id }), U(this, qr, "f").set(t.id, t), U(this, Ds, "f").block(t.id));
      return;
    }
    await U(this, Ii, "m", Bw).call(this, t, n);
  }, cK = async function(t) {
    U(this, fB, "f").set(t.tool_use_id, t.result);
    const i = U(this, qr, "f").get(t.tool_use_id);
    i !== void 0 && await U(this, Ii, "m", Bw).call(this, i, t.result);
  }, Bw = async function(t, i) {
    const n = U(this, qr, "f").delete(t.id);
    if (i === "allow") {
      U(this, nn, "f").info("tool call confirmed", { component: "session-tool-runner", session_id: this.sessionId, tool: t.name, tool_use_id: t.id }), n || U(this, Ds, "f").block(t.id);
      try {
        await U(this, Ii, "m", Nk).call(this, t, "allow");
      } finally {
        U(this, Ds, "f").unblock(t.id);
      }
      return;
    }
    n && U(this, Ds, "f").unblock(t.id), U(this, Oa, "f").add(t.id), U(this, nn, "f").info("tool call denied; not executing", { component: "session-tool-runner", session_id: this.sessionId, tool: t.name, tool_use_id: t.id }), U(this, Ii, "m", Ew).call(this, { event: t, toolUseId: t.id, name: t.name, isError: false, posted: false, confirmation: "deny" });
  }, Ew = function(t) {
    U(this, mB, "f").push(t);
  }, Nk = async function(t, i) {
    var n, s;
    if (!U(this, Oa, "f").has(t.id)) {
      U(this, nn, "f").info("executing tool", { component: "session-tool-runner", session_id: this.sessionId, tool: t.name, tool_use_id: t.id }), jA(this, Pg, (n = U(this, Pg, "f"), n++, n));
      try {
        const a = U(this, gw, "f").get(t.name);
        if (!a) {
          U(this, nn, "f").info("tool not owned by this runner; leaving the tool_use_id pending for its owner", { component: "session-tool-runner", session_id: this.sessionId, tool: t.name, tool_use_id: t.id }), i === "allow" && U(this, Ds, "f").disarm(), U(this, Ii, "m", Ew).call(this, { event: t, toolUseId: t.id, name: t.name, isError: false, posted: false, confirmation: i });
          return;
        }
        let r, g;
        const I = U(this, dB, "f")?.openTelemetry?.conversationId ?? (t.session_thread_id || U(this, Wd, "f")), C = new AbortController(), B = Uf(U(this, Vn, "f").signal, C), c = setTimeout(() => C.abort(), YEA);
        try {
          const f = { signal: U(this, Vn, "f").signal, conversationId: I, sessionID: this.sessionId, parentContext: U(this, Iw, "f") }, m = await qU(this.client, a, t, f, async () => {
            const p = await M9(a, t.input, { toolUse: t, toolUseBlock: t, signal: C.signal }), y = qEA(p.content), S = this.client._tracer ? y.map((b, L) => {
              const x = typeof p.content == "string" ? void 0 : p.content[L];
              return x && x.type !== "text" && b.type === "text" ? x : b;
            }) : y;
            return { sent: y, content: S, isError: p.isError };
          });
          r = m.sent, g = m.isError;
        } finally {
          clearTimeout(c), B();
        }
        const E = ZEA(t, g, r), d = await U(this, Ii, "m", CK).call(this, E, t.id, I);
        U(this, Ii, "m", Ew).call(this, { event: t, result: E, toolUseId: t.id, name: t.name, isError: g, posted: d, confirmation: i });
      } finally {
        jA(this, Pg, (s = U(this, Pg, "f"), s--, s)), U(this, Pg, "f") === 0 && U(this, _d, "f")?.call(this);
      }
    }
  }, CK = async function(t, i, n) {
    const s = U(this, Vn, "f"), a = Date.now();
    let r, g = 0;
    for (; ; ) {
      g++, s.signal.throwIfAborted();
      try {
        return await this.client.beta.sessions.events.send(this.sessionId, { events: [t] }, { ...U(this, Ii, "m", cw).call(this), openTelemetry: { conversationId: n } }), U(this, Oa, "f").add(i), true;
      } catch (I) {
        if (r = I, UD(I)) break;
        const C = U(this, lw, "f") - (Date.now() - a);
        if (C <= 0) break;
        const B = Math.min(w9(p9(g - 1, OEA, HEA)), C);
        U(this, nn, "f").warn("tool result send failed; retrying", { tool_use_id: i, attempt: g, backoff_ms: B, error: String(I) }), await bC(B, s.signal);
      }
    }
    return U(this, nn, "f").error("failed to send tool result", { tool_use_id: i, attempts: g, error: String(r) }), false;
  }, uK = async function() {
    U(this, Pg, "f") !== 0 && (await Promise.race([new Promise((t) => jA(this, _d, t)), bC(TEA)]), jA(this, _d, null), U(this, Pg, "f") > 0 && U(this, nn, "f").warn("drain timeout exceeded"));
  }, e;
})();
function ZEA(e, A, t) {
  return e.type === "agent.custom_tool_use" ? { type: "user.custom_tool_result", custom_tool_use_id: e.id, is_error: A, content: t } : { type: "user.tool_result", tool_use_id: e.id, is_error: A, content: t };
}
function qEA(e) {
  if (typeof e == "string") return [{ type: "text", text: e || "(no output)" }];
  const A = e.map((t) => t.type === "text" ? { type: "text", text: t.text || "(no output)" } : t.type === "image" || t.type === "document" ? t : t.type === "search_result" ? { type: "search_result", source: t.source, title: t.title, content: t.content.map((i) => ({ type: "text", text: i.text })), citations: { enabled: t.citations?.enabled ?? false } } : { type: "text", text: JSON.stringify(t) });
  return A.length > 0 ? A : [{ type: "text", text: "(no output)" }];
}
const VEA = 15e3, SF = 5e3;
function PEA(e, A) {
  if (!(e >= SF)) throw new Ue(`${A} must be at least ${SF}ms (got ${e}); to run without memory sync, pass \`memorySyncIntervalMs: null\` to the worker instead`);
}
var Qw, Zd, kk, qd, iC;
const EK = 3e4, zEA = 9e4, XEA = "NO_HEARTBEAT";
function $EA(e) {
  return e.resources.some((A) => A.type === "memory_store");
}
function AQA(e) {
  if (!e) return null;
  let A;
  try {
    const i = e.replace(/-/g, "+").replace(/_/g, "/"), n = i.padEnd(Math.ceil(i.length / 4) * 4, "=");
    A = JSON.parse(QF(MEA(n)));
  } catch {
    return null;
  }
  if (A === null || typeof A != "object" || Array.isArray(A)) return null;
  const t = A.sessions_token;
  return typeof t == "string" && t !== "" ? t : null;
}
var QK = (() => {
  class e {
    constructor(t) {
      if (Qw.add(this), Zd.set(this, void 0), t.unrestrictedPaths !== void 0) throw new Ue("The `unrestrictedPaths` option you passed to EnvironmentWorker (or client.beta.environments.work.worker()) is no longer supported. The worker's file tools (read, write, edit, glob, grep) are now always confined to `workdir` plus the session's memory folders. Remove `unrestrictedPaths` from your options; to let the file tools reach any other directory, add it to `AgentToolContext.allowedRoots` from a `tools` factory.");
      this.client = t.client, this.environmentId = t.environmentId, this.environmentKey = t.environmentKey, this.tools = t.tools, this.workdir = t.workdir ?? process.cwd(), this.maxFileBytes = t.maxFileBytes, this.maxIdleMs = t.maxIdleMs, t.memorySyncIntervalMs != null && PEA(t.memorySyncIntervalMs, "memorySyncIntervalMs"), this.memorySyncIntervalMs = t.memorySyncIntervalMs, this.memorySyncDeletions = t.memorySyncDeletions ?? "enabled", this.workerId = t.workerId, this.requestOptions = t.requestOptions, jA(this, Zd, t.signal);
    }
    async run(t) {
      const { environmentId: i, environmentKey: n } = this;
      if (i === void 0 || n === void 0) throw new Ue("EnvironmentWorker.run: environmentId and environmentKey are required to poll for work");
      const s = t ?? U(this, Zd, "f"), a = new DF({ client: this.client, environmentId: i, environmentKey: n, ...this.workerId !== void 0 ? { workerId: this.workerId } : {}, ...s ? { signal: s } : {}, ...this.requestOptions !== void 0 ? { requestOptions: this.requestOptions } : {}, autoStop: false });
      for await (const r of a) {
        const g = a._workSpan;
        try {
          await aEA(this.client, g, a.signal, () => U(this, Qw, "m", kk).call(this, r, n, a.signal, g));
        } catch (I) {
          if (a.signal?.aborted) throw I;
          jt(this.client).error("work item failed", { work_id: r.id, error: String(I) });
        }
      }
    }
    async handleItem(t) {
      const i = t?.workId ?? Jt("ANTHROPIC_WORK_ID"), n = t?.environmentId ?? Jt("ANTHROPIC_ENVIRONMENT_ID"), s = t?.sessionId ?? Jt("ANTHROPIC_SESSION_ID"), a = (t?.environmentKey ?? this.environmentKey ?? Jt("ANTHROPIC_ENVIRONMENT_KEY")) || void 0, r = t?.workSecret || Jt("ANTHROPIC_WORK_SECRET") || null;
      if (!i) throw new Ue("handleItem: workId is required — pass it or set ANTHROPIC_WORK_ID");
      if (!n) throw new Ue("handleItem: environmentId is required — pass it or set ANTHROPIC_ENVIRONMENT_ID");
      if (!s) throw new Ue("handleItem: sessionId is required — pass it or set ANTHROPIC_SESSION_ID");
      if (!a && !r) throw new Ue("handleItem: environmentKey is required when there is no work secret — pass it, construct the worker with it, or set ANTHROPIC_ENVIRONMENT_KEY");
      const g = { id: i, environment_id: n, secret: r, data: { type: "session", id: s } };
      await U(this, Qw, "m", kk).call(this, g, a, t?.signal ?? U(this, Zd, "f"));
    }
  }
  return Zd = /* @__PURE__ */ new WeakMap(), Qw = /* @__PURE__ */ new WeakSet(), kk = async function(t, i, n, s) {
    const a = jt(this.client), r = AQA(t.secret), g = r ?? i;
    if (g === void 0) throw new Ue("handleItem: the work item carried a secret payload but no sessions token could be extracted, and there is no environment key to fall back to; the poller must issue a secret whose payload carries `sessions_token`, or provide the environment key (pass it, construct the worker with it, or set ANTHROPIC_ENVIRONMENT_KEY)");
    t.secret && r === null && a.warn("work item carried a secret payload but no sessions token could be extracted; falling back to the environment key", { work_id: t.id });
    const I = y9(this.client, { authToken: g, helper: "environments-worker" }), C = t.data.id, B = new AbortController(), c = Uf(n, B), E = new tQA(B), d = await _i(() => Promise.resolve().then(() => GKA), void 0, import.meta.url);
    let f, m;
    const p = nQA(I, t, E, a, this.requestOptions, (L) => {
      f = L, m?._setSendRetryWindow(L);
    }).catch((L) => {
      B.signal.aborted || a.error("heartbeat loop failed", { work_id: t.id, error: String(L) }), B.abort();
    });
    let y = async () => {
    }, S, b = false;
    try {
      if (t.data.type !== "session") {
        a.debug("skipping non-session work item", { work_id: t.id, type: t.data.type });
        return;
      }
      const L = await I.beta.sessions.retrieve(C);
      if (L.status === "terminated") {
        a.info("skipping the work item of a terminated session", { session_id: C, work_id: t.id });
        return;
      }
      if (r === null && this.memorySyncIntervalMs !== null && $EA(L)) throw new d.SessionMemoryError(`cannot mount the session's memories: the work item carried no sessions token (work_id=${t.id}, session_id=${C}); the memory endpoints reject the environment key, so the poller must issue a per-item \`secret\` carrying \`sessions_token\`, or set \`memorySyncIntervalMs: null\` to run without memory`);
      const x = { workdir: this.workdir, client: I, session: L, ...this.maxFileBytes !== void 0 ? { maxFileBytes: this.maxFileBytes } : {} };
      try {
        y = await d.setupSkills(x);
      } catch (R) {
        a.warn("skill setup failed", { session_id: C, work_id: t.id, error: String(R) });
      }
      r !== null && this.memorySyncIntervalMs !== null ? (S = new d.SessionMemoryStores(I, { workdir: this.workdir, ...this.memorySyncIntervalMs !== void 0 ? { syncIntervalMs: this.memorySyncIntervalMs } : {}, syncDeletions: this.memorySyncDeletions }), await S.download(L), x.allowedRoots = S.roots, x.readOnlyRoots = S.readOnlyRoots) : a.debug("memory stores disabled for this item", { work_id: t.id });
      const J = typeof this.tools == "function" ? this.tools(x) : this.tools ?? d.betaAgentToolset20260401(x);
      m = new bF(C, { client: I, tools: J, ...this.maxIdleMs !== void 0 ? { maxIdleMs: this.maxIdleMs } : {}, ...this.requestOptions !== void 0 ? { requestOptions: this.requestOptions } : {}, signal: B.signal }), f !== void 0 && m._setSendRetryWindow(f);
      for await (const R of m) S && await S.syncIfDue();
      b = !B.signal.aborted;
    } finally {
      try {
        await y().catch((L) => {
          a.warn("skill cleanup failed", { session_id: C, work_id: t.id, error: String(L) });
        });
      } finally {
        if (S) {
          const L = d.MEMORY_FLUSH_TIMEOUT_MS;
          b && await dK(S.finish(), L) && a.warn(`final memory sync cut off after ${L}ms; the flush that follows still uploads changed files`, { session_id: C, work_id: t.id });
          const x = new AbortController();
          await dK(S.flushWrites(x.signal), L) && (x.abort(), a.warn(`memory flush cut off after ${L}ms; changed files it had not uploaded yet are not saved`, { session_id: C, work_id: t.id })), await S.dispose().catch((R) => {
            a.warn("memory store cleanup failed", { session_id: C, work_id: t.id, error: String(R) });
          });
        }
      }
      E.finish("runner_done"), c(), await p, E.lost ? a.info("lease lost; released without stopping it", { session_id: C, work_id: t.id }) : await eQA(I, t, a, this.requestOptions), (E.lost || E.rejected) && bi(this.client, () => s?.end());
    }
  }, e;
})();
async function dK(e, A) {
  let t;
  try {
    return await Promise.race([e.then(() => false, () => false), new Promise((i) => {
      t = setTimeout(() => i(true), A);
    })]);
  } finally {
    t !== void 0 && clearTimeout(t);
  }
}
async function eQA(e, A, t, i) {
  try {
    await e.beta.environments.work.stop(A.id, { environment_id: A.environment_id, force: true }, { ...i, headers: QA([i?.headers]) });
  } catch (n) {
    wE(n, 409) || t.error("force-stop on exit failed", { work_id: A.id, error: String(n) });
  }
}
var tQA = (() => {
  class e {
    constructor(t) {
      qd.set(this, void 0), iC.set(this, void 0), jA(this, qd, t);
    }
    get signal() {
      return U(this, qd, "f").signal;
    }
    finish(t) {
      jA(this, iC, U(this, iC, "f") ?? t), U(this, qd, "f").abort();
    }
    get lost() {
      return U(this, iC, "f") === "lease_lost" || U(this, iC, "f") === "assumed_lost";
    }
    get rejected() {
      return U(this, iC, "f") === "heartbeat_rejected";
    }
  }
  return qd = /* @__PURE__ */ new WeakMap(), iC = /* @__PURE__ */ new WeakMap(), e;
})();
function iQA(e) {
  let A = e instanceof Gi ? e.error : void 0;
  for (const t of ["error", "details", "current_state"]) {
    if (!Ns(A)) return {};
    A = A[t];
  }
  return Ns(A) ? A : {};
}
async function nQA(e, A, t, i, n, s) {
  let a = EK, r = zEA, g = Date.now(), I = XEA;
  const C = async () => {
    const B = new AbortController(), c = Uf(t.signal, B), E = setTimeout(() => B.abort(), a);
    try {
      const d = await e.beta.environments.work.heartbeat(A.id, { environment_id: A.environment_id, expected_last_heartbeat: I }, { ...n, headers: QA([n?.headers]), signal: B.signal });
      g = Date.now(), I = d.last_heartbeat, d.ttl_seconds > 0 && (r = d.ttl_seconds * 1e3, a = Math.max(1e3, Math.min(r / 2, EK)), s?.(r)), (d.state === "stopping" || d.state === "stopped") && (i.info("heartbeat signals shutdown", { work_id: A.id, state: d.state }), t.finish("heartbeat_stop")), d.lease_extended || (i.warn("lease not extended, shutting down", { work_id: A.id }), t.finish("heartbeat_stop"));
    } catch (d) {
      if (t.signal.throwIfAborted(), wE(d, 412)) {
        const f = iQA(d);
        i.error("lease lost: heartbeat precondition failed", { work_id: A.id, server_state: f.state, server_ttl_seconds: f.ttl_seconds, server_last_heartbeat: f.last_heartbeat }), t.finish("lease_lost");
        return;
      }
      if (UD(d)) throw i.error("permanent heartbeat failure", { work_id: A.id, error: String(d) }), t.finish("heartbeat_rejected"), d;
      if (Date.now() - g > r) {
        i.error("lease assumed lost: no successful heartbeat in ttl", { work_id: A.id, ttl_ms: r, error: String(d) }), t.finish("assumed_lost");
        return;
      }
      i.warn("transient heartbeat failure", { work_id: A.id, error: String(d) });
    } finally {
      clearTimeout(E), c();
    }
  };
  for (await C(); !t.signal.aborted; ) await bC(a, t.signal), t.signal.throwIfAborted(), await C();
}
var $U = (() => {
  class e extends SU {
  }
  return e._errorName = "BetaHeartbeatPreconditionFailedError", e;
})(), hK = (() => {
  class e extends ae {
    retrieve(t, i, n) {
      const { environment_id: s, betas: a, workspace_id: r } = i;
      return this._client.get(pA`/v1/environments/${s}/work/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...a ?? [], "managed-agents-2026-04-01"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.retrieve", n, { route: "/v1/environments/{environment_id}/work/{work_id}", attributes: { "anthropic.environment.id": s, "anthropic.environment.work.id": t } }) });
    }
    update(t, i, n) {
      const { environment_id: s, betas: a, workspace_id: r, ...g } = i;
      return this._client.post(pA`/v1/environments/${s}/work/${t}`, { body: g, ...n, headers: QA([{ "anthropic-beta": [...a ?? [], "managed-agents-2026-04-01"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.update", n, { route: "/v1/environments/{environment_id}/work/{work_id}", attributes: { "anthropic.environment.id": s, "anthropic.environment.work.id": t } }) });
    }
    list(t, i = {}, n) {
      const { betas: s, ...a } = i ?? {};
      return this._client.getAPIList(pA`/v1/environments/${t}/work`, Se, { query: a, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.list", n, { route: "/v1/environments/{environment_id}/work", queryParams: ["limit", "page"], attributes: { "anthropic.environment.id": t } }) });
    }
    ack(t, i, n) {
      const { environment_id: s, betas: a } = i;
      return this._client.post(pA`/v1/environments/${s}/work/${t}/ack`, { ...n, headers: QA([{ "anthropic-beta": [...a ?? [], "managed-agents-2026-04-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.ack", n, { route: "/v1/environments/{environment_id}/work/{work_id}/ack", attributes: { "anthropic.environment.id": s, "anthropic.environment.work.id": t } }) });
    }
    heartbeat(t, i, n) {
      const { environment_id: s, desired_ttl_seconds: a, expected_last_heartbeat: r, betas: g } = i;
      return this._client.post(pA`/v1/environments/${s}/work/${t}/heartbeat`, { query: { desired_ttl_seconds: a, expected_last_heartbeat: r }, ...n, headers: QA([{ "anthropic-beta": [...g ?? [], "managed-agents-2026-04-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.heartbeat", n, { route: "/v1/environments/{environment_id}/work/{work_id}/heartbeat", queryParams: ["desired_ttl_seconds", "expected_last_heartbeat"], attributes: { "anthropic.environment.id": s, "anthropic.environment.work.id": t } }) });
    }
    poll(t, i = {}, n) {
      const { betas: s, "Anthropic-Worker-ID": a, ...r } = i ?? {};
      return this._client.get(pA`/v1/environments/${t}/work/poll`, { query: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "Anthropic-Worker-ID": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.poll", n, { route: "/v1/environments/{environment_id}/work/poll", queryParams: ["block_ms", "reclaim_older_than_ms"], attributes: { "anthropic.environment.id": t } }) });
    }
    stats(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/environments/${t}/work/stats`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.stats", n, { route: "/v1/environments/{environment_id}/work/stats", attributes: { "anthropic.environment.id": t } }) });
    }
    stop(t, i, n) {
      const { environment_id: s, betas: a, workspace_id: r, ...g } = i;
      return this._client.post(pA`/v1/environments/${s}/work/${t}/stop`, { body: g, ...n, headers: QA([{ "anthropic-beta": [...a ?? [], "managed-agents-2026-04-01"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.work.stop", n, { route: "/v1/environments/{environment_id}/work/{work_id}/stop", attributes: { "anthropic.environment.id": s, "anthropic.environment.work.id": t } }) });
    }
    poller(t) {
      return new DF({ ...t, client: this._client });
    }
    worker(t) {
      return new QK({ ...t, client: this._client });
    }
  }
  return e.BetaHeartbeatPreconditionFailedError = $U, e.WorkPoller = DF, e.EnvironmentWorker = QK, e;
})(), A2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaEnvironmentArchivedError", e;
})(), e2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaInvalidConfigTypeChangeError", e;
})(), t2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaInvalidMetadataError", e;
})(), i2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaEnvironmentCreateDisabledError", e;
})(), n2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaEnvironmentUpdateDisabledError", e;
})(), s2 = (() => {
  class e extends _l {
  }
  return e._errorName = "BetaEnvironmentNotFoundError", e;
})(), fK = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.work = new hK(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/environments", { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.create", i, { route: "/v1/environments", createdIDAttribute: "anthropic.environment.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/environments/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.retrieve", n, { route: "/v1/environments/{environment_id}", attributes: { "anthropic.environment.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/environments/${t}`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.update", n, { route: "/v1/environments/{environment_id}", attributes: { "anthropic.environment.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/environments", Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.list", i, { route: "/v1/environments", queryParams: ["include_archived", "limit", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.delete(pA`/v1/environments/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.delete", n, { route: "/v1/environments/{environment_id}", attributes: { "anthropic.environment.id": t } }) });
    }
    archive(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/environments/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.environments.archive", n, { route: "/v1/environments/{environment_id}/archive", attributes: { "anthropic.environment.id": t } }) });
    }
  }
  return e.BetaEnvironmentArchivedError = A2, e.BetaInvalidConfigTypeChangeError = e2, e.BetaInvalidMetadataError = t2, e.BetaEnvironmentCreateDisabledError = i2, e.BetaEnvironmentUpdateDisabledError = n2, e.BetaEnvironmentNotFoundError = s2, e.Work = hK, e.BetaHeartbeatPreconditionFailedError = $U, e;
})();
let mK = class extends ae {
  create(A, t, i) {
    const { view: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.post(pA`/v1/memory_stores/${A}/memories`, { query: { view: n }, body: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memories.create", i, { route: "/v1/memory_stores/{memory_store_id}/memories", queryParams: ["view"], attributes: { "gen_ai.memory.store.id": A }, createdIDAttribute: "gen_ai.memory.record.id" }) });
  }
  retrieve(A, t, i) {
    const { memory_store_id: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.get(pA`/v1/memory_stores/${n}/memories/${A}`, { query: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memories.retrieve", i, { route: "/v1/memory_stores/{memory_store_id}/memories/{memory_id}", queryParams: ["view"], attributes: { "gen_ai.memory.store.id": n, "gen_ai.memory.record.id": A } }) });
  }
  update(A, t, i) {
    const { memory_store_id: n, view: s, betas: a, workspace_id: r, ...g } = t;
    return this._client.post(pA`/v1/memory_stores/${n}/memories/${A}`, { query: { view: s }, body: g, ...i, headers: QA([{ "anthropic-beta": [...a ?? [], "agent-memory-2026-07-22"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memories.update", i, { route: "/v1/memory_stores/{memory_store_id}/memories/{memory_id}", queryParams: ["view"], attributes: { "gen_ai.memory.store.id": n, "gen_ai.memory.record.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/memory_stores/${A}/memories`, Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "agent-memory-2026-07-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memories.list", i, { route: "/v1/memory_stores/{memory_store_id}/memories", queryParams: ["depth", "limit", "page", "path_prefix", "view"], contentQueryParams: ["page"], attributes: { "gen_ai.memory.store.id": A } }) });
  }
  delete(A, t, i) {
    const { memory_store_id: n, expected_content_sha256: s, betas: a, workspace_id: r } = t;
    return this._client.delete(pA`/v1/memory_stores/${n}/memories/${A}`, { query: { expected_content_sha256: s }, ...i, headers: QA([{ "anthropic-beta": [...a ?? [], "agent-memory-2026-07-22"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memories.delete", i, { route: "/v1/memory_stores/{memory_store_id}/memories/{memory_id}", queryParams: ["expected_content_sha256"], attributes: { "gen_ai.memory.store.id": n, "gen_ai.memory.record.id": A } }) });
  }
};
class pK extends ae {
  retrieve(A, t, i) {
    const { memory_store_id: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.get(pA`/v1/memory_stores/${n}/memory_versions/${A}`, { query: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memory_versions.retrieve", i, { route: "/v1/memory_stores/{memory_store_id}/memory_versions/{memory_version_id}", queryParams: ["view"], attributes: { "gen_ai.memory.store.id": n, "anthropic.memory_store.memory_version.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/memory_stores/${A}/memory_versions`, Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "agent-memory-2026-07-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memory_versions.list", i, { route: "/v1/memory_stores/{memory_store_id}/memory_versions", queryParams: ["api_key_id", "created_at[gte]", "created_at[lte]", "limit", "memory_id", "operation", "page", "service_account_id", "session_id", "view"], attributes: { "gen_ai.memory.store.id": A } }) });
  }
  redact(A, t, i) {
    const { memory_store_id: n, betas: s, workspace_id: a } = t;
    return this._client.post(pA`/v1/memory_stores/${n}/memory_versions/${A}/redact`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.memory_versions.redact", i, { route: "/v1/memory_stores/{memory_store_id}/memory_versions/{memory_version_id}/redact", attributes: { "gen_ai.memory.store.id": n, "anthropic.memory_store.memory_version.id": A } }) });
  }
}
var wK = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.memories = new mK(this._client), this.memoryVersions = new pK(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/memory_stores", { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "agent-memory-2026-07-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.create", i, { route: "/v1/memory_stores", createdIDAttribute: "gen_ai.memory.store.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/memory_stores/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.retrieve", n, { route: "/v1/memory_stores/{memory_store_id}", attributes: { "gen_ai.memory.store.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/memory_stores/${t}`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.update", n, { route: "/v1/memory_stores/{memory_store_id}", attributes: { "gen_ai.memory.store.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/memory_stores", Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "agent-memory-2026-07-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.list", i, { route: "/v1/memory_stores", queryParams: ["created_at[gte]", "created_at[lte]", "include_archived", "limit", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.delete(pA`/v1/memory_stores/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.delete", n, { route: "/v1/memory_stores/{memory_store_id}", attributes: { "gen_ai.memory.store.id": t } }) });
    }
    archive(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/memory_stores/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "agent-memory-2026-07-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.memory_stores.archive", n, { route: "/v1/memory_stores/{memory_store_id}/archive", attributes: { "gen_ai.memory.store.id": t } }) });
    }
  }
  return e.Memories = mK, e.MemoryVersions = pK, e;
})(), k9 = /* @__PURE__ */ (() => {
  class e {
    constructor(t, i, n) {
      this.iterator = t, this.response = n, this.controller = i;
    }
    async *decoder() {
      const t = this.iterator;
      if (!t) throw new Ue("Cannot iterate over a consumed stream.");
      this.iterator = void 0;
      const i = new DX();
      for await (const n of t) for (const s of i.decode(n)) yield JSON.parse(s);
      for (const n of i.flush()) yield JSON.parse(n);
    }
    [Symbol.asyncIterator]() {
      return this.decoder();
    }
    static fromResponse(t, i) {
      if (!t.body) throw i.abort(), typeof globalThis.navigator < "u" && globalThis.navigator.product === "ReactNative" ? new Ue("The default react-native fetch implementation does not support streaming. Please use expo/fetch: https://docs.expo.dev/versions/latest/sdk/expo/#expofetch-api") : new Ue("Attempted to iterate over a response with no body");
      return new e(kU(t.body), i, t);
    }
  }
  return e;
})();
let yK = class extends ae {
  create(A, t) {
    const { betas: i, user_profile_id: n, workspace_id: s, ...a } = A;
    return this._client.post("/v1/messages/batches", { body: a, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0, ...n != null ? { "anthropic-user-profile-id": n } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.messages.batches.create", t, { route: "/v1/messages/batches", attributes: { "anthropic.message.batch.request_count": a.requests?.length }, createdIDAttribute: "anthropic.message.batch.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.get(pA`/v1/messages/batches/${A}`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.messages.batches.retrieve", i, { route: "/v1/messages/batches/{message_batch_id}", attributes: { "anthropic.message.batch.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, workspace_id: n, ...s } = A ?? {};
    return this._client.getAPIList("/v1/messages/batches", Aa, { query: s, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0, ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.messages.batches.list", t, { route: "/v1/messages/batches", queryParams: ["after_id", "before_id", "limit"] }) });
  }
  delete(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.delete(pA`/v1/messages/batches/${A}`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.messages.batches.delete", i, { route: "/v1/messages/batches/{message_batch_id}", attributes: { "anthropic.message.batch.id": A } }) });
  }
  cancel(A, t = {}, i) {
    const { betas: n, workspace_id: s } = t ?? {};
    return this._client.post(pA`/v1/messages/batches/${A}/cancel`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.messages.batches.cancel", i, { route: "/v1/messages/batches/{message_batch_id}/cancel", attributes: { "anthropic.message.batch.id": A } }) });
  }
  async results(A, t = {}, i) {
    const n = await this.retrieve(A, t, i);
    if (!n.results_url) throw new Ue(`No batch \`results_url\`; Has it finished processing? ${n.processing_status} - ${n.id}`);
    const { betas: s, workspace_id: a } = t ?? {};
    return this._client.get(n.results_url, { ...i, headers: QA([{ Accept: "application/binary", ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0, ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), stream: true, __qualifiers: { beta: "true" }, __binaryResponse: true, __span: X(this._client, "anthropic.messages.batches.results", i, { route: "/v1/messages/batches/{message_batch_id}/results", attributes: { "anthropic.message.batch.id": A } }) })._thenUnwrap((r, g) => k9.fromResponse(g.response, g.controller));
  }
};
const v9 = { "claude-opus-4@20250514": 8192, "anthropic.claude-opus-4-1-20250805-v1:0": 8192, "claude-opus-4-1@20250805": 8192 }, JD = { "claude-mythos-preview": "June 30th, 2026", "claude-opus-4-5": "January 22nd, 2027", "claude-opus-4-5-20251101": "January 22nd, 2027", "claude-sonnet-4-5": "November 30th, 2026", "claude-sonnet-4-5-20250929": "November 30th, 2026" }, R9 = ["claude-opus-4-6", "claude-mythos-preview"];
function F9(e) {
  return e?.output_format ?? e?.output_config?.format;
}
function DK(e, A, t) {
  const i = F9(A);
  return !A || !("parse" in (i ?? {})) ? { ...e, content: e.content.map((n) => {
    if (n.type === "text") {
      const s = Object.defineProperty({ ...n }, "parsed_output", { value: null, enumerable: false });
      return Object.defineProperty(s, "parsed", { get() {
        return t.logger.warn("The `parsed` property on `text` blocks is deprecated, please use `parsed_output` instead."), null;
      }, enumerable: false });
    }
    return n;
  }), parsed_output: null } : a2(e, A, t);
}
function a2(e, A, t) {
  let i = null;
  const n = e.content.map((s) => {
    if (s.type === "text") {
      const a = sQA(A, s.text);
      i === null && (i = a);
      const r = Object.defineProperty({ ...s }, "parsed_output", { value: a, enumerable: false });
      return Object.defineProperty(r, "parsed", { get() {
        return t.logger.warn("The `parsed` property on `text` blocks is deprecated, please use `parsed_output` instead."), a;
      }, enumerable: false });
    }
    return s;
  });
  return { ...e, content: n, parsed_output: i };
}
function sQA(e, A) {
  const t = F9(e);
  if (t?.type !== "json_schema") return null;
  try {
    return "parse" in t ? t.parse(A) : JSON.parse(A);
  } catch (i) {
    throw new Ue(`Failed to parse structured output: ${i}`);
  }
}
function x9(e, A) {
  const { betas: t, user_profile_id: i, workspace_id: n, tools: s, messages: a } = e;
  return QA([{ ...t?.toString() != null ? { "anthropic-beta": t?.toString() } : void 0, ...i != null ? { "anthropic-user-profile-id": i } : void 0, ...n != null ? { "anthropic-workspace-id": n } : void 0 }, A9(s, a), A?.headers]);
}
function aQA(e, A, t) {
  if (!e._tracer) return;
  const i = x9(A, t);
  return X(e, "anthropic.messages.create", t, gS(e, { body: MF(A), headers: i, stream: true }));
}
function MF(e) {
  if (!e.output_format) return e;
  o2(e);
  const { output_format: A, ...t } = e;
  return { ...t, output_config: { ...e.output_config, format: A } };
}
function o2(e) {
  if (e.output_format && e.output_config?.format) throw new Ue("Both output_format and output_config.format were provided. Please use only output_config.format (output_format is deprecated).");
}
const G9 = ["true", "false", "null"], U9 = (e) => e === " " || e === "	" || e === `
` || e === "\r", oQA = (e, A) => G9.some((t) => t !== e && t.startsWith(e)) && [...A].every(U9), rQA = (e) => {
  let A = 0, t = [];
  for (; A < e.length; ) {
    let i = e[A];
    if (i === "{") {
      t.push({ type: "brace", value: "{" }), A++;
      continue;
    }
    if (i === "}") {
      t.push({ type: "brace", value: "}" }), A++;
      continue;
    }
    if (i === "[") {
      t.push({ type: "paren", value: "[" }), A++;
      continue;
    }
    if (i === "]") {
      t.push({ type: "paren", value: "]" }), A++;
      continue;
    }
    if (i === ":") {
      t.push({ type: "separator", value: ":" }), A++;
      continue;
    }
    if (i === ",") {
      t.push({ type: "delimiter", value: "," }), A++;
      continue;
    }
    if (i === '"') {
      const a = A + 1;
      let r = a, g = false;
      for (; ; ) {
        if (r = e.indexOf('"', r), r === -1) {
          g = true;
          break;
        }
        let I = 0, C = r - 1;
        for (; C >= a && e[C] === "\\"; ) I++, C--;
        if (I % 2 === 0) break;
        r++;
      }
      g ? A = e.length : (t.push({ type: "string", value: e.slice(a, r) }), A = r + 1);
      continue;
    }
    if (U9(i)) {
      A++;
      continue;
    }
    let n = /[0-9]/;
    if (i && n.test(i) || i === "-" || i === ".") {
      let a = "";
      for (i === "-" && (a += i, i = e[++A]); i && (n.test(i) || i === "." || i === "e" || i === "E" || (i === "-" || i === "+") && (a[a.length - 1] === "e" || a[a.length - 1] === "E")); ) a += i, i = e[++A];
      t.push({ type: "number", value: a, unterminated: A === e.length });
      continue;
    }
    let s = /[a-z]/i;
    if (i && s.test(i)) {
      let a = "";
      for (; i && s.test(i) && A !== e.length; ) a += i, i = e[++A];
      if (G9.includes(a)) t.push({ type: "name", value: a });
      else if (!oQA(a, e.slice(A))) return null;
      continue;
    }
    return null;
  }
  return t;
}, gQA = (e) => {
  let A = [];
  for (const s of e) (s.type === "brace" || s.type === "paren") && (s.value === "{" || s.value === "[" ? A.push(s.value) : A.pop());
  let t = A[A.length - 1], i = e.length, n = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][-+]?[0-9]+)?$/;
  for (; i > 0; ) {
    let s = e[i - 1];
    switch (s.type) {
      case "separator":
        i--;
        continue;
      case "number":
        if (s.unterminated || !n.test(s.value)) {
          i--;
          continue;
        }
        break;
      case "string":
        let a = e[i - 2];
        if (t === "{" && (a?.type === "delimiter" || a?.type === "brace" && a.value === "{")) {
          i--;
          continue;
        }
        break;
      case "delimiter":
        i--;
        break;
    }
    break;
  }
  return e.slice(0, i);
}, lQA = (e) => {
  let A = [];
  for (const t of e) if (!(t.type !== "brace" && t.type !== "paren")) {
    if (t.value === "{") A.push("}");
    else if (t.value === "[") A.push("]");
    else if (A.pop() !== t.value) return null;
  }
  return A.length > 0 && A.reverse().map((t) => {
    t === "}" ? e.push({ type: "brace", value: "}" }) : t === "]" && e.push({ type: "paren", value: "]" });
  }), e;
}, bK = (e) => e?.type === "string" || e?.type === "number" || e?.type === "name", IQA = (e) => {
  let A = "";
  return e.map((t, i) => {
    bK(e[i - 1]) && bK(t) && (A += " "), t.type === "string" ? A += '"' + t.value + '"' : A += t.value;
  }), A;
}, cQA = (e) => {
  const A = rQA(e), t = A && lQA(gQA(A));
  return JSON.parse(t ? IQA(t) : e);
}, yE = "__json_buf";
function j9(e, A) {
  const t = {};
  for (const s of Object.keys(e)) s !== "input" && (t[s] = e[s]);
  Object.defineProperty(t, yE, { value: A, enumerable: false, writable: true });
  let i, n = false;
  return Object.defineProperty(t, "input", { enumerable: true, configurable: true, get() {
    return n || (i = A ? cQA(A) : {}, n = true), i;
  } }), t;
}
var ca, LI, Vr, Vd, dw, Pd, zd, hw, Xd, Pr, $d, fw, mw, nC, pw, ww, yw, Ah, zr, Os, eh, vk, SK, th, Rk, Fk, xk, MK, Gk;
function Uk(e) {
  return e.type === "tool_use" || e.type === "server_tool_use" || e.type === "mcp_tool_use";
}
var r2 = (() => {
  class e {
    constructor(t, i) {
      ca.add(this), this.messages = [], this.receivedMessages = [], LI.set(this, void 0), Vr.set(this, null), this.controller = new AbortController(), Vd.set(this, void 0), dw.set(this, () => {
      }), Pd.set(this, () => {
      }), zd.set(this, void 0), hw.set(this, () => {
      }), Xd.set(this, () => {
      }), Pr.set(this, {}), $d.set(this, false), fw.set(this, false), mw.set(this, false), nC.set(this, false), pw.set(this, void 0), ww.set(this, void 0), yw.set(this, void 0), Ah.set(this, void 0), zr.set(this, void 0), Os.set(this, void 0), eh.set(this, void 0), th.set(this, (n) => {
        if (jA(this, fw, true), U(this, Os, "f") && (U(this, Os, "f").streamed = void 0), xC(n) && (n = new $a()), n instanceof $a) return jA(this, mw, true), this._emit("abort", n);
        if (n instanceof Ue) return this._emit("error", n);
        if (n instanceof Error) {
          const s = new Ue(n.message);
          return s.cause = n, this._emit("error", s);
        }
        return this._emit("error", new Ue(String(n)));
      }), jA(this, Vd, new Promise((n, s) => {
        jA(this, dw, n, "f"), jA(this, Pd, s, "f");
      })), jA(this, zd, new Promise((n, s) => {
        jA(this, hw, n, "f"), jA(this, Xd, s, "f");
      })), U(this, Vd, "f").catch(() => {
      }), U(this, zd, "f").catch(() => {
      }), jA(this, Vr, t), jA(this, Ah, i?.logger ?? console), jA(this, zr, i?.client);
    }
    get response() {
      return U(this, pw, "f");
    }
    get request_id() {
      return U(this, ww, "f");
    }
    get workspace_id() {
      return U(this, yw, "f");
    }
    async withResponse() {
      jA(this, nC, true);
      const t = await U(this, Vd, "f");
      if (!t) throw new Error("Could not resolve a `Response` object");
      return { data: this, response: t, request_id: t.headers.get("request-id"), workspace_id: t.headers.get("anthropic-workspace-id") };
    }
    static fromReadableStream(t) {
      const i = new e(null);
      return i._run(() => i._fromReadableStream(t)), i;
    }
    static createMessage(t, i, n, { logger: s, client: a } = {}) {
      const r = new e(i, { logger: s, client: a });
      for (const g of i.messages) r._addMessageParam(g);
      return jA(r, Vr, { ...i, stream: true }), r._run(() => r._createMessage((g, I) => t.create(g, I), { ...i, stream: true }, { ...n, headers: { ...n?.headers, [KU]: "stream" } })), r;
    }
    _start(t, i, n, s) {
      for (const g of i.messages) this._addMessageParam(g);
      const a = U(this, zr, "f");
      jA(this, zr, void 0);
      const r = (g, I) => t(g, I)._thenUnwrap((C, { options: B }) => (jA(this, zr, a), jA(this, Os, B.__span), jA(this, eh, B.body), C));
      this._run(() => this._createMessage(r, { ...i, stream: true }, n).finally(s));
    }
    _run(t) {
      t().then(() => {
        this._emitFinal(), this._emit("end");
      }, U(this, th, "f"));
    }
    _addMessageParam(t) {
      this.messages.push(t);
    }
    _addMessage(t, i = true) {
      this.receivedMessages.push(t), i && this._emit("message", t);
    }
    async _createMessage(t, i, n) {
      const s = n?.signal;
      let a;
      s && (s.aborted && this.controller.abort(), a = this.controller.abort.bind(this.controller), s.addEventListener("abort", a));
      try {
        U(this, ca, "m", Rk).call(this), jA(this, Os, n?.__span ?? (U(this, zr, "f") && aQA(U(this, zr, "f"), i, n)), "f");
        const { response: r, data: g } = await t({ ...i, stream: true }, { ...n, __span: U(this, Os, "f"), signal: this.controller.signal }).withResponse();
        try {
          this._connected(r);
        } catch (I) {
          throw U(this, Os, "f") && (U(this, Os, "f").failure = I), g.controller.abort(), I;
        }
        for await (const I of g) try {
          U(this, ca, "m", Fk).call(this, I);
        } catch (C) {
          throw U(this, Os, "f") && (U(this, Os, "f").failure = C), C;
        }
        if (g.controller.signal?.aborted) throw new $a();
        U(this, ca, "m", xk).call(this);
      } finally {
        s && a && s.removeEventListener("abort", a);
      }
    }
    _connected(t) {
      this.ended || (jA(this, pw, t), jA(this, ww, t?.headers.get("request-id")), jA(this, yw, t?.headers.get("anthropic-workspace-id")), U(this, dw, "f").call(this, t), this._emit("connect"));
    }
    get ended() {
      return U(this, $d, "f");
    }
    get errored() {
      return U(this, fw, "f");
    }
    get aborted() {
      return U(this, mw, "f");
    }
    abort() {
      this.controller.abort();
    }
    on(t, i) {
      return (U(this, Pr, "f")[t] || (U(this, Pr, "f")[t] = [])).push({ listener: i }), this;
    }
    off(t, i) {
      const n = U(this, Pr, "f")[t];
      if (!n) return this;
      const s = n.findIndex((a) => a.listener === i);
      return s >= 0 && n.splice(s, 1), this;
    }
    once(t, i) {
      return (U(this, Pr, "f")[t] || (U(this, Pr, "f")[t] = [])).push({ listener: i, once: true }), this;
    }
    emitted(t) {
      return new Promise((i, n) => {
        jA(this, nC, true), t !== "error" && this.once("error", n), this.once(t, i);
      });
    }
    async done() {
      jA(this, nC, true), await U(this, zd, "f");
    }
    get currentMessage() {
      return U(this, LI, "f");
    }
    async finalMessage() {
      return await this.done(), U(this, ca, "m", vk).call(this);
    }
    async finalText() {
      return await this.done(), U(this, ca, "m", SK).call(this);
    }
    _emit(t, ...i) {
      if (U(this, $d, "f")) return;
      t === "end" && (jA(this, $d, true), U(this, hw, "f").call(this));
      const n = U(this, Pr, "f")[t];
      if (n && (U(this, Pr, "f")[t] = n.filter((s) => !s.once), n.forEach(({ listener: s }) => s(...i))), t === "abort") {
        const s = i[0];
        !U(this, nC, "f") && !n?.length && Promise.reject(s), U(this, Pd, "f").call(this, s), U(this, Xd, "f").call(this, s), this._emit("end");
        return;
      }
      if (t === "error") {
        const s = i[0];
        !U(this, nC, "f") && !n?.length && Promise.reject(s), U(this, Pd, "f").call(this, s), U(this, Xd, "f").call(this, s), this._emit("end");
      }
    }
    _emitFinal() {
      this.receivedMessages.at(-1) && this._emit("finalMessage", U(this, ca, "m", vk).call(this));
    }
    _deliverEvent(t, i) {
      this._emit("_rawEvent", t), i && this._emit("streamEvent", t, i);
    }
    async _fromReadableStream(t, i) {
      const n = i?.signal;
      let s;
      n && (n.aborted && this.controller.abort(), s = this.controller.abort.bind(this.controller), n.addEventListener("abort", s));
      try {
        U(this, ca, "m", Rk).call(this), this._connected(null);
        const a = kl.fromReadableStream(t, this.controller);
        for await (const r of a) U(this, ca, "m", Fk).call(this, r);
        if (a.controller.signal?.aborted) throw new $a();
        U(this, ca, "m", xk).call(this);
      } finally {
        n && s && n.removeEventListener("abort", s);
      }
    }
    [(LI = /* @__PURE__ */ new WeakMap(), Vr = /* @__PURE__ */ new WeakMap(), Vd = /* @__PURE__ */ new WeakMap(), dw = /* @__PURE__ */ new WeakMap(), Pd = /* @__PURE__ */ new WeakMap(), zd = /* @__PURE__ */ new WeakMap(), hw = /* @__PURE__ */ new WeakMap(), Xd = /* @__PURE__ */ new WeakMap(), Pr = /* @__PURE__ */ new WeakMap(), $d = /* @__PURE__ */ new WeakMap(), fw = /* @__PURE__ */ new WeakMap(), mw = /* @__PURE__ */ new WeakMap(), nC = /* @__PURE__ */ new WeakMap(), pw = /* @__PURE__ */ new WeakMap(), ww = /* @__PURE__ */ new WeakMap(), yw = /* @__PURE__ */ new WeakMap(), Ah = /* @__PURE__ */ new WeakMap(), zr = /* @__PURE__ */ new WeakMap(), Os = /* @__PURE__ */ new WeakMap(), eh = /* @__PURE__ */ new WeakMap(), th = /* @__PURE__ */ new WeakMap(), ca = /* @__PURE__ */ new WeakSet(), vk = function() {
      if (this.receivedMessages.length === 0) throw new Ue("stream ended without producing a Message with role=assistant");
      return this.receivedMessages.at(-1);
    }, SK = function() {
      if (this.receivedMessages.length === 0) throw new Ue("stream ended without producing a Message with role=assistant");
      const i = this.receivedMessages.at(-1).content.filter((n) => n.type === "text").map((n) => n.text);
      if (i.length === 0) throw new Ue("stream ended without producing a content block with type=text");
      return i.join(" ");
    }, Rk = function() {
      this.ended || jA(this, LI, void 0);
    }, Fk = function(i) {
      if (this.ended) return;
      const n = U(this, ca, "m", MK).call(this, i);
      if (this._deliverEvent(i, n), !!n) switch (i.type) {
        case "content_block_delta": {
          const s = n.content.at(-1);
          switch (i.delta.type) {
            case "text_delta": {
              s.type === "text" && this._emit("text", i.delta.text, s.text || "");
              break;
            }
            case "citations_delta": {
              s.type === "text" && this._emit("citation", i.delta.citation, s.citations ?? []);
              break;
            }
            case "input_json_delta": {
              if (Uk(s) && U(this, Pr, "f").inputJson?.length) {
                let a;
                try {
                  a = s.input;
                } catch (r) {
                  U(this, th, "f").call(this, U(this, ca, "m", Gk).call(this, s, r));
                  break;
                }
                this._emit("inputJson", i.delta.partial_json, a);
              }
              break;
            }
            case "thinking_delta": {
              s.type === "thinking" && this._emit("thinking", i.delta.thinking, s.thinking);
              break;
            }
            case "signature_delta": {
              s.type === "thinking" && this._emit("signature", s.signature);
              break;
            }
            case "compaction_delta": {
              s.type === "compaction" && s.content && this._emit("compaction", s.content);
              break;
            }
            default:
              i.delta;
          }
          break;
        }
        case "message_stop": {
          U(this, zr, "f") && U(this, Os, "f") && U(this, Vr, "f") && WU(U(this, zr, "f"), U(this, Os, "f"), U(this, eh, "f") ?? U(this, Vr, "f"), n), this._addMessageParam(n), this._addMessage(DK(n, U(this, Vr, "f"), { logger: U(this, Ah, "f") }), true);
          break;
        }
        case "content_block_stop": {
          this._emit("contentBlock", n.content.at(-1));
          break;
        }
        case "message_start": {
          jA(this, LI, n), U(this, Os, "f") && U(this, Vr, "f") && (U(this, Os, "f").streamed = { body: U(this, eh, "f") ?? U(this, Vr, "f"), message: n });
          break;
        }
      }
    }, xk = function() {
      if (this.ended) throw new Ue("stream has ended, this shouldn't happen");
      const i = U(this, LI, "f");
      if (!i) throw new Ue("request ended without sending any chunks");
      return jA(this, LI, void 0), DK(i, U(this, Vr, "f"), { logger: U(this, Ah, "f") });
    }, MK = function(i) {
      let n = U(this, LI, "f");
      if (i.type === "message_start") {
        if (n) throw new Ue(`Unexpected event order, got ${i.type} before receiving "message_stop"`);
        return i.message;
      }
      if (n) switch (i.type) {
        case "message_stop":
          return n;
        case "message_delta":
          return n.stop_reason = i.delta.stop_reason, n.stop_sequence = i.delta.stop_sequence, n.stop_details = i.delta.stop_details, n.usage.output_tokens = i.usage.output_tokens, i.delta.container != null && (n.container = i.delta.container), i.context_management != null && (n.context_management = i.context_management), i.input_transformations != null && (n.input_transformations = i.input_transformations), i.usage.input_tokens != null && (n.usage.input_tokens = i.usage.input_tokens), i.usage.cache_creation_input_tokens != null && (n.usage.cache_creation_input_tokens = i.usage.cache_creation_input_tokens), i.usage.cache_read_input_tokens != null && (n.usage.cache_read_input_tokens = i.usage.cache_read_input_tokens), i.usage.server_tool_use != null && (n.usage.server_tool_use = i.usage.server_tool_use), i.usage.iterations != null && (n.usage.iterations = i.usage.iterations), i.usage.fallback_credit != null && (n.usage.fallback_credit = i.usage.fallback_credit), i.usage.output_tokens_details != null && (n.usage.output_tokens_details = i.usage.output_tokens_details), n;
        case "content_block_start":
          return n.content.push(i.content_block), i.content_block.type === "fallback" && (n.model = i.content_block.to.model), n;
        case "content_block_delta": {
          const s = n.content.at(i.index);
          switch (i.delta.type) {
            case "text_delta": {
              s?.type === "text" && (n.content[i.index] = { ...s, text: (s.text || "") + i.delta.text });
              break;
            }
            case "citations_delta": {
              s?.type === "text" && (n.content[i.index] = { ...s, citations: [...s.citations ?? [], i.delta.citation] });
              break;
            }
            case "input_json_delta": {
              if (s && Uk(s)) {
                const a = (s[yE] || "") + i.delta.partial_json;
                n.content[i.index] = j9(s, a);
              }
              break;
            }
            case "thinking_delta": {
              s?.type === "thinking" && (n.content[i.index] = { ...s, thinking: s.thinking + i.delta.thinking });
              break;
            }
            case "signature_delta": {
              s?.type === "thinking" && (n.content[i.index] = { ...s, signature: i.delta.signature });
              break;
            }
            case "compaction_delta": {
              if (s?.type === "compaction") {
                const a = { ...s, content: i.delta.content };
                "encrypted_content" in i.delta && (a.encrypted_content = i.delta.encrypted_content), n.content[i.index] = a;
              }
              break;
            }
            default:
              i.delta;
          }
          return n;
        }
        case "content_block_stop": {
          const s = n.content.at(i.index);
          if (s && Uk(s) && yE in s) {
            let a;
            try {
              a = s.input;
            } catch (r) {
              a = {}, U(this, th, "f").call(this, U(this, ca, "m", Gk).call(this, s, r));
            }
            Object.defineProperty(s, "input", { value: a, enumerable: true, configurable: true, writable: true });
          }
          return n;
        }
        default:
          return n;
      }
    }, Gk = function(i, n) {
      const s = i[yE];
      return new Ue(`Unable to parse tool parameter JSON from model. Please retry your request or adjust your prompt. Error: ${n}. JSON: ${s}`);
    }, Symbol.asyncIterator)]() {
      const t = [], i = [];
      let n = false;
      return this.on("_rawEvent", (s) => {
        const a = i.shift();
        a ? a.resolve(s) : t.push(s);
      }), this.on("end", () => {
        n = true;
        for (const s of i) s.resolve(void 0);
        i.length = 0;
      }), this.on("abort", (s) => {
        n = true;
        for (const a of i) a.reject(s);
        i.length = 0;
      }), this.on("error", (s) => {
        n = true;
        for (const a of i) a.reject(s);
        i.length = 0;
      }), { next: async () => t.length ? { value: t.shift(), done: false } : n ? { value: void 0, done: true } : new Promise((a, r) => i.push({ resolve: a, reject: r })).then((a) => a ? { value: a, done: false } : { value: void 0, done: true }), return: async () => (this.abort(), { value: void 0, done: true }) };
    }
    toReadableStream() {
      return new kl(this[Symbol.asyncIterator].bind(this), this.controller).toReadableStream();
    }
  }
  return e;
})();
const J9 = { browser_toolset_20260801: "browser", computer_toolset_20260801: "computer" };
function HE(e) {
  return J9[e.type];
}
function jf(e) {
  return "run" in e && e.type != null && Object.prototype.hasOwnProperty.call(J9, e.type);
}
var Y9 = (() => {
  class e extends Ue {
    constructor(t, i) {
      super(t), i && "cause" in i && (this.cause = i.cause);
    }
  }
  return e._errorName = "ToolsetUsageError", e;
})(), Py = (() => {
  class e extends Y9 {
  }
  return e._errorName = "ToolsetContractError", e;
})();
const T9 = "Not executed: an earlier action in this turn failed.", LK = { browser: T9, computer: "Not executed: an earlier computer action in this turn failed." };
function CQA(e) {
  return Object.prototype.hasOwnProperty.call(LK, e) ? LK[e] : T9;
}
function YD(e, A, t = false) {
  return t && (A === "" || Array.isArray(A) && A.length === 0) && (A = "The tool call failed with an empty error message."), { type: "tool_result", tool_use_id: e.id, toolset_name: e.toolset_name ?? null, content: A, ...t ? { is_error: true } : {} };
}
function uQA(e, A) {
  if (e instanceof Y9) throw e;
  BQA(A.signal);
}
function BQA(e) {
  if (e?.aborted) throw new $a();
}
async function EQA(e, A, t = {}) {
  const i = HE(e);
  if (A.toolset_name !== i) throw new Py(`tool_use ${JSON.stringify(A.id)} (toolset_name=${JSON.stringify(A.toolset_name ?? null)}, name=${JSON.stringify(A.name)}) is not a member call of the ${JSON.stringify(i)} toolset`);
  const n = { ...t, toolUse: A, toolUseBlock: A };
  try {
    return YD(A, await e.run(n, A));
  } catch (s) {
    return uQA(s, n), YD(A, UEA(s instanceof XU ? s.content : GEA(s)), true);
  }
}
let NK = class extends ae {
  retrieve(A, t) {
    return this._client.get(pA`/v1/organizations/api_keys/${A}`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.api_keys.retrieve", t, { route: "/v1/organizations/api_keys/{api_key_id}", attributes: { "anthropic.organization.api_key.id": A } }) });
  }
  update(A, t, i) {
    return this._client.post(pA`/v1/organizations/api_keys/${A}`, { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.api_keys.update", i, { route: "/v1/organizations/api_keys/{api_key_id}", attributes: { "anthropic.organization.api_key.id": A } }) });
  }
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/api_keys", Aa, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.api_keys.list", t, { route: "/v1/organizations/api_keys", queryParams: ["after_id", "before_id", "created_by_user_id", "limit", "status", "workspace_id"] }) });
  }
}, kK = class extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/artifacts", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.artifacts.list", t, { route: "/v1/organizations/analytics/artifacts", queryParams: ["date", "filter", "group_by", "limit", "page"] }) });
  }
}, vK = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/connectors", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.connectors.list", t, { route: "/v1/organizations/analytics/connectors", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["filter"] }) });
  }
};
class RK extends ae {
  list(A, t) {
    const { betas: i, ...n } = A;
    return this._client.getAPIList("/v1/organizations/analytics/cost", fQ, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "analytics-usage-cost-2026-08-24"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.cost.list", t, { route: "/v1/organizations/analytics/cost", queryParams: ["actor_ids", "actor_types", "agent_ids", "api_key_ids", "claude_tag_categories", "claude_tag_user_ids", "context_windows", "deployment_ids", "ending_at", "environment_ids", "exclude_deleted_users", "group_by", "inference_geos", "limit", "models", "order", "order_by", "organization_ids", "page", "products", "rbac_group_ids", "service_tiers", "session_ids", "slack_channel_ids", "speeds", "starting_at", "time_bucket_width", "user_profile_ids", "workspace_ids"] }) });
  }
}
class FK extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/cost_report", fQ, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.cost_report.list", t, { route: "/v1/organizations/analytics/cost_report", queryParams: ["bucket_width", "claude_tag_categories", "claude_tag_user_ids", "context_windows", "ending_at", "group_by", "inference_geos", "limit", "models", "page", "products", "rbac_group_ids", "slack_channel_ids", "speeds", "starting_at", "user_ids"] }) });
  }
}
let xK = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/plugins", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.plugins.list", t, { route: "/v1/organizations/analytics/plugins", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["filter"] }) });
  }
}, GK = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/skills", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.skills.list", t, { route: "/v1/organizations/analytics/skills", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["filter"] }) });
  }
}, UK = class extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/summaries", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.summaries.list", t, { route: "/v1/organizations/analytics/summaries", queryParams: ["ending_date", "filter", "limit", "page", "starting_date"] }) });
  }
};
class jK extends ae {
  list(A, t) {
    const { betas: i, ...n } = A;
    return this._client.getAPIList("/v1/organizations/analytics/usage", fQ, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "analytics-usage-cost-2026-08-24"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.usage.list", t, { route: "/v1/organizations/analytics/usage", queryParams: ["actor_ids", "actor_types", "agent_ids", "api_key_ids", "claude_tag_categories", "claude_tag_user_ids", "context_windows", "deployment_ids", "ending_at", "environment_ids", "exclude_deleted_users", "group_by", "inference_geos", "limit", "models", "order", "order_by", "organization_ids", "page", "products", "rbac_group_ids", "service_tiers", "session_ids", "slack_channel_ids", "speeds", "starting_at", "time_bucket_width", "user_profile_ids", "workspace_ids"] }) });
  }
}
class JK extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/usage_report", fQ, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.usage_report.list", t, { route: "/v1/organizations/analytics/usage_report", queryParams: ["bucket_width", "claude_tag_categories", "claude_tag_user_ids", "context_windows", "ending_at", "group_by", "inference_geos", "limit", "models", "page", "products", "rbac_group_ids", "slack_channel_ids", "speeds", "starting_at", "user_ids"] }) });
  }
}
class YK extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/user_cost_report", fQ, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.user_cost_report.list", t, { route: "/v1/organizations/analytics/user_cost_report", queryParams: ["bucket_width", "claude_tag_categories", "claude_tag_user_ids", "context_windows", "ending_at", "exclude_deleted_users", "group_by", "inference_geos", "limit", "models", "order", "order_by", "page", "products", "rbac_group_ids", "slack_channel_ids", "speeds", "starting_at", "user_ids"] }) });
  }
}
class TK extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/user_usage_report", fQ, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.user_usage_report.list", t, { route: "/v1/organizations/analytics/user_usage_report", queryParams: ["bucket_width", "claude_tag_categories", "claude_tag_user_ids", "context_windows", "ending_at", "exclude_deleted_users", "group_by", "inference_geos", "limit", "models", "order", "order_by", "page", "products", "rbac_group_ids", "slack_channel_ids", "speeds", "starting_at", "user_ids"] }) });
  }
}
let OK = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/users", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.users.list", t, { route: "/v1/organizations/analytics/users", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["page"] }) });
  }
}, HK = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/apps/chat/projects", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.analytics.apps.chat.projects.list", t, { route: "/v1/organizations/analytics/apps/chat/projects", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"] }) });
  }
};
var _K = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.projects = new HK(this._client);
    }
  }
  return e.Projects = HK, e;
})(), WK = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.chat = new _K(this._client);
    }
  }
  return e.Chat = _K, e;
})(), KK = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.summaries = new UK(this._client), this.users = new OK(this._client), this.apps = new WK(this._client), this.connectors = new vK(this._client), this.plugins = new xK(this._client), this.skills = new GK(this._client), this.artifacts = new kK(this._client), this.usage = new jK(this._client), this.cost = new RK(this._client), this.usageReport = new JK(this._client), this.userUsageReport = new TK(this._client), this.costReport = new FK(this._client), this.userCostReport = new YK(this._client);
    }
  }
  return e.Summaries = UK, e.Users = OK, e.Apps = WK, e.Connectors = vK, e.Plugins = xK, e.Skills = GK, e.Artifacts = kK, e.Usage = jK, e.Cost = RK, e.UsageReport = JK, e.UserUsageReport = TK, e.CostReport = FK, e.UserCostReport = YK, e;
})();
let ZK = class extends ae {
  retrieve(A = {}, t) {
    const { betas: i } = A ?? {};
    return this._client.get("/v1/organizations/compliance_settings", { ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.compliance_settings.retrieve", t, { route: "/v1/organizations/compliance_settings" }) });
  }
  update(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/compliance_settings", { body: n, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.compliance_settings.update", t, { route: "/v1/organizations/compliance_settings" }) });
  }
}, qK = class extends ae {
  create(A, t) {
    return this._client.post("/v1/organizations/external_keys", { body: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_keys.create", t, { route: "/v1/organizations/external_keys", createdIDAttribute: "anthropic.organization.external_key.id" }) });
  }
  retrieve(A, t) {
    return this._client.get(pA`/v1/organizations/external_keys/${A}`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_keys.retrieve", t, { route: "/v1/organizations/external_keys/{external_key_id}", attributes: { "anthropic.organization.external_key.id": A } }) });
  }
  update(A, t, i) {
    return this._client.post(pA`/v1/organizations/external_keys/${A}`, { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_keys.update", i, { route: "/v1/organizations/external_keys/{external_key_id}", attributes: { "anthropic.organization.external_key.id": A } }) });
  }
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/external_keys", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_keys.list", t, { route: "/v1/organizations/external_keys", queryParams: ["limit", "page"] }) });
  }
  delete(A, t) {
    return this._client.delete(pA`/v1/organizations/external_keys/${A}`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_keys.delete", t, { route: "/v1/organizations/external_keys/{external_key_id}", attributes: { "anthropic.organization.external_key.id": A } }) });
  }
  validate(A, t) {
    return this._client.post(pA`/v1/organizations/external_keys/${A}/validate`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_keys.validate", t, { route: "/v1/organizations/external_keys/{external_key_id}/validate", attributes: { "anthropic.organization.external_key.id": A } }) });
  }
};
var g2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaExternalStorageInUseError", e;
})(), l2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaExternalStorageInWorkspacePolicyError", e;
})(), I2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaExternalStorageNotAvailableError", e;
})(), c2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaGrantRequiredError", e;
})(), C2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaInvalidStorageARNError", e;
})(), u2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaProviderNotAllowedError", e;
})(), B2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaStorageAttachLimitReachedError", e;
})(), E2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaStorageNotAttachableError", e;
})(), Q2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaStorageProfileStillRequiredError", e;
})(), d2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaStorageVerificationFailedError", e;
})(), h2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaUnsupportedRegionError", e;
})(), f2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaStorageAlreadyRegisteredError", e;
})(), m2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaStorageChangedConcurrentlyError", e;
})(), VK = (() => {
  class e extends ae {
    create(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/external_storage", { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "efs-2026-10-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_storage.create", i, { route: "/v1/organizations/external_storage", createdIDAttribute: "anthropic.organization.external_storage.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.get(pA`/v1/organizations/external_storage/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "efs-2026-10-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_storage.retrieve", n, { route: "/v1/organizations/external_storage/{external_storage_id}", attributes: { "anthropic.organization.external_storage.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/external_storage/${t}`, { body: a, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "efs-2026-10-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_storage.update", n, { route: "/v1/organizations/external_storage/{external_storage_id}", attributes: { "anthropic.organization.external_storage.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/external_storage", Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "efs-2026-10-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_storage.list", i, { route: "/v1/organizations/external_storage", queryParams: ["limit", "page", "user_profile_ids"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.delete(pA`/v1/organizations/external_storage/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "efs-2026-10-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_storage.delete", n, { route: "/v1/organizations/external_storage/{external_storage_id}", attributes: { "anthropic.organization.external_storage.id": t } }) });
    }
    activate(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.post(pA`/v1/organizations/external_storage/${t}/activate`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "efs-2026-10-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.external_storage.activate", n, { route: "/v1/organizations/external_storage/{external_storage_id}/activate", attributes: { "anthropic.organization.external_storage.id": t } }) });
    }
  }
  return e.BetaExternalStorageInUseError = g2, e.BetaExternalStorageInWorkspacePolicyError = l2, e.BetaExternalStorageNotAvailableError = I2, e.BetaGrantRequiredError = c2, e.BetaInvalidStorageARNError = C2, e.BetaProviderNotAllowedError = u2, e.BetaStorageAttachLimitReachedError = B2, e.BetaStorageNotAttachableError = E2, e.BetaStorageProfileStillRequiredError = Q2, e.BetaStorageVerificationFailedError = d2, e.BetaUnsupportedRegionError = h2, e.BetaStorageAlreadyRegisteredError = f2, e.BetaStorageChangedConcurrentlyError = m2, e;
})();
let PK = class extends ae {
  create(A, t) {
    return this._client.post("/v1/organizations/invites", { body: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.invites.create", t, { route: "/v1/organizations/invites", createdIDAttribute: "anthropic.organization.invite.id" }) });
  }
  retrieve(A, t) {
    return this._client.get(pA`/v1/organizations/invites/${A}`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.invites.retrieve", t, { route: "/v1/organizations/invites/{invite_id}", attributes: { "anthropic.organization.invite.id": A } }) });
  }
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/invites", Aa, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.invites.list", t, { route: "/v1/organizations/invites", queryParams: ["after_id", "before_id", "email", "limit", "roles", "statuses"] }) });
  }
  delete(A, t) {
    return this._client.delete(pA`/v1/organizations/invites/${A}`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.invites.delete", t, { route: "/v1/organizations/invites/{invite_id}", attributes: { "anthropic.organization.invite.id": A } }) });
  }
};
class zK extends ae {
  retrieve(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.get(pA`/v1/organizations/plugin_marketplaces/${A}`, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugin_marketplaces.retrieve", i, { route: "/v1/organizations/plugin_marketplaces/{marketplace_id}", queryParams: ["organization_id"], attributes: { "anthropic.organization.plugin_marketplace.id": A } }) });
  }
  update(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/plugin_marketplaces/${A}`, { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugin_marketplaces.update", i, { route: "/v1/organizations/plugin_marketplaces/{marketplace_id}", attributes: { "anthropic.organization.plugin_marketplace.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/organizations/plugin_marketplaces", Se, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-plugins-2026-09-01"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugin_marketplaces.list", t, { route: "/v1/organizations/plugin_marketplaces", queryParams: ["limit", "organization_id", "owner_type", "page", "source"] }) });
  }
  validateArchive(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/plugin_marketplaces/validate_archive", Wl({ body: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-plugins-2026-09-01"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugin_marketplaces.validate_archive", t, { route: "/v1/organizations/plugin_marketplaces/validate_archive" }) }, this._client));
  }
  validateRepository(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/plugin_marketplaces/validate_repository", { body: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-plugins-2026-09-01"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugin_marketplaces.validate_repository", t, { route: "/v1/organizations/plugin_marketplaces/validate_repository" }) });
  }
}
let XK = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/rate_limits", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rate_limits.list", t, { route: "/v1/organizations/rate_limits", queryParams: ["group_type", "limit", "model", "page"] }) });
  }
};
var p2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaCannotSignOutPrimaryOwnerError", e;
})(), w2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaCannotSignOutSelfError", e;
})(), y2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaCannotSignOutManagedMemberError", e;
})(), D2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaCannotSignOutMembershipAdminError", e;
})(), b2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaCannotSignOutOwnerError", e;
})(), S2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaCannotSignOutPrivilegedMemberError", e;
})(), $K = (() => {
  class e extends ae {
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/users/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.users.retrieve", i, { route: "/v1/organizations/users/{user_id}", attributes: { "anthropic.organization.user.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/users/${t}`, { body: i, ...n, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.users.update", n, { route: "/v1/organizations/users/{user_id}", attributes: { "anthropic.organization.user.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/users", Aa, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.users.list", i, { route: "/v1/organizations/users", queryParams: ["after_id", "before_id", "email", "limit", "roles"] }) });
    }
    remove(t, i) {
      return this._client.delete(pA`/v1/organizations/users/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.users.remove", i, { route: "/v1/organizations/users/{user_id}", attributes: { "anthropic.organization.user.id": t } }) });
    }
    signOut(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.post(pA`/v1/organizations/users/${t}/sign_out`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "admin-user-sign-out-2026-10-08"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.users.sign_out", n, { route: "/v1/organizations/users/{user_id}/sign_out", attributes: { "anthropic.organization.user.id": t } }) });
    }
  }
  return e.BetaCannotSignOutPrimaryOwnerError = p2, e.BetaCannotSignOutSelfError = w2, e.BetaCannotSignOutManagedMemberError = y2, e.BetaCannotSignOutMembershipAdminError = D2, e.BetaCannotSignOutOwnerError = b2, e.BetaCannotSignOutPrivilegedMemberError = S2, e;
})();
class A4 extends ae {
  create(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/webhooks", { body: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "webhooks-2026-10-07"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.webhooks.create", t, { route: "/v1/organizations/webhooks", createdIDAttribute: "anthropic.organization.webhook.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.get(pA`/v1/organizations/webhooks/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "webhooks-2026-10-07"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.webhooks.retrieve", i, { route: "/v1/organizations/webhooks/{webhook_endpoint_id}", attributes: { "anthropic.organization.webhook.id": A } }) });
  }
  update(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/webhooks/${A}`, { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "webhooks-2026-10-07"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.webhooks.update", i, { route: "/v1/organizations/webhooks/{webhook_endpoint_id}", attributes: { "anthropic.organization.webhook.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/organizations/webhooks", Aa, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "webhooks-2026-10-07"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.webhooks.list", t, { route: "/v1/organizations/webhooks", queryParams: ["after_id", "before_id", "limit", "order"] }) });
  }
  delete(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.delete(pA`/v1/organizations/webhooks/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "webhooks-2026-10-07"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.webhooks.delete", i, { route: "/v1/organizations/webhooks/{webhook_endpoint_id}", attributes: { "anthropic.organization.webhook.id": A } }) });
  }
  regenerateSigningSecret(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.post(pA`/v1/organizations/webhooks/${A}/regenerate_signing_secret`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "webhooks-2026-10-07"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.webhooks.regenerate_signing_secret", i, { route: "/v1/organizations/webhooks/{webhook_endpoint_id}/regenerate_signing_secret", attributes: { "anthropic.organization.webhook.id": A } }) });
  }
}
class e4 extends ae {
  retrieve(A = {}, t) {
    const { betas: i } = A ?? {};
    return this._client.get("/v1/organizations/claude_code/managed_settings/configuration", { ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.configuration.retrieve", t, { route: "/v1/organizations/claude_code/managed_settings/configuration" }) });
  }
  update(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/claude_code/managed_settings/configuration", { body: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.configuration.update", t, { route: "/v1/organizations/claude_code/managed_settings/configuration" }) });
  }
}
class t4 extends ae {
  retrieve(A = {}, t) {
    const { betas: i } = A ?? {};
    return this._client.get("/v1/organizations/claude_code/managed_settings/rbac_group_default", { ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.rbac_group_default.retrieve", t, { route: "/v1/organizations/claude_code/managed_settings/rbac_group_default" }) });
  }
  update(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/claude_code/managed_settings/rbac_group_default", { body: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.rbac_group_default.update", t, { route: "/v1/organizations/claude_code/managed_settings/rbac_group_default" }) });
  }
}
let i4 = class extends ae {
  retrieve(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.get(pA`/v1/organizations/claude_code/managed_settings/rbac_groups/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.rbac_groups.retrieve", i, { route: "/v1/organizations/claude_code/managed_settings/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.claude_code.managed_setting.rbac_group.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/organizations/claude_code/managed_settings/rbac_groups", Se, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.rbac_groups.list", t, { route: "/v1/organizations/claude_code/managed_settings/rbac_groups", queryParams: ["limit", "page"] }) });
  }
  delete(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.delete(pA`/v1/organizations/claude_code/managed_settings/rbac_groups/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.rbac_groups.delete", i, { route: "/v1/organizations/claude_code/managed_settings/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.claude_code.managed_setting.rbac_group.id": A } }) });
  }
  set(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/claude_code/managed_settings/rbac_groups/${A}`, { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-claude-code-managed-settings-2026-10-06"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_code.managed_settings.rbac_groups.set", i, { route: "/v1/organizations/claude_code/managed_settings/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.claude_code.managed_setting.rbac_group.id": A } }) });
  }
};
var M2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaCMEKFeatureUnsupportedError", e;
})(), L2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaRBACGroupOrderLimitExceededError", e;
})(), N2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaSettingsDocumentLimitExceededError", e;
})(), k2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaSettingsHistoryLimitExceededError", e;
})(), v2 = (() => {
  class e extends _l {
  }
  return e._errorName = "BetaRBACGroupManagedSettingsNotFoundError", e;
})(), n4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.configuration = new e4(this._client), this.rbacGroups = new i4(this._client), this.rbacGroupDefault = new t4(this._client);
    }
  }
  return e.BetaCMEKFeatureUnsupportedError = M2, e.BetaRBACGroupOrderLimitExceededError = L2, e.BetaSettingsDocumentLimitExceededError = N2, e.BetaSettingsHistoryLimitExceededError = k2, e.BetaRBACGroupManagedSettingsNotFoundError = v2, e.Configuration = e4, e.RBACGroups = i4, e.RBACGroupDefault = t4, e;
})(), s4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.managedSettings = new n4(this._client);
    }
  }
  return e.ManagedSettings = n4, e.BetaCMEKFeatureUnsupportedError = M2, e.BetaRBACGroupOrderLimitExceededError = L2, e.BetaSettingsDocumentLimitExceededError = N2, e.BetaSettingsHistoryLimitExceededError = k2, e.BetaRBACGroupManagedSettingsNotFoundError = v2, e;
})();
class a4 extends ae {
  create(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/claude_tag/slack_channels", { body: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "experimental-claude-tag-2026-10-21"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_channels.create", t, { route: "/v1/organizations/claude_tag/slack_channels", createdIDAttribute: "anthropic.organization.claude_tag.slack_channel.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.get(pA`/v1/organizations/claude_tag/slack_channels/${A}`, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_channels.retrieve", i, { route: "/v1/organizations/claude_tag/slack_channels/{id}", queryParams: ["include_inherited"], attributes: { "anthropic.organization.claude_tag.slack_channel.id": A } }) });
  }
  update(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/claude_tag/slack_channels/${A}`, { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_channels.update", i, { route: "/v1/organizations/claude_tag/slack_channels/{id}", attributes: { "anthropic.organization.claude_tag.slack_channel.id": A } }) });
  }
  list(A, t) {
    const { betas: i, ...n } = A;
    return this._client.getAPIList("/v1/organizations/claude_tag/slack_channels", Se, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "experimental-claude-tag-2026-10-21"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_channels.list", t, { route: "/v1/organizations/claude_tag/slack_channels", queryParams: ["include_inherited", "limit", "page", "slack_channel_id", "slack_workspace_id"] }) });
  }
  delete(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.delete(pA`/v1/organizations/claude_tag/slack_channels/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_channels.delete", i, { route: "/v1/organizations/claude_tag/slack_channels/{id}", attributes: { "anthropic.organization.claude_tag.slack_channel.id": A } }) });
  }
}
class o4 extends ae {
  retrieve(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.get(pA`/v1/organizations/claude_tag/slack_workspaces/${A}`, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_workspaces.retrieve", i, { route: "/v1/organizations/claude_tag/slack_workspaces/{id}", queryParams: ["include_inherited"], attributes: { "anthropic.organization.claude_tag.slack_workspace.id": A } }) });
  }
  update(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/claude_tag/slack_workspaces/${A}`, { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_workspaces.update", i, { route: "/v1/organizations/claude_tag/slack_workspaces/{id}", attributes: { "anthropic.organization.claude_tag.slack_workspace.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/organizations/claude_tag/slack_workspaces", Se, { query: n, ...t, headers: QA([{ "anthropic-beta": [...i ?? [], "experimental-claude-tag-2026-10-21"].toString() }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.slack_workspaces.list", t, { route: "/v1/organizations/claude_tag/slack_workspaces", queryParams: ["include_inherited", "limit", "page", "slack_workspace_id"] }) });
  }
}
class r4 extends ae {
  create(A, t, i) {
    const { target: n, betas: s } = t;
    return this._client.post(pA`/v1/organizations/claude_tag/bundles/${A}/targets`, { body: n, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.targets.create", i, { route: "/v1/organizations/claude_tag/bundles/{bundle_id}/targets", attributes: { "anthropic.organization.claude_tag.bundle.id": A } }) });
  }
  retrieve(A, t, i) {
    const { bundle_id: n, betas: s } = t;
    return this._client.get(pA`/v1/organizations/claude_tag/bundles/${n}/targets/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.targets.retrieve", i, { route: "/v1/organizations/claude_tag/bundles/{bundle_id}/targets/{target_id}", attributes: { "anthropic.organization.claude_tag.bundle.id": n, "anthropic.organization.claude_tag.bundle.target.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/claude_tag/bundles/${A}/targets`, Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.targets.list", i, { route: "/v1/organizations/claude_tag/bundles/{bundle_id}/targets", queryParams: ["limit", "page"], attributes: { "anthropic.organization.claude_tag.bundle.id": A } }) });
  }
  delete(A, t, i) {
    const { bundle_id: n, betas: s } = t;
    return this._client.delete(pA`/v1/organizations/claude_tag/bundles/${n}/targets/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.targets.delete", i, { route: "/v1/organizations/claude_tag/bundles/{bundle_id}/targets/{target_id}", attributes: { "anthropic.organization.claude_tag.bundle.id": n, "anthropic.organization.claude_tag.bundle.target.id": A } }) });
  }
}
var g4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.targets = new r4(this._client);
    }
    retrieve(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.get(pA`/v1/organizations/claude_tag/bundles/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "experimental-claude-tag-2026-10-21"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.retrieve", n, { route: "/v1/organizations/claude_tag/bundles/{bundle_id}", attributes: { "anthropic.organization.claude_tag.bundle.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/claude_tag/bundles/${t}`, { body: a, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "experimental-claude-tag-2026-10-21"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.update", n, { route: "/v1/organizations/claude_tag/bundles/{bundle_id}", attributes: { "anthropic.organization.claude_tag.bundle.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/claude_tag/bundles", Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "experimental-claude-tag-2026-10-21"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.claude_tag.bundles.list", i, { route: "/v1/organizations/claude_tag/bundles", queryParams: ["limit", "page"] }) });
    }
  }
  return e.Targets = r4, e;
})(), R2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaBundleAttachmentNotSupportedError", e;
})(), F2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaBundleOnCallError", e;
})(), x2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaSlackChannelSetUpSettingsRefusedError", e;
})(), G2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaAPIKeyScopeMissingError", e;
})(), U2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaClaudeTagWritesNotEnabledError", e;
})(), j2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaComplianceConfigurationRestrictedError", e;
})(), J2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaOrganizationLevelScopedAPIKeyRequiredError", e;
})(), Y2 = (() => {
  class e extends _l {
  }
  return e._errorName = "BetaSlackChannelSetUpEnvironmentNotFoundError", e;
})(), T2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaSlackChannelSetUpSettingsConflictError", e;
})(), l4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.slackChannels = new a4(this._client), this.slackWorkspaces = new o4(this._client), this.bundles = new g4(this._client);
    }
  }
  return e.BetaBundleAttachmentNotSupportedError = R2, e.BetaBundleOnCallError = F2, e.BetaSlackChannelSetUpSettingsRefusedError = x2, e.BetaAPIKeyScopeMissingError = G2, e.BetaClaudeTagWritesNotEnabledError = U2, e.BetaComplianceConfigurationRestrictedError = j2, e.BetaOrganizationLevelScopedAPIKeyRequiredError = J2, e.BetaSlackChannelSetUpEnvironmentNotFoundError = Y2, e.BetaSlackChannelSetUpSettingsConflictError = T2, e.SlackChannels = a4, e.SlackWorkspaces = o4, e.Bundles = g4, e;
})();
let I4 = class extends ae {
  create(A, t) {
    const { betas: i, ...n } = A;
    return this._client.post("/v1/organizations/federation_issuers", { body: n, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.issuers.create", t, { route: "/v1/organizations/federation_issuers", createdIDAttribute: "anthropic.organization.federation_issuer.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.get(pA`/v1/organizations/federation_issuers/${A}`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.issuers.retrieve", i, { route: "/v1/organizations/federation_issuers/{federation_issuer_id}", attributes: { "anthropic.organization.federation_issuer.id": A } }) });
  }
  update(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/federation_issuers/${A}`, { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.issuers.update", i, { route: "/v1/organizations/federation_issuers/{federation_issuer_id}", attributes: { "anthropic.organization.federation_issuer.id": A } }) });
  }
  list(A = {}, t) {
    const { betas: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/organizations/federation_issuers", Se, { query: n, ...t, headers: QA([{ ...i?.toString() != null ? { "anthropic-beta": i?.toString() } : void 0 }, t?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.issuers.list", t, { route: "/v1/organizations/federation_issuers", queryParams: ["include_archived", "limit", "page"] }) });
  }
  archive(A, t = {}, i) {
    const { betas: n } = t ?? {};
    return this._client.post(pA`/v1/organizations/federation_issuers/${A}/archive`, { ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.issuers.archive", i, { route: "/v1/organizations/federation_issuers/{federation_issuer_id}/archive", attributes: { "anthropic.organization.federation_issuer.id": A } }) });
  }
}, c4 = class extends ae {
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/federation_rules/${A}/workspaces`, Se, { query: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.workspaces.list", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/workspaces", queryParams: ["limit", "page"], attributes: { "anthropic.organization.federation_rule.id": A } }) });
  }
  add(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/federation_rules/${A}/workspaces`, { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.workspaces.add", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/workspaces", attributes: { "anthropic.organization.federation_rule.id": A }, createdIDAttribute: "anthropic.organization.federation_rule.workspace.id", createdIDField: "workspace_id" }) });
  }
  remove(A, t, i) {
    const { federation_rule_id: n, betas: s } = t;
    return this._client.delete(pA`/v1/organizations/federation_rules/${n}/workspaces/${A}`, { ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.workspaces.remove", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/workspaces/{workspace_id}", attributes: { "anthropic.organization.federation_rule.id": n, "anthropic.organization.federation_rule.workspace.id": A } }) });
  }
};
var C4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.workspaces = new c4(this._client);
    }
    create(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/federation_rules", { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.create", i, { route: "/v1/organizations/federation_rules", createdIDAttribute: "anthropic.organization.federation_rule.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.get(pA`/v1/organizations/federation_rules/${t}`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.retrieve", n, { route: "/v1/organizations/federation_rules/{federation_rule_id}", attributes: { "anthropic.organization.federation_rule.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/federation_rules/${t}`, { body: a, ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.update", n, { route: "/v1/organizations/federation_rules/{federation_rule_id}", attributes: { "anthropic.organization.federation_rule.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/federation_rules", Se, { query: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.list", i, { route: "/v1/organizations/federation_rules", queryParams: ["include_archived", "issuer_id", "limit", "page"] }) });
    }
    archive(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.post(pA`/v1/organizations/federation_rules/${t}/archive`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.federation.rules.archive", n, { route: "/v1/organizations/federation_rules/{federation_rule_id}/archive", attributes: { "anthropic.organization.federation_rule.id": t } }) });
    }
  }
  return e.Workspaces = c4, e;
})(), u4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.issuers = new I4(this._client), this.rules = new C4(this._client);
    }
  }
  return e.Issuers = I4, e.Rules = C4, e;
})();
class B4 extends ae {
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/plugins/${A}/installation_settings`, Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.installation_settings.list", i, { route: "/v1/organizations/plugins/{plugin_id}/installation_settings", queryParams: ["limit", "organization_id", "page", "target_type"], attributes: { "anthropic.organization.plugin.id": A } }) });
  }
  remove(A, t, i) {
    const { plugin_id: n, betas: s } = t;
    return this._client.delete(pA`/v1/organizations/plugins/${n}/installation_settings/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.installation_settings.remove", i, { route: "/v1/organizations/plugins/{plugin_id}/installation_settings/{target}", attributes: { "anthropic.organization.plugin.id": n, "anthropic.organization.plugin.installation_setting.id": A } }) });
  }
  set(A, t, i) {
    const { plugin_id: n, betas: s, ...a } = t;
    return this._client.post(pA`/v1/organizations/plugins/${n}/installation_settings/${A}`, { body: a, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.installation_settings.set", i, { route: "/v1/organizations/plugins/{plugin_id}/installation_settings/{target}", attributes: { "anthropic.organization.plugin.id": n, "anthropic.organization.plugin.installation_setting.id": A } }) });
  }
}
class E4 extends ae {
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/plugins/${A}/shares`, Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.shares.list", i, { route: "/v1/organizations/plugins/{plugin_id}/shares", queryParams: ["limit", "organization_id", "page", "target_type"], attributes: { "anthropic.organization.plugin.id": A } }) });
  }
}
let Q4 = class extends ae {
  create(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/plugins/${A}/versions`, Wl({ body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.versions.create", i, { route: "/v1/organizations/plugins/{plugin_id}/versions", attributes: { "anthropic.organization.plugin.id": A }, createdIDAttribute: "anthropic.organization.plugin.version.id" }) }, this._client));
  }
  retrieve(A, t, i) {
    const { plugin_id: n, betas: s, ...a } = t;
    return this._client.get(pA`/v1/organizations/plugins/${n}/versions/${A}`, { query: a, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.versions.retrieve", i, { route: "/v1/organizations/plugins/{plugin_id}/versions/{version}", queryParams: ["organization_id"], attributes: { "anthropic.organization.plugin.id": n, "anthropic.organization.plugin.version.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/plugins/${A}/versions`, Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.versions.list", i, { route: "/v1/organizations/plugins/{plugin_id}/versions", queryParams: ["limit", "organization_id", "page"], attributes: { "anthropic.organization.plugin.id": A } }) });
  }
  download(A, t, i) {
    const { plugin_id: n, betas: s, ...a } = t;
    return this._client.get(pA`/v1/organizations/plugins/${n}/versions/${A}/content`, { query: a, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString(), Accept: "application/binary" }, i?.headers]), __qualifiers: { beta: "true" }, __binaryResponse: true, __span: X(this._client, "anthropic.organization.plugins.versions.download", i, { route: "/v1/organizations/plugins/{plugin_id}/versions/{version}/content", queryParams: ["organization_id"], attributes: { "anthropic.organization.plugin.id": n, "anthropic.organization.plugin.version.id": A } }) });
  }
};
var O2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaScanFailedError", e;
})(), H2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaPluginNameTakenError", e;
})(), _2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaScanPendingError", e;
})(), W2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaSkillNameTakenError", e;
})(), K2 = (() => {
  class e extends Qc {
  }
  return e._errorName = "BetaRegistrationPendingError", e;
})(), d4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.versions = new Q4(this._client), this.installationSettings = new B4(this._client), this.shares = new E4(this._client);
    }
    create(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/plugins", Wl({ body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.create", i, { route: "/v1/organizations/plugins", createdIDAttribute: "anthropic.organization.plugin.id" }) }, this._client));
    }
    retrieve(t, i = {}, n) {
      const { betas: s, ...a } = i ?? {};
      return this._client.get(pA`/v1/organizations/plugins/${t}`, { query: a, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.retrieve", n, { route: "/v1/organizations/plugins/{plugin_id}", queryParams: ["organization_id"], attributes: { "anthropic.organization.plugin.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/plugins/${t}`, { body: a, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.update", n, { route: "/v1/organizations/plugins/{plugin_id}", attributes: { "anthropic.organization.plugin.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/plugins", Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "ce-plugins-2026-09-01"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.list", i, { route: "/v1/organizations/plugins", queryParams: ["created_at[gt]", "created_at[gte]", "created_at[lt]", "created_at[lte]", "limit", "marketplace_id", "organization_id", "owner_type", "owner_user_id", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.delete(pA`/v1/organizations/plugins/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "ce-plugins-2026-09-01"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.plugins.delete", n, { route: "/v1/organizations/plugins/{plugin_id}", attributes: { "anthropic.organization.plugin.id": t } }) });
    }
  }
  return e.BetaScanFailedError = O2, e.BetaPluginNameTakenError = H2, e.BetaScanPendingError = _2, e.BetaSkillNameTakenError = W2, e.BetaRegistrationPendingError = K2, e.Versions = Q4, e.InstallationSettings = B4, e.Shares = E4, e;
})();
let h4 = class extends ae {
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/rbac_groups/${A}/members`, Se, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.members.list", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}/members", queryParams: ["limit", "page"], attributes: { "anthropic.organization.rbac_group.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/rbac_groups/${A}/members`, { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.members.add", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}/members", attributes: { "anthropic.organization.rbac_group.id": A }, createdIDAttribute: "anthropic.organization.rbac_group.member.id", createdIDField: "user_id" }) });
  }
  remove(A, t, i) {
    const { rbac_group_id: n } = t;
    return this._client.delete(pA`/v1/organizations/rbac_groups/${n}/members/${A}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.members.remove", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}/members/{user_id}", attributes: { "anthropic.organization.rbac_group.id": n, "anthropic.organization.rbac_group.member.id": A } }) });
  }
};
var Z2 = (() => {
  class e extends _l {
  }
  return e._errorName = "BetaRBACGroupNotFoundError", e;
})(), f4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.members = new h4(this._client);
    }
    create(t, i) {
      return this._client.post("/v1/organizations/rbac_groups", { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.create", i, { route: "/v1/organizations/rbac_groups", createdIDAttribute: "anthropic.organization.rbac_group.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/rbac_groups/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.retrieve", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.rbac_group.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/rbac_groups/${t}`, { body: i, ...n, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.update", n, { route: "/v1/organizations/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.rbac_group.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/rbac_groups", Se, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.list", i, { route: "/v1/organizations/rbac_groups", queryParams: ["limit", "page"] }) });
    }
    delete(t, i) {
      return this._client.delete(pA`/v1/organizations/rbac_groups/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_groups.delete", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.rbac_group.id": t } }) });
    }
  }
  return e.BetaRBACGroupNotFoundError = Z2, e.Members = h4, e;
})();
let m4 = class extends ae {
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/rbac_roles/${A}/permissions`, Se, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_roles.permissions.list", i, { route: "/v1/organizations/rbac_roles/{rbac_role_id}/permissions", queryParams: ["limit", "page"], attributes: { "anthropic.organization.rbac_role.id": A } }) });
  }
};
var p4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.permissions = new m4(this._client);
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/rbac_roles/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_roles.retrieve", i, { route: "/v1/organizations/rbac_roles/{rbac_role_id}", attributes: { "anthropic.organization.rbac_role.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/rbac_roles", Se, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.rbac_roles.list", i, { route: "/v1/organizations/rbac_roles", queryParams: ["limit", "page"] }) });
    }
  }
  return e.Permissions = m4, e;
})();
let w4 = class extends ae {
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/service_accounts/${A}/workspaces`, Se, { query: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.workspaces.list", i, { route: "/v1/organizations/service_accounts/{service_account_id}/workspaces", queryParams: ["limit", "page"], attributes: { "anthropic.organization.service_account.id": A } }) });
  }
  add(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/service_accounts/${A}/workspaces`, { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.workspaces.add", i, { route: "/v1/organizations/service_accounts/{service_account_id}/workspaces", attributes: { "anthropic.organization.service_account.id": A }, createdIDAttribute: "anthropic.organization.service_account.workspace.id", createdIDField: "workspace_id" }) });
  }
  remove(A, t, i) {
    const { service_account_id: n, betas: s } = t;
    return this._client.delete(pA`/v1/organizations/service_accounts/${n}/workspaces/${A}`, { ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.workspaces.remove", i, { route: "/v1/organizations/service_accounts/{service_account_id}/workspaces/{workspace_id}", attributes: { "anthropic.organization.service_account.id": n, "anthropic.organization.service_account.workspace.id": A } }) });
  }
};
var y4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.workspaces = new w4(this._client);
    }
    create(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/service_accounts", { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.create", i, { route: "/v1/organizations/service_accounts", createdIDAttribute: "anthropic.organization.service_account.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.get(pA`/v1/organizations/service_accounts/${t}`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.retrieve", n, { route: "/v1/organizations/service_accounts/{service_account_id}", attributes: { "anthropic.organization.service_account.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/service_accounts/${t}`, { body: a, ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.update", n, { route: "/v1/organizations/service_accounts/{service_account_id}", attributes: { "anthropic.organization.service_account.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/service_accounts", Se, { query: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.list", i, { route: "/v1/organizations/service_accounts", queryParams: ["include_archived", "limit", "page"] }) });
    }
    archive(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.post(pA`/v1/organizations/service_accounts/${t}/archive`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.service_accounts.archive", n, { route: "/v1/organizations/service_accounts/{service_account_id}/archive", attributes: { "anthropic.organization.service_account.id": t } }) });
    }
  }
  return e.Workspaces = w4, e;
})();
let D4 = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/spend_limits/effective", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.effective.list", t, { route: "/v1/organizations/spend_limits/effective", queryParams: ["limit", "page", "period", "user_ids"] }) });
  }
}, b4 = class extends ae {
  retrieve(A, t) {
    return this._client.get(pA`/v1/organizations/spend_limit_increase_requests/${A}`, { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.retrieve", t, { route: "/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}", attributes: { "anthropic.organization.spend_limit_increase_request.id": A } }) });
  }
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/spend_limit_increase_requests", Se, { query: A, ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.list", t, { route: "/v1/organizations/spend_limit_increase_requests", queryParams: ["actor_ids", "limit", "page", "status"] }) });
  }
  approve(A, t, i) {
    return this._client.post(pA`/v1/organizations/spend_limit_increase_requests/${A}/approve`, { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.approve", i, { route: "/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}/approve", attributes: { "anthropic.organization.spend_limit_increase_request.id": A } }) });
  }
  deny(A, t, i) {
    return this._client.post(pA`/v1/organizations/spend_limit_increase_requests/${A}/deny`, { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.deny", i, { route: "/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}/deny", attributes: { "anthropic.organization.spend_limit_increase_request.id": A } }) });
  }
};
var q2 = (() => {
  class e extends Rs {
  }
  return e._errorName = "BetaSpendLimitsAdminAPIWritesNotEnabledError", e;
})(), S4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.effective = new D4(this._client), this.increaseRequests = new b4(this._client);
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/spend_limits/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.retrieve", i, { route: "/v1/organizations/spend_limits/{spend_limit_id}", attributes: { "anthropic.organization.spend_limit.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/spend_limits", Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "spend-limit-reads-2026-09-26"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.list", i, { route: "/v1/organizations/spend_limits", queryParams: ["limit", "page", "scope_type", "workspace_id"] }) });
    }
    delete(t, i) {
      return this._client.delete(pA`/v1/organizations/spend_limits/${t}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.delete", i, { route: "/v1/organizations/spend_limits/{spend_limit_id}", attributes: { "anthropic.organization.spend_limit.id": t } }) });
    }
    set(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/spend_limits", { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.spend_limits.set", i, { route: "/v1/organizations/spend_limits", createdIDAttribute: "anthropic.organization.spend_limit.id" }) });
    }
  }
  return e.BetaSpendLimitsAdminAPIWritesNotEnabledError = q2, e.Effective = D4, e.IncreaseRequests = b4, e;
})();
let M4 = class extends ae {
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/telemetry_destinations/${A}/workspaces`, Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "telemetry-destinations-2026-08-11"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.workspaces.list", i, { route: "/v1/organizations/telemetry_destinations/{destination_id}/workspaces", queryParams: ["limit", "page"], attributes: { "anthropic.organization.telemetry_destination.id": A } }) });
  }
  add(A, t, i) {
    const { destination_id: n, betas: s } = t;
    return this._client.post(pA`/v1/organizations/telemetry_destinations/${n}/workspaces/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "telemetry-destinations-2026-08-11"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.workspaces.add", i, { route: "/v1/organizations/telemetry_destinations/{destination_id}/workspaces/{workspace_id}", attributes: { "anthropic.organization.telemetry_destination.id": n, "anthropic.organization.telemetry_destination.workspace.id": A } }) });
  }
  remove(A, t, i) {
    const { destination_id: n, betas: s } = t;
    return this._client.delete(pA`/v1/organizations/telemetry_destinations/${n}/workspaces/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "telemetry-destinations-2026-08-11"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.workspaces.remove", i, { route: "/v1/organizations/telemetry_destinations/{destination_id}/workspaces/{workspace_id}", attributes: { "anthropic.organization.telemetry_destination.id": n, "anthropic.organization.telemetry_destination.workspace.id": A } }) });
  }
};
var L4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.workspaces = new M4(this._client);
    }
    create(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/telemetry_destinations", { body: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "telemetry-destinations-2026-08-11"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.create", i, { route: "/v1/organizations/telemetry_destinations", createdIDAttribute: "anthropic.organization.telemetry_destination.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.get(pA`/v1/organizations/telemetry_destinations/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "telemetry-destinations-2026-08-11"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.retrieve", n, { route: "/v1/organizations/telemetry_destinations/{destination_id}", attributes: { "anthropic.organization.telemetry_destination.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/telemetry_destinations/${t}`, { body: a, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "telemetry-destinations-2026-08-11"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.update", n, { route: "/v1/organizations/telemetry_destinations/{destination_id}", attributes: { "anthropic.organization.telemetry_destination.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/telemetry_destinations", Se, { query: s, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "telemetry-destinations-2026-08-11"].toString() }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.list", i, { route: "/v1/organizations/telemetry_destinations", queryParams: ["limit", "page", "workspace_ids"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.delete(pA`/v1/organizations/telemetry_destinations/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "telemetry-destinations-2026-08-11"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.delete", n, { route: "/v1/organizations/telemetry_destinations/{destination_id}", attributes: { "anthropic.organization.telemetry_destination.id": t } }) });
    }
    test(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.post(pA`/v1/organizations/telemetry_destinations/${t}/test`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "telemetry-destinations-2026-08-11"].toString() }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.telemetry_destinations.test", n, { route: "/v1/organizations/telemetry_destinations/{destination_id}/test", attributes: { "anthropic.organization.telemetry_destination.id": t } }) });
    }
  }
  return e.Workspaces = M4, e;
})();
let N4 = class extends ae {
  retrieve(A, t, i) {
    const { workspace_id: n } = t;
    return this._client.get(pA`/v1/organizations/workspaces/${n}/members/${A}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.members.retrieve", i, { route: "/v1/organizations/workspaces/{workspace_id}/members/{user_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.member.id": A } }) });
  }
  update(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${n}/members/${A}`, { body: s, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.members.update", i, { route: "/v1/organizations/workspaces/{workspace_id}/members/{user_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.member.id": A } }) });
  }
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/workspaces/${A}/members`, Aa, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.members.list", i, { route: "/v1/organizations/workspaces/{workspace_id}/members", queryParams: ["after_id", "before_id", "limit"], attributes: { "anthropic.organization.workspace.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/workspaces/${A}/members`, { body: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.members.add", i, { route: "/v1/organizations/workspaces/{workspace_id}/members", attributes: { "anthropic.organization.workspace.id": A }, createdIDAttribute: "anthropic.organization.workspace.member.id", createdIDField: "user_id" }) });
  }
  remove(A, t, i) {
    const { workspace_id: n } = t;
    return this._client.delete(pA`/v1/organizations/workspaces/${n}/members/${A}`, { ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.members.remove", i, { route: "/v1/organizations/workspaces/{workspace_id}/members/{user_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.member.id": A } }) });
  }
}, k4 = class extends ae {
  update(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${n}/rate_limits/${A}`, { body: s, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.rate_limits.update", i, { route: "/v1/organizations/workspaces/{workspace_id}/rate_limits/{rate_limit_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.rate_limit.id": A } }) });
  }
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/workspaces/${A}/rate_limits`, Se, { query: t, ...i, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.rate_limits.list", i, { route: "/v1/organizations/workspaces/{workspace_id}/rate_limits", queryParams: ["group_type", "include_inherited", "limit", "page"], attributes: { "anthropic.organization.workspace.id": A } }) });
  }
}, v4 = class extends ae {
  retrieve(A, t, i) {
    const { workspace_id: n, betas: s } = t;
    return this._client.get(pA`/v1/organizations/workspaces/${n}/service_accounts/${A}`, { ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.retrieve", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts/{service_account_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.service_account.id": A } }) });
  }
  update(A, t, i) {
    const { workspace_id: n, betas: s, ...a } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${n}/service_accounts/${A}`, { body: a, ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.update", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts/{service_account_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.service_account.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/organizations/workspaces/${A}/service_accounts`, Se, { query: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.list", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts", queryParams: ["limit", "page"], attributes: { "anthropic.organization.workspace.id": A } }) });
  }
  add(A, t, i) {
    const { betas: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${A}/service_accounts`, { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.add", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts", attributes: { "anthropic.organization.workspace.id": A }, createdIDAttribute: "anthropic.organization.workspace.service_account.id", createdIDField: "service_account_id" }) });
  }
  remove(A, t, i) {
    const { workspace_id: n, betas: s } = t;
    return this._client.delete(pA`/v1/organizations/workspaces/${n}/service_accounts/${A}`, { ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.remove", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts/{service_account_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.service_account.id": A } }) });
  }
};
var V2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaHumanReviewOnWithExternalStorageError", e;
})(), P2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaTranscriptsStorageRequiredError", e;
})(), z2 = (() => {
  class e extends Io {
  }
  return e._errorName = "BetaWorkspaceChangedConcurrentlyError", e;
})(), R4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.rateLimits = new k4(this._client), this.members = new N4(this._client), this.serviceAccounts = new v4(this._client);
    }
    create(t, i) {
      const { betas: n, ...s } = t;
      return this._client.post("/v1/organizations/workspaces", { body: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.create", i, { route: "/v1/organizations/workspaces", createdIDAttribute: "anthropic.organization.workspace.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.get(pA`/v1/organizations/workspaces/${t}`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.retrieve", n, { route: "/v1/organizations/workspaces/{workspace_id}", attributes: { "anthropic.organization.workspace.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, ...a } = i;
      return this._client.post(pA`/v1/organizations/workspaces/${t}`, { body: a, ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.update", n, { route: "/v1/organizations/workspaces/{workspace_id}", attributes: { "anthropic.organization.workspace.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/organizations/workspaces", Aa, { query: s, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.list", i, { route: "/v1/organizations/workspaces", queryParams: ["after_id", "before_id", "ids", "include_archived", "include_default", "limit"] }) });
    }
    archive(t, i = {}, n) {
      const { betas: s } = i ?? {};
      return this._client.post(pA`/v1/organizations/workspaces/${t}/archive`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.workspaces.archive", n, { route: "/v1/organizations/workspaces/{workspace_id}/archive", attributes: { "anthropic.organization.workspace.id": t } }) });
    }
  }
  return e.BetaHumanReviewOnWithExternalStorageError = V2, e.BetaTranscriptsStorageRequiredError = P2, e.BetaWorkspaceChangedConcurrentlyError = z2, e.RateLimits = k4, e.Members = N4, e.ServiceAccounts = v4, e;
})(), X2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaApprovalRequiredError", e;
})(), $2 = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaHumanReviewNotAvailableError", e;
})(), Aj = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaOrganizationNotEligibleError", e;
})(), ej = (() => {
  class e extends Qc {
  }
  return e._errorName = "BetaAuthorizationCheckUnavailableError", e;
})(), F4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.apiKeys = new NK(this._client), this.externalKeys = new qK(this._client), this.federation = new u4(this._client), this.invites = new PK(this._client), this.serviceAccounts = new y4(this._client), this.externalStorage = new VK(this._client), this.users = new $K(this._client), this.workspaces = new R4(this._client), this.rateLimits = new XK(this._client), this.complianceSettings = new ZK(this._client), this.analytics = new KK(this._client), this.spendLimits = new S4(this._client), this.rbacGroups = new f4(this._client), this.rbacRoles = new p4(this._client), this.plugins = new d4(this._client), this.pluginMarketplaces = new zK(this._client), this.telemetryDestinations = new L4(this._client), this.webhooks = new A4(this._client), this.claudeCode = new s4(this._client), this.claudeTag = new l4(this._client);
    }
    retrieve(t) {
      return this._client.get("/v1/organizations/me", { ...t, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.organization.retrieve", t, { route: "/v1/organizations/me" }) });
    }
  }
  return e.BetaApprovalRequiredError = X2, e.BetaHumanReviewNotAvailableError = $2, e.BetaOrganizationNotEligibleError = Aj, e.BetaAuthorizationCheckUnavailableError = ej, e.APIKeys = NK, e.ExternalKeys = qK, e.Federation = u4, e.Invites = PK, e.ServiceAccounts = y4, e.ExternalStorage = VK, e.BetaExternalStorageInUseError = g2, e.BetaExternalStorageInWorkspacePolicyError = l2, e.BetaExternalStorageNotAvailableError = I2, e.BetaGrantRequiredError = c2, e.BetaInvalidStorageARNError = C2, e.BetaProviderNotAllowedError = u2, e.BetaStorageAttachLimitReachedError = B2, e.BetaStorageNotAttachableError = E2, e.BetaStorageProfileStillRequiredError = Q2, e.BetaStorageVerificationFailedError = d2, e.BetaUnsupportedRegionError = h2, e.BetaStorageAlreadyRegisteredError = f2, e.BetaStorageChangedConcurrentlyError = m2, e.Users = $K, e.BetaCannotSignOutPrimaryOwnerError = p2, e.BetaCannotSignOutSelfError = w2, e.BetaCannotSignOutManagedMemberError = y2, e.BetaCannotSignOutMembershipAdminError = D2, e.BetaCannotSignOutOwnerError = b2, e.BetaCannotSignOutPrivilegedMemberError = S2, e.Workspaces = R4, e.BetaHumanReviewOnWithExternalStorageError = V2, e.BetaTranscriptsStorageRequiredError = P2, e.BetaWorkspaceChangedConcurrentlyError = z2, e.RateLimits = XK, e.ComplianceSettings = ZK, e.Analytics = KK, e.SpendLimits = S4, e.BetaSpendLimitsAdminAPIWritesNotEnabledError = q2, e.RBACGroups = f4, e.BetaRBACGroupNotFoundError = Z2, e.RBACRoles = p4, e.Plugins = d4, e.BetaScanFailedError = O2, e.BetaPluginNameTakenError = H2, e.BetaScanPendingError = _2, e.BetaSkillNameTakenError = W2, e.BetaRegistrationPendingError = K2, e.PluginMarketplaces = zK, e.TelemetryDestinations = L4, e.Webhooks = A4, e.ClaudeCode = s4, e.ClaudeTag = l4, e.BetaBundleAttachmentNotSupportedError = R2, e.BetaBundleOnCallError = F2, e.BetaSlackChannelSetUpSettingsRefusedError = x2, e.BetaAPIKeyScopeMissingError = G2, e.BetaClaudeTagWritesNotEnabledError = U2, e.BetaComplianceConfigurationRestrictedError = j2, e.BetaOrganizationLevelScopedAPIKeyRequiredError = J2, e.BetaSlackChannelSetUpEnvironmentNotFoundError = Y2, e.BetaSlackChannelSetUpSettingsConflictError = T2, e;
})(), x4 = (() => {
  class e extends ae {
    list(t, i = {}, n) {
      const { betas: s, workspace_id: a, ...r } = i ?? {};
      return this._client.getAPIList(pA`/v1/sessions/${t}/events`, Se, { query: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.events.list", n, { route: "/v1/sessions/{session_id}/events", queryParams: ["created_at[gt]", "created_at[gte]", "created_at[lt]", "created_at[lte]", "limit", "order", "page", "types"], attributes: { "anthropic.session.id": t } }) });
    }
    send(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/sessions/${t}/events`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.events.send", n, { route: "/v1/sessions/{session_id}/events", attributes: { "anthropic.session.id": t } }) });
    }
    stream(t, i = {}, n) {
      const { betas: s, workspace_id: a, ...r } = i ?? {};
      return this._client.get(pA`/v1/sessions/${t}/events/stream`, { query: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), stream: true, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.events.stream", n, { route: "/v1/sessions/{session_id}/events/stream", queryParams: ["event_deltas"], attributes: { "anthropic.session.id": t } }) });
    }
    toolRunner(t, i) {
      return new bF(t, { ...i, client: this._client });
    }
  }
  return e.SessionToolRunner = bF, e;
})();
class G4 extends ae {
  retrieve(A, t, i) {
    const { session_id: n, betas: s, workspace_id: a } = t;
    return this._client.get(pA`/v1/sessions/${n}/resources/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.resources.retrieve", i, { route: "/v1/sessions/{session_id}/resources/{resource_id}", attributes: { "anthropic.session.id": n, "anthropic.session.resource.id": A } }) });
  }
  update(A, t, i) {
    const { session_id: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.post(pA`/v1/sessions/${n}/resources/${A}`, { body: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.resources.update", i, { route: "/v1/sessions/{session_id}/resources/{resource_id}", attributes: { "anthropic.session.id": n, "anthropic.session.resource.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/sessions/${A}/resources`, Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.resources.list", i, { route: "/v1/sessions/{session_id}/resources", queryParams: ["limit", "page"], attributes: { "anthropic.session.id": A } }) });
  }
  delete(A, t, i) {
    const { session_id: n, betas: s, workspace_id: a } = t;
    return this._client.delete(pA`/v1/sessions/${n}/resources/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.resources.delete", i, { route: "/v1/sessions/{session_id}/resources/{resource_id}", attributes: { "anthropic.session.id": n, "anthropic.session.resource.id": A } }) });
  }
  add(A, t, i) {
    const { betas: n, workspace_id: s, ...a } = t;
    return this._client.post(pA`/v1/sessions/${A}/resources`, { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.resources.add", i, { route: "/v1/sessions/{session_id}/resources", attributes: { "anthropic.session.id": A }, createdIDAttribute: "anthropic.session.resource.id" }) });
  }
}
class U4 extends ae {
  list(A, t, i) {
    const { session_id: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.getAPIList(pA`/v1/sessions/${n}/threads/${A}/events`, Se, { query: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.threads.events.list", i, { route: "/v1/sessions/{session_id}/threads/{thread_id}/events", queryParams: ["limit", "page"], attributes: { "anthropic.session.id": n, "anthropic.session.thread.id": A } }) });
  }
  stream(A, t, i) {
    const { session_id: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.get(pA`/v1/sessions/${n}/threads/${A}/stream`, { query: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), stream: true, __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.threads.events.stream", i, { route: "/v1/sessions/{session_id}/threads/{thread_id}/stream", queryParams: ["event_deltas"], attributes: { "anthropic.session.id": n, "anthropic.session.thread.id": A } }) });
  }
}
var j4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.events = new U4(this._client);
    }
    retrieve(t, i, n) {
      const { session_id: s, betas: a, workspace_id: r } = i;
      return this._client.get(pA`/v1/sessions/${s}/threads/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...a ?? [], "managed-agents-2026-04-01"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.threads.retrieve", n, { route: "/v1/sessions/{session_id}/threads/{thread_id}", attributes: { "anthropic.session.id": s, "anthropic.session.thread.id": t } }) });
    }
    list(t, i = {}, n) {
      const { betas: s, workspace_id: a, ...r } = i ?? {};
      return this._client.getAPIList(pA`/v1/sessions/${t}/threads`, Se, { query: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.threads.list", n, { route: "/v1/sessions/{session_id}/threads", queryParams: ["limit", "page", "statuses"], attributes: { "anthropic.session.id": t } }) });
    }
    archive(t, i, n) {
      const { session_id: s, betas: a, workspace_id: r } = i;
      return this._client.post(pA`/v1/sessions/${s}/threads/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...a ?? [], "managed-agents-2026-04-01"].toString(), ...r != null ? { "anthropic-workspace-id": r } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.threads.archive", n, { route: "/v1/sessions/{session_id}/threads/{thread_id}/archive", attributes: { "anthropic.session.id": s, "anthropic.session.thread.id": t } }) });
    }
  }
  return e.Events = U4, e;
})(), J4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.events = new x4(this._client), this.resources = new G4(this._client), this.threads = new j4(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t, r = { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" } };
      return this._client.post("/v1/sessions", { ...r, __span: X(this._client, "anthropic.sessions.create", i, { route: "/v1/sessions", attributes: XBA(a), createdIDAttribute: "anthropic.session.id", request: r }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/sessions/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.retrieve", n, { route: "/v1/sessions/{session_id}", attributes: { "anthropic.session.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/sessions/${t}`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.update", n, { route: "/v1/sessions/{session_id}", attributes: { "anthropic.session.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/sessions", rEA, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.list", i, { route: "/v1/sessions", queryParams: ["agent_id", "agent_version", "created_at[gt]", "created_at[gte]", "created_at[lt]", "created_at[lte]", "deployment_id", "include_archived", "limit", "memory_store_id", "order", "page", "statuses"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.delete(pA`/v1/sessions/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.delete", n, { route: "/v1/sessions/{session_id}", attributes: { "anthropic.session.id": t } }) });
    }
    archive(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/sessions/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.sessions.archive", n, { route: "/v1/sessions/{session_id}/archive", attributes: { "anthropic.session.id": t } }) });
    }
  }
  return e.Events = x4, e.Resources = G4, e.Threads = j4, e;
})();
let Y4 = class extends ae {
  create(A, t, i) {
    const { betas: n, workspace_id: s, ...a } = t;
    return this._client.post(pA`/v1/skills/${A}/versions`, Wl({ body: a, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.versions.create", i, { route: "/v1/skills/{skill_id}/versions", attributes: { "anthropic.skill.id": A }, createdIDAttribute: "anthropic.skill.version.id" }) }, this._client, false));
  }
  retrieve(A, t, i) {
    const { skill_id: n, betas: s, workspace_id: a } = t;
    return this._client.get(pA`/v1/skills/${n}/versions/${A}`, { ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0, ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.versions.retrieve", i, { route: "/v1/skills/{skill_id}/versions/{version}", attributes: { "anthropic.skill.id": n, "anthropic.skill.version.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/skills/${A}/versions`, Se, { query: a, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.versions.list", i, { route: "/v1/skills/{skill_id}/versions", queryParams: ["limit", "page"], attributes: { "anthropic.skill.id": A } }) });
  }
  delete(A, t, i) {
    const { skill_id: n, betas: s, workspace_id: a } = t;
    return this._client.delete(pA`/v1/skills/${n}/versions/${A}`, { ...i, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0, ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.versions.delete", i, { route: "/v1/skills/{skill_id}/versions/{version}", attributes: { "anthropic.skill.id": n, "anthropic.skill.version.id": A } }) });
  }
  download(A, t, i) {
    const { skill_id: n, betas: s, workspace_id: a } = t;
    return this._client.get(pA`/v1/skills/${n}/versions/${A}/content`, { ...i, headers: QA([{ Accept: "application/binary", ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0, ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __binaryResponse: true, __span: X(this._client, "anthropic.skills.versions.download", i, { route: "/v1/skills/{skill_id}/versions/{version}/content", attributes: { "anthropic.skill.id": n, "anthropic.skill.version.id": A } }) });
  }
};
var T4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.versions = new Y4(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/skills", Wl({ body: a, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.create", i, { route: "/v1/skills", createdIDAttribute: "anthropic.skill.id" }) }, this._client, false));
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/skills/${t}`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0, ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.retrieve", n, { route: "/v1/skills/{skill_id}", attributes: { "anthropic.skill.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/skills", Se, { query: a, ...i, headers: QA([{ ...n?.toString() != null ? { "anthropic-beta": n?.toString() } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.list", i, { route: "/v1/skills", queryParams: ["limit", "page", "source"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.delete(pA`/v1/skills/${t}`, { ...n, headers: QA([{ ...s?.toString() != null ? { "anthropic-beta": s?.toString() } : void 0, ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.skills.delete", n, { route: "/v1/skills/{skill_id}", attributes: { "anthropic.skill.id": t } }) });
    }
  }
  return e.Versions = Y4, e;
})();
class O4 extends ae {
  create(A, t, i) {
    const { betas: n, workspace_id: s, ...a } = t;
    return this._client.post(pA`/v1/tunnels/${A}/certificates`, { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "mcp-tunnels-2026-06-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.certificates.create", i, { route: "/v1/tunnels/{tunnel_id}/certificates", attributes: { "anthropic.tunnel.id": A }, createdIDAttribute: "anthropic.tunnel.certificate.id" }) });
  }
  retrieve(A, t, i) {
    const { tunnel_id: n, betas: s, workspace_id: a } = t;
    return this._client.get(pA`/v1/tunnels/${n}/certificates/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "mcp-tunnels-2026-06-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.certificates.retrieve", i, { route: "/v1/tunnels/{tunnel_id}/certificates/{certificate_id}", attributes: { "anthropic.tunnel.id": n, "anthropic.tunnel.certificate.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/tunnels/${A}/certificates`, Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "mcp-tunnels-2026-06-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.certificates.list", i, { route: "/v1/tunnels/{tunnel_id}/certificates", queryParams: ["include_archived", "limit", "page"], attributes: { "anthropic.tunnel.id": A } }) });
  }
  archive(A, t, i) {
    const { tunnel_id: n, betas: s, workspace_id: a } = t;
    return this._client.post(pA`/v1/tunnels/${n}/certificates/${A}/archive`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "mcp-tunnels-2026-06-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.certificates.archive", i, { route: "/v1/tunnels/{tunnel_id}/certificates/{certificate_id}/archive", attributes: { "anthropic.tunnel.id": n, "anthropic.tunnel.certificate.id": A } }) });
  }
}
var H4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.certificates = new O4(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/tunnels", { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "mcp-tunnels-2026-06-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.create", i, { route: "/v1/tunnels", createdIDAttribute: "anthropic.tunnel.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/tunnels/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "mcp-tunnels-2026-06-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.retrieve", n, { route: "/v1/tunnels/{tunnel_id}", attributes: { "anthropic.tunnel.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/tunnels", Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "mcp-tunnels-2026-06-22"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.list", i, { route: "/v1/tunnels", queryParams: ["include_archived", "limit", "page"] }) });
    }
    archive(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/tunnels/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "mcp-tunnels-2026-06-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.archive", n, { route: "/v1/tunnels/{tunnel_id}/archive", attributes: { "anthropic.tunnel.id": t } }) });
    }
    revealToken(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/tunnels/${t}/reveal_token`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "mcp-tunnels-2026-06-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.reveal_token", n, { route: "/v1/tunnels/{tunnel_id}/reveal_token", attributes: { "anthropic.tunnel.id": t } }) });
    }
    rotateToken(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/tunnels/${t}/rotate_token`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "mcp-tunnels-2026-06-22"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.tunnels.rotate_token", n, { route: "/v1/tunnels/{tunnel_id}/rotate_token", attributes: { "anthropic.tunnel.id": t } }) });
    }
  }
  return e.Certificates = O4, e;
})();
let _4 = class extends ae {
  create(A, t, i) {
    const { betas: n, workspace_id: s, ...a } = t;
    return this._client.post(pA`/v1/user_profiles/${A}/action_urls`, { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "user-profiles-2026-08-18"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.action_urls.create", i, { route: "/v1/user_profiles/{user_profile_id}/action_urls", attributes: { "anthropic.user_profile.id": A } }) });
  }
};
var W4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.actionURLs = new _4(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/user_profiles", { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "user-profiles-2026-08-18"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.create", i, { route: "/v1/user_profiles", createdIDAttribute: "anthropic.user_profile.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/user_profiles/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "user-profiles-2026-08-18"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.retrieve", n, { route: "/v1/user_profiles/{user_profile_id}", attributes: { "anthropic.user_profile.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/user_profiles/${t}`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "user-profiles-2026-08-18"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.update", n, { route: "/v1/user_profiles/{user_profile_id}", attributes: { "anthropic.user_profile.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/user_profiles", Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "user-profiles-2026-08-18"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.list", i, { route: "/v1/user_profiles", queryParams: ["limit", "order", "order_by", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.delete(pA`/v1/user_profiles/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "user-profiles-2026-08-18"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.delete", n, { route: "/v1/user_profiles/{user_profile_id}", attributes: { "anthropic.user_profile.id": t } }) });
    }
    createEnrollmentURL(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/user_profiles/${t}/enrollment_url`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "user-profiles-2026-08-18"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.user_profiles.create_enrollment_url", n, { route: "/v1/user_profiles/{user_profile_id}/enrollment_url", attributes: { "anthropic.user_profile.id": t } }) });
    }
  }
  return e.ActionURLs = _4, e;
})();
class K4 extends ae {
  create(A, t, i) {
    const { betas: n, workspace_id: s, ...a } = t;
    return this._client.post(pA`/v1/vaults/${A}/credentials`, { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.create", i, { route: "/v1/vaults/{vault_id}/credentials", attributes: { "anthropic.vault.id": A }, createdIDAttribute: "anthropic.vault.credential.id" }) });
  }
  retrieve(A, t, i) {
    const { vault_id: n, betas: s, workspace_id: a } = t;
    return this._client.get(pA`/v1/vaults/${n}/credentials/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.retrieve", i, { route: "/v1/vaults/{vault_id}/credentials/{credential_id}", attributes: { "anthropic.vault.id": n, "anthropic.vault.credential.id": A } }) });
  }
  update(A, t, i) {
    const { vault_id: n, betas: s, workspace_id: a, ...r } = t;
    return this._client.post(pA`/v1/vaults/${n}/credentials/${A}`, { body: r, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.update", i, { route: "/v1/vaults/{vault_id}/credentials/{credential_id}", attributes: { "anthropic.vault.id": n, "anthropic.vault.credential.id": A } }) });
  }
  list(A, t = {}, i) {
    const { betas: n, workspace_id: s, ...a } = t ?? {};
    return this._client.getAPIList(pA`/v1/vaults/${A}/credentials`, Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.list", i, { route: "/v1/vaults/{vault_id}/credentials", queryParams: ["include_archived", "limit", "page"], attributes: { "anthropic.vault.id": A } }) });
  }
  delete(A, t, i) {
    const { vault_id: n, betas: s, workspace_id: a } = t;
    return this._client.delete(pA`/v1/vaults/${n}/credentials/${A}`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.delete", i, { route: "/v1/vaults/{vault_id}/credentials/{credential_id}", attributes: { "anthropic.vault.id": n, "anthropic.vault.credential.id": A } }) });
  }
  archive(A, t, i) {
    const { vault_id: n, betas: s, workspace_id: a } = t;
    return this._client.post(pA`/v1/vaults/${n}/credentials/${A}/archive`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.archive", i, { route: "/v1/vaults/{vault_id}/credentials/{credential_id}/archive", attributes: { "anthropic.vault.id": n, "anthropic.vault.credential.id": A } }) });
  }
  mcpOAuthValidate(A, t, i) {
    const { vault_id: n, betas: s, workspace_id: a } = t;
    return this._client.post(pA`/v1/vaults/${n}/credentials/${A}/mcp_oauth_validate`, { ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.credentials.mcp_oauth_validate", i, { route: "/v1/vaults/{vault_id}/credentials/{credential_id}/mcp_oauth_validate", attributes: { "anthropic.vault.id": n, "anthropic.vault.credential.id": A } }) });
  }
}
var Z4 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.credentials = new K4(this._client);
    }
    create(t, i) {
      const { betas: n, workspace_id: s, ...a } = t;
      return this._client.post("/v1/vaults", { body: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.create", i, { route: "/v1/vaults", createdIDAttribute: "anthropic.vault.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.get(pA`/v1/vaults/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.retrieve", n, { route: "/v1/vaults/{vault_id}", attributes: { "anthropic.vault.id": t } }) });
    }
    update(t, i, n) {
      const { betas: s, workspace_id: a, ...r } = i;
      return this._client.post(pA`/v1/vaults/${t}`, { body: r, ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.update", n, { route: "/v1/vaults/{vault_id}", attributes: { "anthropic.vault.id": t } }) });
    }
    list(t = {}, i) {
      const { betas: n, workspace_id: s, ...a } = t ?? {};
      return this._client.getAPIList("/v1/vaults", Se, { query: a, ...i, headers: QA([{ "anthropic-beta": [...n ?? [], "managed-agents-2026-04-01"].toString(), ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.list", i, { route: "/v1/vaults", queryParams: ["include_archived", "limit", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.delete(pA`/v1/vaults/${t}`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.delete", n, { route: "/v1/vaults/{vault_id}", attributes: { "anthropic.vault.id": t } }) });
    }
    archive(t, i = {}, n) {
      const { betas: s, workspace_id: a } = i ?? {};
      return this._client.post(pA`/v1/vaults/${t}/archive`, { ...n, headers: QA([{ "anthropic-beta": [...s ?? [], "managed-agents-2026-04-01"].toString(), ...a != null ? { "anthropic-workspace-id": a } : void 0 }, n?.headers]), __qualifiers: { beta: "true" }, __span: X(this._client, "anthropic.vaults.archive", n, { route: "/v1/vaults/{vault_id}/archive", attributes: { "anthropic.vault.id": t } }) });
    }
  }
  return e.Credentials = K4, e;
})(), zg, Dw, sC, pB, bw, aC, wB, Sw, q4, Mw, Lw, V4 = (() => {
  class e extends r2 {
    constructor(t, i, n) {
      super(t, { client: n }), zg.add(this), Dw.set(this, void 0), sC.set(this, 0), pB.set(this, []), bw.set(this, []), aC.set(this, void 0), wB.set(this, []), Sw.set(this, false), jA(this, Dw, i);
    }
    get toolCalls() {
      return U(this, bw, "f");
    }
    _deliverEvent(t, i) {
      var n;
      jA(this, sC, (n = U(this, sC, "f"), n++, n));
      const s = t.type === "content_block_stop" ? i?.content[t.index] : void 0, a = s?.type === "tool_use" ? s : void 0;
      a && U(this, bw, "f").push(a), super._deliverEvent(t, i), U(this, zg, "m", q4).call(this, t, a), U(this, zg, "m", Mw).call(this);
    }
    [(Dw = /* @__PURE__ */ new WeakMap(), sC = /* @__PURE__ */ new WeakMap(), pB = /* @__PURE__ */ new WeakMap(), bw = /* @__PURE__ */ new WeakMap(), aC = /* @__PURE__ */ new WeakMap(), wB = /* @__PURE__ */ new WeakMap(), Sw = /* @__PURE__ */ new WeakMap(), zg = /* @__PURE__ */ new WeakSet(), Symbol.asyncIterator)]() {
      const t = super[Symbol.asyncIterator](), i = { handled: U(this, sC, "f") };
      U(this, pB, "f").push(i);
      let n = false;
      return { next: async () => {
        n && (n = false, i.handled++, U(this, zg, "m", Mw).call(this));
        try {
          const s = await t.next();
          return n = !s.done, s.done && U(this, zg, "m", Lw).call(this, i), s;
        } catch (s) {
          throw U(this, zg, "m", Lw).call(this, i), s;
        }
      }, return: async () => {
        const s = t.return?.();
        return U(this, zg, "m", Lw).call(this, i), await s ?? { value: void 0, done: true };
      } };
    }
  }
  return q4 = function(t, i) {
    if (U(this, Sw, "f")) return;
    if (t.type === "content_block_start" && t.content_block.type === "fallback") {
      jA(this, Sw, true), jA(this, aC, void 0);
      return;
    }
    const n = t.type === "content_block_start" || t.type === "message_delta" && t.delta.stop_reason === "tool_use";
    U(this, aC, "f") && n && (U(this, wB, "f").push({ toolUse: U(this, aC, "f"), event: U(this, sC, "f") }), jA(this, aC, void 0)), i && jA(this, aC, i);
  }, Mw = function() {
    if (this.errored || this.controller.signal.aborted) return;
    const t = Math.min(U(this, sC, "f"), ...U(this, pB, "f").map((i) => i.handled));
    for (; U(this, wB, "f")[0] && U(this, wB, "f")[0].event <= t; ) U(this, Dw, "f").call(this, U(this, wB, "f").shift().toolUse);
  }, Lw = function(t) {
    const i = U(this, pB, "f").indexOf(t);
    i >= 0 && (U(this, pB, "f").splice(i, 1), U(this, zg, "m", Mw).call(this));
  }, e;
})();
function P4() {
  let e, A;
  return { promise: new Promise((i, n) => {
    e = i, A = n;
  }), resolve: e, reject: A };
}
var Pn, cs, un, sn, Ti, qi, NI, z4, jk, ih, X4, Jk, Yk, $4, Tk, A6;
class QQA {
  constructor(A, t, i) {
    this.fields = A, this.ownMessages = t, this.ownCreateOnly = i, this.deferredMessages = [], this.replacementHistory = null, this.createOnly = _9(A);
  }
}
var O9 = (() => {
  class e {
    constructor({ params: t, options: i, threading: n, logger: s }) {
      Pn.add(this), cs.set(this, void 0), un.set(this, []), sn.set(this, []), Ti.set(this, void 0), qi.set(this, null), NI.set(this, void 0);
      const { messages: a, unsupportedRequestBehavior: r, ...g } = t;
      zy(g), this.options = i, this.unsupportedRequestBehavior = r ?? "error", jA(this, cs, g), jA(this, Ti, n ? { type: "create", replacesLostThread: false } : { type: "never_threaded" }), jA(this, NI, s), this.push(a ?? []);
    }
    get threading() {
      return U(this, Ti, "f").type === "create" || U(this, Ti, "f").type === "continue";
    }
    get previousMessageId() {
      return U(this, Ti, "f").type === "continue" ? U(this, Ti, "f").previousMessageId : null;
    }
    get messages() {
      const t = U(this, qi, "f")?.replacementHistory?.slice() ?? [...U(this, un, "f"), ...U(this, sn, "f")].map((i) => i.param);
      return U(this, qi, "f") && t.push(...U(this, qi, "f").deferredMessages.map(BE)), t;
    }
    get params() {
      const t = U(this, Ti, "f").type === "create" ? U(this, qi, "f")?.ownCreateOnly : void 0;
      return { ...U(this, cs, "f"), ...t, messages: this.messages };
    }
    push(t) {
      if (U(this, qi, "f")) {
        U(this, qi, "f").deferredMessages.push(...t);
        return;
      }
      for (const i of t) U(this, Pn, "m", jk).call(this, i) || U(this, sn, "f").push({ param: BE(i), reply: null });
    }
    update(t = {}, i = {}) {
      zy(t), jA(this, cs, { ...U(this, cs, "f"), ...mC(t) }), this.options = { ...this.options, ...mC(i) };
      for (const n of Ok) t[n] !== void 0 && delete U(this, qi, "f")?.ownCreateOnly[n];
    }
    fork(t = U(this, cs, "f")) {
      const i = new e({ params: { ...t, unsupportedRequestBehavior: this.unsupportedRequestBehavior }, options: this.options, threading: U(this, Ti, "f").type !== "never_threaded", logger: U(this, NI, "f") });
      return this.threading || i.stopThreading(), U(this, qi, "f")?.replacementHistory ? jA(i, sn, U(this, qi, "f").replacementHistory.map((n) => ({ param: n, reply: null }))) : (jA(i, un, [...U(this, un, "f")]), jA(i, sn, [...U(this, sn, "f")])), U(this, qi, "f") && i.push(U(this, qi, "f").deferredMessages), i;
    }
    setParams({ messages: t, ...i }) {
      jA(this, cs, i), U(this, qi, "f") && (U(this, qi, "f").ownCreateOnly = {}), this.setMessages(t);
    }
    setMessages(t) {
      const i = [...U(this, un, "f"), ...U(this, sn, "f")];
      if (U(this, qi, "f")) {
        const s = i.map((a) => a.param);
        e6(t, s) ? (U(this, qi, "f").replacementHistory = null, U(this, qi, "f").deferredMessages = t.slice(s.length)) : (U(this, qi, "f").replacementHistory = t, U(this, qi, "f").deferredMessages = []);
        return;
      }
      e6(t, U(this, un, "f").map((s) => s.param)) || (jA(this, un, []), this.threading && jA(this, Ti, { type: "create", replacesLostThread: false })), jA(this, sn, []);
      const n = new Map(i.filter((s) => s.reply).map((s) => [s.param.content, s]));
      for (const s of t.slice(U(this, un, "f").length)) U(this, Pn, "m", jk).call(this, s) || U(this, sn, "f").push({ ...n.get(s.content) ?? { reply: null }, param: BE(s) });
    }
    get hasTurnToSend() {
      return U(this, sn, "f").length > 0 || H9(U(this, un, "f").at(-1)?.reply?.stop_reason);
    }
    startTurn(t, i) {
      if (U(this, qi, "f")) throw new Ue("Another `send()`, `parse()` or `stream()` is already in progress on this thread");
      zy(i);
      const n = U(this, sn, "f").length;
      this.push(t);
      const s = U(this, sn, "f").slice(n);
      U(this, Pn, "m", X4).call(this);
      const a = {};
      return i.system !== void 0 && (a.system = i.system), i.tools !== void 0 && (a.tools = i.tools), jA(this, qi, new QQA({ ...U(this, cs, "f"), ...mC(i) }, s, a));
    }
    endTurn(t) {
      jA(this, qi, null), jA(this, sn, U(this, sn, "f").filter((i) => !t.ownMessages.includes(i))), t.replacementHistory && this.setMessages(t.replacementHistory), this.push(t.deferredMessages);
    }
    recoversFrom(t) {
      if (!(t instanceof Gi)) return false;
      const i = this.unsupportedRequestBehavior === "continue_unthreaded", n = fQA(t);
      if (n !== null && U(this, Ti, "f").type === "continue") return n === "thread_not_found" && U(this, Ti, "f").replacesLostThread && i ? (U(this, NI, "f").info(`The server lost the thread again right after a replay; continuing without a thread: previous_message_id=${U(this, Ti, "f").previousMessageId}`), this.stopThreading()) : U(this, Pn, "m", ih).call(this, n), true;
      const s = pQA(t);
      return s !== null && this.threading && i ? (U(this, NI, "f").info(`The server cannot thread this request; continuing without a thread: unsupported=${s.join(",")}`), this.stopThreading(), true) : false;
    }
    stopThreading() {
      this.threading && jA(this, Ti, { type: "unthreaded" });
    }
    recordPartialReply(t, i) {
      U(this, Pn, "m", Jk).call(this, t) || (U(this, Pn, "m", Yk).call(this, wQA(t, i), { partial: true }), this.previousMessageId !== null && U(this, Pn, "m", ih).call(this, "stream_ended_before_message_stop"));
    }
    recordReply(t, i) {
      U(this, Pn, "m", Jk).call(this, i) || (U(this, Pn, "m", Yk).call(this, i, { partial: false }), U(this, Ti, "f").type === "create" && jA(this, cs, { ...U(this, cs, "f"), ...t.ownCreateOnly }), this.threading && (jA(this, Ti, { type: "continue", previousMessageId: i.id, createdWith: t.createOnly, replacesLostThread: U(this, Ti, "f").type === "create" && U(this, Ti, "f").replacesLostThread }), i.usage.iterations?.some((n) => n.type === "fallback_message") && U(this, Pn, "m", ih).call(this, "fallback_message")), i.container && U(this, Pn, "m", $4).call(this, i.container.id));
    }
    buildCreateArguments(t, i, { stream: n }) {
      U(this, Pn, "m", Tk).call(this, t.createOnly);
      const s = U(this, Ti, "f");
      let a = s.type === "continue" ? [] : U(this, un, "f").map((g) => g.param);
      if (s.type !== "never_threaded") {
        const g = U(this, un, "f").map((I) => I.reply !== null).lastIndexOf(true) + 1;
        a = a.map((I, C) => C < g ? NF(I) : I);
      }
      const r = { ...t.fields, messages: [...a, ...U(this, sn, "f").map((g) => g.param)] };
      if (this.threading && !r.betas?.includes(LF) && (r.betas = [...r.betas ?? [], LF]), s.type === "create") r.thread = { type: "create" };
      else if (s.type === "continue") {
        r.thread = { type: "continue", previous_message_id: s.previousMessageId };
        for (const g of Ok) delete r[g];
      }
      return { params: r, options: U(this, Pn, "m", A6).call(this, i, { stream: n }) };
    }
    checkNextTurn(t) {
      U(this, Pn, "m", Tk).call(this, _9({ ...U(this, cs, "f"), ...mC(t) }));
    }
  }
  return cs = /* @__PURE__ */ new WeakMap(), un = /* @__PURE__ */ new WeakMap(), sn = /* @__PURE__ */ new WeakMap(), Ti = /* @__PURE__ */ new WeakMap(), qi = /* @__PURE__ */ new WeakMap(), NI = /* @__PURE__ */ new WeakMap(), Pn = /* @__PURE__ */ new WeakSet(), z4 = function() {
    for (const t of [U(this, sn, "f"), U(this, un, "f")]) for (let i = t.length - 1; i >= 0; i--) if (t[i].reply) return t[i].reply;
    return null;
  }, jk = function(t) {
    if ("id" in t) return t.id === U(this, Pn, "a", z4)?.id;
    const i = U(this, sn, "f").at(-1) ?? U(this, un, "f").at(-1);
    return i?.reply != null && IS(t, i.param);
  }, ih = function(t) {
    U(this, NI, "f").info(`Replaying the full message history under a new thread: reason=${t} previous_message_id=${this.previousMessageId}`), jA(this, Ti, { type: "create", replacesLostThread: t === "thread_not_found" });
  }, X4 = function() {
    const t = U(this, un, "f").at(-1);
    if (U(this, sn, "f").length || !t || t.reply && !t.partial) return;
    t.reply && U(this, un, "f").pop();
    let i = U(this, un, "f").length;
    for (; i > 0 && !U(this, un, "f")[i - 1].reply; ) i -= 1;
    jA(this, sn, U(this, un, "f").splice(i)), U(this, NI, "f").info(`Re-sending the turn whose reply ended before \`message_stop\`: partial_reply_id=${t.reply?.id ?? null}`);
  }, Jk = function(t) {
    return t.stop_reason !== "refusal" || U(this, Ti, "f").type === "never_threaded" ? false : (this.previousMessageId !== null && U(this, Pn, "m", ih).call(this, "refusal"), true);
  }, Yk = function(t, { partial: i }) {
    U(this, un, "f").push(...U(this, sn, "f")), jA(this, sn, []), t && U(this, un, "f").push({ param: BE(t), reply: t, partial: i });
  }, $4 = function(t) {
    const { container: i } = U(this, cs, "f");
    i == null ? jA(this, cs, { ...U(this, cs, "f"), container: t }) : typeof i == "object" && i.id == null && jA(this, cs, { ...U(this, cs, "f"), container: { ...i, id: t } });
  }, Tk = function(t) {
    if (U(this, Ti, "f").type !== "continue") return;
    const { createdWith: i } = U(this, Ti, "f"), n = Ok.filter((s) => t[s] !== i[s]);
    if (n.length) {
      const s = n.map((a) => `\`${a}\``).join(" and ");
      throw new Ue(`Cannot change ${s} on a thread: the server keeps the \`system\` and \`tools\` the thread was created with. To change them, start a new thread from \`thread.params\`.` + (n.includes("tools") ? " To add or remove tools on this thread, send `tool_addition` or `tool_removal` blocks in a `system` message." : ""));
    }
  }, A6 = function(t, { stream: i }) {
    const n = { ...this.options, ...mC(t) };
    return i && (n.headers = QA([{ [KU]: "stream" }, n.headers])), U(this, Ti, "f").type !== "never_threaded" && (n.headers = QA([n.headers, ZU("message-thread")])), this.threading && (n.headers = hQA(n.headers)), n;
  }, e;
})();
const dQA = ["pause_turn", "compaction"];
function H9(e) {
  return dQA.some((A) => A === e);
}
const LF = "message-threads-2026-08-12", Ok = ["system", "tools"];
function _9(e) {
  return { system: JSON.stringify(e.system), tools: JSON.stringify(e.tools) };
}
function hQA(e) {
  const A = QA([e]).values.get("anthropic-beta");
  return A === null ? e : QA([e, { "anthropic-beta": MX(A, LF) }]);
}
function fQA(e) {
  const A = W9(e)?.error_code;
  return mQA.find((t) => t === A) ?? null;
}
const mQA = ["thread_not_found", "thread_already_continued", "thread_continue_in_flight"];
function pQA(e) {
  const A = W9(e);
  if (A?.error_code !== "thread_unsupported_request") return null;
  const t = A.unsupported;
  return Array.isArray(t) ? t.map(String) : [];
}
function W9(e) {
  const t = e.error?.error?.details;
  return Ns(t) ? t : null;
}
function zy(e) {
  if ("thread" in e && e.thread !== void 0) throw new TypeError("`thread` cannot be set here. The message thread sets it for each request itself.");
}
function mC(e) {
  return Object.fromEntries(Object.entries(e).filter(([, A]) => A !== void 0));
}
function wQA(e, A) {
  const t = e.content.slice(0, A), i = e.content[A];
  return i?.type === "text" && i.text && t.push(i), t.length ? { ...e, content: t } : null;
}
function NF(e) {
  if (!Ns(e)) return e;
  const { cache_control: A, ...t } = e;
  for (const i of ["content", "source", "tool", "definition", "tool_references"]) {
    const n = t[i];
    Array.isArray(n) ? t[i] = n.map(NF) : Ns(n) && (t[i] = NF(n));
  }
  return t;
}
function e6(e, A) {
  return A.length <= e.length && A.every((t, i) => IS(t, e[i]));
}
function IS(e, A) {
  const [t, i] = [BE(e), BE(A)];
  return Object.keys({ ...t, ...i }).every((s) => t[s] === i[s] || JSON.stringify(t[s]) === JSON.stringify(i[s]));
}
function BE(e) {
  return "id" in e ? { role: e.role, content: e.content } : e;
}
function t6(e) {
  return e === void 0 ? [] : BF(e) ? e : [e];
}
function K9(e) {
  const { stream: A, max_iterations: t, runToolsEagerly: i, thread: n, ...s } = e;
  if (n !== void 0 && n !== false) throw new TypeError("`thread` cannot be set in the params of a tool runner. The runner sets it for each request itself. To run without a message thread, pass `thread: false`.");
  return { settings: { stream: A, max_iterations: t, runToolsEagerly: i }, thread: n, threadParams: s };
}
var Zt, yB, oC, bt, Xg, Hs, Nw, sr, Ca, $g, Xr, kI, nh, Al, Ha, $r, DB, bB, rC, sh, Hk, kw, i6, _k, Wk, n6, ah, vw, s6, a6, Kk, Rw, Fw, o6, Zk;
const r6 = "a tool runner's toolsets come only from its tools param; change them with setMessagesParams(), or build a new runner", yQA = "a tool runner's toolsets come only from its tools param; remove it there with setMessagesParams(), or build a new runner without it";
var kF = (() => {
  class e {
    constructor(t, i, n) {
      Zt.add(this), yB.set(this, false), oC.set(this, false), bt.set(this, void 0), Xg.set(this, void 0), Hs.set(this, void 0), Nw.set(this, void 0), sr.set(this, void 0), Ca.set(this, void 0), $g.set(this, void 0), Xr.set(this, void 0), kI.set(this, void 0), nh.set(this, 0), Al.set(this, void 0), Ha.set(this, { status: "idle" }), $r.set(this, void 0), DB.set(this, null), bB.set(this, /* @__PURE__ */ new Map()), rC.set(this, []);
      const { thread: s, settings: a } = "_state" in t ? { thread: t, settings: i } : t.beta.messages._toolRunnerThread(i);
      g6(s._state.params), l6(a), jA(this, bt, s), jA(this, Xg, mC(a));
      const { tools: r, messages: g } = s._state.params, I = $X(r, g);
      "_state" in t || s._state.setMessages(JSON.parse(JSON.stringify(I6(g)))), jA(this, Hs, { ...n }), jA(this, Nw, QA([ZU("BetaToolRunner"), I.length ? { [vm]: I.join(", ") } : void 0])), jA(this, kI, P4());
    }
    async *[(yB = /* @__PURE__ */ new WeakMap(), oC = /* @__PURE__ */ new WeakMap(), bt = /* @__PURE__ */ new WeakMap(), Xg = /* @__PURE__ */ new WeakMap(), Hs = /* @__PURE__ */ new WeakMap(), Nw = /* @__PURE__ */ new WeakMap(), sr = /* @__PURE__ */ new WeakMap(), Ca = /* @__PURE__ */ new WeakMap(), $g = /* @__PURE__ */ new WeakMap(), Xr = /* @__PURE__ */ new WeakMap(), kI = /* @__PURE__ */ new WeakMap(), nh = /* @__PURE__ */ new WeakMap(), Al = /* @__PURE__ */ new WeakMap(), Ha = /* @__PURE__ */ new WeakMap(), $r = /* @__PURE__ */ new WeakMap(), DB = /* @__PURE__ */ new WeakMap(), bB = /* @__PURE__ */ new WeakMap(), rC = /* @__PURE__ */ new WeakMap(), Zt = /* @__PURE__ */ new WeakSet(), sh = function(i) {
      return U(this, Al, "f") ? to.with(U(this, Al, "f"), i) : i();
    }, Symbol.asyncIterator)]() {
      var t;
      if (U(this, yB, "f")) throw new Ue("Cannot iterate over a consumed stream");
      jA(this, yB, true), jA(this, oC, true), jA(this, Xr, void 0);
      const i = bi(U(this, bt, "f")._client, () => oEA(U(this, bt, "f")._client, this.params, U(this, Hs, "f").openTelemetry?.conversationId));
      jA(this, Al, i && eu.setSpan(to.active(), i));
      try {
        for (; ; ) try {
          if (U(this, Xg, "f").max_iterations && U(this, nh, "f") >= U(this, Xg, "f").max_iterations) break;
          if (U(this, Zt, "m", o6).call(this), U(this, Ha, "f").status === "scheduled" && u6(U(this, DB, "f")) !== "resume") {
            yield* U(this, Zt, "m", Wk).call(this, U(this, Ha, "f").config);
            continue;
          }
          jA(this, oC, false, "f"), jA(this, Xr, void 0, "f"), jA(this, nh, (t = U(this, nh, "f"), t++, t), "f"), jA(this, Ca, void 0, "f"), yield* U(this, Zt, "m", Hk).call(this, U(this, bt, "f"));
          const n = U(this, sr, "f");
          if (jA(this, sr, void 0, "f"), await U(this, Zt, "m", sh).call(this, async () => {
            let a;
            if (U(this, oC, "f")) jA(this, DB, null, "f"), U(this, $g, "f")?.abort(), U(this, bt, "f")._state.checkNextTurn(oh(U(this, bt, "f"))), U(this, bt, "f")._state.setMessages(n), a = n.at(-1);
            else {
              const g = await U(this, Ca, "f"), I = u6(g.stop_reason);
              if (jA(this, DB, g.stop_reason, "f"), I === "stop") return "stop";
              if (I === "resume") return "continue";
              a = NQA(U(this, bt, "f").messages);
            }
            c6(a) && U(this, bt, "f")._state.checkNextTurn(oh(U(this, bt, "f")));
            const r = await U(this, Zt, "m", Kk).call(this, a, U(this, Hs, "f").signal, U(this, Al, "f"));
            if (r) {
              const g = U(this, bt, "f").messages, I = g.map((C) => C.role).lastIndexOf("assistant") + 1;
              U(this, bt, "f")._state.setMessages([...g.slice(0, I), r, ...g.slice(I)]);
            } else if (!U(this, oC, "f") && !U(this, bt, "f")._state.hasTurnToSend) return "stop";
            return "continue";
          }) === "stop") {
            yield* U(this, Zt, "m", a6).call(this);
            break;
          }
        } finally {
          U(this, $g, "f")?.abort(), jA(this, $g, void 0, "f");
        }
        if (await U(this, Zt, "m", _k).call(this), !U(this, Ca, "f")) throw new Ue("ToolRunner concluded without a message from the server");
        U(this, kI, "f").resolve(await U(this, Ca, "f")), bi(U(this, bt, "f")._client, () => i?.setStatus({ code: Au.OK }));
      } catch (n) {
        throw i && bi(U(this, bt, "f")._client, () => $I(i, n)), jA(this, yB, false), jA(this, sr, void 0), U(this, kI, "f").promise.catch(() => {
        }), U(this, kI, "f").reject(n), jA(this, kI, P4()), n;
      } finally {
        bi(U(this, bt, "f")._client, () => i?.end()), jA(this, Al, void 0);
      }
    }
    setMessagesParams(t) {
      const i = typeof t == "function" ? t(this.params) : t;
      if (g6(i), U(this, Ha, "f").status !== "idle" && qk(i), U(this, Ha, "f").status === "in_flight" && !bQA(i.messages, U(this, bt, "f").messages)) throw new Ue(DQA);
      const { settings: n, threadParams: s } = K9(i);
      l6(n), jA(this, Xg, mC(n)), U(this, sr, "f") ? (jA(this, sr, s.messages), U(this, bt, "f")._state.setParams({ ...s, messages: U(this, bt, "f").messages })) : U(this, bt, "f")._state.setParams(s), jA(this, oC, true), jA(this, Xr, void 0);
    }
    setRequestOptions(t) {
      typeof t == "function" ? jA(this, Hs, t(U(this, Hs, "f"))) : jA(this, Hs, { ...U(this, Hs, "f"), ...t });
    }
    async generateToolResponse(t = U(this, Hs, "f").signal) {
      const i = U(this, bt, "f")._client._tracer ? to.active() : void 0, n = await U(this, Ca, "f") ?? U(this, bt, "f").messages.at(-1);
      return n ? U(this, Zt, "m", Kk).call(this, n, t, i) : null;
    }
    deferToolCall(t) {
      const i = typeof t == "string" ? t : t.id;
      U(this, $r, "f") && !U(this, $r, "f").has(i) && U(this, $r, "f").set(i, { status: "held" });
    }
    get deferredToolCalls() {
      const t = U(this, $g, "f"), i = U(this, $r, "f");
      return !(t instanceof V4) || !i ? [] : t.toolCalls.filter((n) => i.get(n.id)?.status === "held");
    }
    done() {
      return U(this, kI, "f").promise;
    }
    async runUntilDone() {
      if (!U(this, yB, "f")) for await (const t of this) ;
      return this.done();
    }
    get params() {
      return { ...U(this, bt, "f")._state.params, ...U(this, sr, "f") && { messages: [...U(this, sr, "f")] }, ...U(this, Xg, "f") };
    }
    pushMessages(...t) {
      this.setMessagesParams((i) => ({ ...i, messages: [...i.messages, ...t] }));
    }
    compactBeforeNextTurn(t) {
      U(this, Ha, "f").status !== "in_flight" && (qk(this.params), jA(this, Ha, { status: "scheduled", config: t ?? { type: "summarize" } }));
    }
    addTools(...t) {
      const i = U(this, Zt, "m", Rw).call(this);
      for (const n of t) {
        if (jf(n)) throw new Py(`addTools() can't add the '${Ac(HE(n))}' toolset: ${r6}`);
        const s = kQA(n);
        if (i.has(s)) throw new Py(`addTools() can't replace the '${Ac(s)}' toolset: ${r6}`);
      }
      for (const n of t) "name" in n && U(this, bB, "f").set(n.name, "run" in n ? n : null), U(this, rC, "f").push({ type: "addition", tool: n });
    }
    removeTools(...t) {
      const i = U(this, Zt, "m", Rw).call(this);
      for (const n of t) {
        const s = typeof n == "string" ? n : n.name;
        if (i.has(s)) throw new Py(`removeTools() can't remove the '${Ac(s)}' toolset: ${yQA}`);
      }
      for (const n of t) {
        const s = typeof n == "string" ? n : n.name;
        U(this, bB, "f").set(s, null), U(this, rC, "f").push({ type: "removal", name: s });
      }
    }
    then(t, i) {
      return this.runUntilDone().then(t, i);
    }
  }
  return Hk = async function* (t) {
    await U(this, Zt, "m", _k).call(this), jA(this, $r, void 0);
    const i = t.messages;
    i.some(MQA) && U(this, Zt, "m", sh).call(this, () => t._state.setMessages(I6(i)));
    const { tools: n } = t._state.params;
    U(this, Xg, "f").stream ? (jA(this, $g, U(this, Zt, "m", sh).call(this, () => U(this, Xg, "f").runToolsEagerly ? U(this, Zt, "m", i6).call(this, t) : t.stream(void 0, oh(t), U(this, Zt, "m", kw).call(this, t)))), n && t.update({ tools: n }), t === U(this, bt, "f") && jA(this, sr, t.messages), jA(this, Ca, U(this, $g, "f").finalMessage()), U(this, Ca, "f").catch(() => {
    }), yield U(this, $g, "f")) : (jA(this, Ca, U(this, Zt, "m", sh).call(this, () => t.send(void 0, oh(t), U(this, Zt, "m", kw).call(this, t)))), n && t.update({ tools: n }), t === U(this, bt, "f") && jA(this, sr, t.messages), yield U(this, Ca, "f"));
  }, kw = function(t) {
    const { headers: i = t._state.options.headers } = U(this, Hs, "f");
    return { ...U(this, Hs, "f"), headers: QA([U(this, Nw, "f"), i]) };
  }, i6 = function(t) {
    const i = /* @__PURE__ */ new Map();
    jA(this, $r, i);
    const n = /* @__PURE__ */ new Map(), s = (r) => {
      const g = i.has(r.id), I = !r.toolset_name && U(this, Zt, "m", Rw).call(this).has(r.name), C = I ? r.name : r.toolset_name;
      if (C) {
        if (g || I || n.has(C)) {
          n.set(C, "waiting");
          return;
        }
        n.set(C, "running");
        const c = Z9(U(this, Zt, "m", Fw).call(this), C, r, U(this, Hs, "f"), U(this, bt, "f")._client, U(this, Al, "f"));
        i.set(r.id, { status: "started", result: c }), c.then(({ is_error: E }) => {
          E || n.get(C) === "waiting" ? n.set(C, "waiting") : n.delete(C);
        }, () => n.set(C, "waiting"));
        return;
      }
      if (g) return;
      const B = q9(U(this, Zt, "m", ah).call(this), U(this, Zt, "m", vw).call(this), r, U(this, Hs, "f"), U(this, bt, "f")._client, U(this, Al, "f"));
      B.catch(() => {
      }), i.set(r.id, { status: "started", result: B });
    }, a = new V4(t._state.params, s, t._client);
    return t._stream(a, void 0, oh(t), U(this, Zt, "m", kw).call(this, t)), a;
  }, _k = async function() {
    const t = [...U(this, $r, "f")?.values() ?? []].filter((i) => i.status === "started");
    await Promise.allSettled(t.map((i) => i.result));
  }, Wk = async function* (t) {
    qk(this.params), jA(this, Ha, { status: "in_flight" }), jA(this, Xr, void 0);
    const i = U(this, Ca, "f"), n = U(this, Zt, "m", n6).call(this, t), s = U(this, bt, "f").messages.length;
    try {
      yield* U(this, Zt, "m", Hk).call(this, n);
      const a = await U(this, Ca, "f");
      if (a.content.some((r) => r.type === "compaction" && r.content)) {
        U(this, Zt, "m", s6).call(this);
        const r = { role: a.role, content: a.content }, g = U(this, bt, "f").messages.slice(s).filter((I) => !IS(I, r));
        U(this, bt, "f")._state.setMessages([r, ...g]);
      } else jt(U(this, bt, "f")._client).warn("Compaction produced no summary; keeping the conversation as it is."), jA(this, Ca, i, "f");
    } finally {
      jA(this, Ha, { status: "idle" }), n._state.threading || U(this, bt, "f")._state.stopThreading();
    }
  }, n6 = function(t) {
    const { messages: i, ...n } = SQA(U(this, bt, "f")._state.params), s = U(this, bt, "f").fork();
    return s._state = U(this, bt, "f")._state.fork({ ...n, compaction: t }), s;
  }, ah = function() {
    const t = /* @__PURE__ */ new Map();
    for (const i of U(this, bt, "f")._state.params.tools ?? []) "run" in i && "name" in i && t.set(i.name, i);
    for (const [i, n] of U(this, bB, "f")) n ? t.set(i, n) : t.delete(i);
    return t;
  }, vw = function() {
    const t = new Set(U(this, Zt, "m", ah).call(this).keys());
    for (const i of [...this.params.messages, U(this, Zt, "m", Zk).call(this)]) if (Array.isArray(i.content)) {
      for (const n of i.content) if (i.role === "system") C6(n, t);
      else if (i.role === "assistant" && n.type === "compaction") for (const s of n.tool_changes ?? []) C6(s, t);
    }
    return t;
  }, s6 = function() {
    const t = U(this, Zt, "m", vw).call(this);
    for (const i of U(this, Zt, "m", ah).call(this).keys()) t.has(i) || U(this, bB, "f").set(i, null);
  }, a6 = async function* () {
    if (U(this, Ha, "f").status === "scheduled") {
      if (c6(U(this, bt, "f").messages.at(-1))) {
        jt(U(this, bt, "f")._client).warn("The pending compaction was skipped because the last turn ended with tool calls that were not run. Call `compactBeforeNextTurn()` again if you continue the conversation."), jA(this, Ha, { status: "idle" });
        return;
      }
      yield* U(this, Zt, "m", Wk).call(this, U(this, Ha, "f").config);
    }
  }, Kk = async function(t, i, n) {
    return U(this, Xr, "f") !== void 0 ? U(this, Xr, "f") : (jA(this, Xr, LQA(U(this, Zt, "m", Fw).call(this), U(this, Zt, "m", ah).call(this), U(this, Zt, "m", vw).call(this), t, { ...U(this, Hs, "f"), signal: i }, U(this, $r, "f"), U(this, bt, "f")._client, n)), U(this, Xr, "f"));
  }, Rw = function() {
    return new Set(U(this, Zt, "m", Fw).call(this).tools.filter(jf).map(HE));
  }, Fw = function() {
    return { ...this.params, tools: U(this, bt, "f")._state.params.tools ?? [] };
  }, o6 = function() {
    U(this, DB, "f") === "pause_turn" || U(this, rC, "f").length === 0 || (U(this, bt, "f").append(U(this, Zt, "m", Zk).call(this)), jA(this, rC, []));
  }, Zk = function() {
    const t = [];
    for (const i of U(this, rC, "f")) {
      if (i.type === "removal") {
        t.push({ type: "tool_removal", tool: { type: "tool_reference", name: i.name } });
        continue;
      }
      const n = tj(i.tool);
      t.push({ type: "tool_addition", tool: { type: "tool_definition", definition: n } });
    }
    return { role: "system", content: t };
  }, e;
})();
const DQA = "Message params can't be changed while the conversation is being compacted, because the compaction response is about to replace them. Change them after this iteration instead.";
function bQA(e, A) {
  return e.length === A.length && e.every((t, i) => IS(t, A[i]));
}
function g6(e) {
  if ("compaction" in e && e.compaction != null) throw new Ue("`compaction` cannot be set on a tool runner: every request in the loop would compact again. Call `runner.compactBeforeNextTurn()` when the conversation should be compacted instead.");
}
function l6(e) {
  if (e.runToolsEagerly && !e.stream) throw new TypeError("`runToolsEagerly: true` needs `stream: true` in the tool runner's params, because a reply that isn't streamed arrives whole.");
}
function qk(e) {
  if (e.context_management?.edits?.some((A) => A.type.startsWith("compact_"))) throw new Ue("`compactBeforeNextTurn()` can't be used while `context_management` has a compaction edit, because the API doesn't accept a compaction block together with one. Remove the edit first.");
}
function SQA(e) {
  const { context_management: A, stop_sequences: t, output_format: i, ...n } = e, s = ({ format: a, ...r }) => r;
  return (n.tool_choice?.type === "any" || n.tool_choice?.type === "tool") && delete n.tool_choice, n.output_config && (n.output_config = s(n.output_config)), Array.isArray(n.fallbacks) && (n.fallbacks = n.fallbacks.map((a) => a.output_config ? { ...a, output_config: s(a.output_config) } : a)), n;
}
function tj(e) {
  if (!("run" in e)) return e;
  const A = UQA, t = "toJSON" in e && typeof e.toJSON == "function" ? e.toJSON() : e;
  return { ...Object.fromEntries(Object.entries(t).filter(([i]) => A.includes(i))), ...wC(e) && { [dl]: e[dl] } };
}
function oh(e) {
  const { tools: A } = e._state.params;
  return A ? { tools: A.map(tj) } : {};
}
function I6(e) {
  return e.map((A) => {
    if (A.role !== "system" || !Array.isArray(A.content)) return A;
    const t = A.content.map((i) => i.type === "tool_addition" && i.tool.type === "tool_definition" ? { ...i, tool: { ...i.tool, definition: tj(i.tool.definition) } } : i);
    return { ...A, content: t };
  });
}
function MQA(e) {
  return e.role === "system" && Array.isArray(e.content) && e.content.some((A) => A.type === "tool_addition" && A.tool.type === "tool_definition" && "run" in A.tool.definition);
}
async function LQA(e, A, t, i, n, s, a, r) {
  if (!i || i.role !== "assistant" || !i.content || typeof i.content == "string") return null;
  const g = i.content.filter((B) => B.type === "tool_use");
  if (g.length === 0) return null;
  const I = /* @__PURE__ */ new Map();
  return { role: "user", content: await Promise.all(g.map(async (B) => {
    const c = s?.get(B.id), E = c?.status === "started" ? c.result : void 0;
    if (B.toolset_name) {
      const m = B.toolset_name, p = I.get(m) ?? { tail: Promise.resolve(), failed: false };
      I.set(m, p);
      const y = e.tools.some((b) => jf(b) && HE(b) === m), S = E ?? p.tail.then(() => p.failed ? YD(B, CQA(m), true) : Z9(e, m, B, n, a, r));
      return p.tail = S.then(({ is_error: b }) => {
        b && y && (p.failed = true);
      }, () => {
        p.failed = true;
      }), s?.set(B.id, { status: "started", result: S }), S;
    }
    if (E) return E;
    if (!(t.has(B.name) ? A.get(B.name) : void 0) && e.tools.some((m) => jf(m) && HE(m) === B.name)) {
      const m = I.get(B.name) ?? { tail: Promise.resolve(), failed: false };
      return I.set(B.name, m), m.tail = m.tail.then(() => {
        m.failed = true;
      }), RQA(B);
    }
    const f = q9(A, t, B, n, a, r);
    return s?.set(B.id, { status: "started", result: f }), f;
  })) };
}
async function Z9(e, A, t, i, n, s) {
  const a = e.tools.find((I) => jf(I) && HE(I) === A);
  if (!a) return YD(t, `Error: Toolset '${Ac(A)}' member '${Ac(t.name)}' not found`, true);
  const r = { signal: i?.signal, conversationId: i?.openTelemetry?.conversationId, parentContext: s };
  return (await qU(n, a, t, r, async () => {
    const I = await EQA(a, t, { signal: i?.signal });
    return { block: I, content: I.content ?? [], isError: I.is_error === true };
  })).block;
}
async function q9(e, A, t, i, n, s) {
  const a = A.has(t.name) ? e.get(t.name) : void 0;
  if (!a) return vQA(t);
  const r = { signal: i?.signal, conversationId: i?.openTelemetry?.conversationId, parentContext: s }, g = await qU(n, a, t, r, () => M9(a, t.input, { toolUse: t, toolUseBlock: t, signal: i?.signal }));
  return { type: "tool_result", tool_use_id: t.id, content: g.content, ...g.isError ? { is_error: true } : void 0 };
}
function NQA(e) {
  for (let A = e.length - 1; A >= 0; A--) {
    const t = e[A];
    if (t.role === "assistant") return t;
    if (t.role === "user" && Array.isArray(t.content) && t.content.some((i) => i.type === "tool_result")) return;
  }
}
function c6(e) {
  return Array.isArray(e?.content) && e.content.some((A) => A.type === "tool_use");
}
function kQA(e) {
  return (e.type ?? "custom").replace(/_\d{8}$/, "").replace(/_toolset$/, "");
}
function vQA(e) {
  return { type: "tool_result", tool_use_id: e.id, content: `Error: Tool '${e.name}' not found`, is_error: true };
}
function RQA(e) {
  return { type: "tool_result", tool_use_id: e.id, content: `Error: the '${Ac(e.name)}' toolset could not run this call${FQA(e.input)}; nothing in the batch was executed`, is_error: true };
}
function FQA(e) {
  const A = typeof e == "object" && e !== null ? e : {};
  if (!("actions" in A)) {
    const s = "action" in A ? A.action : void 0;
    return typeof s == "string" ? `: the call has no 'actions' list (action: '${Ac(s)}')` : ": the call has no 'actions' list";
  }
  const { actions: t } = A;
  if (typeof t == "string") return ": 'actions' is text, not a list of actions";
  if (!Array.isArray(t)) return ": 'actions' is not a list of actions";
  if (t.length === 0) return ": the 'actions' list is empty";
  const i = [];
  for (const [s, a] of t.entries()) {
    const r = typeof a == "object" && a !== null && "action" in a ? a.action : void 0;
    if (typeof r != "string") return `: action ${s} must be an object with a string 'action' field`;
    i.push(`'${Ac(r)}'`);
  }
  const n = i.length > 10 ? `, and ${i.length - 10} more` : "";
  return `: its actions could not be run as sent (actions: ${i.slice(0, 10).join(", ")}${n})`;
}
function C6(e, A) {
  switch (e.type) {
    case "tool_removal":
    case "tool_addition":
      xQA(e, A);
      break;
  }
}
function xQA(e, A) {
  const t = GQA(e.tool);
  t !== void 0 && (e.type === "tool_removal" ? A.delete(t) : A.add(t));
}
function GQA(e) {
  switch (e.type) {
    case "tool_reference":
      return e.name;
    case "tool_definition":
      return "name" in e.definition ? e.definition.name : void 0;
    default:
      return;
  }
}
function u6(e) {
  if (e === null) return "stop";
  if (H9(e)) return "resume";
  switch (e) {
    case "tool_use":
      return "run_tools";
    case "end_turn":
    case "stop_sequence":
    case "max_tokens":
    case "model_context_window_exceeded":
    case "refusal":
      return "stop";
    default:
      return "stop";
  }
}
class Jf {
  constructor(A, t, i) {
    if (!A._supportsMessageThreads) throw new Ue("Message threads are not available on this client; use `client.beta.messages.create()` with the full `messages` instead");
    o2(t), this._client = A, this._state = new O9({ params: t, options: i ?? {}, threading: true, logger: jt(A) });
  }
  static _fromState(A, t) {
    const i = Object.create(Jf.prototype);
    return Object.assign(i, { _client: A, _state: t });
  }
  get messages() {
    return this._state.messages;
  }
  get previousMessageId() {
    return this._state.previousMessageId;
  }
  get params() {
    return { ...this._state.params, unsupportedRequestBehavior: this._state.unsupportedRequestBehavior };
  }
  append(...A) {
    this._state.push(A);
  }
  send(A, t = {}, i = {}) {
    return this._send(A, t, i, (n) => n);
  }
  parse(A, t = {}, i = {}) {
    return this._send(A, t, i, (n) => a2(n, this._state.params, { logger: jt(this._client) }));
  }
  _send(A, t, i, n) {
    const s = this._state.startTurn(t6(A), t), a = (async () => {
      try {
        const { request: r, props: g } = await this._createWithRecovery(s, i, { stream: false }), I = await r;
        return this._state.recordReply(s, I), { props: g, reply: I };
      } finally {
        this._state.endTurn(s);
      }
    })();
    return new Gf(this._client, a.then(({ props: r }) => r), async () => {
      const { props: r, reply: g } = await a;
      return oS(n(g), r.response);
    });
  }
  stream(A, t = {}, i = {}) {
    const n = new r2(this._state.params, { logger: jt(this._client), client: this._client });
    return this._stream(n, A, t, i), n;
  }
  _stream(A, t, i, n) {
    const s = this._state.startTurn(t6(t), i);
    let a, r = 0, g = false;
    A.on("streamEvent", (B, c) => {
      g || (a = c, B.type === "content_block_stop" && (r += 1), B.type === "message_stop" && (g = true, this._state.recordReply(s, c), this._state.endTurn(s)));
    });
    const I = () => {
      g || (g = true, a && this._state.recordPartialReply(a, r), this._state.endTurn(s));
    };
    A.controller.signal.addEventListener("abort", I, { once: true });
    const C = (B, c) => new Gf(this._client, this._createWithRecovery(s, { ...n, signal: c?.signal }, { stream: true }).then(({ props: E }) => E));
    A._start(C, this._state.params, { signal: n.signal ?? this._state.options.signal }, I);
  }
  update(A = {}, t = {}) {
    this._state.update(A, t);
  }
  toolRunner(A = {}, t = {}) {
    return zy(A), new kF(this, A, t);
  }
  fork() {
    return Jf._fromState(this._client, this._state.fork());
  }
  async _createWithRecovery(A, t, { stream: i }) {
    for (; ; ) {
      const { params: n, options: s } = this._state.buildCreateArguments(A, t, { stream: i }), a = this._client.beta.messages.create({ ...n, stream: i }, s);
      try {
        return { request: a, props: await a._responseProps() };
      } catch (r) {
        if (!this._state.recoversFrom(r)) throw r;
      }
    }
  }
}
var B6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.batches = new yK(this._client);
    }
    create(t, i) {
      const n = MF(t), { betas: s, user_profile_id: a, workspace_id: r, ...g } = n;
      g.model in JD && console.warn(`The model '${g.model}' is deprecated and will reach end-of-life on ${JD[g.model]}
Please migrate to a newer model. Visit https://docs.anthropic.com/en/docs/resources/model-deprecations for more information.`), R9.includes(g.model) && g.thinking && g.thinking.type === "enabled" && console.warn(`Using Claude with ${g.model} and 'thinking.type=enabled' is deprecated. Use 'thinking.type=adaptive' instead which results in better model performance in our testing: https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking`);
      let I = i?.timeout ?? this._client._options.timeout;
      if (!g.stream && I == null) {
        const E = v9[g.model] ?? void 0;
        I = this._client.calculateNonstreamingTimeout(g.max_tokens, E);
      }
      const C = { body: g, timeout: I ?? 6e5, ...i, headers: x9(n, i), stream: n.stream ?? false, __qualifiers: { beta: "true" } }, B = this._client._tracer && X(this._client, "anthropic.messages.create", i, gS(this._client, C));
      ZX(this._client, B, g);
      const c = this._client.post("/v1/messages", { ...C, __span: B });
      return B ? c._thenUnwrap((E) => (qX(this._client, B, g, E), E)) : c;
    }
    parse(t, i) {
      return i = { ...i, headers: QA([{ "anthropic-beta": [...t.betas ?? [], "structured-outputs-2025-12-15"].toString() }, i?.headers]) }, this.create(t, i).then((n) => a2(n, t, { logger: this._client.logger ?? console }));
    }
    stream(t, i) {
      return r2.createMessage(this, t, i, { client: this._client });
    }
    countTokens(t, i) {
      const n = MF(t), { betas: s, user_profile_id: a, workspace_id: r, ...g } = n, I = { body: g, ...i, headers: QA([{ "anthropic-beta": [...s ?? [], "token-counting-2024-11-01"].toString(), ...a != null ? { "anthropic-user-profile-id": a } : void 0, ...r != null ? { "anthropic-workspace-id": r } : void 0 }, i?.headers]), __qualifiers: { beta: "true" } };
      return this._client.post("/v1/messages/count_tokens", { ...I, __span: X(this._client, "anthropic.messages.count_tokens", i, { route: "/v1/messages/count_tokens", request: I }) });
    }
    toolRunner(t, i) {
      return new kF(this._client, t, i);
    }
    _toolRunnerThread(t) {
      o2(t);
      const { settings: i, thread: n, threadParams: s } = K9(t), a = new O9({ params: { ...s, unsupportedRequestBehavior: "continue_unthreaded" }, options: {}, threading: n !== false && this._client._supportsMessageThreads, logger: jt(this._client) });
      return { thread: Jf._fromState(this._client, a), settings: i };
    }
    thread(t, i) {
      return new Jf(this._client, t, i);
    }
  }
  return e.Batches = yK, e.BetaToolRunner = kF, e.ToolError = XU, e;
})();
const UQA = ["input_schema", "name", "allowed_callers", "cache_control", "defer_loading", "description", "eager_input_streaming", "input_examples", "strict", "type", "configs", "display_height_px", "display_width_px", "display_number", "enable_zoom", "max_characters"];
var ij = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaOrganizationNotEnrolledInBetaError", e;
})(), nj = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaRequestBodyTimeoutError", e;
})(), sj = (() => {
  class e extends ve {
  }
  return e._errorName = "BetaUnsupportedCharsetError", e;
})(), E6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.models = new XW(this._client), this.messages = new B6(this._client), this.agents = new sK(this._client), this.environments = new fK(this._client), this.sessions = new J4(this._client), this.deployments = new VW(this._client), this.deploymentRuns = new qW(this._client), this.vaults = new Z4(this._client), this.memoryStores = new wK(this._client), this.files = new zW(this._client), this.skills = new T4(this._client), this.webhooks = new iK(this._client), this.userProfiles = new W4(this._client), this.dreams = new PW(this._client), this.tunnels = new H4(this._client), this.organization = new F4(this._client);
    }
  }
  return e.BetaOrganizationNotEnrolledInBetaError = ij, e.BetaRequestBodyTimeoutError = nj, e.BetaUnsupportedCharsetError = sj, e.Models = XW, e.Messages = B6, e.Agents = sK, e.Environments = fK, e.BetaEnvironmentArchivedError = A2, e.BetaInvalidConfigTypeChangeError = e2, e.BetaInvalidMetadataError = t2, e.BetaEnvironmentCreateDisabledError = i2, e.BetaEnvironmentUpdateDisabledError = n2, e.BetaEnvironmentNotFoundError = s2, e.Sessions = J4, e.Deployments = VW, e.DeploymentRuns = qW, e.Vaults = Z4, e.MemoryStores = wK, e.Files = zW, e.Skills = T4, e.Webhooks = iK, e.UserProfiles = W4, e.Dreams = PW, e.Tunnels = H4, e.Organization = F4, e.BetaApprovalRequiredError = X2, e.BetaHumanReviewNotAvailableError = $2, e.BetaOrganizationNotEligibleError = Aj, e.BetaAuthorizationCheckUnavailableError = ej, e;
})();
function V9(e, A) {
  const { user_profile_id: t, workspace_id: i, tools: n, messages: s } = e;
  return QA([{ ...t != null ? { "anthropic-user-profile-id": t } : void 0, ...i != null ? { "anthropic-workspace-id": i } : void 0 }, A9(n, s), A?.headers]);
}
function jQA(e, A, t) {
  if (!e._tracer) return;
  const i = V9(A, t);
  return X(e, "anthropic.messages.create", t, gS(e, { body: A, headers: i, stream: true }));
}
function P9(e) {
  return e?.output_config?.format;
}
function Q6(e, A, t) {
  const i = P9(A);
  return !A || !("parse" in (i ?? {})) ? { ...e, content: e.content.map((n) => n.type === "text" ? Object.defineProperty({ ...n }, "parsed_output", { value: null, enumerable: false }) : n), parsed_output: null } : z9(e, A);
}
function z9(e, A, t) {
  let i = null;
  const n = e.content.map((s) => {
    if (s.type === "text") {
      const a = JQA(A, s.text);
      return i === null && (i = a), Object.defineProperty({ ...s }, "parsed_output", { value: a, enumerable: false });
    }
    return s;
  });
  return { ...e, content: n, parsed_output: i };
}
function JQA(e, A) {
  const t = P9(e);
  if (t?.type !== "json_schema") return null;
  try {
    return "parse" in t ? t.parse(A) : JSON.parse(A);
  } catch (i) {
    throw new Ue(`Failed to parse structured output: ${i}`);
  }
}
var po, vI, Ag, rh, xw, gh, lh, Gw, Ih, eg, ch, Uw, jw, gC, Jw, Yw, Tw, Ch, lC, ua, Vk, d6, Pk, zk, Xk, $k, h6;
function Av(e) {
  return e.type === "tool_use" || e.type === "server_tool_use";
}
var YQA = (() => {
  class e {
    constructor(t, i) {
      po.add(this), this.messages = [], this.receivedMessages = [], vI.set(this, void 0), Ag.set(this, null), this.controller = new AbortController(), rh.set(this, void 0), xw.set(this, () => {
      }), gh.set(this, () => {
      }), lh.set(this, void 0), Gw.set(this, () => {
      }), Ih.set(this, () => {
      }), eg.set(this, {}), ch.set(this, false), Uw.set(this, false), jw.set(this, false), gC.set(this, false), Jw.set(this, void 0), Yw.set(this, void 0), Tw.set(this, void 0), Ch.set(this, void 0), lC.set(this, void 0), ua.set(this, void 0), Pk.set(this, (n) => {
        if (jA(this, Uw, true), U(this, ua, "f") && (U(this, ua, "f").streamed = void 0), xC(n) && (n = new $a()), n instanceof $a) return jA(this, jw, true), this._emit("abort", n);
        if (n instanceof Ue) return this._emit("error", n);
        if (n instanceof Error) {
          const s = new Ue(n.message);
          return s.cause = n, this._emit("error", s);
        }
        return this._emit("error", new Ue(String(n)));
      }), jA(this, rh, new Promise((n, s) => {
        jA(this, xw, n, "f"), jA(this, gh, s, "f");
      })), jA(this, lh, new Promise((n, s) => {
        jA(this, Gw, n, "f"), jA(this, Ih, s, "f");
      })), U(this, rh, "f").catch(() => {
      }), U(this, lh, "f").catch(() => {
      }), jA(this, Ag, t), jA(this, Ch, i?.logger ?? console), jA(this, lC, i?.client);
    }
    get response() {
      return U(this, Jw, "f");
    }
    get request_id() {
      return U(this, Yw, "f");
    }
    get workspace_id() {
      return U(this, Tw, "f");
    }
    async withResponse() {
      jA(this, gC, true);
      const t = await U(this, rh, "f");
      if (!t) throw new Error("Could not resolve a `Response` object");
      return { data: this, response: t, request_id: t.headers.get("request-id"), workspace_id: t.headers.get("anthropic-workspace-id") };
    }
    static fromReadableStream(t) {
      const i = new e(null);
      return i._run(() => i._fromReadableStream(t)), i;
    }
    static createMessage(t, i, n, { logger: s, client: a } = {}) {
      const r = new e(i, { logger: s, client: a });
      for (const g of i.messages) r._addMessageParam(g);
      return jA(r, Ag, { ...i, stream: true }), r._run(() => r._createMessage(t, { ...i, stream: true }, { ...n, headers: { ...n?.headers, [KU]: "stream" } })), r;
    }
    _run(t) {
      t().then(() => {
        this._emitFinal(), this._emit("end");
      }, U(this, Pk, "f"));
    }
    _addMessageParam(t) {
      this.messages.push(t);
    }
    _addMessage(t, i = true) {
      this.receivedMessages.push(t), i && this._emit("message", t);
    }
    async _createMessage(t, i, n) {
      const s = n?.signal;
      let a;
      s && (s.aborted && this.controller.abort(), a = this.controller.abort.bind(this.controller), s.addEventListener("abort", a));
      try {
        U(this, po, "m", zk).call(this), jA(this, ua, n?.__span ?? (U(this, lC, "f") && jQA(U(this, lC, "f"), i, n)), "f");
        const { response: r, data: g } = await t.create({ ...i, stream: true }, { ...n, __span: U(this, ua, "f"), signal: this.controller.signal }).withResponse();
        try {
          this._connected(r);
        } catch (I) {
          throw U(this, ua, "f") && (U(this, ua, "f").failure = I), g.controller.abort(), I;
        }
        for await (const I of g) try {
          U(this, po, "m", Xk).call(this, I);
        } catch (C) {
          throw U(this, ua, "f") && (U(this, ua, "f").failure = C), C;
        }
        if (g.controller.signal?.aborted) throw new $a();
        U(this, po, "m", $k).call(this);
      } finally {
        s && a && s.removeEventListener("abort", a);
      }
    }
    _connected(t) {
      this.ended || (jA(this, Jw, t), jA(this, Yw, t?.headers.get("request-id")), jA(this, Tw, t?.headers.get("anthropic-workspace-id")), U(this, xw, "f").call(this, t), this._emit("connect"));
    }
    get ended() {
      return U(this, ch, "f");
    }
    get errored() {
      return U(this, Uw, "f");
    }
    get aborted() {
      return U(this, jw, "f");
    }
    abort() {
      this.controller.abort();
    }
    on(t, i) {
      return (U(this, eg, "f")[t] || (U(this, eg, "f")[t] = [])).push({ listener: i }), this;
    }
    off(t, i) {
      const n = U(this, eg, "f")[t];
      if (!n) return this;
      const s = n.findIndex((a) => a.listener === i);
      return s >= 0 && n.splice(s, 1), this;
    }
    once(t, i) {
      return (U(this, eg, "f")[t] || (U(this, eg, "f")[t] = [])).push({ listener: i, once: true }), this;
    }
    emitted(t) {
      return new Promise((i, n) => {
        jA(this, gC, true), t !== "error" && this.once("error", n), this.once(t, i);
      });
    }
    async done() {
      jA(this, gC, true), await U(this, lh, "f");
    }
    get currentMessage() {
      return U(this, vI, "f");
    }
    async finalMessage() {
      return await this.done(), U(this, po, "m", Vk).call(this);
    }
    async finalText() {
      return await this.done(), U(this, po, "m", d6).call(this);
    }
    _emit(t, ...i) {
      if (U(this, ch, "f")) return;
      t === "end" && (jA(this, ch, true), U(this, Gw, "f").call(this));
      const n = U(this, eg, "f")[t];
      if (n && (U(this, eg, "f")[t] = n.filter((s) => !s.once), n.forEach(({ listener: s }) => s(...i))), t === "abort") {
        const s = i[0];
        !U(this, gC, "f") && !n?.length && Promise.reject(s), U(this, gh, "f").call(this, s), U(this, Ih, "f").call(this, s), this._emit("end");
        return;
      }
      if (t === "error") {
        const s = i[0];
        !U(this, gC, "f") && !n?.length && Promise.reject(s), U(this, gh, "f").call(this, s), U(this, Ih, "f").call(this, s), this._emit("end");
      }
    }
    _emitFinal() {
      this.receivedMessages.at(-1) && this._emit("finalMessage", U(this, po, "m", Vk).call(this));
    }
    async _fromReadableStream(t, i) {
      const n = i?.signal;
      let s;
      n && (n.aborted && this.controller.abort(), s = this.controller.abort.bind(this.controller), n.addEventListener("abort", s));
      try {
        U(this, po, "m", zk).call(this), this._connected(null);
        const a = kl.fromReadableStream(t, this.controller);
        for await (const r of a) U(this, po, "m", Xk).call(this, r);
        if (a.controller.signal?.aborted) throw new $a();
        U(this, po, "m", $k).call(this);
      } finally {
        n && s && n.removeEventListener("abort", s);
      }
    }
    [(vI = /* @__PURE__ */ new WeakMap(), Ag = /* @__PURE__ */ new WeakMap(), rh = /* @__PURE__ */ new WeakMap(), xw = /* @__PURE__ */ new WeakMap(), gh = /* @__PURE__ */ new WeakMap(), lh = /* @__PURE__ */ new WeakMap(), Gw = /* @__PURE__ */ new WeakMap(), Ih = /* @__PURE__ */ new WeakMap(), eg = /* @__PURE__ */ new WeakMap(), ch = /* @__PURE__ */ new WeakMap(), Uw = /* @__PURE__ */ new WeakMap(), jw = /* @__PURE__ */ new WeakMap(), gC = /* @__PURE__ */ new WeakMap(), Jw = /* @__PURE__ */ new WeakMap(), Yw = /* @__PURE__ */ new WeakMap(), Tw = /* @__PURE__ */ new WeakMap(), Ch = /* @__PURE__ */ new WeakMap(), lC = /* @__PURE__ */ new WeakMap(), ua = /* @__PURE__ */ new WeakMap(), Pk = /* @__PURE__ */ new WeakMap(), po = /* @__PURE__ */ new WeakSet(), Vk = function() {
      if (this.receivedMessages.length === 0) throw new Ue("stream ended without producing a Message with role=assistant");
      return this.receivedMessages.at(-1);
    }, d6 = function() {
      if (this.receivedMessages.length === 0) throw new Ue("stream ended without producing a Message with role=assistant");
      const i = this.receivedMessages.at(-1).content.filter((n) => n.type === "text").map((n) => n.text);
      if (i.length === 0) throw new Ue("stream ended without producing a content block with type=text");
      return i.join(" ");
    }, zk = function() {
      this.ended || jA(this, vI, void 0);
    }, Xk = function(i) {
      if (this.ended) return;
      const n = U(this, po, "m", h6).call(this, i);
      if (this._emit("_rawEvent", i), !!n) switch (this._emit("streamEvent", i, n), i.type) {
        case "content_block_delta": {
          const s = n.content.at(-1);
          switch (i.delta.type) {
            case "text_delta": {
              s.type === "text" && this._emit("text", i.delta.text, s.text || "");
              break;
            }
            case "citations_delta": {
              s.type === "text" && this._emit("citation", i.delta.citation, s.citations ?? []);
              break;
            }
            case "input_json_delta": {
              Av(s) && U(this, eg, "f").inputJson?.length && this._emit("inputJson", i.delta.partial_json, s.input);
              break;
            }
            case "thinking_delta": {
              s.type === "thinking" && this._emit("thinking", i.delta.thinking, s.thinking);
              break;
            }
            case "signature_delta": {
              s.type === "thinking" && this._emit("signature", s.signature);
              break;
            }
            default:
              i.delta;
          }
          break;
        }
        case "message_stop": {
          U(this, lC, "f") && U(this, ua, "f") && U(this, Ag, "f") && WU(U(this, lC, "f"), U(this, ua, "f"), U(this, Ag, "f"), n), this._addMessageParam(n), this._addMessage(Q6(n, U(this, Ag, "f"), { logger: U(this, Ch, "f") }), true);
          break;
        }
        case "content_block_stop": {
          this._emit("contentBlock", n.content.at(-1));
          break;
        }
        case "message_start": {
          jA(this, vI, n), U(this, ua, "f") && U(this, Ag, "f") && (U(this, ua, "f").streamed = { body: U(this, Ag, "f"), message: n });
          break;
        }
      }
    }, $k = function() {
      if (this.ended) throw new Ue("stream has ended, this shouldn't happen");
      const i = U(this, vI, "f");
      if (!i) throw new Ue("request ended without sending any chunks");
      return jA(this, vI, void 0), Q6(i, U(this, Ag, "f"), { logger: U(this, Ch, "f") });
    }, h6 = function(i) {
      let n = U(this, vI, "f");
      if (i.type === "message_start") {
        if (n) throw new Ue(`Unexpected event order, got ${i.type} before receiving "message_stop"`);
        return i.message;
      }
      if (n) switch (i.type) {
        case "message_stop":
          return n;
        case "message_delta":
          return n.stop_reason = i.delta.stop_reason, n.stop_sequence = i.delta.stop_sequence, n.stop_details = i.delta.stop_details, n.usage.output_tokens = i.usage.output_tokens, i.delta.container != null && (n.container = i.delta.container), i.usage.input_tokens != null && (n.usage.input_tokens = i.usage.input_tokens), i.usage.cache_creation_input_tokens != null && (n.usage.cache_creation_input_tokens = i.usage.cache_creation_input_tokens), i.usage.cache_read_input_tokens != null && (n.usage.cache_read_input_tokens = i.usage.cache_read_input_tokens), i.usage.server_tool_use != null && (n.usage.server_tool_use = i.usage.server_tool_use), i.usage.output_tokens_details != null && (n.usage.output_tokens_details = i.usage.output_tokens_details), n;
        case "content_block_start":
          return n.content.push({ ...i.content_block }), n;
        case "content_block_delta": {
          const s = n.content.at(i.index);
          switch (i.delta.type) {
            case "text_delta": {
              s?.type === "text" && (n.content[i.index] = { ...s, text: (s.text || "") + i.delta.text });
              break;
            }
            case "citations_delta": {
              s?.type === "text" && (n.content[i.index] = { ...s, citations: [...s.citations ?? [], i.delta.citation] });
              break;
            }
            case "input_json_delta": {
              if (s && Av(s)) {
                const a = (s[yE] || "") + i.delta.partial_json;
                n.content[i.index] = j9(s, a);
              }
              break;
            }
            case "thinking_delta": {
              s?.type === "thinking" && (n.content[i.index] = { ...s, thinking: s.thinking + i.delta.thinking });
              break;
            }
            case "signature_delta": {
              s?.type === "thinking" && (n.content[i.index] = { ...s, signature: i.delta.signature });
              break;
            }
            default:
              i.delta;
          }
          return n;
        }
        case "content_block_stop": {
          const s = n.content.at(i.index);
          return s && Av(s) && yE in s && Object.defineProperty(s, "input", { value: s.input, enumerable: true, configurable: true, writable: true }), n;
        }
        default:
          return n;
      }
    }, Symbol.asyncIterator)]() {
      const t = [], i = [];
      let n = false;
      return this.on("_rawEvent", (s) => {
        const a = i.shift();
        a ? a.resolve(s) : t.push(s);
      }), this.on("end", () => {
        n = true;
        for (const s of i) s.resolve(void 0);
        i.length = 0;
      }), this.on("abort", (s) => {
        n = true;
        for (const a of i) a.reject(s);
        i.length = 0;
      }), this.on("error", (s) => {
        n = true;
        for (const a of i) a.reject(s);
        i.length = 0;
      }), { next: async () => t.length ? { value: t.shift(), done: false } : n ? { value: void 0, done: true } : new Promise((a, r) => i.push({ resolve: a, reject: r })).then((a) => a ? { value: a, done: false } : { value: void 0, done: true }), return: async () => (this.abort(), { value: void 0, done: true }) };
    }
    toReadableStream() {
      return new kl(this[Symbol.asyncIterator].bind(this), this.controller).toReadableStream();
    }
  }
  return e;
})();
class f6 extends ae {
  create(A, t) {
    const { user_profile_id: i, workspace_id: n, ...s } = A;
    return this._client.post("/v1/messages/batches", { body: s, ...t, headers: QA([{ ...i != null ? { "anthropic-user-profile-id": i } : void 0, ...n != null ? { "anthropic-workspace-id": n } : void 0 }, t?.headers]), __span: X(this._client, "anthropic.messages.batches.create", t, { route: "/v1/messages/batches", attributes: { "anthropic.message.batch.request_count": s.requests?.length }, createdIDAttribute: "anthropic.message.batch.id" }) });
  }
  retrieve(A, t = {}, i) {
    const { workspace_id: n } = t ?? {};
    return this._client.get(pA`/v1/messages/batches/${A}`, { ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.messages.batches.retrieve", i, { route: "/v1/messages/batches/{message_batch_id}", attributes: { "anthropic.message.batch.id": A } }) });
  }
  list(A = {}, t) {
    const { workspace_id: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/messages/batches", Aa, { query: n, ...t, headers: QA([{ ...i != null ? { "anthropic-workspace-id": i } : void 0 }, t?.headers]), __span: X(this._client, "anthropic.messages.batches.list", t, { route: "/v1/messages/batches", queryParams: ["after_id", "before_id", "limit"] }) });
  }
  delete(A, t = {}, i) {
    const { workspace_id: n } = t ?? {};
    return this._client.delete(pA`/v1/messages/batches/${A}`, { ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.messages.batches.delete", i, { route: "/v1/messages/batches/{message_batch_id}", attributes: { "anthropic.message.batch.id": A } }) });
  }
  cancel(A, t = {}, i) {
    const { workspace_id: n } = t ?? {};
    return this._client.post(pA`/v1/messages/batches/${A}/cancel`, { ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.messages.batches.cancel", i, { route: "/v1/messages/batches/{message_batch_id}/cancel", attributes: { "anthropic.message.batch.id": A } }) });
  }
  async results(A, t = {}, i) {
    const n = await this.retrieve(A, t, i);
    if (!n.results_url) throw new Ue(`No batch \`results_url\`; Has it finished processing? ${n.processing_status} - ${n.id}`);
    const { workspace_id: s } = t ?? {};
    return this._client.get(n.results_url, { ...i, headers: QA([{ Accept: "application/binary", ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), stream: true, __binaryResponse: true, __span: X(this._client, "anthropic.messages.batches.results", i, { route: "/v1/messages/batches/{message_batch_id}/results", attributes: { "anthropic.message.batch.id": A } }) })._thenUnwrap((a, r) => k9.fromResponse(r.response, r.controller));
  }
}
var aj = (() => {
  class e extends ve {
  }
  return e._errorName = "AvailableToolsLimitExceededError", e;
})(), oj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionBlockAmbiguousError", e;
})(), rj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionBlockMisplacedError", e;
})(), gj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionContentMismatchError", e;
})(), lj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionIncompleteTurnError", e;
})(), Ij = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionNothingToSummarizeError", e;
})(), cj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionSignatureInvalidError", e;
})(), Cj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionTooManyToolReferencesError", e;
})(), uj = (() => {
  class e extends ve {
  }
  return e._errorName = "CompactionToolChangesMismatchError", e;
})(), Bj = (() => {
  class e extends ve {
  }
  return e._errorName = "ImageDimensionsTooLargeError", e;
})(), Ej = (() => {
  class e extends ve {
  }
  return e._errorName = "ThreadAlreadyContinuedError", e;
})(), Qj = (() => {
  class e extends ve {
  }
  return e._errorName = "ThreadContinueInFlightError", e;
})(), dj = (() => {
  class e extends ve {
  }
  return e._errorName = "ThreadFingerprintMismatchError", e;
})(), hj = (() => {
  class e extends ve {
  }
  return e._errorName = "ThreadUnsupportedRequestError", e;
})(), fj = (() => {
  class e extends ve {
  }
  return e._errorName = "ToolNameConflictError", e;
})(), mj = (() => {
  class e extends ve {
  }
  return e._errorName = "ToolReferenceUnresolvedError", e;
})(), pj = (() => {
  class e extends _l {
  }
  return e._errorName = "ThreadNotFoundError", e;
})(), wj = (() => {
  class e extends LU {
  }
  return e._errorName = "CompactionUnavailableError", e;
})(), m6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.batches = new f6(this._client);
    }
    create(t, i) {
      const { user_profile_id: n, workspace_id: s, ...a } = t;
      a.model in JD && console.warn(`The model '${a.model}' is deprecated and will reach end-of-life on ${JD[a.model]}
Please migrate to a newer model. Visit https://docs.anthropic.com/en/docs/resources/model-deprecations for more information.`), R9.includes(a.model) && a.thinking && a.thinking.type === "enabled" && console.warn(`Using Claude with ${a.model} and 'thinking.type=enabled' is deprecated. Use 'thinking.type=adaptive' instead which results in better model performance in our testing: https://platform.claude.com/docs/en/build-with-claude/adaptive-thinking`);
      let r = i?.timeout ?? this._client._options.timeout;
      if (!a.stream && r == null) {
        const B = v9[a.model] ?? void 0;
        r = this._client.calculateNonstreamingTimeout(a.max_tokens, B);
      }
      const g = { body: a, timeout: r ?? 6e5, ...i, headers: V9(t, i), stream: t.stream ?? false }, I = this._client._tracer && X(this._client, "anthropic.messages.create", i, gS(this._client, g));
      ZX(this._client, I, a);
      const C = this._client.post("/v1/messages", { ...g, __span: I });
      return I ? C._thenUnwrap((B) => (qX(this._client, I, a, B), B)) : C;
    }
    parse(t, i) {
      return this.create(t, i).then((n) => z9(n, t, { logger: this._client.logger ?? console }));
    }
    stream(t, i) {
      const n = t;
      return YQA.createMessage(this, n, i, { logger: this._client.logger ?? console, client: this._client });
    }
    countTokens(t, i) {
      const { user_profile_id: n, workspace_id: s, ...a } = t, r = { body: a, ...i, headers: QA([{ ...n != null ? { "anthropic-user-profile-id": n } : void 0, ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]) };
      return this._client.post("/v1/messages/count_tokens", { ...r, __span: X(this._client, "anthropic.messages.count_tokens", i, { route: "/v1/messages/count_tokens", request: r }) });
    }
  }
  return e.AvailableToolsLimitExceededError = aj, e.CompactionBlockAmbiguousError = oj, e.CompactionBlockMisplacedError = rj, e.CompactionContentMismatchError = gj, e.CompactionIncompleteTurnError = lj, e.CompactionNothingToSummarizeError = Ij, e.CompactionSignatureInvalidError = cj, e.CompactionTooManyToolReferencesError = Cj, e.CompactionToolChangesMismatchError = uj, e.ImageDimensionsTooLargeError = Bj, e.ThreadAlreadyContinuedError = Ej, e.ThreadContinueInFlightError = Qj, e.ThreadFingerprintMismatchError = dj, e.ThreadUnsupportedRequestError = hj, e.ToolNameConflictError = fj, e.ToolReferenceUnresolvedError = mj, e.ThreadNotFoundError = pj, e.CompactionUnavailableError = wj, e.Batches = f6, e;
})(), yj = (() => {
  class e extends ve {
  }
  return e._errorName = "OrgAPIKeyLimitExceededError", e;
})(), Dj = (() => {
  class e extends ve {
  }
  return e._errorName = "WorkspaceAPIKeyLimitExceededError", e;
})(), p6 = (() => {
  class e extends ae {
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/api_keys/${t}`, { ...i, __span: X(this._client, "anthropic.organization.api_keys.retrieve", i, { route: "/v1/organizations/api_keys/{api_key_id}", attributes: { "anthropic.organization.api_key.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/api_keys/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.api_keys.update", n, { route: "/v1/organizations/api_keys/{api_key_id}", attributes: { "anthropic.organization.api_key.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/api_keys", Aa, { query: t, ...i, __span: X(this._client, "anthropic.organization.api_keys.list", i, { route: "/v1/organizations/api_keys", queryParams: ["after_id", "before_id", "created_by_user_id", "limit", "status", "workspace_id"] }) });
    }
  }
  return e.OrgAPIKeyLimitExceededError = yj, e.WorkspaceAPIKeyLimitExceededError = Dj, e;
})(), bj = (() => {
  class e extends ve {
  }
  return e._errorName = "ExternalKeyInWorkspacePolicyError", e;
})(), Sj = (() => {
  class e extends ve {
  }
  return e._errorName = "ExternalKeyValidationFailedError", e;
})(), Mj = (() => {
  class e extends ve {
  }
  return e._errorName = "ExternalKeyValidationTimedOutError", e;
})(), Lj = (() => {
  class e extends Io {
  }
  return e._errorName = "ExternalKeyChangedError", e;
})(), w6 = (() => {
  class e extends ae {
    create(t, i) {
      return this._client.post("/v1/organizations/external_keys", { body: t, ...i, __span: X(this._client, "anthropic.organization.external_keys.create", i, { route: "/v1/organizations/external_keys", createdIDAttribute: "anthropic.organization.external_key.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/external_keys/${t}`, { ...i, __span: X(this._client, "anthropic.organization.external_keys.retrieve", i, { route: "/v1/organizations/external_keys/{external_key_id}", attributes: { "anthropic.organization.external_key.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/external_keys/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.external_keys.update", n, { route: "/v1/organizations/external_keys/{external_key_id}", attributes: { "anthropic.organization.external_key.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/external_keys", Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.external_keys.list", i, { route: "/v1/organizations/external_keys", queryParams: ["limit", "page"] }) });
    }
    delete(t, i) {
      return this._client.delete(pA`/v1/organizations/external_keys/${t}`, { ...i, __span: X(this._client, "anthropic.organization.external_keys.delete", i, { route: "/v1/organizations/external_keys/{external_key_id}", attributes: { "anthropic.organization.external_key.id": t } }) });
    }
    validate(t, i) {
      return this._client.post(pA`/v1/organizations/external_keys/${t}/validate`, { ...i, __span: X(this._client, "anthropic.organization.external_keys.validate", i, { route: "/v1/organizations/external_keys/{external_key_id}/validate", attributes: { "anthropic.organization.external_key.id": t } }) });
    }
  }
  return e.ExternalKeyInWorkspacePolicyError = bj, e.ExternalKeyValidationFailedError = Sj, e.ExternalKeyValidationTimedOutError = Mj, e.ExternalKeyChangedError = Lj, e;
})(), Nj = (() => {
  class e extends ve {
  }
  return e._errorName = "AlreadyMemberError", e;
})(), kj = (() => {
  class e extends ve {
  }
  return e._errorName = "CannotInviteEmailsWithUnverifiedDomainsError", e;
})(), vj = (() => {
  class e extends ve {
  }
  return e._errorName = "EmailDomainNotAllowedError", e;
})(), Rj = (() => {
  class e extends ve {
  }
  return e._errorName = "InviteAlreadyExistsError", e;
})(), y6 = (() => {
  class e extends ae {
    create(t, i) {
      return this._client.post("/v1/organizations/invites", { body: t, ...i, __span: X(this._client, "anthropic.organization.invites.create", i, { route: "/v1/organizations/invites", createdIDAttribute: "anthropic.organization.invite.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/invites/${t}`, { ...i, __span: X(this._client, "anthropic.organization.invites.retrieve", i, { route: "/v1/organizations/invites/{invite_id}", attributes: { "anthropic.organization.invite.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/invites", Aa, { query: t, ...i, __span: X(this._client, "anthropic.organization.invites.list", i, { route: "/v1/organizations/invites", queryParams: ["after_id", "before_id", "email", "limit", "roles", "statuses"] }) });
    }
    delete(t, i) {
      return this._client.delete(pA`/v1/organizations/invites/${t}`, { ...i, __span: X(this._client, "anthropic.organization.invites.delete", i, { route: "/v1/organizations/invites/{invite_id}", attributes: { "anthropic.organization.invite.id": t } }) });
    }
  }
  return e.AlreadyMemberError = Nj, e.CannotInviteEmailsWithUnverifiedDomainsError = kj, e.EmailDomainNotAllowedError = vj, e.InviteAlreadyExistsError = Rj, e;
})();
class D6 extends ae {
  retrieve(A) {
    return this._client.get("/v1/organizations/compliance_settings", { ...A, __span: X(this._client, "anthropic.organization.compliance_settings.retrieve", A, { route: "/v1/organizations/compliance_settings" }) });
  }
  update(A, t) {
    return this._client.post("/v1/organizations/compliance_settings", { body: A, ...t, __span: X(this._client, "anthropic.organization.compliance_settings.update", t, { route: "/v1/organizations/compliance_settings" }) });
  }
}
let b6 = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/rate_limits", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.rate_limits.list", t, { route: "/v1/organizations/rate_limits", queryParams: ["group_type", "limit", "model", "page"] }) });
  }
};
var Fj = (() => {
  class e extends ve {
  }
  return e._errorName = "CannotRemoveLastMemberError", e;
})(), S6 = (() => {
  class e extends ae {
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/users/${t}`, { ...i, __span: X(this._client, "anthropic.organization.users.retrieve", i, { route: "/v1/organizations/users/{user_id}", attributes: { "anthropic.organization.user.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/users/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.users.update", n, { route: "/v1/organizations/users/{user_id}", attributes: { "anthropic.organization.user.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/users", Aa, { query: t, ...i, __span: X(this._client, "anthropic.organization.users.list", i, { route: "/v1/organizations/users", queryParams: ["after_id", "before_id", "email", "limit", "roles"] }) });
    }
    remove(t, i) {
      return this._client.delete(pA`/v1/organizations/users/${t}`, { ...i, __span: X(this._client, "anthropic.organization.users.remove", i, { route: "/v1/organizations/users/{user_id}", attributes: { "anthropic.organization.user.id": t } }) });
    }
  }
  return e.CannotRemoveLastMemberError = Fj, e;
})();
class M6 extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/artifacts", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.artifacts.list", t, { route: "/v1/organizations/analytics/artifacts", queryParams: ["date", "filter", "group_by", "limit", "page"] }) });
  }
}
class L6 extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/connectors", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.connectors.list", t, { route: "/v1/organizations/analytics/connectors", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["filter"] }) });
  }
}
class N6 extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/plugins", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.plugins.list", t, { route: "/v1/organizations/analytics/plugins", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["filter"] }) });
  }
}
let k6 = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/skills", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.skills.list", t, { route: "/v1/organizations/analytics/skills", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["filter"] }) });
  }
};
class v6 extends ae {
  list(A, t) {
    return this._client.getAPIList("/v1/organizations/analytics/summaries", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.summaries.list", t, { route: "/v1/organizations/analytics/summaries", queryParams: ["ending_date", "filter", "limit", "page", "starting_date"] }) });
  }
}
let R6 = class extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/users", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.users.list", t, { route: "/v1/organizations/analytics/users", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"], contentQueryParams: ["page"] }) });
  }
};
class F6 extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/analytics/apps/chat/projects", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.analytics.apps.chat.projects.list", t, { route: "/v1/organizations/analytics/apps/chat/projects", queryParams: ["date", "ending_date", "filter", "group_by", "limit", "order", "order_by", "page", "starting_date"] }) });
  }
}
var x6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.projects = new F6(this._client);
    }
  }
  return e.Projects = F6, e;
})(), G6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.chat = new x6(this._client);
    }
  }
  return e.Chat = x6, e;
})(), U6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.summaries = new v6(this._client), this.users = new R6(this._client), this.apps = new G6(this._client), this.connectors = new L6(this._client), this.plugins = new N6(this._client), this.skills = new k6(this._client), this.artifacts = new M6(this._client);
    }
  }
  return e.Summaries = v6, e.Users = R6, e.Apps = G6, e.Connectors = L6, e.Plugins = N6, e.Skills = k6, e.Artifacts = M6, e;
})();
class j6 extends ae {
  create(A, t) {
    return this._client.post("/v1/organizations/federation_issuers", { body: A, ...t, __span: X(this._client, "anthropic.organization.federation.issuers.create", t, { route: "/v1/organizations/federation_issuers", createdIDAttribute: "anthropic.organization.federation_issuer.id" }) });
  }
  retrieve(A, t) {
    return this._client.get(pA`/v1/organizations/federation_issuers/${A}`, { ...t, __span: X(this._client, "anthropic.organization.federation.issuers.retrieve", t, { route: "/v1/organizations/federation_issuers/{federation_issuer_id}", attributes: { "anthropic.organization.federation_issuer.id": A } }) });
  }
  update(A, t, i) {
    return this._client.post(pA`/v1/organizations/federation_issuers/${A}`, { body: t, ...i, __span: X(this._client, "anthropic.organization.federation.issuers.update", i, { route: "/v1/organizations/federation_issuers/{federation_issuer_id}", attributes: { "anthropic.organization.federation_issuer.id": A } }) });
  }
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/federation_issuers", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.federation.issuers.list", t, { route: "/v1/organizations/federation_issuers", queryParams: ["include_archived", "limit", "page"] }) });
  }
  archive(A, t) {
    return this._client.post(pA`/v1/organizations/federation_issuers/${A}/archive`, { ...t, __span: X(this._client, "anthropic.organization.federation.issuers.archive", t, { route: "/v1/organizations/federation_issuers/{federation_issuer_id}/archive", attributes: { "anthropic.organization.federation_issuer.id": A } }) });
  }
}
let J6 = class extends ae {
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/federation_rules/${A}/workspaces`, Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.federation.rules.workspaces.list", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/workspaces", queryParams: ["limit", "page"], attributes: { "anthropic.organization.federation_rule.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/federation_rules/${A}/workspaces`, { body: t, ...i, __span: X(this._client, "anthropic.organization.federation.rules.workspaces.add", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/workspaces", attributes: { "anthropic.organization.federation_rule.id": A }, createdIDAttribute: "anthropic.organization.federation_rule.workspace.id", createdIDField: "workspace_id" }) });
  }
  remove(A, t, i) {
    const { federation_rule_id: n } = t;
    return this._client.delete(pA`/v1/organizations/federation_rules/${n}/workspaces/${A}`, { ...i, __span: X(this._client, "anthropic.organization.federation.rules.workspaces.remove", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/workspaces/{workspace_id}", attributes: { "anthropic.organization.federation_rule.id": n, "anthropic.organization.federation_rule.workspace.id": A } }) });
  }
};
var Y6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.workspaces = new J6(this._client);
    }
    create(t, i) {
      return this._client.post("/v1/organizations/federation_rules", { body: t, ...i, __span: X(this._client, "anthropic.organization.federation.rules.create", i, { route: "/v1/organizations/federation_rules", createdIDAttribute: "anthropic.organization.federation_rule.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/federation_rules/${t}`, { ...i, __span: X(this._client, "anthropic.organization.federation.rules.retrieve", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}", attributes: { "anthropic.organization.federation_rule.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/federation_rules/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.federation.rules.update", n, { route: "/v1/organizations/federation_rules/{federation_rule_id}", attributes: { "anthropic.organization.federation_rule.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/federation_rules", Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.federation.rules.list", i, { route: "/v1/organizations/federation_rules", queryParams: ["include_archived", "issuer_id", "limit", "page"] }) });
    }
    archive(t, i) {
      return this._client.post(pA`/v1/organizations/federation_rules/${t}/archive`, { ...i, __span: X(this._client, "anthropic.organization.federation.rules.archive", i, { route: "/v1/organizations/federation_rules/{federation_rule_id}/archive", attributes: { "anthropic.organization.federation_rule.id": t } }) });
    }
  }
  return e.Workspaces = J6, e;
})(), T6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.issuers = new j6(this._client), this.rules = new Y6(this._client);
    }
  }
  return e.Issuers = j6, e.Rules = Y6, e;
})();
let O6 = class extends ae {
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/rbac_groups/${A}/members`, Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.rbac_groups.members.list", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}/members", queryParams: ["limit", "page"], attributes: { "anthropic.organization.rbac_group.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/rbac_groups/${A}/members`, { body: t, ...i, __span: X(this._client, "anthropic.organization.rbac_groups.members.add", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}/members", attributes: { "anthropic.organization.rbac_group.id": A }, createdIDAttribute: "anthropic.organization.rbac_group.member.id", createdIDField: "user_id" }) });
  }
  remove(A, t, i) {
    const { rbac_group_id: n } = t;
    return this._client.delete(pA`/v1/organizations/rbac_groups/${n}/members/${A}`, { ...i, __span: X(this._client, "anthropic.organization.rbac_groups.members.remove", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}/members/{user_id}", attributes: { "anthropic.organization.rbac_group.id": n, "anthropic.organization.rbac_group.member.id": A } }) });
  }
};
var xj = (() => {
  class e extends ve {
  }
  return e._errorName = "RBACGroupGrantsOwnerAccessError", e;
})(), Gj = (() => {
  class e extends ve {
  }
  return e._errorName = "RBACGroupOwnerAccessUnconfirmedError", e;
})(), H6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.members = new O6(this._client);
    }
    create(t, i) {
      return this._client.post("/v1/organizations/rbac_groups", { body: t, ...i, __span: X(this._client, "anthropic.organization.rbac_groups.create", i, { route: "/v1/organizations/rbac_groups", createdIDAttribute: "anthropic.organization.rbac_group.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/rbac_groups/${t}`, { ...i, __span: X(this._client, "anthropic.organization.rbac_groups.retrieve", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.rbac_group.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/rbac_groups/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.rbac_groups.update", n, { route: "/v1/organizations/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.rbac_group.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/rbac_groups", Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.rbac_groups.list", i, { route: "/v1/organizations/rbac_groups", queryParams: ["limit", "page"] }) });
    }
    delete(t, i) {
      return this._client.delete(pA`/v1/organizations/rbac_groups/${t}`, { ...i, __span: X(this._client, "anthropic.organization.rbac_groups.delete", i, { route: "/v1/organizations/rbac_groups/{rbac_group_id}", attributes: { "anthropic.organization.rbac_group.id": t } }) });
    }
  }
  return e.RBACGroupGrantsOwnerAccessError = xj, e.RBACGroupOwnerAccessUnconfirmedError = Gj, e.Members = O6, e;
})();
class _6 extends ae {
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/rbac_roles/${A}/permissions`, Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.rbac_roles.permissions.list", i, { route: "/v1/organizations/rbac_roles/{rbac_role_id}/permissions", queryParams: ["limit", "page"], attributes: { "anthropic.organization.rbac_role.id": A } }) });
  }
}
var W6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.permissions = new _6(this._client);
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/rbac_roles/${t}`, { ...i, __span: X(this._client, "anthropic.organization.rbac_roles.retrieve", i, { route: "/v1/organizations/rbac_roles/{rbac_role_id}", attributes: { "anthropic.organization.rbac_role.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/rbac_roles", Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.rbac_roles.list", i, { route: "/v1/organizations/rbac_roles", queryParams: ["limit", "page"] }) });
    }
  }
  return e.Permissions = _6, e;
})();
let K6 = class extends ae {
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/service_accounts/${A}/workspaces`, Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.service_accounts.workspaces.list", i, { route: "/v1/organizations/service_accounts/{service_account_id}/workspaces", queryParams: ["limit", "page"], attributes: { "anthropic.organization.service_account.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/service_accounts/${A}/workspaces`, { body: t, ...i, __span: X(this._client, "anthropic.organization.service_accounts.workspaces.add", i, { route: "/v1/organizations/service_accounts/{service_account_id}/workspaces", attributes: { "anthropic.organization.service_account.id": A }, createdIDAttribute: "anthropic.organization.service_account.workspace.id", createdIDField: "workspace_id" }) });
  }
  remove(A, t, i) {
    const { service_account_id: n } = t;
    return this._client.delete(pA`/v1/organizations/service_accounts/${n}/workspaces/${A}`, { ...i, __span: X(this._client, "anthropic.organization.service_accounts.workspaces.remove", i, { route: "/v1/organizations/service_accounts/{service_account_id}/workspaces/{workspace_id}", attributes: { "anthropic.organization.service_account.id": n, "anthropic.organization.service_account.workspace.id": A } }) });
  }
};
var Z6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.workspaces = new K6(this._client);
    }
    create(t, i) {
      return this._client.post("/v1/organizations/service_accounts", { body: t, ...i, __span: X(this._client, "anthropic.organization.service_accounts.create", i, { route: "/v1/organizations/service_accounts", createdIDAttribute: "anthropic.organization.service_account.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/service_accounts/${t}`, { ...i, __span: X(this._client, "anthropic.organization.service_accounts.retrieve", i, { route: "/v1/organizations/service_accounts/{service_account_id}", attributes: { "anthropic.organization.service_account.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/service_accounts/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.service_accounts.update", n, { route: "/v1/organizations/service_accounts/{service_account_id}", attributes: { "anthropic.organization.service_account.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/service_accounts", Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.service_accounts.list", i, { route: "/v1/organizations/service_accounts", queryParams: ["include_archived", "limit", "page"] }) });
    }
    archive(t, i) {
      return this._client.post(pA`/v1/organizations/service_accounts/${t}/archive`, { ...i, __span: X(this._client, "anthropic.organization.service_accounts.archive", i, { route: "/v1/organizations/service_accounts/{service_account_id}/archive", attributes: { "anthropic.organization.service_account.id": t } }) });
    }
  }
  return e.Workspaces = K6, e;
})();
class q6 extends ae {
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/spend_limits/effective", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.spend_limits.effective.list", t, { route: "/v1/organizations/spend_limits/effective", queryParams: ["limit", "page", "period", "user_ids"] }) });
  }
}
class V6 extends ae {
  retrieve(A, t) {
    return this._client.get(pA`/v1/organizations/spend_limit_increase_requests/${A}`, { ...t, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.retrieve", t, { route: "/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}", attributes: { "anthropic.organization.spend_limit_increase_request.id": A } }) });
  }
  list(A = {}, t) {
    return this._client.getAPIList("/v1/organizations/spend_limit_increase_requests", Se, { query: A, ...t, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.list", t, { route: "/v1/organizations/spend_limit_increase_requests", queryParams: ["actor_ids", "limit", "page", "status"] }) });
  }
  approve(A, t, i) {
    return this._client.post(pA`/v1/organizations/spend_limit_increase_requests/${A}/approve`, { body: t, ...i, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.approve", i, { route: "/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}/approve", attributes: { "anthropic.organization.spend_limit_increase_request.id": A } }) });
  }
  deny(A, t, i) {
    return this._client.post(pA`/v1/organizations/spend_limit_increase_requests/${A}/deny`, { body: t, ...i, __span: X(this._client, "anthropic.organization.spend_limits.increase_requests.deny", i, { route: "/v1/organizations/spend_limit_increase_requests/{spend_limit_increase_request_id}/deny", attributes: { "anthropic.organization.spend_limit_increase_request.id": A } }) });
  }
}
var P6 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.effective = new q6(this._client), this.increaseRequests = new V6(this._client);
    }
  }
  return e.Effective = q6, e.IncreaseRequests = V6, e;
})();
class z6 extends ae {
  retrieve(A, t, i) {
    const { workspace_id: n } = t;
    return this._client.get(pA`/v1/organizations/workspaces/${n}/members/${A}`, { ...i, __span: X(this._client, "anthropic.organization.workspaces.members.retrieve", i, { route: "/v1/organizations/workspaces/{workspace_id}/members/{user_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.member.id": A } }) });
  }
  update(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${n}/members/${A}`, { body: s, ...i, __span: X(this._client, "anthropic.organization.workspaces.members.update", i, { route: "/v1/organizations/workspaces/{workspace_id}/members/{user_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.member.id": A } }) });
  }
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/workspaces/${A}/members`, Aa, { query: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.members.list", i, { route: "/v1/organizations/workspaces/{workspace_id}/members", queryParams: ["after_id", "before_id", "limit"], attributes: { "anthropic.organization.workspace.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/workspaces/${A}/members`, { body: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.members.add", i, { route: "/v1/organizations/workspaces/{workspace_id}/members", attributes: { "anthropic.organization.workspace.id": A }, createdIDAttribute: "anthropic.organization.workspace.member.id", createdIDField: "user_id" }) });
  }
  remove(A, t, i) {
    const { workspace_id: n } = t;
    return this._client.delete(pA`/v1/organizations/workspaces/${n}/members/${A}`, { ...i, __span: X(this._client, "anthropic.organization.workspaces.members.remove", i, { route: "/v1/organizations/workspaces/{workspace_id}/members/{user_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.member.id": A } }) });
  }
}
class X6 extends ae {
  update(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${n}/rate_limits/${A}`, { body: s, ...i, __span: X(this._client, "anthropic.organization.workspaces.rate_limits.update", i, { route: "/v1/organizations/workspaces/{workspace_id}/rate_limits/{rate_limit_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.rate_limit.id": A } }) });
  }
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/workspaces/${A}/rate_limits`, Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.rate_limits.list", i, { route: "/v1/organizations/workspaces/{workspace_id}/rate_limits", queryParams: ["group_type", "include_inherited", "limit", "page"], attributes: { "anthropic.organization.workspace.id": A } }) });
  }
}
class $6 extends ae {
  retrieve(A, t, i) {
    const { workspace_id: n } = t;
    return this._client.get(pA`/v1/organizations/workspaces/${n}/service_accounts/${A}`, { ...i, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.retrieve", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts/{service_account_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.service_account.id": A } }) });
  }
  update(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/organizations/workspaces/${n}/service_accounts/${A}`, { body: s, ...i, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.update", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts/{service_account_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.service_account.id": A } }) });
  }
  list(A, t = {}, i) {
    return this._client.getAPIList(pA`/v1/organizations/workspaces/${A}/service_accounts`, Se, { query: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.list", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts", queryParams: ["limit", "page"], attributes: { "anthropic.organization.workspace.id": A } }) });
  }
  add(A, t, i) {
    return this._client.post(pA`/v1/organizations/workspaces/${A}/service_accounts`, { body: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.add", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts", attributes: { "anthropic.organization.workspace.id": A }, createdIDAttribute: "anthropic.organization.workspace.service_account.id", createdIDField: "service_account_id" }) });
  }
  remove(A, t, i) {
    const { workspace_id: n } = t;
    return this._client.delete(pA`/v1/organizations/workspaces/${n}/service_accounts/${A}`, { ...i, __span: X(this._client, "anthropic.organization.workspaces.service_accounts.remove", i, { route: "/v1/organizations/workspaces/{workspace_id}/service_accounts/{service_account_id}", attributes: { "anthropic.organization.workspace.id": n, "anthropic.organization.workspace.service_account.id": A } }) });
  }
}
var Uj = (() => {
  class e extends ve {
  }
  return e._errorName = "KeyProfileMismatchError", e;
})(), jj = (() => {
  class e extends ve {
  }
  return e._errorName = "StorageProfileMismatchError", e;
})(), Jj = (() => {
  class e extends ve {
  }
  return e._errorName = "WorkspaceMemberLimitExceededError", e;
})(), Yj = (() => {
  class e extends ve {
  }
  return e._errorName = "WorkspacePolicyViolationError", e;
})(), Tj = (() => {
  class e extends Io {
  }
  return e._errorName = "StorageAttachedDuringArchiveError", e;
})(), Oj = (() => {
  class e extends Qc {
  }
  return e._errorName = "WorkspaceCreatedIncompleteError", e;
})(), A3 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.rateLimits = new X6(this._client), this.members = new z6(this._client), this.serviceAccounts = new $6(this._client);
    }
    create(t, i) {
      return this._client.post("/v1/organizations/workspaces", { body: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.create", i, { route: "/v1/organizations/workspaces", createdIDAttribute: "anthropic.organization.workspace.id" }) });
    }
    retrieve(t, i) {
      return this._client.get(pA`/v1/organizations/workspaces/${t}`, { ...i, __span: X(this._client, "anthropic.organization.workspaces.retrieve", i, { route: "/v1/organizations/workspaces/{workspace_id}", attributes: { "anthropic.organization.workspace.id": t } }) });
    }
    update(t, i, n) {
      return this._client.post(pA`/v1/organizations/workspaces/${t}`, { body: i, ...n, __span: X(this._client, "anthropic.organization.workspaces.update", n, { route: "/v1/organizations/workspaces/{workspace_id}", attributes: { "anthropic.organization.workspace.id": t } }) });
    }
    list(t = {}, i) {
      return this._client.getAPIList("/v1/organizations/workspaces", Aa, { query: t, ...i, __span: X(this._client, "anthropic.organization.workspaces.list", i, { route: "/v1/organizations/workspaces", queryParams: ["after_id", "before_id", "ids", "include_archived", "include_default", "limit"] }) });
    }
    archive(t, i) {
      return this._client.post(pA`/v1/organizations/workspaces/${t}/archive`, { ...i, __span: X(this._client, "anthropic.organization.workspaces.archive", i, { route: "/v1/organizations/workspaces/{workspace_id}/archive", attributes: { "anthropic.organization.workspace.id": t } }) });
    }
  }
  return e.KeyProfileMismatchError = Uj, e.StorageProfileMismatchError = jj, e.WorkspaceMemberLimitExceededError = Jj, e.WorkspacePolicyViolationError = Yj, e.StorageAttachedDuringArchiveError = Tj, e.WorkspaceCreatedIncompleteError = Oj, e.RateLimits = X6, e.Members = z6, e.ServiceAccounts = $6, e;
})(), Hj = (() => {
  class e extends ve {
  }
  return e._errorName = "OrgMemberLimitExceededError", e;
})(), _j = (() => {
  class e extends _l {
  }
  return e._errorName = "RBACRoleNotFoundError", e;
})(), Wj = (() => {
  class e extends Io {
  }
  return e._errorName = "ConcurrentMembershipChangeError", e;
})(), Kj = (() => {
  class e extends Qc {
  }
  return e._errorName = "ChangeOutcomeUnknownError", e;
})(), e3 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.apiKeys = new p6(this._client), this.externalKeys = new w6(this._client), this.federation = new T6(this._client), this.invites = new y6(this._client), this.serviceAccounts = new Z6(this._client), this.users = new S6(this._client), this.workspaces = new A3(this._client), this.rateLimits = new b6(this._client), this.complianceSettings = new D6(this._client), this.analytics = new U6(this._client), this.spendLimits = new P6(this._client), this.rbacGroups = new H6(this._client), this.rbacRoles = new W6(this._client);
    }
    retrieve(t) {
      return this._client.get("/v1/organizations/me", { ...t, __span: X(this._client, "anthropic.organization.retrieve", t, { route: "/v1/organizations/me" }) });
    }
  }
  return e.OrgMemberLimitExceededError = Hj, e.RBACRoleNotFoundError = _j, e.ConcurrentMembershipChangeError = Wj, e.ChangeOutcomeUnknownError = Kj, e.APIKeys = p6, e.OrgAPIKeyLimitExceededError = yj, e.WorkspaceAPIKeyLimitExceededError = Dj, e.ExternalKeys = w6, e.ExternalKeyInWorkspacePolicyError = bj, e.ExternalKeyValidationFailedError = Sj, e.ExternalKeyValidationTimedOutError = Mj, e.ExternalKeyChangedError = Lj, e.Federation = T6, e.Invites = y6, e.AlreadyMemberError = Nj, e.CannotInviteEmailsWithUnverifiedDomainsError = kj, e.EmailDomainNotAllowedError = vj, e.InviteAlreadyExistsError = Rj, e.ServiceAccounts = Z6, e.Users = S6, e.CannotRemoveLastMemberError = Fj, e.Workspaces = A3, e.KeyProfileMismatchError = Uj, e.StorageProfileMismatchError = jj, e.WorkspaceMemberLimitExceededError = Jj, e.WorkspacePolicyViolationError = Yj, e.StorageAttachedDuringArchiveError = Tj, e.WorkspaceCreatedIncompleteError = Oj, e.RateLimits = b6, e.ComplianceSettings = D6, e.Analytics = U6, e.SpendLimits = P6, e.RBACGroups = H6, e.RBACGroupGrantsOwnerAccessError = xj, e.RBACGroupOwnerAccessUnconfirmedError = Gj, e.RBACRoles = W6, e;
})();
class t3 extends ae {
  create(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/skills/${A}/versions`, Wl({ body: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.skills.versions.create", i, { route: "/v1/skills/{skill_id}/versions", attributes: { "anthropic.skill.id": A }, createdIDAttribute: "anthropic.skill.version.id" }) }, this._client, false));
  }
  retrieve(A, t, i) {
    const { skill_id: n, workspace_id: s } = t;
    return this._client.get(pA`/v1/skills/${n}/versions/${A}`, { ...i, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.skills.versions.retrieve", i, { route: "/v1/skills/{skill_id}/versions/{version}", attributes: { "anthropic.skill.id": n, "anthropic.skill.version.id": A } }) });
  }
  list(A, t = {}, i) {
    const { workspace_id: n, ...s } = t ?? {};
    return this._client.getAPIList(pA`/v1/skills/${A}/versions`, Se, { query: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.skills.versions.list", i, { route: "/v1/skills/{skill_id}/versions", queryParams: ["limit", "page"], attributes: { "anthropic.skill.id": A } }) });
  }
  delete(A, t, i) {
    const { skill_id: n, workspace_id: s } = t;
    return this._client.delete(pA`/v1/skills/${n}/versions/${A}`, { ...i, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.skills.versions.delete", i, { route: "/v1/skills/{skill_id}/versions/{version}", attributes: { "anthropic.skill.id": n, "anthropic.skill.version.id": A } }) });
  }
}
var Zj = (() => {
  class e extends Io {
  }
  return e._errorName = "SkillReadBlockedUndecryptableError", e;
})(), i3 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.versions = new t3(this._client);
    }
    create(t, i) {
      const { workspace_id: n, ...s } = t;
      return this._client.post("/v1/skills", Wl({ body: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.skills.create", i, { route: "/v1/skills", createdIDAttribute: "anthropic.skill.id" }) }, this._client, false));
    }
    retrieve(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.get(pA`/v1/skills/${t}`, { ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.skills.retrieve", n, { route: "/v1/skills/{skill_id}", attributes: { "anthropic.skill.id": t } }) });
    }
    list(t = {}, i) {
      const { workspace_id: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/skills", Se, { query: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.skills.list", i, { route: "/v1/skills", queryParams: ["limit", "page", "source"] }) });
    }
    delete(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.delete(pA`/v1/skills/${t}`, { ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.skills.delete", n, { route: "/v1/skills/{skill_id}", attributes: { "anthropic.skill.id": t } }) });
    }
  }
  return e.SkillReadBlockedUndecryptableError = Zj, e.Versions = t3, e;
})();
class n3 extends ae {
  create(A, t, i) {
    const { workspace_id: n, ...s } = t;
    return this._client.post(pA`/v1/user_profiles/${A}/action_urls`, { body: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.user_profiles.action_urls.create", i, { route: "/v1/user_profiles/{user_profile_id}/action_urls", attributes: { "anthropic.user_profile.id": A } }) });
  }
}
var qj = (() => {
  class e extends ve {
  }
  return e._errorName = "UserProfileNotFoundError", e;
})(), Vj = (() => {
  class e extends ve {
  }
  return e._errorName = "UserProfileRequiredError", e;
})(), Pj = (() => {
  class e extends Rs {
  }
  return e._errorName = "UserProfileBillingNotAuthorizedError", e;
})(), zj = (() => {
  class e extends Rs {
  }
  return e._errorName = "UserProfileNotBillableError", e;
})(), s3 = (() => {
  class e extends ae {
    constructor() {
      super(...arguments), this.actionURLs = new n3(this._client);
    }
    create(t, i) {
      const { workspace_id: n, ...s } = t;
      return this._client.post("/v1/user_profiles", { body: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.user_profiles.create", i, { route: "/v1/user_profiles", createdIDAttribute: "anthropic.user_profile.id" }) });
    }
    retrieve(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.get(pA`/v1/user_profiles/${t}`, { ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.user_profiles.retrieve", n, { route: "/v1/user_profiles/{user_profile_id}", attributes: { "anthropic.user_profile.id": t } }) });
    }
    update(t, i, n) {
      const { workspace_id: s, ...a } = i;
      return this._client.post(pA`/v1/user_profiles/${t}`, { body: a, ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.user_profiles.update", n, { route: "/v1/user_profiles/{user_profile_id}", attributes: { "anthropic.user_profile.id": t } }) });
    }
    list(t = {}, i) {
      const { workspace_id: n, ...s } = t ?? {};
      return this._client.getAPIList("/v1/user_profiles", Se, { query: s, ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.user_profiles.list", i, { route: "/v1/user_profiles", queryParams: ["enforcement_status", "limit", "order", "order_by", "page"] }) });
    }
    delete(t, i = {}, n) {
      const { workspace_id: s } = i ?? {};
      return this._client.delete(pA`/v1/user_profiles/${t}`, { ...n, headers: QA([{ ...s != null ? { "anthropic-workspace-id": s } : void 0 }, n?.headers]), __span: X(this._client, "anthropic.user_profiles.delete", n, { route: "/v1/user_profiles/{user_profile_id}", attributes: { "anthropic.user_profile.id": t } }) });
    }
  }
  return e.UserProfileNotFoundError = qj, e.UserProfileRequiredError = Vj, e.UserProfileBillingNotAuthorizedError = Pj, e.UserProfileNotBillableError = zj, e.ActionURLs = n3, e;
})();
const TQA = /* @__PURE__ */ new Map([["400 already_member", Nj], ["400 approval_required", X2], ["400 available_tools_limit_exceeded", aj], ["400 bundle_attachment_not_supported", R2], ["400 bundle_on_call", F2], ["400 cannot_invite_emails_with_unverified_domains", kj], ["400 cannot_remove_last_member", Fj], ["400 cannot_sign_out_primary_owner", p2], ["400 cannot_sign_out_self", w2], ["400 claude_code_key_creator_not_member", i9], ["400 claude_code_version_too_old", n9], ["400 cmek_feature_unsupported", M2], ["400 cmek_key_disabled", s9], ["400 cmek_key_network_blocked", a9], ["400 compaction_block_ambiguous", oj], ["400 compaction_block_misplaced", rj], ["400 compaction_content_mismatch", gj], ["400 compaction_incomplete_turn", lj], ["400 compaction_nothing_to_summarize", Ij], ["400 compaction_signature_invalid", cj], ["400 compaction_too_many_tool_references", Cj], ["400 compaction_tool_changes_mismatch", uj], ["400 email_domain_not_allowed", vj], ["400 environment_archived", A2], ["400 external_key_in_workspace_policy", bj], ["400 external_key_validation_failed", Sj], ["400 external_key_validation_timed_out", Mj], ["400 external_storage_in_use", g2], ["400 external_storage_in_workspace_policy", l2], ["400 external_storage_not_available", I2], ["400 file_not_downloadable", VU], ["400 grant_required", c2], ["400 human_review_not_available", $2], ["400 human_review_on_with_external_storage", V2], ["400 image_dimensions_too_large", Bj], ["400 invalid_config_type_change", e2], ["400 invalid_metadata", t2], ["400 invalid_storage_arn", C2], ["400 invite_already_exists", Rj], ["400 key_profile_mismatch", Uj], ["400 org_api_key_limit_exceeded", yj], ["400 org_member_limit_exceeded", Hj], ["400 organization_not_eligible", Aj], ["400 organization_not_enrolled_in_beta", ij], ["400 organization_on_hold", o9], ["400 organization_type_not_supported", r9], ["400 parent_organization_required", g9], ["400 provider_not_allowed", u2], ["400 rbac_group_grants_owner_access", xj], ["400 rbac_group_order_limit_exceeded", L2], ["400 rbac_group_owner_access_unconfirmed", Gj], ["400 request_body_encoding_invalid", l9], ["400 request_body_encoding_unsupported", I9], ["400 request_body_timeout", nj], ["400 scan_failed", O2], ["400 settings_document_limit_exceeded", N2], ["400 settings_history_limit_exceeded", k2], ["400 slack_channel_set_up_settings_refused", x2], ["400 storage_attach_limit_reached", B2], ["400 storage_not_attachable", E2], ["400 storage_profile_mismatch", jj], ["400 storage_profile_still_required", Q2], ["400 storage_quota_exceeded", PU], ["400 storage_verification_failed", d2], ["400 thread_already_continued", Ej], ["400 thread_continue_in_flight", Qj], ["400 thread_fingerprint_mismatch", dj], ["400 thread_unsupported_request", hj], ["400 tool_name_conflict", fj], ["400 tool_reference_unresolved", mj], ["400 transcripts_storage_required", P2], ["400 unsupported_charset", sj], ["400 unsupported_region", h2], ["400 user_profile_not_found", qj], ["400 user_profile_required", Vj], ["400 workspace_api_key_limit_exceeded", Dj], ["400 workspace_human_review_disabled", c9], ["400 workspace_member_limit_exceeded", Jj], ["400 workspace_policy_violation", Yj], ["402 linked_organization_billing_unavailable", C9], ["402 linked_organization_spend_limit_reached", u9], ["403 api_key_scope_missing", G2], ["403 cannot_sign_out_managed_member", y2], ["403 cannot_sign_out_membership_admin", D2], ["403 cannot_sign_out_owner", b2], ["403 cannot_sign_out_privileged_member", S2], ["403 claude_tag_writes_not_enabled", U2], ["403 compliance_configuration_restricted", j2], ["403 environment_create_disabled", i2], ["403 environment_update_disabled", n2], ["403 organization_level_scoped_api_key_required", J2], ["403 sandbox_egress_restricted", B9], ["403 spend_limits_admin_api_writes_not_enabled", q2], ["403 user_profile_billing_not_authorized", Pj], ["403 user_profile_not_billable", zj], ["404 environment_not_found", s2], ["404 file_expired", zU], ["404 rbac_group_managed_settings_not_found", v2], ["404 rbac_group_not_found", Z2], ["404 rbac_role_not_found", _j], ["404 slack_channel_set_up_environment_not_found", Y2], ["404 thread_not_found", pj], ["409 concurrent_membership_change", Wj], ["409 external_key_changed", Lj], ["409 plugin_name_taken", H2], ["409 scan_pending", _2], ["409 skill_name_taken", W2], ["409 skill_read_blocked_undecryptable", Zj], ["409 slack_channel_set_up_settings_conflict", T2], ["409 storage_already_registered", f2], ["409 storage_attached_during_archive", Tj], ["409 storage_changed_concurrently", m2], ["409 workspace_changed_concurrently", z2], ["412 heartbeat_precondition_failed", $U], ["413 request_body_too_large_after_decoding", E9], ["429 contract_spend_limit_reached", Q9], ["429 enforced_spend_limit_reached", d9], ["429 ramp_limit_exceeded", h9], ["503 authorization_check_unavailable", ej], ["503 change_outcome_unknown", Kj], ["503 cmek_context_unavailable", f9], ["503 cmek_key_unreachable", m9], ["503 registration_pending", K2], ["503 workspace_created_incomplete", Oj], ["529 compaction_unavailable", wj]]), OQA = "urn:ietf:params:oauth:grant-type:jwt-bearer", HQA = "refresh_token", X9 = "/v1/oauth/token", TD = "oauth-2025-04-20", _QA = "oidc-federation-2026-04-01", WQA = 120, Xj = 30, KQA = 5, a3 = 1 << 20;
function $9(e) {
  if (!e) return;
  let A;
  try {
    A = new URL(e);
  } catch (i) {
    throw new Ui(`Invalid token endpoint base URL "${e}": ${i}`);
  }
  if (A.protocol === "https:") return;
  const t = A.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!(A.protocol === "http:" && (t === "localhost" || t === "127.0.0.1" || t === "::1"))) throw new Ui(`Refusing to send credential over non-https token endpoint "${e}"`);
}
async function A7(e, A) {
  const t = await qQA(e);
  let i;
  try {
    i = JSON.parse(t);
  } catch {
    throw new Ui(`Token endpoint returned non-JSON response (status ${e.status})`, e.status, vo(t), A);
  }
  if (!i.access_token) throw new Ui(`Token endpoint response missing access_token: ${JSON.stringify(vo(i))}`, e.status, vo(i), A);
  if (i.token_type && i.token_type.toLowerCase() !== "bearer") throw new Ui(`Token endpoint response: unsupported token_type "${i.token_type}" (want Bearer)`, e.status, vo(i), A);
  return i;
}
const ev = 2e3, ZQA = /* @__PURE__ */ new Set(["error", "error_description", "error_uri"]);
function vo(e) {
  if (e == null) return e;
  if (typeof e == "string") {
    let A;
    try {
      A = JSON.parse(e);
    } catch {
      return e.length <= ev ? e : e.slice(0, ev) + `... <${e.length - ev} more chars>`;
    }
    return JSON.stringify(vo(A));
  }
  if (typeof e == "object" && !Array.isArray(e)) {
    const A = {};
    for (const [t, i] of Object.entries(e)) ZQA.has(t) && (A[t] = i);
    return A;
  }
  return null;
}
async function e7(e, A = (t) => console.warn(`anthropic-sdk: ${t}`)) {
  if (typeof process > "u" || process.platform === "win32") return;
  const { fs: t } = await _i(async () => {
    const { fs: a } = await Promise.resolve().then(() => zl);
    return { fs: a };
  }, void 0, import.meta.url);
  let i = e, n;
  try {
    i = await t.promises.realpath(e), n = await t.promises.stat(i);
  } catch {
    return;
  }
  const s = n.mode & 511;
  if (s & 18) throw new Ui(`Credentials file at ${i} is group/world-writable (mode 0o${s.toString(8)}); this allows other local users to plant tokens. Run \`chmod 600 ${i}\`.`);
  if (s & 36) throw new Ui(`Credentials file at ${i} is group/world-readable (mode 0o${s.toString(8)}); run \`chmod 600 ${i}\` before retrying.`);
  typeof process.getuid == "function" && n.uid !== process.getuid() && A(`credentials file at ${i} is owned by uid ${n.uid} (current process uid ${process.getuid()}); verify this is intentional.`);
}
async function t7(e, A) {
  const { fs: t, path: i } = await _i(async () => {
    const { fs: a, path: r } = await Promise.resolve().then(() => zl);
    return { fs: a, path: r };
  }, void 0, import.meta.url), n = i.dirname(e);
  await t.promises.mkdir(n, { recursive: true, mode: 448 });
  const s = `${e}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    const a = await t.promises.open(s, "w", 384);
    try {
      await a.writeFile(JSON.stringify(A, null, 2)), await a.sync();
    } finally {
      await a.close();
    }
    await t.promises.rename(s, e);
  } catch (a) {
    throw await t.promises.unlink(s).catch(() => {
    }), a;
  }
  try {
    const a = await t.promises.open(n, "r");
    try {
      await a.sync();
    } finally {
      await a.close();
    }
  } catch {
  }
}
async function qQA(e) {
  if (!e.body) return "";
  const A = e.body.getReader(), t = [];
  let i = 0;
  for (; ; ) {
    const { done: s, value: a } = await A.read();
    if (s) break;
    if (i + a.length > a3) {
      const r = a3 - i;
      r > 0 && t.push(a.subarray(0, r)), await A.cancel();
      break;
    }
    t.push(a), i += a.length;
  }
  let n;
  if (t.length === 1) n = t[0];
  else {
    n = new Uint8Array(t.reduce((a, r) => a + r.length, 0));
    let s = 0;
    for (const a of t) n.set(a, s), s += a.length;
  }
  return new TextDecoder("utf-8").decode(n);
}
var Ui = (() => {
  class e extends Ue {
    constructor(t, i = null, n = null, s = null) {
      super(t), this.statusCode = i, this.body = n, this.requestId = s;
    }
  }
  return e._errorName = "WorkloadIdentityError", e;
})();
function MC() {
  return Math.floor(Date.now() / 1e3);
}
class VQA {
  constructor(A, t) {
    this.cached = null, this.pendingRefresh = null, this.nextForce = false, this.lastAdvisoryError = 0, this.provider = A, this.onAdvisoryRefreshError = t;
  }
  async getToken() {
    const A = this.nextForce;
    this.nextForce = false;
    const t = this.cached;
    if (A || t == null) return (await this.refresh(A)).token;
    if (t.expiresAt == null) return t.token;
    const i = t.expiresAt - MC();
    return i > WQA ? t.token : i > Xj ? (this.backgroundRefresh(), t.token) : (await this.refresh()).token;
  }
  invalidate() {
    this.cached = null, this.nextForce = true;
  }
  refresh(A = false) {
    return this.pendingRefresh && !A ? this.pendingRefresh : this.doRefresh(A);
  }
  backgroundRefresh() {
    this.pendingRefresh || MC() - this.lastAdvisoryError < KQA || this.doRefresh().catch((A) => {
      this.lastAdvisoryError = MC(), this.onAdvisoryRefreshError?.(A);
    });
  }
  doRefresh(A = false) {
    return this.pendingRefresh = this.provider(A ? { forceRefresh: true } : void 0).then((t) => (this.cached = t, this.pendingRefresh = null, t), (t) => {
      throw this.pendingRefresh = null, t;
    }), this.pendingRefresh;
  }
}
const i7 = "1.0", PQA = /^[A-Za-z0-9_.-]+$/;
function n7(e) {
  if (!e) throw new Error("profile name is empty");
  if (e === "." || e === "..") throw new Error(`profile name "${e}" is not allowed`);
  if (e.includes("/") || e.includes("\\")) throw new Error(`profile name "${e}" must not contain path separators`);
  if (!PQA.test(e)) throw new Error(`profile name "${e}" contains disallowed characters (allowed: letters, digits, '_', '.', '-')`);
}
const zQA = async (e) => {
  var A, t;
  const i = await $j();
  if (i === null) return null;
  const n = e == null && Jt("ANTHROPIC_PROFILE") != null;
  let s = null;
  if (e == null && !n) {
    const E = Jt("ANTHROPIC_ORGANIZATION_ID"), d = Jt("ANTHROPIC_IDENTITY_TOKEN_FILE"), f = Jt("ANTHROPIC_FEDERATION_RULE_ID");
    if (f && E && (s = { fromFile: false, config: { organization_id: E, workspace_id: Jt("ANTHROPIC_WORKSPACE_ID"), base_url: Jt("ANTHROPIC_BASE_URL"), authentication: { type: "oidc_federation", federation_rule_id: f, service_account_id: Jt("ANTHROPIC_SERVICE_ACCOUNT_ID"), identity_token: d ? { source: "file", path: d } : void 0, scope: Jt("ANTHROPIC_SCOPE") } } }, d || Jt("ANTHROPIC_IDENTITY_TOKEN"))) return s;
  }
  const a = e ?? await s7();
  if (a === null) return null;
  n7(a);
  const { fs: r, path: g } = await _i(async () => {
    const { fs: E, path: d } = await Promise.resolve().then(() => zl);
    return { fs: E, path: d };
  }, void 0, import.meta.url), I = g.join(i, "configs", `${a}.json`);
  let C;
  try {
    C = await r.promises.readFile(I, "utf-8");
  } catch (E) {
    if (E?.code !== "ENOENT") throw new Error(`failed to read config file ${I}: ${E}`);
    if (n) throw new Ue(`ANTHROPIC_PROFILE names the profile "${a}", but ${I} does not exist. Set ANTHROPIC_PROFILE to a profile that exists, or unset it.`, { cause: E });
    return s;
  }
  let B;
  try {
    B = JSON.parse(C);
  } catch (E) {
    throw new Error(`failed to parse config file ${I}: ${E}`);
  }
  if (!B.authentication) throw new Error(`config file ${I} is missing "authentication"`);
  const c = B.authentication.type;
  if (c !== "oidc_federation" && c !== "user_oauth") throw new Error(`authentication.type "${c}" is not a known authentication type`);
  if (B.organization_id ?? (B.organization_id = Jt("ANTHROPIC_ORGANIZATION_ID")), B.workspace_id ?? (B.workspace_id = Jt("ANTHROPIC_WORKSPACE_ID")), B.base_url ?? (B.base_url = Jt("ANTHROPIC_BASE_URL")), (A = B.authentication).scope ?? (A.scope = Jt("ANTHROPIC_SCOPE")), B.authentication.type === "oidc_federation") {
    if (!B.authentication.identity_token) {
      const E = Jt("ANTHROPIC_IDENTITY_TOKEN_FILE");
      E && (B.authentication.identity_token = { source: "file", path: E });
    }
    B.authentication.federation_rule_id || (B.authentication.federation_rule_id = Jt("ANTHROPIC_FEDERATION_RULE_ID") ?? ""), (t = B.authentication).service_account_id ?? (t.service_account_id = Jt("ANTHROPIC_SERVICE_ACCOUNT_ID"));
  }
  return { config: B, fromFile: true };
}, XQA = async (e, A) => {
  if (e?.authentication.credentials_path) return e.authentication.credentials_path;
  const t = await $j();
  if (!t) return null;
  const i = A ?? await s7();
  if (!i) return null;
  n7(i);
  const { path: n } = await _i(async () => {
    const { path: s } = await Promise.resolve().then(() => zl);
    return { path: s };
  }, void 0, import.meta.url);
  return n.join(t, "credentials", `${i}.json`);
}, $j = async () => {
  if (!$QA()) return null;
  const { path: e } = await _i(async () => {
    const { path: s } = await Promise.resolve().then(() => zl);
    return { path: s };
  }, void 0, import.meta.url), A = Jt("ANTHROPIC_CONFIG_DIR");
  if (A) return A;
  if (NU()["X-Stainless-OS"] === "Windows") {
    const s = Jt("APPDATA");
    if (s) return e.join(s, "Anthropic");
    const a = Jt("USERPROFILE");
    return a ? e.join(a, "AppData", "Roaming", "Anthropic") : null;
  }
  const i = Jt("XDG_CONFIG_HOME");
  if (i) return e.join(i, "anthropic");
  const n = Jt("HOME");
  return n ? e.join(n, ".config", "anthropic") : null;
}, $QA = () => {
  const e = NU()["X-Stainless-Runtime"];
  return e === "node" || e === "deno";
}, s7 = async () => {
  const e = await $j();
  if (!e) return null;
  const A = Jt("ANTHROPIC_PROFILE");
  if (A) return A;
  const { fs: t, path: i } = await _i(async () => {
    const { fs: s, path: a } = await Promise.resolve().then(() => zl);
    return { fs: s, path: a };
  }, void 0, import.meta.url), n = i.join(e, "active_config");
  try {
    return (await t.promises.readFile(n, "utf-8")).trim() || "default";
  } catch (s) {
    if (s?.code !== "ENOENT") throw new Error(`failed to read ${n}: ${s}`);
    return "default";
  }
};
function o3(e) {
  if (!e) throw new Ue("Identity token file path is empty");
  return async () => {
    const { fs: A } = await _i(async () => {
      const { fs: n } = await Promise.resolve().then(() => zl);
      return { fs: n };
    }, void 0, import.meta.url);
    let t;
    try {
      t = await A.promises.readFile(e, "utf-8");
    } catch (n) {
      throw new Ue(`Failed to read identity token file at ${e}: ${n}`);
    }
    const i = t.trim();
    if (!i) throw new Ue(`Identity token file at ${e} is empty`);
    return i;
  };
}
function AdA(e) {
  if (!e) throw new Ue("Identity token value is empty");
  return () => e;
}
function edA(e) {
  return async () => {
    $9(e.baseURL);
    const A = await e.identityTokenProvider();
    if (A.length > 16 * 1024) throw new Ui(`Identity token is ${Math.ceil(A.length / 1024)} KiB, exceeds the 16 KiB assertion limit`);
    const t = { grant_type: OQA, assertion: A, federation_rule_id: e.federationRuleId, organization_id: e.organizationId };
    e.serviceAccountId && (t.service_account_id = e.serviceAccountId), e.workspaceId && (t.workspace_id = e.workspaceId);
    const i = `${e.baseURL}${X9}`;
    let n;
    try {
      n = await e.fetch(i, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", "anthropic-beta": `${TD},${_QA}`, "User-Agent": e.userAgent || `anthropic-sdk-typescript/${Bl} oidcFederationProvider` }, body: JSON.stringify(t) });
    } catch (g) {
      throw new Ui(`Failed to reach token endpoint ${i}: ${g}`);
    }
    const s = n.headers.get("Request-Id");
    if (!n.ok) {
      const g = await n.text().catch(() => ""), I = vo(g);
      let C = "";
      throw n.status === 401 && (C = ` Ensure your federation rule matches your identity token. ${e.workspaceId ? "" : "If your federation rule is scoped to multiple workspaces, set the ANTHROPIC_WORKSPACE_ID environment variable, the 'workspace_id' config key, or the `workspaceId` option. "}View your authentication events in the Workload identity page of Claude Console for more details.`), new Ui(`Token exchange failed with status ${n.status}${s ? ` (request-id ${s})` : ""}: ${I}${C}`, n.status, I, s);
    }
    const a = await A7(n, s), r = Number(a.expires_in);
    if (!Number.isFinite(r)) throw new Ui(`Token endpoint response missing required fields: ${JSON.stringify(vo(a))}`, n.status, vo(a), s);
    return { token: a.access_token, expiresAt: MC() + r };
  };
}
function tdA(e) {
  return async (A) => {
    const { fs: t } = await _i(async () => {
      const { fs: m } = await Promise.resolve().then(() => zl);
      return { fs: m };
    }, void 0, import.meta.url);
    await e7(e.credentialsPath, e.onSafetyWarning);
    let i;
    try {
      i = await t.promises.readFile(e.credentialsPath, "utf-8");
    } catch (m) {
      throw new Ui(`Credentials file not found at ${e.credentialsPath}: ${m}`);
    }
    let n;
    try {
      n = JSON.parse(i);
    } catch (m) {
      throw new Ui(`Credentials file at ${e.credentialsPath} is not valid JSON: ${m}`);
    }
    const s = n.access_token;
    if (!s) throw new Ui(`Credentials file at ${e.credentialsPath} must include 'access_token'`);
    const a = n.expires_at;
    if (!A?.forceRefresh && (a == null || MC() < a - Xj)) return { token: s, expiresAt: a ?? null };
    const r = n.refresh_token;
    if (!e.clientId || !r) throw new Ui(`Access token at ${e.credentialsPath} has expired and no refresh is available (client_id ${e.clientId ? "set" : "empty"}, refresh_token ${r ? "set" : "empty"})`);
    $9(e.baseURL);
    const g = { grant_type: HQA, refresh_token: r, client_id: e.clientId }, I = `${e.baseURL}${X9}`;
    let C;
    try {
      C = await e.fetch(I, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", "anthropic-beta": TD, "User-Agent": e.userAgent || `anthropic-sdk-typescript/${Bl} userOAuthProvider` }, body: JSON.stringify(g) });
    } catch (m) {
      throw new Ui(`User OAuth refresh failed to reach token endpoint: ${m}`);
    }
    const B = C.headers.get("Request-Id");
    if (!C.ok) {
      const m = await C.text().catch(() => "");
      throw new Ui(`User OAuth refresh failed (HTTP ${C.status}): ${vo(m)}`, C.status, vo(m), B);
    }
    const c = await A7(C, B), E = Number(c.expires_in);
    if (!Number.isFinite(E)) throw new Ui(`User OAuth refresh response missing or invalid expires_in: ${JSON.stringify(vo(c))}`, C.status, vo(c), B);
    const d = MC() + E, f = c.refresh_token || r;
    return await t7(e.credentialsPath, { ...n, version: i7, type: "oauth_token", access_token: c.access_token, expires_at: d, refresh_token: f }), { token: c.access_token, expiresAt: d };
  };
}
function a7(e, A) {
  const t = e.authentication.credentials_path ?? null, i = (e.base_url || A.baseURL).replace(/\/+$/, ""), n = ndA(e, t, i, A), s = {};
  return e.workspace_id && e.authentication.type === "user_oauth" && (s["anthropic-workspace-id"] = e.workspace_id), { provider: n, extraHeaders: s, baseURL: e.base_url || void 0 };
}
async function idA(e, A) {
  const t = await zQA(A);
  if (!t) return null;
  const { config: i, fromFile: n } = t, s = i.authentication.credentials_path || !n ? i : { ...i, authentication: { ...i.authentication, credentials_path: await XQA(i, A) ?? void 0 } };
  return a7(s, e);
}
function ndA(e, A, t, i) {
  switch (e.authentication.type) {
    case "oidc_federation": {
      const n = e.authentication, s = sdA(n);
      if (!s) throw new Ui("oidc_federation config requires an identity token (set authentication.identity_token, ANTHROPIC_IDENTITY_TOKEN_FILE, or ANTHROPIC_IDENTITY_TOKEN)");
      if (!n.federation_rule_id) throw new Ui("oidc_federation config requires 'federation_rule_id'. Set it in authentication.federation_rule_id in your profile, or via ANTHROPIC_FEDERATION_RULE_ID (profile takes precedence).");
      if (!e.organization_id) throw new Ui("oidc_federation config requires organization_id (set ANTHROPIC_ORGANIZATION_ID or config.organization_id)");
      const a = edA({ identityTokenProvider: s, federationRuleId: n.federation_rule_id, organizationId: e.organization_id, serviceAccountId: n.service_account_id, workspaceId: e.workspace_id, baseURL: t, fetch: i.fetch, userAgent: i.userAgent });
      return A ? adA(a, A, i.onCacheWriteError, i.onSafetyWarning) : a;
    }
    case "user_oauth": {
      if (!A) throw new Ui("user_oauth config requires authentication.credentials_path (or load via a profile so it defaults to <config_dir>/credentials/<profile>.json)");
      return tdA({ credentialsPath: A, clientId: e.authentication.client_id, baseURL: t, fetch: i.fetch, userAgent: i.userAgent, onSafetyWarning: i.onSafetyWarning });
    }
    default: {
      const n = e.authentication.type;
      throw new Ui(`authentication.type "${n}" is not a known authentication type`);
    }
  }
}
function sdA(e) {
  if (e.identity_token) {
    const i = e.identity_token.source;
    if (i !== "file") throw new Ui(`identity_token.source "${i}" is not supported by this SDK version (only "file")`);
    if (!e.identity_token.path) throw new Ui('identity_token.source "file" requires a non-empty path');
    return o3(e.identity_token.path);
  }
  const A = Jt("ANTHROPIC_IDENTITY_TOKEN_FILE");
  if (A) return o3(A);
  const t = Jt("ANTHROPIC_IDENTITY_TOKEN");
  return t ? AdA(t) : null;
}
function adA(e, A, t, i) {
  return async (n) => {
    const { fs: s } = await _i(async () => {
      const { fs: g } = await Promise.resolve().then(() => zl);
      return { fs: g };
    }, void 0, import.meta.url);
    await e7(A, i);
    let a;
    try {
      const g = await s.promises.readFile(A, "utf-8");
      a = JSON.parse(g);
      const I = a?.access_token;
      if (I && !n?.forceRefresh) {
        const C = a?.expires_at;
        if (C == null || MC() < C - Xj) return { token: I, expiresAt: C ?? null };
      }
    } catch (g) {
      g?.code !== "ENOENT" && !(g instanceof SyntaxError) && t?.(g);
    }
    const r = await e(n);
    try {
      await t7(A, { ...a ?? {}, version: i7, type: "oauth_token", access_token: r.token, expires_at: r.expiresAt });
    } catch (g) {
      t?.(g);
    }
    return r;
  };
}
const o7 = /* @__PURE__ */ new WeakSet();
function r7(e) {
  return typeof e == "object" && e !== null && o7.has(e);
}
function odA(e) {
  const A = /* @__PURE__ */ new Set();
  for (; typeof e == "object" && e !== null && !A.has(e); ) {
    if (A.add(e), r7(e) || xC(e) || e instanceof YE || e instanceof hCA) return true;
    e = e.cause;
  }
  return false;
}
function r3(e, A, t, i) {
  return async (n, s = {}) => {
    if (A.length === 0) return e.call(void 0, n, s);
    const a = s.headers instanceof Headers ? s.headers : new Headers(s.headers), r = await gdA(e, A, t, i)({ ...s, headers: a, url: typeof n == "string" ? n : n instanceof URL ? n.href : n.url });
    if (r.bodyUsed || r.body?.locked) throw new Ue("middleware consumed the response body; use response.clone() to inspect it, or return new Response(body, response) to consume and replace it");
    return r;
  };
}
function rdA(e, A) {
  const t = /* @__PURE__ */ new WeakMap();
  return { options: e, logger: A ? jt(A) : bX(), parse(i) {
    if (e?.stream && i.ok) return g3(i, e, A);
    let n = t.get(i);
    return n || (n = g3(i, e, A), t.set(i, n)), n;
  } };
}
async function g3(e, A, t) {
  if (e.bodyUsed || e.body?.locked) throw new Ue("cannot ctx.parse() a response whose body was already consumed; call ctx.parse() instead of reading the body, or read via response.clone()");
  if (A?.stream && e.ok) return kl.fromSSEResponse(e.clone(), new AbortController(), t);
  if (e.status === 204) return null;
  if (A?.__binaryResponse) return e;
  const n = e.headers.get("content-type")?.split(";")[0]?.trim();
  return n?.includes("application/json") || n?.endsWith("+json") ? e.headers.get("content-length") === "0" ? void 0 : oS(await e.clone().json(), e) : await e.clone().text();
}
function gdA(e, A, t, i) {
  let n = async ({ url: a, ...r }) => {
    try {
      return await e.call(void 0, a, r);
    } catch (g) {
      const I = nf(g);
      throw o7.add(I), I;
    }
  };
  const s = rdA(t, i);
  for (let a = A.length - 1; a >= 0; a--) {
    const r = A[a], g = n;
    n = async (I) => r(I, g, s);
  }
  return n;
}
const g7 = (e) => e != null && typeof e == "object" && typeof e.size == "number" && typeof e.type == "string" && typeof e.text == "function" && typeof e.slice == "function" && typeof e.arrayBuffer == "function", ldA = (e) => e != null && typeof e == "object" && typeof e.name == "string" && typeof e.lastModified == "number" && g7(e), IdA = (e) => e != null && typeof e == "object" && typeof e.url == "string" && typeof e.blob == "function";
async function cdA(e, A, t) {
  if (JX(), e = await e, A || (A = e instanceof File ? e.name : qy(e, true)), ldA(e)) return e instanceof File && A == null && t == null ? e : pE([await e.arrayBuffer()], A ?? e.name, { type: e.type, lastModified: e.lastModified, ...t });
  if (IdA(e)) {
    const n = await e.blob();
    return A || (A = new URL(e.url).pathname.split(/[\\/]/).pop()), pE(await vF(n), A, t);
  }
  const i = await vF(e);
  if (!t?.type) {
    const n = i.find((s) => typeof s == "object" && "type" in s && s.type);
    typeof n == "string" && (t = { ...t, type: n });
  }
  return pE(i, A, t);
}
async function vF(e) {
  let A = [];
  if (typeof e == "string" || ArrayBuffer.isView(e) || e instanceof ArrayBuffer) A.push(e);
  else if (g7(e)) A.push(e instanceof Blob ? e : await e.arrayBuffer());
  else if (HU(e)) for await (const t of e) A.push(...await vF(t));
  else {
    const t = e?.constructor?.name;
    throw new Error(`Unexpected data type: ${typeof e}${t ? `; constructor: ${t}` : ""}${CdA(e)}`);
  }
  return A;
}
function CdA(e) {
  return typeof e != "object" || e === null ? "" : `; props: [${Object.getOwnPropertyNames(e).map((t) => `"${t}"`).join(", ")}]`;
}
class l3 extends ae {
  retrieve(A, t = {}, i) {
    const { workspace_id: n } = t ?? {};
    return this._client.get(pA`/v1/models/${A}`, { ...i, headers: QA([{ ...n != null ? { "anthropic-workspace-id": n } : void 0 }, i?.headers]), __span: X(this._client, "anthropic.models.retrieve", i, { route: "/v1/models/{model_id}", attributes: { "anthropic.model.id": A } }) });
  }
  list(A = {}, t) {
    const { workspace_id: i, ...n } = A ?? {};
    return this._client.getAPIList("/v1/models", Aa, { query: n, ...t, headers: QA([{ ...i != null ? { "anthropic-workspace-id": i } : void 0 }, t?.headers]), __span: X(this._client, "anthropic.models.list", t, { route: "/v1/models", queryParams: ["after_id", "before_id", "lifecycle", "limit"] }) });
  }
}
var tv, iv, Ow, SB, IC, I3;
let c3 = false;
var udA = (() => {
  class e {
    get credentials() {
      return this._authState.provider;
    }
    get openTelemetry() {
      return U(this, IC, "f");
    }
    _instrumentationScope() {
      return { version: Bl };
    }
    constructor({ baseURL: t = Jt("ANTHROPIC_BASE_URL"), apiKey: i, authToken: n, webhookKey: s = Jt("ANTHROPIC_WEBHOOK_SIGNING_KEY") ?? null, ...a } = {}) {
      tv.add(this), this._requestAuthFlags = /* @__PURE__ */ new WeakMap(), Ow.set(this, void 0), SB.set(this, void 0), IC.set(this, void 0), this._genAIProviderName = "anthropic", this._supportsMessageThreads = false;
      const r = { apiKey: i, authToken: n, ...a }, g = gB.filter((m) => r[m] != null);
      if (g.length > 1) {
        const m = (p) => p.map((y) => `\`${y}\``).join(", ");
        throw new TypeError(`Pass at most one of ${m(gB)}. Received ${m(g)}.`);
      }
      const [I] = g, C = I != null ? null : { apiKey: i === void 0 ? Jt("ANTHROPIC_API_KEY") : void 0, authToken: n === void 0 ? Jt("ANTHROPIC_AUTH_TOKEN") : void 0 }, B = I != null ? { type: I, value: r[I] } : C?.apiKey != null ? { type: "apiKey", value: C.apiKey } : C?.authToken != null ? { type: "authToken", value: C.authToken } : { type: "defaultChain" }, c = { apiKey: B.type === "apiKey" ? B.value : null, authToken: B.type === "authToken" ? B.value : null, webhookKey: s, ...a, baseURL: t || "https://api.anthropic.com" };
      if (!c.dangerouslyAllowBrowser && yCA()) throw new Ue(`It looks like you're running in a browser-like environment.

This is disabled by default, as it risks exposing your secret API credentials to attackers.
If you understand the risks and have appropriate mitigations in place,
you can set the \`dangerouslyAllowBrowser\` option to \`true\`, e.g.,

new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
`);
      this.baseURL = c.baseURL, this._baseURLIsExplicit = a.__baseURLIsExplicit ?? !!t, this.timeout = c.timeout ?? iv.DEFAULT_TIMEOUT, this.logger = c.logger ?? console, this.logLevel = xD, this.logLevel = dF(c.logLevel, "ClientOptions.logLevel", jt(this)) ?? dF(Jt("ANTHROPIC_LOG"), "process.env['ANTHROPIC_LOG']", jt(this)) ?? xD, C?.apiKey != null && C.authToken != null && !c3 && (c3 = true, jt(this).warn("Anthropic: ANTHROPIC_API_KEY and ANTHROPIC_AUTH_TOKEN are both set. Using ANTHROPIC_API_KEY.")), this.fetchOptions = c.fetchOptions, this.maxRetries = Qk("maxRetries", c.maxRetries ?? 2);
      const E = this._instrumentationScope();
      jA(this, IC, aBA(c.openTelemetry)), c.openTelemetry = U(this, IC, "f"), this._tracer = bi(this, () => rBA(U(this, IC, "f"), E.version, E.platform)), this.fetch = c.fetch ?? kCA(), jA(this, Ow, FCA), this.middleware = [...c.middleware ?? []];
      const d = Jt("ANTHROPIC_CUSTOM_HEADERS");
      if (d) {
        const m = {};
        for (const p of d.split(`
`)) {
          const y = p.indexOf(":");
          y >= 0 && (m[p.substring(0, y).trim()] = p.substring(y + 1).trim());
        }
        c.defaultHeaders = c.defaultHeaders instanceof Headers || Array.isArray(c.defaultHeaders) ? QA([m, c.defaultHeaders]) : { ...m, ...c.defaultHeaders };
      }
      const f = a.__auth;
      if (delete c.__auth, delete c.__baseURLIsExplicit, this._options = c, this.apiKey = typeof c.apiKey == "string" ? c.apiKey : null, jA(this, SB, typeof c.apiKey == "function" ? c.apiKey : null), this.authToken = c.authToken ?? null, this.webhookKey = s, f) this._authState = f, !this._baseURLIsExplicit && f.baseURL && (this.baseURL = f.baseURL);
      else switch (this._authState = { provider: null, tokenCache: null, resolution: null, error: null, extraHeaders: {} }, B.type) {
        case "apiKey":
        case "authToken":
          break;
        case "credentials":
          this._authState.provider = B.value, this._authState.tokenCache = this._makeTokenCache(B.value);
          break;
        case "config": {
          const m = a7(B.value, this._credentialResolverOptions());
          this._authState.provider = m.provider, this._authState.tokenCache = this._makeTokenCache(m.provider), this._authState.extraHeaders = m.extraHeaders, this._applyCredentialBaseURL(m.baseURL);
          break;
        }
        case "profile":
          this._authState.resolution = this._resolveDefaultCredentials(B.value);
          break;
        case "defaultChain":
          this._shouldResolveDefaultCredentials() && (this._authState.resolution = this._resolveDefaultCredentials());
          break;
      }
    }
    _shouldResolveDefaultCredentials() {
      return true;
    }
    _applyCredentialBaseURL(t) {
      if (!t) return;
      const i = t.replace(/\/+$/, "");
      this._authState.baseURL = i, this._baseURLIsExplicit || (this.baseURL = i);
    }
    _credentialResolverOptions() {
      return { baseURL: this.baseURL, fetch: this._credentialsFetch(), userAgent: this.getUserAgent(), onCacheWriteError: (t) => {
        jt(this).debug("credential cache write failed (best-effort)", t);
      }, onSafetyWarning: (t) => {
        jt(this).warn(t);
      } };
    }
    _credentialsFetch() {
      return r3(this.fetch, this.middleware, void 0, this);
    }
    _makeTokenCache(t) {
      return new VQA(t, (i) => {
        jt(this).debug("advisory token refresh failed; serving cached token", i);
      });
    }
    withOptions(t) {
      t = { ...t };
      for (const a of gB) t[a] === void 0 && delete t[a];
      const i = gB.some((a) => a in t), n = gB.some((a) => t[a] != null), s = { ...this._options, ...this._baseURLIsExplicit ? { baseURL: this.baseURL } : {}, maxRetries: this.maxRetries, timeout: this.timeout, logger: this.logger, logLevel: this.logLevel, fetch: this.fetch, fetchOptions: this.fetchOptions, middleware: this.middleware, apiKey: this.apiKey ?? U(this, SB, "f"), authToken: this.authToken, webhookKey: this.webhookKey, ...n ? Object.fromEntries(gB.map((a) => [a, null])) : {}, ...t, openTelemetry: t.openTelemetry ?? U(this, IC, "f"), __auth: i ? void 0 : this._authState, __baseURLIsExplicit: "baseURL" in t ? true : this._baseURLIsExplicit };
      return new this.constructor(s);
    }
    async _resolveDefaultCredentials(t) {
      try {
        const i = await idA(this._credentialResolverOptions(), t);
        if (i) this._authState.provider = i.provider, this._authState.tokenCache = this._makeTokenCache(i.provider), this._authState.extraHeaders = i.extraHeaders, this._applyCredentialBaseURL(i.baseURL);
        else if (t != null) throw new Ue(`Profile "${t}" could not be resolved (no <config_dir>/configs/${t}.json found).`);
      } catch (i) {
        this._authState.error = i;
      } finally {
        this._authState.resolution = null;
      }
    }
    defaultQuery() {
      return this._options.defaultQuery;
    }
    validateHeaders({ values: t, nulls: i }) {
      if (!(t.get("x-api-key") || t.get("authorization"))) {
        if (this._authState.error) throw this._authState.error;
        if (!(this._authState.tokenCache || this._authState.resolution) && !(this.apiKey && t.get("authorization")) && !i.has("authorization") && !(this.authToken && t.get("authorization")) && !i.has("authorization")) throw new Error('Could not resolve authentication method. Expected one of apiKey, authToken, credentials, config, or profile to be set. Or for the "Authorization" header to be explicitly omitted');
      }
    }
    _authFlags(t) {
      let i = this._requestAuthFlags.get(t);
      return i || (i = { usedTokenCache: false, didRefreshFor401: false }, this._requestAuthFlags.set(t, i)), i;
    }
    async authHeaders(t) {
      if (this._authState.resolution && await this._authState.resolution, !this._authState.error) {
        if (U(this, SB, "f") && this.apiKey == null) {
          let i;
          try {
            i = await U(this, SB, "f").call(this);
          } catch (n) {
            throw new Ue(`The \`apiKey\` function failed: ${nf(n).message}`, { cause: n });
          }
          if (!i) throw new Ue(`The \`apiKey\` function must return a non-empty string. It returned ${JSON.stringify(i)}.`);
          return QA([{ Authorization: `Bearer ${i}` }]);
        }
        if (this._authState.tokenCache && this.apiKey == null) {
          const i = await this._authState.tokenCache.getToken();
          return this._authFlags(t).usedTokenCache = true, QA([{ Authorization: `Bearer ${i}` }]);
        }
        return QA([await this.bearerAuth(t), await this.apiKeyAuth(t)]);
      }
    }
    async apiKeyAuth(t) {
      if (this.apiKey != null) return QA([{ Authorization: `Bearer ${this.apiKey}` }]);
    }
    async bearerAuth(t) {
      if (this.authToken != null) return QA([{ Authorization: `Bearer ${this.authToken}` }]);
    }
    stringifyQuery(t) {
      return SBA(t);
    }
    getUserAgent() {
      return `Anthropic/JS ${Bl}`;
    }
    makeStatusError(t, i, n, s) {
      const r = (i ?? {}).error?.details?.error_code, g = typeof r == "string" ? TQA.get(`${t} ${r}`) : void 0;
      return g ? new g(t, i, n, s) : Gi.generate(t, i, n, s);
    }
    buildURL(t, i, n) {
      const s = !U(this, tv, "m", I3).call(this) && n || this.baseURL, a = pCA(t) ? new URL(t) : new URL(s + (s.endsWith("/") && t.startsWith("/") ? t.slice(1) : t)), r = this.defaultQuery(), g = Object.fromEntries(a.searchParams);
      return (!DW(r) || !DW(g)) && (i = { ...g, ...r, ...i }), typeof i == "object" && i && !Array.isArray(i) && (a.search = this.stringifyQuery(i)), a.toString();
    }
    _calculateNonstreamingTimeout(t) {
      if (3600 * t / 128e3 > 600) throw new Ue("Streaming is required for operations that may take longer than 10 minutes. See https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript#streaming-responses for more details");
      return 600 * 1e3;
    }
    async prepareOptions(t) {
    }
    async prepareRequest(t, { url: i, options: n }) {
      if (this._authState.tokenCache && this.apiKey == null) {
        const s = t.headers instanceof Headers ? t.headers : new Headers(t.headers);
        for (const [r, g] of Object.entries(this._authState.extraHeaders)) s.has(r) || s.set(r, g);
        const a = s.get("anthropic-beta")?.split(",").map((r) => r.trim());
        a?.includes(TD) || s.set("anthropic-beta", [...a ?? [], TD].join(",")), t.headers = s;
      }
    }
    backendMiddleware() {
      return [];
    }
    get(t, i) {
      return this.methodRequest("get", t, i);
    }
    post(t, i) {
      return this.methodRequest("post", t, i);
    }
    patch(t, i) {
      return this.methodRequest("patch", t, i);
    }
    put(t, i) {
      return this.methodRequest("put", t, i);
    }
    delete(t, i) {
      return this.methodRequest("delete", t, i);
    }
    methodRequest(t, i, n) {
      return this.request(Promise.resolve(n).then((s) => ({ method: t, path: i, ...s })));
    }
    request(t, i = null) {
      return this._tracer ? new Gf(this, this.makeTracedRequest(t, i)) : new Gf(this, this.makeRequest(t, i, void 0));
    }
    async makeTracedRequest(t, i) {
      const n = await t, s = n.__span?.span;
      if (!s) return this.makeRequest(n, i, void 0);
      try {
        return await to.with(eu.setSpan(to.active(), s), () => this.makeRequest(n, i, void 0, s));
      } catch (a) {
        const r = { status: "error", options: n, error: a };
        throw bi(this, () => af(s, r)), a;
      }
    }
    async makeRequest(t, i, n, s) {
      const a = await t;
      let r = Qk("maxRetries", a.maxRetries ?? this.maxRetries);
      this.isStreamBody(a.body) && (r = 0), i == null && (i = r, this._requestAuthFlags.delete(a)), await this.prepareOptions(a);
      const { req: g, url: I, timeout: C } = await this.buildRequest(a, { retryCount: r - i }), B = "log_" + (Math.random() * (1 << 24) | 0).toString(16).padStart(6, "0"), c = n === void 0 ? "" : `, retryOf: ${n}`;
      s && this.openTelemetry.propagation && (g.headers = bi(this, () => EBA(s, g.headers)) ?? g.headers);
      const E = Date.now();
      if (a.signal?.aborted) throw new $a();
      const d = new AbortController(), f = await this.fetchWithTimeout(I, g, C, d, a, { requestLogID: B, retryOfRequestLogID: n }).catch(nf), m = Date.now();
      if (f instanceof globalThis.Error) {
        SC(d);
        const S = `retrying, ${i} attempts remaining`;
        if (a.signal?.aborted) throw new $a();
        const b = xC(f) || /timed? ?out/i.test(String(f) + ("cause" in f ? String(f.cause) : "")), L = this.middleware.length > 0 || !!a.middleware?.length || this.backendMiddleware().length > 0;
        if (L && !b && !odA(f)) throw jt(this).info(`[${B}] middleware error (not retryable)`), HI(jt(this), `[${B}] middleware error (not retryable)`, { retryOfRequestLogID: n, url: I, durationMs: m - E, message: f.message }), f;
        if (i) return jt(this).info(`[${B}] connection ${b ? "timed out" : "failed"} - ${S}`), HI(jt(this), `[${B}] connection ${b ? "timed out" : "failed"} (${S})`, { retryOfRequestLogID: n, url: I, durationMs: m - E, message: f.message }), this.retryRequest(a, i, n ?? B, s);
        throw jt(this).info(`[${B}] connection ${b ? "timed out" : "failed"} - error; no more retries left`), HI(jt(this), `[${B}] connection ${b ? "timed out" : "failed"} (error; no more retries left)`, { retryOfRequestLogID: n, url: I, durationMs: m - E, message: f.message }), b ? new uF() : L && !r7(f) ? f : new YE({ cause: f });
      }
      const p = [...f.headers.entries()].filter(([S]) => S === "request-id" || S === "anthropic-workspace-id").map(([S, b]) => ", " + S + ": " + JSON.stringify(b)).join(""), y = `[${B}${c}${p}] ${g.method} ${I} ${f.ok ? "succeeded" : "failed"} with status ${f.status} in ${m - E}ms`;
      if (!f.ok) {
        const S = await this.shouldRetry(f, a);
        if (i && S) {
          const Y = `retrying, ${i} attempts remaining`;
          return await RCA(f.body), SC(d), jt(this).info(`${y} - ${Y}`), HI(jt(this), `[${B}] response error (${Y})`, { retryOfRequestLogID: n, url: f.url, status: f.status, headers: f.headers, durationMs: m - E }), this.retryRequest(a, i, n ?? B, s, f.headers);
        }
        const b = S ? "error; no more retries left" : "error; not retryable";
        jt(this).info(`${y} - ${b}`);
        const L = await f.text().catch((Y) => nf(Y).message), x = oX(L), J = x ? void 0 : L;
        throw HI(jt(this), `[${B}] response error (${b})`, { retryOfRequestLogID: n, url: f.url, status: f.status, headers: f.headers, body: x ?? L, durationMs: Date.now() - E }), SC(d), this.makeStatusError(f.status, x, J, f.headers);
      }
      return jt(this).info(y), HI(jt(this), `[${B}] response start`, { retryOfRequestLogID: n, url: f.url, status: f.status, headers: f.headers, durationMs: m - E }), NCA(f.body ?? f, d), { response: f, options: a, controller: d, requestLogID: B, retryOfRequestLogID: n, startTime: E };
    }
    getAPIList(t, i, n) {
      return this.requestAPIList(i, n && "then" in n ? n.then((s) => ({ method: "get", path: t, ...s })) : { method: "get", path: t, ...n });
    }
    requestAPIList(t, i) {
      if (!this._tracer) {
        const s = this.makeRequest(i, null, void 0);
        return new WW(this, s, t);
      }
      const n = this.makeTracedRequest(i, null);
      return new WW(this, n, t);
    }
    async fetchWithTimeout(t, i, n, s, a, r) {
      const { signal: g, method: I, ...C } = i || {}, B = this._makeAbort(s);
      g && (g.addEventListener("abort", B, { once: true }), LCA(s, g, B));
      const c = globalThis.ReadableStream && C.body instanceof globalThis.ReadableStream || typeof C.body == "object" && C.body !== null && Symbol.asyncIterator in C.body, E = { signal: s.signal, ...c ? { duplex: "half" } : {}, method: "GET", ...C };
      I && (E.method = I.toUpperCase());
      const d = this.fetch, f = async (b, L) => {
        const x = setTimeout(B, n);
        try {
          return await d.call(void 0, b, L);
        } finally {
          clearTimeout(x);
        }
      }, m = a === void 0 ? f : async (b, L = {}) => {
        const x = typeof b == "string" ? b : b instanceof URL ? b.href : b.url;
        L.headers = L.headers instanceof Headers ? L.headers : new Headers(L.headers);
        let J = [];
        a.__span && (L.headers = new Headers(L.headers), J = VX(L.headers)), await this.prepareRequest(L, { url: x, options: a }), J.length && (L.headers = QA([L.headers, J]).values);
        const R = a.__span;
        return R && bi(this, () => CBA(R, L.method ?? "GET", x, this.openTelemetry.traces.contentMode === "content")), r && HI(jt(this), `[${r.requestLogID}] sending request`, { retryOfRequestLogID: r.retryOfRequestLogID, method: L.method, url: x, options: a, headers: L.headers }), f(b, L);
      }, p = a?.middleware, y = a?.__span ? this.backendMiddleware().map(AEA) : this.backendMiddleware(), S = p?.length || y.length ? [...this.middleware, ...p ?? [], ...y] : this.middleware;
      return await r3(m, S, a, this)(t, E);
    }
    async shouldRetry(t, i) {
      const n = this._authFlags(i);
      if (t.status === 401 && this._authState.tokenCache && n.usedTokenCache && !n.didRefreshFor401) return n.didRefreshFor401 = true, this._authState.tokenCache.invalidate(), true;
      const s = t.headers.get("x-should-retry");
      return s === "true" ? true : s === "false" ? false : t.status === 408 || t.status === 409 || t.status === 429 || t.status >= 500;
    }
    async retryRequest(t, i, n, s, a) {
      let r;
      const g = a?.get("retry-after-ms");
      if (g) {
        const C = parseFloat(g);
        Number.isNaN(C) || (r = C);
      }
      const I = a?.get("retry-after");
      if (I && !r) {
        const C = parseFloat(I);
        Number.isNaN(C) ? r = Date.parse(I) - Date.now() : r = C * 1e3;
      }
      if (r === void 0 || !(r > 0 && r <= 2 ** 31 - 1)) {
        const C = t.maxRetries ?? this.maxRetries;
        r = this.calculateDefaultRetryTimeoutMillis(i, C);
      }
      return await bC(r, t.signal ?? void 0), this.makeRequest(t, i - 1, n, s);
    }
    calculateDefaultRetryTimeoutMillis(t, i) {
      const a = i - t, r = Math.min(0.5 * Math.pow(2, a), 8), g = 1 - Math.random() * 0.25;
      return r * g * 1e3;
    }
    calculateNonstreamingTimeout(t, i) {
      if (36e5 * t / 128e3 > 6e5 || i != null && t > i) throw new Ue("Streaming is required for operations that may take longer than 10 minutes. See https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript#long-requests for more details");
      return 6e5;
    }
    async buildRequest(t, { retryCount: i = 0 } = {}) {
      const n = { ...t }, { method: s, path: a, query: r, defaultBaseURL: g } = n;
      this._authState.resolution && await this._authState.resolution, !this._baseURLIsExplicit && this._authState.baseURL && this.baseURL !== this._authState.baseURL && (this.baseURL = this._authState.baseURL);
      const I = this.buildURL(a, r, g);
      "timeout" in n && Qk("timeout", n.timeout), n.timeout = n.timeout ?? this.timeout;
      const { bodyHeaders: C, body: B } = this.buildBody({ options: n }), c = await this.buildHeaders({ options: t, method: s, bodyHeaders: C, retryCount: i, timeout: n.timeout });
      return { req: { method: s, headers: c, ...n.signal && { signal: n.signal }, ...globalThis.ReadableStream && B instanceof globalThis.ReadableStream && { duplex: "half" }, ...B && { body: B }, ...this.fetchOptions ?? {}, ...n.fetchOptions ?? {} }, url: I, timeout: n.timeout };
    }
    async buildHeaders({ options: t, method: i, bodyHeaders: n, retryCount: s, timeout: a }) {
      const r = QA([{ Accept: "application/json", "User-Agent": this.getUserAgent(), "X-Stainless-Retry-Count": String(s), "X-Stainless-Timeout": String(Math.trunc(a / 1e3)), ...NU(), ...this._options.dangerouslyAllowBrowser ? { "anthropic-dangerous-direct-browser-access": "true" } : void 0, "anthropic-version": "2026-10-21" }, await this.authHeaders(t), this._options.defaultHeaders, n, t.headers]);
      return this.validateHeaders(r), r.values;
    }
    _makeAbort(t) {
      return () => t.abort();
    }
    buildBody({ options: { body: t, headers: i } }) {
      if (!t) return { bodyHeaders: void 0, body: void 0 };
      const n = QA([i]);
      return ArrayBuffer.isView(t) || t instanceof ArrayBuffer || t instanceof DataView || typeof t == "string" && n.values.has("content-type") || globalThis.Blob && t instanceof globalThis.Blob || t instanceof FormData || t instanceof URLSearchParams || globalThis.ReadableStream && t instanceof globalThis.ReadableStream ? { bodyHeaders: void 0, body: t } : this.isStreamBody(t) ? { bodyHeaders: void 0, body: lX(t) } : typeof t == "object" && n.values.get("content-type") === "application/x-www-form-urlencoded" ? { bodyHeaders: { "content-type": "application/x-www-form-urlencoded" }, body: this.stringifyQuery(t) } : U(this, Ow, "f").call(this, { body: t, headers: n });
    }
    isStreamBody(t) {
      return globalThis.ReadableStream && t instanceof globalThis.ReadableStream ? true : typeof t == "object" && t !== null && (Symbol.asyncIterator in t || Symbol.iterator in t && "next" in t && typeof t.next == "function");
    }
  }
  return iv = e, Ow = /* @__PURE__ */ new WeakMap(), SB = /* @__PURE__ */ new WeakMap(), IC = /* @__PURE__ */ new WeakMap(), tv = /* @__PURE__ */ new WeakSet(), I3 = function() {
    return this.baseURL !== "https://api.anthropic.com";
  }, e.Anthropic = iv, e.DEFAULT_TIMEOUT = 6e5, e.AnthropicError = Ue, e.APIError = Gi, e.APIConnectionError = YE, e.APIConnectionTimeoutError = uF, e.APIUserAbortError = $a, e.NotFoundError = _l, e.ConflictError = Io, e.RateLimitError = km, e.BadRequestError = ve, e.OverloadedError = LU, e.AuthenticationError = AX, e.RequestTimeoutError = eX, e.InternalServerError = QQ, e.NotImplementedError = sX, e.GatewayTimeoutError = aX, e.PaymentRequiredError = tS, e.ContentTooLargeError = MU, e.PermissionDeniedError = Rs, e.PreconditionFailedError = SU, e.ServiceUnavailableError = Qc, e.UnprocessableEntityError = tX, e.ClientClosedRequestError = nX, e.RequestHeaderFieldsTooLargeError = iX, e.toFile = cdA, e;
})(), BdA = (() => {
  class e extends udA {
    constructor() {
      super(...arguments), this._supportsMessageThreads = true, this.messages = new m6(this), this.models = new l3(this), this.files = new ZW(this), this.skills = new i3(this), this.userProfiles = new s3(this), this.organization = new e3(this), this.beta = new E6(this);
    }
  }
  return e.Messages = m6, e.AvailableToolsLimitExceededError = aj, e.CompactionBlockAmbiguousError = oj, e.CompactionBlockMisplacedError = rj, e.CompactionContentMismatchError = gj, e.CompactionIncompleteTurnError = lj, e.CompactionNothingToSummarizeError = Ij, e.CompactionSignatureInvalidError = cj, e.CompactionTooManyToolReferencesError = Cj, e.CompactionToolChangesMismatchError = uj, e.ImageDimensionsTooLargeError = Bj, e.ThreadAlreadyContinuedError = Ej, e.ThreadContinueInFlightError = Qj, e.ThreadFingerprintMismatchError = dj, e.ThreadUnsupportedRequestError = hj, e.ToolNameConflictError = fj, e.ToolReferenceUnresolvedError = mj, e.ThreadNotFoundError = pj, e.CompactionUnavailableError = wj, e.Models = l3, e.Files = ZW, e.FileNotDownloadableError = VU, e.StorageQuotaExceededError = PU, e.FileExpiredError = zU, e.Skills = i3, e.SkillReadBlockedUndecryptableError = Zj, e.UserProfiles = s3, e.UserProfileNotFoundError = qj, e.UserProfileRequiredError = Vj, e.UserProfileBillingNotAuthorizedError = Pj, e.UserProfileNotBillableError = zj, e.Organization = e3, e.OrgMemberLimitExceededError = Hj, e.RBACRoleNotFoundError = _j, e.ConcurrentMembershipChangeError = Wj, e.ChangeOutcomeUnknownError = Kj, e.Beta = E6, e.BetaOrganizationNotEnrolledInBetaError = ij, e.BetaRequestBodyTimeoutError = nj, e.BetaUnsupportedCharsetError = sj, e.ClaudeCodeKeyCreatorNotMemberError = i9, e.ClaudeCodeVersionTooOldError = n9, e.CMEKKeyDisabledError = s9, e.CMEKKeyNetworkBlockedError = a9, e.OrganizationOnHoldError = o9, e.OrganizationTypeNotSupportedError = r9, e.ParentOrganizationRequiredError = g9, e.RequestBodyEncodingInvalidError = l9, e.RequestBodyEncodingUnsupportedError = I9, e.WorkspaceHumanReviewDisabledError = c9, e.LinkedOrganizationBillingUnavailableError = C9, e.LinkedOrganizationSpendLimitReachedError = u9, e.SandboxEgressRestrictedError = B9, e.RequestBodyTooLargeAfterDecodingError = E9, e.ContractSpendLimitReachedError = Q9, e.EnforcedSpendLimitReachedError = d9, e.RampLimitExceededError = h9, e.CMEKContextUnavailableError = f9, e.CMEKKeyUnreachableError = m9, e;
})();
function Pi(e) {
  throw new Ue(`${e} requires Node.js or a Node-compatible runtime`);
}
const fKA = 3e4, mKA = ".anthropic-memory-store";
var pKA = (() => {
  class e extends Ue {
    constructor(t, i) {
      super(t), i !== void 0 && (this.cause = i);
    }
  }
  return e._errorName = "SessionMemoryError", e;
})();
class wKA {
  constructor(A, t) {
    Pi("SessionMemoryStores");
  }
  get roots() {
    return Pi("SessionMemoryStores");
  }
  get readOnlyRoots() {
    return Pi("SessionMemoryStores");
  }
  download(A) {
    return Pi("SessionMemoryStores");
  }
  finish() {
    return Pi("SessionMemoryStores");
  }
  syncAll(A) {
    return Pi("SessionMemoryStores");
  }
  syncIfDue() {
    return Pi("SessionMemoryStores");
  }
  flushWrites(A) {
    return Pi("SessionMemoryStores");
  }
  dispose() {
    return Pi("SessionMemoryStores");
  }
}
function yKA(e) {
  return Pi("setupSkills");
}
function DKA(e, A) {
  return Pi("extractSkillArchive");
}
function bKA(e) {
  return Pi("betaAgentToolset20260401");
}
function SKA(e, A) {
  return Pi("resolvePath");
}
var MKA = (() => {
  class e extends Ue {
    constructor(t) {
      super(`bash command timed out after ${t}ms`), this.timeoutMs = t;
    }
  }
  return e._errorName = "BashTimeoutError", e;
})();
class LKA {
  constructor(A, t) {
    Pi("BashSession");
  }
  get closed() {
    return Pi("BashSession");
  }
  exec(A, t = {}) {
    return Pi("BashSession");
  }
  close() {
    Pi("BashSession");
  }
}
function NKA(e) {
  return Pi("betaBashTool");
}
function kKA(e) {
  return Pi("betaReadTool");
}
function vKA(e) {
  return Pi("betaWriteTool");
}
function RKA(e) {
  return Pi("betaEditTool");
}
function FKA(e) {
  return Pi("betaGlobTool");
}
function xKA(e) {
  return Pi("betaGrepTool");
}
const GKA = Object.freeze(Object.defineProperty({ __proto__: null, BashSession: LKA, BashTimeoutError: MKA, DEFAULT_MEMORY_SYNC_INTERVAL_MS: VEA, MARKER_PATH: mKA, MEMORY_FLUSH_TIMEOUT_MS: fKA, MIN_MEMORY_SYNC_INTERVAL_MS: SF, SessionMemoryError: pKA, SessionMemoryStores: wKA, betaAgentToolset20260401: bKA, betaBashTool: NKA, betaEditTool: RKA, betaGlobTool: FKA, betaGrepTool: xKA, betaReadTool: kKA, betaWriteTool: vKA, extractSkillArchive: DKA, resolvePath: SKA, setupSkills: yKA }, Symbol.toStringTag, { value: "Module" }));
function VoA(e) {
  return new Proxy({}, { get(A, t) {
    if (typeof t != "symbol") throw new Ue(`\`${e}.${t}\` is not available in this environment; it needs a Node.js-compatible runtime`);
  } });
}
const UKA = VoA("fs"), jKA = VoA("path"), zl = Object.freeze(Object.defineProperty({ __proto__: null, fs: UKA, path: jKA }, Symbol.toStringTag, { value: "Module" }));

export { BdA as Anthropic };
