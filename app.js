// Viagens fluviais — cadastro de viagens e encomendas com painel. Versão simplificada, sem login.
const { fmt, esc } = Painel;

const DESTINOS = [
  { nome: 'Manacapuru', preco: 35 }, { nome: 'Itacoatiara', preco: 60 }, { nome: 'Maués', preco: 120 },
  { nome: 'Parintins', preco: 180 }, { nome: 'Coari', preco: 160 }, { nome: 'Tefé', preco: 240 },
];
const BARCOS = [
  { nome: 'Lancha Boto Rosa', lugares: 60 }, { nome: 'Expresso Tucunaré', lugares: 110 }, { nome: 'Barco Jaraqui', lugares: 180 },
];
const STATUS_ENC = [
  { id: 'recebida', nome: 'Recebida', cor: 'var(--s4)' },
  { id: 'embarcada', nome: 'Embarcada', cor: 'var(--s1)' },
  { id: 'entregue', nome: 'Entregue', cor: 'var(--s3)' },
];
const barco = (n) => BARCOS.find((b) => b.nome === n);

// ---------- Dados de exemplo ----------
function exemplo() {
  const r = Painel.aleatorio(4242);
  const viagens = [];
  let n = 1;
  // Grade fixa: uma saída de manhã todo dia (destinos em rodízio) e outra à tarde em dias alternados
  for (let d = -56; d <= 10; d++) {
    const saidas = d % 2 === 0 ? 2 : 1;
    for (let k = 0; k < saidas; k++) {
      const idx = (((d + 56) * 2 + k) % DESTINOS.length);
      const dest = DESTINOS[idx];
      const b = BARCOS[idx < 2 ? 0 : idx < 4 ? 1 : 2];
      const futura = d > 0;
      const ocup = futura ? 0.15 + r() * 0.6 * (1 - d / 14) : 0.6 + r() * 0.38;
      viagens.push({
        id: 'V' + String(n++).padStart(4, '0'), destino: dest.nome, barco: b.nome,
        data: Painel.hojeISO(d), hora: k ? '14:00' : '06:30', preco: dest.preco,
        vendidos: Math.round(b.lugares * ocup), cancelada: !futura && r() < 0.03,
      });
    }
  }
  const nomes = ['Maria Batista', 'Farmácia Central', 'José Pereira', 'Mercadinho Sol', 'Ana Ribeiro', 'Loja do Pescador', 'Escola Municipal', 'Raimundo Costa', 'Ótica Visão', 'Cooperativa Agrícola'];
  const itens = ['Caixa de medicamentos', 'Peças de motor de popa', 'Material escolar', 'Rancho (mercadorias)', 'Eletrodoméstico', 'Fardos de água', 'Material de construção', 'Ferramentas'];
  const encomendas = [];
  viagens.filter((v) => !v.cancelada).forEach((v) => {
    const qtd = 2 + Math.floor(r() * 6);
    for (let i = 0; i < qtd; i++) {
      const peso = Math.round((2 + r() * r() * 260) * 10) / 10;
      const status = v.data > Painel.hojeISO() ? 'recebida' : v.data >= Painel.hojeISO(-2) ? 'embarcada' : v.data >= Painel.hojeISO(-6) && r() < 0.15 ? 'embarcada' : 'entregue';
      encomendas.push({
        id: 'EN' + String(1000 + encomendas.length), viagem: v.id,
        remetente: nomes[Math.floor(r() * nomes.length)], destinatario: nomes[Math.floor(r() * nomes.length)],
        descricao: itens[Math.floor(r() * itens.length)], peso, frete: Math.round((20 + peso * 4) * 100) / 100, status,
      });
    }
  });
  return { viagens, encomendas };
}

const banco = Painel.armazem('viagens-v1', exemplo);
let dados = banco.ler();
const salvar = () => banco.salvar(dados);
const viagemPorId = (id) => dados.viagens.find((v) => v.id === id);
const hoje = () => Painel.hojeISO();
const ocupacao = (v) => v.vendidos / barco(v.barco).lugares;

function situacaoViagem(v) {
  if (v.cancelada) return { cls: 'critico', txt: 'Cancelada' };
  if (v.data > hoje()) return { cls: 'info', txt: 'Programada' };
  if (v.data === hoje()) return { cls: 'alerta', txt: 'Sai hoje' };
  return { cls: 'ok', txt: 'Realizada' };
}
const receitaViagem = (v) => (v.cancelada ? 0 : v.vendidos * v.preco);
const fretesDa = (id) => dados.encomendas.filter((e) => e.viagem === id);

