import { PADRAO, PAGINA } from './dados.js';
import { carregarFontes, desenhar } from './desenho.js';
import { baixarImagem, baixarPDF, baixarPDFGrafica, baixarDados, prepararDownloads } from './exportar.js';
import { avisar, confirmar } from './ui.js';

const CHAVE = 'cardapio-rufatto-v1';
const clone = o => JSON.parse(JSON.stringify(o));

let estado = carregarEstado();
let artes = {};
let paginaAtiva = 1;
let mostrarCorte = false;

function carregarEstado() {
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo) return completar(JSON.parse(salvo));
  } catch (e) { /* conteúdo inválido: volta ao padrão */ }
  return clone(PADRAO);
}

// Garante que dados salvos de versões antigas tenham todos os campos.
function completar(d) {
  const base = clone(PADRAO);
  const mescla = (alvo, fonte) => {
    for (const k of Object.keys(alvo)) {
      if (fonte == null || !(k in fonte)) continue;
      if (Array.isArray(alvo[k])) alvo[k] = fonte[k];
      else if (alvo[k] && typeof alvo[k] === 'object') mescla(alvo[k], fonte[k]);
      else alvo[k] = fonte[k];
    }
    return alvo;
  };
  return mescla(base, d);
}

let timerSalvar;
function salvar() {
  clearTimeout(timerSalvar);
  timerSalvar = setTimeout(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) { /* sem espaço */ }
    const aviso = document.getElementById('status');
    aviso.textContent = 'Alterações salvas neste navegador';
    aviso.classList.add('visivel');
    clearTimeout(aviso._t);
    aviso._t = setTimeout(() => aviso.classList.remove('visivel'), 1800);
  }, 400);
}

/* ---------------- pré-visualização ---------------- */

let timerDesenho;
function agendarDesenho() {
  clearTimeout(timerDesenho);
  timerDesenho = setTimeout(desenharPreview, 90);
}

function desenharPreview() {
  const canvas = document.getElementById('preview');
  const caixa = canvas.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const larguraCss = caixa.clientWidth;
  if (!larguraCss) return; // prévia escondida (modo edição no celular)
  const escala = (larguraCss * dpr) / PAGINA.largura;
  canvas.width = Math.round(PAGINA.largura * escala);
  canvas.height = Math.round(PAGINA.altura * escala);
  canvas.style.width = larguraCss + 'px';
  canvas.style.height = Math.round(larguraCss * PAGINA.altura / PAGINA.largura) + 'px';

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(escala, escala);
  desenhar(ctx, paginaAtiva, estado, artes[paginaAtiva]);
  if (mostrarCorte) {
    const s = PAGINA.sangria;
    ctx.strokeStyle = 'rgba(0,120,255,.85)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 0.8;
    ctx.strokeRect(s, s, PAGINA.largura - 2 * s, PAGINA.altura - 2 * s);
  }
  ctx.restore();
}

/* ---------------- montagem do formulário ---------------- */

function el(tag, classe, texto) {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (texto != null) n.textContent = texto;
  return n;
}

function campo(rotulo, valor, aoMudar, { larga = false, area = false, dica } = {}) {
  const wrap = el('label', 'campo' + (larga ? ' larga' : ''));
  wrap.appendChild(el('span', 'rotulo', rotulo));
  const entrada = document.createElement(area ? 'textarea' : 'input');
  if (area) entrada.rows = 2;
  entrada.value = valor ?? '';
  if (dica) entrada.placeholder = dica;
  entrada.addEventListener('input', () => { aoMudar(entrada.value); salvar(); agendarDesenho(); });
  wrap.appendChild(entrada);
  return wrap;
}

function botao(texto, titulo, aoClicar, classe = 'mini') {
  const b = el('button', classe, texto);
  b.type = 'button';
  b.title = titulo;
  b.setAttribute('aria-label', titulo);
  b.addEventListener('click', aoClicar);
  return b;
}

