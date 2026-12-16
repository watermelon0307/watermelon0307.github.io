// Public China site only. The official coupon server needs a separate personal grant.
import { parseHTML } from "./deps.ts";
import { type Args, choices, clean, get, int, str, tool, ToolError } from "./common.ts";

const categories: Record<string, string> = {
  "漢堡": "burger",
  "小食": "snacks-3",
  "甜品": "Dessert-11",
  "飲品": "beverage-2",
  "早餐": "breakfast",
  "開心樂園餐": "happy-meals",
};
const site = "https://www.mcdonalds.com.cn";
export const mcdTools = [
  tool("mcd_news", "麥當勞活動與新品", "查詢麥當勞中國官網公告，日期是發布日。活動有效期以官方原文為準。", {
    limit: int(1, 20),
  }),
  tool("mcd_menu", "麥當勞公開菜單", "依分類查看中國官網餐點與原文連結，實際供應以餐廳為準。", {
    category: choices(...Object.keys(categories)),
  }),
  tool("mcd_product", "查詢餐點資料", "從公開菜單的 product 欄取餐點代號，查詢官網餐點資料。", {
    product: str(120, "菜單傳回的餐點代號，例如 Big-Mac"),
  }, ["product"]),
];

export async function mcd(name: string, a: Args, fx: typeof fetch, signal: AbortSignal) {
  const category = a.category || "漢堡";
  if (name === "mcd_product" && !/^[a-z0-9\p{Script=Han}][a-z0-9\p{Script=Han}_.-]{0,119}$/iu.test(a.product)) {
    throw new ToolError("請從公開菜單選擇完整餐點代號");
  }
  const path = name === "mcd_news"
    ? "/"
    : name === "mcd_menu"
    ? "/index/Food/menu/" + categories[category]
    : "/product/" + encodeURIComponent(a.product);
  const source = site + path;
  const { document: doc } = parseHTML(await get(fx, source, signal));
  if (name === "mcd_product") {
    const sizes = Array.from(
      doc.querySelectorAll(".classified-table .table-nav li"),
      (el: any) => clean(el.textContent),
    );
    const servings = Array.from(doc.querySelectorAll(".classified-table table"), (table: any, i) => ({
      serving: sizes[i] || "",
      nutrition: Array.from(table.querySelectorAll("td"), (td: any) => clean(td.textContent)).filter(Boolean),
    })).filter((item) => item.nutrition.length);
    if (!servings.length) throw new ToolError("官網暫無這項餐點的公開營養標示");
    return { source, product: clean(doc.title), servings };
  }
  const items = new Map<string, unknown>();
  for (const link of doc.querySelectorAll("a[href]")) {
    let url: URL;
    try {
      url = new URL(link.getAttribute("href")!, site);
    } catch {
      continue;
    }
    if (url.origin !== site || url.username || url.password) continue;
    if (name === "mcd_news" && url.pathname.startsWith("/news/")) {
      const title = clean(link.querySelector("h4")?.textContent);
      const published = clean(link.querySelector("time")?.textContent);
      if (published && title) items.set(url.pathname, { title, published, url: url.href });
    }
    if (name === "mcd_menu" && url.pathname.startsWith("/product/")) {
      const title = clean(link.querySelector(".name")?.textContent);
      if (title) {
        items.set(url.pathname, { title, product: decodeURIComponent(url.pathname.slice(9)), url: url.href });
      }
    }
  }
  if (!items.size) throw new ToolError("官網暫時無法讀取，請直接查看麥當勞中國官網");
  if (name === "mcd_news") {
    return {
      source,
      notice: "日期為發布日，請到官方原文確認適用門市和活動期限。",
      items: [...items.values()].slice(0, a.limit || 8),
    };
  }
  return { source, category, items: [...items.values()].slice(0, 80) };
}
