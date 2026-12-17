// Roda na Vercel antes de qualquer arquivo ser entregue: sem sessão válida, vai para a tela do PIN.
import { configuracao, lerCookie, tokenValido } from './lib/sessao.js';

export const config = {
  // tudo, menos a tela do PIN e as rotas de entrar/sair
  matcher: ['/((?!login\\.html$|api/entrar$|api/sair$).*)']
};

export default async function middleware(request) {
  const cfg = configuracao();
  if (!cfg) {
    return new Response(
      'Painel bloqueado: configure PAINEL_PIN (4 números) e PAINEL_SEGREDO (16+ caracteres) nas variáveis de ambiente da Vercel.',
      { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }
    );
  }
  if (await tokenValido(lerCookie(request), cfg)) {
    // segue para o arquivo pedido (equivale a next() de @vercel/functions)
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }
  return Response.redirect(new URL('/login.html', request.url), 302);
}
