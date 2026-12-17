// Codificador JPEG baseline mínimo, para 1 a 4 componentes sem subamostragem.
// Existe porque o canvas só gera JPEG em RGB, e a gráfica precisa de CMYK.

const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5,
  12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51,
  58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63
];

const QUANT_BASE = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99
];

// Tabelas de Huffman padrão (luminância) do anexo K da norma.
const DC_BITS = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const DC_VALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const AC_BITS = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 0x7d];
const AC_VALS = [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
  0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08, 0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
  0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
  0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
  0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa
];

function montarHuffman(bits, vals) {
  const codigo = new Uint16Array(256), tamanho = new Uint8Array(256);
  let c = 0, k = 0;
  for (let n = 1; n <= 16; n++) {
    for (let i = 0; i < bits[n - 1]; i++) { codigo[vals[k]] = c; tamanho[vals[k]] = n; c++; k++; }
    c <<= 1;
  }
  return { codigo, tamanho };
}
const HDC = montarHuffman(DC_BITS, DC_VALS);
const HAC = montarHuffman(AC_BITS, AC_VALS);

// Fatores do DCT rápido (AAN) para dividir junto com a quantização.
const AAN = [1, 1.387039845, 1.306562965, 1.175875602, 1, 0.785694958, 0.541196100, 0.275899379];

function tabelaQuant(qualidade) {
  const q = Math.max(1, Math.min(100, qualidade));
  const f = q < 50 ? 5000 / q : 200 - q * 2;
  const tab = new Uint8Array(64), div = new Float64Array(64);
  for (let i = 0; i < 64; i++) tab[i] = Math.max(1, Math.min(255, Math.floor((QUANT_BASE[i] * f + 50) / 100)));
  for (let l = 0; l < 8; l++) for (let c = 0; c < 8; c++) {
    const i = l * 8 + c;
    div[i] = 1 / (tab[i] * AAN[l] * AAN[c] * 8);
  }
  return { tab, div };
}

function fdct(d) {
  for (let i = 0; i < 64; i += 8) linha(d, i, 1);
  for (let i = 0; i < 8; i++) linha(d, i, 8);
}
function linha(d, o, p) {
  const t0 = d[o] + d[o + 7 * p], t7 = d[o] - d[o + 7 * p];
  const t1 = d[o + p] + d[o + 6 * p], t6 = d[o + p] - d[o + 6 * p];
  const t2 = d[o + 2 * p] + d[o + 5 * p], t5 = d[o + 2 * p] - d[o + 5 * p];
  const t3 = d[o + 3 * p] + d[o + 4 * p], t4 = d[o + 3 * p] - d[o + 4 * p];
  let t10 = t0 + t3, t13 = t0 - t3, t11 = t1 + t2, t12 = t1 - t2;
  d[o] = t10 + t11; d[o + 4 * p] = t10 - t11;
  const z1 = (t12 + t13) * 0.707106781;
  d[o + 2 * p] = t13 + z1; d[o + 6 * p] = t13 - z1;
  t10 = t4 + t5; t11 = t5 + t6; t12 = t6 + t7;
  const z5 = (t10 - t12) * 0.382683433, z2 = 0.541196100 * t10 + z5, z4 = 1.306562965 * t12 + z5, z3 = t11 * 0.707106781;
  const z11 = t7 + z3, z13 = t7 - z3;
  d[o + 5 * p] = z13 + z2; d[o + 3 * p] = z13 - z2; d[o + p] = z11 + z4; d[o + 7 * p] = z11 - z4;
}

class Escritor {
  constructor(tam) { this.buf = new Uint8Array(tam); this.n = 0; this.acc = 0; this.bits = 0; }
  garantir(k) {
    if (this.n + k <= this.buf.length) return;
    const novo = new Uint8Array(Math.max(this.buf.length * 2, this.n + k));
    novo.set(this.buf.subarray(0, this.n)); this.buf = novo;
  }
  byte(b) { this.garantir(1); this.buf[this.n++] = b; }
  word(w) { this.byte(w >> 8); this.byte(w & 255); }
  bytes(a) { for (const b of a) this.byte(b); }
  escrever(codigo, tam) {
    this.acc = (this.acc << tam) | codigo; this.bits += tam;
    while (this.bits >= 8) {
      const b = (this.acc >> (this.bits - 8)) & 255;
      this.byte(b); if (b === 255) this.byte(0);
      this.bits -= 8; this.acc &= (1 << this.bits) - 1;
    }
  }
  alinhar() { if (this.bits > 0) this.escrever((1 << (8 - this.bits)) - 1, 8 - this.bits); }
}

