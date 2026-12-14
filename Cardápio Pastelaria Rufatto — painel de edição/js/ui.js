// Diálogos e avisos próprios: a página roda num quadro onde alert/confirm são ignorados.

export function avisar(mensagem, tipo = 'ok') {
  const faixa = document.getElementById('aviso');
  faixa.textContent = mensagem;
  faixa.className = 'aviso ' + tipo + ' visivel';
  clearTimeout(faixa._t);
  faixa._t = setTimeout(() => faixa.classList.remove('visivel'), 4200);
}

export function confirmar(mensagem, textoBotao = 'Continuar') {
  return new Promise(resolve => {
    const fundo = document.getElementById('dialogo');
    fundo.querySelector('.dialogo-texto').textContent = mensagem;
    const sim = fundo.querySelector('.dialogo-sim');
    const nao = fundo.querySelector('.dialogo-nao');
    sim.textContent = textoBotao;
    fundo.hidden = false;
    sim.focus();

    const fechar = r => {
      fundo.hidden = true;
      sim.removeEventListener('click', ok);
      nao.removeEventListener('click', cancela);
      document.removeEventListener('keydown', tecla);
      resolve(r);
    };
    const ok = () => fechar(true);
    const cancela = () => fechar(false);
    const tecla = e => { if (e.key === 'Escape') fechar(false); };

    sim.addEventListener('click', ok);
    nao.addEventListener('click', cancela);
    document.addEventListener('keydown', tecla);
  });
}
