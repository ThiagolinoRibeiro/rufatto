// Conteúdo editável do cardápio (valores iguais aos do cardápio original).
export const PADRAO = {
  marca: {
    sobretitulo: 'PASTELARIA',
    nome: 'Rufatto',
    frase1: 'Muito mais que',
    frase2: 'um pastel!'
  },
  contato: {
    chamada: 'PEÇA PELO NOSSO WHATSAPP',
    numero: '(17) 98843-9559',
    rodape: 'PASTÉIS QUE REÚNEM SABORES E BONS MOMENTOS'
  },
  salgados: {
    titulo: 'PASTÉIS SALGADOS',
    tamanho: '18 CM',
    esquerda: [
      { nome: 'Carne', desc: 'Carne moída temperada', preco: '20,00', novo: false },
      { nome: 'Carne com queijo', desc: 'Carne moída temperada e mussarela', preco: '20,00', novo: false },
      { nome: 'Carne com catupiry', desc: 'Carne moída temperada e catupiry', preco: '24,00', novo: false },
      { nome: 'Frango com catupiry', desc: 'Frango desfiado temperado e catupiry', preco: '22,00', novo: false },
      { nome: 'Frango com mussarela', desc: 'Frango temperado e mussarela fatiada', preco: '20,00', novo: false },
      { nome: 'Frango com cream cheese', desc: 'Frango desfiado temperado e cream cheese', preco: '26,00', novo: true },
      { nome: 'Misto', desc: 'Carne moída temperada e frango desfiado', preco: '27,00', novo: false },
      { nome: 'Fraldinha com queijo', desc: 'Fraldinha desfiada com mussarela', preco: '26,00', novo: false },
      { nome: 'Fraldinha com catupiry', desc: 'Fraldinha desfiada e catupiry', preco: '31,00', novo: false },
      { nome: 'Fraldinha com cream cheese', desc: 'Fraldinha desfiada e cream cheese', preco: '31,00', novo: true },
      { nome: 'Calabresa com queijo', desc: 'Calabresa Perdigão em rodelas e mussarela fatiada', preco: '20,00', novo: false },
      { nome: 'Calabresa com catupiry', desc: 'Calabresa Perdigão em rodelas e catupiry', preco: '24,00', novo: false }
    ],
    direita: [
      { nome: 'Pizza', desc: 'Presunto e mussarela em fatias, tomate, orégano e catupiry', preco: '20,00', novo: false },
      { nome: 'Pizza com calabresa', desc: 'Presunto e mussarela em fatias, tomate, orégano, catupiry e calabresa Perdigão em rodelas', preco: '23,00', novo: false },
      { nome: 'Presunto e queijo', desc: 'Presunto e mussarela em fatias e catupiry', preco: '20,00', novo: false },
      { nome: 'Queijo', desc: 'Mussarela em fatias', preco: '19,00', novo: false },
      { nome: 'Queijo com catupiry', desc: 'Mussarela com catupiry', preco: '23,00', novo: false },
      { nome: 'Queijo com tomate', desc: 'Mussarela com rodelas de tomate e orégano', preco: '21,00', novo: false },
      { nome: 'Palmito', desc: 'Palmito em cubos cozidos com creme', preco: '20,00', novo: false },
      { nome: 'Palmito com queijo', desc: 'Palmito em cubos cozidos com creme e mussarela fatiada', preco: '23,00', novo: false },
      { nome: 'Hot Dog de carne', desc: 'Carne, salsicha, batata palha, catupiry e molhos', preco: '26,00', novo: true },
      { nome: 'Hot Dog de frango', desc: 'Frango, salsicha, batata palha, catupiry e molhos', preco: '25,00', novo: true },
      { nome: 'Hot Dog misto', desc: 'Frango, carne, salsicha, batata palha, catupiry e molhos', preco: '31,00', novo: true }
    ]
  },
  borda: {
    titulo1: 'Pastéis com',
    titulo2: 'Borda Recheada',
    itens: [
      { nome: 'Borda de catupiry', preco: '7,00' },
      { nome: 'Borda de cream cheese', preco: '10,00' },
      { nome: 'Borda de doce de leite', preco: '7,00' },
      { nome: 'Borda de creme de avelã', preco: '8,00' },
      { nome: 'Borda de Ninho', preco: '8,00' },
      { nome: 'Borda de Ninho com avelã', preco: '10,00' }
    ]
  },
  porcao: {
    titulo: 'Porção Mini',
    script: 'Rufatto',
    sub: '24 mini pastéis',
    preco: '49,90',
    linhas: [
      { rotulo: 'SALGADOS', valor: 'Queijo, Carne, Meio a meio' },
      { rotulo: 'DOCES', valor: 'Creme de avelã, Ninho, Doce de leite' }
    ]
  },
  doces: {
    titulo: 'PASTÉIS DOCES',
    tamanho: '18 CM',
    itens: [
      { nome: 'Creme de avelã', preco: '20,00' },
      { nome: 'Doce de leite', preco: '18,00' },
      { nome: 'Ninho', preco: '20,00' },
      { nome: 'Ninho com creme de avelã', preco: '24,90' }
    ]
  },
  cannoli: {
    titulo: 'Cannoli',
    tamanho: '12 CM',
    preco: '13,00',
    cada: 'cada',
    rotulo: 'SABORES',
    sabores: ['Doce de leite', 'Creme de avelã', 'Ninho']
  }
};

// Paleta amostrada do cardápio original.
export const COR = {
  escuro: '#492310',   // nomes e títulos escuros
  preco: '#be450a',    // preços
  laranja: '#de550c',  // faixas, selos e destaques
  branco: '#faf9f8',   // texto sobre laranja
  desc: '#6c5040',     // descrições
  creme: '#faebd7',    // texto sobre o topo escuro
  valor: '#392317',    // valores da porção mini
  guia: '#bb9474'      // linha pontilhada
};

export const FONTE = {
  ultra: 'Ultra',
  playfair: '"Playfair Display"',
  lora: 'Lora',
  oswald: 'Oswald',
  kaushan: '"Kaushan Script"'
};

// Página com sangria, em pontos (216 × 352 mm).
export const PAGINA = { largura: 612, altura: 997.9, sangria: 8.36 };
