// 日期欄位記的是哪一種日子：做過的事（看完那天、下單日）、以後才會到的（期限、下次澆水）、每年都有的（生日）。
// 現成流程要知道該提醒哪一欄，問「這個月有幾筆」要知道看哪一欄，用的是同一份。
const YEARLY = /生日|紀念日|週年|忌日|命日/, DUE = /下次|到期|期限|截止|最晚|預定|預計|希望|交$|以前|之前|前$|有效/, PAST = /完|買|入手|收到|加入|建立|記錄|紀錄|那天$|上次|下單|好$/;
export const byDefaultToday = (f) => f.def === 'today' || f.default === 'today';
export const isYearly = (f) => YEARLY.test(f.name), isDue = (f) => DUE.test(f.name), isPast = (f) => !isDue(f) && !isYearly(f) && (byDefaultToday(f) || PAST.test(f.name));
