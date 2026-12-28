const assert = require('node:assert/strict');
const {readFileSync, readdirSync} = require('node:fs');
const i18n = require('../os/i18n.js');
globalThis.window = {WarmthI18n: i18n};
require('../os/me/text.js');   // 「我的」那一頁自己的字，adapters.js 也有用到
delete globalThis.window;
const folder = require('node:path').join(__dirname, '../os/adapt');
const source = ['adapters.js', ...readdirSync(folder).filter(f => f.endsWith('.js')).map(f => 'adapt/' + f)]
  .map(f => readFileSync(require.resolve('../os/' + f), 'utf8')).join('\n');
const keys = new Set(Array.from(source.matchAll(/\bT\(\s*['"]([\w.-]+)['"]\s*[,)]/g), m => m[1]));
assert.ok(keys.size > 0);
assert.deepEqual(i18n.missingTranslations([...keys]), []);
console.log('Dictionary and', keys.size, 'adapter keys checked in', i18n.langs().length, 'languages');
i18n.setLang('ja');
i18n.extend({'test.blank': {'zh-Hant': '原文', ja: '  '}});
assert.equal(i18n.t('test.blank'), '原文');
assert.equal(i18n.missingTranslations(['test.absent']).length, 9);
assert.equal(i18n.t('test.absent', '備援'), '備援');
