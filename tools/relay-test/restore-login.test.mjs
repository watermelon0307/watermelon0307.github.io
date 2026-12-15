import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

let saved = { user: { id: 'a', email: 'a@example.test' }, refresh_token: 'fixture' };
const window = { location: { href: 'https://warmth.test/' }, localStorage: { getItem: () => JSON.stringify(saved) } };
runInNewContext(await readFile(new URL('../../yowen-supabase.js', import.meta.url), 'utf8'),
  { window, document: {}, URL, setTimeout, clearTimeout });
let error, thrown;
const auth = { async getSession() {
  if (thrown) throw error;
  return error ? { error } : { data: { session: saved } };
} };
const provider = window.YowenSupabaseAuth.create({
  supabaseUrl: window.location.href, supabasePublishableKey: 'test', redirectTo: window.location.href,
  createClient: () => ({ auth })
});
for (thrown of [true, false]) {
  for (const status of [503, 408, 429]) {
    error = { status, message: 'refresh token service unavailable' };
    const local = await provider.restore();
    assert.equal(local.id, 'a');
    assert.equal(local.offline, true);
    assert.equal(local.reason, status === 429 ? 'rate' : 'server');
  }
  error = { status: 400, code: 'refresh_token_not_found' };
  await assert.rejects(provider.restore(), { kind: 'session' });
}
error = null;
assert.equal((await provider.restore()).offline, undefined);
saved = null;
error = { status: 503 };
await assert.rejects(provider.restore(), { kind: 'server' });
console.log('登入恢復通過 10 組測試，涵蓋限流、逾時、故障、撤銷、恢復及無本機帳號');
