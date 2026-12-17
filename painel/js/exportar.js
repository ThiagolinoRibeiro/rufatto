// Gera PNG e PDF a partir do desenho em canvas, sem depender de bibliotecas externas.
import { PAGINA } from './dados.js';
import { desenhar } from './desenho.js';
import { avisar } from './ui.js';
import { rgbaParaCmyk } from './cmyk.js';
import { codificarJPEG } from './jpeg.js';

export const DPI_EXPORT = 288;          // 4 px por ponto: resolução nativa da arte
const ESCALA = DPI_EXPORT / 72;

/** Desenha uma página num canvas novo, em alta resolução. */
export function renderizarPagina(pagina, dados, artes, { comSangria = true, escala = ESCALA } = {}) {
  const s = PAGINA.sangria;
  const larguraPt = comSangria ? PAGINA.largura : PAGINA.largura - 2 * s;
  const alturaPt = comSangria ? PAGINA.altura : PAGINA.altura - 2 * s;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(larguraPt * escala);
  canvas.height = Math.round(alturaPt * escala);
  const ctx = canvas.getContext('2d');
  ctx.scale(escala, escala);
  if (!comSangria) ctx.translate(-s, -s);
  desenhar(ctx, pagina, dados, artes[pagina]);
  return { canvas, larguraPt, alturaPt };
}

const paraBlob = (canvas, tipo, q) => new Promise(r => canvas.toBlob(r, tipo, q));

/* ---------------- entrega do arquivo ---------------- */

let salvador;           // namespace "downloads" do Claude, guardado depois de resolvido

async function obterSalvador() {
  if (salvador) return salvador;
  try {
    const d = window.claude && claude.use ? await claude.use('downloads') : null;
    if (d) salvador = d;
    return d;
  } catch (e) { return null; }
}

/** Resolve a capacidade cedo, para o primeiro download não esperar por ela. */
export function prepararDownloads() { obterSalvador(); }

const MENSAGEM = {
  declined: 'Download cancelado.',
  rate_limited: 'Espere um instante e tente de novo.',
  too_large: 'O arquivo ficou grande demais para este aparelho.',
  host_unavailable: 'Este aplicativo não consegue salvar arquivos. Abra o painel no navegador do computador.'
};

async function entregar(blob, nome) {
  const d = await obterSalvador();
  if (d) {
    try {
      await d.save({ filename: nome, data: blob });
      avisar('Arquivo salvo: ' + nome);
    } catch (e) {
      avisar(MENSAGEM[e && e.code] || 'Não consegui salvar o arquivo.', 'erro');
    }
    return;
  }
  // Fora do Claude (por exemplo, numa cópia local), o download direto funciona.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  avisar('Arquivo gerado: ' + nome);
}

export async function baixarImagem(pagina, dados, artes, { comSangria = false } = {}) {
  const { canvas } = renderizarPagina(pagina, dados, artes, { comSangria });
  const blob = await paraBlob(canvas, 'image/png');
  await entregar(blob, `cardapio-rufatto-${pagina === 1 ? 'frente' : 'verso'}.png`);
}

/* ---------------- PDF mínimo ---------------- */

const enc = new TextEncoder();
const bytes = s => enc.encode(s);
const n3 = v => (+v).toFixed(3);
const caixa = (nome, [x0, y0, x1, y1]) => `/${nome}[${n3(x0)} ${n3(y0)} ${n3(x1)} ${n3(y1)}]`;

