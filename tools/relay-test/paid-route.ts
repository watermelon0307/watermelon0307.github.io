// Staged alongside a library copy of llm/index.ts by the manual check only.
// No raw model output, routing secrets or provider errors leave the worker.
import { probeRoute } from "../../supabase/functions/llm/index.ts";

type Env = { get: (key: string) => string | undefined };

async function measure(env: Env, failover: boolean, fx: typeof fetch) {
  const deadline = AbortSignal.timeout(40_000);
  // Keep request-local clocks so a slow primary and a slow backup can be
  // distinguished without retaining a URL, provider identifier or payload.
  const attempts: number[] = [];
  const { start, result } = await probeRoute(env, failover ? "failover" : "normal", deadline, (input, init) => {
    if (init?.method === "POST") attempts.push(performance.now());
    return fx(input, init);
  });
  const switchMs = attempts.length === 2 ? Math.round(attempts[1] - start) : null;
  const elapsed = () => Math.round(performance.now() - start);
  const firstStatus = result.tried[0]?.status ?? null;
  const timeout = result.tried.length === 1 && result.tried[0].code === "upstream_timeout";
  if (result.ok === false) return { ok: false, firstStatus, switchMs, timeout, status: result.status, error: result.code };
  const { res, fallback } = result;
  const headersMs = elapsed(), reader = res.body?.getReader();
  if (!reader) return { ok: false, error: "no_stream" };
  const stop = () => { void reader.cancel().catch(() => {}); };
  deadline.addEventListener("abort", stop, { once: true });
  const decoder = new TextDecoder();
  let pending = "", bytes = 0, firstMs: number | null = null, done = false, finish = false, failed = false;
  try {
    while (!done && !deadline.aborted) {
      const part = await reader.read();
      if (part.value && (bytes += part.value.length) > 262144) { failed = true; break; }
      pending += decoder.decode(part.value, { stream: !part.done });
      const lines = pending.split(/\r?\n/);
      pending = part.done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data) continue;
        if (data === "[DONE]") { done = true; break; }
        const event = JSON.parse(data);
        if (event.error) { failed = true; break; }
        const choice = event.choices?.[0], text = choice?.delta?.content;
        if (firstMs === null && typeof text === "string" && text.trim()) firstMs = elapsed();
        if (choice?.finish_reason) finish = true;
      }
      if (part.done || failed) break;
    }
  } catch { failed = true; }
  finally { deadline.removeEventListener("abort", stop); stop(); }
  const complete = !failed && !deadline.aborted && (done || finish);
  return {
    ok: complete && firstMs !== null && (!failover || (fallback && timeout)),
    status: res.status, firstStatus, timeout, fallback, complete, headersMs, firstMs, totalMs: elapsed(),
    switchMs, backupFirstMs: fallback && switchMs !== null && firstMs !== null ? firstMs - switchMs : null,
  };
}

export async function check(env: Env, fx: typeof fetch = fetch, force = false) {
  const primary = await measure(env, false, fx);
  // Never start a second trial following a failed or ambiguous first call.
  if (!primary.ok) return { ok: false, primary };
  if (primary.fallback || !force) return { ok: true, primary };
  const failover = await measure(env, true, fx);
  return { ok: failover.ok, primary, failover };
}
