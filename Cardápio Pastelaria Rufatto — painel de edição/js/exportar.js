// Gera PNG e PDF a partir do desenho em canvas, sem depender de bibliotecas externas.
import { PAGINA } from './dados.js';
import { desenhar } from './desenho.js';
import { avisar } from './ui.js';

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

function montarPDF(paginas, larguraPt, alturaPt, sangriaPt) {
  const objetos = [];
  const n = paginas.length;
  const kids = paginas.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

  objetos.push({ corpo: '<</Type/Catalog/Pages 2 0 R>>' });
  objetos.push({ corpo: `<</Type/Pages/Kids[${kids}]/Count ${n}>>` });

  const W = larguraPt.toFixed(3), H = alturaPt.toFixed(3);
  paginas.forEach((p, i) => {
    const nImg = 4 + i * 3, nCont = 5 + i * 3;
    const trim = sangriaPt
      ? `/TrimBox[${sangriaPt.toFixed(3)} ${sangriaPt.toFixed(3)} ${(larguraPt - sangriaPt).toFixed(3)} ${(alturaPt - sangriaPt).toFixed(3)}]`
      : '';
    objetos.push({
      corpo: `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]${trim}` +
        `/Resources<</XObject<</Im0 ${nImg} 0 R>>>>/Contents ${nCont} 0 R>>`
    });
    objetos.push({
      corpo: `<</Type/XObject/Subtype/Image/Width ${p.largura}/Height ${p.altura}` +
        `/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpeg.length}>>`,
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
  xref += `trailer\n<</Size ${objetos.length + 1}/Root 1 0 R>>\nstartxref\n${inicioXref}\n%%EOF\n`;
  empurrar(bytes(xref));

  return new Blob(pedacos, { type: 'application/pdf' });
}

export async function baixarPDF(dados, artes, { comSangria = true, qualidade = 0.92 } = {}) {
  const paginas = [];
  let larguraPt = 0, alturaPt = 0;
  for (const p of [1, 2]) {
    const { canvas, larguraPt: w, alturaPt: h } = renderizarPagina(p, dados, artes, { comSangria });
    larguraPt = w; alturaPt = h;
    const blob = await paraBlob(canvas, 'image/jpeg', qualidade);
    paginas.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), largura: canvas.width, altura: canvas.height });
  }
  const pdf = montarPDF(paginas, larguraPt, alturaPt, comSangria ? PAGINA.sangria : 0);
  await entregar(pdf, comSangria ? 'cardapio-rufatto-grafica.pdf' : 'cardapio-rufatto.pdf');
}

export async function baixarDados(dados) {
  await entregar(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }), 'cardapio-rufatto-textos.json');
}
