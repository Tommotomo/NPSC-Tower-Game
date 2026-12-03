const encoder=new TextEncoder();
const ageSeconds=90;
const windows=new Map();

function keyBytes(secret) {
  if (typeof secret!=='string') return null;
  try {
    const bytes=Uint8Array.from(atob(secret),char=>char.charCodeAt(0));
    return bytes.length>=32 ? bytes : null;
  } catch { return null; }
}

function signingText(request,user,timestamp) {
  const url=new URL(request.url);
  return [timestamp,user,request.method,url.origin,url.pathname+url.search].join('\n');
}

export async function signedIdentityHeaders(request,user,secret,now=Date.now()) {
  const bytes=keyBytes(secret);
  if (!bytes) throw Error('Identity signing key must contain at least 32 bytes of Base64 data.');
  const timestamp=String(Math.floor(now/1000));
  const key=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=await crypto.subtle.sign('HMAC',key,encoder.encode(signingText(request,user,timestamp)));
  return {'oai-authenticated-user-id':user,'x-tower-auth-timestamp':timestamp,
    'x-tower-auth-signature':Array.from(new Uint8Array(signature),n=>n.toString(16).padStart(2,'0')).join('')};
}

export async function authenticatedUser(request,env,now=Date.now()) {
  const user=request.headers.get('oai-authenticated-user-id')?.trim();
  const timestamp=request.headers.get('x-tower-auth-timestamp');
  const signature=request.headers.get('x-tower-auth-signature');
  if (!user || user.length>200 || /[\u0000-\u001f\u007f]/u.test(user) || !/^\d{10,11}$/u.test(timestamp || '') ||
      !/^[a-f0-9]{64}$/u.test(signature || '') || Math.abs(now/1000-Number(timestamp))>ageSeconds) return null;
  const bytes=keyBytes(env.TOWER_AUTH_SECRET);
  if (!bytes) return null;
  const key=await crypto.subtle.importKey('raw',bytes,{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const valid=await crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../gu),pair=>parseInt(pair,16)),
    encoder.encode(signingText(request,user,timestamp)));
  return valid ? user : null;
}

export async function allowModelRequest(env,user,resource,now=Date.now()) {
  const generation=resource==='scene' || resource==='guide';
  const key=(generation ? 'generate:' : 'settings:')+user;
  // A Workers rate-limit binding enforces limits across requests/isolates when configured.
  const binding=generation ? env.MODEL_GENERATION_RATE_LIMIT : env.MODEL_SETTINGS_RATE_LIMIT;
  if (binding) {
    try { if (!(await binding.limit({key})).success) return false; }
    catch { return false; }
  }
  if (env.DB) {
    // A single atomic statement shares the quota across isolates and overlapping requests.
    // Each account/resource reuses its row, so old windows do not accumulate.
    try {
      const row=await env.DB.prepare(`INSERT INTO game_model_request_limits(bucket,window,requests)
        VALUES (?1,?2,1) ON CONFLICT(bucket) DO UPDATE SET
        requests=CASE WHEN window=excluded.window THEN requests+1 ELSE 1 END,
        window=excluded.window RETURNING requests`).bind(key,Math.floor(now/60_000)).first();
      return row.requests<=(generation ? 6 : 60);
    } catch { return false; }
  }
  for (const [id,entry] of windows) if (now-entry.start>=60_000) windows.delete(id);
  let entry=windows.get(key);
  if (!entry) {
    if (windows.size>=10_000) return false;
    windows.set(key,entry={start:now,count:0});
  }
  return ++entry.count<=(generation ? 6 : 60);
}
