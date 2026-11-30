/* Rastro: front estático. Lê o JSON exportado pelo motor determinístico (docs/dados/) e anima o caso. */
(() => {
  const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const brl = (v) => BRL.format(v || 0);
  const $ = (id) => document.getElementById(id);
  const hora = (iso) => { const d = new Date(iso); return fmtHora(d.getTime()); };
  const fmtHora = (ms) => {
    const d = new Date(ms - 3 * 3600e3); // exibe sempre no horário de Brasília (UTC-3)
    return String(d.getUTCHours()).padStart(2, "0") + "h" + String(d.getUTCMinutes()).padStart(2, "0");
  };
  const COLS = 7;
  const NOMES_COL = ["Vítima", "Nível 1", "Nível 2", "Nível 3", "Nível 4", "Nível 5", "Fora do alcance"];
  const DUR_GOLPE = 9000;       // ms reais para reencenar o golpe até a contestação
  const DUR_VIVO = 80000;       // ms reais do relógio depois da contestação (velocidade 1x)

  let S = null;   // estado da simulação
  let cy = null;
  let isca = null;
  let timer = null;

  // ------------------------------------------------------------ Isca
  fetch("isca/chave-capturada.json", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { isca = j; mostrarIsca(); })
    .catch(() => {});

  function mostrarIsca() {
    if (!isca || !isca.chave_pix) return;
    const b = $("isca-banner");
    const veio = new URLSearchParams(location.search).get("cenario");
    b.hidden = false;
    b.innerHTML = `📞 <b>${veio ? "Você veio da Isca." : "A Isca capturou uma chave."}</b> A Vovó Dalva prendeu o golpista na linha e anotou a chave Pix <code>${esc(isca.chave_pix)}</code> (${esc(isca.banco_destino || "")}). O cenário da falsa central começa exatamente nessa conta.`;
  }

  // ------------------------------------------------------------ caixa preta
  fetch("dados/falsa-central.json").then((r) => r.json()).then((c) => {
    $("tabela-pesos").querySelector("tbody").innerHTML = c.pesos
      .map((p) => `<tr><td>${esc(p.descricao)}</td><td class="peso">${p.peso}</td></tr>`).join("") +
      `<tr><td><b>Total possível</b></td><td class="peso">${c.pesos.reduce((a, p) => a + p.peso, 0)}</td></tr>`;
  });

  // ------------------------------------------------------------ botões
  document.querySelectorAll("button[data-cenario]").forEach((b) => b.addEventListener("click", () => { pararAuto(); iniciar(b.dataset.cenario); }));
  $("btn-assistir").onclick = assistir;
  $("btn-pausa").onclick = () => { if (!S) return; S.pausado = !S.pausado; $("btn-pausa").textContent = S.pausado ? "▶ Continuar" : "❚❚ Pausar"; };
  $("btn-vel").onclick = () => { if (!S) return; S.vel = S.vel === 1 ? 2 : S.vel === 2 ? 4 : 1; $("btn-vel").textContent = `Velocidade ${S.vel}x`; };
  $("btn-reiniciar").onclick = () => { pararAuto(); S && iniciar(S.caso.cenario.id); };
  $("btn-todos").onclick = () => { const p = proximoDaFila(); if (p) abrirCaso(p); };
  $("modal-fechar").onclick = fecharModal;
  $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") fecharModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharModal(); });
  window.addEventListener("resize", () => S && posicionar());

  const qs = new URLSearchParams(location.search);
  const inicial = qs.get("cenario");

  // ------------------------------------------------------------ modo apresentação ("assistir em 60s")
  let auto = null;
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  function legenda(html, parar = true) {
    const a = $("apresentacao");
    a.hidden = !html;
    a.innerHTML = html + (parar && html ? '<br><button type="button" id="btn-parar-auto">Parar e investigar eu mesmo</button>' : "");
    const b = $("btn-parar-auto"); if (b) b.onclick = pararAuto;
  }
  function pararAuto() {
    if (!auto) return;
    auto.cancelado = true; auto = null;
    if (S) { S.pausado = false; $("btn-pausa").textContent = "❚❚ Pausar"; }
    legenda("");
  }
  async function assistir() {
    pararAuto();
    const meu = (auto = { cancelado: false });
    const vivo = () => !meu.cancelado && auto === meu;
    await iniciar("falsa-central");
    legenda("<b>1/4 · O golpe.</b> Uma idosa cai na falsa central e faz um Pix de R$ 8.000. Em 28 minutos o dinheiro passa por 11 contas laranja.");
    while (vivo() && S.fase === "golpe") await espera(200);
    if (!vivo()) return;
    S.pausado = true;
    legenda("<b>2/4 · A contestação.</b> O motor determinístico monta o caso: R$ 6.174,66 ainda parados nos níveis 2 a 5. O MED antigo só olharia a 1ª conta, com R$ 153,94.");
    await espera(4500); if (!vivo()) return;
    const p1 = proximoDaFila();
    if (p1) {
      abrirCaso(p1);
      legenda("<b>3/4 · O caso MED.</b> Cada ponto da pontuação aponta para um fato do extrato. A IA só redige. Quem decide é o analista.");
      await espera(6000); if (!vivo()) return;
      bloquear(p1); fecharModal();
    }
    legenda("<b>3/4 · A fila.</b> O analista concorda e bloqueia conta por conta, da que vai sumir primeiro para a última.");
    let p;
    while (vivo() && (p = proximoDaFila())) { await espera(1100); if (!vivo()) return; bloquear(p); }
    if (!vivo()) return;
    legenda("<b>4/4 · O relógio volta a correr.</b> As mulas tentam sacar e encontram o saldo bloqueado. A loja que vendeu de boa-fé nunca entra na fila.");
    S.vel = 4; $("btn-vel").textContent = "Velocidade 4x";
    S.pausado = false;
    while (vivo() && S.fase !== "fim") await espera(250);
    if (!vivo()) return;
    legenda(`<b>Resultado.</b> ${brl(S.recuperado)} de volta para a vítima contra ${brl(153.94)} do MED antigo. Agora clique em qualquer conta do grafo e investigue você mesmo.`, false);
    auto = null;
    $("fim").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  if (qs.has("assistir")) assistir();
  else if (inicial) iniciar(inicial);

  // ------------------------------------------------------------ simulação
  async function iniciar(id) {
    const caso = await fetch(`dados/${id}.json`).then((r) => r.json());
    clearInterval(timer);
    fecharModal();
    $("palco").hidden = false;
    $("fim").hidden = true;
    const t0 = new Date(caso.vitima.quando).getTime() - 60e3;
    const tc = new Date(caso.agora).getTime();
    const tf = new Date(caso.cenario.fim_simulacao).getTime();
    const arestas = caso.arestas.map((a) => ({ ...a, futura: false }))
      .concat(caso.arestas_futuras.map((a) => ({ ...a, futura: true })))
      .sort((a, b) => a.quando.localeCompare(b.quando));
    S = {
      caso, t0, tc, tf, t: t0, fase: "golpe", vel: 1, pausado: false,
      arestas, idx: 0, ev: 0,
      valores: {}, bloqueadas: {}, decididas: {}, perdido: 0, recuperado: 0,
      conta: Object.fromEntries(caso.contas.map((c) => [c.id, c])),
      inicial: caso.totais.bloqueavel_agora,
    };
    $("btn-pausa").textContent = "❚❚ Pausar";
    $("btn-vel").textContent = "Velocidade 1x";
    $("cen-nome").textContent = `${caso.cenario.nome}: ${brl(caso.cenario.valor)}`;
    $("motor-info").innerHTML = "";
    $("fila").innerHTML = '<li class="vazio">A fila aparece quando a vítima contesta o Pix.</li>';
    $("btn-todos").hidden = true;
    $("niveis").style.gridTemplateColumns = `repeat(${COLS},1fr)`;
    $("niveis").innerHTML = NOMES_COL.map((n, i) => `<span class="${i === 6 ? "fora" : "alcance"}">${n}</span>`).join("");
    montarGrafo();
    atualizarPainel();
    fase(`<b>${hora(caso.vitima.quando)}</b> ${esc(caso.cenario.relato)}`);
    setTimeout(() => window.scrollTo({ top: $("palco").getBoundingClientRect().top + window.scrollY - 70, behavior: "auto" }), 60);
    let ultimo = performance.now();
    timer = setInterval(() => {
      const agora = performance.now();
      const dt = agora - ultimo; ultimo = agora;
      if (S.pausado || S.fase === "fim") return;
      if (S.fase === "golpe") {
        S.t = Math.min(S.tc, S.t + dt * (S.tc - S.t0) / DUR_GOLPE);
      } else {
        S.t = Math.min(S.tf, S.t + dt * S.vel * (S.tf - S.tc) / DUR_VIVO);
      }
      passo();
    }, 50);
  }

  function passo() {
    while (S.idx < S.arestas.length && new Date(S.arestas[S.idx].quando).getTime() <= S.t) {
      mostrarAresta(S.arestas[S.idx]);
      S.idx++;
    }
    if (S.fase === "golpe" && S.t >= S.tc) contestacao();
    if (S.fase === "vivo") {
      const rel = S.caso.relogio;
      while (S.ev < rel.length && new Date(rel[S.ev].quando).getTime() <= S.t) {
        const e = rel[S.ev++];
        if (S.bloqueadas[e.conta] !== undefined) continue;
        const antes = S.valores[e.conta] || 0;
        S.valores[e.conta] = e.bloqueavel;
        if (e.bloqueavel < antes) piscarQueda();
        rotular();
      }
      if (S.t >= S.tf) terminar();
    }
    atualizarPainel();
  }

  function mostrarAresta(a) {
    if (a.futura && S.bloqueadas[a.de] !== undefined) return; // conta bloqueada: o dinheiro não sai mais
    const de = a.de, para = a.para || "SAQUE";
    if (a.futura) {
      S.perdido += a.rastreado;
      fase(`<b>${hora(a.quando)}</b> ${esc(de)} ${a.para ? `mandou ${brl(a.rastreado)} para fora do alcance do MED` : `sacou ${brl(a.rastreado)} em espécie`}. Esse dinheiro não volta mais.`);
    } else if (S.fase === "golpe") {
      const n = a.nivel;
      fase(`<b>${hora(a.quando)}</b> ${a.nivel === 1 ? "A vítima faz o Pix" : "O dinheiro pula para o nível " + n}: ${brl(a.rastreado)} de ${esc(de)} para ${esc(para === "SAQUE" ? "saque" : para)}.`);
    }
    garantirNo(para, a);
    if (S.valores[para] === undefined && S.conta[para]) S.valores[para] = 0;
    if (S.conta[para] && !a.futura) S.valores[para] += a.rastreado;
    if (S.conta[de] && !a.futura) S.valores[de] = Math.max(0, (S.valores[de] || 0) - a.rastreado);
    const id = "e" + a.tx;
    if (!cy.getElementById(id).length) {
      const el = cy.add({ group: "edges", data: { id, source: de, target: para, label: brl(a.rastreado), w: Math.max(1.5, Math.sqrt(a.rastreado) / 9) }, classes: a.futura ? "perda novo" : "novo" });
      cy.getElementById(para).addClass("flash");
      setTimeout(() => { el.removeClass("novo"); cy.getElementById(para).removeClass("flash"); }, 1100);
    }
    rotular();
  }

  function contestacao() {
    S.fase = "vivo";
    const c = S.caso;
    // o motor montou o caso com dados só até este instante
    S.valores = Object.fromEntries(c.contas.map((x) => [x.id, x.bloqueavel_agora]));
    c.contas.forEach((x) => cy.getElementById(x.id).removeClass("neutro").addClass(classe(x)));
    const mulas = c.contas.filter((x) => x.classificacao === "mula provável").length;
    $("motor-info").innerHTML = `Motor determinístico: <b>${c.totais.contas_rastreadas} contas</b> em <b>${c.totais.niveis_atingidos} níveis</b>, ${mulas} mulas prováveis, entre ${c.universo.transacoes} transações sintéticas.`;
    fase(`<b>${hora(c.agora)}</b> A vítima contesta o Pix no app. O Rastro monta o caso no formato do MED 2.0. Cada minuto conta: as mulas vão sacar.`);
    montarFila();
    $("btn-todos").hidden = false;
    rotular();
  }

  function terminar() {
    S.fase = "fim";
    const c = S.caso;
    const l1 = c.contas.find((x) => x.nivel === 1);
    const resta = bloqueavelAtual();
    const f = $("fim");
    f.hidden = false;
    f.innerHTML = `<h2>${S.recuperado > 0 ? `O analista recuperou ${brl(S.recuperado)} para a vítima.` : "Ninguém bloqueou nada. O dinheiro foi embora."}</h2>
      <p>Relógio simulado até ${hora(c.cenario.fim_simulacao)}. Depois do 5º nível o MED não alcança mais o dinheiro.</p>
      <div class="cmp">
        <div><small>Com o Rastro e o analista</small><b style="color:var(--blq)">${brl(S.recuperado)}</b></div>
        <div><small>MED antigo, só a 1ª conta</small><b>${brl(l1 ? l1.bloqueavel_agora : 0)}</b></div>
        <div><small>Ainda parado e bloqueável</small><b style="color:var(--ouro)">${brl(resta)}</b></div>
        <div><small>Perdido em saque ou nível 6</small><b style="color:#a3b1cc">${brl(S.perdido)}</b></div>
      </div>`;
    fase(`<b>${hora(c.cenario.fim_simulacao)}</b> Fim da simulação. Você ainda pode bloquear o que restou parado.`);
  }

  // ------------------------------------------------------------ grafo
  function montarGrafo() {
    if (cy) cy.destroy();
    cy = cytoscape({
      container: $("grafo"),
      userZoomingEnabled: false, userPanningEnabled: false, boxSelectionEnabled: false, autoungrabify: true,
      style: [
        { selector: "node", style: {
          "background-color": "#5b6b8f", label: "data(label)", color: "#e7ecf7", "font-size": 10, "font-family": "Inter",
          "text-wrap": "wrap", "text-valign": "bottom", "text-margin-y": 6, width: "data(tam)", height: "data(tam)",
          "border-width": 2, "border-color": "#0f1628", "text-outline-color": "#0f1628", "text-outline-width": 2,
          "transition-property": "background-color, border-color, width, height", "transition-duration": "400ms" } },
        { selector: "node.vit", style: { "background-color": "#a78bfa" } },
        { selector: "node.mula", style: { "background-color": "#ff3b5c", "border-color": "#ff9aab", "border-width": 3 } },
        { selector: "node.susp", style: { "background-color": "#ffb020", "border-color": "#ffd98a", "border-width": 3 } },
        { selector: "node.baixa", style: { "background-color": "#3b82f6" } },
        { selector: "node.boa", style: { "background-color": "#2dd4bf", shape: "round-rectangle" } },
        { selector: "node.sink", style: { "background-color": "#334155", shape: "diamond", color: "#cbd5e1" } },
        { selector: "node.fora", style: { "background-color": "#475569", "border-color": "#ff8197", "border-style": "dashed", "border-width": 2 } },
        { selector: "node.blq", style: { "background-color": "#22c55e", "border-color": "#bbf7d0", "border-width": 5, shape: "round-octagon" } },
        { selector: "node.flash", style: { "border-color": "#ffd166", "border-width": 8 } },
        { selector: "node.sel", style: { "overlay-color": "#ffd166", "overlay-opacity": 0.18, "overlay-padding": 8 } },
        { selector: "edge", style: {
          width: "data(w)", "line-color": "#3a4f80", "target-arrow-color": "#3a4f80", "target-arrow-shape": "triangle",
          "curve-style": "bezier", label: "data(label)", "font-size": 9, color: "#93a0bd", "text-rotation": "autorotate",
          "text-background-color": "#0f1628", "text-background-opacity": 1, "text-background-padding": 2,
          "transition-property": "line-color, width", "transition-duration": "600ms" } },
        { selector: "edge.novo", style: { "line-color": "#ffd166", "target-arrow-color": "#ffd166", width: 7 } },
        { selector: "edge.perda", style: { "line-color": "#64748b", "target-arrow-color": "#64748b", "line-style": "dashed" } },
      ],
      elements: [],
    });
    const v = S.caso.vitima;
    cy.add({ group: "nodes", data: { id: v.id, label: "Vítima\n" + v.titular.split(" (")[0], tam: 42, col: 0 }, classes: "vit" });
    cy.on("tap", "node", (e) => { const id = e.target.id(); if (S.conta[id]) abrirCaso(id); });
    posicionar();
  }

  function garantirNo(id, a) {
    if (cy.getElementById(id).length) return;
    let col, cls = "neutro", tam = 30;
    if (id === "SAQUE") { col = 6; cls = "sink"; tam = 34; }
    else if (S.conta[id]) { col = S.conta[id].nivel; tam = 22 + Math.sqrt(S.conta[id].recebido_rastreado) / 3.2; }
    else { col = 6; cls = "fora"; tam = 22; }
    cy.add({ group: "nodes", data: { id, label: id, tam, col }, classes: cls });
    posicionar();
  }

  function posicionar() {
    const el = $("grafo"); const W = el.clientWidth, H = el.clientHeight;
    const cols = {};
    cy.nodes().forEach((n) => { (cols[n.data("col")] = cols[n.data("col")] || []).push(n); });
    Object.entries(cols).forEach(([c, ns]) => {
      ns.sort((a, b) => (a.id() === "SAQUE") - (b.id() === "SAQUE") || a.id().localeCompare(b.id()));
      ns.forEach((n, i) => n.position({ x: (Number(c) + 0.5) * W / COLS, y: (i + 1) * H / (ns.length + 1) - 10 }));
    });
    cy.resize(); cy.zoom(1); cy.pan({ x: 0, y: 0 });
  }

  function classe(c) {
    if (S.bloqueadas[c.id] !== undefined) return "blq";
    if (c.terceiro_boa_fe) return "boa";
    if (c.classificacao === "mula provável") return "mula";
    if (c.classificacao === "suspeita") return "susp";
    return "baixa";
  }

  function rotular() {
    cy.nodes().forEach((n) => {
      const c = S.conta[n.id()];
      if (!c) return;
      const v = S.valores[n.id()] || 0;
      const extra = S.fase === "golpe" ? brl(v) : S.bloqueadas[c.id] !== undefined ? "🔒 " + brl(S.bloqueadas[c.id]) : `${brl(v)} · ${c.score}`;
      n.data("label", `${c.id}\n${extra}`);
    });
  }

  // ------------------------------------------------------------ painel
  function bloqueavelAtual() {
    if (!S || S.fase === "golpe") return 0;
    return S.caso.contas.reduce((s, c) => s + (c.terceiro_boa_fe || S.bloqueadas[c.id] !== undefined ? 0 : (S.valores[c.id] || 0)), 0);
  }

  function atualizarPainel() {
    if (S.fase !== "golpe") $("btn-todos").hidden = !proximoDaFila();
    $("relogio").textContent = fmtHora(S.t);
    const min = Math.round((S.t - S.tc) / 60e3);
    $("relogio-sub").textContent = S.fase === "golpe" ? "reencenando o golpe" : `contestação + ${min} min${S.fase === "fim" ? " (fim)" : ""}`;
    const b = bloqueavelAtual();
    $("bloqueavel").textContent = S.fase === "golpe" ? "aguardando contestação" : brl(b);
    $("bloqueavel").style.fontSize = S.fase === "golpe" ? "20px" : "";
    $("barra-bloq").style.width = (S.fase === "golpe" ? 100 : (100 * b / Math.max(1, S.inicial))) + "%";
    $("recuperado").textContent = brl(S.recuperado);
    $("perdido").textContent = brl(S.perdido);
    if (S.fase !== "golpe") atualizarFila();
  }

  function piscarQueda() {
    const e = $("bloqueavel"); e.classList.add("caiu"); setTimeout(() => e.classList.remove("caiu"), 900);
  }

  function filaOrdenada() {
    const c = S.caso.contas;
    return c.filter((x) => x.ordem_bloqueio).sort((a, b) => a.ordem_bloqueio - b.ordem_bloqueio)
      .concat(c.filter((x) => !x.ordem_bloqueio));
  }

  function montarFila() {
    $("fila").innerHTML = filaOrdenada().map((c) => `<li data-id="${c.id}"><span class="n">${c.ordem_bloqueio || "·"}</span>
      <span>${c.id} <span class="tag">nível ${c.nivel} · ${c.terceiro_boa_fe ? "boa-fé, não bloquear" : c.classificacao + " " + c.score}</span></span>
      <span class="v"></span></li>`).join("");
    $("fila").querySelectorAll("li").forEach((li) => {
      li.tabIndex = 0; li.setAttribute("role", "button");
      li.onclick = () => abrirCaso(li.dataset.id);
      li.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirCaso(li.dataset.id); } };
    });
    atualizarFila();
  }

  function atualizarFila() {
    $("fila").querySelectorAll("li[data-id]").forEach((li) => {
      const id = li.dataset.id, c = S.conta[id];
      const blq = S.bloqueadas[id] !== undefined;
      li.classList.toggle("bloqueada", blq);
      li.classList.toggle("perdida", !blq && !c.terceiro_boa_fe && c.ordem_bloqueio && (S.valores[id] || 0) < 1);
      li.querySelector(".v").textContent = blq ? "🔒 " + brl(S.bloqueadas[id]) : brl(S.valores[id] || 0);
    });
  }

  function proximoDaFila() {
    return filaOrdenada().map((c) => c.id).find((id) => S.bloqueadas[id] === undefined && !S.decididas[id] && (S.valores[id] || 0) >= 1 && S.conta[id].ordem_bloqueio);
  }

  // ------------------------------------------------------------ caso MED
  function abrirCaso(id) {
    const c = S.conta[id];
    if (!c) return;
    cy.nodes().removeClass("sel"); cy.getElementById(id).addClass("sel");
    if (S.fase === "golpe") {
      toast("Aguarde a vítima contestar o Pix. O motor só monta o caso com o que aconteceu até a contestação.");
      return;
    }
    const cor = c.terceiro_boa_fe ? "#2dd4bf" : c.score >= 60 ? "#ff3b5c" : c.score >= 35 ? "#ffb020" : "#3b82f6";
    const ia = S.caso.analises_ia[id];
    const v = S.valores[id] || 0;
    const proto = `RST-${S.caso.agora.slice(0, 10).replace(/-/g, "")}-${String(Object.keys(S.conta).indexOf(id) + 1).padStart(4, "0")}`;
    const sinais = c.sinais.length ? c.sinais.map((s) => `<div class="sinal"><span class="p">+${s.peso}</span><div>${esc(s.descricao)}<br><small>evidência: ${esc(s.evidencia)}</small></div></div>`).join("")
      : '<div class="sinal" style="border-left-color:#2dd4bf"><span class="p">0</span><div>Nenhum sinal de mula encontrado.</div></div>';
    const texto = ia
      ? `<div class="ia"><h4>Análise redigida pela IA · ${esc(ia.titulo)}</h4>${ia.texto.map((p) => `<p>${esc(p)}</p>`).join("")}</div>`
      : `<div class="ia auto"><h4>Resumo automático do motor (sem texto da IA)</h4><p>Conta no nível ${c.nivel}, recebeu ${brl(c.recebido_rastreado)} rastreados às ${hora(c.primeira_entrada)}. Pontuação ${c.score} de 100 (${c.classificacao}). Recomendação: ${esc(c.recomendacao)}.</p></div>`;
    let acoes;
    if (S.bloqueadas[id] !== undefined) acoes = `<button class="feito" disabled>🔒 Bloqueada: ${brl(S.bloqueadas[id])} recuperados</button>`;
    else if (c.terceiro_boa_fe) acoes = S.decididas[id] ? '<button class="feito" disabled>Decidido: não bloquear</button>' : `<button class="sim" id="ac-sim">Concordo, não bloquear</button><button class="nao" id="ac-nao">Fechar</button>`;
    else if (v < 1) acoes = `<button class="feito" disabled>Sem saldo rastreado para bloquear</button>`;
    else acoes = `<button class="sim" id="ac-sim">Concordo, bloquear ${brl(v)}</button><button class="nao" id="ac-nao">Não concordo</button>`;
    $("modal-corpo").innerHTML = `
      <div class="med-topo"><div>
        <div class="proto">Caso MED 2.0 · ${proto} · dados sintéticos</div>
        <h2>${esc(c.id)} · ${esc(c.titular)}</h2>
        <div class="proto">${esc(c.banco)} · chave ${esc(c.chave_pix)}</div>
        <div class="proto">Tipificação: fui enganado por um golpista e realizei uma transação</div>
      </div>
      <div class="score" style="background:${cor}22;border:3px solid ${cor};color:${cor}"><div>${c.score}<small>de 100</small></div></div></div>
      <div class="selo"><span class="m">números do motor determinístico</span><span class="i">texto da IA</span><span class="a">decisão do analista</span></div>
      <div class="kv">
        <div><small>nível</small><b>${c.nivel} de 5</b></div>
        <div><small>recebido rastreado</small><b>${brl(c.recebido_rastreado)}</b></div>
        <div><small>bloqueável agora</small><b style="color:var(--ouro)">${brl(S.bloqueadas[id] ?? v)}</b></div>
        <div><small>classificação</small><b>${c.terceiro_boa_fe ? "boa-fé" : esc(c.classificacao)}</b></div>
      </div>
      <h4 style="margin:12px 0 4px;color:var(--sub);font-size:12px;text-transform:uppercase;letter-spacing:1px">Sinais que somaram a pontuação</h4>
      <div class="sinais">${sinais}</div>
      ${texto}
      <div class="acoes">${acoes}</div>
      <p class="nota">Se a devolução for procedente, o MED 2.0 prevê o dinheiro de volta à vítima em até 11 dias após a contestação.</p>`;
    $("modal").hidden = false;
    ultimoFoco = document.activeElement;
    $("modal").querySelector(".modal-caixa").focus({ preventScroll: true });
    const sim = $("ac-sim"), nao = $("ac-nao");
    if (sim) sim.onclick = () => { c.terceiro_boa_fe ? (S.decididas[id] = true) : bloquear(id); fecharModal(); };
    if (nao) nao.onclick = () => { S.decididas[id] = true; fecharModal(); };
  }

  function bloquear(id) {
    const v = S.valores[id] || 0;
    S.bloqueadas[id] = v;
    S.recuperado += v;
    S.valores[id] = 0;
    cy.getElementById(id).removeClass("mula susp baixa neutro").addClass("blq");
    rotular();
    atualizarPainel();
    toast(`🔒 ${brl(v)} bloqueados cautelarmente em ${id}. Recuperado até agora: ${brl(S.recuperado)}.`);
  }

  let ultimoFoco = null;
  function fecharModal() {
    const aberto = !$("modal").hidden;
    $("modal").hidden = true; cy && cy.nodes().removeClass("sel");
    if (aberto && !auto && ultimoFoco && ultimoFoco.focus) ultimoFoco.focus({ preventScroll: true });
  }
  function fase(html) { $("fase").innerHTML = html; }
  function toast(msg) {
    const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  // gancho para testes e gravação de capturas
  window.rastro = { estado: () => S, bloquear, abrirCaso, iniciar, assistir };
})();
