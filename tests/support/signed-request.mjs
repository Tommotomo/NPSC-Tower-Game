import {signedIdentityHeaders} from '../../server/model-auth.js';
export const AUTH_SECRET=Buffer.alloc(32,91).toString('base64');
export async function signedRequest(request,user='fixture-climber',secret=AUTH_SECRET,now) {
  const headers=new Headers(request.headers);
  for (const [name,value] of Object.entries(await signedIdentityHeaders(request,user,secret,now))) headers.set(name,value);
  return new Request(request,{headers});
}
