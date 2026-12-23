// 看懂錯誤：把一次失敗的執行翻成「發生什麼、為什麼、可以怎麼修」。
import { resumeRun } from './runner.mjs';

const again = (run) => ({ text: '修好之後，從失敗的那一步接著跑，前面做完的不會重做', action: { label: '從失敗的地方重新執行', run: () => resumeRun(run.id, { from: 'failed' }) } });
export function diagnose(run) {
  const key = run.error?.node || Object.keys(run.nodes || {}).find((k) => run.nodes[k].status === 'failed') || null, name = run.flow?.nodes?.find((n) => n.id === key)?.name || '';
  const status = run.nodes?.[key]?.error?.status, code = run.error?.code || (status ? String(status) : 'unknown');
  const why = status === 401 ? '對方拒絕了目前的登入憑證，這一步沒有完成。' : run.error?.message || '這次執行沒有完成。';
  return { title: name ? `「${name}」沒有成功` : '這次執行沒有成功', why, node: key, steps: [again(run)], canResume: ['failed', 'timed_out', 'partial', 'cancelled'].includes(run.status), code };
}
