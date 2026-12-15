// A single repository is bound at process startup. No workflow input can
// change organization, branch scope, HTTP method or endpoint.
import { z } from 'zod'
import { boundedGet, required, ReadConnector, serve } from './connector-sdk.ts'
import { check } from '../../os/flow/graph.mjs'

const limit = z.number().int().min(1).max(30).optional()
const page = z.number().int().min(1).max(100).optional()
const repo = z.object({
  full_name: z.string().max(160),
  default_branch: z.string().max(512),
  private: z.boolean(),
  archived: z.boolean(),
  language: z.string().max(128).nullable(),
  pushed_at: z.string().nullable(),
})
const issue = z.object({
  number: z.number().int().positive(),
  title: z.string().max(1024),
  state: z.enum(['open', 'closed']),
  updated_at: z.string().max(64),
})
const run = z.object({
  id: z.number().int().positive(),
  name: z.string().max(512).nullable(),
  status: z.string().max(100),
  conclusion: z.string().max(100).nullable(),
  updated_at: z.string().max(64),
})
const features = ['repo', 'issues', 'runs']
export function github(
  repository: string,
  allow: string[],
  access: string,
  legacy = false,
  send: typeof fetch = fetch,
) {
  check(
    /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/.test(repository),
    '請指定一個帳號與儲存庫名稱',
  )
  check(allow.length > 0 && allow.every((k) => features.includes(k)), '請指定 GitHub 唯讀功能')
  const service = new ReadConnector('warmth-github', '1.0.0', legacy)
  async function get(path: string, params: Record<string, string>, signal: AbortSignal) {
    const url = new URL('https://api.github.com/repos/' + repository + path)
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    return JSON.parse(await boundedGet(url, access, signal, send))
  }
  if (allow.includes('repo'))
    service.add({
      name: 'github.repository',
      description: 'Read project status and default branch of ' + repository + '.',
      input: z.strictObject({}),
      output: repo,
      async read(_, signal) {
        const result = repo.parse(await get('', {}, signal))
        check(result.full_name.toLowerCase() === repository.toLowerCase(), '儲存庫與設定不符')
        return result
      },
    })
  if (allow.includes('issues'))
    service.add({
      name: 'github.issues',
      description:
        'List issue titles and status for ' + repository + '. Excludes pull requests and message bodies.',
      input: z.strictObject({ state: z.enum(['open', 'closed', 'all']).optional(), page, limit }),
      output: z.object({
        repository: z.string(),
        issues: z.array(issue).max(30),
        page: z.number().int(),
        possiblyMore: z.boolean(),
      }),
      async read({ state, page = 1, limit = 10 }, signal) {
        const rows = z
          .array(z.record(z.string(), z.unknown()))
          .max(limit)
          .parse(
            await get(
              '/issues',
              {
                state: state || 'open',
                sort: 'updated',
                direction: 'desc',
                page: String(page),
                per_page: String(limit),
              },
              signal,
            ),
          )
        return {
          repository,
          issues: rows.filter((r) => !Object.hasOwn(r, 'pull_request')).map((r) => issue.parse(r)),
          page,
          possiblyMore: rows.length === limit,
        }
      },
    })
  if (allow.includes('runs'))
    service.add({
      name: 'github.runs',
      description: 'Check GitHub Actions results for ' + repository + '. No logs, artifacts or job input.',
      input: z.strictObject({ page, limit }),
      output: z.object({
        repository: z.string(),
        runs: z.array(run).max(30),
        page: z.number().int(),
        total: z.number().int().nonnegative(),
      }),
      async read({ page = 1, limit = 10 }, signal) {
        const result = z
          .object({ total_count: z.number().int().nonnegative(), workflow_runs: z.array(run).max(limit) })
          .parse(await get('/actions/runs', { page: String(page), per_page: String(limit) }, signal))
        return { repository, runs: result.workflow_runs, page, total: result.total_count }
      },
    })
  return service.server
}
if (import.meta.main) {
  const [repository, ...features] = process.argv.slice(2).filter((s) => s !== '--legacy')
  const access = required('WARMTH_GITHUB_TOKEN')
  await serve((legacy) => github(repository, features, access, legacy))
}
