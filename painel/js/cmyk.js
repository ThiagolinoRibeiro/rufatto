// Conversão RGB → CMYK feita no navegador.
//
// O navegador não tem perfis ICC de impressão, então as curvas abaixo foram
// ajustadas para reproduzir o PDF CMYK de referência (gerado pelo Ghostscript com
// o perfil padrão dele): GCR moderado, preto composto e tinta total de no máximo 300%.
// A diferença média para a referência nas cores do cardápio ficou em torno de 5%.

const K_CURVA = [[0, 0], [0.2, 0], [0.25, 0.012], [0.57, 0.333], [0.71, 0.635], [0.82, 0.773], [1, 0.882]];
const C_CURVA = [[0, 0], [0.05, 0.035], [0.25, 0.21], [0.64, 0.44], [0.82, 0.55], [1, 0.72]];
const M_CURVA = [[0, 0], [0.06, 0.05], [0.23, 0.40], [0.37, 0.55], [0.61, 0.75], [1, 0.85]];
const Y_CURVA = [[0, 0], [0.06, 0.047], [0.13, 0.118], [0.37, 0.56], [0.66, 0.75], [0.85, 0.9], [1, 0.95]];
const UCR = [0, 0.9, 1];          // quanto do cinza é retirado de C, M e Y antes da curva
const TINTA_MAX = 3;              // 300%

function interp(p, x) {
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const [a, b] = p[i - 1], [c, d] = p[i];
      return b + (d - b) * (x - a) / (c - a);
    }
  }
  return p[p.length - 1][1];
}

// Tabelas com 1024 passos para não calcular curva por pixel.
const PASSOS = 1024;
const tabela = curva => {
  const t = new Float32Array(PASSOS + 1);
  for (let i = 0; i <= PASSOS; i++) t[i] = interp(curva, i / PASSOS);
  return t;
};
const TK = tabela(K_CURVA), TC = tabela(C_CURVA), TM = tabela(M_CURVA), TY = tabela(Y_CURVA);
const CURVAS = [TC, TM, TY];

/** Converte uma cor (0–1) para CMYK (0–1). Exportada para conferência. */
export function corParaCmyk(r, g, b) {
  const v = [1 - r, 1 - g, 1 - b];
  const mn = Math.min(v[0], v[1], v[2]);
  const k = TK[Math.round(mn * PASSOS)];
  const o = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const a = UCR[i] * mn;
    const y = a >= 1 ? 1 : Math.max(0, (v[i] - a) / (1 - a));
    o[i] = CURVAS[i][Math.round(y * PASSOS)];
  }
  const soma = o[0] + o[1] + o[2];
  if (soma + k > TINTA_MAX) {
    const f = (TINTA_MAX - k) / soma;
    o[0] *= f; o[1] *= f; o[2] *= f;
  }
  return [o[0], o[1], o[2], k];
}

/**
 * RGBA do canvas → CMYK intercalado (0 = sem tinta, 255 = 100%).
 * Guarda as cores já convertidas, porque o cardápio repete muitas cores iguais.
 */
export function rgbaParaCmyk(rgba) {
  const n = rgba.length >> 2;
  const saida = new Uint8Array(n * 4);
  const cache = new Map();
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 4) {
    const chave = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    let c = cache.get(chave);
    if (c === undefined) {
      const [cc, mm, yy, kk] = corParaCmyk(rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255);
      c = (Math.round(cc * 255) << 24 >>> 0) + (Math.round(mm * 255) << 16) + (Math.round(yy * 255) << 8) + Math.round(kk * 255);
      if (cache.size < 2e6) cache.set(chave, c);
    }
    saida[j] = c >>> 24; saida[j + 1] = (c >>> 16) & 255; saida[j + 2] = (c >>> 8) & 255; saida[j + 3] = c & 255;
  }
  return saida;
}