function secao(titulo, legenda) {
  const d = el('details', 'secao');
  const s = el('summary');
  s.appendChild(el('span', 'secao-titulo', titulo));
  if (legenda) s.appendChild(el('span', 'secao-legenda', legenda));
  d.appendChild(s);
  const corpo = el('div', 'secao-corpo');
  d.appendChild(corpo);
  return { bloco: d, corpo };
}

/**
 * Lista editável de itens.
 * @param {object} cfg campos: lista, aoAlterar, comDescricao, comSelo, novo, mover, rotuloItem
 */
function listaEditavel(cfg) {
  const caixa = el('div', 'lista');

  function redesenhar() {
    caixa.textContent = '';
    cfg.lista().forEach((item, i) => caixa.appendChild(linha(item, i)));
    const add = botao('+ Adicionar ' + cfg.rotuloItem, 'Adicionar item', () => {
      cfg.lista().push(cfg.novo());
      redesenhar(); salvar(); agendarDesenho();
    }, 'adicionar');
    caixa.appendChild(add);
  }

  function linha(item, i) {
    const l = cfg.lista();
    const bloco = el('div', 'item');

    const topo = el('div', 'item-topo');
    topo.appendChild(el('span', 'item-num', String(i + 1)));
    const acoes = el('div', 'item-acoes');
    acoes.appendChild(botao('↑', 'Subir', () => { if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; redesenhar(); salvar(); agendarDesenho(); } }));
    acoes.appendChild(botao('↓', 'Descer', () => { if (i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; redesenhar(); salvar(); agendarDesenho(); } }));
    if (cfg.mover) acoes.appendChild(botao(cfg.mover.icone, cfg.mover.titulo, () => { cfg.mover.acao(i); salvar(); agendarDesenho(); }));
    acoes.appendChild(botao('✕', 'Remover', async () => {
      if (!await confirmar(`Remover "${item.nome || 'este item'}" da lista?`, 'Remover')) return;
      l.splice(i, 1); redesenhar(); salvar(); agendarDesenho();
    }, 'mini remover'));
    topo.appendChild(acoes);
    bloco.appendChild(topo);

    const grade = el('div', 'grade');
    grade.appendChild(campo('Sabor', item.nome, v => item.nome = v, { larga: true }));
    grade.appendChild(campo('Preço', item.preco, v => item.preco = v, { dica: '00,00' }));
    bloco.appendChild(grade);

    if (cfg.comDescricao) {
      bloco.appendChild(campo('Descrição', item.desc, v => item.desc = v, { larga: true, area: true }));
    }
    if (cfg.comSelo) {
      const marca = el('label', 'selo');
      const cx = document.createElement('input');
      cx.type = 'checkbox';
      cx.checked = !!item.novo;
      cx.addEventListener('change', () => { item.novo = cx.checked; salvar(); agendarDesenho(); });
      marca.appendChild(cx);
      marca.appendChild(el('span', null, 'Mostrar selo NOVO'));
      bloco.appendChild(marca);
    }
    return bloco;
  }

  redesenhar();
  caixa.redesenhar = redesenhar;
  return caixa;
}

function listaDeTextos(obter, rotuloItem) {
  const caixa = el('div', 'lista');
  function redesenhar() {
    caixa.textContent = '';
    const l = obter();
    l.forEach((txt, i) => {
      const bloco = el('div', 'item linha-unica');
      const c = campo(rotuloItem + ' ' + (i + 1), txt, v => l[i] = v, { larga: true });
      bloco.appendChild(c);
      const acoes = el('div', 'item-acoes');
      acoes.appendChild(botao('↑', 'Subir', () => { if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; redesenhar(); salvar(); agendarDesenho(); } }));
      acoes.appendChild(botao('↓', 'Descer', () => { if (i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; redesenhar(); salvar(); agendarDesenho(); } }));
      acoes.appendChild(botao('✕', 'Remover', () => { l.splice(i, 1); redesenhar(); salvar(); agendarDesenho(); }, 'mini remover'));
      bloco.appendChild(acoes);
      caixa.appendChild(bloco);
    });
    caixa.appendChild(botao('+ Adicionar ' + rotuloItem, 'Adicionar', () => { l.push(''); redesenhar(); salvar(); agendarDesenho(); }, 'adicionar'));
  }
  redesenhar();
  return caixa;
}

