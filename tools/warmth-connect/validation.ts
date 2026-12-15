import { Ajv } from 'ajv'
import { Ajv2020 } from 'ajv/dist/2020.js'
import type { JsonSchemaType, JsonSchemaValidator } from '@modelcontextprotocol/client'
import { inspectSchema } from '../../os/flow/schema.mjs'
import { check, size } from '../../os/flow/graph.mjs'

// A single SDK instance is reused. Compile lazily, under the same bounds as
// interactive testing. A bad tool definition cannot abort discovery of peers.
const cache = new WeakMap<object, (value: unknown) => boolean>()
export function validator(schema: JsonSchemaType) {
  const found = cache.get(schema)
  if (found) return found
  inspectSchema(schema)
  const draft = schema.$schema
  check(
    draft === undefined ||
      (typeof draft === 'string' &&
        /^https?:\/\/json-schema\.org\/(?:draft-0[67]|draft\/2020-12)\/schema#?$/.test(draft)),
    '不支援此 Schema 版本',
  )
  const Engine = draft?.includes('draft-0') ? Ajv : Ajv2020
  const ajv = new Engine({
    strict: false,
    ownProperties: true,
    validateFormats: false,
    addUsedSchema: false,
    inlineRefs: false,
  })
  const compiled = ajv.compile(schema)
  const test = (value: unknown) => value !== undefined && size(value) <= 131072 && compiled(value) === true
  cache.set(schema, test)
  return test
}

export const sdkValidation = {
  getValidator<T>(schema: JsonSchemaType): JsonSchemaValidator<T> {
    return (data: unknown) => {
      try {
        if (validator(schema)(data)) return { valid: true, data: data as T, errorMessage: undefined }
      } catch {
        /* No echo of the rejected tool output. */
      }
      return { valid: false, data: undefined, errorMessage: '輸出格式不符' }
    }
  },
}
