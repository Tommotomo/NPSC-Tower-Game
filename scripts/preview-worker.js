import worker from '../server/index.js';

// A single local account represents the signed-in owner in Wrangler's private preview.
export default {
  fetch(request,env,ctx) {
    const headers = new Headers(request.headers);
    headers.set('oai-authenticated-user-id','game-local-preview');
    return worker.fetch(new Request(request,{headers}),env,ctx);
  },
};