function montarEditor() {
  const raiz = document.getElementById('editor');
  raiz.textContent = '';

  // 1. Marca
  {
    const { bloco, corpo } = secao('Topo do cardápio', 'nome, frase e selo');
    corpo.appendChild(campo('Linha de cima', estado.marca.sobretitulo, v => estado.marca.sobretitulo = v, { larga: true }));
    corpo.appendChild(campo('Nome', estado.marca.nome, v => estado.marca.nome = v, { larga: true }));
    corpo.appendChild(campo('Frase — 1ª linha', estado.marca.frase1, v => estado.marca.frase1 = v, { larga: true }));
    corpo.appendChild(campo('Frase — 2ª linha', estado.marca.frase2, v => estado.marca.frase2 = v, { larga: true }));
    raiz.appendChild(bloco);
  }

  // 2. Salgados
  {
    const { bloco, corpo } = secao('Pastéis salgados', 'frente');
    bloco.open = true;
    const g = el('div', 'grade');
    g.appendChild(campo('Título da faixa', estado.salgados.titulo, v => estado.salgados.titulo = v, { larga: true }));
    g.appendChild(campo('Tamanho', estado.salgados.tamanho, v => estado.salgados.tamanho = v));
    corpo.appendChild(g);

    let esquerda, direita;
    const novo = () => ({ nome: 'Novo sabor', desc: '', preco: '0,00', novo: false });
    esquerda = listaEditavel({
      lista: () => estado.salgados.esquerda, comDescricao: true, comSelo: true, novo, rotuloItem: 'sabor',
      mover: { icone: '→', titulo: 'Mover para a coluna da direita', acao: i => {
        estado.salgados.direita.push(estado.salgados.esquerda.splice(i, 1)[0]);
        esquerda.redesenhar(); direita.redesenhar();
      } }
    });
    direita = listaEditavel({
      lista: () => estado.salgados.direita, comDescricao: true, comSelo: true, novo, rotuloItem: 'sabor',
      mover: { icone: '←', titulo: 'Mover para a coluna da esquerda', acao: i => {
        estado.salgados.esquerda.push(estado.salgados.direita.splice(i, 1)[0]);
        esquerda.redesenhar(); direita.redesenhar();
      } }
    });
    corpo.appendChild(el('h3', 'sub', 'Coluna da esquerda'));
    corpo.appendChild(esquerda);
    corpo.appendChild(el('h3', 'sub', 'Coluna da direita'));
    corpo.appendChild(direita);
    raiz.appendChild(bloco);
  }

  // 3. Borda recheada
  {
    const { bloco, corpo } = secao('Bordas recheadas', 'frente');
    corpo.appendChild(campo('Título — 1ª linha', estado.borda.titulo1, v => estado.borda.titulo1 = v, { larga: true }));
    corpo.appendChild(campo('Título — 2ª linha', estado.borda.titulo2, v => estado.borda.titulo2 = v, { larga: true }));
    corpo.appendChild(listaEditavel({
      lista: () => estado.borda.itens, novo: () => ({ nome: 'Nova borda', preco: '0,00' }), rotuloItem: 'borda'
    }));
    raiz.appendChild(bloco);
  }

  // 4. Porção mini
  {
    const { bloco, corpo } = secao('Porção Mini', 'frente');
    const g = el('div', 'grade');
    g.appendChild(campo('Título', estado.porcao.titulo, v => estado.porcao.titulo = v, { larga: true }));
    g.appendChild(campo('Preço', estado.porcao.preco, v => estado.porcao.preco = v));
    corpo.appendChild(g);
    corpo.appendChild(campo('Palavra em manuscrito', estado.porcao.script, v => estado.porcao.script = v, { larga: true }));
    corpo.appendChild(campo('Linha de apoio', estado.porcao.sub, v => estado.porcao.sub = v, { larga: true }));
    estado.porcao.linhas.forEach((l, i) => {
      const g2 = el('div', 'grade');
      g2.appendChild(campo('Rótulo ' + (i + 1), l.rotulo, v => l.rotulo = v));
      g2.appendChild(campo('Sabores ' + (i + 1), l.valor, v => l.valor = v, { larga: true }));
      corpo.appendChild(g2);
    });
    raiz.appendChild(bloco);
  }

  // 5. Doces
  {
    const { bloco, corpo } = secao('Pastéis doces', 'verso');
    const g = el('div', 'grade');
    g.appendChild(campo('Título da faixa', estado.doces.titulo, v => estado.doces.titulo = v, { larga: true }));
    g.appendChild(campo('Tamanho', estado.doces.tamanho, v => estado.doces.tamanho = v));
    corpo.appendChild(g);
    corpo.appendChild(listaEditavel({
      lista: () => estado.doces.itens, novo: () => ({ nome: 'Novo sabor', preco: '0,00' }), rotuloItem: 'sabor'
    }));
    raiz.appendChild(bloco);
  }

  // 6. Cannoli
  {
    const { bloco, corpo } = secao('Cannoli', 'verso');
    const g = el('div', 'grade');
    g.appendChild(campo('Título', estado.cannoli.titulo, v => estado.cannoli.titulo = v, { larga: true }));
    g.appendChild(campo('Tamanho', estado.cannoli.tamanho, v => estado.cannoli.tamanho = v));
    corpo.appendChild(g);
    const g2 = el('div', 'grade');
    g2.appendChild(campo('Preço', estado.cannoli.preco, v => estado.cannoli.preco = v));
    g2.appendChild(campo('Palavra ao lado do preço', estado.cannoli.cada, v => estado.cannoli.cada = v));
    corpo.appendChild(g2);
    corpo.appendChild(campo('Rótulo da lista', estado.cannoli.rotulo, v => estado.cannoli.rotulo = v, { larga: true }));
    corpo.appendChild(listaDeTextos(() => estado.cannoli.sabores, 'Sabor'));
    raiz.appendChild(bloco);
  }

  // 7. Contato
  {
    const { bloco, corpo } = secao('WhatsApp e rodapé', 'nas duas páginas');
    corpo.appendChild(campo('Chamada', estado.contato.chamada, v => estado.contato.chamada = v, { larga: true }));
    corpo.appendChild(campo('Número', estado.contato.numero, v => estado.contato.numero = v, { larga: true }));
    corpo.appendChild(campo('Frase do rodapé', estado.contato.rodape, v => estado.contato.rodape = v, { larga: true }));
    raiz.appendChild(bloco);
  }

  // 8. Avançado
  {
    const { bloco, corpo } = secao('Cópia de segurança', 'salvar e restaurar');
    const linha = el('div', 'botoes-linha');
    linha.appendChild(botao('Baixar cópia dos textos', 'Salva um arquivo com todos os textos e preços', () => baixarDados(estado), 'secundario'));
    const carregar = el('label', 'secundario como-botao');
    carregar.textContent = 'Carregar cópia';
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json,.json';
    inp.addEventListener('change', async () => {
      const f = inp.files[0];
      if (!f) return;
      try {
        estado = completar(JSON.parse(await f.text()));
        montarEditor(); salvar(); agendarDesenho();
      } catch (e) { avisar('Não consegui ler esse arquivo.', 'erro'); }
      inp.value = '';
    });
    carregar.appendChild(inp);
    linha.appendChild(carregar);
    linha.appendChild(botao('Voltar ao cardápio original', 'Descarta todas as alterações', async () => {
      if (!await confirmar('Isso apaga todas as suas alterações e volta aos textos e preços originais.', 'Voltar ao original')) return;
      estado = clone(PADRAO);
      montarEditor(); salvar(); agendarDesenho();
    }, 'secundario perigo'));
    corpo.appendChild(linha);
    raiz.appendChild(bloco);
  }
}

