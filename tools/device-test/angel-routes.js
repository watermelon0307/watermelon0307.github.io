// Route registration stays eager, implementations live in the two
// deferred factories. Check each binding before inspecting its body.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
module.exports = function routes(root, kind) {
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const app = read('index.app.js');
  const source = read('yw-' + kind + '-routes.mjs');
  const registered = new Map();
  for (const [, method, url, group, key] of app.matchAll(/t\.(\w+)\("(\/api\/an\/[^"]+)", (social|room)Handler\("(\w+)"\)\);/g)) {
    if (group !== kind) continue;
    const id = method + ' ' + url;
    assert.ok(!registered.has(id), 'duplicate ' + id);
    assert.equal(key, method + '_' + url.slice(8).replace(/:/g, '').replace(/[/-]/g, '_'), id);
    registered.set(id, key);
  }
  const parts = [...source.matchAll(/^    (\w+): (?=wrap|action|async|\()/gm)];
  assert.ok(registered.size > 0);
  assert.deepEqual(parts.map(m => m[1]), [...registered.values()]);
  const bodies = new Map(parts.map((m, i) =>
    [m[1], source.slice(m.index + m[0].length, parts[i+1]?.index)]));
  return {
    source,
    post(url) {
      const id = 'post /api/an/' + url;
      const text = bodies.get(registered.get(id));
      assert.ok(text, 'missing ' + id);
      return text;
    }
  };
};