function categoria(v) { let a = v < 0 ? -v : v, n = 0; while (a) { n++; a >>= 1; } return n; }

/**
 * @param {Uint8Array} px amostras intercaladas (largura × altura × nComp)
 * @returns {Uint8Array} arquivo JPEG
 */
export function codificarJPEG(px, largura, altura, nComp, qualidade = 90) {
  const { tab, div } = tabelaQuant(qualidade);
  const w = new Escritor(Math.max(1 << 16, (largura * altura * nComp) >> 3));

  w.word(0xffd8);
  if (nComp === 4) {
    // Marcador Adobe (APP14) igual ao que o Ghostscript grava em PDFs CMYK.
    // Transform 0: os valores são CMYK diretos, 0 = sem tinta.
    w.word(0xffee); w.word(14);
    w.bytes([0x41, 0x64, 0x6f, 0x62, 0x65, 0x00, 0x64, 0x00, 0x00, 0x00, 0x00, 0x00]);
  }
  // DQT: uma tabela, usada por todos os componentes
  w.word(0xffdb); w.word(67); w.byte(0);
  for (let i = 0; i < 64; i++) w.byte(tab[ZIGZAG[i]]);
  // SOF0
  w.word(0xffc0); w.word(8 + 3 * nComp); w.byte(8); w.word(altura); w.word(largura); w.byte(nComp);
  for (let c = 0; c < nComp; c++) { w.byte(c + 1); w.byte(0x11); w.byte(0); }
  // DHT
  w.word(0xffc4); w.word(3 + 16 + DC_VALS.length + 1 + 16 + AC_VALS.length);
  w.byte(0x00); w.bytes(DC_BITS); w.bytes(DC_VALS);
  w.byte(0x10); w.bytes(AC_BITS); w.bytes(AC_VALS);
  // SOS
  w.word(0xffda); w.word(6 + 2 * nComp); w.byte(nComp);
  for (let c = 0; c < nComp; c++) { w.byte(c + 1); w.byte(0x00); }
  w.byte(0); w.byte(63); w.byte(0);

  const bloco = new Float64Array(64), q = new Int32Array(64);
  const dcAnt = new Int32Array(nComp);
  const linhaBytes = largura * nComp;

  for (let by = 0; by < altura; by += 8) {
    for (let bx = 0; bx < largura; bx += 8) {
      for (let c = 0; c < nComp; c++) {
        for (let y = 0; y < 8; y++) {
          const yy = Math.min(by + y, altura - 1) * linhaBytes;
          for (let x = 0; x < 8; x++) {
            const xx = Math.min(bx + x, largura - 1);
            bloco[y * 8 + x] = px[yy + xx * nComp + c] - 128;
          }
        }
        fdct(bloco);
        for (let i = 0; i < 64; i++) q[i] = Math.round(bloco[ZIGZAG[i]] * div[ZIGZAG[i]]);

        const dif = q[0] - dcAnt[c]; dcAnt[c] = q[0];
        const cd = categoria(dif);
        w.escrever(HDC.codigo[cd], HDC.tamanho[cd]);
        if (cd) w.escrever(dif < 0 ? dif + (1 << cd) - 1 : dif, cd);

        let zeros = 0;
        for (let i = 1; i < 64; i++) {
          const v = q[i];
          if (v === 0) { zeros++; continue; }
          while (zeros > 15) { w.escrever(HAC.codigo[0xf0], HAC.tamanho[0xf0]); zeros -= 16; }
          const ca = categoria(v), s = (zeros << 4) | ca;
          w.escrever(HAC.codigo[s], HAC.tamanho[s]);
          w.escrever(v < 0 ? v + (1 << ca) - 1 : v, ca);
          zeros = 0;
        }
        if (zeros) w.escrever(HAC.codigo[0], HAC.tamanho[0]);
      }
    }
  }
  w.alinhar();
  w.word(0xffd9);
  return w.buf.slice(0, w.n);
}
