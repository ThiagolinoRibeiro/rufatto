// Apaga o cookie de sessão.
// POST (botão Sair do painel) → responde JSON; GET (link antigo/direto) → volta para a tela do PIN.
import { COOKIE } from '../lib/sessao.js';

export const config = { runtime: 'edge' };

const APAGAR = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

export default function handler(request) {
  if (request.method === 'POST') {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8', 'set-cookie': APAGAR, 'cache-control': 'no-store' }
    });
  }
  return new Response(null, {
    status: 302,
    headers: {
      location: new URL('/login.html', request.url).toString(),
      'set-cookie': APAGAR,
      'cache-control': 'no-store'
    }
  });
}
