// 測速用的碼表（毫秒）：算這支測試真的用掉的處理器時間，不是牆上時鐘。
// 很多測試同時跑的時候，排隊等處理器的時間就不會被當成「程式變慢了」。
export const cpu = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };
