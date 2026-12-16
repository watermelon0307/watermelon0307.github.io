import assert from "node:assert/strict";
import { check } from "./paid-route.ts";

const env = { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "svc",
  WARMTH_LLM_BASE: "https://model.test", WARMTH_LLM_KEY: "one", WARMTH_LLM_KEY2: "two",
  WARMTH_MODEL_BACKUP: "back", WARMTH_MODEL_BASIC: "first" };
async function run({ second = true, body, status = 200 } = {}) {
  const seen = [];
  const result = await check({ get: k => !second && k === "WARMTH_LLM_KEY2" ? "" : env[k] }, async (url, o) => {
    if (url === "https://db.test/rest/v1/warmth_config?key=eq.llm&select=value" && !o.method) return Response.json([]);
    assert.equal(url, "https://model.test/chat/completions");
    const req = JSON.parse(o.body);
    assert.equal(req.max_tokens, 64);
    assert.equal(req.stream, true);
    seen.push(req.model);
    if (status === 200 && seen.length === 2) return new Promise((_, reject) => o.signal.addEventListener("abort", () => reject(o.signal.reason)));
    const stream = body ?? 'data: {"choices":[{"delta":{"role":"assistant","reasoning_content":"secret"}}]}\r\n' +
      'data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]';
    return new Response(new ReadableStream({ start(c) {
      for (const b of new TextEncoder().encode(stream)) c.enqueue(Uint8Array.of(b));
      c.close();
    }}), { status: seen.length === 1 ? status : 200 });
  }, true);
  assert.ok(!/secret|好|Bearer/.test(JSON.stringify(result)));
  return { result, seen };
}
const { result, seen } = await run();
assert.deepEqual(seen, ["first", "first", "back"]);
assert.equal(result.ok, true);
assert.equal(result.failover.timeout, true);
assert.equal(result.failover.fallback, true);
assert.equal(result.primary.switchMs, null);
assert.equal(result.primary.backupFirstMs, null);
assert.ok(Number.isFinite(result.failover.switchMs) && result.failover.switchMs >= 0);
assert.equal(result.failover.firstMs, result.failover.switchMs + result.failover.backupFirstMs);
assert.ok(result.primary.firstMs >= result.primary.headersMs);
assert.equal((await run({ second: false })).result.failover.error, "no_alternate");
const natural = await run({ status: 503 });
assert.deepEqual(natural.seen, ["first", "back"]);
assert.equal(natural.result.primary.firstStatus, 503);
assert.equal(natural.result.primary.fallback, true);
assert.ok(Number.isFinite(natural.result.primary.backupFirstMs));
assert.equal(natural.result.ok, true);
for (const opt of [
  { status: 401 },
  { body: 'data: {"choices":[{"delta":{"reasoning_content":"secret","content":" "}}]}\ndata: [DONE]\n' },
  { body: 'data: {"choices":[{"delta":{"content":"好"}}]}\n' },
  { body: 'data: {"error":"secret"}\ndata: [DONE]\n' },
]) {
  const bad = await run(opt);
  assert.equal(bad.result.ok, false);
  assert.deepEqual(bad.seen, ["first"]);
}
console.log("Paid-route guard, stream, timeout and isolation checks passed (offline).");
