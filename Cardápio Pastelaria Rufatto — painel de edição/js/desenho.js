// Desenha o cardápio sobre a arte original (as "placas" sem texto),
// em pontos de PDF: 1 unidade do contexto = 1 pt.
import { PADRAO, COR, FONTE, PAGINA } from './dados.js';

const espacado = s => [...String(s)].join(' ');

const FONTES_USADAS = [
  '400 58px Ultra',
  '800 12px "Playfair Display"',
  '400 8px Lora',
  '600 8px Lora',
  '500 11px Oswald',
  '600 12px Oswald',
  '400 17px "Kaushan Script"',
  '400 6px Oswald'
];

export async function carregarFontes() {
  if (!document.fonts) return;
  await Promise.all(FONTES_USADAS.map(f => document.fonts.load(f, 'Áãéç0123456789')));
  await document.fonts.ready;
}

/* ---------- utilidades de texto ---------- */

function def(ctx, familia, peso, tamanho) {
  ctx.font = `${peso} ${tamanho}px ${familia}`;
}

function largura(ctx, str, familia, peso, tamanho) {
  def(ctx, familia, peso, tamanho);
  return ctx.measureText(str).width;
}

function escrever(ctx, str, familia, peso, tamanho, cor, x, y, align = 'left') {
  def(ctx, familia, peso, tamanho);
  ctx.fillStyle = cor;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
}

// Reduz o corpo até o texto caber na largura disponível.
function corpoQueCabe(ctx, str, familia, peso, tamanho, max) {
  let t = tamanho;
  while (t > tamanho * 0.55 && largura(ctx, str, familia, peso, t) > max) t -= 0.2;
  return t;
}

