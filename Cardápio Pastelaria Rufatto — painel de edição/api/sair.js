// Apaga o cookie de sessão e volta para a tela do PIN.
import { COOKIE } from '../lib/sessao.js';

export const config = { runtime: 'edge' };

export default function handler(request) {
  return new Response(null, {
    status: 302,
    headers: {
      location: new URL('/login.html', request.url).toString(),
      'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
      'cache-control': 'no-store'
    }
  });
}
