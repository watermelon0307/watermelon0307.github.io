// 用裝置的指紋、臉部解鎖：WebAuthn 的 PRF 擴充。裝置驗過本人之後，才會交出一段只有它算得出來的亂數，拿那段亂數包住資料金鑰。
// 不是「驗過就放行」：沒有那段亂數，資料庫裡的東西照樣打不開。
import { randomBytes, CryptError } from './crypt.mjs';
import { settings } from '../../core/settings.mjs';

// 有些瀏覽器做得到但不會先說（回報裡沒有這一項），那就讓使用者試，試過不行就記住不再出現
export async function canUse() {
  if (!window.PublicKeyCredential || settings.peek('vault.nodevice')) return false;
  try { const caps = (await PublicKeyCredential.getClientCapabilities?.()) || {}; return caps['extension:prf'] !== false && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
}
const b64url = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const stopped = (e) => (e?.name === 'NotAllowedError' || e?.name === 'AbortError' ? new CryptError('cancel', '沒有完成，可以再試一次') : e);

export async function enroll() {
  const salt = randomBytes(32); let cred;
  try {
    cred = await navigator.credentials.create({ publicKey: { challenge: randomBytes(32), rp: { name: '芝芝' }, user: { id: randomBytes(16), name: '密碼箱', displayName: '密碼箱' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, attestation: 'none', timeout: 90000, extensions: { prf: { eval: { first: salt } } } } });
  } catch (e) { throw stopped(e); }
  const got = cred.getClientExtensionResults().prf, slot = { id: new Uint8Array(cred.rawId), salt };
  if (!got?.enabled) { settings.set('vault.nodevice', true); throw new CryptError('unsupported', '這台裝置的指紋或臉部辨識不能拿來開密碼箱，還是用主密碼。剛才建立的那把通行金鑰用不到，可以到系統設定刪掉。'); }
  return { ...slot, secret: got.results?.first ? new Uint8Array(got.results.first) : (await ask([slot])).secret };   // 有些裝置建立的時候不給，要再驗一次
}
export async function ask(devices) {
  let cred;
  try {
    cred = await navigator.credentials.get({ publicKey: { challenge: randomBytes(32), allowCredentials: devices.map((d) => ({ type: 'public-key', id: d.id, transports: ['internal'] })), userVerification: 'required', timeout: 90000,
      extensions: { prf: { evalByCredential: Object.fromEntries(devices.map((d) => [b64url(d.id), { first: d.salt }])) } } } });
  } catch (e) { throw stopped(e); }
  const first = cred.getClientExtensionResults().prf?.results?.first; if (!first) throw new CryptError('unsupported', '這次沒有拿到鑰匙，改用主密碼打開。');
  return { id: new Uint8Array(cred.rawId), secret: new Uint8Array(first) };
}
