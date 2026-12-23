// GitHub：看 commits、issues、PR、releases，建立 issue，把筆記備份成一次 commit。
import { defineService } from '../registry.mjs';
import { toU8, b64, fromBytes, cleanPath, joinPath, encodePath } from '../http.mjs';
import { fail } from '../errors.mjs';
import { fileActions } from '../filein.mjs';

const API = 'https://api.github.com';
const cleanRepo = (r) => String(r || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^git@github\.com:/i, '').replace(/\.git$/, '').split('/').slice(0, 2).join('/');
const repoOf = (conn, p) => {
  const r = cleanRepo(p?.repo || conn.config.repo);
  if (!/^[\w.-]+\/[\w.-]+$/.test(r)) throw fail('setup', '還沒選儲存庫', { steps: ['格式是「帳號/儲存庫」，例如 octocat/notes', '也可以在這個連線的設定填一個預設的'] });
  return r;
};
async function api(conn, path, { headers = {}, ...o } = {}) {
  const url = API + path;
  return conn.fetch(url, { ...o, headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${await conn.secret('token', url)}`, ...headers } }).catch((e) => { throw limited(e); });
}
// GitHub 的次數限制回的是 403，不是 429；分清楚才不會叫人去改權限
function limited(e) {
  if (e.status === 403 && /rate limit|abuse|too quickly/i.test(e.detail)) return fail('rate', 'GitHub 說太頻繁了', { status: 403, retryAfter: e.retryAfter || 60, detail: e.detail, steps: ['等一下再試，或把執行間隔拉長'] });
  if (e.status === 409 && /empty/i.test(e.detail)) return Object.assign(e, { code: 'empty' });
  return e;
}
const day = (iso) => (iso || '').slice(0, 10), first = (s) => String(s || '').split('\n')[0];
const since = (days) => (+days > 0 ? new Date(Date.now() - days * 86400000).toISOString() : undefined);
const REPO = { id: 'repo', label: '儲存庫', type: 'text', vars: true, placeholder: '不填就用連線設定的', hint: '格式是「帳號/儲存庫」' }, LIMIT = { id: 'limit', label: '最多幾筆', type: 'number', default: 20, advanced: true };
const listOut = (id, name, sample, text) => [{ id, name, type: 'list', sample: [sample] }, { id: 'text', name: '整理成文字', type: 'text', sample: text }, { id: 'count', name: '數量', type: 'number', sample: 1 }];
const issueOf = (i) => ({ number: i.number, title: i.title, state: i.state, url: i.html_url, author: i.user?.login || '', labels: (i.labels || []).map((l) => l.name || l), createdAt: i.created_at, updatedAt: i.updated_at, body: i.body || '' });
const issuesText = (l) => l.map((i) => `- [#${i.number} ${i.title}](${i.url})（${i.author}，${day(i.updatedAt)}）`).join('\n');
const STATE = { id: 'state', label: '狀態', type: 'select', default: 'open', options: [{ v: 'open', label: '還沒處理' }, { v: 'closed', label: '已關閉' }, { v: 'all', label: '全部' }] };

// ── 檔案（備份）──
const rootOf = (conn) => conn.config.folder || '';
const refOf = (conn) => (conn.config.branch ? `?ref=${encodeURIComponent(conn.config.branch)}` : '');
const contentsUrl = (conn, path) => `/repos/${repoOf(conn)}/contents/${encodePath(joinPath(rootOf(conn), path))}`;
const shaOf = (conn, path, signal) => api(conn, contentsUrl(conn, path) + refOf(conn), { signal, accept: [404] }).then((r) => (r.status === 404 || Array.isArray(r.data) ? null : r.data?.sha), (e) => { if (e.code === 'empty') return null; throw e; });
const files = {
  async list(conn, path, { signal } = {}) {
    const r = await api(conn, contentsUrl(conn, path) + refOf(conn), { signal, accept: path ? [] : [404] }).catch((e) => { if (e.code === 'empty') return { data: [] }; throw e; });
    return (Array.isArray(r.data) ? r.data : []).map((f) => ({ name: f.name, path: path ? `${path}/${f.name}` : f.name, dir: f.type === 'dir', size: f.size || 0, at: null, etag: f.sha }));
  },
  async get(conn, path, { as, signal, onProgress }) { return fromBytes((await api(conn, contentsUrl(conn, path) + refOf(conn), { headers: { Accept: 'application/vnd.github.raw+json' }, as: 'bytes', signal, onProgress })).data, as); },   // raw 才拿得到 1 MB 以上的檔案
  async put(conn, path, data, { ifMatch, overwrite = true, message, signal } = {}) {
    const bytes = await toU8(data), sha = ifMatch || await shaOf(conn, path, signal);
    if (sha && !overwrite) throw fail('conflict', `「${path}」已經存在`, {});
    const r = await api(conn, contentsUrl(conn, path), { method: 'PUT', signal, timeout: 60, json: { message: message || `芝芝：更新 ${path}`, content: b64(bytes), sha: sha || undefined, branch: conn.config.branch || undefined } });
    return { path, etag: r.data?.content?.sha || null, size: bytes.length };
  },
  async remove(conn, path, { message, signal } = {}) { const sha = await shaOf(conn, path, signal); if (sha) await api(conn, contentsUrl(conn, path), { method: 'DELETE', signal, json: { message: message || `芝芝：刪除 ${path}`, sha, branch: conn.config.branch || undefined } }); },
  mkdir: async () => {},                                                            // Git 沒有空資料夾
  putMany
};
// 很多檔案合成一次 commit：一個檔案一次的話，歷史會很亂，也很快就碰到次數限制
async function putMany(conn, list, { message, remove = [], signal, onProgress } = {}) {
  const repo = `/repos/${repoOf(conn)}`, git = (path, json, method = 'POST') => api(conn, `${repo}/git/${path}`, { method, json, signal, timeout: 60 }).then((r) => r.data);
  const branch = conn.config.branch || (await api(conn, repo, { signal })).data.default_branch, ref = `heads/${encodePath(branch)}`;
  let head = await api(conn, `${repo}/git/ref/${ref}`, { signal, accept: [404] }).then((r) => r.data?.object?.sha, (e) => { if (e.code === 'empty') return null; throw e; }), rest = list, bytes = 0;
  if (!head) {                                                                     // 全新的儲存庫：第一個檔案要用另一個介面建立
    if (!list.length) return { count: 0, bytes: 0 };
    const r = await files.put(conn, list[0].path, list[0].data, { message, signal }); bytes += r.size; rest = list.slice(1);
    head = (await api(conn, `${repo}/git/ref/${ref}`, { signal })).data.object.sha;
  }
  const base = await api(conn, `${repo}/git/commits/${head}`, { signal }), tree = [], total = rest.length || 1;
  for (const [i, f] of rest.entries()) {
    const data = await toU8(f.data); bytes += data.length;
    const blob = await git('blobs', { content: b64(data), encoding: 'base64' }); tree.push({ path: joinPath(rootOf(conn), f.path), mode: '100644', type: 'blob', sha: blob.sha }); onProgress?.((i + 1) / total * 0.95, f.path);
  }
  if (remove.length) { const all = new Set((await api(conn, `${repo}/git/trees/${base.data.tree.sha}?recursive=1`, { signal })).data.tree.map((t) => t.path)); for (const p of remove.map((x) => joinPath(rootOf(conn), x))) if (all.has(p)) tree.push({ path: p, mode: '100644', type: 'blob', sha: null }); }   // 要刪的檔案本來就不在時，GitHub 會整筆拒絕
  if (!tree.length) return { count: list.length, bytes, commit: head };
  const next = await git('trees', { base_tree: base.data.tree.sha, tree });
  if (next.sha === base.data.tree.sha) { onProgress?.(1); return { count: list.length, bytes, commit: head, same: true }; }                                            // 內容一樣就不留空的 commit
  const commit = await git('commits', { message: message || `芝芝備份：${list.length} 個檔案`, tree: next.sha, parents: [head] });
  await git(`refs/${ref}`, { sha: commit.sha }, 'PATCH'); onProgress?.(1);
  return { count: list.length, bytes, commit: commit.sha, url: `https://github.com/${repoOf(conn)}/commit/${commit.sha}` };
}

async function test(conn) {
  const { data: who } = await api(conn, '/user', { timeout: 20 });
  if (!conn.config.repo) return { who: who.login, note: '' };
  const { data: repo } = await api(conn, `/repos/${repoOf(conn)}`, { hints: { 404: { message: `看不到「${cleanRepo(conn.config.repo)}」`, steps: ['名稱打錯，或這組權杖沒有選到這個儲存庫', '私人儲存庫要在權杖的 Repository access 裡勾選'] } } });
  return { who: who.login, note: `${repo.full_name}${repo.private ? '（私人）' : ''}`, warn: conn.allow.includes('update') && repo.permissions && !repo.permissions.push ? '這組權杖只能讀，不能備份進去' : !repo.private && conn.allow.includes('update') ? '這個儲存庫是公開的，備份進去的內容所有人都看得到' : '' };
}
export default defineService({
  id: 'github', name: 'GitHub', logo: 'github', group: 'dev', desc: '看專案進度、建立 issue、把筆記備份成 commit', keywords: 'git 程式 issue pr commit 備份',
  hosts: ['api.github.com'], how: 'direct', cors: 'ok', why: 'GitHub 允許網頁直接連，貼上權杖就能用。',
  auth: {
    type: 'token',
    fields: [
      { id: 'token', label: '存取權杖', type: 'secret', secret: true, required: true, placeholder: 'github_pat_…' },
      { id: 'repo', label: '儲存庫', type: 'text', placeholder: '帳號/儲存庫', hint: '備份和讀取預設用這一個，也可以整串網址貼上' },
      { id: 'folder', label: '備份放在哪個資料夾', type: 'text', placeholder: 'chizu', advanced: true },
      { id: 'branch', label: '分支', type: 'text', placeholder: '不填就用預設分支', advanced: true }
    ],
    help: [
      { text: '到 GitHub 建立一組細部權杖（Fine-grained token），只選你要用的儲存庫。', link: { label: '建立權杖', url: 'https://github.com/settings/personal-access-tokens/new' } },
      { text: '權限只開需要的：看 issue 和 PR 開 Issues、Pull requests 的讀取；要備份再開 Contents 的讀取和寫入。' },
      { text: '產生後馬上複製，離開那一頁就看不到了。' }
    ]
  },
  errors: { 401: { message: 'GitHub 不認得這組權杖', steps: ['權杖可能過期了，到 GitHub 重新產生一組'] }, 403: { message: '這組權杖沒有做這件事的權限', steps: ['到 GitHub 的權杖設定，把需要的權限打開', '公司或組織的儲存庫，可能要等管理員核准'] }, 404: { message: '在 GitHub 找不到，或這組權杖看不到', steps: ['檢查儲存庫名稱', '私人儲存庫要在權杖裡勾選'] }, 410: { message: '這個儲存庫關掉了 issue 功能', steps: ['到儲存庫的 Settings 打開 Issues'], code: 'forbidden' } },
  tidy: (c) => ({ ...c, repo: cleanRepo(c.repo), folder: cleanPath(c.folder), branch: (c.branch || '').trim() }),
  test, files,
  sign: async (conn, { url, headers }) => { const u = new URL(url || '/', API).href; return { url: u, headers: { 'X-GitHub-Api-Version': '2022-11-28', ...headers, Authorization: `Bearer ${await conn.secret('token', u)}` } }; },
  actions: [
    { id: 'list_commits', name: '讀取 commits', desc: '最近改了什麼', icon: 'git-commit-horizontal', level: 'read', fields: [REPO, { id: 'days', label: '最近幾天', type: 'number', default: 7 }, LIMIT], outputs: listOut('commits', 'commits', { sha: 'a1b2c3d', message: '修正日曆時區', author: 'octocat', at: '2026-05-01T08:00:00Z', url: 'https://github.com/…' }, '- 修正日曆時區（octocat，2026-05-01）'),
      run: async (conn, p, o) => { const { data } = await api(conn, `/repos/${repoOf(conn, p)}/commits`, { signal: o.signal, query: { since: since(p.days), per_page: Math.min(p.limit, 100), sha: conn.config.branch } }), commits = data.map((c) => ({ sha: c.sha.slice(0, 7), message: c.commit.message, author: c.author?.login || c.commit.author?.name || '', at: c.commit.author?.date, url: c.html_url })); return { commits, count: commits.length, text: commits.map((c) => `- [${first(c.message)}](${c.url})（${c.author}，${day(c.at)}）`).join('\n') }; } },
    { id: 'list_issues', name: '讀取 issues', desc: '還沒處理的問題', icon: 'circle-dot', level: 'read', fields: [REPO, STATE, { id: 'labels', label: '標籤', type: 'text', vars: true, placeholder: 'bug,help wanted' }, LIMIT], outputs: listOut('issues', 'issues', { number: 12, title: '日曆時區不對', state: 'open', url: 'https://github.com/…', author: 'octocat', labels: ['bug'] }, '- #12 日曆時區不對'),
      run: async (conn, p, o) => { const { data } = await api(conn, `/repos/${repoOf(conn, p)}/issues`, { signal: o.signal, query: { state: p.state, labels: p.labels, per_page: 100 } }), issues = data.filter((i) => !i.pull_request).slice(0, p.limit).map(issueOf); return { issues, count: issues.length, text: issuesText(issues) }; } },
    { id: 'list_pulls', name: '讀取 PR', desc: '等著審查或合併的變更', icon: 'git-pull-request', level: 'read', fields: [REPO, STATE, LIMIT], outputs: listOut('pulls', 'PR', { number: 15, title: '新增備份', state: 'open', url: 'https://github.com/…', author: 'octocat' }, '- #15 新增備份'),
      run: async (conn, p, o) => { const { data } = await api(conn, `/repos/${repoOf(conn, p)}/pulls`, { signal: o.signal, query: { state: p.state, per_page: Math.min(p.limit, 100) } }), pulls = data.map((i) => ({ ...issueOf(i), draft: !!i.draft, merged: !!i.merged_at })); return { pulls, count: pulls.length, text: issuesText(pulls) }; } },
    { id: 'list_releases', name: '讀取版本發布', desc: '有沒有出新版', icon: 'package', level: 'read', fields: [REPO, { ...LIMIT, default: 5 }], outputs: listOut('releases', '版本', { tag: 'v1.2.0', name: '1.2.0', at: '2026-05-01T08:00:00Z', url: 'https://github.com/…', notes: '修正…' }, '- 1.2.0（2026-05-01）'),
      run: async (conn, p, o) => { const { data } = await api(conn, `/repos/${repoOf(conn, p)}/releases`, { signal: o.signal, query: { per_page: p.limit } }), releases = data.map((r) => ({ tag: r.tag_name, name: r.name || r.tag_name, at: r.published_at || r.created_at, url: r.html_url, notes: r.body || '', prerelease: r.prerelease })); return { releases, count: releases.length, text: releases.map((r) => `- [${r.name}](${r.url})（${day(r.at)}）`).join('\n') }; } },
    { id: 'create_issue', name: '建立 issue', desc: '在儲存庫開一個 issue', icon: 'circle-plus', level: 'create', once: true, fields: [{ id: 'title', label: '標題', type: 'text', required: true, vars: true }, { id: 'body', label: '內容', type: 'longtext', vars: true }, REPO, { id: 'labels', label: '標籤', type: 'tags', advanced: true }], outputs: [{ id: 'url', name: '連結', type: 'text', sample: 'https://github.com/…/issues/12' }, { id: 'number', name: '編號', type: 'number', sample: 12 }],
      preview: (p) => `會在 GitHub ${p.repo || '預設的儲存庫'}建立 issue「${p.title}」`,
      run: async (conn, p, o) => { const { data } = await api(conn, `/repos/${repoOf(conn, p)}/issues`, { method: 'POST', signal: o.signal, json: { title: p.title, body: p.body || '', labels: p.labels?.length ? [].concat(p.labels) : undefined } }); return { url: data.html_url, number: data.number }; } },
    ...fileActions(files, { where: '備份資料夾' })
  ]
});
