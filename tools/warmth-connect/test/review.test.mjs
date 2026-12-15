import test from 'node:test'
import assert from 'node:assert/strict'
import { health, impacts, renderReport } from '../../../os/flow/diagnostics.mjs'
import { chain } from '../../../os/flow/graph.mjs'
import { validate } from '../../../os/flow/registry.mjs'

test('review covers enabled older schedules, latest versions and the draft without changing any binding', () => {
  const graph = (signature) => chain('測試', ['mcp', { tool: 'service/lookup', signature, args: {} }])
  const flows = [
    {
      id: 'w',
      graph: graph('v2'),
      versions: ['v0', 'v1', 'v2'].map((signature) => ({ graph: graph(signature) })),
    },
  ]
  const before = JSON.stringify(flows)
  const tools = [{ id: 'service/lookup', signature: 'v2' }]
  const schedules = [
    { flow: 'w', version: 1, on: false },
    { flow: 'w', version: 2, on: true },
  ]
  assert.deepEqual(
    impacts(flows, tools, schedules).map((r) => r.version),
    [2],
  )
  assert.deepEqual(
    impacts(flows, [], schedules).map((r) => r.version),
    [0, 2, 3],
  )
  assert.equal(JSON.stringify(flows), before)
})
test('exported diagnostics omit credentials, query data, URLs, user names and remote descriptions', () => {
  const rows = [
    {
      transport: 'http',
      url: 'https://private.org',
      auth: 'private-token',
      id: 'private-id',
      name: '<img src=invalid>',
      tools: [{ description: 'private-data' }],
      info: { proto: 'private-version' },
      err: 'private-error',
    },
  ]
  const data = health(rows, true)
  assert.doesNotMatch(JSON.stringify(data), /private|invalid|https/)
  assert.equal(data[0].tools, 1)
  const html = renderReport({ rows, health: data, impacts: [], local: true, catalog: [] })
  assert.doesNotMatch(html, /<img|private|https/)
})
test('shared schema applies bounded references, tuples, unique objects, conditional and alternative shapes', () => {
  const schema = {
    type: 'object',
    properties: {
      items: { type: 'array', uniqueItems: true, items: { $ref: '#/$defs/item' } },
      version: { const: 2 },
      mode: { oneOf: [{ const: 'auto' }, { type: 'integer', exclusiveMinimum: 0 }] },
    },
    required: ['items', 'mode'],
    additionalProperties: false,
    $defs: {
      item: {
        type: 'object',
        properties: { code: { type: 'string', pattern: '^[A-Z]{2}[0-9]+$' } },
        required: ['code'],
      },
    },
    if: { properties: { mode: { const: 'auto' } } },
    then: { required: ['version'] },
  }
  validate({ items: [{ code: 'TW007' }], version: 2, mode: 'auto' }, schema)
  validate({ items: [{ code: 'US2' }], mode: 1 }, schema)
  for (const row of [
    { mode: 0, items: [] },
    { mode: 'auto', items: [] },
    { mode: 1, items: [{ code: 'abc' }] },
    {
      mode: 2,
      items: [
        { code: 'TW1', n: 2 },
        { n: 2, code: 'TW1' },
      ],
    },
  ])
    assert.throws(() => validate(row, schema))
  assert.throws(() => validate(3, { $ref: '#' }))
  assert.throws(() => validate(3, { $ref: 'https://remote.invalid/x' }))
  assert.throws(() => validate([2, 2], { prefixItems: [{ type: 'string' }], items: false }))
  assert.throws(() => validate('abc', { pattern: '(ab)+' }))
  assert.throws(() => validate([1, 3], { contains: { multipleOf: 2 } }))
  validate('🌙', { minLength: 1, maxLength: 1 })
})

test('both schema engines bound validation and reject remote references, async and unsafe patterns', async () => {
  const { validator, sdkValidation } = await import('../validation.ts')
  const ok = {
    type: 'object',
    properties: { word: { type: 'string', pattern: '^[a-z]+$' } },
    required: ['word'],
    additionalProperties: false,
  }
  for (const [pattern, value] of [
    [String.raw`^(?:sensor|light)\.[a-z0-9_]{1,96}$`, 'sensor.desk'],
    [String.raw`^[\p{L}\p{N}][\p{L}\p{N} _.-]*\.(?:txt|md|csv|json)$`, '筆記.md'],
  ]) {
    validate(value, { pattern })
    assert.equal(validator({ type: 'string', pattern })(value), true)
  }
  const valid = validator(ok)
  assert.equal(valid, validator(ok))
  assert.equal(valid({ word: 'warmth' }), true)
  assert.equal(valid({ word: 42 }), false)
  for (const spec of [
    { $async: true, type: 'object' },
    { $ref: 'https://example.org/schema' },
    { properties: { nested: { pattern: '(a+)+' } } },
    { allOf: [{ $ref: '#' }] },
    { if: true, then: { properties: { a: { pattern: '(a|aa)*' } } } },
    { properties: { data: { type: 'string', description: 'z'.repeat(65536) } } },
  ]) {
    assert.throws(() => validator(spec))
    assert.throws(() => validate({}, spec))
    assert.equal(sdkValidation.getValidator(spec)({}).valid, false)
  }
  assert.equal(sdkValidation.getValidator(ok)({ word: 'warmth' }).valid, true)
})
