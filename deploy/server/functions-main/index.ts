// 餘溫自架版：Edge Functions 的「總機」（取代官方 docker 的 volumes/functions/main）
//
// 為什麼不用官方那支：
//   1. 官方的 VERIFY_JWT 是全部函式一起開或一起關；雲端部署時只有 mcp 要讓閘道先檢查登入（見 .github/workflows/backend-deploy.yml 的 VERIFY=" mcp "），
//      其他函式自己檢查登入或公開金鑰（瀏覽器的 WebSocket、Supabase Auth 的簡訊 Hook 帶不了使用者的 JWT）。
//      這裡改成只檢查 VERIFY_JWT_FUNCTIONS 列出的函式（預設 mcp）。
//   2. 官方那支要從 jsr.io 下載 jose 套件；伺服器在中國時常常下載不到，整個函式服務就起不來。這裡只用內建的 WebCrypto，不需要連外。
//
// 每個請求：/<函式名稱>/... → 開一個 worker 跑 /home/deno/functions/<函式名稱>/index.ts（就是倉庫的 supabase/functions/<名稱>）。

const FUNCTIONS_DIR = "/home/deno/functions";
const JWT_SECRET = Deno.env.get("JWT_SECRET") ?? "";
const VERIFY = new Set((Deno.env.get("VERIFY_JWT_FUNCTIONS") ?? "mcp").split(",").map((s) => s.trim()).filter(Boolean));
// 不交給函式的環境變數（函式在雲端也拿不到這些）
const HIDDEN = new Set(["JWT_SECRET", "VERIFY_JWT", "VERIFY_JWT_FUNCTIONS"]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey",
};
const fail = (status: number, code: string, message: string) =>
  Response.json({ code, message, msg: message }, { status, headers: CORS });

const enc = new TextEncoder();
let hmacKey: CryptoKey | null = null;
function b64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
// 檢查 HS256 的 JWT（anon key、service key、登入後的使用者憑證都是這種）
async function jwtOk(token: string): Promise<boolean> {
  if (!JWT_SECRET) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const head = JSON.parse(new TextDecoder().decode(b64url(parts[0])));
    if (head.alg !== "HS256") return false;
    hmacKey ??= await crypto.subtle.importKey("raw", enc.encode(JWT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("HMAC", hmacKey, b64url(parts[2]), enc.encode(parts[0] + "." + parts[1]));
    if (!ok) return false;
    const body = JSON.parse(new TextDecoder().decode(b64url(parts[1])));
    return !(typeof body.exp === "number" && body.exp * 1000 < Date.now());
  } catch {
    return false;
  }
}

addEventListener("unhandledrejection", (ev) => {
  ev.preventDefault();
  console.error("[main] unhandled rejection", ev.reason);
});

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const name = url.pathname.split("/")[1] || "";
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(name) || name === "main") return fail(404, "NOT_FOUND", "Requested function was not found");

  if (req.method !== "OPTIONS" && VERIFY.has(name)) {
    const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return fail(401, "UNAUTHORIZED_NO_AUTH_HEADER", "Missing authorization header");
    if (!(await jwtOk(m[1]))) return fail(401, "UNAUTHORIZED_INVALID_JWT", "Invalid JWT");
  }

  const servicePath = `${FUNCTIONS_DIR}/${name}`;
  try {
    if (!(await Deno.stat(servicePath)).isDirectory) return fail(404, "NOT_FOUND", "Requested function was not found");
  } catch {
    return fail(404, "NOT_FOUND", "Requested function was not found");
  }

  const env = Object.entries({ ...Deno.env.toObject(), SUPABASE_FUNCTION_SLUG: name }).filter(([k]) => !HIDDEN.has(k));
  const run = async (r: Request, retries: number): Promise<Response> => {
    const spare = retries > 0 ? r.clone() : null;
    try {
      // deno-lint-ignore no-explicit-any
      const ER = (globalThis as any).EdgeRuntime;
      const worker = await ER.userWorkers.create({
        servicePath,
        memoryLimitMb: 256,
        workerTimeoutMs: 400_000,
        context: { supervisor: { requestAbsentTimeoutMs: 60_000 } },
        noModuleCache: false,
        envVars: env,
      });
      const userReq = new Request(r);
      ER.applySupabaseTag?.(r, userReq);   // 讓串流回應（打字機效果）直接接到使用者
      return await worker.fetch(userReq);
    } catch (e) {
      // deno-lint-ignore no-explicit-any
      const errs = (Deno as any).errors || {};
      if (spare && errs.WorkerAlreadyRetired && e instanceof errs.WorkerAlreadyRetired) {
        // deno-lint-ignore no-explicit-any
        (globalThis as any).EdgeRuntime.applySupabaseTag?.(r, spare);
        return await run(spare, retries - 1);
      }
      console.error(`[main] ${name} 執行失敗`, e);
      if (errs.InvalidWorkerCreation && e instanceof errs.InvalidWorkerCreation) return fail(503, "BOOT_ERROR", "Function failed to start (please check logs)");
      if (errs.WorkerRequestIdleTimeout && e instanceof errs.WorkerRequestIdleTimeout) return fail(504, "IDLE_TIMEOUT", "Request idle timeout limit (150s) reached");
      return fail(500, "WORKER_ERROR", "Function exited due to an error (please check logs)");
    }
  };
  return await run(req, 3);
});
