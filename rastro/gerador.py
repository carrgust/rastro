"""Gerador de transacoes Pix 100% sinteticas.

Nenhum dado real e usado. Nomes, chaves, bancos e valores sao inventados.
Chaves usam o dominio reservado .invalid (RFC 2606) para nunca apontar para ninguem.

Tres tipologias publicas de golpe:
  falsa central  : a vitima recebe ligacao de "central de seguranca" e transfere para "conta segura"
  falso parente  : "mae, troquei de numero", pedido urgente de dinheiro
  falsa venda    : anuncio falso em marketplace, pagamento por Pix a vendedor inexistente

Contas laranja seguem sinais publicos: conta nova, entra e sai rapido, saque ou pulverizacao.
Elas ficam misturadas a contas legitimas com movimento normal de 30 dias.
"""
from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone

BRT = timezone(timedelta(hours=-3))
BASE = datetime(2026, 11, 30, 14, 0, tzinfo=BRT)  # dia do golpe, 14h00 (horario de Brasilia)

CHAVE_ISCA = "golpe.central@exemplo.invalid"
BANCO_ISCA = "Banco Exemplo S.A."

BANCOS = [
    "Banco Exemplo S.A.", "Banco Ficticio Digital", "Cooperativa Modelo de Credito",
    "Banco Simulado do Sul", "Instituicao de Pagamento Teste", "Banco Amostra S.A.",
]
PRENOMES = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Fabio", "Gisele", "Heitor", "Iara", "Joao",
            "Kelly", "Lucas", "Marta", "Nilo", "Olga", "Paulo", "Rita", "Sergio", "Tania", "Vitor"]
SOBRENOMES = ["Silva", "Souza", "Lima", "Costa", "Rocha", "Alves", "Pereira", "Ramos", "Dias", "Moura"]


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


class Mundo:
    """Acumula contas e transacoes sinteticas de forma deterministica (semente fixa)."""

    def __init__(self, semente: int = 2026):
        self.rng = random.Random(semente)
        self.contas: dict[str, dict] = {}
        self.transacoes: list[dict] = []
        self._seq = 0

    # contas
    def conta(self, cid, titular, banco, idade_dias, renda, saldo, papel, chave=None, tipo="PF"):
        self.contas[cid] = {
            "id": cid,
            "titular": titular,
            "tipo": tipo,
            "banco": banco,
            "chave_pix": chave or f"{cid.lower()}@exemplo.invalid",
            "aberta_em": _iso(BASE - timedelta(days=idade_dias)),
            "renda_mensal_declarada": renda,
            "saldo_inicial": saldo,
            "papel_real": papel,  # gabarito sintetico; o motor NAO le este campo
        }
        return cid

    def nome(self):
        return f"{self.rng.choice(PRENOMES)} {self.rng.choice(SOBRENOMES)} (sintético)"

    # transacoes
    def tx(self, origem, destino, valor, quando: datetime, tipo="pix", cenario=None):
        self._seq += 1
        t = {
            "id": f"E2E{quando.strftime('%Y%m%d%H%M%S')}{self._seq:05d}",
            "origem": origem,
            "destino": destino,  # None quando e saque em especie
            "valor": round(float(valor), 2),
            "quando": _iso(quando),
            "tipo": tipo,
        }
        if cenario:
            t["cenario"] = cenario
        self.transacoes.append(t)
        return t["id"]


def _ruido_legitimo(m: Mundo, n_contas=70, n_tx=900):
    """Contas legitimas com 30 dias de movimento comum: salario, mercado, aluguel, transferencias."""
    legit = []
    for i in range(n_contas):
        cid = m.conta(f"LEG{i:03d}", m.nome(), m.rng.choice(BANCOS), m.rng.randint(400, 6000),
                      m.rng.choice([1800, 2600, 3500, 5200, 8000, 12000]),
                      round(m.rng.uniform(1500, 9000), 2), "legitima")
        legit.append(cid)
    comercios = []
    for nome in ["Mercado Bom Preco (sintético)", "Farmacia Saude Ja (sintético)", "Posto Via Norte (sintético)",
                 "Eletro Centro Celulares (sintético)", "Padaria Trigo Fino (sintético)"]:
        cid = m.conta(f"PJ{len(comercios):02d}", nome, m.rng.choice(BANCOS), m.rng.randint(1500, 7000),
                      90000, round(m.rng.uniform(20000, 60000), 2), "comerciante", tipo="PJ")
        comercios.append(cid)
    for _ in range(n_tx):
        quando = BASE - timedelta(days=30) + timedelta(minutes=m.rng.randint(0, 30 * 24 * 60 + 300))
        origem = m.rng.choice(legit)
        destino = m.rng.choice(comercios) if m.rng.random() < 0.6 else m.rng.choice(legit)
        if destino == origem:
            continue
        valor = round(m.rng.choice([m.rng.uniform(8, 120), m.rng.uniform(50, 400)]), 2)
        m.tx(origem, destino, valor, quando)
    return legit, comercios


