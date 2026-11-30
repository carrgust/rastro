"""Motor deterministico do Rastro, em Python puro (sem dependencias).

1. Busca temporal no grafo de transacoes a partir do Pix contestado, ate 5 niveis (limite do MED 2.0).
2. Atribuicao proporcional: quando uma conta mistura dinheiro do golpe com dinheiro proprio,
   cada saida carrega a mesma proporcao de dinheiro rastreado que havia no saldo.
3. Pontuacao de mula explicavel: soma de sinais com pesos publicos. Nada de caixa preta.
4. Saldo ainda bloqueavel por conta e prioridade de bloqueio.

Valores internos em centavos inteiros, para o resultado ser exatamente reproduzivel.
"""
from __future__ import annotations

from datetime import datetime, timedelta

MAX_NIVEIS = 5

# sinal: (peso, descricao publica)
SINAIS = {
    "conta_nova":          (20, "Conta aberta há menos de 90 dias quando recebeu o dinheiro"),
    "repasse_rapido":      (20, "Repassou 80% ou mais do valor rastreado em até 30 minutos"),
    "origem_suspeita":     (15, "Recebeu o dinheiro rastreado de uma conta já classificada como mula provável"),
    "historico_ralo":      (15, "Menos de 5 transações nos 30 dias anteriores"),
    "pulverizacao":        (10, "Espalhou o dinheiro para 3 ou mais contas em até 60 minutos"),
    "saque_em_especie":    (10, "Sacou em espécie até 24 horas depois de receber"),
    "renda_incompativel":  (10, "Recebeu em 24 horas mais que a renda mensal declarada"),
}
FAIXAS = [(60, "mula provável"), (35, "suspeita"), (0, "baixo risco")]


def _t(s: str) -> datetime:
    return datetime.fromisoformat(s)


def _c(v: float) -> int:
    return int(round(v * 100))


def classificar(score: int) -> str:
    for limite, nome in FAIXAS:
        if score >= limite:
            return nome
    return "baixo risco"