// ---------- Painel ----------
function desenharPainel() {
  const ativas = dados.viagens.filter((v) => !v.cancelada);
  const proximas = ativas.filter((v) => v.data >= hoje() && v.data <= Painel.hojeISO(7)).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const ocupMedia = proximas.length ? proximas.reduce((s, v) => s + ocupacao(v), 0) / proximas.length * 100 : 0;
  const transito = dados.encomendas.filter((e) => e.status !== 'entregue');
  const receitaEntre = (de, ate) => ativas.filter((v) => v.data >= de && v.data <= ate)
    .reduce((s, v) => s + receitaViagem(v) + fretesDa(v.id).reduce((a, e) => a + e.frete, 0), 0);
  const rec30 = receitaEntre(Painel.hojeISO(-29), hoje());
  const recAnt = receitaEntre(Painel.hojeISO(-59), Painel.hojeISO(-30));

  Painel.kpi(document.querySelector('#k-saidas'), {
    rotulo: 'Saídas nos próximos 7 dias', valor: fmt.num(proximas.length),
    nota: proximas[0] ? `próxima: ${proximas[0].destino}, ${Painel.dataBR(proximas[0].data)} ${proximas[0].hora}` : '',
  });
  Painel.kpi(document.querySelector('#k-ocupacao'), {
    rotulo: 'Ocupação média das próximas', valor: fmt.pct(ocupMedia), nota: 'passagens vendidas ÷ lugares',
  });
  Painel.kpi(document.querySelector('#k-encomendas'), {
    rotulo: 'Encomendas a entregar', valor: fmt.num(transito.length),
    nota: `${transito.filter((e) => e.status === 'embarcada').length} em trânsito agora`,
  });

  // Receita semanal (8 semanas fechadas até hoje)
  const semanas = Array.from({ length: 8 }, (_, i) => ({ ini: Painel.hojeISO(-55 + i * 7), fim: Painel.hojeISO(-49 + i * 7) }));
  const passagens = semanas.map((s) => ativas.filter((v) => v.data >= s.ini && v.data <= s.fim).reduce((a, v) => a + receitaViagem(v), 0));
  const fretes = semanas.map((s) => dados.encomendas.filter((e) => { const v = viagemPorId(e.viagem); return v && !v.cancelada && v.data >= s.ini && v.data <= s.fim; }).reduce((a, e) => a + e.frete, 0));
  Painel.kpi(document.querySelector('#k-receita'), {
    rotulo: 'Receita em 30 dias', valor: fmt.moedaInt(rec30), delta: recAnt ? ((rec30 - recAnt) / recAnt) * 100 : null,
    comparacao: 'vs. 30 dias antes', serie: passagens.map((p, i) => p + fretes[i]),
  });
  Painel.colunas(document.querySelector('#g-receita'), {
    titulo: 'Receita por semana', altura: 280, empilhado: true, formato: fmt.moedaCurta,
    rotulos: semanas.map((s) => Painel.diaCurto(s.ini)),
    series: [{ nome: 'Passagens', valores: passagens.map(Math.round), cor: 'var(--marca)' }, { nome: 'Fretes', valores: fretes.map(Math.round), cor: 'var(--s2)' }],
  });

  Painel.barrasH(document.querySelector('#g-ocupacao'), {
    itens: proximas.slice(0, 6).map((v) => ({
      rotulo: `${Painel.diaCurto(v.data)} ${v.hora} · ${v.destino}`, valor: Math.round(ocupacao(v) * 100),
      cor: ocupacao(v) >= 0.9 ? 'var(--s2)' : 'var(--marca)',
    })),
    formato: (x) => x + '%', max: 100,
  });

  const desde = Painel.hojeISO(-29);
  Painel.barrasH(document.querySelector('#g-destinos'), {
    itens: DESTINOS.map((d) => ({
      rotulo: d.nome,
      valor: ativas.filter((v) => v.destino === d.nome && v.data >= desde && v.data <= hoje()).reduce((s, v) => s + v.vendidos, 0),
    })).sort((a, b) => b.valor - a.valor),
    cor: 'var(--marca)',
  });

  Painel.segmentos(document.querySelector('#g-encomendas'), {
    partes: STATUS_ENC.map((s) => ({ nome: s.nome, cor: s.cor, valor: dados.encomendas.filter((e) => e.status === s.id && (viagemPorId(e.viagem)?.data ?? '') >= desde).length })),
  });
  const pesoDias = Array.from({ length: 30 }, (_, i) => Painel.hojeISO(i - 29));
  Painel.linha(document.querySelector('#g-peso'), {
    titulo: 'Peso embarcado por dia', altura: 150, tabela: false,
    rotulos: pesoDias.map(Painel.diaCurto),
    series: [{ nome: 'Peso (kg)', valores: pesoDias.map((d) => Math.round(dados.encomendas.filter((e) => viagemPorId(e.viagem)?.data === d).reduce((s, e) => s + e.peso, 0))), cor: 'var(--marca)' }],
    formato: (x) => fmt.num(x) + ' kg',
  });
}

