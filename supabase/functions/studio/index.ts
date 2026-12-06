// 餘溫 WARMTH OS · 家裡電腦錄音室的「雲端信箱」（Supabase Edge Function「studio」）
//
// 她的電腦很少開，iPhone 也不裝 Tailscale，所以 iPhone 和電腦不直接連線，改用她自己 Supabase 專案裡的信箱：
//   iPhone 上的餘溫：把翻唱工作（歌檔＋TA 的參考音＋設定）放進信箱 → 之後再來看做好了沒、拿結果
//   電腦上的錄音室：開機時自己來信箱拿工作 → 做完把結果放回來（電腦上直接做的翻唱也放回來，iPhone 拿得到）
// 只有登入餘溫的那個帳號讀得到自己的工作（每個請求都向 Supabase Auth 確認登入，再只查 user_id＝自己的資料）。
// 檔案放在私人 Storage（bucket「studio」），不經過這個函式本身：這裡只發「簽名網址」（上傳兩小時內有效、下載一小時）。
// 清理：歌檔和參考音在電腦做完（或失敗、取消）就刪；結果在 iPhone 存好之後刪；不管怎樣，7 天後全部自動刪。
//
// 要先在 SQL Editor 跑一次同資料夾的 setup.sql（兩張表＋私人 bucket）。兩張表開了 RLS、沒有任何政策：
// 網頁的公開金鑰讀不到，只有這個函式（用 Supabase 自動提供的 service role）讀寫。
//
// Secrets
//   STUDIO_USERS     必填：誰能用這個信箱（逗號分隔的 email 或使用者 ID）。網站開放註冊，不設的話誰註冊都能塞檔案進她的 Storage；
//                    沒設就當「還沒架好」，什麼都不收。
//   STUDIO_ORIGINS   選填：   允許哪些網站呼叫（逗號分隔），預設 https://watermelon0307.github.io（本機 localhost 一律允許）
//   STUDIO_PER_MIN   選填：每個帳號每分鐘最多幾個請求（預設 300）
//
// 部署：supabase functions deploy studio --no-verify-jwt（登入在函式裡自己檢查），或在 Supabase 後台的編輯器貼上這個檔案。
// 標頭：Authorization: Bearer <餘溫的登入 token>、apikey: <publishable key>
//
//   GET    /studio                       { ok, v, ready, code? }：有沒有架好（不用登入）
//   GET    /studio/status                電腦最後上線、信箱裡的工作
//   POST   /studio/jobs                  iPhone 放一個工作 → { job, upload: { song, ref? } }（簽名上傳網址，用 PUT 傳檔）
//   POST   /studio/jobs/:id/queue        檔案傳好了，開始排隊
//   GET    /studio/jobs/:id              進度；做好了附 downloads: { mix, vocals, inst }（一小時內有效）
//   DELETE /studio/jobs/:id              取消或刪掉（連同檔案）
//   POST   /studio/pc/poll               電腦：心跳＋（閒著的話）拿下一個工作 → { job, inputs: { song, ref? } }
//   POST   /studio/pc/jobs               電腦：本機做的翻唱也放進信箱（先建工作，再 upload／done）
//   POST   /studio/pc/jobs/:id/progress  電腦：回報進度 → { canceled }（她在 iPhone 上取消了就是 true）
//   POST   /studio/pc/jobs/:id/upload    電腦：結果的簽名上傳網址
//   POST   /studio/pc/jobs/:id/done      電腦：結果傳好了（同時刪掉歌檔和參考音）
//   POST   /studio/pc/jobs/:id/fail      電腦：做不出來（同時刪掉歌檔和參考音）

const VERSION = 1;
const BUCKET = "studio";
const MB = 1024 * 1024;
const MAX_SONG = 50 * MB;              // Supabase 免費方案單檔上限也是 50 MB
const MAX_REF = 10 * MB;
const MAX_PART = 50 * MB;
const KEEP_MS = 7 * 24 * 3600_000;     // 什麼都不做也只留 7 天
const STALE_RUN_MS = 20 * 60_000;      // 「做到一半」超過 20 分鐘沒消息：電腦大概關機了，放回排隊
const STALE_UPLOAD_MS = 6 * 3600_000;  // 傳到一半就放著的
const CANCELED_MS = 3600_000;
const ONLINE_MS = 90_000;              // 電腦 90 秒內來過＝開著
const MAX_OPEN = 12;                   // 一個帳號同時在信箱裡沒做完的工作
const MAX_ATTEMPTS = 3;
const MAX_USER_BYTES = 300 * MB;       // 一個帳號在信箱裡同時最多放多少（歌、參考音、結果加起來）
const SIGN_DOWN_SEC = 3600;
const PARTS = ["mix", "vocals", "inst"] as const;
const OPEN = ["uploading", "queued", "running"];

type Env = { get(k: string): string | undefined };
type Row = Record<string, any>;
type Use = { min: number[] };

