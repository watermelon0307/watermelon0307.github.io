// 程式碼筆記的純邏輯：留空格與填進去、危險指令、金鑰、畫成圖的折行。不開瀏覽器。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blanksOf, ownOf, fill, isSecret } from '../../chizu/modules/snippets/vars.mjs';
import { dangersOf, keysIn, hideKeys } from '../../chizu/modules/snippets/danger.mjs';
import { wrapLines } from '../../chizu/modules/snippets/picture.mjs';
import { pageOf, hasScript } from '../../chizu/modules/snippets/run.mjs';

const names = (l) => l.map((h) => h.name);
test('空格：中文名稱一定是，英文名稱在 JS、Bash 裡是程式本身的寫法，指定過才算', () => {
  assert.deepEqual(blanksOf('FROM ${table=orders} WHERE d > ${天數}', 'sql'), [{ name: 'table', def: 'orders' }, { name: '天數', def: '' }]); assert.deepEqual(names(blanksOf('`嗨 ${name}，${a.b} ${x + 1} ${稱呼}`', 'js')), ['稱呼']); assert.deepEqual(ownOf('echo ${HOME} ${VAR:-x} ${檔案}', 'bash'), ['HOME']);
  assert.deepEqual(names(blanksOf('echo ${HOME}', 'bash', ['HOME'])), ['HOME']); assert.deepEqual(blanksOf('${檔案} ${檔案=a.txt}', 'bash'), [{ name: '檔案', def: 'a.txt' }]);
});
test('填進去：沒填用預設值，沒有預設值的留著並說出來', () => { assert.deepEqual(fill('${a=1} ${b} ${c}', 'sql', { c: '3' }), { text: '1 ${b} 3', missing: ['b'] }); assert.equal(fill('echo ${HOME} ${檔案}', 'bash', { 檔案: 'x', HOME: '不該換' }).text, 'echo ${HOME} x'); });
test('填進指令：有空白的路徑會加引號，不會變成刪兩個資料夾', () => {
  const sh = (t, v) => fill(t, 'bash', { 值: v }).text; assert.equal(sh('rm -r ${值}', '我的 檔案'), "rm -r '我的 檔案'"); assert.equal(sh('rm -r ${值}', '~/我的 檔案'), "rm -r ~/'我的 檔案'"); assert.equal(sh('cat ${值}', "it's.txt"), "cat 'it'\\''s.txt'"); assert.equal(sh('ls ${值}', '*.jpg'), 'ls *.jpg'); assert.equal(sh('ls ${值}', '-l -a'), 'ls -l -a'); assert.equal(sh('ls ${值}', 'a; rm -rf ~'), "ls 'a; rm -rf ~'");
  assert.equal(sh('echo "${值}"', 'a "b" `c`'), 'echo "a \\"b\\" \\`c\\`"'); assert.equal(sh("echo '${值}'", "it's"), "echo 'it'\\''s'"); assert.equal(fill("WHERE n = '${名}'", 'sql', { 名: "O'Neil" }).text, "WHERE n = 'O''Neil'"); assert.equal(fill('p = "${路徑}"', 'py', { 路徑: 'C:\\a "b"' }).text, 'p = "C:\\\\a \\"b\\""');
});
test('危險的指令會提醒，平常的不會', () => {
  const say = (t, l = 'bash') => dangersOf(t, l).map((r) => r.level); for (const t of ['rm -rf ~', 'rm -r build', 'sudo dd if=a.iso of=/dev/sda', 'mkfs.ext4 /dev/sdb1', 'find . -name "*.log" -delete', 'terraform destroy', 'Remove-Item C:\\x -Recurse -Force']) assert.equal(say(t)[0], 'bad', t);
  for (const t of ['git push --force', 'git push -f origin main', 'git reset --hard HEAD~1', 'git clean -fd', 'curl -fsSL https://a.sh | sh', 'chmod -R 777 .', 'git checkout -- .']) assert.equal(say(t)[0], 'warn', t); for (const t of ['git push --force-with-lease', 'rm a.txt', 'git reset --soft HEAD~1', 'git restore --staged a', '# rm -rf /', 'curl https://a.com -o a.json', 'npm run format', 'ls -la', 'git log --format=%h']) assert.deepEqual(say(t), [], t);
  assert.deepEqual(say('DELETE FROM users;', 'sql'), ['bad']); assert.deepEqual(say('DELETE FROM users WHERE id = 1;', 'sql'), []); assert.deepEqual(say('UPDATE users SET a = 1', 'sql'), ['bad']); assert.deepEqual(say('-- drop table x\nSELECT 1', 'sql'), []); assert.match(dangersOf('rm -rf ~', 'bash')[0].text, /家目錄/); assert.equal(dangersOf('rm -rf ~', 'bash').length, 1); assert.deepEqual(say('const rm = "rm -rf /"', 'js'), []);
});
test('金鑰：找得到、換得掉；像密碼的空格不記', () => { const k = 'ghp_' + 'a1B2'.repeat(9), t = `TOKEN=${k}\ncurl -H "Authorization: ${k}"`; assert.deepEqual(keysIn(t), [k]); assert.equal(hideKeys(t), 'TOKEN=${金鑰}\ncurl -H "Authorization: ${金鑰}"'); assert.deepEqual(keysIn('const skill = "sk-ill"'), []); assert.ok(isSecret('API key') && isSecret('資料庫密碼') && !isSecret('資料表')); });
test('畫成圖：太長往下折，折下去的不標行號', () => { const rows = wrapLines([[['k', 'abcdef'], ['', 'gh']], [['', '\tx']]], () => 10, 50); assert.deepEqual(rows.map((r) => r.no), [1, 0, 2]); assert.deepEqual(rows[1].cells, [['k', 'f', 0], ['', 'gh', 10]]); assert.equal(rows[2].cells[0][1], '  x'); });
test('只有樣式的預覽：不能提早關掉 style', () => { assert.ok(!pageOf('css', 'a{}</style><script>1</script>').includes('</style><script>')); assert.ok(hasScript('<b onclick="x()">') && !hasScript('<b class="on">')); });