// Texto em UTF-16BE para o dicionário /Info (aceita acentos).
function textoPDF(s) {
  let hex = 'FEFF';
  for (const ch of s) hex += ch.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

/** Imagem JPEG ocupando o retângulo (x, y, w, h) da página, em pontos. */
const imagemJPEG = (jpeg, largura, altura, espaco, x, y, w, h) => ({
  dict: `/Type/XObject/Subtype/Image/Width ${largura}/Height ${altura}/ColorSpace/${espaco}/BitsPerComponent 8/Filter/DCTDecode`,
  dados: jpeg, x, y, w, h
});

/**
 * @param {Array} paginas cada uma: { larguraPt, alturaPt, trim?, bleed?, imagens: [...], vetor?: string }
 *   imagens são desenhadas na ordem; "vetor" são comandos PDF desenhados por cima.
 */
function montarPDF(paginas, titulo) {
  // numeração: 1 catálogo, 2 páginas, 3 info; depois, por página: página, imagens…, conteúdo
  let proximo = 4;
  const plano = paginas.map(p => {
    const nPag = proximo++;
    const nImgs = p.imagens.map(() => proximo++);
    const nCont = proximo++;
    return { p, nPag, nImgs, nCont };
  });

  const objetos = new Map();
  objetos.set(1, { corpo: '<</Type/Catalog/Pages 2 0 R>>' });
  objetos.set(2, { corpo: `<</Type/Pages/Kids[${plano.map(x => x.nPag + ' 0 R').join(' ')}]/Count ${plano.length}>>` });
  objetos.set(3, { corpo: `<</Title ${textoPDF(titulo)}/Producer (Painel Rufatto)/Trapped/False>>` });

  for (const { p, nPag, nImgs, nCont } of plano) {
    const W = n3(p.larguraPt), H = n3(p.alturaPt);
    const caixas = (p.bleed ? caixa('BleedBox', p.bleed) : '') + (p.trim ? caixa('TrimBox', p.trim) : '');
    const xobj = nImgs.map((n, i) => `/Im${i} ${n} 0 R`).join('');
    objetos.set(nPag, {
      corpo: `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]${caixas}` +
        `/Resources<</XObject<<${xobj}>>>>/Contents ${nCont} 0 R>>`
    });
    let conteudo = '';
    p.imagens.forEach((img, i) => {
      objetos.set(nImgs[i], { corpo: `<<${img.dict}/Length ${img.dados.length}>>`, fluxo: img.dados });
      conteudo += `q ${img.preparo || ''} ${n3(img.w)} 0 0 ${n3(img.h)} ${n3(img.x)} ${n3(img.y)} cm /Im${i} Do Q\n`;
    });
    if (p.vetor) conteudo += p.vetor;
    const c = bytes(conteudo);
    objetos.set(nCont, { corpo: `<</Length ${c.length}>>`, fluxo: c });
  }

  const pedacos = [];
  let pos = 0;
  const empurrar = u8 => { pedacos.push(u8); pos += u8.length; };

  empurrar(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const total = proximo - 1;
  const offsets = [0];
  for (let i = 1; i <= total; i++) {
    const o = objetos.get(i);
    offsets.push(pos);
    empurrar(bytes(`${i} 0 obj\n${o.corpo}\n`));
    if (o.fluxo) {
      empurrar(bytes('stream\n'));
      empurrar(o.fluxo);
      empurrar(bytes('\nendstream\n'));
    }
    empurrar(bytes('endobj\n'));
  }

  const inicioXref = pos;
  let xref = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= total; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  xref += `trailer\n<</Size ${total + 1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${inicioXref}\n%%EOF\n`;
  empurrar(bytes(xref));

  return new Blob(pedacos, { type: 'application/pdf' });
}

const TITULO = 'Cardápio Pastelaria Rufatto';
const espera = () => new Promise(r => setTimeout(r, 0));   // deixa a tela atualizar entre etapas pesadas

async function jpegRGB(canvas, qualidade) {
  const blob = await paraBlob(canvas, 'image/jpeg', qualidade);
  return new Uint8Array(await blob.arrayBuffer());
}

/** Canvas → JPEG CMYK (converte e libera o canvas). */
async function jpegCMYK(canvas, qualidade) {
  const w = canvas.width, h = canvas.height;
  const rgba = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  canvas.width = canvas.height = 0;                 // libera memória antes da conversão
  await espera();
  const cmyk = rgbaParaCmyk(rgba);
  await espera();
  return codificarJPEG(cmyk, w, h, 4, Math.round(qualidade * 100));
}

/** PDF simples, no formato final (sem sangria): para enviar e imprimir em casa. */
export async function baixarPDF(dados, artes, { qualidade = 0.92 } = {}) {
  const paginas = [];
  for (const p of [1, 2]) {
    const { canvas, larguraPt, alturaPt } = renderizarPagina(p, dados, artes, { comSangria: false });
    paginas.push({
      larguraPt, alturaPt,
      imagens: [imagemJPEG(await jpegRGB(canvas, qualidade), canvas.width, canvas.height, 'DeviceRGB', 0, 0, larguraPt, alturaPt)]
    });
  }
  await entregar(montarPDF(paginas, TITULO), 'cardapio-rufatto.pdf');
}

/* ---------------- arquivos para a gráfica ---------------- */

const MM = 72 / 25.4;
const MARGEM_MARCAS = 10 * MM;      // área branca em volta, onde ficam as marcas
const MARCA_FOLGA = 0.4 * MM;       // as marcas param 0,4 mm antes da borda do papel
const MARCA_ESPESSURA = 0.45;       // pt (≈ 0,16 mm), igual ao PDF de exemplo da gráfica
// Cor das marcas e da identificação: preto em RGB; em CMYK, o mesmo preto do PDF de exemplo.
const PRETO = { rgb: { traco: '0 0 0 RG', preenche: '0 0 0 rg' }, cmyk: { traco: '0.722 0.675 0.671 0.882 K', preenche: '0.722 0.675 0.671 0.882 k' } };
const ESCALA_TEXTO = 20;            // px por ponto na identificação (1440 dpi): bordas nítidas

function caixasSangria(ox, oy) {
  const s = PAGINA.sangria, W = PAGINA.largura, H = PAGINA.altura;
  return {
    bleed: [ox, oy, ox + W, oy + H],
    trim: [ox + s, oy + s, ox + W - s, oy + H - s]
  };
}

/** Marcas de corte em vetor (coordenadas do PDF: origem embaixo à esquerda). */
function marcasDeCorte(larguraPt, alturaPt, cor) {
  const M = MARGEM_MARCAS, s = PAGINA.sangria, W = PAGINA.largura, H = PAGINA.altura, f = MARCA_FOLGA;
  const xs = [M + s, M + W - s], ys = [M + s, M + H - s];
  const linha = (x0, y0, x1, y1) => `${n3(x0)} ${n3(y0)} m ${n3(x1)} ${n3(y1)} l S\n`;
  let ops = `q ${MARCA_ESPESSURA} w 0 J 0 j ${cor.traco}\n`;
  for (const x of xs) ops += linha(x, f, x, M) + linha(x, M + H, x, alturaPt - f);
  for (const y of ys) ops += linha(f, y, M, y) + linha(M + W, y, larguraPt - f, y);
  return ops + 'Q\n';
}

/**
 * Identificação na margem de cima, como máscara de 1 bit em alta resolução:
 * sai nítida na impressão e é pintada só com a cor das marcas (sem fundo).
 */
function identificacao(pagina, alturaPt) {
  const M = MARGEM_MARCAS, s = PAGINA.sangria, W = PAGINA.largura, H = PAGINA.altura;
  const texto = `${TITULO} · ${pagina === 1 ? 'FRENTE' : 'VERSO'} · formato final ` +
    `${Math.round((W - 2 * s) / MM)} × ${Math.round((H - 2 * s) / MM)} mm · sangria ${Math.round(s / MM)} mm`;
  const k = ESCALA_TEXTO, corpo = 6, sobe = 6, desce = 2;            // pt
  const medida = document.createElement('canvas').getContext('2d');
  medida.font = `400 ${corpo}px Oswald`;
  const larguraPt = Math.ceil(medida.measureText(texto).width) + 1, alturaTxt = sobe + desce;

  const c = document.createElement('canvas');
  c.width = Math.ceil(larguraPt * k);
  c.height = Math.ceil(alturaTxt * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(k, k);
  ctx.fillStyle = '#000';
  ctx.font = `400 ${corpo}px Oswald`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(texto, 0, sobe);

  // 1 bit por pixel; na máscara, 0 = pinta, 1 = deixa passar
  const px = ctx.getImageData(0, 0, c.width, c.height).data;
  const porLinha = Math.ceil(c.width / 8);
  const bits = new Uint8Array(porLinha * c.height).fill(255);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (px[(y * c.width + x) * 4] < 128) bits[y * porLinha + (x >> 3)] &= ~(0x80 >> (x & 7));
    }
  }
  const linhaBase = alturaPt - (M - 9.2);                           // mesma altura do exemplo
  return {
    dict: `/Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ImageMask true/BitsPerComponent 1/Decode[0 1]`,
    dados: bits,
    x: M + s + 8 * MM, y: linhaBase - desce, w: larguraPt, h: alturaTxt
  };
}

export const OPCOES_GRAFICA = {
  'cmyk-sangria': { arquivo: 'cardapio-rufatto-CMYK-sangria.pdf', cmyk: true, marcas: false },
  'cmyk-marcas': { arquivo: 'cardapio-rufatto-CMYK-com-marcas.pdf', cmyk: true, marcas: true },
  'rgb-sangria': { arquivo: 'cardapio-rufatto-RGB-sangria.pdf', cmyk: false, marcas: false },
  'rgb-marcas': { arquivo: 'cardapio-rufatto-RGB-com-marcas.pdf', cmyk: false, marcas: true }
};

/**
 * Gera um dos PDFs para a gráfica.
 * @param {'cmyk-sangria'|'cmyk-marcas'|'rgb-sangria'|'rgb-marcas'} tipo
 */
export async function baixarPDFGrafica(tipo, dados, artes, { qualidade = 0.92 } = {}) {
  const opcao = OPCOES_GRAFICA[tipo];
  if (!opcao) throw new Error('Tipo de PDF desconhecido: ' + tipo);
  const W = PAGINA.largura, H = PAGINA.altura;
  const M = opcao.marcas ? MARGEM_MARCAS : 0;
  const larguraPt = W + 2 * M, alturaPt = H + 2 * M;
  const cor = opcao.cmyk ? PRETO.cmyk : PRETO.rgb;
  const paginas = [];

  for (const p of [1, 2]) {
    await espera();
    const { canvas } = renderizarPagina(p, dados, artes, { comSangria: true });
    const largura = canvas.width, altura = canvas.height;
    const jpeg = opcao.cmyk ? await jpegCMYK(canvas, qualidade) : await jpegRGB(canvas, qualidade);
    const pagina = {
      larguraPt, alturaPt, ...caixasSangria(M, M),
      imagens: [imagemJPEG(jpeg, largura, altura, opcao.cmyk ? 'DeviceCMYK' : 'DeviceRGB', M, M, W, H)]
    };
    if (opcao.marcas) {
      const rotulo = identificacao(p, alturaPt);
      rotulo.preparo = cor.preenche;                 // a máscara é pintada com a cor de preenchimento
      pagina.imagens.push(rotulo);
      pagina.vetor = marcasDeCorte(larguraPt, alturaPt, cor);
    }
    paginas.push(pagina);
  }
  await entregar(montarPDF(paginas, TITULO), opcao.arquivo);
}

export async function baixarDados(dados) {
  await entregar(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }), 'cardapio-rufatto-textos.json');
}
