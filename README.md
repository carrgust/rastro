# Rastro, o detetive do Pix

**Quando alguém cai num golpe de Pix, o Rastro segue o dinheiro por até 5 camadas de contas laranja e entrega ao analista do banco o caso pronto para bloquear, no formato do MED 2.0.**

[Demo sem login](https://carrgust.github.io/rastro/) · [Assistir em 60 segundos, sem clicar em nada](https://carrgust.github.io/rastro/?assistir) · [Começa com a Isca, a Vovó Dalva](https://carrgust.github.io/rastro/isca/) · Hack Brasil 2026, trilha Cibersegurança (detecção de fraude)

![Grafo do golpe da falsa central com a fila do analista](media/03b-grafo-e-fila.png)

## O problema

* 2,17 milhões de estelionatos registrados no Brasil em 2024 (Fórum Brasileiro de Segurança Pública).
* 24 milhões de brasileiros já caíram em golpe de Pix ou boleto (Datafolha).
* O golpista espalha o dinheiro por várias contas laranja em minutos. Até 2025 o MED (Mecanismo Especial de Devolução) só alcançava a primeira conta, que quase sempre já estava vazia.
* Desde 02/02/2026 o **MED 2.0** é obrigatório: as instituições precisam rastrear o dinheiro por até **5 níveis** de transferências, abrir devoluções em todas as contas e devolver o valor à vítima em até 11 dias após a contestação ([Guia do MED, Banco Central](https://bcb.gov.br/content/estabilidadefinanceira/pix/Guia_MED.pdf); [Folha, 02/02/2026](https://www1.folha.uol.com.br/mercado/2026/02/regra-do-pix-para-rastrear-dinheiro-que-foi-desviado-em-golpe-entra-em-vigor-nesta-segunda-2.shtml)).

A regra existe. O que falta, principalmente em bancos pequenos, cooperativas e instituições de pagamento, é a ferramenta que faça esse rastreio em minutos e diga ao analista **onde o dinheiro ainda está parado**.

## O que o Rastro faz

1. Recebe o Pix contestado pela vítima.
2. Percorre o grafo de transações em ordem de tempo, até o 5º nível.
3. Pontua cada conta com sinais de mula explicáveis, com pesos públicos.
4. Calcula quanto ainda é bloqueável em cada conta e ordena a fila de bloqueio.
5. Mostra a análise no formato do MED, redigida por IA a partir dos números do motor.
6. O analista decide: **concordo, bloquear**.

Três papéis que nunca se misturam: **números do motor determinístico, texto da IA, decisão do analista.**

## Arquitetura

```
rastro/gerador.py    gerador de transações Pix 100% sintéticas (3 tipologias de golpe + ruído legítimo)
rastro/motor.py      motor determinístico em Python puro: busca, pontuação, bloqueável e prioridade
rastro/analises.json análises MED redigidas por IA offline, com campos preenchidos pelo motor
scripts/exportar.py  roda o motor e exporta docs/dados/*.json para o front
docs/                front estático (HTML, CSS, JS e Cytoscape.js 3.30.2 em docs/vendor), publicado no GitHub Pages
docs/isca/           a Isca: a Vovó Dalva prende o golpista na linha e captura a chave Pix
tests/               testes do motor com pytest
media/               capturas da demo geradas com Playwright headless
```

**Modo apresentação.** O botão "Assistir em 60 segundos" (ou o link `?assistir`) roda o fluxo inteiro sozinho: o golpe, a contestação, o caso MED aberto, a fila bloqueada pelo analista e o resultado, R$ 6.174,66 recuperados contra R$ 153,94 do MED antigo. Dá para parar a qualquer momento e investigar à mão.

Não há servidor, banco de dados nem chamada de API ao vivo. A demo é um site estático: abre no navegador, sem login e sem instalar nada. A biblioteca do grafo (Cytoscape.js 3.30.2, licença MIT) vai no próprio repositório, então o grafo não depende de CDN. As fontes do Google são opcionais: se não carregarem, o navegador usa as fontes do sistema.

## Como o motor funciona

**Busca temporal em largura.** A partir da transação contestada, o motor percorre todas as transações em ordem de tempo. Cada vez que uma conta com dinheiro rastreado faz uma saída, o motor segue o dinheiro para a conta de destino e anota o nível. No 6º nível o dinheiro é marcado como fora do alcance do MED.

**Atribuição proporcional.** Se a conta já tinha dinheiro próprio, cada saída carrega a mesma proporção de dinheiro rastreado que havia no saldo. Ninguém é acusado por dinheiro que não veio do golpe. Os valores são calculados em centavos inteiros, então o resultado é exatamente reproduzível, e o teste confere que a soma de bloqueável, sacado, fora do alcance e terceiros de boa-fé é igual ao valor do golpe.

**Sem olhar o futuro.** O caso é montado só com o que aconteceu até o instante da contestação. O relógio da demo depois disso é uma simulação do que acontece se ninguém agir.

**Pontuação de mula (0 a 100):**

| Sinal | Peso |
|---|---|
| Conta aberta há menos de 90 dias quando recebeu o dinheiro | 20 |
| Repassou 80% ou mais do valor rastreado em até 30 minutos | 20 |
| Recebeu o dinheiro de uma conta já classificada como mula provável | 15 |
| Menos de 5 transações nos 30 dias anteriores | 15 |
| Espalhou o dinheiro para 3 ou mais contas em até 60 minutos | 10 |
| Sacou em espécie até 24 horas depois de receber | 10 |
| Recebeu em 24 horas mais que a renda mensal declarada | 10 |

60 ou mais: mula provável, bloqueio cautelar imediato. De 35 a 59: suspeita, bloqueio com análise reforçada. Abaixo de 35: baixo risco. Comércio antigo, com movimento regular e sem sinais fortes, é tratado como **terceiro de boa-fé** e nunca entra na fila: o MED não pode ser usado contra quem vendeu algo legitimamente.

**Prioridade de bloqueio:** saldo bloqueável × pontuação, com peso 1,5 para contas que repassam rápido. Quem vai sumir primeiro aparece primeiro.

## O cenário principal: golpe da falsa central, R$ 8.000

A vítima, de 71 anos, recebe a ligação de uma falsa central de segurança e transfere R$ 8.000 para a chave `golpe.central@exemplo.invalid` (Banco Exemplo S.A.). É a mesma chave que a **Isca** captura quando a Vovó Dalva, uma IA, prende o golpista na linha. Em 28 minutos o dinheiro passa por 11 contas em 5 níveis. Quando a vítima contesta, a primeira conta tem só R$ 153,94: é o que o MED antigo conseguiria devolver. O Rastro encontra **R$ 6.174,66 ainda bloqueáveis** espalhados pelos níveis 2 a 5, separa a loja de eletrônicos que vendeu um celular de boa-fé e mostra o valor caindo minuto a minuto enquanto as mulas sacam.

Também há os cenários do falso parente (R$ 3.500) e da falsa venda (R$ 1.200).

## Como rodar

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt   # só o pytest; o motor não tem dependências
python -m pytest -q                   # 20 testes do motor
python scripts/exportar.py            # gera os dados sintéticos e exporta docs/dados/*.json
python -m http.server 8000 --directory docs   # abra http://localhost:8000
```

Capturas de tela: `pip install playwright && python -m playwright install chromium && python scripts/capturas.py http://localhost:8000/`.

## Dados 100% sintéticos

Todos os dados são gerados por `rastro/gerador.py` com semente fixa. Nenhuma pessoa, conta, chave ou banco real. Os nomes levam a marca "(sintético)" e as chaves usam o domínio reservado `.invalid`. O campo `papel_real` é o gabarito sintético usado só nos testes; um teste garante que o motor dá o mesmo resultado sem ele. Não há cripto nem token financeiro em nenhuma parte do projeto.

## Limitações honestas

* Os dados são sintéticos e pequenos (cerca de 100 contas e 900 transações). Em produção o motor precisaria ler as transações do SPI e do DICT da própria instituição e as notificações de outras instituições pelo MED 2.0.
* Cada banco só vê as contas dele. O rastreio entre instituições depende do fluxo de notificações do MED 2.0; a demo simula uma visão completa para mostrar o caso inteiro.
* Os pesos dos sinais foram definidos a partir de tipologias públicas, não calibrados com fraudes reais. Em produção seriam ajustados com o histórico da instituição, mantendo a tabela pública e auditável.
* Os textos da IA foram redigidos offline e gravados em JSON, com os números preenchidos pelo motor. Não há chamada de modelo ao vivo na demo.
* O relógio depois da contestação é uma simulação. Bloquear uma conta interrompe as saídas dela, mas a demo não recalcula para onde o dinheiro iria em vez disso.
* Bloqueio cautelar e devolução seguem regras do regulamento do Pix e da instituição; o Rastro recomenda, o analista decide.

## Concorrentes e diferencial

Plataformas como **Feedzai** (pontuação de risco de transações em tempo real) e **BioCatch** (biometria comportamental e detecção de contas mula) são fortes e atendem grandes bancos, com contrato e integração pesados. Elas atuam antes ou durante a transação.

O Rastro atua **depois do golpe**, no fluxo do MED 2.0: segue o dinheiro pelas 5 camadas exigidas pela regra, diz quanto ainda dá para bloquear e entrega o caso pronto para o analista. É feito para **instituições pequenas, cooperativas de crédito e instituições de pagamento**, que agora têm a mesma obrigação dos grandes bancos e não têm time de dados para cumpri-la. É explicável por desenho: cada ponto da pontuação aponta para um fato do extrato.

## Uso de IA

Ferramentas de IA (agentes e modelos de linguagem) foram usadas para escrever código, textos da interface e as análises MED, como o item 6.4 do regulamento do Hack Brasil permite e recomenda. O motor de rastreio é determinístico, em Python puro, e a demo não chama nenhum modelo ao vivo: as análises foram redigidas offline e gravadas em `rastro/analises.json`, com os números preenchidos pelo motor. A Isca (Vovó Dalva) usa um roteiro fixo e voz sintetizada. Nenhuma decisão de bloqueio é tomada pela IA; quem confirma é o analista.

## Licença

MIT. Veja [LICENSE](LICENSE). O grafo da demo usa [Cytoscape.js 3.30.2](https://github.com/cytoscape/cytoscape.js), também em licença MIT, copiado para `docs/vendor/` (item 6.2 do regulamento).

Rastro · Hack Brasil 2026 · Gustavo Martini Carriconde, ResumoCast Ventures
