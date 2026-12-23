#!/usr/bin/env node
// 讓一個聊天室的農場往前一天（mini-pets.e2e.mjs 收成那一步用；只碰 DEV_DB 這個臨時資料庫）：node grow.mjs <聊天室 id>
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
const room = process.argv[2] || '', db = process.env.DEV_DB || '';
if (!/^[0-9a-f-]{36}$/.test(room) || !/^warmth_(social|x)_\w+$/.test(db)) { console.error('要給聊天室 id，而且只能用在測試資料庫'); process.exit(1); }
const sql = `begin; select set_config('warmth.pets','on',true); with v as materialized (select public.warmth_link__mini_rev('${room}') r) update public.warmth_mini_items set rev=(select r from v), data=data||jsonb_build_object('at',(data->>'at')::bigint-86400000,'wet',(data->>'wet')::bigint-86400000) where room_id='${room}' and kind='plot'; commit;`;
const r = spawnSync(join(process.env.PG_BIN || '', 'psql'), ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], { encoding: 'utf8' });
if (r.status) { console.error(r.stderr || String(r.error)); process.exit(1); }
