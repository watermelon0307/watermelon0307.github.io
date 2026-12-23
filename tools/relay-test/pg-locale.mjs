// 測試用的資料庫照正式站的文字規則開：ICU en-US（排序、大小寫、文字比對裡「數字」「字」的範圍都和 C 不一樣）。
// 這台的 PostgreSQL 沒有 ICU 才退回 C。用法：initLocale((flags) => 跑 initdb，成功回 true)
export const LOCALES = [['--locale=C', '--encoding=UTF8', '--locale-provider=icu', '--icu-locale=en-US'], ['--locale=C', '--encoding=UTF8']]
export async function initLocale(run) { let last; for (const flags of LOCALES) { try { return await run(flags) } catch (e) { last = e } } throw last }
export function initLocaleSync(run) { let r; for (const flags of LOCALES) { r = run(flags); if (r.status === 0) break } return r }
