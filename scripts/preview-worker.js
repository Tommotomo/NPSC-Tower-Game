import worker from '../server/index.js';
import {signedIdentityHeaders} from '../server/model-auth.js';

// A single local account represents the signed-in owner in Wrangler's private preview.
export default {
  async fetch(request,env,ctx) {
    const headers = new Headers(request.headers);
    // Only the private local wrapper may mint this actor. The hosted worker never trusts a raw header.
    const secret=env.TOWER_AUTH_SECRET || env.TOWER_KEY_ENCRYPTION;
    for (const [key,value] of Object.entries(await signedIdentityHeaders(request,'game-local-preview',secret))) headers.set(key,value);
    return worker.fetch(new Request(request,{headers}),{...env,TOWER_AUTH_SECRET:secret},ctx);
  },
};
