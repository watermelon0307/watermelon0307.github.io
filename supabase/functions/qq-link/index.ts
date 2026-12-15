// This clock has no access to the bot's credentials or messages.
// Only a fixed HTTPS destination can receive the dedicated wake-up proof.
const gateway = 'https://warmth-qq-gateway.yami0307.chatgpt.site/internal/qq-link';
const encoding = new TextEncoder();

async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', encoding.encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}

async function readDigest(): Promise<string> {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const res = await fetch(Deno.env.get('SUPABASE_URL') + '/rest/v1/rpc/warmth_qq_wake_digest', {
    method:'POST', headers:{apikey:key, authorization:'Bearer ' + key, 'content-type':'application/json'},
    body:'{}', redirect:'error', signal:AbortSignal.timeout(5000)
  });
  if (!res.ok) throw Error('clock');
  const hash = await res.json();
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('clock');
  return hash;
}

export async function keepLink(token: string) {
  try {
    const res = await fetch(gateway, {method:'POST', headers:{'x-qq-wake':token},
      redirect:'error', signal:AbortSignal.timeout(125000)});
    if (!res.ok) {console.warn('QQ link HTTP', res.status); await res.body?.cancel(); return}
    // Keep the server request alive. The stream only carries keepalive bytes.
    if (res.body) await res.body.pipeTo(new WritableStream({write(){}}));
  } catch { console.warn('QQ link interrupted') }
}

export async function clock(req: Request, expected: () => Promise<string>, run: (token: string) => void) {
  const error = (status: number) => new Response(null, {status});
  if (req.method !== 'GET' && req.method !== 'POST') return error(405);
  const token = req.headers.get('x-qq-wake') || '';
  if (req.method === 'POST' && !/^[0-9a-f]{64}$/.test(token)) return error(401);
  try {
    const hash = await expected();
    // A public verifier only. Neither service accepts the verifier itself as a credential.
    if (req.method === 'GET') return Response.json({service:'qq-link', digest:hash},
      {headers:{'cache-control':'no-store'}});
    if (await digest(token) !== hash) return error(401);
    run(token);
    return error(202);
  } catch { return error(503) }
}

if (typeof Deno !== 'undefined') {
  Deno.serve(req => clock(req, readDigest, token => EdgeRuntime.waitUntil(keepLink(token))));
}
