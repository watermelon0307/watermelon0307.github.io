import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { fields, stage, validate } from './testflight-settings.mjs';
import { setup } from './setup-testflight.mjs';

const key = curve => generateKeyPairSync('ec', { namedCurve: curve })
  .privateKey.export({ type: 'pkcs8', format: 'pem' });
const base64 = text => Buffer.from(text).toString('base64');
const pem = key('P-256');
const valid = {
  APPLE_TEAM_ID: 'DEMO123456',
  ASC_KEY_ID: 'ABC123DEMO',
  ASC_ISSUER_ID: randomUUID(),
  ASC_KEY_P8_BASE64: pem
};

test('mobile PEM and legacy Base64 produce the same valid PKCS#8 key', () => {
  for (const value of [pem, '  ' + pem.replaceAll('\n', '\r\n') + '\n', base64(pem),
    base64(pem).match(/.{1,64}/g).join('\r\n')]) {
    const result = validate({ ...valid, ASC_KEY_P8_BASE64: value });
    assert.deepEqual(result.invalid, []);
    assert.ok(result.pem === pem);
  }
});

test('reject malformed, multiple, encrypted, non-P256 and missing keys', () => {
  for (const value of [undefined, '', ' ', '!!!' + base64(pem), base64(pem) + '%',
    base64('invalid'), pem + pem, pem.slice(0, -40), pem.replace('BEGIN', 'BEGIN ENCRYPTED'),
    key('P-384'), pem.replace('\n', '\n*'), 'A'.repeat(35000)]) {
    const result = validate({ ...valid, ASC_KEY_P8_BASE64: value });
    assert.deepEqual(result.invalid, [fields[3]]);
    assert.strictEqual(result.pem, null);
  }
  assert.deepEqual(validate({}).invalid, fields);
});

test('require exact team, key and issuer ID formats', () => {
  for (const [field, bad] of [[0, 'abcdef1234'], [0, 'SHORT'], [1, '../ABC1234'],
    [1, 'ABC123DEMO\n'], [2, '-'.repeat(36)], [2, 'a'.repeat(36)]]) {
    const result = validate({ ...valid, [fields[field]]: bad });
    assert.deepEqual(result.invalid, [fields[field]]);
    assert.strictEqual(result.pem, null);
  }
});

test('stage is private, exclusive and only writes after complete validation', t => {
  const dir = mkdtempSync(join(tmpdir(), 'warmth-sign-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.ok(stage({ ...valid, RUNNER_TEMP: 'relative' }));
  const values = { ...valid, RUNNER_TEMP: dir };
  assert.ok(stage({ ...values, ASC_KEY_ID: '' }));
  assert.ok(!existsSync(join(dir, 'asc')));
  assert.strictEqual(stage(values), null);
  const file = join(dir, 'asc', 'AuthKey_' + valid.ASC_KEY_ID + '.p8');
  if (process.platform !== 'win32') {
    assert.equal(statSync(join(dir, 'asc')).mode & 0o777, 0o700);
    assert.equal(statSync(file).mode & 0o777, 0o600);
  }
  assert.ok(readFileSync(file, 'utf8') === pem);
  assert.throws(() => stage({ ...values, ASC_KEY_P8_BASE64: key('P-256') }), { code: 'EEXIST' });
  assert.ok(readFileSync(file, 'utf8') === pem);
});

test('runner logs only the names of invalid fields', () => {
  const exe = fileURLToPath(new URL('testflight-settings.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [exe, 'stage'], {
    encoding: 'utf8', env: { ...valid, ASC_ISSUER_ID: 'not-an-issuer', ASC_KEY_P8_BASE64: pem + 'sensitive' }
  });
  assert.equal(run.status, 1);
  assert.equal(run.stdout, '');
  assert.equal(run.stderr, '::error::未上傳 TestFlight。請核對格式 ASC_ISSUER_ID、ASC_KEY_P8_BASE64。\n');
});

const repo = 'watermelon0307/watermelon0307.github.io';
async function simulate({ mode = '--setup', names = [], id = 1473780674, failAt, tamper, confirm = 'SET',
  raw = pem, file = 'AuthKey_' + valid.ASC_KEY_ID + '.p8' } = {}) {
  const writes = [], prompts = [], messages = [], saved = [...names];
  const answers = [file, valid.APPLE_TEAM_ID, ...(/AuthKey_/.test(file) ? [] : [valid.ASC_KEY_ID]),
    valid.ASC_ISSUER_ID, confirm];
  const gh = (args, input) => {
    if (failAt === 'auth') throw new Error('sensitive');
    if (args[0] === 'api') {
      if (args[1] !== '--hostname' || args[2] !== 'github.com') throw new Error('host');
      if (args[3] === 'repos/' + repo) return JSON.stringify({ id, full_name: repo });
      if (args[3] !== 'repos/' + repo + '/actions/secrets?per_page=100' || !args.includes('--paginate')) throw new Error('query');
      return saved.join('\n');
    }
    if (args[2] === failAt) throw new Error('sensitive');
    writes.push({ args, input });
    saved.push(args[2]);
  };
  const ask = async prompt => {
    prompts.push(prompt);
    if (tamper && prompts.length === 2) saved.push(fields[0]);
    return answers.shift();
  };
  const status = await setup({ gh, mode, log: line => messages.push(line), ask, read: () => raw });
  for (const value of [...Object.values(valid), base64(pem), file, 'sensitive']) {
    assert.ok(!messages.join(' ').includes(value));
    assert.ok(!prompts.join(' ').includes(value));
    assert.ok(writes.every(w => !w.args.join(' ').includes(value)));
  }
  return { status, writes, prompts };
}

test('first setup sends each value only over stdin to the fixed repository, .p8 last', async () => {
  for (const file of [undefined, 'renamed.p8']) {
    const result = await simulate({ file });
    assert.equal(result.status, 0);
    assert.equal(result.writes.length, 4);
    assert.equal(result.prompts.length, file ? 5 : 4);
    result.writes.forEach(({ args, input }, i) => {
      assert.deepEqual(args, ['secret', 'set', fields[i], '--repo', 'github.com/' + repo, '--app', 'actions']);
      assert.ok(input === (i === 3 ? base64(pem) : valid[fields[i]]));
    });
  }
});

test('do not prompt or write for wrong repository, denied access, existing secrets or read-only check', async () => {
  for (const opts of [{ id: 1 }, { failAt: 'auth' }, { names: [fields[3]] }, { names: fields },
    { mode: '--check' }, { mode: '--check', names: fields }]) {
    const result = await simulate(opts);
    assert.equal(result.writes.length, 0);
    assert.equal(result.prompts.length, 0);
    assert.equal(result.status, opts.names === fields ? 0 : 1);
  }
});

test('no changes on malformed input, administrator cancellation or a competing update', async () => {
  for (const opts of [{ tamper: true }, { raw: 'bad' }, { confirm: '' }]) {
    const result = await simulate(opts);
    assert.equal(result.writes.length, 0);
    assert.equal(result.status, 1);
  }
});

test('an interrupted setup stops immediately and never deletes existing changes', async () => {
  const result = await simulate({ failAt: fields[2] });
  assert.deepEqual(result.writes.map(w => w.args[2]), fields.slice(0, 2));
  assert.equal(result.status, 1);
});
