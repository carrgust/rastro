# Rastro no Hack Brasil 2026: textos prontos para colar

Rascunho. A inscrição e o envio são feitos pelo Gustavo, no painel do Hack Brasil, até 30/11/2026 às 23h59.

* **Nome do projeto:** Rastro, o detetive do Pix
* **Trilha:** Cibersegurança (detecção de fraude)
* **Repositório público:** https://github.com/carrgust/rastro
* **Demo sem login:** https://carrgust.github.io/rastro/
* **Começa pela Isca:** https://carrgust.github.io/rastro/isca/
* **Vídeo (2min33s, até 3 minutos):** https://carrgust.github.io/rastro/video/rastro-demo.mp4

## Descrição curta (1 frase)

Quando alguém cai num golpe de Pix, o Rastro segue o dinheiro por até 5 camadas de contas laranja e entrega ao analista do banco o caso pronto para bloquear, no formato do MED 2.0.

## Descrição

O golpista espalha o dinheiro em minutos. Desde 02/02/2026 o MED 2.0 obriga as instituições a rastrear o Pix do golpe por até 5 níveis, mas bancos pequenos, cooperativas e instituições de pagamento não têm ferramenta nem time de dados para isso.

O Rastro é um motor determinístico em Python puro: a partir do Pix contestado, faz uma busca temporal no grafo de transações até o 5º nível, atribui o dinheiro rastreado de forma proporcional, pontua cada conta com sinais de mula explicáveis e pesos públicos, calcula quanto ainda é bloqueável e ordena a fila de bloqueio. A IA de linguagem só redige a análise no formato do MED a partir dos números do motor, e o analista decide.

No cenário da falsa central, a vítima perde R$ 8.000. O MED antigo, que só olhava a primeira conta, devolveria R$ 153,94. O Rastro encontra R$ 6.174,66 ainda bloqueáveis nos níveis 2 a 5, poupa a loja que vendeu um celular de boa-fé e mostra o valor caindo minuto a minuto enquanto as mulas sacam.

A demo começa com a Isca: a Vovó Dalva, uma IA, prende o golpista na linha e captura a chave Pix laranja. O Rastro começa exatamente por essa chave.

Dados 100% sintéticos, sem cripto e sem token financeiro. Testes com pytest. Licença MIT.

## Por que vence nos critérios

* **Execução técnica:** motor próprio com testes de conservação do dinheiro, limite de 5 níveis, ausência de visão do futuro e independência do gabarito.
* **Implementação:** demo estática que abre em qualquer navegador, sem login e sem instalar nada.
* **Impacto:** 2,17 milhões de estelionatos em 2024 (FBSP) e 24 milhões de vítimas de golpe de Pix ou boleto (Datafolha); regra do Banco Central já em vigor.
* **Comunicação:** o júri vê o dinheiro se espalhar, o contador cair e o valor recuperado subir com um clique do analista.
