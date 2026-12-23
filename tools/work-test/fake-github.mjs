/* 測試用的假 GitHub：照官方 REST 的形狀回答 repos、branches、git database，資料全在記憶體，不連外。 */
import { createHash } from 'node:crypto';
const sha = (kind, body) => createHash('sha1').update(Buffer.concat([Buffer.from(kind + ' ' + body.length + '\0'), body])).digest('hex');
export const FULL = 'github_pat_' + 'A1b2C3d4E5'.repeat(6), READ = 'github_pat_' + 'ReadOnly00'.repeat(6);

export function fakeGitHub() {
  const blobs = new Map(), trees = new Map(), commits = new Map(), repos = new Map(), log = [];
  const g = { log, limited: false, partial: false, drop: null, before: null };
  const blob = (body) => { const b = Buffer.from(body), id = sha('blob', b); blobs.set(id, b); return id; };
  const tree = (files) => { const id = sha('tree', Buffer.from(JSON.stringify(Object.entries(files).sort()))); trees.set(id, files); return id; };
  const commit = (t, parents, message) => { const id = sha('commit', Buffer.from(JSON.stringify([t, parents, message, commits.size]))); commits.set(id, { tree: t, parents, message }); return id; };
  g.add = (name, files, { priv = true, branch = 'main', about = '' } = {}) => {
    const flat = {}; for (const [path, body] of Object.entries(files)) flat[path] = body?.mode ? { mode: body.mode, sha: body.sha || blob(body.text) } : { mode: '100644', sha: blob(body) };
    repos.set(name, { priv, about, branch, refs: { [branch]: commit(tree(flat), [], 'init') } });
  };
  g.files = (name, branch) => trees.get(commits.get(repos.get(name).refs[branch]).tree);
  g.text = (name, branch, path) => { const f = g.files(name, branch)[path]; return f && blobs.get(f.sha).toString(); };
  g.refs = (name) => repos.get(name).refs;
  g.commit = (id) => commits.get(id);
  // 別人在 GitHub 上推了一次
  g.edit = (name, branch, changes) => {
    const r = repos.get(name), next = { ...g.files(name, branch) };
    for (const [path, body] of Object.entries(changes)) { if (body === null) delete next[path]; else next[path] = { mode: next[path]?.mode || '100644', sha: blob(body) }; }
    r.refs[branch] = commit(tree(next), [r.refs[branch]], 'someone else');
  };
  const list = (files, deep, prefix = '') => {
    const rows = [], dirs = new Map();
    for (const [path, f] of Object.entries(files)) {
      const parts = path.split('/');
      for (let i = 1; i < parts.length; i++) {
        const dir = parts.slice(0, i).join('/');
        if (!dirs.has(dir)) { const sub = Object.fromEntries(Object.entries(files).filter(([p]) => p.startsWith(dir + '/')).map(([p, x]) => [p.slice(dir.length + 1), x])); dirs.set(dir, tree(sub)); }
      }
      if (deep || parts.length === 1) rows.push({ path: prefix + path, mode: f.mode, type: f.mode === '160000' ? 'commit' : 'blob', sha: f.sha, size: f.size ?? blobs.get(f.sha)?.length });
    }
    for (const [dir, id] of dirs) if (deep || !dir.includes('/')) rows.push({ path: dir, mode: '040000', type: 'tree', sha: id });
    return rows;
  };
  const isFF = (from, to) => { const seen = [to]; while (seen.length) { const id = seen.pop(); if (id === from) return true; seen.push(...(commits.get(id)?.parents || [])); } return false; };
  g.handle = (method, url, headers = {}, raw = '') => {
    const u = new URL(url), token = (headers.authorization || headers.Authorization || '').replace(/^Bearer /, ''), body = raw ? JSON.parse(raw) : null;
    if (u.origin !== 'https://api.github.com') throw new Error('連到別的地方了：' + url);
    log.push({ method, path: decodeURIComponent(u.pathname) + u.search, token, body });
    const ok = (json, status = 200) => ({ status, json }), no = (status, message, h) => ({ status, json: { message }, headers: h });
    g.before?.(method, u.pathname, body);
    if (g.limited) return no(403, 'API rate limit exceeded', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800) });
    if (token && token !== FULL && token !== READ) return no(401, 'Bad credentials');
    if (u.pathname === '/user') return token ? ok({ login: 'demo-user', name: 'Demo', email: null }) : no(401, 'Requires authentication');
    const shape = (n, r) => ({ full_name: n, private: r.priv, default_branch: r.branch, pushed_at: '2026-12-20T03:00:00Z', description: r.about, archived: false, permissions: { push: !!token } });
    if (u.pathname === '/user/repos') return u.searchParams.get('page') === '1' ? ok([...repos].map(([n, r]) => shape(n, r))) : ok([]);
    const m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(u.pathname), name = m && decodeURIComponent(m[1]), r = repos.get(name), rest = m?.[2] || '';
    if (!r || r.priv && !token) return no(404, 'Not Found');
    if (!rest) return ok(shape(name, r));
    if (rest === '/branches') return u.searchParams.get('page') === '1' ? ok(Object.entries(r.refs).map(([n, id]) => ({ name: n, commit: { sha: id } }))) : ok([]);
    let x = /^\/git\/ref\/heads\/(.+)$/.exec(rest);
    if (x && method === 'GET') { const id = r.refs[decodeURIComponent(x[1])]; return id ? ok({ ref: 'refs/heads/' + x[1], object: { type: 'commit', sha: id } }) : no(404, 'Not Found'); }
    x = /^\/git\/commits\/(\w+)$/.exec(rest); if (x) return commits.has(x[1]) ? ok({ sha: x[1], tree: { sha: commits.get(x[1]).tree } }) : no(404, 'Not Found');
    x = /^\/git\/trees\/(\w+)$/.exec(rest);
    if (x) {
      const deep = u.searchParams.has('recursive'), files = trees.get(x[1]); if (!files) return no(404, 'Not Found');
      const rows = list(files, deep); return ok({ sha: x[1], tree: deep && g.partial ? rows.filter((f) => !f.path.includes('/')) : rows, truncated: deep && g.partial });
    }
    x = /^\/git\/blobs\/(\w+)$/.exec(rest); if (x) return blobs.has(x[1]) ? ok({ sha: x[1], encoding: 'base64', content: blobs.get(x[1]).toString('base64').replace(/(.{60})/g, '$1\n') }) : no(404, 'Not Found');
    if (method === 'GET') return no(404, 'Not Found');
    if (token !== FULL) return no(403, 'Resource not accessible by personal access token');
    if (method === 'POST' && rest === '/git/blobs') return ok({ sha: blob(Buffer.from(body.content, body.encoding)) }, 201);
    if (method === 'POST' && rest === '/git/trees') { const next = { ...trees.get(body.base_tree) }; for (const f of body.tree) next[f.path] = { mode: f.mode, sha: f.sha }; return ok({ sha: tree(next) }, 201); }
    if (method === 'POST' && rest === '/git/commits') return ok({ sha: commit(body.tree, body.parents, body.message) }, 201);
    if (method === 'POST' && rest === '/git/refs') {
      const n = body.ref.replace('refs/heads/', ''); if (r.refs[n]) return no(422, 'Reference already exists');
      r.refs[n] = body.sha; if (g.drop === 'ref') { g.drop = null; return { drop: true }; } return ok({ ref: body.ref, object: { sha: body.sha } }, 201);
    }
    x = /^\/git\/refs\/heads\/(.+)$/.exec(rest);
    if (x && method === 'PATCH') { const n = decodeURIComponent(x[1]); if (body.force !== false) throw new Error('強制推送'); if (!isFF(r.refs[n], body.sha)) return no(422, 'Update is not a fast forward'); r.refs[n] = body.sha; return ok({ object: { sha: body.sha } }); }
    throw new Error('沒想到的請求：' + method + ' ' + rest);
  };
  // 給 node 測試用的 fetch
  g.fetch = async (url, init = {}) => {
    if (init.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    if (init.credentials !== 'omit' || init.redirect !== 'error' || init.cache !== 'no-store') throw new Error('連線選項被放寬了');
    const a = g.handle(init.method || 'GET', url, init.headers, init.body); if (a.drop) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(a.json), { status: a.status, headers: a.headers });
  };
  return g;
}
export const SAMPLE = {
  'README.md': '# 散步地圖\n\n給兩個人用的小工具。\n\n- 記路線\n- 記天氣\n',
  'src/app.js': 'const start = () => {\n  console.log("出門");\n};\nstart();\n',
  'src/lib/route.js': 'export const route = [];\n',
  'win.txt': '第一行\r\n第二行\r\n第三行\r\n',
  'run.sh': { mode: '100755', text: '#!/bin/sh\necho hi\n' },
  'logo.png': 'not-a-real-png',
  'big.txt': 'x'.repeat(140000),
  '.env.example': 'TOKEN=\n',
};
