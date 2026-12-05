// 精選聲音庫（os/voice-lib.js）的整理小工具
//
//   node tools/voice-lib/curate.mjs --check
//     每一筆的試聽檔還在不在、有沒有重複、有沒有不該出現的代碼。不用金鑰。
//
//   ELEVENLABS_API_KEY=… node tools/voice-lib/curate.mjs --candidates zh [--accent cantonese] [--gender female] [--age young]
//     從 ElevenLabs 的共享聲音清單（免費的清單端點，不花額度）列出候選，條件跟現在這份一樣：
//     免費方案可用、沒有即時審核、notice_period ≥ 180 天、最近 7 天有人在用、不是名人類。
//     名字看起來在模仿真實人物的，自己再看一眼刪掉。挑好的自己取中文名字、寫描述、標音色，貼進 os/voice-lib.js。
//     金鑰只放在環境變數裡，不要寫進任何檔案。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const NEVER = ['kPSOcD9ixIyoJsOkbBo0'];          // 使用者本人的聲音：永遠不放進共用清單

function lib() {
  const box = { window: {} };
  vm.runInNewContext(readFileSync(join(ROOT, 'os', 'voice-lib.js'), 'utf8'), box);
  return box.window.YWVoiceLib;
}

async function check() {
  const L = lib(), seen = new Set(), bad = [];
  for (const e of L.list) {
    if (seen.has(e.k)) bad.push(e.k + '：代號重複');
    seen.add(e.k);
    if (NEVER.includes(e.id)) bad.push(e.k + '：不該出現的聲音');
    if (!e.n || !e.g || !e.a || !e.l || !Array.isArray(e.t)) bad.push(e.k + '：欄位不齊');
    for (const t of e.t || []) if (!L.TAGS.includes(t)) bad.push(e.k + '：沒有這個音色標籤 ' + t);
    if (!e.pv) { bad.push(e.k + '：沒有試聽檔'); continue; }
    try {
      const r = await fetch(e.pv, { headers: { range: 'bytes=0-1023' } });
      if (!r.ok) bad.push(e.k + '：試聽檔 ' + r.status);
    } catch (err) { bad.push(e.k + '：試聽檔連不到'); }
  }
  for (const [p, k] of Object.entries(L.presets)) if (!L.list.some((e) => e.k === k)) bad.push('預設 ' + p + ' 對到不存在的 ' + k);
  console.log(L.list.length + ' 個聲音，' + (bad.length ? bad.length + ' 個問題：\n' + bad.join('\n') : '都沒問題'));
  process.exit(bad.length ? 1 : 0);
}

async function candidates(lang, opt) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) { console.error('要先設 ELEVENLABS_API_KEY（只放在環境變數）'); process.exit(2); }
  const have = new Set(lib().list.map((e) => e.id));
  const q = new URLSearchParams({ page_size: '100', language: lang, sort: 'usage_character_count_1y' });
  for (const k of ['accent', 'gender', 'age', 'locale']) if (opt[k]) q.set(k, opt[k]);
  const r = await fetch('https://api.elevenlabs.io/v1/shared-voices?' + q, { headers: { 'xi-api-key': key } });
  if (!r.ok) { console.error('清單讀不到：' + r.status); process.exit(1); }
  const j = await r.json();
  const ok = (v) => v.free_users_allowed && !v.live_moderation_enabled && (v.notice_period || 0) >= 180
    && v.usage_character_count_7d > 0 && v.category !== 'famous' && !NEVER.includes(v.voice_id);
  for (const v of (j.voices || []).filter(ok)) {
    console.log([have.has(v.voice_id) ? '＊已收' : '　', v.gender, v.age, v.accent, v.locale || '', v.name, v.voice_id,
      'notice=' + v.notice_period, '1y=' + v.usage_character_count_1y].join('\t'));
  }
}

const argv = process.argv.slice(2), opt = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--') && argv[i + 1] && !argv[i + 1].startsWith('--')) opt[argv[i].slice(2)] = argv[i + 1];
if (argv.includes('--check')) await check();
else if (argv.includes('--candidates')) await candidates(opt.candidates || 'zh', opt);
else console.log('用法：--check 或 --candidates zh|ja|en [--accent …] [--gender …] [--age …] [--locale …]');