def _falsa_central(m: Mundo, legit, comercios):
    c = "falsa-central"
    t = lambda minutos: BASE + timedelta(minutes=minutos)
    eletro = "PJ03"
    v = m.conta("VIT-FC", "Maria das Dores (sintético), 71 anos", "Cooperativa Modelo de Credito", 14 * 365, 3100, 11250.0, "vitima")
    l1 = m.conta("FC-L1", "Rafael T. (sintético)", BANCO_ISCA, 9, 1412, 35.0, "mula", chave=CHAVE_ISCA)
    a2 = m.conta("FC-2A", m.nome(), "Banco Ficticio Digital", 21, 1412, 12.0, "mula")
    b2 = m.conta("FC-2B", m.nome(), "Instituicao de Pagamento Teste", 33, 1600, 48.0, "mula")
    c2 = m.conta("FC-2C", "Joana P. (sintético), conta aberta ha 4 anos", "Banco Simulado do Sul", 4 * 365, 2100, 61.0, "mula_alugada")
    a3 = m.conta("FC-3A", m.nome(), "Banco Amostra S.A.", 12, 1412, 9.0, "mula")
    b3 = m.conta("FC-3B", m.nome(), "Banco Ficticio Digital", 6, 1412, 20.0, "mula")
    a4 = m.conta("FC-4A", m.nome(), "Instituicao de Pagamento Teste", 15, 1412, 5.0, "mula")
    b4 = m.conta("FC-4B", m.nome(), "Banco Simulado do Sul", 40, 1800, 30.0, "mula")
    c4 = m.conta("FC-4C", m.nome(), "Banco Exemplo S.A.", 3, 1412, 0.0, "mula")
    a5 = m.conta("FC-5A", m.nome(), "Banco Amostra S.A.", 8, 1412, 14.0, "mula")
    b5 = m.conta("FC-5B", m.nome(), "Banco Ficticio Digital", 18, 1412, 3.0, "mula")
    x6 = [m.conta(f"FC-6{k}", m.nome(), m.rng.choice(BANCOS), 10 + "ABC".index(k), 1412, 0.0, "mula") for k in "ABC"]
    # pequeno historico das mulas: poucas transacoes antigas
    m.tx(legit[3], l1, 20.0, t(-60 * 24 * 5))
    m.tx(legit[8], c2, 150.0, t(-60 * 24 * 40))
    m.tx(c2, comercios[0], 89.0, t(-60 * 24 * 39))
    m.tx(legit[11], b3, 200.0, t(10))  # dinheiro legitimo misturado na camada 3
    # o golpe
    golpe = m.tx(v, l1, 8000.0, t(2), cenario=c)
    m.tx(l1, a2, 3000.0, t(5), cenario=c)
    m.tx(l1, b2, 2900.0, t(6), cenario=c)
    m.tx(l1, c2, 2000.0, t(7), cenario=c)
    m.tx(a2, a3, 1500.0, t(14), cenario=c)
    m.tx(b2, b3, 2850.0, t(12), cenario=c)
    m.tx(c2, eletro, 1950.0, t(15), tipo="compra", cenario=c)  # compra de celular em loja real
    m.tx(b3, b4, 1300.0, t(19), cenario=c)
    m.tx(b3, c4, 1400.0, t(20), cenario=c)
    m.tx(a3, a4, 1480.0, t(22), cenario=c)
    m.tx(c4, b5, 1380.0, t(27), cenario=c)
    m.tx(a4, a5, 1450.0, t(30), cenario=c)
    # depois da contestacao (minuto 38): se ninguem agir, o dinheiro sai do alcance
    m.tx(b5, x6[0], 460.0, t(55), cenario=c)
    m.tx(b5, x6[1], 460.0, t(56), cenario=c)
    m.tx(b5, x6[2], 450.0, t(57), cenario=c)
    m.tx(b4, None, 1280.0, t(70), tipo="saque", cenario=c)
    m.tx(a2, None, 1400.0, t(95), tipo="saque", cenario=c)
    m.tx(a5, None, 1400.0, t(140), tipo="saque", cenario=c)
    return {"id": c, "nome": "Golpe da falsa central", "transacao_contestada": golpe,
            "contestada_em": t(38), "fim_simulacao": t(180), "valor": 8000.0,
            "relato": "A vitima recebeu ligacao de uma falsa central de seguranca do banco dizendo que sua conta tinha sido invadida e transferiu R$ 8.000 para uma conta segura."}


