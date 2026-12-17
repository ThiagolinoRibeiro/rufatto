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

/* ---------------- PDF mínimo: uma imagem JPEG por página ---------------- */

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

/**
 * @param {Array} paginas cada uma: { jpeg, largura, altura, espaco, larguraPt, alturaPt, trim?, bleed? }
 */
function montarPDF(paginas, titulo) {
  const objetos = [];
  const n = paginas.length;
  const kids = paginas.map((_, i) => `${4 + i * 3} 0 R`).join(' ');

  objetos.push({ corpo: '<</Type/Catalog/Pages 2 0 R>>' });
  objetos.push({ corpo: `<</Type/Pages/Kids[${kids}]/Count ${n}>>` });
  objetos.push({ corpo: `<</Title ${textoPDF(titulo)}/Producer (Painel Rufatto)/Trapped/False>>` });

  paginas.forEach((p, i) => {
    const nImg = 5 + i * 3, nCont = 6 + i * 3;
    const W = n3(p.larguraPt), H = n3(p.alturaPt);
    const caixas = (p.bleed ? caixa('BleedBox', p.bleed) : '') + (p.trim ? caixa('TrimBox', p.trim) : '');
    objetos.push({
      corpo: `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]${caixas}` +
        `/Resources<</XObject<</Im0 ${nImg} 0 R>>>>/Contents ${nCont} 0 R>>`
    });
    objetos.push({
      corpo: `<</Type/XObject/Subtype/Image/Width ${p.largura}/Height ${p.altura}` +
        `/ColorSpace/${p.espaco}/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpeg.length}>>`,
      fluxo: p.jpeg
    });
    const conteudo = bytes(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q\n`);
    objetos.push({ corpo: `<</Length ${conteudo.length}>>`, fluxo: conteudo });
  });

  const pedacos = [];
  let pos = 0;
  const empurrar = u8 => { pedacos.push(u8); pos += u8.length; };

  empurrar(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets = [0];
  objetos.forEach((o, i) => {
    offsets.push(pos);
    empurrar(bytes(`${i + 1} 0 obj\n${o.corpo}\n`));
    if (o.fluxo) {
      empurrar(bytes('stream\n'));
      empurrar(o.fluxo);
      empurrar(bytes('\nendstream\n'));
    }
    empurrar(bytes('endobj\n'));
  });

  const inicioXref = pos;
  let xref = `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objetos.length; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  xref += `trailer\n<</Size ${objetos.length + 1}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${inicioXref}\n%%EOF\n`;
  empurrar(bytes(xref));

  return new Blob(pedacos, { type: 'application/pdf' });
}

const TITULO = 'Cardápio Pastelaria Rufatto';
const espera = () => new Promise(r => setTimeout(r, 0));   // deixa a tela atualizar entre etapas pesadas

async function jpegRGB(canvas, qualidade) {
  const blob = await paraBlob(canvas, 'image/jpeg', qualidade);
  return new Uint8Array(await blob.arrayBuffer());
}

/** PDF simples, no formato final (sem sangria): para enviar e imprimir em casa. */
export async function baixarPDF(dados, artes, { qualidade = 0.92 } = {}) {
  const paginas = [];
  for (const p of [1, 2]) {
    const { canvas, larguraPt, alturaPt } = renderizarPagina(p, dados, artes, { comSangria: false });
    paginas.push({ jpeg: await jpegRGB(canvas, qualidade), largura: canvas.width, altura: canvas.height, espaco: 'DeviceRGB', larguraPt, alturaPt });
  }
  await entregar(montarPDF(paginas, TITULO), 'cardapio-rufatto.pdf');
}

/* ---------------- arquivos para a gráfica ---------------- */

const MM = 72 / 25.4;
const MARGEM_MARCAS = 10 * MM;      // área branca em volta, onde ficam as marcas
const MARCA_FOLGA = 0.5 * MM;       // as marcas param 0,5 mm antes da borda do papel
const MARCA_ESPESSURA = 0.45;       // pt (≈ 0,16 mm)

function caixasSangria(ox, oy) {
  const s = PAGINA.sangria, W = PAGINA.largura, H = PAGINA.altura;
  return {
    bleed: [ox, oy, ox + W, oy + H],
    trim: [ox + s, oy + s, ox + W - s, oy + H - s]
  };
}

/** Página com sangria e, em volta, margem branca com marcas de corte e identificação. */
function renderizarComMarcas(pagina, dados, artes, escala = ESCALA) {
  const M = MARGEM_MARCAS, s = PAGINA.sangria, W = PAGINA.largura, H = PAGINA.altura;
  const larguraPt = W + 2 * M, alturaPt = H + 2 * M;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(larguraPt * escala);
  canvas.height = Math.round(alturaPt * escala);
  const ctx = canvas.getContext('2d');
  ctx.scale(escala, escala);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, larguraPt, alturaPt);

  ctx.save();
  ctx.translate(M, M);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  desenhar(ctx, pagina, dados, artes[pagina]);
  ctx.restore();

  // marcas de corte: na linha do corte, da borda do papel até o começo da sangria
  const xs = [M + s, M + W - s], ys = [M + s, M + H - s];
  const ini = MARCA_FOLGA, fimEsq = M, iniDir = M + W, fimDir = larguraPt - MARCA_FOLGA;
  const iniBaixo = M + H, fimBaixo = alturaPt - MARCA_FOLGA;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = MARCA_ESPESSURA;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (const x of xs) { ctx.moveTo(x, ini); ctx.lineTo(x, fimEsq); ctx.moveTo(x, iniBaixo); ctx.lineTo(x, fimBaixo); }
  for (const y of ys) { ctx.moveTo(ini, y); ctx.lineTo(fimEsq, y); ctx.moveTo(iniDir, y); ctx.lineTo(fimDir, y); }
  ctx.stroke();

  // identificação na margem de cima
  const largFinal = Math.round((W - 2 * s) / MM), altFinal = Math.round((H - 2 * s) / MM);
  const sangriaMm = Math.round(s / MM);
  ctx.fillStyle = '#000';
  ctx.font = '400 6px Oswald';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${TITULO} · ${pagina === 1 ? 'FRENTE' : 'VERSO'} · formato final ${largFinal} × ${altFinal} mm · sangria ${sangriaMm} mm`,
    M + s + 8 * MM, M - 9.2);

  return { canvas, larguraPt, alturaPt };
}

export const OPCOES_GRAFICA = {
  'rgb-sangria': { arquivo: 'cardapio-rufatto-RGB-sangria.pdf' },
  'cmyk-sangria': { arquivo: 'cardapio-rufatto-CMYK-sangria.pdf' },
  'rgb-marcas': { arquivo: 'cardapio-rufatto-RGB-com-marcas.pdf' }
};

/**
 * Gera um dos PDFs para a gráfica.
 * @param {'rgb-sangria'|'cmyk-sangria'|'rgb-marcas'} tipo
 */
export async function baixarPDFGrafica(tipo, dados, artes, { qualidade = 0.92 } = {}) {
  const opcao = OPCOES_GRAFICA[tipo];
  if (!opcao) throw new Error('Tipo de PDF desconhecido: ' + tipo);
  const paginas = [];

  for (const p of [1, 2]) {
    await espera();
    if (tipo === 'rgb-marcas') {
      const { canvas, larguraPt, alturaPt } = renderizarComMarcas(p, dados, artes);
      paginas.push({
        jpeg: await jpegRGB(canvas, qualidade), largura: canvas.width, altura: canvas.height,
        espaco: 'DeviceRGB', larguraPt, alturaPt, ...caixasSangria(MARGEM_MARCAS, MARGEM_MARCAS)
      });
      continue;
    }

    const { canvas, larguraPt, alturaPt } = renderizarPagina(p, dados, artes, { comSangria: true });
    const base = { largura: canvas.width, altura: canvas.height, larguraPt, alturaPt, ...caixasSangria(0, 0) };
    if (tipo === 'rgb-sangria') {
      paginas.push({ ...base, jpeg: await jpegRGB(canvas, qualidade), espaco: 'DeviceRGB' });
    } else {
      const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      canvas.width = canvas.height = 0;                 // libera memória antes da conversão
      await espera();
      const cmyk = rgbaParaCmyk(rgba);
      await espera();
      const jpeg = codificarJPEG(cmyk, base.largura, base.altura, 4, Math.round(qualidade * 100));
      paginas.push({ ...base, jpeg, espaco: 'DeviceCMYK' });
    }
  }
  await entregar(montarPDF(paginas, TITULO), opcao.arquivo);
}

export async function baixarDados(dados) {
  await entregar(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }), 'cardapio-rufatto-textos.json');
}