// ---------- Viagens ----------
function desenharViagens() {
  const per = document.querySelector('#f-periodo').value;
  const dest = document.querySelector('#f-destino').value;
  let lista = dados.viagens.filter((v) => (!dest || v.destino === dest) &&
    (per === 'proximas' ? v.data >= hoje() : per === 'passadas' ? v.data < hoje() : true));
  lista = lista.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora) * (per === 'passadas' ? -1 : 1)).slice(0, 80);
  document.querySelector('#resumo-viagens').textContent = `${lista.length} viagens · ${fmt.num(lista.reduce((s, v) => s + v.vendidos, 0))} passagens`;
  document.querySelector('#t-viagens').innerHTML = lista.map((v) => {
    const s = situacaoViagem(v);
    const pct = Math.round(ocupacao(v) * 100);
    return `<tr data-id="${v.id}"><td><b>${v.id}</b></td><td>${Painel.dataBR(v.data)} ${v.hora}</td><td>${esc(v.destino)}</td><td>${esc(v.barco)}</td>
      <td class="num">${v.vendidos}/${barco(v.barco).lugares} · ${pct}%</td><td class="num">${fmt.moeda(v.preco)}</td>
      <td class="num">${fretesDa(v.id).length}</td><td><span class="selo ${s.cls}">${s.txt}</span></td>
      <td class="num">${v.data >= hoje() && !v.cancelada ? `<button class="btn mini sec" data-vender>+ Passagem</button> <button class="btn mini perigo" data-cancelar>Cancelar</button>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="9" class="vazio">Nenhuma viagem.</td></tr>';
}

// ---------- Encomendas ----------
function desenharEncomendas() {
  const busca = document.querySelector('#busca-enc').value.trim().toLowerCase();
  const st = document.querySelector('#f-status-enc').value;
  const lista = dados.encomendas.filter((e) => (!st || e.status === st) &&
    (!busca || [e.id, e.remetente, e.destinatario].join(' ').toLowerCase().includes(busca)))
    .sort((a, b) => Number(b.id.slice(2)) - Number(a.id.slice(2))).slice(0, 100);
  document.querySelector('#resumo-encomendas').textContent = `${lista.length} encomendas · ${fmt.num(lista.reduce((s, e) => s + e.peso, 0), 1)} kg · ${fmt.moeda(lista.reduce((s, e) => s + e.frete, 0))} em fretes`;
  const cls = { recebida: 'alerta', embarcada: 'info', entregue: 'ok' };
  document.querySelector('#t-encomendas').innerHTML = lista.map((e) => {
    const v = viagemPorId(e.viagem);
    const prox = STATUS_ENC[STATUS_ENC.findIndex((s) => s.id === e.status) + 1];
    return `<tr data-id="${e.id}"><td><b>${e.id}</b></td><td>${esc(e.remetente)}</td><td>${esc(e.destinatario)}</td>
      <td>${v ? `${esc(v.destino)} · ${Painel.diaCurto(v.data)}` : '—'}</td><td>${esc(e.descricao)}</td>
      <td class="num">${fmt.num(e.peso, 1)} kg</td><td class="num">${fmt.moeda(e.frete)}</td>
      <td><span class="selo ${cls[e.status]}">${STATUS_ENC.find((s) => s.id === e.status).nome}</span></td>
      <td class="num">${prox ? `<button class="btn mini sec" data-avancar>Marcar ${prox.nome.toLowerCase()}</button>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="9" class="vazio">Nenhuma encomenda.</td></tr>';
}

// ---------- Cadastros ----------
const dV = document.querySelector('#d-viagem'), fV = document.querySelector('#form-viagem');
const dE = document.querySelector('#d-encomenda'), fE = document.querySelector('#form-encomenda');
fV.elements.destino.innerHTML = DESTINOS.map((d) => `<option>${d.nome}</option>`).join('');
fV.elements.barco.innerHTML = BARCOS.map((b) => `<option>${b.nome}</option>`).join('');
document.querySelector('#f-destino').insertAdjacentHTML('beforeend', DESTINOS.map((d) => `<option>${d.nome}</option>`).join(''));
document.querySelector('#f-status-enc').insertAdjacentHTML('beforeend', STATUS_ENC.map((s) => `<option value="${s.id}">${s.nome}</option>`).join(''));

const sugerirPreco = () => (fV.elements.preco.value = DESTINOS.find((d) => d.nome === fV.elements.destino.value).preco);
fV.elements.destino.addEventListener('change', sugerirPreco);

document.querySelectorAll('[data-nova-viagem]').forEach((b) => b.addEventListener('click', () => {
  fV.reset();
  fV.elements.data.min = hoje();
  fV.elements.data.value = Painel.hojeISO(1);
  sugerirPreco();
  document.querySelector('#viagem-aviso').textContent = '';
  dV.showModal();
}));

document.querySelectorAll('[data-nova-encomenda]').forEach((b) => b.addEventListener('click', () => {
  const abertas = dados.viagens.filter((v) => v.data >= hoje() && !v.cancelada).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  fE.reset();
  fE.elements.viagem.innerHTML = abertas.map((v) => `<option value="${v.id}">${v.id} — ${v.destino}, ${Painel.dataBR(v.data)} ${v.hora} (${v.barco})</option>`).join('');
  dE.showModal();
}));
fE.elements.peso.addEventListener('input', () => {
  const p = Number(fE.elements.peso.value);
  if (p > 0) fE.elements.frete.value = (20 + p * 4).toFixed(2);
});
document.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

fV.addEventListener('submit', (e) => {
  const f = fV.elements;
  const lugares = barco(f.barco.value).lugares;
  if (Number(f.vendidos.value) > lugares) {
    e.preventDefault();
    document.querySelector('#viagem-aviso').textContent = `A ${f.barco.value} tem ${lugares} lugares.`;
    return;
  }
  const maior = Math.max(...dados.viagens.map((v) => Number(v.id.slice(1))));
  const v = { id: 'V' + String(maior + 1).padStart(4, '0'), destino: f.destino.value, barco: f.barco.value, data: f.data.value, hora: f.hora.value, preco: Number(f.preco.value), vendidos: Number(f.vendidos.value) || 0, cancelada: false };
  dados.viagens.push(v);
  salvar();
  atualizar();
  Painel.aviso(`Viagem ${v.id} para ${v.destino} cadastrada.`);
});

fE.addEventListener('submit', () => {
  const f = fE.elements;
  const maior = Math.max(999, ...dados.encomendas.map((x) => Number(x.id.slice(2))));
  const en = { id: 'EN' + (maior + 1), viagem: f.viagem.value, remetente: f.remetente.value.trim(), destinatario: f.destinatario.value.trim(), descricao: f.descricao.value.trim(), peso: Number(f.peso.value), frete: Number(f.frete.value), status: 'recebida' };
  dados.encomendas.push(en);
  salvar();
  atualizar();
  Painel.aviso(`Encomenda ${en.id} cadastrada.`);
});

document.querySelector('.conteudo').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  const linha = b?.closest('tr[data-id]');
  if (!b || !linha) return;
  const id = linha.dataset.id;
  if (b.hasAttribute('data-vender')) {
    const v = viagemPorId(id);
    if (v.vendidos >= barco(v.barco).lugares) return Painel.aviso('Viagem lotada.');
    v.vendidos++;
    Painel.aviso(`Passagem vendida: ${v.vendidos}/${barco(v.barco).lugares}.`);
  }
  if (b.hasAttribute('data-cancelar')) {
    const v = viagemPorId(id);
    if (!confirm(`Cancelar a viagem ${v.id} para ${v.destino}?`)) return;
    v.cancelada = true;
  }
  if (b.hasAttribute('data-avancar')) {
    const en = dados.encomendas.find((x) => x.id === id);
    en.status = STATUS_ENC[STATUS_ENC.findIndex((s) => s.id === en.status) + 1].id;
  }
  salvar();
  atualizar();
});

['#f-periodo', '#f-destino'].forEach((s) => document.querySelector(s).addEventListener('input', desenharViagens));
['#busca-enc', '#f-status-enc'].forEach((s) => document.querySelector(s).addEventListener('input', desenharEncomendas));
document.querySelector('#restaurar').addEventListener('click', () => {
  if (confirm('Apagar suas alterações e voltar aos dados de exemplo?')) { dados = banco.restaurar(); atualizar(); }
});

let viewAtual = 'painel';
const atualizar = () => ({ painel: desenharPainel, viagens: desenharViagens, encomendas: desenharEncomendas })[viewAtual]();
Painel.tema(document.querySelector('.botao-tema'));
Painel.navegacao((v) => { viewAtual = v; atualizar(); });
