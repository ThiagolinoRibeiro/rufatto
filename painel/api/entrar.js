// POST { pin: "1234" } → define o cookie de sessão.
import { COOKIE, DURACAO_S, configuracao, criarToken, pinCorreto } from '../lib/sessao.js';
import { configuracaoLimite, ipDe, liberar, registrarTentativa } from '../lib/limite.js';

export const config = { runtime: 'edge' };

const json = (corpo, status, extras = {}) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extras }
  });

const esperar = ms => new Promise(r => setTimeout(r, ms));
const minutos = s => {
  const m = Math.ceil(s / 60);
  return m <= 1 ? '1 minuto' : `${m} minutos`;
};

export default async function handler(request) {
  if (request.method !== 'POST') return json({ erro: 'Use POST.' }, 405, { allow: 'POST' });

  const cfg = configuracao();
  if (!cfg) return json({ erro: 'O PIN ainda não foi configurado na Vercel.' }, 503);

  // Sem o contador de tentativas, o PIN de 4 números seria fácil de adivinhar: não entra ninguém.
  const limite = configuracaoLimite();
  if (!limite) return json({ erro: 'O limite de tentativas (Upstash Redis) ainda não foi configurado na Vercel.' }, 503);

  let pin = '';
  try { pin = String((await request.json()).pin || ''); } catch (e) { /* corpo inválido */ }
  if (!/^\d{4}$/.test(pin)) return json({ erro: 'Digite os 4 números.' }, 400);

  const ip = ipDe(request);
  let tentativa;
  try {
    tentativa = await registrarTentativa(limite, ip);
  } catch (e) {
    return json({ erro: 'Não consegui conferir agora. Tente de novo em instantes.' }, 503);
  }
  if (!tentativa.permitido) {
    return json({ erro: `Muitas tentativas. Tente de novo em ${minutos(tentativa.esperaS)}.` }, 429,
      { 'retry-after': String(tentativa.esperaS) });
  }

  if (await pinCorreto(pin, cfg)) {
    try { await liberar(limite, ip); } catch (e) { /* os contadores expiram sozinhos */ }
    const token = await criarToken(cfg);
    return json({ ok: true }, 200, {
      'set-cookie': `${COOKIE}=${token}; Path=/; Max-Age=${DURACAO_S}; HttpOnly; Secure; SameSite=Lax`
    });
  }

  await esperar(1000);
  const aviso = tentativa.restantes > 0
    ? `PIN incorreto. ${tentativa.restantes === 1 ? 'Resta 1 tentativa' : `Restam ${tentativa.restantes} tentativas`} antes do bloqueio.`
    : 'PIN incorreto. Novas tentativas ficam bloqueadas por alguns minutos.';
  return json({ erro: aviso }, 401);
}
