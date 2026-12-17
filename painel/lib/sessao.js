// Sessão do painel: um cookie assinado com HMAC, validado no servidor da Vercel.
// Variáveis de ambiente (Vercel → Settings → Environment Variables):
//   PAINEL_PIN      o PIN de 4 números
//   PAINEL_SEGREDO  um texto longo e aleatório, usado para assinar o cookie

export const COOKIE = 'rufatto_sessao';
export const DURACAO_S = 60 * 60 * 24 * 30; // 30 dias

const enc = new TextEncoder();

async function chave(segredo) {
  return crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function assinar(segredo, texto) {
  const sig = await crypto.subtle.sign('HMAC', await chave(segredo), enc.encode(texto));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Compara dois textos sem revelar, pelo tempo, onde eles diferem.
function iguais(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function configuracao(env = process.env) {
  const pin = String(env.PAINEL_PIN || '').trim();
  const segredo = String(env.PAINEL_SEGREDO || '');
  if (!/^\d{4}$/.test(pin) || segredo.length < 16) return null;
  return { pin, segredo };
}

// O PIN entra na assinatura: trocar o PIN encerra todas as sessões abertas.
export async function criarToken({ pin, segredo }, agora = Date.now()) {
  const expira = Math.floor(agora / 1000) + DURACAO_S;
  return `${expira}.${await assinar(segredo, `${expira}:${pin}`)}`;
}

export async function tokenValido(token, { pin, segredo }, agora = Date.now()) {
  if (!token) return false;
  const [expira, sig] = token.split('.');
  if (!/^\d+$/.test(expira || '') || !sig) return false;
  if (Number(expira) < agora / 1000) return false;
  return iguais(sig, await assinar(segredo, `${expira}:${pin}`));
}

export async function pinCorreto(tentativa, { pin, segredo }) {
  // compara as assinaturas, não os PINs, para o tempo de resposta não dar pistas
  const [a, b] = await Promise.all([assinar(segredo, 'pin:' + tentativa), assinar(segredo, 'pin:' + pin)]);
  return iguais(a, b);
}

export function lerCookie(request, nome = COOKIE) {
  const cab = request.headers.get('cookie') || '';
  for (const parte of cab.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k === nome) return v.join('=');
  }
  return '';
}
