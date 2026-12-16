# Viagens Fluviais

Versão simplificada de um sistema de transporte fluvial: cadastro de viagens e de encomendas, ocupação das saídas e receita de passagens e fretes num só painel.

**▶ Demonstração:** https://bismarckparentedev-bit.github.io/viagens-fluviais/

![Painel de operações](docs/tela.png)

## Como usar

1. Abra a demonstração. A empresa **Navega Amazonas** é fictícia e já tem oito semanas de viagens saindo de Manaus.
2. No **Painel**, veja as saídas dos próximos 7 dias, a ocupação de cada uma, a receita semanal e as encomendas a entregar.
3. Em **Viagens**, clique em **+ Cadastrar viagem**: escolha destino, embarcação, data e horário. O preço da passagem é sugerido pelo destino.
4. Na lista de viagens, use **+ Passagem** para vender um lugar (a viagem não passa da lotação) ou **Cancelar**.
5. Em **Encomendas**, cadastre remetente, destinatário, viagem e peso. O frete é calculado ao digitar o peso.
6. Avance a encomenda: recebida → embarcada → entregue.

Esta é uma versão de demonstração, sem login e sem as rotinas de um sistema completo de venda de passagens.

## O que tem dentro

- Cadastro de viagens e encomendas com validação
- Ocupação por saída e limite de lotação
- Receita semanal empilhada (passagens e fretes)
- Passageiros por destino e peso embarcado por dia
- Situação das encomendas
- Tema claro e escuro, funciona no celular

## Tecnologias

HTML, CSS e JavaScript puro, sem framework, sem build e sem dependências. Os gráficos são SVG desenhados pelo próprio código. Os dados ficam no `localStorage` do navegador.

### Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | Estrutura das telas e dos formulários |
| `app.js` | Regras do sistema, dados de exemplo e desenho das telas |
| `painel.css` | Visual comum a todos os painéis do portfólio (claro e escuro, responsivo) |
| `painel.js` | Gráficos em SVG feitos à mão (colunas, linha, barras, barra segmentada), indicadores e utilidades |

## Como rodar no seu computador

```bash
git clone https://github.com/bismarckparentedev-bit/viagens-fluviais.git
cd viagens-fluviais
python -m http.server 8000
```

Depois abra http://localhost:8000. Qualquer servidor estático serve (`npx serve .`, extensão Live Server do VS Code).

---

Projeto de portfólio de [Bismarck Parente](https://bismarckparentedev-bit.github.io/). Empresas, nomes e números são fictícios.
