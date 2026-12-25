// 自動部署只挑真的改到的函式：node tools/deploy/changed-functions.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changed, bundle } from '../../.github/scripts/changed-functions.mjs';

const yml = readFileSync('.github/workflows/backend-deploy.yml', 'utf8'), ALL = yml.match(/ALL_FNS: (.+)/)[1].trim().split(' ');
for (const n of ALL) assert.ok(bundle(n).size, n + ' 找得到 index.ts');
assert.deepEqual(changed(['supabase/functions/llm/index.ts', 'os/me/hub.js'], ALL), ['llm']);
assert.deepEqual(changed(['supabase/functions/llm/handler_test.ts', 'supabase/functions/llm/README.md', 'supabase/migrations/20270310_x.sql', ''], ALL), []);
const shared = changed(['supabase/functions/_shared/user.ts'], ALL); assert.ok(shared.includes('mcp') && shared.length > 1 && shared.length < ALL.length, shared.join());
assert.deepEqual(changed(['supabase/functions/oc-studio/index.ts'], ALL), [], '清單外的函式不自動部署');
// 自動觸發時不碰資料庫、不寫付費內容；手動照舊
assert.match(yml, /push:\n    branches: \[main\]\n    paths: \["supabase\/functions\/\*\*"\]/);
assert.match(yml, /MIG: \$\{\{ github\.event_name == 'push' && 'skip' \|\| inputs\.migrations \}\}/);
assert.match(yml, /if: env\.MIG != 'skip'/); assert.ok(!/if: inputs\.(migrations|functions)/.test(yml));
console.log('✓ 自動部署只挑改到的函式，不碰資料庫');