function quebrar(ctx, str, familia, peso, tamanho, max) {
  def(ctx, familia, peso, tamanho);
  const palavras = String(str).split(/\s+/).filter(Boolean);
  const linhas = [];
  let atual = '';
  for (const p of palavras) {
    const teste = atual ? atual + ' ' + p : p;
    if (atual && ctx.measureText(teste).width > max) { linhas.push(atual); atual = p; }
    else atual = teste;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function arredondado(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function guia(ctx, x1, x2, y) {
  if (x2 - x1 < 5) return;
  ctx.save();
  ctx.strokeStyle = COR.guia;
  ctx.lineWidth = 0.95;
  ctx.lineCap = 'round';
  ctx.setLineDash([0.01, 2.62]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function selo(ctx, x, baseAlinhamento, rotulo = 'NOVO') {
  const t = espacado(rotulo);
  const w = largura(ctx, t, FONTE.oswald, 600, 6.4);
  const pad = 3.3, h = 11.2, r = 2.6, bw = w + pad * 2;
  ctx.fillStyle = COR.escuro;
  arredondado(ctx, x, baseAlinhamento - 9.6, bw, h, r);
  ctx.fill();
  escrever(ctx, t, FONTE.oswald, 600, 6.4, COR.branco, x + pad, baseAlinhamento - 1.7);
  return bw;
}

/* ---------- distribuição vertical das listas ---------- */

function distribuir(n, yIni, yFim, extras, passoBase, min, max) {
  if (n <= 0) return { ys: [], passo: passoBase };
  if (n === 1) return { ys: [yIni], passo: passoBase };
  const extraTotal = extras.slice(0, n - 1).reduce((a, b) => a + b, 0);
  let passo = (yFim - yIni - extraTotal) / (n - 1);
  passo = Math.min(Math.max(passo, min), max);
  const ys = [];
  let y = yIni;
  for (let i = 0; i < n; i++) { ys.push(y); y += passo + (extras[i] || 0); }
  return { ys, passo };
}

/* ---------- âncoras calculadas a partir do cardápio original ---------- */

let ancoras = null;

function calibrar(ctx) {
  if (ancoras) return ancoras;
  const c = (x, str, familia, peso, tamanho) => x + largura(ctx, str, familia, peso, tamanho) / 2;
  const p = PADRAO;
  ancoras = {
    sobretitulo: c(249.7, espacado(p.marca.sobretitulo), FONTE.oswald, 500, 11.2),
    nome: c(165.8, p.marca.nome, FONTE.ultra, 400, 58.5),
    frase1: c(478, p.marca.frase1, FONTE.kaushan, 400, 16.5),
    frase2: c(496.2, p.marca.frase2, FONTE.kaushan, 400, 16.5),
    chamada: c(114.2, p.contato.chamada, FONTE.oswald, 600, 14.2),
    numero: c(338.8, p.contato.numero, FONTE.ultra, 400, 20.2),
    rodape: c(153.2, espacado(p.contato.rodape), FONTE.oswald, 500, 8.2),
    faixa1: faixa(ctx, 170.2, p.salgados.titulo, 409.8, p.salgados.tamanho),
    faixa2: faixa(ctx, 193.6, p.doces.titulo, 386.4, p.doces.tamanho),
    precoPorcao: 540.5,
    precoCannoli: c(352.7, p.cannoli.preco, FONTE.ultra, 400, 24)
  };
  return ancoras;
}

function faixa(ctx, xTitulo, titulo, xTamanho, tamanho) {
  const wT = largura(ctx, titulo, FONTE.ultra, 400, 18.7);
  const wC = largura(ctx, tamanho, FONTE.oswald, 600, 12);
  return { vao: xTamanho - (xTitulo + wT), centro: (xTitulo + xTamanho + wC) / 2 };
}

function desenharFaixa(ctx, titulo, tamanho, ref, yTitulo, yTamanho) {
  const wT = largura(ctx, titulo, FONTE.ultra, 400, 18.7);
  const wC = largura(ctx, tamanho, FONTE.oswald, 600, 12);
  const total = wT + ref.vao + wC;
  const x0 = ref.centro - total / 2;
  escrever(ctx, titulo, FONTE.ultra, 400, 18.7, COR.branco, x0, yTitulo);
  escrever(ctx, tamanho, FONTE.oswald, 600, 12, COR.branco, x0 + wT + ref.vao, yTamanho);
}

/* ---------- blocos ---------- */

function cabecalho(ctx, d, a) {
  escrever(ctx, espacado(d.marca.sobretitulo), FONTE.oswald, 500, 11.2, COR.creme, a.sobretitulo, 33.7, 'center');
  escrever(ctx, d.marca.nome, FONTE.ultra, 400, 58.5, COR.creme, a.nome, 89.2, 'center');
  escrever(ctx, d.marca.frase1, FONTE.kaushan, 400, 16.5, COR.creme, a.frase1, 51.9, 'center');
  escrever(ctx, d.marca.frase2, FONTE.kaushan, 400, 16.5, COR.creme, a.frase2, 67.8, 'center');
}

function rodape(ctx, d, a) {
  escrever(ctx, d.contato.chamada, FONTE.oswald, 600, 14.2, COR.branco, a.chamada, 942, 'center');
  escrever(ctx, d.contato.numero, FONTE.ultra, 400, 20.2, COR.branco, a.numero, 942.7, 'center');
  escrever(ctx, espacado(d.contato.rodape), FONTE.oswald, 500, 8.2, COR.escuro, a.rodape, 975, 'center');
}

// Quanto a coluna precisa encolher para caber no espaço disponível (1 = tamanho original).
function escalaColuna(ctx, itens, cfg) {
  const { xNome, xPreco, yIni, yFim, passoBase, min, max } = cfg;
  let k = 1;
  for (let volta = 0; volta < 3; volta++) {
    const linhas = itens.map(it => it.desc ? quebrar(ctx, it.desc, FONTE.lora, 400, 7.8 * k, xPreco - xNome) : []);
    const extras = linhas.map(l => Math.max(0, l.length - 1) * 9.7 * k);
    const { passo } = distribuir(itens.length, yIni, yFim, extras, passoBase, min, max);
    const novoK = Math.min(1, Math.max(0.75, passo / (passoBase * 0.85)));
    if (Math.abs(novoK - k) < 0.01) return novoK;
    k = novoK;
  }
  return k;
}

// Coluna de sabores com nome, descrição, linha pontilhada e preço.
function colunaSabores(ctx, itens, cfg, k = 1) {
  const { xNome, xPreco, yIni, yFim, passoBase, min, max } = cfg;
  const linhas = itens.map(it => it.desc ? quebrar(ctx, it.desc, FONTE.lora, 400, 7.8 * k, xPreco - xNome) : []);
  const extras = linhas.map(l => Math.max(0, l.length - 1) * 9.7 * k);
  const { ys } = distribuir(itens.length, yIni, yFim, extras, passoBase, min, max);
  itens.forEach((it, i) => {
    const y = ys[i];
    const preco = String(it.preco || '');
    const wPreco = preco ? largura(ctx, preco, FONTE.ultra, 400, 11.2 * k) : 0;
    const xPrecoIni = xPreco - wPreco;

    let disponivel = (preco ? xPrecoIni - 5 : xPreco) - xNome;
    const temSelo = !!it.novo;
    const wSelo = temSelo ? largura(ctx, espacado('NOVO'), FONTE.oswald, 600, 6.4) + 6.6 + 4 : 0;
    const corpo = corpoQueCabe(ctx, it.nome || '', FONTE.playfair, 800, 12 * k, Math.max(20, disponivel - wSelo - 6));
    const wNome = largura(ctx, it.nome || '', FONTE.playfair, 800, corpo);

    escrever(ctx, it.nome || '', FONTE.playfair, 800, corpo, COR.escuro, xNome, y);
    let fim = xNome + wNome;
    if (temSelo) fim += 4 + selo(ctx, fim + 4, y);
    if (preco) {
      guia(ctx, fim + 4.5, xPrecoIni - 4.5, y - 3.7 * k);
      escrever(ctx, preco, FONTE.ultra, 400, 11.2 * k, COR.preco, xPreco, y, 'right');
    }
    linhas[i].forEach((linha, j) => {
      escrever(ctx, linha, FONTE.lora, 400, 7.8 * k, COR.desc, xNome, y + (10.5 + j * 9.7) * k);
    });
  });
}

// Lista simples: nome — pontilhado — preço.
function listaSimples(ctx, itens, cfg) {
  const { xNome, xPreco, yIni, yFim, passoBase, min, max, corpoNome, corpoPreco, alturaGuia } = cfg;
  const { ys, passo } = distribuir(itens.length, yIni, yFim, itens.map(() => 0), passoBase, min, max);
  // só encolhe quando as linhas ficam perto demais umas das outras
  const k = Math.min(1, Math.max(0.7, passo / (corpoNome * 1.28)));
  itens.forEach((it, i) => {
    const y = ys[i];
    const preco = String(it.preco || '');
    const wPreco = preco ? largura(ctx, preco, FONTE.ultra, 400, corpoPreco * k) : 0;
    const xPrecoIni = xPreco - wPreco;
    const corpo = corpoQueCabe(ctx, it.nome || '', FONTE.playfair, 800, corpoNome * k, Math.max(20, xPrecoIni - xNome - 12));
    const wNome = largura(ctx, it.nome || '', FONTE.playfair, 800, corpo);
    escrever(ctx, it.nome || '', FONTE.playfair, 800, corpo, COR.escuro, xNome, y);
    if (preco) {
      guia(ctx, xNome + wNome + 4.5, xPrecoIni - 4.5, y - alturaGuia * k);
      escrever(ctx, preco, FONTE.ultra, 400, corpoPreco * k, COR.preco, xPreco, y, 'right');
    }
  });
}

function precoComCentavos(ctx, valor, centro, corpoInteiro, corpoCentavos, yInteiro, yCentavos, cor) {
  const txt = String(valor).trim();
  const i = txt.lastIndexOf(',');
  const inteiro = i >= 0 ? txt.slice(0, i + 1) : txt;
  const centavos = i >= 0 ? txt.slice(i + 1) : '';
  const w1 = largura(ctx, inteiro, FONTE.ultra, 400, corpoInteiro);
  const w2 = centavos ? largura(ctx, centavos, FONTE.ultra, 400, corpoCentavos) : 0;
  const x0 = centro - (w1 + w2) / 2;
  escrever(ctx, inteiro, FONTE.ultra, 400, corpoInteiro, cor, x0, yInteiro);
  if (centavos) escrever(ctx, centavos, FONTE.ultra, 400, corpoCentavos, cor, x0 + w1, yCentavos);
}

/* ---------- páginas ---------- */

function pagina1(ctx, d, a) {
  cabecalho(ctx, d, a);
  desenharFaixa(ctx, d.salgados.titulo, d.salgados.tamanho, a.faixa1, 297, 294.7);

  const esq = { xNome: 43.7, xPreco: 291.1, yIni: 329.2, yFim: 664.5, passoBase: 30.48, min: 19, max: 34 };
  const dir = { xNome: 320.1, xPreco: 567.5, yIni: 329.2, yFim: 664.5, passoBase: 30.48, min: 19, max: 34 };
  // as duas colunas encolhem juntas, para o texto ficar do mesmo tamanho nas duas
  const k = Math.min(escalaColuna(ctx, d.salgados.esquerda, esq), escalaColuna(ctx, d.salgados.direita, dir));
  colunaSabores(ctx, d.salgados.esquerda, esq, k);
  colunaSabores(ctx, d.salgados.direita, dir, k);

  escrever(ctx, d.borda.titulo1, FONTE.ultra, 400, 15.7, COR.escuro, 40.7, 727.5);
  escrever(ctx, d.borda.titulo2, FONTE.ultra, 400, 15.7, COR.laranja, 40.7, 744.7);
  listaSimples(ctx, d.borda.itens, {
    xNome: 40.7, xPreco: 204.8, yIni: 770.2, yFim: 889.5, passoBase: 23.86,
    min: 14, max: 26, corpoNome: 10.3, corpoPreco: 10.1, alturaGuia: 3.4
  });

  escrever(ctx, d.porcao.titulo, FONTE.ultra, 400, 14.2, COR.escuro, 378.2, 840);
  escrever(ctx, d.porcao.script, FONTE.kaushan, 400, 18.7, COR.laranja, 378.2, 859.5);
  escrever(ctx, d.porcao.sub, FONTE.lora, 400, 8.2, COR.desc, 378.2, 872.2);
  precoComCentavos(ctx, d.porcao.preco, a.precoPorcao, 17.2, 9, 857.2, 851.2, COR.branco);
  d.porcao.linhas.slice(0, 3).forEach((l, i) => {
    const y = 886.5 + i * 12.7;
    const rot = espacado(l.rotulo);
    escrever(ctx, rot, FONTE.oswald, 600, 7.5, COR.preco, 378.2, y);
    const x = 378.2 + largura(ctx, rot, FONTE.oswald, 600, 7.5) + 4.5;
    const corpo = corpoQueCabe(ctx, l.valor, FONTE.lora, 600, 8.4, 583 - x);
    escrever(ctx, l.valor, FONTE.lora, 600, corpo, COR.valor, x, y);
  });

  rodape(ctx, d, a);
}

function pagina2(ctx, d, a) {
  cabecalho(ctx, d, a);
  desenharFaixa(ctx, d.doces.titulo, d.doces.tamanho, a.faixa2, 411, 408.7);

  listaSimples(ctx, d.doces.itens, {
    xNome: 60.2, xPreco: 550.9, yIni: 461.2, yFim: 618.7, passoBase: 52.5,
    min: 24, max: 56, corpoNome: 20.2, corpoPreco: 18.7, alturaGuia: 6.5
  });

  const wTit = largura(ctx, d.cannoli.titulo, FONTE.ultra, 400, 34.5);
  escrever(ctx, d.cannoli.titulo, FONTE.ultra, 400, 34.5, COR.escuro, 334.7, 708.7);
  escrever(ctx, d.cannoli.tamanho, FONTE.oswald, 600, 15, COR.preco, 334.7 + wTit + 8, 704.2);
  escrever(ctx, d.cannoli.preco, FONTE.ultra, 400, 24, COR.branco, a.precoCannoli, 750.7, 'center');
  escrever(ctx, d.cannoli.cada, FONTE.kaushan, 400, 21, COR.laranja, 449.9, 750.7);
  escrever(ctx, espacado(d.cannoli.rotulo), FONTE.oswald, 600, 10.5, COR.preco, 334.7, 792.7);

  const sabores = d.cannoli.sabores.filter(s => String(s).trim());
  const { ys, passo } = distribuir(sabores.length, 821.2, 873, sabores.map(() => 0), 25.9, 17, 28);
  const ks = Math.min(1, Math.max(0.7, passo / (17.2 * 1.28)));
  sabores.forEach((s, i) => {
    const y = ys[i];
    ctx.fillStyle = COR.laranja;
    ctx.beginPath();
    ctx.arc(341, y - 6.8 * ks, 3.3 * ks, 0, Math.PI * 2);
    ctx.fill();
    const corpo = corpoQueCabe(ctx, s, FONTE.playfair, 800, 17.2 * ks, 583 - 351.2);
    escrever(ctx, s, FONTE.playfair, 800, corpo, COR.escuro, 351.2, y);
  });

  rodape(ctx, d, a);
}

/**
 * Desenha uma página inteira (arte + textos) no contexto informado.
 * @param {CanvasRenderingContext2D} ctx contexto já escalado para pontos
 * @param {number} pagina 1 ou 2
 * @param {object} dados conteúdo do cardápio
 * @param {HTMLImageElement} arte placa de fundo da página
 */
export function desenhar(ctx, pagina, dados, arte) {
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  if (arte) ctx.drawImage(arte, 0, 0, PAGINA.largura, PAGINA.altura);
  const a = calibrar(ctx);
  if (pagina === 1) pagina1(ctx, dados, a);
  else pagina2(ctx, dados, a);
  ctx.restore();
}
