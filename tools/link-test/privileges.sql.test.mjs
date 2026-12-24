// 整個好友系統的資料庫權限：表碰不到、內部函式叫不到、每個函式都鎖住 search_path、沒登入什麼都不能做。只用本機臨時 PostgreSQL。
import { strict as assert } from 'node:assert'
import { withRoomDatabase } from './rooms-postgres.mjs'

const ok = (t) => console.log('✓ ' + t)
await withRoomDatabase(null, async ({ db, connect }) => {
  const rows = async (sql, ...v) => (await db.query(sql, v)).rows
  const fns = await rows(`select p.oid::regprocedure::text sig, p.proname name, p.prosecdef definer, coalesce(array_to_string(p.proconfig, ','), '') conf,
      has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth, p.prorettype = 'trigger'::regtype trig,
      coalesce((select bool_or(a.grantee = 0) from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.privilege_type = 'EXECUTE'), false) pub
    from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'warmth\\_link%' or p.proname like 'warmth\\_mini%' or p.proname like 'warmth\\_friend%')`)
  assert.ok(fns.length > 120, '函式數量不對：' + fns.length)
  const list = (f) => fns.filter(f).map((x) => x.sig)
  assert.deepEqual(list((x) => x.anon || x.pub), [], '沒登入的人叫得到')
  assert.deepEqual(list((x) => x.name.startsWith('warmth_link__') && x.auth), [], '內部函式被開放了')
  assert.deepEqual(list((x) => !/search_path=/.test(x.conf)), [], '沒有鎖住 search_path')
  assert.deepEqual(list((x) => x.auth && !x.definer && x.name !== 'warmth_link_direct_pair'), [], '開放的函式要用 security definer，權限自己檢查（direct_pair 是用本人的權限呼叫兩次 direct，不用開）')
  ok(`${fns.length} 個函式：沒登入叫不到、內部的叫不到、search_path 都鎖住`)
  const tabs = await rows(`select c.relname name, c.relrowsecurity rls, coalesce(bool_or(has_table_privilege(r, c.oid, p)), false) open
    from pg_class c cross join unnest(array['anon','authenticated']) r cross join unnest(array['select','insert','update','delete','truncate']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and (c.relname like 'warmth\\_link%' or c.relname like 'warmth\\_mini%' or c.relname like 'warmth\\_friend%') group by 1, 2`)
  assert.deepEqual(tabs.filter((t) => !t.rls).map((t) => t.name), [], '沒有開 RLS')
  assert.deepEqual(tabs.filter((t) => t.open && t.name !== 'warmth_friend_pulse').map((t) => t.name), [], '表可以直接讀寫（只有喚醒用的 pulse 可以讀自己的那一列）')
  ok(`${tabs.length} 張表：都有 RLS，瀏覽器碰不到`)
  // 沒登入、登入但沒有名片：每一個開放的函式都要乾淨地拒絕，不能露出資料
  const anon = await connect(); await anon.query('set role authenticated')
  const open = await rows(`select p.proname name, array(select format_type(t, null) from unnest(p.proargtypes) with ordinality u(t, i) order by i limit p.pronargs - p.pronargdefaults) need
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'warmth\\_link\\_%' and p.proname not like 'warmth\\_link\\_\\_%' and has_function_privilege('authenticated', p.oid, 'execute')`)
  const loose = []
  for (const f of open) try { const r = await anon.query(`select public.${f.name}(${f.need.map((t) => `null::${t}`).join(', ')}) v`); if (r.rows[0]?.v != null) loose.push(f.name + ' → ' + JSON.stringify(r.rows[0].v).slice(0, 80)) } catch (e) { if (!/^LINK_/.test(e.message)) loose.push(f.name + '：' + e.message.slice(0, 100)) }
  assert.deepEqual(loose, [], '沒登入也有回應，或錯誤不是 LINK_XXX')
  ok(`${open.length} 個開放的函式：沒有登入身分一律回 LINK_ 錯誤`)
})
