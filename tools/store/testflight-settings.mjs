// Local validation and macOS staging only. No network or package dependencies.
import { createPrivateKey } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const fields = Object.freeze([
  'APPLE_TEAM_ID', 'ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_KEY_P8_BASE64'
]);

const id = /^[0-9A-Z]{10}$/;
const issuer = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function decodeBase64(text) {
  const compact = text.replace(/[ \r\n\t]/g, '');
  const bytes = Buffer.from(compact, 'base64');
  if (!compact || bytes.toString('base64') !== compact) throw new Error('base64');
  return bytes;
}

function normalizeKey(value) {
  if (typeof value !== 'string' || value.length > 32768) return null;
  try {
    const text = value.trim();
    // Mobile users can paste the complete PEM into the GitHub secret directly.
    const pem = text.startsWith('-----') ? text : decodeBase64(text).toString('utf8').trim();
    const match = /^-----BEGIN PRIVATE KEY-----\r?\n([A-Za-z0-9+/=\r\n \t]+)\r?\n-----END PRIVATE KEY-----$/.exec(pem);
    if (!match) return null;
    const key = createPrivateKey({ key: decodeBase64(match[1]), type: 'pkcs8', format: 'der' });
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return null;
    return key.export({ type: 'pkcs8', format: 'pem' });
  } catch {
    // Do not include parsing exceptions, filenames or key material in Actions logs.
    return null;
  }
}

export function validate(values) {
  const invalid = [];
  if (!id.test(values.APPLE_TEAM_ID ?? '')) invalid.push(fields[0]);
  if (!id.test(values.ASC_KEY_ID ?? '')) invalid.push(fields[1]);
  if (!issuer.test(values.ASC_ISSUER_ID ?? '')) invalid.push(fields[2]);
  const pem = normalizeKey(values.ASC_KEY_P8_BASE64);
  if (!pem) invalid.push(fields[3]);
  return { invalid, pem: invalid.length ? null : pem };
}

export function stage(values) {
  const { invalid, pem } = validate(values);
  if (invalid.length) return '請核對格式 ' + invalid.join('、');
  if (!values.RUNNER_TEMP || !isAbsolute(values.RUNNER_TEMP)) return '找不到執行器的暫存目錄';
  const dir = join(values.RUNNER_TEMP, 'asc');
  // Refuse to use an existing directory or follow a symlink left by an earlier step.
  mkdirSync(dir, { mode: 0o700 });
  writeFileSync(join(dir, 'AuthKey_' + values.ASC_KEY_ID + '.p8'), pem, { flag: 'wx', mode: 0o600 });
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let error;
  try {
    error = process.argv[2] === 'stage' ? stage(process.env) : '只支援 stage 指令';
  } catch {
    error = '無法安全暫存 Apple 簽署資料';
  }
  if (error) {
    console.error('::error::未上傳 TestFlight。' + error + '。');
    process.exitCode = 1;
  }
}
