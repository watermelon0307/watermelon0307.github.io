// 兩步驟驗證：帳號開了驗證器、這張登入憑證卻只過了第一步（aal1）→ true，這時什麼都不該放行。
// user＝/auth/v1/user 的回應（裡面有 factors）；token 的簽章已經由那支 API 驗過，這裡只讀欄位。
export function needsSecond(user: any, token: string): boolean {
  if (!user || !Array.isArray(user.factors) || !user.factors.some((f: any) => f && f.status === "verified")) return false;
  try { return JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal !== "aal2"; } catch { return true; }
}
