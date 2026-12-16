// Compatible read-only tool names and arguments. Never use a shared Bilibili session.
import { type Args, choices, clean, get, int, str, tool, ToolError } from "./common.ts";
const bvid = str(12, "公開影片 BV 號");
export const biliTools = [
  tool("search_video", "搜尋 B 站影片", "搜尋公開影片。可按播放量、發布時間排序。", {
    keyword: str(80),
    page: int(1, 50),
    page_size: int(1, 20),
    order_type: choices("totalrank", "click", "pubdate", "dm", "stow", "scores"),
    time_start: str(10, "YYYY-MM-DD"),
    time_end: str(10, "YYYY-MM-DD"),
  }, ["keyword"]),
  tool("get_video_info", "影片資料", "以 BV 號查詢公開標題、簡介、UP 主及評論使用的 aid。", { bvid }, ["bvid"]),
  tool("get_video_subtitle", "公開字幕", "查詢影片已有的公開 CC 字幕。", {
    bvid,
    p: int(1, 999),
    format: choices("txt", "srt", "raw"),
  }, ["bvid"]),
  tool("get_comments", "查看公開評論", "輸入公開資源的數字編號，影片請使用 aid。", {
    oid: int(1, Number.MAX_SAFE_INTEGER),
    type: choices("video", "article", "dynamic", "audio"),
    page_index: int(1, 50),
    order: choices("time", "like"),
  }, ["oid"]),
];

function time(day: string, end = false) {
  const t = Date.parse(day + "T00:00:00Z");
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== day) {
    throw new ToolError("日期須為 YYYY-MM-DD");
  }
  return t / 1000 - 28800 + (end ? 86399 : 0);
}
const stamp = (s: number) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace(".", ",");

export async function bili(name: string, a: Args, fx: typeof fetch, signal: AbortSignal, base: string) {
  if (name.startsWith("get_video_") && !/^BV[a-zA-Z0-9]{10}$/.test(a.bvid)) {
    throw new ToolError("請填寫有效的 BV 號");
  }
  const api = async (path: string, query: Record<string, string>) => {
    const body = await get(fx, "https://api.bilibili.com/x/" + path + "?" + new URLSearchParams(query), signal, {
      Accept: "application/json",
      "Accept-Language": "zh-CN,zh;q=0.9",
      "User-Agent": "WarmthConnect/1.0 (+https://watermelon0307.github.io/)",
      Referer: "https://www.bilibili.com/",
    });
    const j = JSON.parse(body);
    if (j.code !== 0 || !j.data) {
      throw new ToolError("B 站未提供資料（" + (Number(j.code) || "來源異常") + "），請稍後再試");
    }
    return j.data;
  };
  if (name === "search_video") {
    const args: Record<string, string> = {
      search_type: "video",
      keyword: a.keyword.trim(),
      page: String(a.page || 1),
      page_size: String(a.page_size || 20),
      order: a.order_type || "totalrank",
    };
    if (a.time_start) args.pubtime_begin_s = String(time(a.time_start));
    if (a.time_end) args.pubtime_end_s = String(time(a.time_end, true));
    if (a.time_start && a.time_end && a.time_start > a.time_end) throw new ToolError("開始日期不能晚於結束日期");
    const data = await api("web-interface/search/type", args).catch((e) => {
      if (e instanceof ToolError && e.message.includes("HTTP 412")) {
        throw new ToolError("B 站暫時限制雲端搜尋，請在 B 站搜尋後用 BV 號查詢影片。");
      }
      throw e;
    });
    if (!Array.isArray(data.result) && data.numResults !== 0) throw new ToolError("B 站搜尋暫時無法使用");
    return {
      page: data.page,
      items: (data.result || []).filter((v: any) => /^BV[a-zA-Z0-9]{10}$/.test(v.bvid)).slice(0, a.page_size || 20)
        .map((v: any) => ({
          title: clean(v.title),
          bvid: v.bvid,
          aid: v.aid,
          author: clean(v.author),
          published: v.pubdate,
          views: v.play,
          url: "https://www.bilibili.com/video/" + v.bvid,
        })),
    };
  }
  if (name === "get_comments") {
    const ids: Record<string, string> = { video: "1", article: "12", dynamic: "17", audio: "14" };
    const data = await api("v2/reply", {
      type: ids[a.type || "video"],
      oid: String(a.oid),
      pn: String(a.page_index || 1),
      ps: "15",
      sort: a.order === "like" ? "2" : "0",
    });
    if (!data.page && !Array.isArray(data.replies)) throw new ToolError("這項資源的評論暫時無法讀取");
    return {
      page: a.page_index || 1,
      items: (data.replies || []).slice(0, 15).map((v: any) => ({
        text: clean(v.content?.message, 500),
        time: v.ctime,
        likes: v.like,
      })),
    };
  }
  if (name === "get_video_info") {
    const d = await api("web-interface/view", { bvid: a.bvid });
    if (!d.title || d.bvid !== a.bvid) throw new ToolError("查不到這個 BV 號的公開資料");
    return {
      title: clean(d.title),
      aid: d.aid,
      bvid: d.bvid,
      author: clean(d.owner?.name),
      description: clean(d.desc, 1000),
      duration: d.duration,
      views: d.stat?.view,
      url: "https://www.bilibili.com/video/" + d.bvid,
    };
  }
  const j = JSON.parse(
    await get(fx, base + "/functions/v1/bili?bvid=" + a.bvid + "&p=" + (a.p || 1) + "&dm=0", signal),
  );
  const cues = j.sub?.cues;
  if (!Array.isArray(cues) || !cues.length || j.p !== (a.p || 1)) {
    throw new ToolError(j.subWhy || "沒有這個分段的公開字幕");
  }
  const page = cues.slice(0, 300);
  return {
    language: j.sub.lan,
    truncated: page.length < cues.length,
    content: a.format === "raw"
      ? page
      : page.map((c, i) =>
        a.format === "srt" ? (i + 1) + "\n" + stamp(c.s) + " --> " + stamp(c.e) + "\n" + c.t : c.t
      ).join(a.format === "srt" ? "\n\n" : "\n"),
  };
}
