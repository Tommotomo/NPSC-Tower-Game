import {handleModelRequest} from './model-routes.js';

export default {
  fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (pathname === '/api/game-model' || pathname.startsWith('/api/game-model/')) {
      return handleModelRequest(request, env);
    }
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return Response.json({error:'API 경로를 찾을 수 없어.'}, {status:404, headers:{'Cache-Control':'no-store'}});
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {status:405, headers:{Allow:'GET, HEAD'}});
    }
    return env.ASSETS.fetch(request);
  },
};
