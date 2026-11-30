import json
from datetime import datetime

import pytest

from rastro.gerador import CHAVE_ISCA, BANCO_ISCA, gerar
from rastro.motor import MAX_NIVEIS, SINAIS, classificar, montar_caso, rastrear


@pytest.fixture(scope="module")
def mundo():
    return gerar()


def cen(mundo, cid):
    return next(c for c in mundo["cenarios"] if c["id"] == cid)


@pytest.fixture(scope="module")
def central(mundo):
    return montar_caso(mundo, cen(mundo, "falsa-central"))


def conta(caso, cid):
    return next(c for c in caso["contas"] if c["id"] == cid)


def test_gerador_e_deterministico():
    assert json.dumps(gerar(), sort_keys=True) == json.dumps(gerar(), sort_keys=True)


def test_dados_sao_sinteticos(mundo):
    for c in mundo["contas"].values():
        assert "sintetico" in c["titular"] or c["id"].startswith(("FC-", "FP-", "FV-"))
        assert c["chave_pix"].endswith(".invalid") or "sintetico" in c["chave_pix"]


def test_pesos_somam_100():
    assert sum(p for p, _ in SINAIS.values()) == 100


def test_falsa_central_comeca_na_chave_da_isca(mundo, central):
    l1 = conta(central, "FC-L1")
    assert l1["nivel"] == 1
    assert l1["chave_pix"] == CHAVE_ISCA
    assert l1["banco"] == BANCO_ISCA
    assert l1["recebido_rastreado"] == 8000.0


def test_dinheiro_e_conservado(mundo, central):
    t = central["totais"]
    total = t["bloqueavel_agora"] + t["em_terceiros_boa_fe"] + t["sacado"] + t["fora_do_alcance"]
    assert total == pytest.approx(8000.0, abs=0.05)


def test_dinheiro_conservado_no_fim_da_simulacao(mundo):
    c = cen(mundo, "falsa-central")
    fim = rastrear(mundo, c["transacao_contestada"], c["fim_simulacao"])
    t = fim["totais"]
    assert t["bloqueavel_agora"] + t["em_terceiros_boa_fe"] + t["sacado"] + t["fora_do_alcance"] == pytest.approx(8000.0, abs=0.05)
    assert t["sacado"] > 0 and t["fora_do_alcance"] > 0


def test_limite_de_cinco_niveis(mundo):
    c = cen(mundo, "falsa-central")
    fim = rastrear(mundo, c["transacao_contestada"], c["fim_simulacao"])
    assert max(x["nivel"] for x in fim["contas"]) <= MAX_NIVEIS
    ids = {x["id"] for x in fim["contas"]}
    assert not ids & {"FC-6A", "FC-6B", "FC-6C"}
    assert any("fora do alcance" in a.get("destino_final", "") for a in fim["arestas"])


def test_motor_nao_ve_o_futuro(mundo, central):
    # na contestacao nenhum saque aconteceu ainda; o motor nao pode usar o que vem depois
    assert central["totais"]["sacado"] == 0
    assert all(s["sinal"] != "saque_em_especie" for c in central["contas"] for s in c["sinais"])


def test_motor_nao_le_o_gabarito(mundo):
    sem = json.loads(json.dumps(mundo))
    for c in sem["contas"].values():
        c["papel_real"] = "?"
    c = cen(sem, "falsa-central")
    assert montar_caso(sem, c)["contas"] == montar_caso(mundo, cen(mundo, "falsa-central"))["contas"]


def test_mulas_detectadas_e_loja_poupada(mundo, central):
    for c in central["contas"]:
        papel = mundo["contas"][c["id"]]["papel_real"]
        if papel == "mula":
            assert c["score"] >= 35, c["id"]
        if papel == "comerciante":
            assert c["terceiro_boa_fe"] and c["prioridade"] == 0
    assert conta(central, "FC-L1")["classificacao"] == "mula provavel"


def test_conta_antiga_alugada_fica_suspeita(central):
    c2 = conta(central, "FC-2C")
    assert c2["classificacao"] == "suspeita"
    assert "conta_nova" not in {s["sinal"] for s in c2["sinais"]}


def test_pontuacao_explicavel(central):
    for c in central["contas"]:
        assert c["score"] == sum(s["peso"] for s in c["sinais"])
        for s in c["sinais"]:
            assert s["evidencia"]


def test_prioridade_ordenada(central):
    ordens = [c for c in central["contas"] if c["ordem_bloqueio"]]
    assert [c["ordem_bloqueio"] for c in ordens] == list(range(1, len(ordens) + 1))
    assert all(a["prioridade"] >= b["prioridade"] for a, b in zip(ordens, ordens[1:]))


def test_relogio_so_cai(central):
    por_conta = {}
    for e in central["relogio"]:
        anterior = por_conta.get(e["conta"], conta(central, e["conta"])["bloqueavel_agora"])
        assert e["bloqueavel"] <= anterior + 1e-9
        por_conta[e["conta"]] = e["bloqueavel"]


def test_dinheiro_proprio_misturado_e_proporcional(central):
    # FC-3B recebeu R$ 200 legitimos antes; a parte rastreada que ele repassa e menor que o valor enviado
    saidas = [a for a in central["arestas"] if a["de"] == "FC-3B"]
    assert all(a["rastreado"] < a["valor"] for a in saidas)


@pytest.mark.parametrize("cid", ["falsa-central", "falso-parente", "falsa-venda"])
def test_todos_os_cenarios(mundo, cid):
    c = montar_caso(mundo, cen(mundo, cid))
    assert c["totais"]["contas_rastreadas"] >= 2
    t = c["totais"]
    assert t["bloqueavel_agora"] + t["em_terceiros_boa_fe"] + t["sacado"] + t["fora_do_alcance"] == pytest.approx(c["cenario"]["valor"], abs=0.05)


def test_classificar():
    assert classificar(60) == "mula provavel"
    assert classificar(35) == "suspeita"
    assert classificar(10) == "baixo risco"


def test_transacao_inexistente(mundo):
    with pytest.raises(ValueError):
        rastrear(mundo, "E2E_NAO_EXISTE", "2026-11-30T18:00:00-03:00")
