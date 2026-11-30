/* Motor determinístico da ISCA.
   Só regex e regras fixas. Nenhum modelo de linguagem decide o que é chave, banco ou valor.
   Mesmo texto de entrada, mesma saída, sempre. */
(function (global) {
  'use strict';

  var ETAPAS = {
    urgencia: { nome: 'Urgência', regras: [/\burgente\b/i, /\bagora\b/i, /\bminutos?\b/i, /\bsome\b/i, /\bbloque(ar|io)\b/i, /\bsuspeit[ao]\b/i, /\br[aá]pido\b/i, /\bacabando\b/i] },
    falso_estorno: { nome: 'Falso estorno', regras: [/\bestorn[oa]\b/i, /\bdevolu[cç][aã]o\b/i, /\bdevolve\b/i, /conta (protegida|de seguran[cç]a|segura)/i, /\breembols/i] },
    pedido_pix: { nome: 'Pedido de Pix', regras: [/\bpix\b/i, /\bchave\b/i, /\bdeposit/i, /\bmanda(r)? o dinheiro\b/i] }
  };

  var NUM = { um: 1, uma: 1, dois: 2, duas: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
  var PALAVRAS_NUM = Object.keys(NUM).concat(['mil', 'e']).join('|');
  var RE_VALOR_PALAVRAS = new RegExp('((?:\\b(?:' + PALAVRAS_NUM + ')\\b\\s*)+)reais', 'i');
  var RE_VALOR_DIGITOS = /(?:R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?)|(?:\b(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?\s*(mil)?\s*reais)/i;
  var RE_CONTEXTO_PEDIDO = /\bpix\b|transfer|\bvalor\b|manda|deposit|\bfaz(er)? um\b/i;

  var STOP = { valor: 1, de: 1, do: 1, da: 1, no: 1, na: 1, a: 1, o: 1, e: 1, 'agência': 1, agencia: 1, conta: 1, chave: 1, pix: 1, 'rápido': 1, rapido: 1, senhora: 1, agora: 1, hoje: 1, urgente: 1, que: 1, pra: 1, para: 1, com: 1, por: 1, me: 1, te: 1, devolve: 1 };

  function palavrasParaNumero(txt) {
    var total = 0, atual = 0, achou = false;
    txt.toLowerCase().split(/\s+/).forEach(function (w) {
      if (!w || w === 'e') return;
      if (w === 'mil') { total += (atual || 1) * 1000; atual = 0; achou = true; return; }
      if (NUM[w] !== undefined) { atual += NUM[w]; achou = true; }
    });
    return achou ? total + atual : null;
  }

  // Converte chave falada ("golpe ponto central arroba exemplo ponto invalid") para texto
  function normalizarFala(txt) {
    return txt
      .replace(/\s*,?\s*\barroba\b\s*,?\s*/gi, '@')
      .replace(/\s+ponto\s+(?=[a-z0-9])/gi, '.')
      .replace(/\s+tra[cç]o\s+/gi, '-')
      .replace(/\s+underline\s+/gi, '_');
  }

  function acharChave(txt) {
    var n = normalizarFala(txt);
    var regras = [
      { tipo: 'e-mail', re: /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i },
      { tipo: 'aleatória (EVP)', re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i },
      { tipo: 'CPF', re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/ },
      { tipo: 'telefone', re: /(?:\+55\s?)?\(?\b\d{2}\)?\s?9\d{4}-?\d{4}\b/ }
    ];
    for (var i = 0; i < regras.length; i++) {
      var m = n.match(regras[i].re);
      if (m) return { valor: m[0].toLowerCase(), regra: 'chave Pix tipo ' + regras[i].tipo, regex: String(regras[i].re) };
    }
    return null;
  }

  var RE_BANCO_NOME = /\b[Bb]anco\s+((?:[A-ZÀ-Ú][A-Za-zÀ-ú]+\s*){1,3})(S\.?\s?A\.?)?/;
  var RE_BANCO_DIGITADO = /\b(?:no|do|pro|pelo|para o)\s+banco\s+([a-zà-ú]{2,}(?:\s+[a-zà-ú]{2,}){0,2})(\s+s\.?\s?a\.?)?/i;

  function acharBanco(txt) {
    var m = txt.match(RE_BANCO_NOME), re = RE_BANCO_NOME;
    if (!m) { m = txt.match(RE_BANCO_DIGITADO); re = RE_BANCO_DIGITADO; }
    if (!m) return null;
    var limpo = [], partes = m[1].trim().split(/\s+/);
    var temSA = false;
    for (var i = 0; i < partes.length; i++) { if (/^s\.?a\.?$/i.test(partes[i])) { temSA = true; break; } if (STOP[partes[i].toLowerCase()]) break; limpo.push(partes[i]); }
    if (!limpo.length) return null;
    var nome = 'Banco ' + limpo.map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }).join(' ');
    if (m[2] || temSA) nome += ' S.A.';
    return { valor: nome, regra: 'nome após "banco"', regex: String(re) };
  }

  function acharValor(txt) {
    if (!RE_CONTEXTO_PEDIDO.test(txt)) return null;
    var m = txt.match(RE_VALOR_DIGITOS);
    if (m) {
      var bruto = (m[1] || m[2]).replace(/\./g, '');
      var v = parseInt(bruto, 10) * (m[3] ? 1000 : 1);
      return { valor: v, regra: 'valor em dígitos com contexto de Pix', regex: String(RE_VALOR_DIGITOS) };
    }
    var w = txt.match(RE_VALOR_PALAVRAS);
    if (w) {
      var n = palavrasParaNumero(w[1]);
      if (n) return { valor: n, regra: 'valor por extenso com contexto de Pix', regex: 'números por extenso + "reais"' };
    }
    return null;
  }

  function detectarEtapas(txt) {
    var achadas = [];
    Object.keys(ETAPAS).forEach(function (k) {
      var hits = ETAPAS[k].regras.filter(function (r) { return r.test(txt); });
      if (hits.length) achadas.push({ etapa: k, nome: ETAPAS[k].nome, gatilhos: hits.map(function (r) { var mm = txt.match(r); return mm ? mm[0] : ''; }) });
    });
    return achadas;
  }

  /* Analisa uma fala do golpista. estado guarda o que já foi capturado,
     para decidir se o banco citado é o banco imitado ou o banco de destino. */
  function analisar(txt, estado) {
    estado = estado || {};
    var r = { etapas: detectarEtapas(txt), chave: acharChave(txt), banco: null, bancoAlegado: null, valor: acharValor(txt) };
    var b = acharBanco(txt);
    if (b) {
      var contextoDestino = r.chave || estado.chave || /\bpix\b|\bchave\b|\bvalor\b|transfer/i.test(txt);
      if (contextoDestino) { b.regra += ' em contexto de destino do Pix'; r.banco = b; }
      else { b.regra += ' sem chave ainda: banco que o golpista diz representar'; r.bancoAlegado = b; }
    }
    return r;
  }

  function formatarReais(v) {
    return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  global.MotorIsca = { analisar: analisar, normalizarFala: normalizarFala, palavrasParaNumero: palavrasParaNumero, formatarReais: formatarReais, ETAPAS: ETAPAS };
})(typeof window !== 'undefined' ? window : globalThis);
