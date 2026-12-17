// POST { pin: "1234" } → define o cookie de sessão.
import { COOKIE, DURACAO_S, configuracao, criarToken, pinCorreto } from '../lib/sessao.js';

export const config = { runtime: 'edge' };

const json = (corpo, status, extras = {}) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extras }
  });

const esperar = ms => new Promise(r => setTimeout(r, ms));

export default async function handler(request) {
  if (request.method !== 'POST') return json({ erro: 'Use POST.' }, 405, { allow: 'POST' });

  const cfg = configuracao();
  if (!cfg) return json({ erro: 'O PIN ainda não foi configurado na Vercel.' }, 503);

  let pin = '';
  try { pin = String((await request.json()).pin || ''); } catch (e) { /* corpo inválido */ }

  if (/^\d{4}$/.test(pin) && await pinCorreto(pin, cfg)) {
    const token = await criarToken(cfg);
    return json({ ok: true }, 200, {
      'set-cookie': `${COOKIE}=${token}; Path=/; Max-Age=${DURACAO_S}; HttpOnly; Secure; SameSite=Lax`
    });
  }

  // atraso a cada erro, para dificultar tentar os 10 mil PINs
  await esperar(1500);
  return json({ erro: 'PIN incorreto.' }, 401);
}
