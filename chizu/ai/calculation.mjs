// 純算式才走本機計算。保留日期、電話、收支與清單原本的入口。
export function mathQuestion(text) {
  if (!text || text.length > 84 || /[\r\n\u2028\u2029]/.test(text)) return;
  const raw = text.normalize('NFKC').trim().replace(/[。?!]+$/, '').trim();
  if (!/[0-9]/.test(raw)) return;
  const body = raw.replace(/^(?:請問|请问)?\s*(?:(?:請|请)?(?:幫我|帮我|替我)?(?:算一算|算一下|計算|计算|算算|算|換算|换算)|calculate\s+|what(?:'s| is)\s+)?\s*[:，,]?\s*/i, '');
  const base = body.replace(/\s*(?:(?:等[於于]|=)\s*(?:多少[錢钱]?|幾|几)?|(?:是|有)?(?:多少[錢钱]?|幾|几))$/, '').trim();
  const explicit = body !== raw || base !== body;
  const expr = base.replace(/[−–]/g,'-').replace(/乘以?|[xX*]/g,'×').replace(/除以|\//g,'÷')
    .replace(/加上?/g,'+').replace(/[減减]去?/g,'-').replace(/(?:轉|转)?[換换](?:算)?(?:成|為|为)?/g,'換')
    .replace(/小时/g,'小時').replace(/分钟/g,'分鐘').replace(/千米/g,'公里').replace(/千克/g,'公斤');
  if (!expr || !/^[+\-(\s\d.]/.test(expr) || /[+×÷-]\s*[+×÷]/.test(expr)) return;
  const units = /公里|公尺|公分|毫米|公釐|英里|英尺|英吋|公斤|公克|毫克|公升|毫升|小時|分鐘|秒鐘?|元/g;
  if (/[^\d+×÷.()\s%換的-]/.test(expr.replace(units,''))) return;
  if (!/[×÷+換]|.-|的\s*\d+(?:\.\d+)?\s*%/.test(expr)) return;
  if (!/\d.*\d/.test(expr) && !expr.includes('換')) return;
  if (!explicit && (/元/.test(expr) || /^\d+(?:[-/]\d+)+$/.test(base)
      || /^[+-]/.test(expr) || /(?:\d\s*(?:小時|分鐘|秒))/.test(expr) && !/換/.test(expr))) return;
  return {name:'local_math', args:{expression:expr}};
}

export async function solveLocal(expression) {
  const q = typeof expression === 'string' && expression.length <= 80 && mathQuestion('算' + expression.trim());
  if (!q) throw Error('請確認算式，例如 120 × 3 + 50。');
  const { evaluateNote } = await import('../calc/calcnote.mjs');
  const [row] = evaluateNote(q.args.expression);
  if (row?.kind !== 'value' || row.error || !row.display) throw Error(row?.error || '請確認算式。');
  return { message:q.args.expression + ' = ' + row.display, data:{ result:row.display } };
}
