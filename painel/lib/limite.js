// Limite de tentativas de PIN, guardado no Upstash Redis (API REST, sem dependências).
//
// Um PIN de 4 números tem só 10 mil combinações. Sem um lugar para contar os erros,
// dá para testar todas em poucos minutos mandando tentativas em paralelo.
// Por isso cada tentativa é contada ANTES de conferir o PIN:
//   • por IP:  no máximo 5 tentativas a cada 15 minutos;
//   • geral:   no máximo 20 tentativas por hora, somando todos os IPs
//              (segura quem troca de IP; quem já entrou continua logado pelo cookie).
// Acertar o PIN zera os dois contadores.
//
// Variáveis de ambiente (criadas pela integração Upstash do Marketplace da Vercel):
//   KV_REST_API_URL / KV_REST_API_TOKEN   ou   UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN
// Para testar sem Redis (só no computador): PAINEL_SEM_LIMITE=1

export const LIMITE_IP = 5;
export const JANELA_IP_S = 15 * 60;
export const LIMITE_GERAL = 20;
export const JANELA_GERAL_S = 60 * 60;

const PREFIXO = 'rufatto:pin:';

export function configuracaoLimite(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '';
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
  if (url && token) return { url: url.replace(/\/+$/, ''), token };
  if (env.PAINEL_SEM_LIMITE === '1') return { desligado: true };
  return null;
}

async function pipeline(cfg, comandos) {
  const r = await fetch(cfg.url + '/pipeline', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + cfg.token, 'content-type': 'application/json' },
    body: JSON.stringify(comandos)
  });
  if (!r.ok) throw new Error('Upstash respondeu ' + r.status);
  const res = await r.json();
  const erro = res.find(x => x && x.error);
  if (erro) throw new Error('Upstash: ' + erro.error);
  return res.map(x => x.result);
}

/** IP do visitante. A Vercel sobrescreve estes cabeçalhos, então não dá para forjá-los. */
export function ipDe(request) {
  const h = request.headers;
  return (h.get('x-real-ip') || (h.get('x-forwarded-for') || '').split(',')[0] || 'desconhecido').trim();
}

/**
 * Conta uma tentativa. Devolve se ela pode seguir e, se não, quantos segundos esperar.
 * @returns {Promise<{ permitido: boolean, esperaS: number, restantes: number }>}
 */
export async function registrarTentativa(cfg, ip) {
  if (cfg.desligado) return { permitido: true, esperaS: 0, restantes: LIMITE_IP };
  const kIp = PREFIXO + 'ip:' + ip, kGeral = PREFIXO + 'geral';
  // SET NX cria a chave já com validade; INCR mantém a validade existente.
  const [, nIp, ttlIp, , nGeral, ttlGeral] = await pipeline(cfg, [
    ['SET', kIp, '0', 'EX', String(JANELA_IP_S), 'NX'], ['INCR', kIp], ['TTL', kIp],
    ['SET', kGeral, '0', 'EX', String(JANELA_GERAL_S), 'NX'], ['INCR', kGeral], ['TTL', kGeral]
  ]);
  const esperas = [];
  if (nIp > LIMITE_IP) esperas.push(ttlIp);
  if (nGeral > LIMITE_GERAL) esperas.push(ttlGeral);
  return {
    permitido: esperas.length === 0,
    esperaS: esperas.length ? Math.max(1, ...esperas) : 0,
    restantes: Math.max(0, Math.min(LIMITE_IP - nIp, LIMITE_GERAL - nGeral))
  };
}

/** PIN correto: zera os contadores. */
export async function liberar(cfg, ip) {
  if (cfg.desligado) return;
  await pipeline(cfg, [['DEL', PREFIXO + 'ip:' + ip], ['DEL', PREFIXO + 'geral']]);
}
