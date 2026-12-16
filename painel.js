/* ==========================================================================
   painel.js — gráficos em SVG e utilidades de interface, sem dependências.
   Uso: Painel.colunas(el, {...}), Painel.linha(el, {...}), Painel.barrasH(...),
        Painel.segmentos(...), Painel.kpi(...), Painel.navegacao(), Painel.tema(...)
   ========================================================================== */
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const CORES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)'];
  // Cores claras pedem texto escuro quando o rótulo fica dentro do preenchimento
  const CLARAS = ['var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--alerta)', 'var(--serio)'];

  // ---------- Formatação ----------
  const fmt = {
    num: (v, casas = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }),
    moeda: (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
    moedaInt: (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }),
    moedaCurta: (v) => 'R$ ' + fmt.compacto(v),
    pct: (v, casas = 0) => fmt.num(v, casas) + '%',
    compacto: (v) => {
      const a = Math.abs(v);
      if (a >= 1e6) return fmt.num(v / 1e6, 1).replace(',0', '') + ' mi';
      if (a >= 1e4) return fmt.num(v / 1e3, 1).replace(',0', '') + ' mil';
      return fmt.num(v);
    },
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function svg(tag, attrs = {}, pai) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'style') n.setAttribute('style', v);
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v);
    }
    if (pai) pai.appendChild(n);
    return n;
  }

  // Escala com marcas "redondas" (0, 50, 100...)
  function escala(min, max, passos = 4) {
    if (max === min) max = min + 1;
    const bruto = (max - min) / passos;
    const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto);
    const ini = Math.floor(min / passo) * passo;
    const fim = Math.ceil(max / passo) * passo;
    const marcas = [];
    for (let v = ini; v <= fim + passo / 2; v += passo) marcas.push(+v.toFixed(10));
    return { ini, fim, marcas };
  }

  // Coluna com ponta arredondada (4px) e base reta
  function caminhoColuna(x, y, w, h, raio = 4) {
    if (h <= 0) return '';
    const r = Math.min(raio, h, w / 2);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }

  // Redesenha quando a largura do contêiner muda
  function montar(el, desenhar) {
    el.classList.add('grafico');
    el._desenhar = desenhar;
    el._largura = 0;
    const executar = () => {
      const w = Math.round(el.clientWidth);
      if (!w || w === el._largura) return;
      el._largura = w;
      el._desenhar(w);
    };
    if (!el._observador) {
      el._observador = new ResizeObserver(executar);
      el._observador.observe(el);
    }
    executar();
    // garante o desenho mesmo se a largura não mudou (dados novos)
    if (el._largura) el._desenhar(el._largura);
  }

  function legenda(series) {
    if (series.length < 2) return '';
    return '<div class="legenda">' + series.map((s) => `<span><i style="background:${s.cor}"></i>${esc(s.nome)}</span>`).join('') + '</div>';
  }

  function tabelaDados(cabecalhos, linhas) {
    const th = cabecalhos.map((c, i) => `<th${i ? ' class="num"' : ''}>${esc(c)}</th>`).join('');
    const tr = linhas.map((l) => '<tr>' + l.map((c, i) => `<td${i ? ' class="num"' : ''}>${esc(c)}</td>`).join('') + '</tr>').join('');
    return `<details class="dados"><summary>Ver dados em tabela</summary><div class="tabela-envolve"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div></details>`;
  }

  function criarDica(el) {
    const d = document.createElement('div');
    d.className = 'dica';
    d.hidden = true;
    el.appendChild(d);
    return {
      mostrar(html, x, y) {
        d.innerHTML = html;
        d.hidden = false;
        const meia = d.offsetWidth / 2;
        d.style.left = Math.max(meia, Math.min(el.clientWidth - meia, x)) + 'px';
        d.style.top = Math.max(y, 40) + 'px';
      },
      esconder() { d.hidden = true; },
    };
  }

  const linhaDica = (cor, nome, valor) => `<div class="linha-dica"><span><i style="background:${cor}"></i> ${esc(nome)}</span><span>${esc(valor)}</span></div>`;

  function prepararSeries(series) {
    return series.map((s, i) => ({ ...s, cor: s.cor || CORES[i % CORES.length] }));
  }

  // ---------- Colunas (agrupadas ou empilhadas) ----------
  function colunas(el, o) {
    const series = prepararSeries(o.series);
    const f = o.formato || fmt.num;
    const H = o.altura || 240;
    const n = o.rotulos.length;
    const totais = o.rotulos.map((_, i) => series.reduce((a, s) => a + (s.valores[i] || 0), 0));
    const maxDado = o.empilhado ? Math.max(...totais) : Math.max(...series.flatMap((s) => s.valores));
    const esc_ = escala(0, Math.max(maxDado, o.referencia?.valor || 0, 1));

    montar(el, (W) => {
      el.innerHTML = legenda(series);
      const larguraRotulo = Math.max(...esc_.marcas.map((m) => f(m).length)) * 6.4 + 10;
      const m = { t: 16, r: 8, b: 26, l: larguraRotulo };
      const pw = W - m.l - m.r, ph = H - m.t - m.b;
      const y = (v) => m.t + ph - (v - esc_.ini) / (esc_.fim - esc_.ini) * ph;
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': o.titulo || 'Gráfico de colunas' });

      for (const mk of esc_.marcas) {
        svg('line', { x1: m.l, x2: W - m.r, y1: y(mk), y2: y(mk), class: 'eixo' }, s);
        svg('text', { x: m.l - 8, y: y(mk) + 4, 'text-anchor': 'end', text: f(mk) }, s);
      }

      const banda = pw / n;
      const k = o.empilhado ? 1 : series.length;
      const bw = Math.max(3, Math.min(24, (banda * 0.72 - (k - 1) * 2) / k));
      const pulo = Math.ceil(n / Math.max(1, Math.floor(pw / 46)));
      const grupos = [];

      o.rotulos.forEach((rot, i) => {
        const cx = m.l + banda * i + banda / 2;
        const g = svg('g', {}, s);
        grupos.push(g);
        if (o.empilhado) {
          let base = 0;
          series.forEach((se, j) => {
            const v = se.valores[i] || 0;
            if (!v) return;
            const topo = j === series.length - 1 || !series.slice(j + 1).some((x) => x.valores[i]);
            const y1 = y(base + v), y0 = y(base);
            const h = y0 - y1 - (base > 0 ? 2 : 0);
            const d = topo ? caminhoColuna(cx - bw / 2, y1, bw, h) : `M${cx - bw / 2},${y1}h${bw}v${h}h${-bw}Z`;
            svg('path', { d, class: 'marca-barra', style: `fill:${se.cor}` }, g);
            base += v;
          });
        } else {
          const larguraGrupo = k * bw + (k - 1) * 2;
          series.forEach((se, j) => {
            const v = se.valores[i] || 0;
            const x = cx - larguraGrupo / 2 + j * (bw + 2);
            svg('path', { d: caminhoColuna(x, y(v), bw, y(0) - y(v)), class: 'marca-barra', style: `fill:${se.cor}` }, g);
          });
        }
        if (i % pulo === 0) svg('text', { x: cx, y: H - 8, 'text-anchor': 'middle', text: rot }, s);
      });

      // Rótulo só no maior valor (rotulagem seletiva)
      if (o.rotularMaximo !== false) {
        const vals = o.empilhado ? totais : series[0].valores;
        const iMax = vals.indexOf(Math.max(...vals));
        if (iMax >= 0 && (o.empilhado || series.length === 1)) {
          svg('text', { x: m.l + banda * iMax + banda / 2, y: y(vals[iMax]) - 6, 'text-anchor': 'middle', class: 'rotulo-valor', text: f(vals[iMax]) }, s);
        }
      }

      if (o.referencia) {
        const yr = y(o.referencia.valor);
        svg('line', { x1: m.l, x2: W - m.r, y1: yr, y2: yr, class: 'ref' }, s);
        svg('text', { x: W - m.r, y: yr - 6, 'text-anchor': 'end', text: `${o.referencia.nome} · ${f(o.referencia.valor)}` }, s);
      }

      el.appendChild(s);
      const dica = criarDica(el);

      // Alvos de passagem do mouse maiores que as barras
      o.rotulos.forEach((rot, i) => {
        const alvo = svg('rect', { x: m.l + banda * i, y: m.t, width: banda, height: ph, class: 'alvo', tabindex: 0 }, s);
        const ativar = () => {
          el.classList.add('focando');
          grupos.forEach((g, j) => g.querySelectorAll('path').forEach((p) => p.classList.toggle('ativa', j === i)));
          let html = `<b>${esc(rot)}</b>` + series.map((se) => linhaDica(se.cor, se.nome, f(se.valores[i] || 0))).join('');
          if (o.empilhado && series.length > 1) html += linhaDica('transparent', 'Total', f(totais[i]));
          dica.mostrar(html, m.l + banda * i + banda / 2, y(o.empilhado ? totais[i] : Math.max(...series.map((x) => x.valores[i] || 0))));
        };
        const desativar = () => { el.classList.remove('focando'); dica.esconder(); };
        alvo.addEventListener('mouseenter', ativar);
        alvo.addEventListener('focus', ativar);
        alvo.addEventListener('mouseleave', desativar);
        alvo.addEventListener('blur', desativar);
      });

      if (o.tabela !== false) {
        el.insertAdjacentHTML('beforeend', tabelaDados(['', ...series.map((x) => x.nome)], o.rotulos.map((r, i) => [r, ...series.map((x) => f(x.valores[i] || 0))])));
      }
    });
  }

  // ---------- Linha (com área opcional e mira) ----------
  function linha(el, o) {
    const series = prepararSeries(o.series);
    const f = o.formato || fmt.num;
    const H = o.altura || 240;
    const n = o.rotulos.length;
    const todos = series.flatMap((s) => s.valores).filter((v) => v != null);
    let min = o.zeroNaBase === false ? Math.min(...todos) : 0;
    let max = Math.max(...todos, o.referencia?.valor ?? -Infinity);
    if (o.zeroNaBase === false) { const folga = (max - min) * 0.15 || 1; min -= folga; max += folga; }
    const esc_ = escala(min, max);

    montar(el, (W) => {
      el.innerHTML = legenda(series);
      const larguraRotulo = Math.max(...esc_.marcas.map((m) => f(m).length)) * 6.4 + 10;
      const m = { t: 16, r: 44, b: 26, l: larguraRotulo };
      const pw = W - m.l - m.r, ph = H - m.t - m.b;
      const x = (i) => m.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw);
      const y = (v) => m.t + ph - (v - esc_.ini) / (esc_.fim - esc_.ini) * ph;
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': o.titulo || 'Gráfico de linha' });

      for (const mk of esc_.marcas) {
        svg('line', { x1: m.l, x2: W - m.r, y1: y(mk), y2: y(mk), class: 'eixo' }, s);
        svg('text', { x: m.l - 8, y: y(mk) + 4, 'text-anchor': 'end', text: f(mk) }, s);
      }
      const pulo = Math.ceil(n / Math.max(1, Math.floor(pw / 52)));
      o.rotulos.forEach((r, i) => { if (i % pulo === 0) svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', text: r }, s); });

      if (o.referencia) {
        const yr = y(o.referencia.valor);
        svg('line', { x1: m.l, x2: W - m.r, y1: yr, y2: yr, class: 'ref' }, s);
        svg('text', { x: m.l + 4, y: yr - 6, text: `${o.referencia.nome} · ${f(o.referencia.valor)}` }, s);
      }

      series.forEach((se) => {
        const pts = se.valores.map((v, i) => [x(i), y(v)]);
        const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('');
        if (o.area !== false && series.length === 1) {
          svg('path', { d: `${d}L${pts[pts.length - 1][0]},${y(esc_.ini)}L${pts[0][0]},${y(esc_.ini)}Z`, style: `fill:${se.cor};opacity:.1` }, s);
        }
        svg('path', { d, style: `fill:none;stroke:${se.cor};stroke-width:2;stroke-linejoin:round;stroke-linecap:round` }, s);
        const [ux, uy] = pts[pts.length - 1];
        svg('circle', { cx: ux, cy: uy, r: 4, style: `fill:${se.cor};stroke:var(--superficie);stroke-width:2` }, s);
        svg('text', { x: ux + 8, y: uy + 4, class: 'rotulo-valor', text: f(se.valores[se.valores.length - 1]) }, s);
      });

      const mira = svg('line', { y1: m.t, y2: m.t + ph, class: 'mira', visibility: 'hidden' }, s);
      const pontos = series.map((se) => svg('circle', { r: 4, visibility: 'hidden', style: `fill:${se.cor};stroke:var(--superficie);stroke-width:2` }, s));
      const area = svg('rect', { x: m.l, y: m.t, width: pw, height: ph, class: 'alvo', tabindex: 0 }, s);
      el.appendChild(s);
      const dica = criarDica(el);

      let atual = n - 1;
      const mostrar = (i) => {
        atual = i;
        mira.setAttribute('x1', x(i)); mira.setAttribute('x2', x(i)); mira.setAttribute('visibility', 'visible');
        series.forEach((se, j) => {
          pontos[j].setAttribute('cx', x(i)); pontos[j].setAttribute('cy', y(se.valores[i])); pontos[j].setAttribute('visibility', 'visible');
        });
        dica.mostrar(`<b>${esc(o.rotulos[i])}</b>` + series.map((se) => linhaDica(se.cor, se.nome, f(se.valores[i]))).join(''),
          x(i), Math.min(...series.map((se) => y(se.valores[i]))));
      };
      const esconder = () => { mira.setAttribute('visibility', 'hidden'); pontos.forEach((p) => p.setAttribute('visibility', 'hidden')); dica.esconder(); };
      area.addEventListener('mousemove', (e) => {
        const r = s.getBoundingClientRect();
        const px = (e.clientX - r.left) * (W / r.width);
        mostrar(Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / pw) * (n - 1)))));
      });
      area.addEventListener('mouseleave', esconder);
      area.addEventListener('blur', esconder);
      area.addEventListener('focus', () => mostrar(atual));
      area.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') mostrar(Math.min(n - 1, atual + 1));
        if (e.key === 'ArrowLeft') mostrar(Math.max(0, atual - 1));
      });

      if (o.tabela !== false) {
        el.insertAdjacentHTML('beforeend', tabelaDados(['', ...series.map((x) => x.nome)], o.rotulos.map((r, i) => [r, ...series.map((x) => f(x.valores[i]))])));
      }
    });
  }

  // ---------- Barras horizontais (ranking) ----------
  function barrasH(el, o) {
    const f = o.formato || fmt.num;
    const max = o.max || Math.max(...o.itens.map((i) => i.valor), 1);
    el.classList.add('grafico');
    el.innerHTML = '<div class="barras-h">' + o.itens.map((it) => `
      <div class="bh-linha" title="${esc(it.rotulo)}: ${esc(f(it.valor))}${it.extra ? ' · ' + esc(it.extra) : ''}">
        <span class="bh-rotulo">${esc(it.rotulo)}</span>
        <span class="bh-trilho"><span class="bh-barra" style="width:${Math.max(0.5, (it.valor / max) * 100)}%;background:${it.cor || o.cor || 'var(--s1)'}"></span></span>
        <span class="bh-valor">${esc(f(it.valor))}</span>
      </div>`).join('') + '</div>';
  }

  // ---------- Barra segmentada (partes de um todo) ----------
  function segmentos(el, o) {
    const f = o.formato || fmt.num;
    const partes = o.partes.map((p, i) => ({ ...p, cor: p.cor || CORES[i % CORES.length] }));
    const total = partes.reduce((a, p) => a + p.valor, 0) || 1;
    el.classList.add('grafico');
    el.innerHTML =
      '<div class="segbar" role="img" aria-label="' + esc(partes.map((p) => `${p.nome}: ${f(p.valor)}`).join('; ')) + '">' +
      partes.filter((p) => p.valor > 0).map((p) => {
        const pct = (p.valor / total) * 100;
        const texto = pct >= 9 ? fmt.pct(pct) : '';
        return `<div class="${CLARAS.includes(p.cor) ? 'escuro' : ''}" style="flex:${p.valor};background:${p.cor}" title="${esc(p.nome)}: ${esc(f(p.valor))} (${fmt.pct(pct)})">${texto}</div>`;
      }).join('') + '</div>' +
      '<div class="legenda">' + partes.map((p) => `<span><i style="background:${p.cor}"></i>${esc(p.nome)} · ${esc(f(p.valor))}</span>`).join('') + '</div>';
  }

  // ---------- Minigráfico de tendência ----------
  function spark(el, valores, cor = 'var(--marca)') {
    const W = 96, H = 28, n = valores.length;
    const min = Math.min(...valores), max = Math.max(...valores);
    const x = (i) => 2 + (i / (n - 1)) * (W - 6);
    const y = (v) => H - 3 - ((v - min) / (max - min || 1)) * (H - 6);
    const d = valores.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1)).join('');
    el.innerHTML = '';
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'spark', 'aria-hidden': 'true' }, el);
    svg('path', { d, style: 'fill:none;stroke:var(--texto-2);stroke-width:1.5;opacity:.55;stroke-linejoin:round' }, s);
    svg('circle', { cx: x(n - 1), cy: y(valores[n - 1]), r: 3, style: `fill:${cor}` }, s);
  }

  // ---------- Cartão de indicador ----------
  // { rotulo, valor, delta: número (%), deltaBom: 'sobe'|'desce', comparacao: 'vs. ontem', serie: [] }
  function kpi(el, o) {
    el.classList.add('kpi');
    let deltaHtml = '';
    if (o.delta != null && isFinite(o.delta)) {
      const sobe = o.delta >= 0;
      const bom = (o.deltaBom || 'sobe') === 'sobe' ? sobe : !sobe;
      const cls = Math.abs(o.delta) < 0.5 ? '' : bom ? 'bom' : 'ruim';
      deltaHtml = `<span class="delta ${cls}">${sobe ? '▲' : '▼'} ${fmt.num(Math.abs(o.delta), 1)}% <span>${esc(o.comparacao || '')}</span></span>`;
    } else if (o.nota) {
      deltaHtml = `<span class="delta">${esc(o.nota)}</span>`;
    }
    el.innerHTML = `<span class="kpi-rotulo">${esc(o.rotulo)}</span><span class="kpi-valor">${esc(o.valor)}</span><span class="kpi-rodape">${deltaHtml}<span class="spark-lugar"></span></span>`;
    if (o.serie && o.serie.length > 1) spark(el.querySelector('.spark-lugar'), o.serie, o.cor);
  }

  // ---------- Interface ----------
  function navegacao(aoTrocar) {
    const botoes = document.querySelectorAll('.nav [data-view]');
    const ir = (nome) => {
      const existe = document.getElementById('view-' + nome);
      if (!existe) nome = botoes[0].dataset.view;
      botoes.forEach((b) => {
        if (b.dataset.view === nome) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
      });
      document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== 'view-' + nome));
      if (location.hash !== '#' + nome) history.replaceState(null, '', '#' + nome);
      window.scrollTo({ top: 0 });
      aoTrocar && aoTrocar(nome);
    };
    botoes.forEach((b) => b.addEventListener('click', () => ir(b.dataset.view)));
    ir(location.hash.slice(1) || botoes[0].dataset.view);
    return ir;
  }

  function tema(botao) {
    const raiz = document.documentElement;
    const aplicar = (t) => {
      raiz.dataset.tema = t;
      if (botao) botao.innerHTML = t === 'escuro' ? '☀️ <span class="txt">Tema claro</span>' : '🌙 <span class="txt">Tema escuro</span>';
    };
    const salvo = localStorage.getItem('portfolio-tema');
    aplicar(salvo || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'));
    botao && botao.addEventListener('click', () => {
      const novo = raiz.dataset.tema === 'escuro' ? 'claro' : 'escuro';
      localStorage.setItem('portfolio-tema', novo);
      aplicar(novo);
    });
  }

  let tempoAviso;
  function aviso(msg) {
    let el = document.querySelector('.aviso-rapido');
    if (!el) {
      el = document.createElement('div');
      el.className = 'aviso-rapido';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('mostrar');
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(() => el.classList.remove('mostrar'), 2600);
  }

  // Guarda e lê dados no navegador, com dados de exemplo na primeira visita
  function armazem(chave, exemplo) {
    return {
      ler() {
        try {
          const v = JSON.parse(localStorage.getItem(chave));
          if (v) return v;
        } catch { /* dado corrompido: volta ao exemplo */ }
        const ini = typeof exemplo === 'function' ? exemplo() : exemplo;
        localStorage.setItem(chave, JSON.stringify(ini));
        return ini;
      },
      salvar(v) { localStorage.setItem(chave, JSON.stringify(v)); },
      restaurar() { localStorage.removeItem(chave); return this.ler(); },
    };
  }

  // Data local no formato AAAA-MM-DD (sem o desvio do UTC)
  function hojeISO(deslocDias = 0) {
    const d = new Date();
    d.setDate(d.getDate() + deslocDias);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  const dataBR = (iso) => (iso ? new Date(iso + 'T12:00').toLocaleDateString('pt-BR') : '—');
  const diaCurto = (iso) => new Date(iso + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

  // Gerador pseudoaleatório com semente (dados de demonstração estáveis)
  function aleatorio(semente) {
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  window.Painel = { fmt, esc, colunas, linha, barrasH, segmentos, spark, kpi, navegacao, tema, aviso, armazem, hojeISO, dataBR, diaCurto, aleatorio, CORES };
})();