def _falso_parente(m: Mundo, legit, comercios):
    c = "falso-parente"
    t = lambda minutos: BASE + timedelta(minutes=minutos)
    v = m.conta("VIT-FP", "Sonia R. (sintético), 63 anos", "Banco Amostra S.A.", 9 * 365, 4200, 6400.0, "vitima")
    l1 = m.conta("FP-L1", m.nome(), "Banco Ficticio Digital", 5, 1412, 0.0, "mula", chave="filho.novo.numero@exemplo.invalid")
    a2 = m.conta("FP-2A", m.nome(), "Instituicao de Pagamento Teste", 27, 1412, 18.0, "mula")
    b2 = m.conta("FP-2B", m.nome(), "Banco Exemplo S.A.", 11, 1412, 0.0, "mula")
    a3 = m.conta("FP-3A", m.nome(), "Banco Simulado do Sul", 14, 1412, 7.0, "mula")
    golpe = m.tx(v, l1, 3500.0, t(61), cenario=c)
    m.tx(l1, a2, 1800.0, t(64), cenario=c)
    m.tx(l1, b2, 1690.0, t(65), cenario=c)
    m.tx(a2, a3, 1750.0, t(72), cenario=c)
    m.tx(b2, comercios[2], 120.0, t(80), tipo="compra", cenario=c)
    m.tx(b2, None, 1500.0, t(130), tipo="saque", cenario=c)
    m.tx(a3, None, 1700.0, t(160), tipo="saque", cenario=c)
    return {"id": c, "nome": "Golpe do falso parente", "transacao_contestada": golpe,
            "contestada_em": t(95), "fim_simulacao": t(200), "valor": 3500.0,
            "relato": "A vitima recebeu mensagem de um suposto filho com numero novo pedindo R$ 3.500 com urgencia para pagar um boleto."}


def _falsa_venda(m: Mundo, legit, comercios):
    c = "falsa-venda"
    t = lambda minutos: BASE + timedelta(minutes=minutos)
    v = m.conta("VIT-FV", "Caio M. (sintético), 24 anos", "Banco Ficticio Digital", 3 * 365, 2800, 2100.0, "vitima")
    l1 = m.conta("FV-L1", "Loja Oferta Facil ME (sintético)", "Instituicao de Pagamento Teste", 16, 3000, 40.0, "mula",
                 chave="12.345.678/0001-00 (CNPJ sintético)", tipo="PJ")
    a2 = m.conta("FV-2A", m.nome(), "Banco Amostra S.A.", 22, 1412, 10.0, "mula")
    for k in range(4):  # outras vitimas pagando o mesmo anuncio falso
        m.tx(legit[20 + k], l1, round(900 + 37 * k, 2), t(-300 + 40 * k))
    m.tx(l1, a2, 3400.0, t(-30))
    golpe = m.tx(v, l1, 1200.0, t(120), cenario=c)
    m.tx(l1, a2, 1150.0, t(124), cenario=c)
    m.tx(a2, None, 4000.0, t(190), tipo="saque", cenario=c)
    return {"id": c, "nome": "Golpe da falsa venda", "transacao_contestada": golpe,
            "contestada_em": t(150), "fim_simulacao": t(220), "valor": 1200.0,
            "relato": "A vitima pagou R$ 1.200 por um celular anunciado em marketplace. O vendedor sumiu."}


def gerar(semente: int = 2026) -> dict:
    m = Mundo(semente)
    legit, comercios = _ruido_legitimo(m)
    cenarios = [f(m, legit, comercios) for f in (_falsa_central, _falso_parente, _falsa_venda)]
    for cen in cenarios:
        cen["contestada_em"] = _iso(cen["contestada_em"])
        cen["fim_simulacao"] = _iso(cen["fim_simulacao"])
    m.transacoes.sort(key=lambda x: (x["quando"], x["id"]))
    return {
        "aviso": "Dados 100% sinteticos gerados por rastro/gerador.py. Nenhuma pessoa, conta ou chave real.",
        "semente": semente,
        "referencia": _iso(BASE),
        "contas": m.contas,
        "transacoes": m.transacoes,
        "cenarios": cenarios,
    }


if __name__ == "__main__":
    import sys
    destino = sys.argv[1] if len(sys.argv) > 1 else "dados/mundo_sintetico.json"
    import os
    os.makedirs(os.path.dirname(destino) or ".", exist_ok=True)
    with open(destino, "w", encoding="utf-8") as f:
        json.dump(gerar(), f, ensure_ascii=False, indent=1)
    print(destino)
