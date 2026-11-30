(function () {
  'use strict';
  var M = window.MotorIsca, T = window.TRANSCRICAO || [];
  var $ = function (id) { return document.getElementById(id); };
  var audio = $('audio');
  var params = new URLSearchParams(location.search);

  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function fmt2(s) { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------------- estado compartilhado ---------------- */
  var estado;
  function novoEstado() { return { chave: null, banco: null, valor: null, alegado: null, etapas: {}, ultimaEtapa: null, evid: [], processadas: 0, caso: null, confirmado: false }; }

  function aplicar(texto, tempo) {
    var r = M.analisar(texto, { chave: estado.chave && estado.chave.valor });
    var novos = [];
    r.etapas.forEach(function (e) {
      if (estado.etapas[e.etapa] === undefined) { estado.etapas[e.etapa] = tempo; estado.evid.push(fmt(tempo) + ' etapa “' + e.nome + '” por gatilho “' + e.gatilhos[0] + '”'); }
      estado.ultimaEtapa = e.etapa;
    });
    if (r.chave && (!estado.chave || estado.chave.valor !== r.chave.valor)) { estado.chave = r.chave; novos.push('chave'); estado.evid.push(fmt(tempo) + ' ' + r.chave.regra + ': ' + r.chave.valor); }
    if (r.banco && (!estado.banco || estado.banco.valor !== r.banco.valor)) { estado.banco = r.banco; novos.push('banco'); estado.evid.push(fmt(tempo) + ' banco de destino: ' + r.banco.valor); }
    if (r.valor && (!estado.valor || estado.valor.valor !== r.valor.valor)) { estado.valor = r.valor; novos.push('valor'); estado.evid.push(fmt(tempo) + ' ' + r.valor.regra + ': ' + M.formatarReais(r.valor.valor)); }
    if (r.bancoAlegado && !estado.alegado) { estado.alegado = r.bancoAlegado; novos.push('alegado'); }
    return { r: r, novos: novos };
  }

  /* ---------------- render dos painéis ---------------- */
  function renderPaineis(tempoRef) {
    document.querySelectorAll('#etapas li').forEach(function (li) {
      var k = li.dataset.etapa, t = estado.etapas[k];
      li.classList.toggle('on', t !== undefined);
      li.classList.toggle('agora', estado.ultimaEtapa === k);
      li.querySelector('time').textContent = t !== undefined ? fmt(t) : '';
    });
    campo('d-chave', estado.chave, function (x) { return x.valor; });
    campo('d-banco', estado.banco, function (x) { return x.valor; });
    campo('d-valor', estado.valor, function (x) { return M.formatarReais(x.valor); });
    campo('d-alegado', estado.alegado, function (x) { return x.valor; });
    renderCaso();
  }
  function campo(id, dado, f) {
    var el = $(id), dd = el.querySelector('dd'), sm = el.querySelector('small');
    var txt = dado ? f(dado) : 'aguardando…';
    if (dd.textContent !== txt) {
      dd.textContent = txt; sm.textContent = dado ? 'regra: ' + dado.regra : '';
      el.classList.remove('ok'); if (dado) { void el.offsetWidth; el.classList.add('ok'); }
    }
  }

  /* ---------------- fila do analista ---------------- */
  function renderCaso() {
    var caso = $('caso');
    if (!estado.chave) { caso.className = 'caso vazio'; return; }
    caso.className = 'caso' + (estado.confirmado ? ' confirmado' : '');
    if (!estado.caso) estado.caso = 'CASO-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(Math.floor(Math.random() * 9000) + 1000);
    $('caso-id').textContent = estado.caso;
    $('caso-chave').textContent = estado.chave.valor;
    $('caso-banco').textContent = '🏦 ' + (estado.banco ? estado.banco.valor : 'banco ainda não informado');
    $('caso-valor').textContent = '💸 ' + (estado.valor ? M.formatarReais(estado.valor.valor) + ' pedidos' : 'valor ainda não informado');
    $('caso-evid').innerHTML = estado.evid.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('');
    var b = $('confirmar');
    b.disabled = estado.confirmado;
    b.textContent = estado.confirmado ? '✓ Confirmada pelo analista' : '✓ Confirmar chave e bloquear';
  }

  var bloqueio = [];
  try { bloqueio = JSON.parse(localStorage.getItem('isca-bloqueio') || '[]'); } catch (e) { bloqueio = []; }
  function renderBloqueio() {
    var ul = $('lista-bloqueio');
    if (!bloqueio.length) { ul.innerHTML = '<li class="vazia">vazia</li>'; $('seguir').classList.add('desativado'); $('seguir').classList.remove('pronto'); return; }
    ul.innerHTML = bloqueio.map(function (b) {
      return '<li>' + esc(b.chave_pix) + '<small>' + esc(b.banco_destino || 'banco não informado') + (b.valor_pedido ? ' · ' + M.formatarReais(b.valor_pedido) : '') + ' · ' + esc(b.golpe) + ' · confirmada ' + new Date(b.capturada_em).toLocaleTimeString('pt-BR') + '</small></li>';
    }).join('');
    $('seguir').classList.remove('desativado'); $('seguir').classList.add('pronto');
  }
  $('confirmar').addEventListener('click', function () {
    if (!estado.chave || estado.confirmado) return;
    estado.confirmado = true;
    var item = { chave_pix: estado.chave.valor, banco_destino: estado.banco ? estado.banco.valor : null, valor_pedido: estado.valor ? estado.valor.valor : null, golpe: 'falsa central', capturada_em: new Date().toISOString() };
    bloqueio = bloqueio.filter(function (b) { return b.chave_pix !== item.chave_pix; });
    bloqueio.unshift(item);
    try { localStorage.setItem('isca-bloqueio', JSON.stringify(bloqueio.slice(0, 8))); } catch (e) {}
    renderCaso(); renderBloqueio();
  });
  $('descartar').addEventListener('click', function () { estado.chave = null; estado.caso = null; estado.confirmado = false; renderPaineis(); });

  /* ---------------- relógio ---------------- */
  var modo = 'ligacao', espera0 = null, jurado0 = null;
  function tempoDesperdicado() {
    if (modo === 'ligacao') {
      var t = tLigacao();
      if (fimLigacao() && espera0) t = dur + (performance.now() - espera0) / 1000;
      return t;
    }
    return jurado0 ? (performance.now() - jurado0) / 1000 : 0;
  }
  function tickRelogio() {
    $('relogio').textContent = fmt2(tempoDesperdicado());
    if (modo === 'ligacao' && fimLigacao()) $('relogio-sub').textContent = 'A vovó foi ver o bolo. Ele continua esperando na linha.';
    requestAnimationFrame(tickRelogio);
  }

  /* ---------------- modo ligação ---------------- */
  var ol = $('transcricao');
  ol.innerHTML = T.map(function (l, i) {
    var quem = l.quem === 'vovo' ? '<span class="quem vovo">Vovó Dalva</span><span class="tag ia">IA</span> ' : '<span class="quem golpista">Golpista</span> ';
    return '<li data-i="' + i + '"><time>' + fmt(l.inicio) + '</time><div>' + quem + esc(l.texto) + '</div></li>';
  }).join('');
  ol.addEventListener('click', function (e) { var li = e.target.closest('li'); if (li) { seek(T[+li.dataset.i].inicio + 0.01); tocar(); } });

  var dur = T.length ? T[T.length - 1].fim + 0.3 : 96;
  $('tempo-total').textContent = fmt(dur);
  $('marcos').innerHTML = T.filter(function (l) { return l.quem === 'golpista' && /chave|Pix de|Banco Exemplo S\.A\./.test(l.texto); })
    .map(function (l) { return '<span style="left:' + (l.inicio / dur * 100) + '%"></span>'; }).join('');

  var linhaAtual = -1, tSeek = 0, audioOk = true, vRodando = false, v0 = 0, vBase = 0, vFim = false;
  // Relógio da ligação: usa o áudio quando ele toca; se o navegador não tocar o MP3, a legenda animada segue sozinha.
  function tLigacao() {
    if (!audioOk) { var tv = vRodando ? vBase + (performance.now() - v0) / 1000 : vBase; if (tv >= dur) { tv = dur; if (vRodando) { vRodando = false; vBase = dur; vFim = true; espera0 = performance.now(); botaoPlay(false); } } return tv; }
    if (audio.paused && Math.abs((audio.currentTime || 0) - tSeek) > 0.5) return tSeek;
    return audio.currentTime || 0;
  }
  function tocando() { return audioOk ? !audio.paused : vRodando; }
  function botaoPlay(on) { $('play').textContent = on ? '❚❚' : '▶'; $('play').classList.toggle('tocando', on); }
  function fimLigacao() { return audioOk ? audio.ended : vFim; }
  function atualizarLigacao() {
    var t = tLigacao();
    if (T.length && estado.processadas > 0 && t < T[estado.processadas - 1].inicio - 0.05) { estado = novoEstado(); }
    while (estado.processadas < T.length && T[estado.processadas].inicio <= t) {
      var l = T[estado.processadas];
      if (l.quem === 'golpista') aplicar(l.texto, l.inicio);
      estado.processadas++;
    }
    var idx = -1;
    for (var i = 0; i < T.length; i++) if (T[i].inicio <= t) idx = i;
    if (idx !== linhaAtual) {
      linhaAtual = idx;
      document.querySelectorAll('#transcricao li').forEach(function (li, j) { li.classList.toggle('atual', j === idx); li.classList.toggle('passou', j < idx); });
      var at = ol.querySelector('li.atual'); if (at) ol.scrollTop = at.offsetTop - ol.offsetTop - 80;
      montarLegenda(idx);
    }
    if (idx >= 0) {
      var l2 = T[idx], p = Math.min(1, (t - l2.inicio) / Math.max(0.3, l2.fim - l2.inicio));
      var ws = document.querySelectorAll('#legenda-texto .palavra'), n = Math.ceil(p * ws.length);
      ws.forEach(function (w, k) { w.classList.toggle('dita', k < n); });
    }
    $('barra-cheia').style.width = Math.min(100, t / dur * 100) + '%';
    $('tempo-atual').textContent = fmt(t);
    renderPaineis();
  }
  function montarLegenda(idx) {
    var lg = $('legenda');
    if (idx < 0) { lg.className = 'legenda'; return; }
    var l = T[idx];
    lg.className = 'legenda ' + l.quem;
    $('legenda-quem').innerHTML = l.quem === 'vovo' ? 'Vovó Dalva <span class="tag ia">IA</span>' : 'Golpista · falso gerente';
    var destaque = /golpe ponto central|arroba|exemplo ponto invalid|oito mil reais|Banco Exemplo S\.A\./;
    var texto = esc(l.texto);
    $('legenda-texto').innerHTML = texto.split(/\s+/).map(function (w) { return '<span class="palavra">' + w + '</span>'; }).join(' ');
    if (l.quem === 'golpista' && destaque.test(l.texto)) {
      $('legenda-texto').querySelectorAll('.palavra').forEach(function (w) { if (/golpe|ponto|central|arroba|exemplo|invalid|oito|mil|Exemplo|S\.A\./i.test(w.textContent)) w.innerHTML = '<mark>' + w.innerHTML + '</mark>'; });
    }
  }
  function seek(t) { tSeek = t; vBase = t; v0 = performance.now(); vFim = false; espera0 = null; try { audio.currentTime = t; } catch (e) {} estado = novoEstado(); linhaAtual = -2; atualizarLigacao(); }

  function usarVirtual() { if (!audioOk) return; audioOk = false; vBase = tSeek; $('player-titulo-txt') && ($('player-titulo-txt').textContent += ' (modo legenda)'); }
  function tocar() {
    if (!audioOk) { if (vFim) seek(0); vRodando = true; v0 = performance.now(); espera0 = null; botaoPlay(true); return; }
    if (Math.abs((audio.currentTime || 0) - tSeek) > 0.5) { try { audio.currentTime = tSeek; } catch (e) {} }
    var p = audio.play(); if (p && p.catch) p.catch(function () { usarVirtual(); tocar(); });
  }
  function pausar() { if (!audioOk) { vBase = tLigacao(); vRodando = false; botaoPlay(false); return; } audio.pause(); }
  $('play').addEventListener('click', function () { if (tocando()) pausar(); else tocar(); });
  audio.addEventListener('error', usarVirtual);
  audio.addEventListener('play', function () { botaoPlay(true); espera0 = null; });
  audio.addEventListener('pause', function () { botaoPlay(false); tSeek = audio.currentTime || tSeek; });
  audio.addEventListener('timeupdate', function () { if (!audio.paused) tSeek = audio.currentTime; });
  audio.addEventListener('ended', function () { espera0 = performance.now(); });
  audio.addEventListener('timeupdate', atualizarLigacao);
  audio.addEventListener('seeked', atualizarLigacao);
  (function loop() { if (modo === 'ligacao' && tocando()) atualizarLigacao(); requestAnimationFrame(loop); })();
  $('barra').addEventListener('click', function (e) { var r = this.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * dur); });
  var vels = [1, 1.25, 1.5, 2], vi = 0;
  $('vel').addEventListener('click', function () { vi = (vi + 1) % vels.length; audio.playbackRate = vels[vi]; this.textContent = vels[vi] + 'x'; });

  /* ---------------- modo "você é o golpista" ---------------- */
  var RESPOSTAS = {
    abertura: ['Marquinho? Neto da Cida? Ai, meu filho, que saudade! Você tá comendo direito?', 'Do banco? Que chique. O moço do banco antigamente vinha em casa tomar café.'],
    urgencia: ['Urgente? Espera, deixa eu achar os óculos. Estavam aqui na cabeça… não, isso é o pente.', 'Calma, meu filho. Na minha idade nada é urgente, só o remédio da pressão.', 'Dez minutos? Dá tempo de passar um café. Você toma com açúcar?'],
    falso_estorno: ['Estorno? Fala mais devagar, que o aparelho do ouvido está com a pilha fraca. Esto o quê?', 'Ah, tipo a poupança. Meu falecido Arlindo dizia: Dalva, não confia em ninguém. Mas você parece um bom moço.', 'Conta protegida? Igual o cofrinho de porquinho do meu neto?'],
    pedido_pix: ['Pix? Quem mexe nisso é meu neto. Mas fala a chave devagarinho que eu anoto aqui no caderno.', 'Espera que vou pegar a caneta. Essa não pega… pronto, achei uma azul. Qual é a chave mesmo?'],
    pedeBanco: ['Anotei: {chave}. Que nome engraçado. E é em qual banco, meu filho? Repete devagarinho.'],
    pedeValor: ['{banco}, anotei. E quanto que é mesmo? Escreve aqui em número grande que eu não enxergo.'],
    pedeChave: ['{valor}? Nossa Senhora! E manda para onde? Qual a chave, meu filho?'],
    final: ['Anotei tudinho. Agora espera só um minutinho que o bolo de fubá está queimando, tá? Não desliga, viu?'],
    espera: ['(a vovó deixou o telefone em cima da mesa… só se ouve a novela das seis)', '(ao fundo: “Bolinha, sai daí!”)', '(a vovó voltou) Alô? Quem fala? É do posto de saúde?'],
    nada: ['Hein? Fala mais alto, meu filho!', 'Você já almoçou? Tá com voz de fome.', 'Peraí que o Bolinha está latindo pro carteiro.', 'Repete, que a ligação tá chiando.']
  };
  var contador = {};
  function pega(cat, vars) {
    contador[cat] = (contador[cat] || 0);
    var lista = RESPOSTAS[cat], s = lista[contador[cat] % lista.length]; contador[cat]++;
    return s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] || ''; });
  }
  var finalizado = false;
  function respostaVovo(res) {
    var v = { chave: estado.chave && estado.chave.valor, banco: estado.banco && estado.banco.valor, valor: estado.valor && M.formatarReais(estado.valor.valor) };
    if (finalizado) return pega('espera', v);
    if (estado.chave && estado.banco && estado.valor) { finalizado = true; return pega('final', v); }
    if (res.novos.indexOf('chave') >= 0) return estado.banco ? (estado.valor ? pega('final', v) : pega('pedeValor', v)) : pega('pedeBanco', v);
    if (res.novos.indexOf('banco') >= 0 && estado.chave) return pega('pedeValor', v);
    if (res.novos.indexOf('valor') >= 0 && !estado.chave) return pega('pedeChave', v);
    var et = res.r.etapas.map(function (e) { return e.etapa; });
    if (et.indexOf('pedido_pix') >= 0) return pega('pedido_pix', v);
    if (et.indexOf('falso_estorno') >= 0) return pega('falso_estorno', v);
    if (et.indexOf('urgencia') >= 0) return pega('urgencia', v);
    if (res.novos.indexOf('alegado') >= 0 || /\b(al[oô]|boa (tarde|noite)|bom dia|dona dalva|senhora)\b/i.test(res.texto)) return pega('abertura', v);
    return pega('nada', v);
  }
  function addMsg(quem, html, extra) {
    var d = document.createElement('div'); d.className = 'msg ' + quem + (extra ? ' ' + extra : '');
    d.innerHTML = html; $('chat').appendChild(d); $('chat').scrollTop = $('chat').scrollHeight; return d;
  }
  function falar(texto) {
    texto = texto.trim(); if (!texto) return;
    if (!jurado0) jurado0 = performance.now();
    var t = tempoDesperdicado();
    var res = aplicar(texto, t); res.texto = texto;
    var achados = [];
    if (res.r.chave) achados.push('chave ' + res.r.chave.valor);
    if (res.r.banco) achados.push(res.r.banco.valor);
    if (res.r.bancoAlegado) achados.push('banco imitado ' + res.r.bancoAlegado.valor);
    if (res.r.valor) achados.push(M.formatarReais(res.r.valor.valor));
    res.r.etapas.forEach(function (e) { achados.push('etapa ' + e.nome.toLowerCase()); });
    addMsg('golpista', '<span class="quem golpista">Você (golpista)</span>' + esc(texto) + (achados.length ? '<div style="margin-top:6px"><span class="tag motor">motor</span> <small style="color:#8d95ab">' + esc(achados.join(' · ')) + '</small></div>' : ''));
    renderPaineis();
    var dig = addMsg('vovo', '<span class="quem vovo">Vovó Dalva</span> <span class="tag ia">IA</span><br>digitando devagarinho…', 'digitando');
    var resposta = respostaVovo(res);
    setTimeout(function () { dig.classList.remove('digitando'); dig.innerHTML = '<span class="quem vovo">Vovó Dalva</span> <span class="tag ia">IA</span><br>' + esc(resposta); $('chat').scrollTop = $('chat').scrollHeight; }, 700 + Math.min(1200, resposta.length * 12));
  }
  $('form-golpista').addEventListener('submit', function (e) { e.preventDefault(); var c = $('campo-golpista'); falar(c.value); c.value = ''; c.focus(); });
  $('sugestoes').addEventListener('click', function (e) { if (e.target.tagName === 'BUTTON') falar(e.target.textContent); });

  /* ---------------- abas ---------------- */
  function trocar(m) {
    modo = m; estado = novoEstado(); finalizado = false; jurado0 = null; contador = {};
    document.querySelectorAll('.aba').forEach(function (a) { a.classList.toggle('ativa', a.dataset.aba === m); });
    $('modo-ligacao').classList.toggle('oculto', m !== 'ligacao');
    $('modo-golpista').classList.toggle('oculto', m !== 'golpista');
    if (m === 'golpista') {
      pausar(); $('chat').innerHTML = '';
      addMsg('vovo', '<span class="quem vovo">Vovó Dalva</span> <span class="tag ia">IA</span><br>Alôôô? Quem fala?');
      $('relogio-sub').textContent = 'Conta desde a sua primeira fala.';
    } else { $('relogio-sub').textContent = 'Cada segundo com a vovó é um segundo longe de uma vítima real.'; linhaAtual = -2; atualizarLigacao(); }
    renderPaineis();
  }
  document.querySelectorAll('.aba').forEach(function (a) { a.addEventListener('click', function () { trocar(a.dataset.aba); }); });

  /* ---------------- início ---------------- */
  estado = novoEstado();
  renderBloqueio();
  trocar(params.get('modo') === 'golpista' ? 'golpista' : 'ligacao');
  if (params.get('t')) seek(parseFloat(params.get('t')) || 0);
  requestAnimationFrame(tickRelogio);
  window.ISCA = { seek: seek, falar: falar, trocar: trocar, get estado() { return estado; } };
})();