def _propagar(mundo: dict, tx_id: str, ate: datetime, max_niveis: int, registrar=None):
    """Percorre as transacoes em ordem temporal e segue o dinheiro rastreado.

    Retorna o estado da busca. `registrar(tx, conta, bloqueavel_centavos)` e chamado
    sempre que o dinheiro rastreado de uma conta muda (usado na simulacao do relogio).
    """
    contas = mundo["contas"]
    saldo = {cid: _c(c["saldo_inicial"]) for cid, c in contas.items()}
    rast = {}          # centavos rastreados parados em cada conta
    nivel = {}         # nivel do MED de cada conta
    recebido = {}      # centavos rastreados recebidos
    primeira = {}      # quando a conta recebeu dinheiro rastreado pela primeira vez
    arestas = []
    sacado = 0
    fora = 0
    iniciado = False
    for tx in mundo["transacoes"]:
        quando = _t(tx["quando"])
        if quando > ate:
            break
        o, d, v = tx["origem"], tx["destino"], _c(tx["valor"])
        if tx["id"] == tx_id:
            iniciado = True
            nivel[d] = 1
            rast[d] = rast.get(d, 0) + v
            recebido[d] = recebido.get(d, 0) + v
            primeira.setdefault(d, tx["quando"])
            arestas.append({"tx": tx["id"], "de": o, "para": d, "valor": tx["valor"], "rastreado": v / 100,
                            "quando": tx["quando"], "nivel": 1, "tipo": tx["tipo"]})
            if registrar:
                registrar(tx, d, rast[d])
        elif iniciado and rast.get(o, 0) > 0:
            base = max(saldo[o], rast[o])
            parte = min(rast[o], (v * rast[o] + base // 2) // base)
            rast[o] -= parte
            n = nivel[o] + 1
            aresta = {"tx": tx["id"], "de": o, "para": d, "valor": tx["valor"], "rastreado": parte / 100,
                      "quando": tx["quando"], "nivel": n, "tipo": tx["tipo"]}
            if tx["tipo"] == "saque" or d is None:
                sacado += parte
                aresta["para"] = None
                aresta["destino_final"] = "saque em espécie"
            elif n > max_niveis:
                fora += parte
                aresta["destino_final"] = "fora do alcance do MED (nível 6 ou mais)"
            else:
                nivel[d] = min(nivel.get(d, n), n)
                rast[d] = rast.get(d, 0) + parte
                recebido[d] = recebido.get(d, 0) + parte
                primeira.setdefault(d, tx["quando"])
                if registrar:
                    registrar(tx, d, rast[d])
            arestas.append(aresta)
            if registrar:
                registrar(tx, o, rast[o])
        saldo[o] = saldo.get(o, 0) - v if o else 0
        if d:
            saldo[d] = saldo.get(d, 0) + v
    if not iniciado:
        raise ValueError(f"transacao contestada {tx_id} nao encontrada ate {ate.isoformat()}")
    return {"rast": rast, "nivel": nivel, "recebido": recebido, "primeira": primeira,
            "arestas": arestas, "sacado": sacado, "fora": fora}


def sinais_da_conta(mundo: dict, cid: str, desde: str, ate: datetime, recebido_rastreado: int) -> list[dict]:
    """Calcula os sinais de mula de uma conta com dados ate o instante `ate`."""
    conta = mundo["contas"][cid]
    t0 = _t(desde)
    txs = [t for t in mundo["transacoes"] if _t(t["quando"]) <= ate and cid in (t["origem"], t["destino"])]
    saidas = [t for t in txs if t["origem"] == cid and _t(t["quando"]) >= t0]
    out = []

    idade = (t0 - _t(conta["aberta_em"])).days
    if idade < 90:
        out.append(("conta_nova", f"conta com {idade} dias"))

    janela30 = sum(_c(t["valor"]) for t in saidas if _t(t["quando"]) <= t0 + timedelta(minutes=30))
    if recebido_rastreado > 0 and janela30 >= 0.8 * recebido_rastreado:
        ultimo = max((_t(t["quando"]) for t in saidas if _t(t["quando"]) <= t0 + timedelta(minutes=30)), default=t0)
        minutos = int((ultimo - t0).total_seconds() // 60)
        out.append(("repasse_rapido", f"repassou {min(100, round(100 * janela30 / recebido_rastreado))}% em {minutos} min"))

    destinos = {t["destino"] for t in saidas if t["destino"] and _t(t["quando"]) <= t0 + timedelta(minutes=60)}
    if len(destinos) >= 3:
        out.append(("pulverizacao", f"{len(destinos)} contas diferentes em até 60 min"))

    antes = [t for t in txs if t0 - timedelta(days=30) <= _t(t["quando"]) < t0]
    if len(antes) < 5:
        out.append(("historico_ralo", f"{len(antes)} transações nos 30 dias anteriores"))

    saques = [t for t in saidas if t["tipo"] == "saque" and _t(t["quando"]) <= t0 + timedelta(hours=24)]
    if saques:
        out.append(("saque_em_especie", f"sacou R$ {sum(t['valor'] for t in saques):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")))

    entradas24 = sum(_c(t["valor"]) for t in txs if t["destino"] == cid and abs((_t(t["quando"]) - t0).total_seconds()) <= 86400)
    if entradas24 > _c(conta["renda_mensal_declarada"]):
        x = entradas24 / _c(conta["renda_mensal_declarada"])
        out.append(("renda_incompativel", f"recebeu {x:.1f}x a renda mensal declarada em 24 h".replace(".", ",")))

    return [{"sinal": s, "peso": SINAIS[s][0], "descricao": SINAIS[s][1], "evidencia": ev} for s, ev in out]


def eh_terceiro_boa_fe(mundo: dict, cid: str, score: int, ate: datetime) -> bool:
    """Comercio antigo com movimento alto e sem sinais fortes: provavel terceiro de boa-fe."""
    c = mundo["contas"][cid]
    if c["tipo"] != "PJ" or score >= 35:
        return False
    idade = (ate - _t(c["aberta_em"])).days
    movimento = sum(1 for t in mundo["transacoes"] if t["destino"] == cid and _t(t["quando"]) <= ate)
    return idade > 365 and movimento >= 30


def rastrear(mundo: dict, tx_id: str, agora: str, max_niveis: int = MAX_NIVEIS) -> dict:
    """Monta o caso no instante `agora` (momento da contestacao). So usa dados ate esse instante."""
    ate = _t(agora)
    est = _propagar(mundo, tx_id, ate, max_niveis)
    contas = []
    score_de = {}
    remetentes = {}
    for a in est["arestas"]:
        if a["para"] in est["nivel"] and a["rastreado"] > 0:
            remetentes.setdefault(a["para"], set()).add(a["de"])
    for cid, n in sorted(est["nivel"].items(), key=lambda kv: (kv[1], kv[0])):
        rec = est["recebido"][cid]
        sinais = sinais_da_conta(mundo, cid, est["primeira"][cid], ate, rec)
        fortes = sorted(r for r in remetentes.get(cid, ()) if score_de.get(r, 0) >= 60)
        if fortes:
            sinais.append({"sinal": "origem_suspeita", "peso": SINAIS["origem_suspeita"][0],
                           "descricao": SINAIS["origem_suspeita"][1], "evidencia": "recebeu de " + ", ".join(fortes)})
        score = sum(s["peso"] for s in sinais)
        score_de[cid] = score
        bloq = est["rast"].get(cid, 0)
        boa_fe = eh_terceiro_boa_fe(mundo, cid, score, ate)
        repasse = any(s["sinal"] == "repasse_rapido" for s in sinais)
        if boa_fe:
            rec_txt, prioridade = "não bloquear: provável terceiro de boa-fé; pedir à instituição os dados da venda", 0.0
        elif bloq == 0:
            rec_txt, prioridade = "sem saldo rastreado: incluir no relatório e seguir as saídas", 0.0
        else:
            prioridade = round(bloq / 100 * score / 100 * (1.5 if repasse else 1.0), 2)
            if score >= 60:
                rec_txt = "bloqueio cautelar imediato do saldo rastreado"
            elif score >= 35:
                rec_txt = "bloqueio cautelar com análise reforçada"
            else:
                rec_txt = "monitorar; bloqueio só com evidência adicional"
        c = mundo["contas"][cid]
        contas.append({
            "id": cid, "titular": c["titular"], "banco": c["banco"], "chave_pix": c["chave_pix"], "tipo": c["tipo"],
            "nivel": n, "primeira_entrada": est["primeira"][cid],
            "recebido_rastreado": rec / 100, "bloqueavel_agora": bloq / 100,
            "score": score, "classificacao": classificar(score), "sinais": sinais,
            "terceiro_boa_fe": boa_fe, "recomendacao": rec_txt, "prioridade": prioridade,
        })
    contas.sort(key=lambda x: (-x["prioridade"], x["nivel"], x["id"]))
    for i, c in enumerate(contas, 1):
        c["ordem_bloqueio"] = i if c["prioridade"] > 0 else None
    bloqueavel = sum(c["bloqueavel_agora"] for c in contas if not c["terceiro_boa_fe"])
    return {
        "transacao_contestada": tx_id, "agora": agora, "max_niveis": max_niveis,
        "contas": contas, "arestas": est["arestas"],
        "totais": {
            "bloqueavel_agora": round(bloqueavel, 2),
            "sacado": est["sacado"] / 100,
            "fora_do_alcance": est["fora"] / 100,
            "em_terceiros_boa_fe": round(sum(c["bloqueavel_agora"] for c in contas if c["terceiro_boa_fe"]), 2),
            "contas_rastreadas": len(contas),
            "niveis_atingidos": max(est["nivel"].values()),
        },
    }


def simular_relogio(mundo: dict, tx_id: str, desde: str, ate: str, max_niveis: int = MAX_NIVEIS) -> list[dict]:
    """O que acontece se ninguem bloquear: eventos de queda do saldo rastreado depois da contestacao."""
    eventos = []
    t_desde = _t(desde)

    def registrar(tx, conta, centavos):
        if _t(tx["quando"]) > t_desde:
            eventos.append({"quando": tx["quando"], "tx": tx["id"], "conta": conta, "bloqueavel": centavos / 100,
                            "tipo": tx["tipo"]})

    _propagar(mundo, tx_id, _t(ate), max_niveis, registrar)
    return eventos


def montar_caso(mundo: dict, cenario: dict) -> dict:
    """Pacote completo exportado para o front: caso no momento da contestacao e relogio simulado."""
    caso = rastrear(mundo, cenario["transacao_contestada"], cenario["contestada_em"])
    completo = _propagar(mundo, cenario["transacao_contestada"], _t(cenario["fim_simulacao"]), MAX_NIVEIS)
    caso["relogio"] = simular_relogio(mundo, cenario["transacao_contestada"], cenario["contestada_em"], cenario["fim_simulacao"])
    caso["arestas_futuras"] = [a for a in completo["arestas"] if a["quando"] > cenario["contestada_em"]]
    caso["cenario"] = {k: cenario[k] for k in ("id", "nome", "valor", "relato", "contestada_em", "fim_simulacao")}
    caso["pesos"] = [{"sinal": k, "peso": p, "descricao": d} for k, (p, d) in SINAIS.items()]
    caso["faixas"] = [{"a_partir_de": a, "classificacao": n} for a, n in FAIXAS]
    return caso
