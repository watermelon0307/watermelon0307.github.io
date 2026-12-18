import { makeUserOf } from '../_shared/user.ts'
import { originOk, siteList } from '../_shared/origins.ts'
import { validateCloud, executeCloud, deviceResult } from '../../../os/flow/cloud.mjs'

type Env = (name: string) => string
const uuid = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v)
export function handler(get: Env, fx: typeof fetch = fetch) {
  const rpc = async (uid: string | null, action: string, body: unknown) => {
    const key = get('SUPABASE_SERVICE_ROLE_KEY')
    if (!key) throw Error()
    const r = await fx(get('SUPABASE_URL') + '/rest/v1/rpc/warmth_flow_api', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_user: uid, p_action: action, p_body: body }),
    })
    if (!r.ok) throw Error()
    const text = await r.text()
    return text ? JSON.parse(text) : null
  }
  return async (req: Request) => {
    const origin = req.headers.get('origin') || ''
    const headers: Record<string, string> = {
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    }
    const reply = (status: number, body: unknown) => Response.json(body, { status, headers })
    if (origin && !originOk(origin, siteList(get('WARMTH_ORIGINS'))))
      return reply(403, { error: '來源未授權' })
    if (origin) headers['Access-Control-Allow-Origin'] = origin
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (req.method === 'GET') return reply(200, { version: 1, login: true })
    if (req.method !== 'POST') return reply(405, { error: '只接受 POST' })
    let body
    try {
      if (!req.headers.get('content-type')?.startsWith('application/json') || !req.body) throw Error()
      const reader = req.body.getReader()
      const decoder = new TextDecoder()
      let bytes = 0,
        raw = ''
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        if ((bytes += chunk.value.length) > 98000) {
          await reader.cancel()
          throw Error()
        }
        raw += decoder.decode(chunk.value, { stream: true })
      }
      body = JSON.parse(raw + decoder.decode())
      if (!body || typeof body.action !== 'string') throw Error()
    } catch {
      return reply(400, { error: '請求格式或大小錯誤' })
    }
    try {
      const action = body.action
      if (action === 'dispatch') {
        if (origin || !uuid(body.ticket)) return reply(403, { error: '排程無效' })
        const job = await rpc(null, 'claim', { ticket: body.ticket })
        if (!job?.lease) return reply(403, { error: '排程已失效' })
        let status = 'done',
          result
        try {
          result = await executeCloud(job.payload, job.probe === true)
        } catch {
          status = 'failed'
          result = { error: '請檢查輸入資料、節點設定及輸出上限' }
        }
        const saved = await rpc(null, 'finish', { id: job.id, lease: job.lease, status, result })
        return reply(saved ? 200 : 409, { saved: !!saved })
      }
      // A device may have been retired since the previous action. Check
      // the session again before returning a paused job or accepting data.
      const who = await makeUserOf(get, fx)(req)
      if (!who) return reply(401, { error: '請先登入餘溫' })
      let data
      if (action === 'submit') {
        try {
          data = validateCloud(body.job)
        } catch {
          return reply(400, { error: '工作流、參數或排程不符合雲端限制' })
        }
      } else if (['list', 'stop'].includes(action)) data = {}
      else if (['result', 'journal'].includes(action) && uuid(body.id)) data = { id: body.id }
      else if (['erase', 'cancel', 'pause', 'resume', 'review', 'take'].includes(action) && uuid(body.id)) {
        if (body.revision !== undefined || ['take', 'review'].includes(action)) {
          if (!Number.isSafeInteger(body.revision) || body.revision <= 0)
            return reply(400, { error: '請重新整理後再核對版本' })
        }
        data = { id: body.id, revision: body.revision }
        if (action === 'take') {
          if (!uuid(body.receipt) || body.confirm !== true)
            return reply(400, { error: '請核對並確認在這台裝置接手' })
          data = { ...data, receipt: body.receipt }
        }
      } else if (action === 'deviceFinish' && uuid(body.id) && uuid(body.receipt) && uuid(body.lease)) {
        const proof = { id: body.id, receipt: body.receipt, lease: body.lease }
        const job = await rpc(who.uid, 'deviceCheck', proof)
        if (!job) return reply(409, { error: '接手已失效，請核對執行收據' })
        try {
          data = { ...proof, result: deviceResult(job, body.result) }
        } catch {
          return reply(400, { error: '結果不符合已發布的版本，未寫入雲端' })
        }
      } else return reply(400, { error: '操作無效' })
      const result = await rpc(who.uid, action, data)
      if (!result) return reply(409, { error: '操作未完成，請重新整理任務狀態' })
      if (result.error && action === 'submit')
        return reply(409, {
          error: result.error === 'limit' ? '雲端任務已達上限' : '執行鍵衝突或時間超出範圍',
        })
      return reply(200, { result })
    } catch {
      return reply(503, { error: '暫時無法確認雲端狀態，請重新整理' })
    }
  }
}
const deno = (globalThis as any).Deno
if (deno && typeof deno.serve === 'function') deno.serve(handler((key) => deno.env.get(key) || ''))