export function makeHandler(env: Env, fx: typeof fetch = fetch, now: () => number = Date.now) {
  const get = (k: string) => String(env.get(k) ?? "").trim();
  const tokens = new Map<string, { uid: string; exp: number; ok: boolean }>();   // 登入 token → 使用者：五分鐘內不用再問 Supabase Auth
  const usage = new Map<string, Use>();
  const state = { setupAt: 0, setup: "" as string, sweptAt: 0 };

  // ---------------------------------------------------------------- 回應、CORS
  const origins = () => (get("STUDIO_ORIGINS") || get("WARMTH_ORIGINS") || "https://watermelon0307.github.io").split(",").map((s: string) => s.trim().replace(/\/$/, "")).filter(Boolean);
  function allowed(origin: string) {
    if (!origin) return false;
    if (origins().includes(origin)) return true;
    return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);   // 電腦上的錄音室、自己電腦上測試
  }
  function cors(req: Request) {
    const o = req.headers.get("origin") || "";
    const h: Record<string, string> = { "Vary": "Origin", "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Max-Age": "86400" };
    if (allowed(o)) h["Access-Control-Allow-Origin"] = o;
    return h;
  }
  const json = (req: Request, status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
  const fail = (req: Request, status: number, code: string, error: string, extra: Record<string, unknown> = {}) => json(req, status, { error, code, ...extra });

  // ---------------------------------------------------------------- 金鑰
  function firstKey(name: string): string {
    try {
      const m = JSON.parse(get(name) || "{}");
      const k = m && (m.default || Object.values(m)[0]);
      return typeof k === "string" ? k : "";
    } catch { return ""; }
  }
  const base = () => get("SUPABASE_URL").replace(/\/+$/, "");
  const publishable = () => firstKey("SUPABASE_PUBLISHABLE_KEYS") || get("SUPABASE_ANON_KEY");
  const serviceKey = () => get("SUPABASE_SERVICE_ROLE_KEY") || firstKey("SUPABASE_SECRET_KEYS");
  function svcHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const k = serviceKey();
    // 新版 sb_secret_ 金鑰只放 apikey（閘道會自己換成 service role）；舊版 JWT 兩個都放
    const h: Record<string, string> = { apikey: k, ...extra };
    if (!/^sb_secret_/.test(k)) h.Authorization = "Bearer " + k;
    return h;
  }

  // 誰能用：STUDIO_USERS（email 或使用者 ID，逗號分隔）。網站本身開放註冊，所以「有登入」不等於「是她」。
  const allowList = () => get("STUDIO_USERS").split(/[,\s]+/).map((x: string) => x.trim().toLowerCase()).filter(Boolean);
  const allowedUser = (u: { id?: unknown; email?: unknown }) => {
    const l = allowList();
    return l.includes(String(u.id || "").toLowerCase()) || (!!u.email && l.includes(String(u.email).toLowerCase()));
  };
  /** 回使用者 ID；登入不對回 null；登入對但不在 STUDIO_USERS 裡回 ""。 */
  async function userOf(req: Request): Promise<string | null> {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "");
    if (!m) return null;
    const token = m[1].trim();
    const hit = tokens.get(token);
    if (hit && hit.exp > now()) return hit.ok ? hit.uid : "";
    const apikey = publishable() || req.headers.get("apikey") || "";
    if (!base() || !apikey) return null;
    let r: Response;
    try { r = await fx(base() + "/auth/v1/user", { headers: { Authorization: "Bearer " + token, apikey } }); } catch { return null; }
    if (!r.ok) return null;
    const u = await r.json().catch(() => null);
    if (!u || !u.id) return null;
    if (tokens.size > 500) tokens.clear();
    const ok = allowedUser(u);
    tokens.set(token, { uid: String(u.id), exp: now() + 5 * 60_000, ok });
    return ok ? String(u.id) : "";
  }

  function limited(uid: string) {
    const per = Number(get("STUDIO_PER_MIN")) || 300;
    const t = now(), u = usage.get(uid) || { min: [] };
    u.min = u.min.filter((x: number) => t - x < 60_000);
    if (u.min.length >= per) return true;
    u.min.push(t);
    usage.set(uid, u);
    return false;
  }

  // ---------------------------------------------------------------- 資料庫（PostgREST，service role）
  class Up extends Error { status: number; body: unknown; constructor(m: string, s: number, b: unknown) { super(m); this.status = s; this.body = b; } }
  async function rest(method: string, path: string, body?: unknown, prefer?: string): Promise<any> {
    const h = svcHeaders({ "Content-Type": "application/json" });
    if (prefer) h.Prefer = prefer;
    const r = await fx(base() + "/rest/v1/" + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let j: unknown = null;
    try { j = text ? JSON.parse(text) : null; } catch { j = text; }
    if (!r.ok) throw new Up("資料庫：" + r.status + " " + String((j as any)?.message || text).slice(0, 200), r.status, j);
    return j;
  }
  const iso = (t: number) => new Date(t).toISOString();
  const ms = (s: unknown) => (s ? Date.parse(String(s)) : 0);
  const enc = (s: string) => encodeURIComponent(s);

  // ---------------------------------------------------------------- 檔案（Storage，service role）
  async function storage(method: string, path: string, body?: unknown): Promise<any> {
    const r = await fx(base() + "/storage/v1/" + path, { method, headers: svcHeaders({ "Content-Type": "application/json" }), body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let j: unknown = null;
    try { j = text ? JSON.parse(text) : null; } catch { j = text; }
    if (!r.ok) throw new Up("檔案：" + r.status + " " + String((j as any)?.message || (j as any)?.error || text).slice(0, 200), r.status, j);
    return j;
  }
  const objPath = (p: string) => p.split("/").map(enc).join("/");
  async function signUpload(path: string) {
    const r = await fx(base() + "/storage/v1/object/upload/sign/" + BUCKET + "/" + objPath(path), { method: "POST", headers: svcHeaders({ "Content-Type": "application/json", "x-upsert": "true" }), body: "{}" });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.url) throw new Up("檔案：沒拿到上傳網址（" + r.status + "）", r.status, j);
    return base() + "/storage/v1" + String(j.url);
  }
  async function signDownload(path: string) {
    const j = await storage("POST", "object/sign/" + BUCKET + "/" + objPath(path), { expiresIn: SIGN_DOWN_SEC });
    if (!j || !j.signedURL) throw new Up("檔案：沒拿到下載網址", 500, j);
    return base() + "/storage/v1" + String(j.signedURL);
  }
  async function listFolder(folder: string): Promise<Record<string, number>> {
    const l = await storage("POST", "object/list/" + BUCKET, { prefix: folder, limit: 100, offset: 0 });
    const out: Record<string, number> = {};
    for (const o of Array.isArray(l) ? l : []) {
      if (o && o.name && o.metadata) out[String(o.name)] = Number(o.metadata.size || o.metadata.contentLength || 0);
    }
    return out;
  }
  async function removeFiles(paths: string[]) {
    const p = paths.filter(Boolean);
    if (!p.length) return;
    try { await storage("DELETE", "object/" + BUCKET, { prefixes: p }); } catch (e) { console.error("[studio] remove failed:", (e as Error).message); }
  }
  const allFiles = (row: Row) => Object.values((row.files || {}) as Record<string, string>).filter(Boolean);
  const inputFiles = (row: Row) => [row.files?.song, row.files?.ref].filter(Boolean) as string[];

  // ---------------------------------------------------------------- 架好了沒
  async function setup(): Promise<string> {
    if (!allowList().length) return "no_users";
    if (state.setup === "ok" && now() - state.setupAt < 10 * 60_000) return "ok";
    if (!base() || !serviceKey()) return "no_service";
    try {
      await rest("GET", "studio_jobs?select=id&limit=1");
      await rest("GET", "studio_pcs?select=pc_id&limit=1");
    } catch (e) {
      const s = (e as Up).status;
      return s === 404 || s === 400 || /42P01|PGRST205|does not exist|Could not find/.test(JSON.stringify((e as Up).body || "")) ? "no_table" : "db_down";
    }
    try {
      const r = await fx(base() + "/storage/v1/bucket/" + BUCKET, { headers: svcHeaders() });
      if (!r.ok) {
        await r.text().catch(() => "");
        await storage("POST", "bucket", { id: BUCKET, name: BUCKET, public: false, file_size_limit: MAX_SONG });
      } else await r.text().catch(() => "");
    } catch (e) {
      console.error("[studio] bucket:", (e as Error).message);
      return "no_bucket";
    }
    state.setup = "ok"; state.setupAt = now();
    return "ok";
  }
  const SETUP_MSG: Record<string, string> = {
    no_users: "還沒設定誰能用雲端信箱：到 Supabase → Edge Functions → Secrets 加一個 STUDIO_USERS，值填你登入餘溫的 email",
    no_service: "函式拿不到 Supabase 的 service role（請在 Supabase 後台重新部署這個函式）",
    no_table: "雲端信箱還沒建好：到 Supabase → SQL Editor 貼上 setup.sql 按 Run",
    db_down: "雲端信箱的資料庫現在連不上，等一下再試",
    no_bucket: "雲端信箱的檔案夾（Storage bucket「studio」）建不起來：到 Supabase → SQL Editor 貼上 setup.sql 按 Run",
  };

  // ---------------------------------------------------------------- 清理（全部帳號；每個實例 10 分鐘最多一次）
  async function sweep(force = false) {
    if (!force && now() - state.sweptAt < 10 * 60_000) return;
    state.sweptAt = now();
    const t = now();
    try {
      const gone: Row[] = [
        ...await rest("GET", "studio_jobs?select=id,files&expires_at=lt." + enc(iso(t)) + "&limit=200"),
        ...await rest("GET", "studio_jobs?select=id,files&status=eq.canceled&updated_at=lt." + enc(iso(t - CANCELED_MS)) + "&limit=200"),
        ...await rest("GET", "studio_jobs?select=id,files&status=eq.uploading&created_at=lt." + enc(iso(t - STALE_UPLOAD_MS)) + "&limit=200"),
      ];
      if (gone.length) {
        await removeFiles(gone.flatMap(allFiles));
        const ids = [...new Set(gone.map((r) => r.id))];
        await rest("DELETE", "studio_jobs?id=in.(" + ids.map(enc).join(",") + ")");
      }
      const stale: Row[] = await rest("GET", "studio_jobs?select=id,files,attempts,origin&status=eq.running&updated_at=lt." + enc(iso(t - STALE_RUN_MS)) + "&limit=200");
      for (const r of stale) {
        if (r.origin === "pc" || (r.attempts || 0) >= MAX_ATTEMPTS) {
          const l = await rest("PATCH", "studio_jobs?id=eq." + enc(r.id) + "&status=eq.running", { status: "failed", files: {}, error: { code: "stale", msg: "電腦做到一半就沒有消息了（可能關機或睡著了）。" }, finished_at: iso(t), updated_at: iso(t) }, "return=representation");
          if (Array.isArray(l) && l[0]) await removeFiles(allFiles(r));
        } else {
          await rest("PATCH", "studio_jobs?id=eq." + enc(r.id) + "&status=eq.running", { status: "queued", pc_id: null, progress: {}, updated_at: iso(t) });
        }
      }
    } catch (e) { console.error("[studio] sweep:", (e as Error).message); }
  }

  // ---------------------------------------------------------------- 給 iPhone 看的樣子（不含檔案路徑）
  function view(r: Row) {
    const o = r.opts || {};
    return {
      id: r.id, origin: r.origin, status: r.status, title: r.title || "",
      opts: { charId: o.charId || "", charName: o.charName || "", mode: o.mode || "preview", semitones: o.semitones ?? 0, engine: o.engine || "seedvc", rvcModel: o.rvcModel || "", previewStart: o.previewStart ?? null, songSeconds: o.songSeconds ?? null },
      progress: r.progress || {}, result: r.result || null, error: r.error || null, pc: r.pc_id || "", attempts: r.attempts || 0,
      createdAt: ms(r.created_at), updatedAt: ms(r.updated_at), startedAt: ms(r.started_at) || null, finishedAt: ms(r.finished_at) || null, expiresAt: ms(r.expires_at),
    };
  }
  async function ownJob(uid: string, id: string): Promise<Row | null> {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const l = await rest("GET", "studio_jobs?select=*&id=eq." + enc(id) + "&user_id=eq." + enc(uid) + "&limit=1");
    return Array.isArray(l) && l[0] ? l[0] : null;
  }
  /** 這個帳號在信箱裡還留著的檔案大概多大（送出時說的大小＋做好的結果） */
  async function bytesUsed(uid: string) {
    const l: Row[] = await rest("GET", "studio_jobs?select=opts,result,files&user_id=eq." + enc(uid) + "&limit=200");
    let n = 0;
    for (const r of Array.isArray(l) ? l : []) {
      const f = r.files || {}, b = (r.opts && r.opts.bytes) || {}, z = (r.result && r.result.sizes) || {};
      if (f.song) n += Number(b.song) || 0;
      if (f.ref) n += Number(b.ref) || 0;
      for (const p of PARTS) if (f[p]) n += Number(z[p]) || 0;
    }
    return n;
  }
  async function openCount(uid: string) {
    const l = await rest("GET", "studio_jobs?select=id&user_id=eq." + enc(uid) + "&status=in.(" + OPEN.join(",") + ")&limit=50");
    return Array.isArray(l) ? l.length : 0;
  }

  // ---------------------------------------------------------------- 驗證送進來的設定
  const str = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  function extOf(name: string, type: string) {
    const m = /\.([a-z0-9]{1,5})$/i.exec(name || "");
    if (m) return m[1].toLowerCase();
    if (/mpeg|mp3/.test(type)) return "mp3";
    if (/mp4|m4a|aac/.test(type)) return "m4a";
    if (/wav/.test(type)) return "wav";
    return "bin";
  }
  function opts(b: any): { ok: true; o: Row } | { ok: false; code: string; msg: string } {
    const mode = b?.mode === "full" ? "full" : b?.mode === "preview" || b?.mode == null ? "preview" : "";
    if (!mode) return { ok: false, code: "bad_mode", msg: "mode 只能是 preview 或 full" };
    const engine = b?.engine === "rvc" ? "rvc" : b?.engine == null || b?.engine === "seedvc" ? "seedvc" : "";
    if (!engine) return { ok: false, code: "bad_engine", msg: "engine 只能是 seedvc 或 rvc" };
    let semi: number | "auto" = 0;
    if (b?.semitones === "auto") semi = "auto";
    else {
      const n = Number(b?.semitones ?? 0);
      if (!Number.isInteger(n) || n < -12 || n > 12) return { ok: false, code: "bad_semitones", msg: "移調只能是 -12 到 12 的整數，或 auto" };
      semi = n;
    }
    const ps = b?.previewStart == null || b?.previewStart === "" ? null : Number(b.previewStart);
    const ss = b?.songSeconds == null ? null : Number(b.songSeconds);
    return { ok: true, o: {
      mode, engine, semitones: semi, rvcModel: engine === "rvc" ? str(b?.rvcModel, 80) : "",
      previewStart: ps != null && isFinite(ps) && ps >= 0 ? Math.round(ps * 10) / 10 : null,
      songSeconds: ss != null && isFinite(ss) && ss > 0 ? Math.round(ss * 10) / 10 : null,
      charId: str(b?.charId, 64), charName: str(b?.charName, 40), vocalDb: Math.max(-12, Math.min(12, Number(b?.vocalDb) || 0)),
    } };
  }

  // ---------------------------------------------------------------- iPhone
  async function createJob(req: Request, uid: string, b: any) {
    if (b?.private !== true) return fail(req, 400, "private", "送出前要勾「只供個人聆聽」");
    const v = opts(b);
    if (!v.ok) return fail(req, 400, v.code, v.msg);
    const song = b?.song || {}, ref = b?.ref || null;
    const songSize = Number(song.size) || 0, refSize = ref ? Number(ref.size) || 0 : 0;
    if (songSize <= 0) return fail(req, 400, "no_song", "沒有歌檔");
    if (songSize > MAX_SONG) return fail(req, 413, "too_big", "歌檔太大了（雲端信箱一個檔案最多 50 MB）");
    if (v.o.engine === "seedvc" && refSize <= 0) return fail(req, 400, "no_ref", "換成 TA 的聲音需要一段 TA 的參考音");
    if (refSize > MAX_REF) return fail(req, 413, "too_big", "參考音太大了（最多 10 MB）");
    if (v.o.engine === "rvc" && !v.o.rvcModel) return fail(req, 400, "rvc_missing", "沒有選 RVC 模型");
    if (await openCount(uid) >= MAX_OPEN) return fail(req, 429, "queue_full", "信箱裡還有 " + MAX_OPEN + " 首沒做完：等電腦做完一些，或刪掉幾首再送");
    const used = await bytesUsed(uid);
    if (used + songSize + refSize > MAX_USER_BYTES) return fail(req, 429, "box_full", "信箱裡的檔案已經有 " + Math.round(used / MB) + " MB 了（最多 " + MAX_USER_BYTES / MB + " MB）：先把做好的存起來，或刪掉幾首再送");
    const id = crypto.randomUUID(), t = now(), dir = uid + "/" + id + "/";
    const files: Row = { song: dir + "song." + extOf(str(song.name, 120), str(song.type, 60)) };
    if (refSize > 0) files.ref = dir + "ref." + extOf(str(ref.name, 120), str(ref.type, 60));
    v.o.bytes = { song: songSize, ref: refSize };   // 送出時說的大小：排隊前跟實際傳上來的比
    const row = { id, user_id: uid, origin: "phone", status: "uploading", title: str(b?.title, 80) || "沒有名字的歌", opts: v.o, files, progress: {}, attempts: 0,
      created_at: iso(t), updated_at: iso(t), expires_at: iso(t + KEEP_MS) };
    const ins = await rest("POST", "studio_jobs", row, "return=representation");
    const up: Row = { song: await signUpload(files.song) };
    if (files.ref) up.ref = await signUpload(files.ref);
    return json(req, 201, { job: view(Array.isArray(ins) && ins[0] ? ins[0] : row), upload: up, maxBytes: { song: MAX_SONG, ref: MAX_REF } });
  }
  async function queueJob(req: Request, uid: string, id: string) {
    const r = await ownJob(uid, id);
    if (!r) return fail(req, 404, "no_job", "信箱裡找不到這個工作（可能已經刪掉或過期了）");
    if (r.status !== "uploading") return json(req, 200, { job: view(r) });
    const have = await listFolder(uid + "/" + id);
    const name = (p?: string) => (p ? p.slice(p.lastIndexOf("/") + 1) : "");
    if (!have[name(r.files?.song)] || (r.files?.ref && !have[name(r.files.ref)])) return fail(req, 409, "upload_missing", "檔案還沒傳完整，再送一次");
    // 實際傳上來的大小：簽名網址只管路徑，不管大小，所以這裡再看一次
    const songBytes = have[name(r.files?.song)] || 0, refBytes = r.files?.ref ? have[name(r.files.ref)] || 0 : 0;
    const said = (r.opts && r.opts.bytes) || {};
    const off = (a: number, b: unknown) => b != null && Math.abs(a - Number(b)) > Math.max(64 * 1024, Number(b) * 0.05);
    const why = songBytes > MAX_SONG ? "歌檔太大了（雲端信箱一個檔案最多 50 MB）" : refBytes > MAX_REF ? "參考音太大了（最多 10 MB）"
      : off(songBytes, said.song) || (r.files?.ref && off(refBytes, said.ref)) ? "傳上來的檔案跟送出時說的大小不一樣，再送一次" : "";
    if (why) {
      await removeFiles(allFiles(r));
      await rest("DELETE", "studio_jobs?id=eq." + enc(id) + "&user_id=eq." + enc(uid) + "&status=eq.uploading");
      return fail(req, 413, "too_big", why);
    }
    const t = now();
    const l = await rest("PATCH", "studio_jobs?id=eq." + enc(id) + "&user_id=eq." + enc(uid) + "&status=eq.uploading", { status: "queued", updated_at: iso(t) }, "return=representation");
    return json(req, 200, { job: view(Array.isArray(l) && l[0] ? l[0] : { ...r, status: "queued" }) });
  }
  async function getJob(req: Request, uid: string, id: string) {
    const r = await ownJob(uid, id);
    if (!r || r.status === "canceled") return fail(req, 404, "no_job", "信箱裡找不到這個工作（可能已經刪掉或過期了）");
    const out: Row = { job: view(r) };
    if (r.status === "done") {
      const d: Row = {};
      for (const p of PARTS) if (r.files?.[p]) d[p] = await signDownload(r.files[p]);
      out.downloads = d;
    }
    return json(req, 200, out);
  }
  async function deleteJob(req: Request, uid: string, id: string) {
    const r = await ownJob(uid, id);
    if (!r) return json(req, 200, { deleted: true, was: "gone" });
    await removeFiles(allFiles(r));
    const t = now();
    if (r.status === "running") {   // 電腦正在做：標成取消，電腦下一次回報進度就會停
      await rest("PATCH", "studio_jobs?id=eq." + enc(id) + "&user_id=eq." + enc(uid), { status: "canceled", files: {}, updated_at: iso(t) });
    } else {
      await rest("DELETE", "studio_jobs?id=eq." + enc(id) + "&user_id=eq." + enc(uid));
    }
    return json(req, 200, { deleted: true, was: r.status });
  }
  async function status(req: Request, uid: string) {
    const pcs: Row[] = await rest("GET", "studio_pcs?select=*&user_id=eq." + enc(uid) + "&order=last_seen.desc&limit=3");
    const jobs: Row[] = await rest("GET", "studio_jobs?select=*&user_id=eq." + enc(uid) + "&status=neq.canceled&order=created_at.desc&limit=30");
    const t = now();
    return json(req, 200, {
      v: VERSION, now: t,
      pcs: (pcs || []).map((p) => ({ id: p.pc_id, name: p.name || "", lastSeen: ms(p.last_seen), online: t - ms(p.last_seen) < ONLINE_MS, info: p.info || {} })),
      jobs: (jobs || []).map(view),
      limits: { songMB: MAX_SONG / MB, refMB: MAX_REF / MB, keepDays: KEEP_MS / 86400_000, open: MAX_OPEN },
    });
  }

  // ---------------------------------------------------------------- 電腦
  const pcIdOf = (b: any) => str(b?.pc?.id ?? b?.pcId, 64).replace(/[^\w.-]/g, "");
  async function pcJob(uid: string, id: string, pc: string): Promise<Row | null> {
    const r = await ownJob(uid, id);
    return r && r.pc_id === pc ? r : null;
  }
  async function poll(req: Request, uid: string, b: any) {
    const pc = pcIdOf(b);
    if (!pc) return fail(req, 400, "no_pc", "少了電腦的代號");
    const t = now(), info = b?.pc || {};
    await rest("POST", "studio_pcs?on_conflict=user_id,pc_id", {
      user_id: uid, pc_id: pc, name: str(info.name, 60), last_seen: iso(t),
      info: { version: str(info.version, 20), gpu: info.gpu && typeof info.gpu === "object" ? { name: str(info.gpu.name, 80), vramMB: Number(info.gpu.vramMB) || 0 } : null,
        ready: !!info.ready, busy: !!info.busy, rvc: Array.isArray(info.rvc) ? info.rvc.slice(0, 20).map((x: unknown) => str(x, 80)) : [], loggedIn: true },
    }, "resolution=merge-duplicates,return=minimal");
    // 電腦重開過：它說自己沒在做、信箱卻記著「這台在做」的，放回排隊
    const active = Array.isArray(b?.active) ? b.active.map((x: unknown) => String(x)) : [];
    const mine: Row[] = await rest("GET", "studio_jobs?select=id,origin,files,attempts&user_id=eq." + enc(uid) + "&status=eq.running&pc_id=eq." + enc(pc) + "&limit=20");
    for (const r of mine || []) {
      if (active.includes(r.id)) continue;
      if (r.origin === "pc") {
        await rest("PATCH", "studio_jobs?id=eq." + enc(r.id) + "&status=eq.running", { status: "failed", error: { code: "restart", msg: "錄音室重新開過，這首沒有做完。" }, finished_at: iso(t), updated_at: iso(t) });
      } else if ((r.attempts || 0) >= MAX_ATTEMPTS) {
        // 同一首已經讓電腦重開（或當掉）三次：大概是這首本身有問題，不再放回去，免得卡住後面的每一首
        const l = await rest("PATCH", "studio_jobs?id=eq." + enc(r.id) + "&status=eq.running", { status: "failed", files: {}, error: { code: "restart", msg: "電腦試了三次都沒做完（每次做到一半錄音室就重新開了）。這首可能太長或檔案有問題，換一個版本再送。" }, finished_at: iso(t), updated_at: iso(t) }, "return=representation");
        if (Array.isArray(l) && l[0]) await removeFiles(inputFiles(r));
      } else {
        await rest("PATCH", "studio_jobs?id=eq." + enc(r.id) + "&status=eq.running", { status: "queued", pc_id: null, progress: {}, updated_at: iso(t) });
      }
    }
    if (!b?.want) return json(req, 200, { ok: true, now: t, job: null });
    const next: Row[] = await rest("GET", "studio_jobs?select=*&user_id=eq." + enc(uid) + "&status=eq.queued&attempts=lt." + MAX_ATTEMPTS + "&order=created_at.asc&limit=1");
    if (!next || !next[0]) return json(req, 200, { ok: true, now: t, job: null });
    const n = next[0];
    const got: Row[] = await rest("PATCH", "studio_jobs?id=eq." + enc(n.id) + "&status=eq.queued", {
      status: "running", pc_id: pc, started_at: iso(t), updated_at: iso(t), attempts: (n.attempts || 0) + 1, progress: { stage: "download" },
    }, "return=representation");
    if (!got || !got[0]) return json(req, 200, { ok: true, now: t, job: null });   // 剛好被別台拿走
    const r = got[0], inputs: Row = {};
    if (r.files?.song) inputs.song = await signDownload(r.files.song);
    if (r.files?.ref) inputs.ref = await signDownload(r.files.ref);
    return json(req, 200, { ok: true, now: t, job: { ...view(r), opts: r.opts || {} }, inputs, names: { song: r.files?.song ? r.files.song.slice(r.files.song.lastIndexOf("/") + 1) : "", ref: r.files?.ref ? r.files.ref.slice(r.files.ref.lastIndexOf("/") + 1) : "" } });
  }
  async function pcCreate(req: Request, uid: string, b: any) {
    const pc = pcIdOf(b);
    if (!pc) return fail(req, 400, "no_pc", "少了電腦的代號");
    if (b?.private !== true) return fail(req, 400, "private", "要勾「只供個人聆聽」");
    const v = opts(b);
    if (!v.ok) return fail(req, 400, v.code, v.msg);
    if (await openCount(uid) >= MAX_OPEN) return fail(req, 429, "queue_full", "信箱裡還有 " + MAX_OPEN + " 首沒做完");
    const id = crypto.randomUUID(), t = now();
    const row = { id, user_id: uid, origin: "pc", status: "running", title: str(b?.title, 80) || "沒有名字的歌", opts: v.o, files: {}, progress: { stage: "upload" }, attempts: 1,
      pc_id: pc, created_at: iso(t), updated_at: iso(t), started_at: iso(t), expires_at: iso(t + KEEP_MS) };
    const ins = await rest("POST", "studio_jobs", row, "return=representation");
    return json(req, 201, { job: view(Array.isArray(ins) && ins[0] ? ins[0] : row) });
  }
  async function pcProgress(req: Request, uid: string, id: string, b: any) {
    const pc = pcIdOf(b);
    const r = await pcJob(uid, id, pc);
    if (!r || r.status !== "running") return json(req, 200, { canceled: true, status: r ? r.status : "gone" });
    const p = b?.progress && typeof b.progress === "object" ? b.progress : {};
    const clean = { stage: str(p.stage, 20), frac: p.frac == null ? null : Math.max(0, Math.min(1, Number(p.frac) || 0)), eta: p.eta == null ? null : Math.max(0, Math.round(Number(p.eta) || 0)),
      note: str(p.note, 120), stages: Array.isArray(p.stages) ? p.stages.slice(0, 6).map((s: any) => ({ key: str(s?.key, 20), state: str(s?.state, 10), sec: s?.sec == null ? null : Number(s.sec) || 0 })) : [] };
    await rest("PATCH", "studio_jobs?id=eq." + enc(id) + "&status=eq.running", { progress: clean, updated_at: iso(now()) });
    return json(req, 200, { canceled: false });
  }
  async function pcUpload(req: Request, uid: string, id: string, b: any) {
    const pc = pcIdOf(b);
    const r = await pcJob(uid, id, pc);
    if (!r || r.status !== "running") return fail(req, 409, "canceled", "這個工作已經取消了", { canceled: true });
    const parts = b?.parts && typeof b.parts === "object" ? b.parts : {};
    const up: Row = {}, files: Row = { ...(r.files || {}) }, dir = uid + "/" + id + "/";
    for (const p of PARTS) {
      if (!parts[p]) continue;
      if ((Number(parts[p].size) || 0) > MAX_PART) return fail(req, 413, "too_big", "做好的檔太大了（超過 50 MB）");
      files[p] = dir + p + ".m4a";
      up[p] = await signUpload(files[p]);
    }
    if (!up.mix) return fail(req, 400, "no_mix", "少了混好的檔");
    const l = await rest("PATCH", "studio_jobs?id=eq." + enc(id) + "&status=eq.running", { files, updated_at: iso(now()) }, "return=representation");
    if (!Array.isArray(l) || !l[0]) return fail(req, 409, "canceled", "這個工作已經取消了", { canceled: true });   // 剛好在 iPhone 上取消了
    return json(req, 200, { upload: up });
  }
  async function pcDone(req: Request, uid: string, id: string, b: any) {
    const pc = pcIdOf(b);
    const r = await pcJob(uid, id, pc);
    if (!r || r.status !== "running") {
      if (r) await removeFiles(PARTS.map((p) => uid + "/" + id + "/" + p + ".m4a"));
      return fail(req, 409, "canceled", "這個工作已經取消了", { canceled: true });
    }
    const have = await listFolder(uid + "/" + id);
    if (!have["mix.m4a"]) return fail(req, 409, "upload_missing", "混好的檔還沒傳上來");
    const res = b?.result && typeof b.result === "object" ? b.result : {};
    const sizes: Row = {};
    for (const p of PARTS) if (have[p + ".m4a"]) sizes[p] = have[p + ".m4a"];
    const files: Row = {};
    for (const p of PARTS) if (have[p + ".m4a"]) files[p] = uid + "/" + id + "/" + p + ".m4a";
    const t = now();
    await removeFiles(inputFiles(r));   // 歌檔和參考音用完了
    const l = await rest("PATCH", "studio_jobs?id=eq." + enc(id) + "&status=eq.running", {
      status: "done", files, finished_at: iso(t), updated_at: iso(t), progress: { stage: "done" },
      result: { seconds: Number(res.seconds) || null, semitonesUsed: res.semitonesUsed == null ? null : Number(res.semitonesUsed), note: str(res.note, 120), songSeconds: Number(res.songSeconds) || null,
        previewStart: res.previewStart == null ? null : Number(res.previewStart), engine: str(res.engine, 10), sizes, pcName: str(res.pcName, 60) },
    }, "return=representation");
    if (!Array.isArray(l) || !l[0]) {   // 讀的時候還在做、寫的時候已經在 iPhone 上取消了：結果也不留
      await removeFiles(PARTS.map((p) => uid + "/" + id + "/" + p + ".m4a"));
      return fail(req, 409, "canceled", "這個工作已經取消了", { canceled: true });
    }
    return json(req, 200, { job: view(l[0]) });
  }
  async function pcFail(req: Request, uid: string, id: string, b: any) {
    const pc = pcIdOf(b);
    const r = await pcJob(uid, id, pc);
    if (!r) return json(req, 200, { ok: true });
    await removeFiles(allFiles(r));
    if (r.status === "running") {
      const e = b?.error || {}, t = now();
      await rest("PATCH", "studio_jobs?id=eq." + enc(id) + "&status=eq.running", { status: "failed", files: {}, error: { code: str(e.code, 30) || "failed", msg: str(e.msg, 200) || "電腦這次沒有做出來。" }, finished_at: iso(t), updated_at: iso(t) });
    }
    return json(req, 200, { ok: true });
  }

  // ---------------------------------------------------------------- 路由
  return async function handler(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const path = (url.pathname.replace(/^.*?\/studio(?=\/|$)/, "") || "/").replace(/\/+$/, "") || "/";
    if (req.method === "GET" && path === "/") {
      const s = await setup();
      return json(req, 200, { ok: true, v: VERSION, ready: s === "ok", ...(s === "ok" ? {} : { code: s, error: SETUP_MSG[s] || s }) });
    }
    const uid = await userOf(req);
    if (uid === null) return fail(req, 401, "auth", "要先登入餘溫才能用雲端信箱（登入可能過期了，重新登入一次）");
    if (!allowList().length) return fail(req, 503, "no_users", SETUP_MSG.no_users);
    if (!uid) return fail(req, 403, "not_allowed", "這個餘溫帳號不能用這個雲端信箱：換成架信箱時填在 STUDIO_USERS 的那個帳號登入");
    if (limited(uid)) return fail(req, 429, "rate", "請求太頻繁了，等一下再試");
    const s = await setup();
    if (s !== "ok") return fail(req, 503, s, SETUP_MSG[s] || s);
    let b: any = null;
    if (req.method === "POST") { try { b = await req.json(); } catch { b = {}; } }
    try {
      await sweep();
      let m: RegExpExecArray | null;
      if (req.method === "GET" && path === "/status") return await status(req, uid);
      if (req.method === "POST" && path === "/jobs") return await createJob(req, uid, b);
      if ((m = /^\/jobs\/([^/]+)\/queue$/.exec(path)) && req.method === "POST") return await queueJob(req, uid, m[1]);
      if ((m = /^\/jobs\/([^/]+)$/.exec(path))) {
        if (req.method === "GET") return await getJob(req, uid, m[1]);
        if (req.method === "DELETE") return await deleteJob(req, uid, m[1]);
      }
      if (req.method === "POST" && path === "/pc/poll") return await poll(req, uid, b);
      if (req.method === "POST" && path === "/pc/jobs") return await pcCreate(req, uid, b);
      if ((m = /^\/pc\/jobs\/([^/]+)\/(progress|upload|done|fail)$/.exec(path)) && req.method === "POST") {
        const f = { progress: pcProgress, upload: pcUpload, done: pcDone, fail: pcFail }[m[2] as "progress"];
        return await f(req, uid, m[1], b);
      }
      return fail(req, 404, "not_found", "沒有這個路徑");
    } catch (e) {
      console.error("[studio] failed:", (e as Error).message);
      const up = e as Up;
      if (up instanceof Up && String(up.message).startsWith("資料庫") && (up.status === 404 || /PGRST205|42P01/.test(JSON.stringify(up.body || "")))) {
        state.setup = "";   // 表不見了（被刪掉？）：下一次重新檢查，現在老實說
        return fail(req, 503, "no_table", SETUP_MSG.no_table);
      }
      return fail(req, 502, "upstream", "雲端信箱這次出了問題，等一下再試", { detail: String((e as Error).message || e).slice(0, 200) });
    }
  };
}

// Supabase Edge Functions（Deno）的進入點；在 Node 裡測試時不會執行
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") {
  D.serve(makeHandler({ get: (k: string) => D.env.get(k) }));
}