/* ---------------- barra de ações ---------------- */

function ligarAcoes() {
  document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.aba').forEach(x => x.classList.toggle('ativa', x === b));
    paginaAtiva = Number(b.dataset.pagina);
    desenharPreview();
  }));

  document.getElementById('corte').addEventListener('change', e => {
    mostrarCorte = e.target.checked;
    desenharPreview();
  });

  const ocupado = async (botao, fn) => {
    botao.disabled = true;
    const antes = botao.textContent;
    botao.textContent = 'Preparando…';
    try { await fn(); } finally { botao.textContent = antes; botao.disabled = false; }
  };

  document.getElementById('btn-png').addEventListener('click', e =>
    ocupado(e.currentTarget, () => baixarImagem(paginaAtiva, estado, artes)));
  document.getElementById('btn-pdf').addEventListener('click', e =>
    ocupado(e.currentTarget, () => baixarPDF(estado, artes)));

  // Sair: apaga a sessão no servidor da Vercel e volta para a tela do PIN.
  document.getElementById('btn-sair').addEventListener('click', async e => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const r = await fetch('/api/sair', { method: 'POST', credentials: 'same-origin' });
      if (r.ok) { location.replace('/login.html'); return; }
      avisar(r.status === 404
        ? 'O Sair só funciona no site publicado na Vercel (aqui não há login).'
        : 'Não consegui sair agora. Tente de novo.', 'erro');
    } catch (err) {
      avisar('Sem conexão. Tente de novo.', 'erro');
    }
    b.disabled = false;
  });

  // Menu com os PDFs para a gráfica
  const menu = document.getElementById('menu-grafica');
  const fecharMenu = () => { menu.hidden = true; };
  document.getElementById('btn-pdf-grafica').addEventListener('click', () => {
    menu.hidden = false;
    menu.querySelector('.opcao-grafica').focus();
  });
  menu.querySelector('.menu-grafica-fechar').addEventListener('click', fecharMenu);
  menu.addEventListener('click', e => { if (e.target === menu) fecharMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) fecharMenu(); });
  menu.querySelectorAll('.opcao-grafica').forEach(b => b.addEventListener('click', async () => {
    const opcoes = menu.querySelectorAll('.opcao-grafica');
    opcoes.forEach(x => { x.disabled = true; });
    const span = b.querySelector('span'), antes = span.textContent;
    span.textContent = 'Preparando o arquivo… pode levar alguns segundos.';
    try {
      await baixarPDFGrafica(b.dataset.tipo, estado, artes);
    } catch (err) {
      avisar('Não consegui gerar o PDF: ' + (err && err.message || err), 'erro');
    } finally {
      span.textContent = antes;
      opcoes.forEach(x => { x.disabled = false; });
    }
  }));

  // Celular: alterna entre a tela de edição e a do cardápio.
  document.querySelectorAll('.alternar-btn').forEach(b => b.addEventListener('click', () => {
    const ver = b.dataset.modo === 'ver';
    document.body.classList.toggle('modo-ver', ver);
    document.querySelectorAll('.alternar-btn').forEach(x => x.classList.toggle('ativo', x === b));
    window.scrollTo(0, 0);
    if (ver) desenharPreview();
  }));

  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(desenharPreview, 150); });
}

/* ---------------- início ---------------- */

function carregarImagem(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não consegui carregar ' + src));
    img.src = src;
  });
}

(async function iniciar() {
  montarEditor();
  ligarAcoes();
  prepararDownloads();
  try {
    const [a1, a2] = await Promise.all([carregarImagem('img/pagina-1.jpg'), carregarImagem('img/pagina-2.jpg')]);
    artes = { 1: a1, 2: a2 };
  } catch (e) {
    document.getElementById('aviso-carregando').textContent = 'Não consegui carregar a arte do cardápio.';
    return;
  }
  await carregarFontes();
  document.body.classList.add('pronto');
  desenharPreview();
})();
