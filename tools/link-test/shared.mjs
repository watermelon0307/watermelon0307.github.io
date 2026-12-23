// One reviewable TS implementation. The installed offline shell may run
// independently of the Edge deployment, so it also needs a local copy.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const source = new URL('../../supabase/functions/llm/index.ts', import.meta.url);
const shell = new URL('../../index.app.js', import.meta.url);
const region = /\/\/ BEGIN shared room dialogue\n[\s\S]*?\/\/ END shared room dialogue/g;
function extract(text) {
  const blocks = text.match(region);
  assert.equal(blocks?.length, 1, 'Expected exactly one room dialogue region');
  return blocks[0];
}
export async function sharedDialogue(write = false) {
  const ts = extract(await readFile(source, 'utf8'));
  const js = await readFile(shell, 'utf8');
  const previous = extract(js);
  // Node's type stripper preserves the column offsets with spaces.
  const common = stripTypeScriptTypes(ts).replace(/  +(?=[),=])/g, (s, i, a) => a[i+s.length] === '=' ? ' ' : '');
  if (write && previous !== common) await writeFile(shell, js.replace(region, () => common));
  else assert.equal(previous, common, 'Regenerate with node tools/link-test/shared.mjs --write');
  const book=new URL('../../os/link-book.mjs',import.meta.url);
  const model=await readFile(new URL('./link-book.mjs',source),'utf8');
  const expected='// Generated from supabase/functions/llm/link-book.mjs. Do not edit this copy.\n'+model;
  const found=await readFile(book,'utf8').catch(e=>{if(e.code==='ENOENT')return ''; throw e;});
  if(write&&found!==expected)await writeFile(book,expected);
  else assert.equal(found,expected,'Regenerate the group book selector with node tools/link-test/shared.mjs --write');
  // 固定價 AI 功能的提示詞與格式檢查：自己接模型的人在瀏覽器裡用同一份
  const prompt=new URL('../../os/action-prompt.mjs',import.meta.url);
  const wanted='// Generated from supabase/functions/llm/action-prompt.mjs. Do not edit this copy.\n'+await readFile(new URL('./action-prompt.mjs',source),'utf8');
  const have=await readFile(prompt,'utf8').catch(e=>{if(e.code==='ENOENT')return ''; throw e;});
  if(write&&have!==wanted)await writeFile(prompt,wanted);
  else assert.equal(have,wanted,'Regenerate the action prompts with node tools/link-test/shared.mjs --write');
  return common;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await sharedDialogue(process.argv.includes('--write'));
  console.log('Local and away room dialogue are in sync');
}
