// 寵物這裡的日期都不寫星期，一行才放得下
import { fmtDate as full } from '../../core/time.mjs';
export const fmtDate = (v) => full(v, { week: false });
